"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { PRICING_PLANS } from "@/lib/plans";
import { PlanTier, School } from "@/types/database";
import { formatDateIN, formatINR } from "@/lib/utils";

interface BillingClientProps {
  school: School;
  expiredReason: boolean;
  totalStudents: number;
}

export function BillingClient({
  school,
  expiredReason,
  totalStudents,
}: BillingClientProps) {
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isExpired =
    expiredReason ||
    school.subscription_status === "expired" ||
    (school.subscription_status === "trialing" &&
      new Date(school.trial_ends_at).getTime() < Date.now());

  async function handleSubscribe(planId: Exclude<PlanTier, "trial">) {
    setLoadingPlan(planId);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/billing/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not create Razorpay subscription.");
        return;
      }
      if (data.shortUrl) {
        window.open(data.shortUrl, "_blank", "noopener,noreferrer");
      }
      setMessage(
        `Razorpay Subscription (${data.subscriptionId}) activated for ${data.plan.name} (${formatINR(
          data.amountINR
        )}/mo). Full school access restored!`
      );
      router.push("/principal/billing");
      router.refresh();
    } catch {
      setErrorMsg("Network error connecting to Razorpay billing.");
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Paywall Alert Banner */}
      {isExpired && (
        <Card className="border-rose-500/60 bg-rose-500/10">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-rose-700 dark:text-rose-300">
                  Subscription Expired — Upgrade to Restore School Access
                </h2>
                <p className="text-sm text-rose-600/90 dark:text-rose-200/80 mt-0.5">
                  Your 14-day trial or billing cycle for <strong>{school.name}</strong> has
                  ended. Choose an INR plan below via Razorpay Subscriptions to unlock
                  teacher roll-call and parent WhatsApp alerts immediately.
                </p>
              </div>
            </div>
            <Badge variant="danger" className="shrink-0">
              PAYWALL ACTIVE
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Subscription &amp; INR Billing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Powered by Razorpay Subscriptions API • GST-compliant Indian K-12 SaaS billing
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              school.subscription_status === "active"
                ? "success"
                : school.subscription_status === "trialing"
                ? "info"
                : "danger"
            }
          >
            Status: {school.subscription_status.toUpperCase()}
          </Badge>
          <Badge variant="default">Plan: {school.plan_tier.toUpperCase()}</Badge>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}

      {/* Current Subscription Summary Card */}
      <Card>
        <CardContent className="p-5 grid gap-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">School Tenant</p>
            <p className="font-semibold text-sm mt-0.5">{school.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Current Tier</p>
            <p className="font-semibold text-sm mt-0.5 uppercase">
              {school.plan_tier}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enrolled Students
            </p>
            <p className="font-semibold text-sm mt-0.5">{totalStudents} active</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Trial / Cycle Reference
            </p>
            <p className="font-semibold text-sm mt-0.5">
              {school.razorpay_sub_id || `Trial ends ${formatDateIN(school.trial_ends_at)}`}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 3-Tier INR Plans */}
      <div className="grid gap-6 lg:grid-cols-3">
        {PRICING_PLANS.map((plan) => {
          const isCurrent =
            school.subscription_status === "active" && school.plan_tier === plan.id;
          return (
            <Card
              key={plan.id}
              className={
                plan.badge
                  ? "border-emerald-500/60 ring-1 ring-emerald-500/30"
                  : ""
              }
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    {plan.badge && <Sparkles className="h-4 w-4 text-emerald-500" />}
                    {plan.name}
                  </CardTitle>
                  {isCurrent ? (
                    <Badge variant="success">Active Plan</Badge>
                  ) : plan.badge ? (
                    <Badge variant="info">{plan.badge}</Badge>
                  ) : null}
                </div>
                <div className="pt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold">
                    {formatINR(plan.priceINR)}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    /month + GST
                  </span>
                </div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  {plan.maxStudents
                    ? `Up to ${plan.maxStudents.toLocaleString("en-IN")} students`
                    : "Unlimited students"}
                  {plan.whatsappAlerts ? " • WhatsApp Alerts Included" : ""}
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  className="w-full"
                  variant={isCurrent ? "outline" : "default"}
                  disabled={loadingPlan !== null || isCurrent}
                  onClick={() => handleSubscribe(plan.id)}
                >
                  <CreditCard className="h-4 w-4" />
                  {isCurrent
                    ? "Current Active Plan"
                    : loadingPlan === plan.id
                    ? "Connecting Razorpay..."
                    : `Subscribe with Razorpay (${formatINR(plan.priceINR)}/mo)`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="h-4 w-4 text-emerald-500" />
        <span>
          Webhook endpoint <code>/api/webhooks/razorpay</code> verifies{" "}
          <code>x-razorpay-signature</code> HMAC-SHA256 automatically in production.
        </span>
      </div>
    </div>
  );
}
