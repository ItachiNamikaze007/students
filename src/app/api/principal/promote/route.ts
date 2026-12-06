import { NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  promoteSchoolSessionInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST() {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  if (isDemoMode()) {
    const result = promoteSchoolSessionInDemoStore(session.school.id);
    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "SESSION_PROMOTION",
      target: session.school.name,
      details: `Promoted ${result.promotedClasses} classes: ${result.summary.join(", ")}`,
    });

    return NextResponse.json({ ok: true, ...result });
  }

  try {
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data: schoolClasses, error: clsErr } = await admin
      .from("classes")
      .select("id, grade, section, academic_year")
      .eq("school_id", session.school.id);

    if (clsErr) {
      return NextResponse.json({ error: clsErr.message }, { status: 500 });
    }

    const summary: string[] = [];
    let promotedClasses = 0;

    // Sort highest class first to avoid grade-name collisions if needed
    const parsed = (schoolClasses ?? [])
      .map((c) => {
        const m = c.grade.match(/Class\s+(\d+)/i);
        return { ...c, gradeNum: m ? Number(m[1]) : null };
      })
      .sort((a, b) => (b.gradeNum ?? 0) - (a.gradeNum ?? 0));

    for (const c of parsed) {
      if (!c.gradeNum) continue;
      if (c.gradeNum === 12) {
        await admin
          .from("students")
          .update({ is_active: false })
          .eq("class_id", c.id)
          .eq("school_id", session.school.id);
        summary.push(`${c.grade}-${c.section} -> Graduated (Alumni)`);
        promotedClasses += 1;
      } else {
        const nextGrade = `Class ${c.gradeNum + 1}`;
        await admin
          .from("classes")
          .update({ grade: nextGrade, academic_year: "2027-28" })
          .eq("id", c.id)
          .eq("school_id", session.school.id);
        summary.push(`${c.grade}-${c.section} -> ${nextGrade}-${c.section}`);
        promotedClasses += 1;
      }
    }

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: "SESSION_PROMOTION",
      target: session.school.name,
      details: `Promoted ${promotedClasses} classes: ${summary.slice(0, 6).join(", ")}`,
    });

    return NextResponse.json({ ok: true, promotedClasses, summary });
  } catch {
    return NextResponse.json(
      { error: "Failed to run session promotion." },
      { status: 500 }
    );
  }
}
