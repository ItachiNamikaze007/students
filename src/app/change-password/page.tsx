import React from "react";
import { redirect } from "next/navigation";
import { ChangePasswordClient } from "@/components/change-password-client";
import { getOptionalSessionContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string }>;
}) {
  const session = await getOptionalSessionContext();
  if (!session) {
    redirect("/login");
  }
  const resolved = await searchParams;

  return (
    <ChangePasswordClient
      userName={session.user.full_name}
      userEmail={session.user.email}
      userRole={session.user.role}
      isForcedFirstLogin={Boolean(session.user.must_change_password)}
      isRecovery={resolved.recovery === "1"}
    />
  );
}
