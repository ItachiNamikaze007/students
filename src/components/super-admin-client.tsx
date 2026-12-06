"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  IndianRupee,
  MessageSquare,
  Plus,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import { BoardType, PlanTier, School, SubscriptionStatus } from "@/types/database";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PRICING_PLANS } from "@/lib/plans";

interface SuperAdminClientProps {
  schools: School[];
  totalStudents: number;
  totalWhatsAppLogs: number;
}

export function SuperAdminClient({
  schools,
  totalStudents,
  totalWhatsAppLogs,
}: SuperAdminClientProps) {
  const router = useRouter();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [form, setForm] = useState({
    schoolName: "",
    board: "CBSE" as BoardType,
    city: "",
    principalName: "",
    email: "",
    phone: "",
    planTier: "pro" as PlanTier,
  });

  const planPrices = new Map(PRICING_PLANS.map((p) => [p.id, p.priceINR]));
  const monthlyRevenueINR = schools.reduce((acc, s) => {
    if (s.subscription_status === "active" && s.plan_tier !== "trial") {
      return acc + (planPrices.get(s.plan_tier) || 0);
    }
    return acc;
  }, 0);

  async function handleToggleStatus(schoolId: string, status: SubscriptionStatus) {
    setUpdatingId(schoolId);
    try {
      await fetch("/api/schools", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId, status }),
      });
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCreateSchool(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Failed to create school.");
        return;
      }
      setCreateOpen(false);
      setForm({
        schoolName: "",
        board: "CBSE",
        city: "",
        principalName: "",
        email: "",
        phone: "",
        planTier: "pro",
      });
      router.refresh();
    } catch {
      setCreateError("Network error creating school.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="info" className="mb-2">
            SaaS Owner • Highest Authority
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight">
            Super Admin Platform Control
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Onboard K-12 schools, monitor monthly INR recurring revenue, and enforce tenant locks
          </p>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New School + Principal
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Onboarded Schools
            </CardTitle>
            <Building2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{schools.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Monthly INR Revenue
            </CardTitle>
            <IndianRupee className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatINR(monthlyRevenueINR)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Active paid subscriptions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Platform Students
            </CardTitle>
            <Users className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalStudents}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              WhatsApp Dispatches
            </CardTitle>
            <MessageSquare className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalWhatsAppLogs}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Tenant Schools &amp; Subscription Controls
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {schools.map((s) => {
            const isSuspended = s.subscription_status === "expired";
            return (
              <div
                key={s.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{s.name}</span>
                    <Badge variant="default">{s.board}</Badge>
                    <Badge variant={isSuspended ? "danger" : "success"}>
                      {isSuspended ? "SUSPENDED" : "ACTIVE"} ({s.subscription_status.toUpperCase()})
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {s.city} • Tier: {s.plan_tier.toUpperCase()} • Cycle ref:{" "}
                    {s.razorpay_sub_id || `Trial ends ${formatDateIN(s.trial_ends_at)}`}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={s.subscription_status === "active" ? "outline" : "default"}
                    disabled={updatingId === s.id}
                    onClick={() => handleToggleStatus(s.id, "active")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Set Active
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={updatingId === s.id || isSuspended}
                    onClick={() => handleToggleStatus(s.id, "expired")}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Suspend School
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New School & Principal Account"
        description="Provision an isolated multi-tenant K-12 school workspace."
      >
        <form onSubmit={handleCreateSchool} className="space-y-4">
          {createError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {createError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-semibold">School Name *</label>
            <Input
              required
              placeholder="e.g., Kendriya Model Academy"
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Board *</label>
              <select
                value={form.board}
                onChange={(e) => setForm({ ...form, board: e.target.value as BoardType })}
                className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="CBSE">CBSE</option>
                <option value="ICSE">ICSE</option>
                <option value="State">State Board</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">City *</label>
              <Input
                required
                placeholder="e.g., Bhopal"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Principal Name *</label>
              <Input
                required
                placeholder="Dr. Sanjay Sharma"
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Plan Tier</label>
              <select
                value={form.planTier}
                onChange={(e) => setForm({ ...form, planTier: e.target.value as PlanTier })}
                className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="starter">Starter (₹1,499/mo)</option>
                <option value="pro">Pro (₹3,499/mo)</option>
                <option value="enterprise">Enterprise (₹6,999/mo)</option>
                <option value="trial">14-Day Trial</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Principal Email *</label>
              <Input
                type="email"
                required
                placeholder="principal@academy.edu.in"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Phone</label>
              <Input
                placeholder="+91 98260 XXXXX"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? "Creating..." : "Create School & Principal"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
