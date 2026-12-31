"use client";

import React, { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  GraduationCap,
  Lock,
  MessageSquare,
  School,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { UserRole } from "@/types/database";
import { cn } from "@/lib/utils";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";

type RoleTab = "student" | "teacher" | "principal";

const ROLE_TABS: Array<{
  id: RoleTab;
  label: string;
  identifierLabel: string;
  identifierPlaceholder: string;
}> = [
  {
    id: "student",
    label: "Student",
    identifierLabel: "Roll No / Admission ID or Email",
    identifierPlaceholder: "DPMS-10A-01 or aarav.verma@student.dpms.in",
  },
  {
    id: "teacher",
    label: "Teacher",
    identifierLabel: "Teacher Email / Employee ID",
    identifierPlaceholder: "anita.sharma@dpmsgwalior.edu.in or TCH-101",
  },
  {
    id: "principal",
    label: "Principal",
    identifierLabel: "Principal Email",
    identifierPlaceholder: "principal@dpmsgwalior.edu.in",
  },
];

const FEATURE_CARDS = [
  {
    title: "Attendance Tracking",
    desc: "Default-present 30-second roll-call grid per section",
    icon: ClipboardCheck,
    color: "text-emerald-400",
  },
  {
    title: "Parent WhatsApp Alerts",
    desc: "Instant bilingual absence alerts with 1-click fallback",
    icon: MessageSquare,
    color: "text-sky-400",
  },
  {
    title: "Exam & Marks Portal",
    desc: "3-term CBSE/ICSE gradebook with formal A4 marksheets",
    icon: BookOpenCheck,
    color: "text-amber-400",
  },
  {
    title: "Class Management",
    desc: "Scoped teacher & subject assignments across grades",
    icon: School,
    color: "text-violet-400",
  },
  {
    title: "Shortage Analytics",
    desc: "75% CBSE compliance radar & CSV/PDF defaulter export",
    icon: BarChart3,
    color: "text-rose-400",
  },
  {
    title: "Student Management",
    desc: "Single enrollment, bulk CSV import & session promotion",
    icon: Users,
    color: "text-teal-400",
  },
];

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const verifiedParam = searchParams.get("verified") === "1";
  const errorParam = searchParams.get("error");

  const [activeTab, setActiveTab] = useState<RoleTab>("student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const tabConfig = ROLE_TABS.find((t) => t.id === activeTab)!;

  async function completeLogin(
    role: UserRole,
    customIdentifier: string,
    customPassword: string
  ) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          identifier: customIdentifier,
          password: customPassword,
          isDemo: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials for selected role.");
        return;
      }

      const home = ROLE_HOME_PATH[role];
      const target = data.mustChangePassword
        ? "/change-password"
        : data.redirectPath === "/change-password"
        ? "/change-password"
        : nextParam &&
          (nextParam === home || nextParam.startsWith(`${home}/`))
        ? nextParam
        : home;

      router.push(target);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim()) {
      setError(`Please enter your ${tabConfig.identifierLabel}.`);
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    await completeLogin(activeTab, identifier.trim(), password);
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    const targetId = forgotEmail.trim() || identifier.trim();
    if (!targetId) {
      setForgotMsg("Please enter your registered email address or Login ID.");
      return;
    }
    setForgotLoading(true);
    setForgotMsg(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: targetId, role: activeTab }),
      });
      const data = await res.json();
      setForgotMsg(
        data.message ||
          data.error ||
          "Password reset instructions have been processed."
      );
    } catch {
      setForgotMsg("Network error sending reset email.");
    } finally {
      setForgotLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#0b1120] text-slate-100">
      {/* Left Panel (Dark Slate #0f172a) */}
      <div className="lg:col-span-6 bg-[#0f172a] border-b lg:border-b-0 lg:border-r border-slate-800/80 px-6 py-10 sm:px-12 lg:py-14 flex flex-col justify-between">
        <div className="space-y-8 max-w-xl mx-auto lg:mx-0 w-full">
          {/* Emblem & Title */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                SchoolPulse <span className="text-emerald-400">AMS</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Smart School Attendance &amp; Academic Management System
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">
              <GraduationCap className="h-3.5 w-3.5" />
              Indian K-12 Multi-Tenant SaaS • Session 2026–27
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-100 leading-snug">
              Built for CBSE, ICSE &amp; State Board Schools across India
            </h2>
          </div>

          {/* 2x3 Grid of 6 Crisp Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {FEATURE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1.5 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Icon className={cn("h-4 w-4 shrink-0", card.color)} />
                    <h3 className="text-sm font-semibold text-white">
                      {card.title}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 max-w-xl mx-auto lg:mx-0 w-full">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            3-Layer RBAC + Supabase RLS Isolated
          </span>
          <span>75% Minimum Compliance Engine</span>
        </div>
      </div>

      {/* Right Panel (Deep Navy #0b1120) */}
      <div className="lg:col-span-6 bg-[#0b1120] px-6 py-10 sm:px-12 flex items-center justify-center">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-emerald-400">
              <Lock className="h-3.5 w-3.5" />
              Role-Isolated Secure Portal
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Sign in to your account
            </h2>
            <p className="text-sm text-slate-400">
              Select your role tab below to access your school workspace.
            </p>
            {nextParam && (
              <p className="text-xs text-amber-400">
                Please sign in with an authorized account to access{" "}
                <code>{nextParam}</code>.
              </p>
            )}
          </div>

          {/* 3 Public Role Tabs: Student, Teacher, Principal */}
          <div
            role="tablist"
            aria-label="Select Role"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-1"
          >
            {ROLE_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError(null);
                  }}
                  className={cn(
                    "rounded-lg py-2 px-2 text-xs font-semibold transition-all text-center",
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-slate-800/70"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Login Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5 shadow-xl">
            {verifiedParam && (
              <div
                data-testid="email-verified-banner"
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
              >
                Email verified successfully! You may now sign in with your credentials.
              </div>
            )}

            {(error || errorParam === "verification_failed" || errorParam === "unverified") && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error ||
                  (errorParam === "unverified"
                    ? "Please verify your email address before signing in."
                    : "Email verification link is invalid or expired. Please request a new link.")}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  {tabConfig.identifierLabel}
                </label>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={tabConfig.identifierPlaceholder}
                  className="bg-slate-950 border-slate-800 text-white placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Password
                </label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-slate-950 border-slate-800 text-white placeholder:text-slate-500"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                {loading ? "Signing in..." : `Sign in as ${tabConfig.label}`}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="pt-2 border-t border-slate-800 space-y-3">
              <button
                type="button"
                data-testid="forgot-password-link"
                onClick={() => {
                  setForgotOpen((v) => !v);
                  setForgotMsg(null);
                  if (!forgotEmail && identifier) setForgotEmail(identifier);
                }}
                className="w-full text-center text-xs font-medium text-emerald-400 hover:text-emerald-300 underline underline-offset-4"
              >
                Forgot Password?
              </button>

              {forgotOpen && (
                <form
                  onSubmit={handleForgotPassword}
                  data-testid="forgot-password-form"
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5"
                >
                  <p className="text-[11px] text-slate-400">
                    Enter your registered email or Login ID to receive a reset link
                    via Supabase Auth.
                  </p>
                  <Input
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder={tabConfig.identifierPlaceholder}
                    className="h-9 bg-slate-900 border-slate-800 text-xs text-white placeholder:text-slate-500"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={forgotLoading}
                    className="w-full"
                  >
                    {forgotLoading ? "Sending reset link..." : "Send Reset Link"}
                  </Button>
                  {forgotMsg && (
                    <p className="text-[11px] text-emerald-300">{forgotMsg}</p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
