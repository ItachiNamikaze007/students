"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  GraduationCap,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import { PRICING_PLANS } from "@/lib/plans";
import { formatINR } from "@/lib/utils";
import { BoardType, UserRole } from "@/types/database";

export function LandingClient() {
  const router = useRouter();
  const [trialOpen, setTrialOpen] = useState(false);
  const [demoLoading, setDemoLoading] = useState<UserRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    schoolName: "",
    board: "CBSE" as BoardType,
    city: "",
    principalName: "",
    email: "",
    phone: "",
  });

  async function enterDemo(role: UserRole, targetPath: string) {
    setDemoLoading(role);
    try {
      await fetch("/api/demo/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          schoolId: "11111111-1111-4111-8111-111111111111",
        }),
      });
      router.push(targetPath);
      router.refresh();
    } finally {
      setDemoLoading(null);
    }
  }

  async function handleStartTrial(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to create trial school.");
        return;
      }
      setTrialOpen(false);
      router.push("/principal");
      router.refresh();
    } catch {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Activity className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="truncate">
              <span className="font-bold text-sm sm:text-base tracking-tight">
                SchoolPulse <span className="text-emerald-500">AMS</span>
              </span>
              <span className="hidden md:inline-block ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Session 2026–27
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <a
              href="#pricing"
              className="hidden md:inline-block text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-500"
            >
              Pricing (INR)
            </a>
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              disabled={demoLoading !== null}
              onClick={() => enterDemo("teacher", "/teacher")}
            >
              {demoLoading === "teacher" ? "Opening..." : "Live Demo"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="hidden md:inline-flex"
              onClick={() => router.push("/login")}
            >
              Login
            </Button>
            <Button
              size="sm"
              className="px-2.5 sm:px-3 text-xs sm:text-sm"
              onClick={() => setTrialOpen(true)}
            >
              <span className="sm:hidden">Free Trial</span>
              <span className="hidden sm:inline">Start 14-Day Free Trial</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                Built for Indian K-12 Schools • CBSE, ICSE & State Boards
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white">
                30-Second Roll Call &amp;{" "}
                <span className="text-emerald-500">Instant Parent WhatsApp Alerts</span>
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-slate-600 dark:text-slate-400">
                Replace paper registers with multi-tenant SaaS attendance built for
                Class 1 to Class 12. Track 75% board compliance automatically, alert
                Principals at 10 AM for pending classes, and empower parents with a
                live mobile portal.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  size="lg"
                  onClick={() => setTrialOpen(true)}
                  className="shadow-lg shadow-emerald-600/20"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  disabled={demoLoading !== null}
                  onClick={() => enterDemo("principal", "/principal")}
                >
                  {demoLoading === "principal"
                    ? "Loading Demo School..."
                    : "Explore Live Demo Preview"}
                </Button>
              </div>

              {/* Quick 1-click Role Previews */}
              <div className="pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                  1-Click Preview — Delhi Public Model School, Gwalior:
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={demoLoading !== null}
                    onClick={() => enterDemo("principal", "/principal")}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                    Principal Control Center
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={demoLoading !== null}
                    onClick={() => enterDemo("teacher", "/teacher")}
                  >
                    <Clock className="h-3.5 w-3.5 text-emerald-500" />
                    Teacher 30s Attendance Grid
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={demoLoading !== null}
                    onClick={() => enterDemo("student", "/student")}
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-sky-500" />
                    Student &amp; Parent Portal
                  </Button>
                </div>
              </div>
            </div>

            {/* Right Interactive Preview Card */}
            <div className="lg:col-span-5">
              <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/60 px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Live Snapshot • Class 10-A
                    </span>
                  </div>
                  <Badge variant="success">CBSE 75% Compliant</Badge>
                </div>
                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Present</p>
                      <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">27</p>
                    </div>
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-center">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Absent</p>
                      <p className="text-xl font-bold text-rose-600 dark:text-rose-400">2</p>
                    </div>
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-center">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Late</p>
                      <p className="text-xl font-bold text-amber-600 dark:text-amber-400">1</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                        <MessageSquare className="h-3.5 w-3.5" />
                        Auto-WhatsApp Triggered
                      </span>
                      <span className="text-slate-500">08:42 AM</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      &ldquo;Dear Mr. Pankaj Agrawal, your ward Ishita Agrawal (Class 10-A,
                      Roll #4) was marked ABSENT today. Attendance: 68.0% (Below 75% CBSE
                      threshold).&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300">
                      <BellRing className="h-4 w-4" />
                      10 AM Principal Alert: 2 Pending Classes
                    </span>
                    <span className="font-semibold">10-A, 10-B</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <Clock className="h-7 w-7 text-emerald-500 mb-2" />
              <CardTitle>Default-Present 30s Grid</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 dark:text-slate-400">
              All students start in Emerald Green as Present. Teachers tap only the
              2–3 absent or late roll numbers and submit in under 30 seconds.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <MessageSquare className="h-7 w-7 text-sky-500 mb-2" />
              <CardTitle>Interakt / AiSensy WhatsApp</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 dark:text-slate-400">
              Instant automated parent notifications on absence with live 75%
              attendance standing—cutting truancy and office phone calls by 80%.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Users className="h-7 w-7 text-amber-500 mb-2" />
              <CardTitle>Strict Multi-Tenant RLS</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 dark:text-slate-400">
              Every school is 100% isolated with PostgreSQL Row-Level Security
              (`school_id`), Razorpay INR subscriptions, and CSV student imports.
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Pricing Section */}
      <section
        id="pricing"
        className="border-t border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
            <Badge variant="info">Transparent INR Pricing • Razorpay Auto-Pay</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Simple Plans Built for Indian Schools
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Start with a full-featured 14-day free trial. No credit card required.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {PRICING_PLANS.map((plan) => (
              <Card
                key={plan.id}
                className={
                  plan.badge
                    ? "border-emerald-500/60 ring-1 ring-emerald-500/30 relative"
                    : ""
                }
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xl">{plan.name}</CardTitle>
                    {plan.badge && <Badge variant="success">{plan.badge}</Badge>}
                  </div>
                  <div className="pt-3 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
                      {formatINR(plan.priceINR)}
                    </span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      /month
                    </span>
                  </div>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 pt-1">
                    {plan.maxStudents
                      ? `Up to ${plan.maxStudents.toLocaleString("en-IN")} students`
                      : "Unlimited students"}
                    {plan.whatsappAlerts ? " + WhatsApp Alerts" : ""}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 pt-1">
                    {plan.tagline}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2.5 text-sm">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span className="text-slate-700 dark:text-slate-300">
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={plan.badge ? "default" : "outline"}
                    onClick={() => setTrialOpen(true)}
                  >
                    Start 14-Day Free Trial
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Start 14-Day Free Trial Onboarding Modal */}
      <Modal
        open={trialOpen}
        onClose={() => setTrialOpen(false)}
        title="Start Your School's 14-Day Free Trial"
        description="Provision an isolated multi-tenant workspace for Academic Session 2026–27."
      >
        <form onSubmit={handleStartTrial} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              School Name *
            </label>
            <Input
              required
              placeholder="e.g., St. Xavier's Senior Secondary School"
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Education Board *
              </label>
              <select
                value={form.board}
                onChange={(e) =>
                  setForm({ ...form, board: e.target.value as BoardType })
                }
                className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="CBSE">CBSE</option>
                <option value="ICSE">ICSE</option>
                <option value="State">State Board</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                City *
              </label>
              <Input
                required
                placeholder="e.g., Indore"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Principal / Admin Full Name *
            </label>
            <Input
              required
              placeholder="e.g., Dr. Meenakshi Iyer"
              value={form.principalName}
              onChange={(e) =>
                setForm({ ...form, principalName: e.target.value })
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Official Email *
              </label>
              <Input
                type="email"
                required
                placeholder="principal@school.edu.in"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                WhatsApp / Phone
              </label>
              <Input
                placeholder="+91 98260 XXXXX"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTrialOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating School Workspace..." : "Create Free Trial Workspace"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
