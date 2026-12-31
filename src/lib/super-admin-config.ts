export function getConfiguredSuperAdminEmail(): string | null {
  const raw = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  return raw ? raw : null;
}

/**
 * Verifies Super Admin authorization:
 * - Role must strictly be 'super_admin'
 * - When SUPER_ADMIN_EMAIL env var is configured, user email must match it exactly
 * - Otherwise falls back to checking role === 'super_admin'
 */
export function isAuthorizedSuperAdmin(
  email: string | undefined | null,
  role: string | undefined | null
): boolean {
  if (role !== "super_admin") return false;
  const configured = getConfiguredSuperAdminEmail();
  if (!configured) return true;
  return (email || "").trim().toLowerCase() === configured;
}
