import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  assignSubstituteTeacherInDemoStore,
  getDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { getTodayISO } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiRole(["principal", "teacher", "super_admin"]);
  if (!auth.ok) return auth.response;

  if (!isDemoMode()) {
    const admin = createAdminSupabaseClient();
    if (admin) {
      const { data } = await admin
        .from("substitute_assignments")
        .select("*")
        .eq("school_id", auth.session.school.id)
        .order("date", { ascending: false });
      return NextResponse.json({ substituteAssignments: data || [] });
    }
  }

  const store = getDemoStore();
  return NextResponse.json({
    substituteAssignments: store.substitute_assignments.filter(
      (s) => s.school_id === auth.session.school.id
    ),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      classId?: string;
      substituteTeacherId?: string;
      date?: string;
    };

    const dateISO = body.date || getTodayISO();
    if (!body.classId || !body.substituteTeacherId) {
      return NextResponse.json(
        { error: "classId and substituteTeacherId are required." },
        { status: 400 }
      );
    }

    if (!isDemoMode()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase admin client unavailable." },
          { status: 500 }
        );
      }

      const [clsRes, tchRes] = await Promise.all([
        admin
          .from("classes")
          .select("id, grade, section")
          .eq("id", body.classId)
          .eq("school_id", session.school.id)
          .single(),
        admin
          .from("profiles")
          .select("id, full_name")
          .eq("id", body.substituteTeacherId)
          .eq("school_id", session.school.id)
          .eq("role", "teacher")
          .single(),
      ]);

      if (!clsRes.data || !tchRes.data) {
        return NextResponse.json(
          { error: "Class or teacher not found in this school." },
          { status: 404 }
        );
      }

      const { data: saved, error } = await admin
        .from("substitute_assignments")
        .upsert(
          {
            school_id: session.school.id,
            class_id: body.classId,
            substitute_teacher_id: body.substituteTeacherId,
            date: dateISO,
            assigned_by: session.user.id,
          },
          { onConflict: "class_id,date" }
        )
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "ASSIGNED_PROXY_TEACHER",
        target: `${clsRes.data.grade}-${clsRes.data.section} (${dateISO})`,
        details: `Assigned proxy teacher ${tchRes.data.full_name}`,
      });

      return NextResponse.json({ ok: true, assignment: saved }, { status: 201 });
    }

    // Demo Store
    const store = getDemoStore();
    const cls = store.classes.find(
      (c) => c.id === body.classId && c.school_id === session.school.id
    );
    const teacher = store.profiles.find(
      (p) =>
        p.id === body.substituteTeacherId &&
        p.school_id === session.school.id &&
        p.role === "teacher"
    );
    if (!cls || !teacher) {
      return NextResponse.json(
        { error: "Class or teacher not found in this school." },
        { status: 404 }
      );
    }

    const assignment = assignSubstituteTeacherInDemoStore({
      schoolId: session.school.id,
      classId: cls.id,
      substituteTeacherId: teacher.id,
      date: dateISO,
      assignedBy: session.user.id,
    });

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "ASSIGNED_PROXY_TEACHER",
      target: `${cls.grade}-${cls.section} (${dateISO})`,
      details: `Assigned proxy teacher ${teacher.full_name}`,
    });

    return NextResponse.json({ ok: true, assignment }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to assign proxy teacher." },
      { status: 500 }
    );
  }
}
