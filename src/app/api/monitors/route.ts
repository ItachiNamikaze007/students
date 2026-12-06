import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  upsertClassMonitorInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { MonitorRole } from "@/types/database";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      classId?: string;
      studentId?: string;
      monitorRole?: MonitorRole;
    };

    if (
      !body.classId ||
      !body.studentId ||
      !body.monitorRole ||
      !["Head Monitor", "Boy Monitor", "Girl Monitor"].includes(body.monitorRole)
    ) {
      return NextResponse.json(
        { error: "classId, studentId, and valid monitorRole are required." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      const store = getDemoStore();
      const stu = store.students.find(
        (s) => s.id === body.studentId && s.school_id === session.school.id
      );
      const cls = store.classes.find(
        (c) => c.id === body.classId && c.school_id === session.school.id
      );
      if (!stu || !cls) {
        return NextResponse.json(
          { error: "Student or class not found in this school." },
          { status: 404 }
        );
      }

      const monitor = upsertClassMonitorInDemoStore({
        schoolId: session.school.id,
        classId: cls.id,
        studentId: stu.id,
        monitorRole: body.monitorRole,
      });

      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: "APPOINTED_MONITOR",
        target: `${stu.full_name} (${cls.grade}-${cls.section})`,
        details: `Appointed as ${body.monitorRole}`,
      });

      return NextResponse.json({ ok: true, monitor });
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const [{ data: stu }, { data: cls }] = await Promise.all([
      admin
        .from("students")
        .select("id, full_name")
        .eq("id", body.studentId)
        .eq("school_id", session.school.id)
        .maybeSingle(),
      admin
        .from("classes")
        .select("id, grade, section")
        .eq("id", body.classId)
        .eq("school_id", session.school.id)
        .maybeSingle(),
    ]);

    if (!stu || !cls) {
      return NextResponse.json(
        { error: "Student or class not found in this school." },
        { status: 404 }
      );
    }

    const { data: monitor, error } = await admin
      .from("class_monitors")
      .upsert(
        {
          school_id: session.school.id,
          class_id: cls.id,
          student_id: stu.id,
          monitor_role: body.monitorRole,
          appointed_at: new Date().toISOString(),
        },
        { onConflict: "class_id,monitor_role" }
      )
      .select("*")
      .single();

    if (error || !monitor) {
      return NextResponse.json(
        { error: error?.message || "Failed to appoint class monitor." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: "APPOINTED_MONITOR",
      target: `${stu.full_name} (${cls.grade}-${cls.section})`,
      details: `Appointed as ${body.monitorRole}`,
    });

    return NextResponse.json({ ok: true, monitor });
  } catch {
    return NextResponse.json(
      { error: "Failed to appoint class monitor." },
      { status: 500 }
    );
  }
}
