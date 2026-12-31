import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { getSchoolSnapshot } from "@/lib/data-service";
import { getAttendancePercentage, getTodayISO } from "@/lib/utils";

type ExportType = "students" | "attendance" | "marks" | "fees";

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCSV(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  return lines.join("\n");
}

export async function GET(req: NextRequest) {
  // Strictly allow ONLY 'principal' role and isolate strictly to session.school.id
  const auth = await requireApiRole(["principal"]);
  if (!auth.ok) return auth.response;

  const schoolId = auth.session.school.id;
  const rawType = req.nextUrl.searchParams.get("type") || "students";
  if (!["students", "attendance", "marks", "fees"].includes(rawType)) {
    return NextResponse.json(
      { error: "Invalid export type. Expected students, attendance, marks, or fees." },
      { status: 400 }
    );
  }

  const exportType = rawType as ExportType;
  const todayISO = getTodayISO();

  try {
    if (isDemoMode()) {
      const snapshot = getSchoolSnapshot(schoolId);
      const classMap = new Map(
        snapshot.classes.map((c) => [c.id, { grade: c.grade, section: c.section }])
      );
      const studentMap = new Map(snapshot.students.map((s) => [s.id, s]));
      const subjectMap = new Map(snapshot.subjects.map((s) => [s.id, s]));

      let csv = "";
      if (exportType === "students") {
        csv = toCSV(
          [
            "Roll No",
            "Admission ID",
            "Student Name",
            "Class",
            "Section",
            "Parent Name",
            "Parent WhatsApp",
            "Attendance %",
            "Present Days",
            "Absent Days",
            "Compliance Status",
          ],
          snapshot.studentSummaries.map((s) => {
            const cls = classMap.get(s.student.class_id);
            return [
              s.student.roll_no,
              s.student.admission_id || "",
              s.student.full_name,
              cls?.grade || "",
              cls?.section || "",
              s.student.parent_name,
              s.student.parent_whatsapp,
              `${s.percentage}%`,
              s.presentDays + s.lateDays + s.leaveDays,
              s.absentDays,
              s.compliant ? "Good Standing (>=75%)" : "Shortage (<75%)",
            ];
          })
        );
      } else if (exportType === "attendance") {
        csv = toCSV(
          ["Date", "Class", "Roll No", "Student Name", "Status", "WhatsApp Sent"],
          snapshot.dailyLogs
            .slice()
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((log) => {
              const stu = studentMap.get(log.student_id);
              const cls = classMap.get(log.class_id);
              return [
                log.date,
                cls ? `${cls.grade}-${cls.section}` : "",
                stu?.roll_no ?? "",
                stu?.full_name || "",
                log.status.toUpperCase(),
                log.whatsapp_sent ? "Yes" : "No",
              ];
            })
        );
      } else if (exportType === "marks") {
        csv = toCSV(
          [
            "Class",
            "Roll No",
            "Student Name",
            "Subject Code",
            "Subject Name",
            "Exam Term",
            "Score",
            "Max Score",
            "Absent",
          ],
          snapshot.marks.map((m) => {
            const stu = studentMap.get(m.student_id);
            const cls = classMap.get(m.class_id);
            const sub = subjectMap.get(m.subject_id);
            return [
              cls ? `${cls.grade}-${cls.section}` : "",
              stu?.roll_no ?? "",
              stu?.full_name || "",
              sub?.code || "",
              sub?.name || "",
              m.exam_name,
              m.score,
              m.max_score,
              m.is_absent ? "AB" : "No",
            ];
          })
        );
      } else {
        csv = toCSV(
          [
            "Roll No",
            "Student Name",
            "Class",
            "Term Name",
            "Total Fee (INR)",
            "Paid Amount (INR)",
            "Due Amount (INR)",
            "Due Date",
            "Status",
          ],
          snapshot.studentFees.map((f) => {
            const stu = studentMap.get(f.student_id);
            const cls = stu ? classMap.get(stu.class_id) : undefined;
            return [
              stu?.roll_no ?? "",
              stu?.full_name || "",
              cls ? `${cls.grade}-${cls.section}` : "",
              f.term_name,
              f.total_fee,
              f.paid_amount,
              f.due_amount,
              f.due_date,
              f.status.toUpperCase(),
            ];
          })
        );
      }

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="schoolpulse_${exportType}_${todayISO}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Live Supabase export scoped strictly to session.school.id
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client unavailable." },
        { status: 500 }
      );
    }

    const [classesRes, studentsRes] = await Promise.all([
      admin
        .from("classes")
        .select("id, grade, section")
        .eq("school_id", schoolId),
      admin
        .from("students")
        .select("id, class_id, roll_no, admission_id, full_name, parent_name, parent_whatsapp")
        .eq("school_id", schoolId)
        .order("roll_no"),
    ]);

    const classMap = new Map(
      (classesRes.data || []).map((c) => [c.id, { grade: c.grade, section: c.section }])
    );
    const students = studentsRes.data || [];
    const studentMap = new Map(students.map((s) => [s.id, s]));

    let csv = "";

    if (exportType === "students") {
      const { data: logs } = await admin
        .from("attendance_logs")
        .select("student_id, status")
        .eq("school_id", schoolId)
        .is("subject_id", null);

      const attMap = new Map<string, { attended: number; absent: number; total: number }>();
      for (const l of logs || []) {
        const cur = attMap.get(l.student_id) || { attended: 0, absent: 0, total: 0 };
        cur.total += 1;
        if (l.status === "absent") cur.absent += 1;
        else cur.attended += 1;
        attMap.set(l.student_id, cur);
      }

      csv = toCSV(
        [
          "Roll No",
          "Admission ID",
          "Student Name",
          "Class",
          "Section",
          "Parent Name",
          "Parent WhatsApp",
          "Attendance %",
          "Present Days",
          "Absent Days",
          "Compliance Status",
        ],
        students.map((stu) => {
          const cls = classMap.get(stu.class_id);
          const counts = attMap.get(stu.id) || { attended: 0, absent: 0, total: 0 };
          const pct = getAttendancePercentage(counts.attended, counts.total);
          return [
            stu.roll_no,
            stu.admission_id || "",
            stu.full_name,
            cls?.grade || "",
            cls?.section || "",
            stu.parent_name,
            stu.parent_whatsapp,
            `${pct}%`,
            counts.attended,
            counts.absent,
            pct >= 75 ? "Good Standing (>=75%)" : "Shortage (<75%)",
          ];
        })
      );
    } else if (exportType === "attendance") {
      const { data: logs } = await admin
        .from("attendance_logs")
        .select("date, class_id, student_id, status, whatsapp_sent")
        .eq("school_id", schoolId)
        .is("subject_id", null)
        .order("date", { ascending: false });

      csv = toCSV(
        ["Date", "Class", "Roll No", "Student Name", "Status", "WhatsApp Sent"],
        (logs || []).map((log) => {
          const stu = studentMap.get(log.student_id);
          const cls = classMap.get(log.class_id);
          return [
            log.date,
            cls ? `${cls.grade}-${cls.section}` : "",
            stu?.roll_no ?? "",
            stu?.full_name || "",
            String(log.status).toUpperCase(),
            log.whatsapp_sent ? "Yes" : "No",
          ];
        })
      );
    } else if (exportType === "marks") {
      const [marksRes, subjectsRes] = await Promise.all([
        admin
          .from("marks")
          .select("class_id, student_id, subject_id, exam_name, score, max_score, is_absent")
          .eq("school_id", schoolId),
        admin
          .from("subjects")
          .select("id, code, name")
          .eq("school_id", schoolId),
      ]);
      const subjectMap = new Map((subjectsRes.data || []).map((s) => [s.id, s]));

      csv = toCSV(
        [
          "Class",
          "Roll No",
          "Student Name",
          "Subject Code",
          "Subject Name",
          "Exam Term",
          "Score",
          "Max Score",
          "Absent",
        ],
        (marksRes.data || []).map((m) => {
          const stu = studentMap.get(m.student_id);
          const cls = classMap.get(m.class_id);
          const sub = subjectMap.get(m.subject_id);
          return [
            cls ? `${cls.grade}-${cls.section}` : "",
            stu?.roll_no ?? "",
            stu?.full_name || "",
            sub?.code || "",
            sub?.name || "",
            m.exam_name,
            m.score,
            m.max_score,
            m.is_absent ? "AB" : "No",
          ];
        })
      );
    } else {
      const { data: fees } = await admin
        .from("student_fees")
        .select("student_id, term_name, total_fee, paid_amount, due_amount, due_date, status")
        .eq("school_id", schoolId)
        .order("due_date", { ascending: true });

      csv = toCSV(
        [
          "Roll No",
          "Student Name",
          "Class",
          "Term Name",
          "Total Fee (INR)",
          "Paid Amount (INR)",
          "Due Amount (INR)",
          "Due Date",
          "Status",
        ],
        (fees || []).map((f) => {
          const stu = studentMap.get(f.student_id);
          const cls = stu ? classMap.get(stu.class_id) : undefined;
          return [
            stu?.roll_no ?? "",
            stu?.full_name || "",
            cls ? `${cls.grade}-${cls.section}` : "",
            f.term_name,
            f.total_fee,
            f.paid_amount,
            f.due_amount,
            f.due_date,
            String(f.status).toUpperCase(),
          ];
        })
      );
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="schoolpulse_${exportType}_${todayISO}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate CSV export." },
      { status: 500 }
    );
  }
}
