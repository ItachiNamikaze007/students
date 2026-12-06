"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Notice, NoticeCategory, UserRole } from "@/types/database";
import { formatDateIN } from "@/lib/utils";

export function NoticesClient({
  notices,
  userRole,
}: {
  notices: Notice[];
  userRole: UserRole;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"ALL" | NoticeCategory>("ALL");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<NoticeCategory>("Fee");
  const [submitting, setSubmitting] = useState(false);

  const canPublish =
    userRole === "principal" || userRole === "teacher" || userRole === "super_admin";

  const filtered =
    filter === "ALL" ? notices : notices.filter((n) => n.category === filter);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category }),
      });
      if (res.ok) {
        setTitle("");
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            School Notices &amp; Circulars
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Session 2026–27 official announcements for parents &amp; students
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "Fee", "Exam", "PTM", "Holiday"] as const).map((cat) => (
            <Button
              key={cat}
              size="sm"
              variant={filter === cat ? "default" : "outline"}
              onClick={() => setFilter(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>
      </div>

      {canPublish && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-amber-500" />
              Publish New Notice
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePublish} className="flex flex-col sm:flex-row gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NoticeCategory)}
                className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium"
              >
                <option value="Fee">Fee</option>
                <option value="Exam">Exam</option>
                <option value="PTM">PTM</option>
                <option value="Holiday">Holiday</option>
              </select>
              <Input
                required
                placeholder="Enter official circular or fee reminder..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Button type="submit" disabled={submitting} className="shrink-0">
                {submitting ? "Publishing..." : "Publish Notice"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {filtered.map((n) => (
          <Card key={n.id}>
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-start gap-3">
                <Badge
                  variant={
                    n.category === "Fee"
                      ? "warning"
                      : n.category === "Exam"
                      ? "danger"
                      : n.category === "PTM"
                      ? "info"
                      : "success"
                  }
                >
                  {n.category}
                </Badge>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {n.title}
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                {formatDateIN(n.created_at)}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
