import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  isNonWorkingDay,
  markAttendanceWhatsAppSent,
  upsertAttendanceInDemoStore,
} from "@/lib/demo-store";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { assertSchoolScope, requireApiRole } from "@/lib/rbac";
import { AttendanceStatus, Student } from "@/types/database";
import {
  buildWhatsAppAppFallbackUrl,
  dispatchWhatsAppAlerts,
  formatBilingualAbsentMessage,
  normalizeIndianPhone,
} from "@/lib/whatsapp";
import { getTodayISO } from "@/lib/utils";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      classId?: string;
      date?: string;
      entries?: Array<{ student_id: string; status: AttendanceStatus }>;
      sendWhatsApp?: boolean;
    };

    if (!body.classId || !body.date || !Array.isArray(body.entries)) {
      return NextResponse.json(
        { error: "classId, date, and entries are required." },
        { status: 400 }
      );
    }

    const todayISO = getTodayISO();
    if (body.date > todayISO) {
      return NextResponse.json(
        { error: "Future date attendance marking is not permitted." },
        { status: 400 }
      );
    }

    if (!isDemoMode()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase Service Role not configured." },
          { status: 500 }
        );
      }

      const d = new Date(`${body.date}T00:00:00`);
      const { data: holRow } = await admin
        .from("holidays")
        .select("title")
        .eq("school_id", session.school.id)
        .eq("date", body.date)
        .maybeSingle();

      if (d.getDay() === 0 || holRow) {
        return NextResponse.json(
          {
            error: `Attendance disabled on non-working day (${
              holRow ? holRow.title : "Sunday"
            }).`,
          },
          { status: 400 }
        );
      }

      const { data: cls } = await admin
        .from("classes")
        .select("*")
        .eq("id", body.classId)
        .single();
      if (!cls) {
        return NextResponse.json({ error: "Class not found." }, { status: 404 });
      }

      try {
        assertSchoolScope(session.school.id, cls.school_id, session.user.role);
      } catch {
        return NextResponse.json(
          { error: "Forbidden: Class belongs to a different school." },
          { status: 403 }
        );
      }

      if (session.user.role === "teacher") {
        const { data: proxy } = await admin
          .from("substitute_assignments")
          .select("id")
          .eq("class_id", cls.id)
          .eq("substitute_teacher_id", session.user.id)
          .eq("date", body.date)
          .maybeSingle();

        const allowed =
          cls.class_teacher_id === session.user.id ||
          Boolean(session.user.assigned_class_ids?.includes(cls.id)) ||
          Boolean(proxy);
        if (!allowed) {
          return NextResponse.json(
            { error: "Forbidden: Teacher not assigned to this class." },
            { status: 403 }
          );
        }
      }

      const [existingRes, approvedLeavesRes, stuRes] = await Promise.all([
        admin
          .from("attendance_logs")
          .select("id, student_id, whatsapp_sent")
          .eq("school_id", session.school.id)
          .eq("class_id", body.classId)
          .eq("date", body.date)
          .is("subject_id", null),
        admin
          .from("leave_requests")
          .select("student_id")
          .eq("school_id", session.school.id)
          .eq("status", "approved")
          .lte("from_date", body.date)
          .gte("to_date", body.date),
        admin
          .from("students")
          .select("*")
          .eq("school_id", session.school.id)
          .eq("class_id", body.classId),
      ]);

      const existingMap = new Map(
        (existingRes.data || []).map((r: { student_id: string; whatsapp_sent: boolean }) => [
          r.student_id,
          r.whatsapp_sent,
        ])
      );
      const approvedLeaveIds = new Set(
        (approvedLeavesRes.data || []).map((r: { student_id: string }) => r.student_id)
      );
      const stuMap = new Map(
        ((stuRes.data || []) as Student[]).map((s) => [s.id, s])
      );

      const allAbsentStudents: Student[] = [];
      const pendingWhatsAppStudents: Student[] = [];
      const alreadyNotifiedStudents: Student[] = [];

      const upsertRows = body.entries.map((entry) => {
        const hasLeave = approvedLeaveIds.has(entry.student_id);
        const effStatus: AttendanceStatus =
          entry.status === "absent" && hasLeave ? "leave" : entry.status;
        const wasSent = existingMap.get(entry.student_id) || false;

        if (effStatus === "absent" && !hasLeave) {
          const stu = stuMap.get(entry.student_id);
          if (stu) {
            allAbsentStudents.push(stu);
            if (wasSent) alreadyNotifiedStudents.push(stu);
            else pendingWhatsAppStudents.push(stu);
          }
        }

        return {
          school_id: session.school.id,
          class_id: body.classId!,
          student_id: entry.student_id,
          subject_id: null,
          date: body.date!,
          status: effStatus,
          marked_by: session.user.id,
          whatsapp_sent:
            effStatus === "absent" ? wasSent : effStatus === "leave",
        };
      });

      // Upsert rows (update existing by (student_id, date) where subject_id is null, insert new)
      for (const row of upsertRows) {
        const { data: existingRow } = await admin
          .from("attendance_logs")
          .select("id")
          .eq("student_id", row.student_id)
          .eq("date", row.date)
          .is("subject_id", null)
          .maybeSingle();

        if (existingRow) {
          await admin
            .from("attendance_logs")
            .update({
              status: row.status,
              marked_by: row.marked_by,
              whatsapp_sent: row.whatsapp_sent,
            })
            .eq("id", existingRow.id);
        } else {
          await admin.from("attendance_logs").insert(row);
        }
      }

      const classLabel = `${cls.grade}-${cls.section}`;
      if (body.date !== todayISO) {
        await admin.from("audit_logs").insert({
          school_id: session.school.id,
          actor_name: session.user.full_name,
          actor_role: session.user.role,
          action: "PAST_ATTENDANCE_EDITED",
          target: `${classLabel} (${body.date})`,
          details: `Updated attendance for ${upsertRows.length} student(s) on ${body.date}`,
        });
      }

      const snapshot = await getSchoolSnapshotAsync(session.school.id);
      let whatsappLogs: Awaited<ReturnType<typeof dispatchWhatsAppAlerts>> = [];
      if (body.sendWhatsApp !== false && pendingWhatsAppStudents.length > 0) {
        const alertsPayload = pendingWhatsAppStudents.map((stu) => {
          const summary = snapshot.studentSummaries.find(
            (s) => s.student.id === stu.id
          );
          return {
            studentId: stu.id,
            studentName: stu.full_name,
            parentName: stu.parent_name,
            parentWhatsapp: stu.parent_whatsapp,
            classLabel,
            rollNo: stu.roll_no,
            attendancePct: summary?.percentage,
          };
        });

        whatsappLogs = await dispatchWhatsAppAlerts({
          schoolId: session.school.id,
          schoolName: session.school.name,
          date: body.date,
          alerts: alertsPayload,
        });

        const deliveredIds = whatsappLogs
          .filter((l) => l.delivered)
          .map((l) => l.student_id);
        if (deliveredIds.length > 0) {
          await admin
            .from("attendance_logs")
            .update({ whatsapp_sent: true })
            .eq("school_id", session.school.id)
            .eq("date", body.date)
            .is("subject_id", null)
            .in("student_id", deliveredIds);
        }
      }

      const absentFallbackLinks = allAbsentStudents.map((stu) => {
        const summary = snapshot.studentSummaries.find(
          (s) => s.student.id === stu.id
        );
        const { e164 } = normalizeIndianPhone(stu.parent_whatsapp);
        const msg = formatBilingualAbsentMessage({
          parentName: stu.parent_name,
          studentName: stu.full_name,
          classLabel,
          rollNo: stu.roll_no,
          date: body.date!,
          schoolName: session.school.name,
          attendancePct: summary?.percentage,
        });
        return {
          studentId: stu.id,
          studentName: stu.full_name,
          rollNo: stu.roll_no,
          parentName: stu.parent_name,
          parentWhatsapp: e164,
          waUrl: buildWhatsAppAppFallbackUrl(stu.parent_whatsapp, msg),
          alreadyNotifiedEarlier: alreadyNotifiedStudents.some(
            (a) => a.id === stu.id
          ),
        };
      });

      const presentCount = upsertRows.filter((e) => e.status === "present").length;
      const absentCount = upsertRows.filter((e) => e.status === "absent").length;
      const lateCount = upsertRows.filter((e) => e.status === "late").length;

      return NextResponse.json({
        ok: true,
        updatedCount: upsertRows.length,
        presentCount,
        absentCount,
        lateCount,
        whatsappSentCount: whatsappLogs.length,
        skippedDuplicatesCount: alreadyNotifiedStudents.length,
        whatsappLogs,
        absentFallbackLinks,
      });
    }

    // Demo Mode
    const holidayCheck = isNonWorkingDay(session.school.id, body.date);
    if (holidayCheck.nonWorking) {
      return NextResponse.json(
        { error: `Attendance disabled on non-working day (${holidayCheck.reason}).` },
        { status: 400 }
      );
    }

    const store = getDemoStore();
    const cls = store.classes.find((c) => c.id === body.classId);
    if (!cls) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    try {
      assertSchoolScope(session.school.id, cls.school_id, session.user.role);
    } catch {
      return NextResponse.json(
        { error: "Forbidden: Class belongs to a different school." },
        { status: 403 }
      );
    }

    if (session.user.role === "teacher") {
      const hasProxy = store.substitute_assignments.some(
        (sa) =>
          sa.school_id === session.school.id &&
          sa.class_id === cls.id &&
          sa.substitute_teacher_id === session.user.id &&
          sa.date === body.date
      );
      if (
        !hasProxy &&
        session.user.assigned_class_ids &&
        !session.user.assigned_class_ids.includes(cls.id) &&
        cls.class_teacher_id !== session.user.id
      ) {
        return NextResponse.json(
          { error: "Forbidden: Teacher not assigned to this class." },
          { status: 403 }
        );
      }
    }

    const {
      updatedCount,
      allAbsentStudents,
      pendingWhatsAppStudents,
      alreadyNotifiedStudents,
    } = upsertAttendanceInDemoStore({
      schoolId: session.school.id,
      classId: body.classId,
      date: body.date,
      markedBy: session.user.id,
      entries: body.entries,
    });

    const classLabel = `${cls.grade}-${cls.section}`;
    const snapshot = await getSchoolSnapshotAsync(session.school.id);

    if (body.date !== todayISO) {
      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: "PAST_ATTENDANCE_EDITED",
        target: `${classLabel} (${body.date})`,
        details: `Updated attendance for ${updatedCount} student(s) on past date ${body.date}`,
      });
    }

    let whatsappLogs: Awaited<ReturnType<typeof dispatchWhatsAppAlerts>> = [];
    if (body.sendWhatsApp !== false && pendingWhatsAppStudents.length > 0) {
      const alertsPayload = pendingWhatsAppStudents.map((stu) => {
        const summary = snapshot.studentSummaries.find(
          (s) => s.student.id === stu.id
        );
        return {
          studentId: stu.id,
          studentName: stu.full_name,
          parentName: stu.parent_name,
          parentWhatsapp: stu.parent_whatsapp,
          classLabel,
          rollNo: stu.roll_no,
          attendancePct: summary?.percentage,
        };
      });

      whatsappLogs = await dispatchWhatsAppAlerts({
        schoolId: session.school.id,
        schoolName: session.school.name,
        date: body.date,
        alerts: alertsPayload,
      });

      const deliveredIds = whatsappLogs
        .filter((l) => l.delivered)
        .map((l) => l.student_id);
      if (deliveredIds.length > 0) {
        markAttendanceWhatsAppSent({
          schoolId: session.school.id,
          date: body.date,
          studentIds: deliveredIds,
        });
      }
    }

    const absentFallbackLinks = allAbsentStudents.map((stu) => {
      const summary = snapshot.studentSummaries.find(
        (s) => s.student.id === stu.id
      );
      const { e164 } = normalizeIndianPhone(stu.parent_whatsapp);
      const msg = formatBilingualAbsentMessage({
        parentName: stu.parent_name,
        studentName: stu.full_name,
        classLabel,
        rollNo: stu.roll_no,
        date: body.date!,
        schoolName: session.school.name,
        attendancePct: summary?.percentage,
      });
      return {
        studentId: stu.id,
        studentName: stu.full_name,
        rollNo: stu.roll_no,
        parentName: stu.parent_name,
        parentWhatsapp: e164,
        waUrl: buildWhatsAppAppFallbackUrl(stu.parent_whatsapp, msg),
        alreadyNotifiedEarlier: alreadyNotifiedStudents.some(
          (a) => a.id === stu.id
        ),
      };
    });

    const presentCount = body.entries.filter((e) => e.status === "present").length;
    const absentCount = body.entries.filter((e) => e.status === "absent").length;
    const lateCount = body.entries.filter((e) => e.status === "late").length;

    return NextResponse.json({
      ok: true,
      updatedCount,
      presentCount,
      absentCount,
      lateCount,
      whatsappSentCount: whatsappLogs.length,
      skippedDuplicatesCount: alreadyNotifiedStudents.length,
      whatsappLogs,
      absentFallbackLinks,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to submit attendance." },
      { status: 500 }
    );
  }
}
