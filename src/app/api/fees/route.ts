import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  markStudentFeePaidInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function GET() {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;

  if (isDemoMode()) {
    const store = getDemoStore();
    const fees = store.student_fees.filter(
      (f) => f.school_id === auth.session.school.id
    );
    return NextResponse.json({ fees });
  }

  try {
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data, error } = await admin
      .from("student_fees")
      .select("*")
      .eq("school_id", auth.session.school.id)
      .order("due_date", { ascending: true });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ fees: data ?? [] });
  } catch {
    return NextResponse.json(
      { error: "Failed to load fee records." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as { feeId?: string };
    if (!body.feeId) {
      return NextResponse.json({ error: "feeId is required." }, { status: 400 });
    }

    if (isDemoMode()) {
      const updated = markStudentFeePaidInDemoStore({
        schoolId: session.school.id,
        feeId: body.feeId,
      });
      if (!updated) {
        return NextResponse.json({ error: "Fee record not found." }, { status: 404 });
      }

      const store = getDemoStore();
      const stu = store.students.find((s) => s.id === updated.student_id);

      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: "FEE_MARKED_PAID",
        target: stu?.full_name || updated.student_id,
        details: `Marked ${updated.term_name} (₹${updated.total_fee}) as PAID`,
      });

      return NextResponse.json({ ok: true, fee: updated });
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data: existing, error: fetchErr } = await admin
      .from("student_fees")
      .select("*")
      .eq("id", body.feeId)
      .eq("school_id", session.school.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Fee record not found." }, { status: 404 });
    }

    const { data: updated, error: updateErr } = await admin
      .from("student_fees")
      .update({
        paid_amount: Number(existing.total_fee),
        status: "paid",
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("school_id", session.school.id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Failed to update fee record." },
        { status: 500 }
      );
    }

    const { data: stu } = await admin
      .from("students")
      .select("full_name")
      .eq("id", existing.student_id)
      .maybeSingle();

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: "FEE_MARKED_PAID",
      target: stu?.full_name || existing.student_id,
      details: `Marked ${existing.term_name} (₹${existing.total_fee}) as PAID`,
    });

    return NextResponse.json({ ok: true, fee: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update fee record." },
      { status: 500 }
    );
  }
}
