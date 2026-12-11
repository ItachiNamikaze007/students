import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getAllowedRolesForPath,
  ROLE_HOME_PATH,
} from "@/lib/rbac-config";
import { UserRole } from "@/types/database";

function normalizeCookieRole(raw: string | undefined): UserRole | null {
  if (!raw) return null;
  if (raw === "parent") return "student";
  if (["super_admin", "principal", "teacher", "student"].includes(raw)) {
    return raw as UserRole;
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isSuperAdminLogin =
    pathname === "/super-admin/login" ||
    pathname.startsWith("/super-admin/login/");

  const isGuardedPath =
    pathname.startsWith("/super-admin") ||
    pathname.startsWith("/principal") ||
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/student") ||
    pathname.startsWith("/dashboard");

  if (!isGuardedPath) {
    return NextResponse.next();
  }

  const demoEnabled = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";

  let activeRole = demoEnabled
    ? normalizeCookieRole(request.cookies.get("sp_demo_role")?.value)
    : null;
  let subStatus = demoEnabled
    ? request.cookies.get("sp_sub_status")?.value
    : undefined;
  let trialEndsAt = demoEnabled
    ? request.cookies.get("sp_trial_ends_at")?.value
    : undefined;
  let response = NextResponse.next({ request });

  // Fall back to Supabase Auth session when configured and no demo cookie override
  if (!activeRole && isSupabaseConfigured()) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(
            cookiesToSet: Array<{
              name: string;
              value: string;
              options: CookieOptions;
            }>
          ) {
            cookiesToSet.forEach(({ name, value, options }) => {
              request.cookies.set(name, value);
              response.cookies.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, school_id")
        .eq("id", user.id)
        .single();

      if (profile) {
        activeRole = normalizeCookieRole(profile.role);
        if (profile.school_id) {
          const { data: school } = await supabase
            .from("schools")
            .select("subscription_status, trial_ends_at")
            .eq("id", profile.school_id)
            .single();
          if (school) {
            subStatus = school.subscription_status;
            trialEndsAt = school.trial_ends_at;
          }
        }
      }
    }
  }

  // Layer 2A: Unauthenticated users -> allow /super-admin/login, otherwise redirect away to /login
  if (!activeRole) {
    if (isSuperAdminLogin) {
      return response;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    if (!pathname.startsWith("/super-admin")) {
      loginUrl.searchParams.set("next", pathname);
    } else {
      loginUrl.searchParams.set("unauthorized", "1");
    }
    return NextResponse.redirect(loginUrl);
  }

  // Handle authenticated users hitting /super-admin/login
  if (isSuperAdminLogin) {
    const destUrl = request.nextUrl.clone();
    if (activeRole === "super_admin") {
      destUrl.pathname = "/super-admin";
    } else {
      destUrl.pathname = ROLE_HOME_PATH[activeRole];
      destUrl.searchParams.set("unauthorized", "1");
    }
    return NextResponse.redirect(destUrl);
  }

  // Layer 2B: Subscription Gate (Super Admin always retains access)
  if (activeRole !== "super_admin") {
    const isTrialExpired =
      subStatus === "trialing" &&
      Boolean(trialEndsAt) &&
      new Date(trialEndsAt!).getTime() < Date.now();
    const isExpired = subStatus === "expired" || isTrialExpired;

    const isBillingRoute =
      pathname.startsWith("/principal/billing") ||
      pathname.startsWith("/dashboard/billing");

    if (isExpired && !isBillingRoute) {
      const targetUrl = request.nextUrl.clone();
      if (activeRole === "principal") {
        targetUrl.pathname = "/principal/billing";
        targetUrl.searchParams.set("reason", "expired");
      } else {
        targetUrl.pathname = "/subscription-paused";
      }
      return NextResponse.redirect(targetUrl);
    }
  }

  // Layer 2C: Strict Role-to-Route Permission Check
  const allowedRoles = getAllowedRolesForPath(pathname);
  if (allowedRoles && !allowedRoles.includes(activeRole)) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = ROLE_HOME_PATH[activeRole];
    homeUrl.searchParams.set("unauthorized", "1");
    return NextResponse.redirect(homeUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/super-admin/:path*",
    "/principal/:path*",
    "/teacher/:path*",
    "/student/:path*",
    "/dashboard/:path*",
  ],
};
