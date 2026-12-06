import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  createClassInDemoStore,
  getDemoStore,
  sortClassesNaturally,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { SchoolClass } from "@/types/database";

export async function GET() {
  const auth = await requireApiRole(["principal", "teacher", "super_admin"]);
  if (!auth.ok) return auth.response;

  if (isDemoMode()) {
    const store = getDemoStore();
    const classes = sortClassesNaturally(
      store.classes.filter((c) => c.school_id === auth.session.school.id)
    );
    return NextResponse.json({ classes });
  }

  try {
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data, error } = await admin
      .from("classes")
      .select("*")
      .eq("school_id", auth.session.school.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({
      classes: sortClassesNaturally((data ?? []) as SchoolClass[]),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch classes." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as { grade?: string; section?: string };
    if (!body.grade?.trim() || !body.section?.trim()) {
      return NextResponse.json(
        { error: "grade and section are required." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      const created = createClassInDemoStore({
        schoolId: session.school.id,
        grade: body.grade,
        section: body.section,
      });

      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: "CREATED_CLASS",
        target: `${created.grade}-${created.section}`,
        details: `Added new section ${created.grade}-${created.section}`,
      });

      return NextResponse.json({ ok: true, cls: created }, { status: 201 });
    }

    const grade = body.grade.trim();
    const section = body.section.trim().toUpperCase();
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }

    const { data: existing } = await admin
      .from("classes")
      .select("*")
      .eq("school_id", session.school.id)
      .ilike("grade", grade)
      .ilike("section", section)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ ok: true, cls: existing }, { status: 200 });
    }

    const { data: created, error } = await admin
      .from("classes")
      .insert({
        school_id: session.school.id,
        grade,
        section,
        academic_year: "2026-27",
      })
      .select("*")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Failed to create class." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: "CREATED_CLASS",
      target: `${created.grade}-${created.section}`,
      details: `Added new section ${created.grade}-${created.section}`,
    });

    return NextResponse.json({ ok: true, cls: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create class." },
      { status: 500 }
    );
  }
}
