import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { PRICING_PLANS } from "@/lib/plans";
import { updateSubscriptionInDemoStore } from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { PlanTier } from "@/types/database";

const PLAN_ID_MAP: Record<Exclude<PlanTier, "trial">, string | undefined> = {
  starter: process.env.RAZORPAY_PLAN_STARTER_ID,
  pro: process.env.RAZORPAY_PLAN_PRO_ID,
  enterprise: process.env.RAZORPAY_PLAN_ENTERPRISE_ID,
};

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      planId?: Exclude<PlanTier, "trial">;
      activateDemo?: boolean;
    };

    const plan = PRICING_PLANS.find((p) => p.id === body.planId);
    if (!plan) {
      return NextResponse.json(
        { error: "Invalid subscription plan selected." },
        { status: 400 }
      );
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const rzpPlanId = PLAN_ID_MAP[plan.id];

    const hasRealRazorpay =
      Boolean(keyId && keySecret && rzpPlanId) &&
      !keyId!.includes("xxxxxxxx") &&
      !keySecret!.includes("your_razorpay");

    if (hasRealRazorpay && !body.activateDemo) {
      const razorpay = new Razorpay({
        key_id: keyId!,
        key_secret: keySecret!,
      });

      const subscription = await razorpay.subscriptions.create({
        plan_id: rzpPlanId!,
        total_count: 12,
        quantity: 1,
        customer_notify: 1,
        notes: {
          school_id: session.school.id,
          school_name: session.school.name,
          plan_tier: plan.id,
          currency: "INR",
        },
      });

      return NextResponse.json({
        ok: true,
        mode: "razorpay_live",
        keyId,
        subscriptionId: subscription.id,
        shortUrl: subscription.short_url,
        amountINR: plan.priceINR,
        plan,
      });
    }

    const demoSubId = `sub_rzp_${plan.id}_${Date.now().toString().slice(-6)}`;
    let updatedSchool = session.school;

    if (isDemoMode()) {
      const patched = updateSubscriptionInDemoStore({
        schoolId: session.school.id,
        planTier: plan.id,
        status: "active",
        razorpaySubId: demoSubId,
      });
      if (patched) updatedSchool = patched;
    } else {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase admin client unavailable." },
          { status: 500 }
        );
      }
      const { data: patched, error: updateErr } = await admin
        .from("schools")
        .update({
          plan_tier: plan.id,
          subscription_status: "active",
          razorpay_sub_id: demoSubId,
        })
        .eq("id", session.school.id)
        .select("*")
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }
      if (patched) updatedSchool = patched;

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "SUBSCRIPTION_ACTIVATED",
        target: session.school.name,
        details: `Activated ${plan.name} plan (₹${plan.priceINR}/mo) — ${demoSubId}`,
      });
    }

    const res = NextResponse.json({
      ok: true,
      mode: "razorpay_sandbox",
      subscriptionId: demoSubId,
      amountINR: plan.priceINR,
      plan,
      school: updatedSchool,
    });

    const cookieOpts = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" as const };
    res.cookies.set("sp_sub_status", "active", cookieOpts);
    return res;
  } catch (err) {
    console.error("Razorpay create-subscription error:", err);
    return NextResponse.json(
      { error: "Failed to initialize Razorpay subscription." },
      { status: 500 }
    );
  }
}
