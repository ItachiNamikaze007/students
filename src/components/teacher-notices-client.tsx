"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, Megaphone, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Notice, SchoolClass } from "@/types/database";
import { formatDateIN } from "@/lib/utils";

interface TeacherNoticesClientProps {
  classes: SchoolClass[];
  classNotices: Notice[];
}

export function TeacherNoticesClient({
  classes,
  classNotices,
}: TeacherNoticesClientProps) {
  const router = useRouter();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || "");
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const QUICK_TEMPLATES = [
    "Kal school ki chutti hai (Tomorrow is a school holiday)",
    "Bring Geometry Box & Graph Notebook tomorrow",
    "PTM at 10:00 AM this Saturday — Parent attendance mandatory",
  ];

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !selectedClassId) return;
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category: "Class",
          classId: selectedClassId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to post class notice.");
        return;
      }
      setTitle("");
      setSuccessMsg("Class Notice published! Students in this class will see it on /student.");
      router.refresh();
    } catch {
      setErrorMsg("Network error posting notice.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Post Class Notice
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Broadcast class-specific announcements directly to your assigned students&apos; portal
        </p>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4 text-emerald-500" />
            New Class Announcement
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                aria-label="Target Class"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade}-{c.section}
                  </option>
                ))}
              </select>

              <Input
                required
                placeholder="e.g., Bring Geometry Box tomorrow / Kal school ki chutti hai..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <Button type="submit" disabled={submitting} className="shrink-0">
                <Send className="h-4 w-4" />
                {submitting ? "Posting..." : "Post Class Notice"}
              </Button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Quick Fill:
            </span>
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setTitle(tpl)}
                className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:border-emerald-500/50"
              >
                {tpl}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-amber-500" />
            Posted Class Notices ({classNotices.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {classNotices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No class notices posted yet.
            </p>
          ) : (
            classNotices.map((n) => (
              <div
                key={n.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <Badge variant="info" className="shrink-0">
                    {n.class_label || "Class"}
                  </Badge>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {n.title}
                  </p>
                </div>
                <span className="text-xs text-slate-500 shrink-0">
                  {formatDateIN(n.created_at)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
