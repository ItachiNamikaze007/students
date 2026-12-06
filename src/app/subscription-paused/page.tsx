"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, LogOut, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function SubscriptionPausedPage() {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/demo/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logout: true }),
    });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <Card className="max-w-lg w-full border-rose-500/50 bg-white dark:bg-slate-900 shadow-2xl">
        <CardContent className="p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
            <ShieldAlert className="h-7 w-7" />
          </div>

          <Badge variant="danger">
            <AlertTriangle className="h-3.5 w-3.5" />
            Subscription Expired
          </Badge>

          <h1 className="text-2xl font-bold tracking-tight">
            School Subscription Paused
          </h1>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Your school&apos;s SchoolPulse AMS trial or Razorpay subscription has
            expired. Teacher attendance marking and student/parent portals are
            temporarily paused until the school Principal renews the plan.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button variant="outline" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Switch Role / Sign Out
            </Button>
            <Link href="/">
              <Button variant="ghost">Back to Home</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
