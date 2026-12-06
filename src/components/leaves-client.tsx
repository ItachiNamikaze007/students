"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, FilePlus2, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import { LeaveRequest, Student, UserRole } from "@/types/database";
import { formatDateIN, getTodayISO } from "@/lib/utils";

interface LeavesClientProps {
  leaveRequests: LeaveRequest[];
  students: Student[];
  userRole: UserRole;
  activeStudentId: string;
}

export function LeavesClient({
  leaveRequests,
  students,
  userRole,
  activeStudentId,
}: LeavesClientProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const today = getTodayISO();

  const [form, setForm] = useState({
    studentId: activeStudentId,
    fromDate: today,
    toDate: today,
    reason: "",
  });

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const canApprove = userRole === "principal" || userRole === "teacher" || userRole === "super_admin";

  async function handleStatusChange(leaveId: string, status: "approved" | "rejected") {
    setUpdatingId(leaveId);
    try {
      await fetch("/api/leave", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveId, status }),
      });
      router.refresh();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCreateLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setModalOpen(false);
        setForm({ ...form, reason: "" });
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
            Leave Requests
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Parent-submitted leave applications &amp; Class Teacher / Principal approvals
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <FilePlus2 className="h-4 w-4" />
          Apply Leave
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {leaveRequests.map((lv) => {
          const stu = studentMap.get(lv.student_id);
          return (
            <Card key={lv.id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="text-base">
                    {stu ? `${stu.full_name} (Roll #${stu.roll_no})` : "Student"}
                  </CardTitle>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {formatDateIN(lv.from_date)} → {formatDateIN(lv.to_date)}
                  </p>
                </div>
                <Badge
                  variant={
                    lv.status === "approved"
                      ? "success"
                      : lv.status === "rejected"
                      ? "danger"
                      : "warning"
                  }
                >
                  {lv.status === "approved" && <CheckCircle2 className="h-3 w-3" />}
                  {lv.status === "rejected" && <XCircle className="h-3 w-3" />}
                  {lv.status === "pending" && <Clock className="h-3 w-3" />}
                  {lv.status.toUpperCase()}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {lv.reason}
                </p>
                {canApprove && lv.status === "pending" && (
                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      disabled={updatingId === lv.id}
                      onClick={() => handleStatusChange(lv.id, "approved")}
                    >
                      Approve Leave
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updatingId === lv.id}
                      onClick={() => handleStatusChange(lv.id, "rejected")}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Submit Leave Application"
      >
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Student</label>
            <select
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} (Roll #{s.roll_no})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">From Date</label>
              <Input
                type="date"
                required
                value={form.fromDate}
                onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">To Date</label>
              <Input
                type="date"
                required
                value={form.toDate}
                onChange={(e) => setForm({ ...form, toDate: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Reason</label>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
