import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { SuperAdminLoginClient } from "@/components/super-admin-login-client";
import { getOptionalSessionContext } from "@/lib/session";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";

export const dynamic = "force-dynamic";

export default async function SuperAdminLoginPage() {
  const session = await getOptionalSessionContext();
  if (session) {
    if (session.user.role === "super_admin") {
      redirect("/super-admin");
    }
    redirect(`${ROLE_HOME_PATH[session.user.role]}?unauthorized=1`);
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060913]" />}>
      <SuperAdminLoginClient />
    </Suspense>
  );
}
