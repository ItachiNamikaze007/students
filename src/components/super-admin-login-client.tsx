"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { createClient } from "@/lib/supabase/client";

type LoginStep = "credentials" | "checking_mfa" | "enroll" | "verify";

interface SuperAdminLoginClientProps {
  initialMfaPending?: boolean;
  mfaRequiredBanner?: boolean;
}

export function SuperAdminLoginClient({
  initialMfaPending = false,
  mfaRequiredBanner = false,
}: SuperAdminLoginClientProps) {
  const router = useRouter();
  const [step, setStep] = useState<LoginStep>(
    initialMfaPending ? "checking_mfa" : "credentials"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");

  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    mfaRequiredBanner
      ? "Two-factor verification (6-digit Authenticator OTP) is required to access /super-admin."
      : null
  );

  const inspectMfaState = useCallback(async () => {
    setStep("checking_mfa");
    setError(null);
    const supabase = createClient();
    if (!supabase) {
      // Demo fallback when Supabase client is not configured
      router.push("/super-admin");
      router.refresh();
      return;
    }

    try {
      const { data: aalData, error: aalErr } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalErr) {
        setError(aalErr.message || "Could not verify MFA assurance level.");
        setStep("credentials");
        return;
      }

      if (aalData?.currentLevel === "aal2") {
        router.push("/super-admin");
        router.refresh();
        return;
      }

      const { data: factors, error: factorsErr } =
        await supabase.auth.mfa.listFactors();
      if (factorsErr) {
        setError(factorsErr.message || "Failed to list MFA factors.");
        setStep("credentials");
        return;
      }

      const verifiedTotp = factors?.totp?.find((f) => f.status === "verified");
      if (verifiedTotp) {
        setFactorId(verifiedTotp.id);
        setQrCode(null);
        setTotpSecret(null);
        setOtpCode("");
        setStep("verify");
        return;
      }

      // First-time MFA setup: remove stale unverified TOTP factors before enrolling fresh QR
      const staleUnverified = (factors?.all || []).filter(
        (f) => f.factor_type === "totp" && f.status !== "verified"
      );
      for (const stale of staleUnverified) {
        await supabase.auth.mfa.unenroll({ factorId: stale.id }).catch(() => {});
      }

      const { data: enrolled, error: enrollErr } =
        await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "SchoolPulse Super Admin",
        });

      if (enrollErr || !enrolled?.id || !enrolled.totp?.qr_code) {
        setError(
          enrollErr?.message ||
            "Could not start Authenticator App enrollment. Ensure TOTP MFA is enabled in Supabase Auth."
        );
        setStep("credentials");
        return;
      }

      setFactorId(enrolled.id);
      setQrCode(enrolled.totp.qr_code);
      setTotpSecret(enrolled.totp.secret || null);
      setOtpCode("");
      setStep("enroll");
    } catch {
      setError("Network error while checking MFA status.");
      setStep("credentials");
    }
  }, [router]);

  useEffect(() => {
    if (initialMfaPending) {
      void inspectMfaState();
    }
  }, [initialMfaPending, inspectMfaState]);

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Owner email and password are required.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "super_admin",
          identifier: email.trim(),
          password,
          isDemo: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid Super Admin credentials.");
        return;
      }

      // Immediately transition to Step 2: Mandatory Supabase TOTP MFA
      await inspectMfaState();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setError("Enter the 6-digit OTP code from your Authenticator App.");
      return;
    }
    if (!factorId) {
      setError("MFA factor is missing. Please restart sign-in.");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase client is unavailable.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data: challenge, error: challengeErr } =
        await supabase.auth.mfa.challenge({ factorId });
      if (challengeErr || !challenge?.id) {
        setError(challengeErr?.message || "Failed to initiate MFA challenge.");
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: cleaned,
      });
      if (verifyErr) {
        setError(verifyErr.message || "Invalid 6-digit OTP code. Try again.");
        return;
      }

      // Refresh session so server/middleware cookies reflect aal2 immediately
      await supabase.auth.refreshSession().catch(() => {});
      router.push("/super-admin");
      router.refresh();
    } catch {
      setError("Network error verifying OTP code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCancelAndSignOut() {
    setLoading(true);
    try {
      await fetch("/api/demo/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logout: true }),
      });
      setFactorId(null);
      setQrCode(null);
      setTotpSecret(null);
      setOtpCode("");
      setPassword("");
      setError(null);
      setStep("credentials");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#060913] text-slate-100 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600 text-white shadow-lg shadow-violet-600/20">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              SchoolPulse{" "}
              <span className="text-violet-400">Platform Control</span>
            </h1>
            <p className="text-xs text-slate-400">
              Restricted SaaS Owner Authentication • TOTP MFA Enforced
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-5 shadow-2xl">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {step === "credentials"
                ? "Step 1 of 2 • Owner Credentials"
                : step === "enroll"
                ? "Step 2 of 2 • Setup Authenticator App"
                : step === "verify"
                ? "Step 2 of 2 • Verify 6-Digit OTP"
                : "Checking MFA Status..."}
            </div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2 pt-1">
              {step === "enroll" ? (
                <QrCode className="h-4 w-4 text-violet-400" />
              ) : step === "verify" ? (
                <KeyRound className="h-4 w-4 text-violet-400" />
              ) : (
                <Lock className="h-4 w-4 text-slate-400" />
              )}
              {step === "enroll"
                ? "Enroll Google Authenticator"
                : step === "verify"
                ? "Authenticator Verification"
                : "Super Admin Sign In"}
            </h2>
            <p className="text-xs text-slate-400">
              {step === "enroll"
                ? "Scan this QR code with Google Authenticator or any TOTP app, then enter the 6-digit code below."
                : step === "verify"
                ? "Open your Authenticator App and enter the current 6-digit verification code to reach /super-admin."
                : "Sign in with your authorized SaaS owner email and password, followed by mandatory TOTP verification."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {step === "checking_mfa" && (
            <div className="py-8 text-center text-xs text-slate-400">
              Verifying Authenticator App assurance level...
            </div>
          )}

          {step === "credentials" && (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Owner Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter authorized owner email"
                  className="bg-slate-950 border-slate-800 text-white placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-slate-950 border-slate-800 text-white placeholder:text-slate-500"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-violet-600 hover:bg-violet-500 text-white"
              >
                {loading ? "Authenticating..." : "Continue to MFA Verification"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          )}

          {(step === "enroll" || step === "verify") && (
            <form onSubmit={handleOtpVerify} className="space-y-4">
              {step === "enroll" && qrCode && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="rounded-lg bg-white p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrCode}
                      alt="Supabase TOTP Authenticator QR Code"
                      className="h-44 w-44"
                    />
                  </div>
                  {totpSecret && (
                    <div className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-[11px]">
                      <span className="font-mono text-slate-300 truncate">
                        {totpSecret}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(totpSecret);
                          setCopiedSecret(true);
                          setTimeout(() => setCopiedSecret(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 text-violet-400 hover:text-violet-300 shrink-0 font-semibold"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedSecret ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  6-Digit Authenticator OTP
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  className="bg-slate-950 border-slate-800 text-white text-center font-mono text-lg tracking-[0.4em] placeholder:text-slate-600"
                />
              </div>

              <Button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="w-full h-10 bg-violet-600 hover:bg-violet-500 text-white"
              >
                {loading
                  ? "Verifying OTP..."
                  : step === "enroll"
                  ? "Verify & Enable MFA"
                  : "Verify OTP & Enter Control Panel"}
                <ArrowRight className="h-4 w-4" />
              </Button>

              <button
                type="button"
                disabled={loading}
                onClick={handleCancelAndSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 pt-1"
              >
                <LogOut className="h-3.5 w-3.5" />
                Cancel &amp; Sign Out
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-800 text-center">
            <Link
              href="/login"
              className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4"
            >
              Return to School Portal Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
