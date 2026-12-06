import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  createLeaveInDemoStore,
  getDemoStore,
  updateLeaveStatusInDemoStore,
} from "@/lib/demo-store";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { LeaveStatus } from "@/types/database";

function enumerateDatesISO(fromDate: string, toDate: string): string[] {
  const result: string[] = [];
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return result;
  }
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 60) {
    result.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return result;
}

export async function GET() {
  const auth = await requireApiRole(["student", "teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const snapshot = await getSchoolSnapshotAsync(session.school.id);
  const leaveRequests =
    session.user.role === "student"
      ? snapshot.leaveRequests.filter(
          (l) => l.student_id === session.activeStudentId
        )
      : session.user.role === "teacher" && session.user.assigned_class_ids?.length
      ? snapshot.leaveRequests.filter((l) => {
          const stu = snapshot.students.find((s) => s.id === l.student_id);
          return stu && session.user.assigned_class_ids!.includes(stu.class_id);
        })
      : snapshot.leaveRequests;

  return NextResponse.json({ leaveRequests });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["student", "teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      studentId?: string;
      fromDate?: string;
      toDate?: string;
      reason?: string;
    };

    const studentId =
      session.user.role === "student"
        ? session.activeStudentId
        : body.studentId || session.activeStudentId;

    if (!studentId || !body.fromDate || !body.toDate || !body.reason?.trim()) {
      return NextResponse.json(
        { error: "studentId, fromDate, toDate, and reason are required." },
        { status: 400 }
      );
    }

    if (body.toDate < body.fromDate) {
      return NextResponse.json(
        { error: "To Date must be on or after From Date." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      const created = createLeaveInDemoStore({
        schoolId: session.school.id,
        studentId,
        fromDate: body.fromDate,
        toDate: body.toDate,
        reason: body.reason.trim(),
      });

      return NextResponse.json({ ok: true, leaveRequest: created }, { status: 201 });
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data: stu } = await admin
      .from("students")
      .select("id, full_name")
      .eq("id", studentId)
      .eq("school_id", session.school.id)
      .maybeSingle();

    if (!stu) {
      return NextResponse.json(
        { error: "Student not found in this school." },
        { status: 404 }
      );
    }

    const { data: created, error } = await admin
      .from("leave_requests")
      .insert({
        school_id: session.school.id,
        student_id: stu.id,
        from_date: body.fromDate,
        to_date: body.toDate,
        reason: body.reason.trim(),
        status: "pending",
      })
      .select("*")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Failed to submit leave request." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, leaveRequest: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to submit leave request." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      leaveId?: string;
      status?: LeaveStatus;
    };

    if (
      !body.leaveId ||
      !body.status ||
      !["approved", "rejected", "pending"].includes(body.status)
    ) {
      return NextResponse.json(
        { error: "Valid leaveId and status are required." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      const store = getDemoStore();
      const targetLeave = store.leave_requests.find(
        (l) => l.id === body.leaveId && l.school_id === session.school.id
      );
      if (!targetLeave) {
        return NextResponse.json(
          { error: "Leave request not found for this school." },
          { status: 404 }
        );
      }

      const stu = store.students.find((s) => s.id === targetLeave.student_id);
      if (
        session.user.role === "teacher" &&
        stu &&
        session.user.assigned_class_ids?.length &&
        !session.user.assigned_class_ids.includes(stu.class_id)
      ) {
        return NextResponse.json(
          { error: "Forbidden: You can only review leave requests for your assigned class." },
          { status: 403 }
        );
      }

      const updated = updateLeaveStatusInDemoStore({
        schoolId: session.school.id,
        leaveId: body.leaveId,
        status: body.status,
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Leave request not found for this school." },
          { status: 404 }
        );
      }

      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: `LEAVE_${body.status.toUpperCase()}`,
        target: stu?.full_name || updated.student_id,
        details: `${updated.from_date} to ${updated.to_date} (${updated.reason})`,
      });

      return NextResponse.json({ ok: true, leaveRequest: updated });
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data: leaveRow, error: fetchErr } = await admin
      .from("leave_requests")
      .select("*")
      .eq("id", body.leaveId)
      .eq("school_id", session.school.id)
      .maybeSingle();

    if (fetchErr || !leaveRow) {
      return NextResponse.json(
        { error: "Leave request not found for this school." },
        { status: 404 }
      );
    }

    const { data: stu } = await admin
      .from("students")
      .select("id, class_id, full_name")
      .eq("id", leaveRow.student_id)
      .eq("school_id", session.school.id)
      .maybeSingle();

    if (!stu) {
      return NextResponse.json(
        { error: "Associated student not found." },
        { status: 404 }
      );
    }

    if (
      session.user.role === "teacher" &&
      (!session.user.assigned_class_ids ||
        !session.user.assigned_class_ids.includes(stu.class_id))
    ) {
      return NextResponse.json(
        { error: "Forbidden: You can only review leave requests for your assigned class." },
        { status: 403 }
      );
    }

    const { data: updated, error: updateErr } = await admin
      .from("leave_requests")
      .update({ status: body.status })
      .eq("id", leaveRow.id)
      .eq("school_id", session.school.id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Failed to update leave request." },
        { status: 500 }
      );
    }

    // Sync approved leave dates into attendance_logs as 'leave' (excluding Sundays & school holidays)
    if (body.status === "approved") {
      const { data: holidays } = await admin
        .from("holidays")
        .select("date")
        .eq("school_id", session.school.id);
      const holidayDates = new Set((holidays ?? []).map((h) => h.date));
      const workingDates = enumerateDatesISO(
        leaveRow.from_date,
        leaveRow.to_date
      ).filter((iso) => {
        const d = new Date(`${iso}T00:00:00Z`);
        return d.getUTCDay() !== 0 && !holidayDates.has(iso);
      });

      for (const dateISO of workingDates) {
        const { data: existingLog } = await admin
          .from("attendance_logs")
          .select("id")
          .eq("student_id", stu.id)
          .eq("date", dateISO)
          .is("subject_id", null)
          .maybeSingle();

        if (existingLog) {
          await admin
            .from("attendance_logs")
            .update({
              status: "leave",
              marked_by: session.user.id,
              whatsapp_sent: true,
            })
            .eq("id", existingLog.id);
        } else {
          await admin.from("attendance_logs").insert({
            school_id: session.school.id,
            class_id: stu.class_id,
            student_id: stu.id,
            subject_id: null,
            date: dateISO,
            status: "leave",
            marked_by: session.user.id,
            whatsapp_sent: true,
          });
        }
      }
    }

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: `LEAVE_${body.status.toUpperCase()}`,
      target: stu.full_name,
      details: `${leaveRow.from_date} to ${leaveRow.to_date} (${leaveRow.reason})`,
    });

    return NextResponse.json({ ok: true, leaveRequest: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update leave request." },
      { status: 500 }
    );
  }
}
