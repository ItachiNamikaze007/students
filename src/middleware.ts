import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getAllowedRolesForPath,
  ROLE_HOME_PATH,
} from "@/lib/rbac-config";
import { UserRole } from "@/types/database";
import { isAuthorizedSuperAdmin } from "@/lib/super-admin-config";

export const COOKIE_MW_CTX = "sp_mw_ctx";

function normalizeCookieRole(raw: string | undefined): UserRole | null {
  if (!raw) return null;
  if (raw === "parent") return "student";
  if (["super_admin", "principal", "teacher", "student"].includes(raw)) {
    return raw as UserRole;
  }
  return null;
}

const STATIC_EXT_RE = /\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2|ttf|txt)$/i;

function getCacheSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "schoolpulse-mw-fallback-key"
  );
}

async function signPayload(payloadB64: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getCacheSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return Buffer.from(sig).toString("base64url");
}

async function verifySignedCtx(
  rawCookie: string | undefined
): Promise<{
  role: UserRole;
  subStatus?: string;
  trialEndsAt?: string;
  mustChangePassword?: boolean;
} | null> {
  if (!rawCookie || !rawCookie.includes(".")) return null;
  const [payloadB64, sig] = rawCookie.split(".");
  if (!payloadB64 || !sig) return null;
  try {
    const expected = await signPayload(payloadB64);
    if (sig !== expected) return null;
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as {
      role?: string;
      subStatus?: string;
      trialEndsAt?: string;
      mustChangePassword?: boolean;
      exp?: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    const role = normalizeCookieRole(decoded.role);
    if (!role) return null;
    return {
      role,
      subStatus: decoded.subStatus,
      trialEndsAt: decoded.trialEndsAt,
      mustChangePassword: Boolean(decoded.mustChangePassword),
    };
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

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
  let mustChangePassword = false;
  let response = NextResponse.next({ request });

  const hasSupabaseToken = request.cookies
    .getAll()
    .some((c) => c.name.includes("auth-token") && Boolean(c.value));

  const isSuperAdminRoute =
    pathname.startsWith("/super-admin") && !isSuperAdminLogin;

  // Fall back to Supabase Auth session when configured and no demo cookie override
  if (!activeRole && isSupabaseConfigured() && hasSupabaseToken) {
    // Fast-path: reuse HMAC-signed RBAC context cookie for 60s for non-super-admin routes
    // /super-admin routes ALWAYS verify live Supabase MFA aal2 below
    const cached = !isSuperAdminRoute
      ? await verifySignedCtx(request.cookies.get(COOKIE_MW_CTX)?.value)
      : null;
    if (cached) {
      activeRole = cached.role;
      subStatus = cached.subStatus;
      trialEndsAt = cached.trialEndsAt;
      mustChangePassword = Boolean(cached.mustChangePassword);
    } else {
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

      if (user && user.email_confirmed_at) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role, is_active, must_change_password, school:schools(subscription_status, trial_ends_at)")
          .eq("id", user.id)
          .single();

        if (profile && profile.is_active !== false) {
          const resolvedRole = normalizeCookieRole(profile.role);

          // Restrict Super Admin strictly to SUPER_ADMIN_EMAIL (fallback to role === 'super_admin')
          if (
            resolvedRole === "super_admin" &&
            !isAuthorizedSuperAdmin(user.email, resolvedRole)
          ) {
            const deniedUrl = request.nextUrl.clone();
            deniedUrl.pathname = "/login";
            deniedUrl.searchParams.set("unauthorized", "1");
            return NextResponse.redirect(deniedUrl);
          }

          activeRole = resolvedRole;
          mustChangePassword = Boolean(profile.must_change_password);
          const schoolObj = Array.isArray(profile.school)
            ? profile.school[0]
            : profile.school;
          if (schoolObj) {
            subStatus = schoolObj.subscription_status;
            trialEndsAt = schoolObj.trial_ends_at;
          }

          // Mandatory TOTP MFA (aal2) enforcement on /super-admin routes
          if (isSuperAdminRoute && activeRole === "super_admin") {
            const { data: aalData } =
              await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
            if (aalData?.currentLevel !== "aal2") {
              const mfaUrl = request.nextUrl.clone();
              mfaUrl.pathname = "/super-admin/login";
              mfaUrl.searchParams.set("mfa", "required");
              return NextResponse.redirect(mfaUrl);
            }
          }

          if (activeRole && !isSuperAdminRoute) {
            const payloadB64 = Buffer.from(
              JSON.stringify({
                role: activeRole,
                subStatus,
                trialEndsAt,
                mustChangePassword,
                exp: Date.now() + 60_000,
              })
            ).toString("base64url");
            const sig = await signPayload(payloadB64);
            response.cookies.set(COOKIE_MW_CTX, `${payloadB64}.${sig}`, {
              httpOnly: true,
              sameSite: "lax",
              path: "/",
              maxAge: 60,
            });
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
      // Allow /super-admin/login to render Step 2 MFA verify/enroll unless already aal2
      if (isSupabaseConfigured() && hasSupabaseToken) {
        return response;
      }
      destUrl.pathname = "/super-admin";
    } else {
      destUrl.pathname = ROLE_HOME_PATH[activeRole];
      destUrl.searchParams.set("unauthorized", "1");
    }
    return NextResponse.redirect(destUrl);
  }

  // Force first-login password change before allowing access to dashboards
  if (mustChangePassword && pathname !== "/change-password") {
    const changeUrl = request.nextUrl.clone();
    changeUrl.pathname = "/change-password";
    return NextResponse.redirect(changeUrl);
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
