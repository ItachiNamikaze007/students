import { UserRole } from "@/types/database";

export const VALID_ROLES: UserRole[] = [
  "super_admin",
  "principal",
  "teacher",
  "student",
];

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  super_admin: "/super-admin",
  principal: "/principal",
  teacher: "/teacher/attendance",
  student: "/student",
};

export const ROUTE_PERMISSIONS: Array<{
  prefix: string;
  allowedRoles: UserRole[];
}> = [
  { prefix: "/super-admin", allowedRoles: ["super_admin"] },
  { prefix: "/principal", allowedRoles: ["principal", "super_admin"] },
  { prefix: "/teacher", allowedRoles: ["teacher"] },
  { prefix: "/student", allowedRoles: ["student"] },
  // Legacy /dashboard aliases mapped cleanly
  { prefix: "/dashboard/principal", allowedRoles: ["principal", "super_admin"] },
  { prefix: "/dashboard/billing", allowedRoles: ["principal", "super_admin"] },
  { prefix: "/dashboard/classes", allowedRoles: ["principal", "teacher", "super_admin"] },
  { prefix: "/dashboard/reports", allowedRoles: ["principal", "teacher", "super_admin"] },
  { prefix: "/dashboard/notices", allowedRoles: ["principal", "teacher", "student", "super_admin"] },
  { prefix: "/dashboard/leaves", allowedRoles: ["principal", "teacher", "student", "super_admin"] },
  { prefix: "/dashboard/teacher", allowedRoles: ["teacher"] },
  { prefix: "/dashboard/parent", allowedRoles: ["student"] },
];

export function isValidRole(value: unknown): value is UserRole {
  return typeof value === "string" && VALID_ROLES.includes(value as UserRole);
}

export function getAllowedRolesForPath(pathname: string): UserRole[] | null {
  for (const entry of ROUTE_PERMISSIONS) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      return entry.allowedRoles;
    }
  }
  return null;
}
