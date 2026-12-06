"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Check, Clock, MessageSquareOff, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { LeaveRequest, LeaveStatus, SchoolClass, Student } from "@/types/database";
import { formatDateIN } from "@/lib/utils";

interface TeacherLeavesClientProps {
  classes: SchoolClass[];
  students: Student[];
  leaveRequests: LeaveRequest[];
}

export function TeacherLeavesClient({
  classes,
  students,
  leaveRequests,
}: TeacherLeavesClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<LeaveRequest[]>(leaveRequests);
  const [selectedClassId, setSelectedClassId] = useState<string>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );
  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`])),
    [classes]
  );

  const filteredItems = useMemo(() => {
    const list =
      selectedClassId === "ALL"
        ? items
        : items.filter((item) => {
            const stu = studentMap.get(item.student_id);
            return stu?.class_id === selectedClassId;
          });
    // Show pending first, then newest
    return [...list].sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [items, selectedClassId, studentMap]);

  const pendingCount = items.filter((i) => i.status === "pending").length;

  async function handleDecision(leaveId: string, status: LeaveStatus) {
    setBusyId(leaveId);
    setBanner(null);
    try {
      const res = await fetch("/api/leaves", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveId, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.error || "Failed to update leave request.");
        return;
      }
      setItems((prev) =>
        prev.map((item) => (item.id === leaveId ? { ...item, status } : item))
      );
      setBanner(
        status === "approved"
          ? "Leave approved! Dates synced to the Attendance Register as 'LV' and excluded from absent WhatsApp alerts."
          : "Leave request rejected."
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarCheck2 className="h-6 w-6 text-emerald-500" />
            Student Leave Approval Inbox
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Approved leaves automatically mark <strong className="text-sky-500">LV</strong> in the
            Attendance Register Book and mute absent WhatsApp alerts on those dates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={pendingCount > 0 ? "warning" : "success"}>
            {pendingCount} Pending Request{pendingCount === 1 ? "" : "s"}
          </Badge>
          {classes.length > 1 && (
            <select
              aria-label="Filter leave requests by class"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
            >
              <option value="ALL">All Assigned Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade}-{c.section}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {banner && (
        <div
          data-testid="leave-action-banner"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <MessageSquareOff className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Leave Applications ({filteredItems.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredItems.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No student leave applications found for your assigned class(es).
            </p>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((req) => {
                const stu = studentMap.get(req.student_id);
                const clsLabel = stu ? classMap.get(stu.class_id) || "Class" : "Class";
                return (
                  <div
                    key={req.id}
                    data-testid={`leave-row-${req.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {stu?.full_name || "Student"}
                        </span>
                        <Badge variant="info">{clsLabel}</Badge>
                        {stu && (
                          <span className="text-xs text-slate-500">
                            Roll #{stu.roll_no} • Parent: {stu.parent_name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">Dates:</span>{" "}
                        {formatDateIN(req.from_date)} to {formatDateIN(req.to_date)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold">Reason:</span> {req.reason}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={
                          req.status === "approved"
                            ? "success"
                            : req.status === "rejected"
                            ? "danger"
                            : "warning"
                        }
                        className="uppercase"
                      >
                        {req.status === "pending" && <Clock className="h-3 w-3" />}
                        {req.status}
                      </Badge>

                      {req.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            disabled={busyId === req.id}
                            onClick={() => handleDecision(req.id, "approved")}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyId === req.id}
                            onClick={() => handleDecision(req.id, "rejected")}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
