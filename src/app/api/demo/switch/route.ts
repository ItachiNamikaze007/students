import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_SCHOOL_ID,
  getDemoStore,
  updateSubscriptionInDemoStore,
} from "@/lib/demo-store";
import {
  COOKIE_PROFILE_ID,
  COOKIE_ROLE,
  COOKIE_SCHOOL_ID,
  COOKIE_STUDENT_ID,
} from "@/lib/session";
import { SubscriptionStatus, UserRole } from "@/types/database";
import { isValidRole, ROLE_HOME_PATH } from "@/lib/rbac-config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role?: UserRole | "parent";
      studentId?: string;
      schoolId?: string;
      subscriptionStatus?: SubscriptionStatus;
      logout?: boolean;
    };

    if (body.logout) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut();
      }
      const res = NextResponse.json({ ok: true, loggedOut: true });
      res.cookies.delete(COOKIE_ROLE);
      res.cookies.delete(COOKIE_SCHOOL_ID);
      res.cookies.delete(COOKIE_STUDENT_ID);
      res.cookies.delete(COOKIE_PROFILE_ID);
      res.cookies.delete("sp_sub_status");
      res.cookies.delete("sp_trial_ends_at");
      res.cookies.delete("sp_mw_ctx");
      return res;
    }

    const mappedRole = body.role === "parent" ? "student" : body.role;
    const res = NextResponse.json({
      ok: true,
      role: mappedRole,
      redirectPath:
        mappedRole && isValidRole(mappedRole)
          ? ROLE_HOME_PATH[mappedRole]
          : undefined,
    });

    const cookieOpts = { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax" as const };

    if (mappedRole && isValidRole(mappedRole)) {
      res.cookies.set(COOKIE_ROLE, mappedRole, cookieOpts);
    }

    const targetSchoolId =
      body.schoolId || req.cookies.get(COOKIE_SCHOOL_ID)?.value || DEMO_SCHOOL_ID;
    if (body.schoolId) {
      res.cookies.set(COOKIE_SCHOOL_ID, body.schoolId, cookieOpts);
    }

    if (body.studentId) {
      res.cookies.set(COOKIE_STUDENT_ID, body.studentId, cookieOpts);
    }

    if (body.subscriptionStatus) {
      const updated = updateSubscriptionInDemoStore({
        schoolId: targetSchoolId,
        status: body.subscriptionStatus,
      });
      if (updated) {
        res.cookies.set("sp_sub_status", updated.subscription_status, cookieOpts);
        res.cookies.set("sp_trial_ends_at", updated.trial_ends_at, cookieOpts);
      }
    } else {
      const store = getDemoStore();
      const school =
        store.schools.find((s) => s.id === targetSchoolId) || store.schools[0];
      if (school) {
        res.cookies.set("sp_sub_status", school.subscription_status, cookieOpts);
        res.cookies.set("sp_trial_ends_at", school.trial_ends_at, cookieOpts);
      }
    }

    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
