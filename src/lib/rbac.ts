import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { UserRole } from "@/types/database";
import { getOptionalSessionContext, SessionContext } from "./session";
import {
  getAllowedRolesForPath,
  isValidRole,
  ROLE_HOME_PATH,
  ROUTE_PERMISSIONS,
  VALID_ROLES,
} from "./rbac-config";

export {
  getAllowedRolesForPath,
  isValidRole,
  ROLE_HOME_PATH,
  ROUTE_PERMISSIONS,
  VALID_ROLES,
};

export function assertSchoolScope(
  userSchoolId: string,
  targetSchoolId: string,
  role?: UserRole
): void {
  if (role === "super_admin") return;
  if (!userSchoolId || !targetSchoolId || userSchoolId !== targetSchoolId) {
    throw new Error("FORBIDDEN_CROSS_SCHOOL_ACCESS");
  }
}

/**
 * Server Component RBAC Guard:
 * - Unauthenticated -> redirects to /login
 * - Wrong role -> redirects to ROLE_HOME_PATH[role]?unauthorized=1
 */
export async function requireRole(
  allowedRoles: UserRole[]
): Promise<SessionContext> {
  const session = await getOptionalSessionContext();
  if (!session) {
    redirect("/login");
  }
  if (!allowedRoles.includes(session.user.role)) {
    redirect(`${ROLE_HOME_PATH[session.user.role]}?unauthorized=1`);
  }
  return session;
}

/**
 * API Route RBAC Guard:
 * - Unauthenticated -> HTTP 401
 * - Wrong role -> HTTP 403 Forbidden
 */
export async function requireApiRole(
  allowedRoles: UserRole[],
  targetSchoolId?: string
): Promise<
  | { ok: true; session: SessionContext }
  | { ok: false; response: NextResponse }
> {
  const session = await getOptionalSessionContext();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(session.user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Forbidden: Role '${session.user.role}' lacks permission for this endpoint.`,
        },
        { status: 403 }
      ),
    };
  }

  if (targetSchoolId) {
    try {
      assertSchoolScope(session.school.id, targetSchoolId, session.user.role);
    } catch {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Forbidden: Cross-school tenant access denied." },
          { status: 403 }
        ),
      };
    }
  }

  return { ok: true, session };
}
