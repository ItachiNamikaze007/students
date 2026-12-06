import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  createStudentInDemoStore,
  getDemoStore,
} from "@/lib/demo-store";
import { assertSchoolScope, requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      classId?: string;
      rollNo?: number;
      fullName?: string;
      parentName?: string;
      parentWhatsapp?: string;
    };

    if (
      !body.classId ||
      !body.rollNo ||
      !body.fullName?.trim() ||
      !body.parentName?.trim() ||
      !body.parentWhatsapp?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "classId, rollNo, fullName, parentName, and parentWhatsapp are required.",
        },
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
          { error: "Forbidden: Cross-school class access denied." },
          { status: 403 }
        );
      }

      if (session.user.role === "teacher") {
        const assigned =
          cls.class_teacher_id === session.user.id ||
          Boolean(session.user.assigned_class_ids?.includes(cls.id));
        if (!assigned) {
          return NextResponse.json(
            {
              error:
                "Forbidden: Teachers may only add students to their assigned class(es).",
            },
            { status: 403 }
          );
        }
      }

      const gradeNum = cls.grade.replace(/\D/g, "") || "10";
      const rollNo = Number(body.rollNo);
      const admissionId = `DPMS-${gradeNum}${cls.section}-${String(rollNo).padStart(2, "0")}`;
      const generatedPassword = `Pulse@${rollNo}${cls.section}`;
      const studentEmail = `${admissionId.toLowerCase()}.${Date.now().toString().slice(-4)}@student.schoolpulse.in`;

      const { data: createdAuth, error: authErr } =
        await admin.auth.admin.createUser({
          email: studentEmail,
          password: generatedPassword,
          email_confirm: true,
        });

      if (authErr || !createdAuth?.user) {
        return NextResponse.json(
          { error: authErr?.message || "Failed to provision student auth account." },
          { status: 500 }
        );
      }

      await admin.from("profiles").insert({
        id: createdAuth.user.id,
        school_id: cls.school_id,
        role: "student",
        full_name: body.fullName.trim(),
        phone: body.parentWhatsapp.trim(),
        email: studentEmail,
      });

      const { data: student, error: stuErr } = await admin
        .from("students")
        .insert({
          school_id: cls.school_id,
          class_id: cls.id,
          roll_no: rollNo,
          admission_id: admissionId,
          full_name: body.fullName.trim(),
          parent_name: body.parentName.trim(),
          parent_whatsapp: body.parentWhatsapp.trim(),
          student_user_id: createdAuth.user.id,
        })
        .select("*")
        .single();

      if (stuErr || !student) {
        return NextResponse.json(
          { error: stuErr?.message || "Failed to insert student record." },
          { status: 500 }
        );
      }

      const due = new Date(Date.now() + 15 * 24 * 3600 * 1000)
        .toISOString()
        .slice(0, 10);
      await admin.from("student_fees").insert({
        school_id: cls.school_id,
        student_id: student.id,
        term_name: "Term-2 Tuition & Lab Fee (2026–27)",
        total_fee: 18500,
        paid_amount: 0,
        due_date: due,
        status: "pending",
      });

      await admin.from("audit_logs").insert({
        school_id: cls.school_id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "ENROLLED_STUDENT",
        target: `${student.full_name} (${cls.grade}-${cls.section} #${rollNo})`,
        details: `Admission ID ${admissionId}`,
      });

      return NextResponse.json(
        {
          ok: true,
          student,
          credentials: {
            admissionId,
            rollNo,
            classLabel: `${cls.grade}-${cls.section}`,
            password: generatedPassword,
          },
        },
        { status: 201 }
      );
    }

    // Demo Mode
    const store = getDemoStore();
    const cls = store.classes.find((c) => c.id === body.classId);
    if (!cls) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    try {
      assertSchoolScope(session.school.id, cls.school_id, session.user.role);
    } catch {
      return NextResponse.json(
        { error: "Forbidden: Cross-school class access denied." },
        { status: 403 }
      );
    }

    if (session.user.role === "teacher") {
      const assigned =
        cls.class_teacher_id === session.user.id ||
        Boolean(session.user.assigned_class_ids?.includes(cls.id));
      if (!assigned) {
        return NextResponse.json(
          {
            error:
              "Forbidden: Teachers may only add students to their assigned class(es).",
          },
          { status: 403 }
        );
      }
    }

    const { student, generatedPassword } = createStudentInDemoStore({
      schoolId: cls.school_id,
      classId: cls.id,
      rollNo: Number(body.rollNo),
      fullName: body.fullName,
      parentName: body.parentName,
      parentWhatsapp: body.parentWhatsapp,
    });

    appendAuditLogInDemoStore({
      schoolId: cls.school_id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "ENROLLED_STUDENT",
      target: `${student.full_name} (${cls.grade}-${cls.section} #${student.roll_no})`,
      details: `Admission ID ${student.admission_id}`,
    });

    return NextResponse.json(
      {
        ok: true,
        student,
        credentials: {
          admissionId: student.admission_id,
          rollNo: student.roll_no,
          classLabel: `${cls.grade}-${cls.section}`,
          password: generatedPassword,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to create student." },
      { status: 500 }
    );
  }
}
