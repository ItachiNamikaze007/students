import { redirect } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { SuperAdminClient } from "@/components/super-admin-client";
import { getAllSchoolsAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isAuthorizedSuperAdmin } from "@/lib/super-admin-config";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const session = await requireRole(["super_admin"]);

  if (!isAuthorizedSuperAdmin(session.user.email, session.user.role)) {
    redirect("/login?unauthorized=1");
  }

  // Defense-in-depth: enforce MFA aal2 in live Supabase mode
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data: aalData } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalData?.currentLevel !== "aal2") {
        redirect("/super-admin/login?mfa=required");
      }
    }
  }

  const { schools, totalStudents, totalWhatsAppLogs } = await getAllSchoolsAsync();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <SuperAdminClient
          schools={schools}
          totalStudents={totalStudents}
          totalWhatsAppLogs={totalWhatsAppLogs}
        />
      </main>
    </div>
  );
}
