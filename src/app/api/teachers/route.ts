import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  createTeacherInDemoStore,
  getDemoStore,
  updateTeacherInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { getSchoolSnapshotAsync } from "@/lib/live-data";

export async function GET() {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const snapshot = await getSchoolSnapshotAsync(auth.session.school.id);
  return NextResponse.json({ teachers: snapshot.teachers });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      fullName?: string;
      email?: string;
      phone?: string;
      assignedClassId?: string;
      assignedClassIds?: string[];
      assignedSubjectIds?: string[];
    };

    if (!body.fullName?.trim() || !body.email?.trim()) {
      return NextResponse.json(
        { error: "fullName and email are required." },
        { status: 400 }
      );
    }

    const classIds =
      body.assignedClassIds && body.assignedClassIds.length > 0
        ? body.assignedClassIds
        : body.assignedClassId
        ? [body.assignedClassId]
        : [];
    const subjectIds = body.assignedSubjectIds || [];

    if (!isDemoMode()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase Service Role not configured." },
          { status: 500 }
        );
      }

      const randomCode = Math.floor(1000 + Math.random() * 9000);
      const generatedPassword = `Pass@${randomCode}`;
      const email = body.email.trim().toLowerCase();

      const { data: clsRows } = classIds.length
        ? await admin
            .from("classes")
            .select("id, grade, section")
            .eq("school_id", session.school.id)
            .in("id", classIds)
        : { data: [] };

      const firstCls = clsRows?.[0];
      const classTag = firstCls
        ? `${firstCls.grade.replace(/\D/g, "")}${firstCls.section}`
        : "GEN";
      const employeeId = `TCH-${classTag}-${randomCode}`;

      const { data: createdAuth, error: authErr } =
        await admin.auth.admin.createUser({
          email,
          password: generatedPassword,
          email_confirm: false,
        });

      if (authErr || !createdAuth?.user) {
        return NextResponse.json(
          { error: authErr?.message || "Failed to create teacher auth account." },
          { status: 500 }
        );
      }

      // Dispatch verification email via Supabase Auth
      try {
        const origin =
          process.env.NEXT_PUBLIC_APP_URL ||
          req.nextUrl.origin ||
          "https://schoolpulse-ams.vercel.app";
        await admin.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: `${origin}/auth/callback` },
        });
      } catch {
        // Teacher profile creation continues cleanly if email rate-limited
      }

      const teacherId = createdAuth.user.id;
      const { data: teacher, error: profErr } = await admin
        .from("profiles")
        .insert({
          id: teacherId,
          school_id: session.school.id,
          role: "teacher",
          full_name: body.fullName.trim(),
          phone: body.phone || "+91 98260 00000",
          email,
          employee_id: employeeId,
          is_active: true,
        })
        .select("*")
        .single();

      if (profErr || !teacher) {
        return NextResponse.json(
          { error: profErr?.message || "Failed to create teacher profile." },
          { status: 500 }
        );
      }

      if (classIds.length > 0) {
        await admin
          .from("classes")
          .update({ class_teacher_id: teacherId })
          .eq("school_id", session.school.id)
          .in("id", classIds);

        await admin.from("teacher_class_assignments").upsert(
          classIds.map((cid) => ({
            school_id: session.school.id,
            teacher_id: teacherId,
            class_id: cid,
          })),
          { onConflict: "teacher_id,class_id" }
        );
      }

      if (subjectIds.length > 0) {
        await admin
          .from("subjects")
          .update({ teacher_id: teacherId, teacher_name: body.fullName.trim() })
          .eq("school_id", session.school.id)
          .in("id", subjectIds);
      }

      const classLabels = (clsRows || []).map(
        (c: { grade: string; section: string }) => `${c.grade}-${c.section}`
      );

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "ADDED_TEACHER",
        target: body.fullName.trim(),
        details: `Created ${email} (${employeeId}) for ${classLabels.join(", ") || "Unassigned"}`,
      });

      return NextResponse.json(
        {
          ok: true,
          teacher: {
            ...teacher,
            assigned_class_ids: classIds,
            assigned_subject_ids: subjectIds,
          },
          credentials: {
            employeeId,
            email,
            password: generatedPassword,
            assignedClassLabels: classLabels,
          },
        },
        { status: 201 }
      );
    }

    const { teacher, generatedPassword } = createTeacherInDemoStore({
      schoolId: session.school.id,
      fullName: body.fullName,
      email: body.email,
      phone: body.phone || "+91 98260 00000",
      assignedClassIds: classIds,
      assignedSubjectIds: subjectIds,
    });

    const store = getDemoStore();
    const classLabels = classIds
      .map((cid) => store.classes.find((c) => c.id === cid))
      .filter(Boolean)
      .map((c) => `${c!.grade}-${c!.section}`);

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "ADDED_TEACHER",
      target: teacher.full_name,
      details: `Created ${teacher.email} (${teacher.employee_id}) for ${classLabels.join(", ") || "Unassigned"}`,
    });

    return NextResponse.json(
      {
        ok: true,
        teacher,
        credentials: {
          employeeId: teacher.employee_id,
          email: teacher.email,
          password: generatedPassword,
          assignedClassLabels: classLabels,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to add teacher." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      teacherId?: string;
      fullName?: string;
      phone?: string;
      isActive?: boolean;
      assignedClassIds?: string[];
      assignedSubjectIds?: string[];
    };

    if (!body.teacherId) {
      return NextResponse.json(
        { error: "teacherId is required." },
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

      const patchData: Record<string, unknown> = {};
      if (body.fullName !== undefined) patchData.full_name = body.fullName.trim();
      if (body.phone !== undefined) patchData.phone = body.phone.trim();
      if (body.isActive !== undefined) patchData.is_active = body.isActive;

      const { data: updated, error } = await admin
        .from("profiles")
        .update(patchData)
        .eq("id", body.teacherId)
        .eq("school_id", session.school.id)
        .eq("role", "teacher")
        .select("*")
        .single();

      if (error || !updated) {
        return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
      }

      if (body.assignedClassIds !== undefined) {
        await admin
          .from("teacher_class_assignments")
          .delete()
          .eq("school_id", session.school.id)
          .eq("teacher_id", body.teacherId);

        await admin
          .from("classes")
          .update({ class_teacher_id: null })
          .eq("school_id", session.school.id)
          .eq("class_teacher_id", body.teacherId);

        if (body.assignedClassIds.length > 0) {
          await admin
            .from("classes")
            .update({ class_teacher_id: body.teacherId })
            .eq("school_id", session.school.id)
            .in("id", body.assignedClassIds);

          await admin.from("teacher_class_assignments").upsert(
            body.assignedClassIds.map((cid) => ({
              school_id: session.school.id,
              teacher_id: body.teacherId!,
              class_id: cid,
            })),
            { onConflict: "teacher_id,class_id" }
          );
        }
      }

      if (body.assignedSubjectIds !== undefined) {
        await admin
          .from("subjects")
          .update({ teacher_id: null })
          .eq("school_id", session.school.id)
          .eq("teacher_id", body.teacherId);

        if (body.assignedSubjectIds.length > 0) {
          await admin
            .from("subjects")
            .update({
              teacher_id: body.teacherId,
              teacher_name: updated.full_name,
            })
            .eq("school_id", session.school.id)
            .in("id", body.assignedSubjectIds);
        }
      }

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action:
          body.isActive === false
            ? "DEACTIVATED_TEACHER"
            : body.isActive === true
            ? "ACTIVATED_TEACHER"
            : "UPDATED_TEACHER",
        target: updated.full_name,
        details: `Updated teacher assignment/status (${updated.employee_id || ""})`,
      });

      return NextResponse.json({ ok: true, teacher: updated });
    }

    const updated = updateTeacherInDemoStore({
      schoolId: session.school.id,
      teacherId: body.teacherId,
      fullName: body.fullName,
      phone: body.phone,
      isActive: body.isActive,
      assignedClassIds: body.assignedClassIds,
      assignedSubjectIds: body.assignedSubjectIds,
    });

    if (!updated) {
      return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
    }

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action:
        body.isActive === false
          ? "DEACTIVATED_TEACHER"
          : body.isActive === true
          ? "ACTIVATED_TEACHER"
          : "UPDATED_TEACHER",
      target: updated.full_name,
      details: `Updated teacher assignment/status (${updated.employee_id})`,
    });

    return NextResponse.json({ ok: true, teacher: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update teacher." },
      { status: 500 }
    );
  }
}
