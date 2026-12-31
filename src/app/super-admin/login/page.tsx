import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { SuperAdminLoginClient } from "@/components/super-admin-login-client";
import { getOptionalSessionContext } from "@/lib/session";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isAuthorizedSuperAdmin } from "@/lib/super-admin-config";

export const dynamic = "force-dynamic";

export default async function SuperAdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mfa?: string }>;
}) {
  const resolved = await searchParams;
  const session = await getOptionalSessionContext();
  let initialMfaPending = false;

  if (session) {
    if (session.user.role !== "super_admin") {
      redirect(`${ROLE_HOME_PATH[session.user.role]}?unauthorized=1`);
    }
    if (!isAuthorizedSuperAdmin(session.user.email, session.user.role)) {
      redirect("/login?unauthorized=1");
    }

    if (session.mode === "supabase") {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data: aalData } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalData?.currentLevel === "aal2") {
          redirect("/super-admin");
        }
        initialMfaPending = true;
      }
    } else {
      redirect("/super-admin");
    }
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060913]" />}>
      <SuperAdminLoginClient
        initialMfaPending={initialMfaPending}
        mfaRequiredBanner={resolved.mfa === "required"}
      />
    </Suspense>
  );
}
