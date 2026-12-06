import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  resetPasswordInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "teacher", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      targetType?: "teacher" | "student";
      targetId?: string;
    };

    if (
      !body.targetType ||
      !["teacher", "student"].includes(body.targetType) ||
      !body.targetId
    ) {
      return NextResponse.json(
        { error: "targetType ('teacher' | 'student') and targetId are required." },
        { status: 400 }
      );
    }

    // Teachers may ONLY reset passwords for students in their own assigned class(es)
    if (session.user.role === "teacher" && body.targetType !== "student") {
      return NextResponse.json(
        { error: "Forbidden: Teachers can only reset student passwords." },
        { status: 403 }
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

      const newPassword = `Pulse@${Math.floor(1000 + Math.random() * 9000)}`;

      if (body.targetType === "teacher") {
        const { data: tch } = await admin
          .from("profiles")
          .select("id, full_name, email, school_id")
          .eq("id", body.targetId)
          .eq("school_id", session.school.id)
          .eq("role", "teacher")
          .single();

        if (!tch) {
          return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
        }

        const { error: updErr } = await admin.auth.admin.updateUserById(tch.id, {
          password: newPassword,
        });
        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        await admin.from("audit_logs").insert({
          school_id: session.school.id,
          actor_name: session.user.full_name,
          actor_role: session.user.role,
          action: "RESET_TEACHER_PASSWORD",
          target: tch.full_name,
          details: `Reset password for ${tch.email}`,
        });

        return NextResponse.json({
          ok: true,
          displayName: tch.full_name,
          loginIdentifier: tch.email,
          newPassword,
        });
      }

      const { data: stu } = await admin
        .from("students")
        .select("id, full_name, class_id, admission_id, roll_no, student_user_id, parent_user_id")
        .eq("id", body.targetId)
        .eq("school_id", session.school.id)
        .single();

      if (!stu) {
        return NextResponse.json({ error: "Student not found." }, { status: 404 });
      }

      if (
        session.user.role === "teacher" &&
        !session.user.assigned_class_ids?.includes(stu.class_id)
      ) {
        return NextResponse.json(
          { error: "Forbidden: Student is not in your assigned class." },
          { status: 403 }
        );
      }

      const authUserId = stu.student_user_id || stu.parent_user_id;
      if (authUserId) {
        const { error: updErr } = await admin.auth.admin.updateUserById(
          authUserId,
          { password: newPassword }
        );
        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }
      }

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "RESET_STUDENT_PASSWORD",
        target: stu.full_name,
        details: `Reset password for ${stu.admission_id || `#${stu.roll_no}`}`,
      });

      return NextResponse.json({
        ok: true,
        displayName: stu.full_name,
        loginIdentifier: stu.admission_id || String(stu.roll_no),
        newPassword,
      });
    }

    // Demo Mode
    const store = getDemoStore();
    if (session.user.role === "teacher") {
      const stu = store.students.find(
        (s) => s.id === body.targetId && s.school_id === session.school.id
      );
      if (!stu || !session.user.assigned_class_ids?.includes(stu.class_id)) {
        return NextResponse.json(
          { error: "Forbidden: Student is not in your assigned class." },
          { status: 403 }
        );
      }
    }

    const result = resetPasswordInDemoStore({
      schoolId: session.school.id,
      targetType: body.targetType,
      targetId: body.targetId,
    });
    if (!result) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action:
        body.targetType === "teacher"
          ? "RESET_TEACHER_PASSWORD"
          : "RESET_STUDENT_PASSWORD",
      target: result.displayName,
      details: `Reset password for ${result.loginIdentifier}`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
