import React, { Suspense } from "react";
import { LoginClient } from "@/components/login-client";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1120]" />}>
      <LoginClient />
    </Suspense>
  );
}
