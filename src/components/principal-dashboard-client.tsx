"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import {
  AlertCircle,
  ArrowUpCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  History,
  Megaphone,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { BulkImportModal } from "./bulk-import-modal";
import {
  AuditLog,
  LeaveRequest,
  Notice,
  NoticeCategory,
  School,
  Student,
  WhatsAppAlertLog,
} from "@/types/database";
import {
  ClassAttendanceOverview,
  StudentAttendanceSummary,
} from "@/lib/data-service";
import { formatDateIN } from "@/lib/utils";

interface PrincipalDashboardClientProps {
  school: School;
  schoolWideAvg: number;
  totalStudents: number;
  totalTeachers: number;
  classOverviews: ClassAttendanceOverview[];
  pendingClassesToday: ClassAttendanceOverview[];
  todayIsNonWorking: boolean;
  defaulters: StudentAttendanceSummary[];
  notices: Notice[];
  leaveRequests: LeaveRequest[];
  students: Student[];
  whatsappLogs: WhatsAppAlertLog[];
  auditLogs: AuditLog[];
  todayISO: string;
}

export function PrincipalDashboardClient({
  school,
  schoolWideAvg,
  totalStudents,
  totalTeachers,
  classOverviews,
  pendingClassesToday,
  todayIsNonWorking,
  defaulters,
  notices,
  leaveRequests,
  students,
  whatsappLogs,
  auditLogs,
  todayISO,
}: PrincipalDashboardClientProps) {
  const router = useRouter();
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeCategory, setNoticeCategory] = useState<NoticeCategory>("Fee");
  const [publishingNotice, setPublishingNotice] = useState(false);

  const [updatingLeaveId, setUpdatingLeaveId] = useState<string | null>(null);
  const [promoting, setPromoting] = useState(false);
  const [promotionBanner, setPromotionBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "overview" | "whatsapp_logs" | "audit_logs"
  >("overview");

  const studentNameMap = new Map(students.map((s) => [s.id, s]));
  const pendingLeaves = leaveRequests.filter((l) => l.status === "pending");

  function handleDownloadDefaultersCSV() {
    const header =
      "Roll No,Student Name,Class,Attendance %,Present Days,Total Working Days,Parent Name,Parent WhatsApp\n";
    const rows = defaulters
      .map(
        (d) =>
          `${d.student.roll_no},"${d.student.full_name}","${d.classLabel}",${d.percentage}%,${
            d.presentDays + d.lateDays
          },${d.totalDays},"${d.student.parent_name}","${d.student.parent_whatsapp}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `shortage_defaulters_below_75_${todayISO}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadDefaultersPDF() {
    const doc = new jsPDF();
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text(`${school.name} — <75% Shortage Defaulter Report`, 14, 15);
    doc.setFontSize(9);
    doc.text(
      `Session 2026–27 • ${school.board} Compliance • Generated ${formatDateIN(todayISO)}`,
      14,
      24
    );

    doc.setTextColor(15, 23, 42);
    let y = 44;
    defaulters.forEach((d, idx) => {
      doc.setFontSize(10);
      doc.text(
        `${idx + 1}. #${d.student.roll_no} ${d.student.full_name} (${d.classLabel}) — ${d.percentage}% | Parent: ${d.student.parent_whatsapp}`,
        14,
        y
      );
      y += 8;
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
    });

    doc.save(`shortage_defaulters_below_75_${todayISO}.pdf`);
  }

  async function handlePromoteSession() {
    setPromoting(true);
    setPromotionBanner(null);
    try {
      const res = await fetch("/api/principal/promote", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setPromotionBanner(
          `Promoted ${data.promotedClasses} classes for next session: ${(data.summary || []).join(", ")}`
        );
        router.refresh();
      }
    } finally {
      setPromoting(false);
    }
  }

  async function handlePublishNotice(e: React.FormEvent) {
    e.preventDefault();
    if (!noticeTitle.trim()) return;
    setPublishingNotice(true);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: noticeTitle, category: noticeCategory }),
      });
      if (res.ok) {
        setNoticeTitle("");
        router.refresh();
      }
    } finally {
      setPublishingNotice(false);
    }
  }

  async function handleLeaveDecision(leaveId: string, status: "approved" | "rejected") {
    setUpdatingLeaveId(leaveId);
    try {
      await fetch("/api/leave", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveId, status }),
      });
      router.refresh();
    } finally {
      setUpdatingLeaveId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Principal Control Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {school.name} • {school.board} Board • {totalTeachers} Teachers •{" "}
            {totalStudents} Students
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BulkImportModal
            role="principal"
            classes={classOverviews.map((c) => c.cls)}
            triggerLabel="Bulk Import (CSV)"
          />
          <Link href="/principal/teachers">
            <Button size="sm" variant="outline">
              <UserCheck className="h-4 w-4" />
              Manage Teachers
            </Button>
          </Link>
          <Link href="/principal/students">
            <Button size="sm" variant="outline">
              <Users className="h-4 w-4" />
              Manage Students
            </Button>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            disabled={promoting}
            onClick={handlePromoteSession}
          >
            <ArrowUpCircle className="h-4 w-4 text-emerald-500" />
            {promoting ? "Promoting..." : "1-Click Session Promotion"}
          </Button>
        </div>
      </div>

      {promotionBanner && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {promotionBanner}
        </div>
      )}

      {/* Principal CSV Data Export Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Download className="h-4 w-4 text-emerald-500" />
              Export School Data (CSV)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Download tenant-isolated school records scoped strictly to {school.name}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { type: "students", label: "Export Students CSV" },
                { type: "attendance", label: "Export Attendance CSV" },
                { type: "marks", label: "Export Marks CSV" },
                { type: "fees", label: "Export Fees CSV" },
              ] as const
            ).map((item) => (
              <a
                key={item.type}
                href={`/api/principal/export?type=${item.type}`}
                download
                data-testid={`export-csv-${item.type}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="h-3.5 w-3.5 text-emerald-500" />
                {item.label}
              </a>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              School-Wide Live Attendance
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {schoolWideAvg}%
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Across {totalStudents} students in {classOverviews.length} classes
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            pendingClassesToday.length > 0
              ? "border-amber-500/50 bg-amber-500/5"
              : "border-emerald-500/40"
          }
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              10 AM Pending Classes
            </CardTitle>
            <BellRing
              className={
                pendingClassesToday.length > 0
                  ? "h-4 w-4 text-amber-500"
                  : "h-4 w-4 text-emerald-500"
              }
            />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-600 dark:text-amber-400">
              {pendingClassesToday.length}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {todayIsNonWorking
                ? "Sunday / Holiday — Exempted"
                : pendingClassesToday.length === 0
                ? "All classes marked for today"
                : "Excludes Sundays & holidays"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-rose-500/40">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              &lt;75% Shortage Defaulters
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-rose-600 dark:text-rose-400">
              {defaulters.length}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Students below CBSE 75% threshold
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              WhatsApp Alerts Sent
            </CardTitle>
            <MessageSquare className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-sky-600 dark:text-sky-400">
              {whatsappLogs.length}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {pendingLeaves.length} pending leave request(s)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 10 AM Pending Classes Alert */}
      {pendingClassesToday.length > 0 && (
        <Card className="border-amber-500/50 bg-amber-500/10">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm text-amber-900 dark:text-amber-200">
                  10 AM Pending Classes Alert — Attendance Not Marked Today ({formatDateIN(todayISO)})
                </p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {pendingClassesToday.map((item) => (
                    <Badge key={item.cls.id} variant="warning">
                      {item.cls.grade}-{item.cls.section} ({item.totalStudents} students)
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/principal/teachers">
              <Button size="sm" variant="default">
                Review Class Teachers
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Tabs: Overview | WhatsApp Delivery Logs | Audit Logs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <Button
          size="sm"
          variant={activeTab === "overview" ? "default" : "ghost"}
          onClick={() => setActiveTab("overview")}
        >
          Overview &amp; Compliance
        </Button>
        <Button
          size="sm"
          variant={activeTab === "whatsapp_logs" ? "default" : "ghost"}
          onClick={() => setActiveTab("whatsapp_logs")}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          WhatsApp Delivery Logs ({whatsappLogs.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === "audit_logs" ? "default" : "ghost"}
          onClick={() => setActiveTab("audit_logs")}
        >
          <History className="h-3.5 w-3.5" />
          Audit Logs ({auditLogs.length})
        </Button>
      </div>

      {activeTab === "whatsapp_logs" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-emerald-500" />
              Parent WhatsApp Delivery Logs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {whatsappLogs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                No WhatsApp alerts dispatched yet.
              </p>
            ) : (
              whatsappLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {log.student_name}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        → {log.parent_name} ({log.parent_whatsapp})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">{log.provider.toUpperCase()}</Badge>
                      <Badge
                        variant={
                          log.status === "sent" || log.status === "simulated"
                            ? "success"
                            : "danger"
                        }
                      >
                        {log.status.toUpperCase()}
                      </Badge>
                      <Badge variant="default" className="font-mono text-[10px]">
                        {log.receipt_id}
                      </Badge>
                      <span className="text-slate-500">{formatDateIN(log.date)}</span>
                    </div>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {log.message}
                  </p>
                  <a
                    href={log.wa_fallback_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Open in WhatsApp App (wa.me fallback)
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : activeTab === "audit_logs" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-sky-500" />
              Principal Governance &amp; Activity Audit Logs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{log.action}</Badge>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {log.target}
                    </span>
                    <span className="text-slate-500">
                      by {log.actor_name} ({log.actor_role})
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{log.details}</p>
                </div>
                <span className="text-slate-500 shrink-0">
                  {formatDateIN(log.created_at)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 7 cols: <75% Defaulter Report + Class Status */}
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    &lt;75% Attendance Shortage Defaulter Report
                  </CardTitle>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Students requiring PTM escalation per CBSE/ICSE norms
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadDefaultersCSV}
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadDefaultersPDF}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {defaulters.length === 0 ? (
                  <p className="text-sm text-emerald-500 py-4">
                    Zero shortage defaulters! All students are at &ge;75% attendance.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3">Roll</th>
                          <th className="py-2 pr-3">Student</th>
                          <th className="py-2 pr-3">Class</th>
                          <th className="py-2 pr-3">Attendance</th>
                          <th className="py-2">Parent WhatsApp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {defaulters.map((d) => (
                          <tr key={d.student.id}>
                            <td className="py-2.5 pr-3 font-semibold">
                              #{d.student.roll_no}
                            </td>
                            <td className="py-2.5 pr-3 font-medium">
                              {d.student.full_name}
                            </td>
                            <td className="py-2.5 pr-3">{d.classLabel}</td>
                            <td className="py-2.5 pr-3">
                              <Badge variant="danger">{d.percentage}%</Badge>
                            </td>
                            <td className="py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {d.student.parent_whatsapp}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-emerald-500" />
                  Class-Wise Roll-Call Status
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                {classOverviews.map((c) => (
                  <div
                    key={c.cls.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">
                        {c.cls.grade}-{c.cls.section}
                      </span>
                      <Badge variant={c.markedToday ? "success" : "warning"}>
                        {c.markedToday ? "Marked" : "Pending"}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {c.totalStudents} students • Avg {c.avgPercentage}%
                    </p>
                    {c.markedToday && (
                      <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        Today: {c.presentToday}P / {c.absentToday}A / {c.lateToday}L
                      </p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right 5 cols: Notice Publisher & Leave Queue */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Megaphone className="h-4 w-4 text-amber-500" />
                  Notice Publisher
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handlePublishNotice} className="space-y-3">
                  <div className="flex gap-2">
                    <select
                      aria-label="Notice category"
                      value={noticeCategory}
                      onChange={(e) =>
                        setNoticeCategory(e.target.value as NoticeCategory)
                      }
                      className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-semibold"
                    >
                      <option value="Fee">Fee</option>
                      <option value="Exam">Exam</option>
                      <option value="PTM">PTM</option>
                      <option value="Holiday">Holiday</option>
                    </select>
                    <Input
                      required
                      placeholder="Broadcast school circular to Students..."
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={publishingNotice}
                  >
                    {publishingNotice ? "Publishing..." : "Publish School Notice"}
                  </Button>
                </form>

                <div className="space-y-2 max-h-48 overflow-y-auto pt-1">
                  {notices.slice(0, 4).map((n) => (
                    <div
                      key={n.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
                    >
                      <p className="text-slate-700 dark:text-slate-300">{n.title}</p>
                      <Badge variant="info" className="shrink-0">
                        {n.category}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="h-4 w-4 text-sky-500" />
                  Leave Approval Queue ({pendingLeaves.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {leaveRequests.slice(0, 4).map((lv) => {
                  const stu = studentNameMap.get(lv.student_id);
                  return (
                    <div
                      key={lv.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {stu ? `${stu.full_name} (#${stu.roll_no})` : "Student"}
                        </span>
                        <Badge
                          variant={
                            lv.status === "approved"
                              ? "success"
                              : lv.status === "rejected"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {lv.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        {formatDateIN(lv.from_date)} → {formatDateIN(lv.to_date)} • {lv.reason}
                      </p>
                      {lv.status === "pending" && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={updatingLeaveId === lv.id}
                            onClick={() => handleLeaveDecision(lv.id, "approved")}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updatingLeaveId === lv.id}
                            onClick={() => handleLeaveDecision(lv.id, "rejected")}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
