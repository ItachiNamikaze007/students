import { NextRequest, NextResponse } from "next/server";
import {
  createTrialSchoolInDemoStore,
  getDemoStore,
  updateSubscriptionInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { PRICING_PLANS } from "@/lib/plans";
import { BoardType, PlanTier, SubscriptionStatus } from "@/types/database";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { getAllSchoolsAsync } from "@/lib/live-data";

function computeMonthlyRevenueINR(schools: Array<{ plan_tier: string; subscription_status: string }>) {
  const planPrices = new Map<string, number>(PRICING_PLANS.map((p) => [p.id, p.priceINR]));
  return schools.reduce((acc, s) => {
    if (s.subscription_status === "active" && s.plan_tier !== "trial") {
      return acc + (planPrices.get(s.plan_tier) || 0);
    }
    return acc;
  }, 0);
}

export async function GET() {
  const auth = await requireApiRole(["super_admin"]);
  if (!auth.ok) return auth.response;

  const data = await getAllSchoolsAsync();
  return NextResponse.json({
    schools: data.schools,
    monthlyRevenueINR: computeMonthlyRevenueINR(data.schools),
    totalStudents: data.totalStudents,
    totalWhatsAppLogs: data.totalWhatsAppLogs,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["super_admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      schoolName?: string;
      board?: BoardType;
      city?: string;
      principalName?: string;
      email?: string;
      phone?: string;
      planTier?: PlanTier;
    };

    if (!body.schoolName?.trim() || !body.city?.trim() || !body.principalName?.trim() || !body.email?.trim()) {
      return NextResponse.json(
        { error: "schoolName, city, principalName, and email are required." },
        { status: 400 }
      );
    }

    const board: BoardType =
      body.board && ["CBSE", "ICSE", "State"].includes(body.board)
        ? body.board
        : "CBSE";
    const planTier: PlanTier =
      body.planTier && ["trial", "starter", "pro", "enterprise"].includes(body.planTier)
        ? body.planTier
        : "pro";

    if (!isDemoMode()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase Service Role not configured." },
          { status: 500 }
        );
      }

      const { data: school, error: schoolErr } = await admin
        .from("schools")
        .insert({
          name: body.schoolName.trim(),
          board,
          city: body.city.trim(),
          plan_tier: planTier,
          subscription_status: planTier === "trial" ? "trialing" : "active",
        })
        .select("*")
        .single();

      if (schoolErr || !school) {
        return NextResponse.json(
          { error: schoolErr?.message || "Failed to create school." },
          { status: 500 }
        );
      }

      const email = body.email.trim().toLowerCase();
      const generatedPassword = `Principal@${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
        email,
        password: generatedPassword,
        email_confirm: false,
      });

      if (authErr || !authUser.user) {
        return NextResponse.json(
          { error: authErr?.message || "Failed to create principal auth user." },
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
        // Admin creation stays intact even if SMTP rate-limit triggers
      }

      const { data: principal } = await admin
        .from("profiles")
        .insert({
          id: authUser.user.id,
          school_id: school.id,
          role: "principal",
          full_name: body.principalName.trim(),
          phone: body.phone || "+91 98000 00000",
          email: body.email.trim().toLowerCase(),
          employee_id: "PR-001",
        })
        .select("*")
        .single();

      // Seed default Class 10-A & welcome notice
      await admin.from("classes").insert({
        school_id: school.id,
        grade: "Class 10",
        section: "A",
      });
      await admin.from("notices").insert({
        school_id: school.id,
        title: `Welcome to SchoolPulse AMS! Workspace active for ${school.name} (2026–27 Session).`,
        category: "Exam",
        posted_by_name: body.principalName.trim(),
        posted_by_role: "principal",
      });

      return NextResponse.json(
        {
          ok: true,
          school,
          principal,
          credentials: { email: body.email.trim().toLowerCase(), password: generatedPassword },
        },
        { status: 201 }
      );
    }

    const { school, principal } = createTrialSchoolInDemoStore({
      schoolName: body.schoolName,
      board,
      city: body.city,
      principalName: body.principalName,
      email: body.email,
      phone: body.phone || "+91 98000 00000",
      planTier,
      subscriptionStatus: planTier === "trial" ? "trialing" : "active",
    });

    return NextResponse.json({ ok: true, school, principal }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create school and principal." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiRole(["super_admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      schoolId?: string;
      status?: SubscriptionStatus;
    };

    if (
      !body.schoolId ||
      !body.status ||
      !["trialing", "active", "expired"].includes(body.status)
    ) {
      return NextResponse.json(
        { error: "schoolId and valid subscription status are required." },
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

      const { data: updated, error } = await admin
        .from("schools")
        .update({ subscription_status: body.status })
        .eq("id", body.schoolId)
        .select("*")
        .single();

      if (error || !updated) {
        return NextResponse.json({ error: "School not found." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, school: updated });
    }

    const updated = updateSubscriptionInDemoStore({
      schoolId: body.schoolId,
      status: body.status,
    });
    if (!updated) {
      return NextResponse.json({ error: "School not found." }, { status: 404 });
    }

    const res = NextResponse.json({ ok: true, school: updated });
    const cookieOpts = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" as const };
    if (body.schoolId === auth.session.school.id) {
      res.cookies.set("sp_sub_status", updated.subscription_status, cookieOpts);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to update school subscription." },
      { status: 500 }
    );
  }
}
