"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  Hash,
  Megaphone,
  TableProperties,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import {
  AcademicEvent,
  AttendanceLog,
  EXAM_TERMS,
  ExamTerm,
  LeaveRequest,
  Notice,
  School,
  TimetableSlot,
} from "@/types/database";
import {
  StudentAttendanceSummary,
  SubjectAttendanceSummary,
} from "@/lib/data-service";
import { cn, formatDateIN, getTodayISO } from "@/lib/utils";

interface ParentPortalClientProps {
  school: School;
  activeSummary: StudentAttendanceSummary;
  subjectSummaries: SubjectAttendanceSummary[];
  overallMarksPct: number;
  overallMarksGrade: string;
  schoolNotices: Notice[];
  classNotices: Notice[];
  academicEvents: AcademicEvent[];
  timetable: TimetableSlot[];
  studentLeaves: LeaveRequest[];
  recentDailyLogs: AttendanceLog[];
}

export function ParentPortalClient({
  school,
  activeSummary,
  subjectSummaries,
  overallMarksPct,
  overallMarksGrade,
  schoolNotices,
  classNotices,
  academicEvents,
  timetable,
  studentLeaves,
  recentDailyLogs,
}: ParentPortalClientProps) {
  const router = useRouter();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [termFilter, setTermFilter] = useState<"ALL" | ExamTerm>("ALL");
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveSuccess, setLeaveSuccess] = useState<string | null>(null);

  const today = getTodayISO();
  const [leaveForm, setLeaveForm] = useState({
    fromDate: today,
    toDate: today,
    reason: "",
  });

  const topNotice = schoolNotices[0];
  const {
    student,
    classLabel,
    totalDays,
    presentDays,
    lateDays,
    absentDays,
    percentage,
    compliant,
  } = activeSummary;
  const attendedDays = presentDays + lateDays;

  async function handleApplyLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingLeave(true);
    setLeaveError(null);
    setLeaveSuccess(null);
    try {
      const res = await fetch("/api/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          fromDate: leaveForm.fromDate,
          toDate: leaveForm.toDate,
          reason: leaveForm.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLeaveError(data.error || "Could not submit leave request.");
        return;
      }
      setLeaveSuccess("Leave request submitted to Class Teacher & Principal.");
      setLeaveForm({ fromDate: today, toDate: today, reason: "" });
      setLeaveModalOpen(false);
      router.refresh();
    } catch {
      setLeaveError("Network error submitting leave.");
    } finally {
      setSubmittingLeave(false);
    }
  }

  function handleDownloadPDF() {
    // Formal A4 CBSE / ICSE Marksheet (210mm x 297mm)
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    // Outer double border on A4 canvas (210x297)
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.7);
    doc.rect(8, 8, 194, 281);
    doc.setLineWidth(0.25);
    doc.rect(10, 10, 190, 277);

    // School Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(10, 10, 190, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.text(school.name.toUpperCase(), 105, 21, { align: "center" });
    doc.setFontSize(9.5);
    doc.text(
      `Affiliated to ${school.board} Board • ${school.city} • Academic Session 2026–27`,
      105,
      28.5,
      { align: "center" }
    );
    doc.setFontSize(10.5);
    doc.setTextColor(110, 231, 183);
    doc.text(
      "ANNUAL PROGRESS REPORT CARD & STATEMENT OF 3-TERM MARKS",
      105,
      36.5,
      { align: "center" }
    );

    // Student Profile Particulars Box
    doc.setTextColor(15, 23, 42);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.rect(14, 48, 182, 26, "FD");
    doc.setFontSize(9.5);
    doc.text(`Student Name: ${student.full_name}`, 18, 56);
    doc.text(`Class & Section: ${classLabel}`, 18, 63);
    doc.text(`Parent / Guardian: ${student.parent_name}`, 18, 70);

    doc.text(`Admission ID: ${student.admission_id || "—"}`, 118, 56);
    doc.text(`Roll Number: #${student.roll_no}`, 118, 63);
    doc.text(`Parent WhatsApp: ${student.parent_whatsapp}`, 118, 70);

    // 3-Term Marks Table Header
    doc.setFontSize(11);
    doc.text("Scholastic Performance (3-Term Examination Grid)", 14, 84);

    const tableY = 88;
    const rowH = 9.5;
    doc.setFillColor(30, 41, 59);
    doc.setTextColor(255, 255, 255);
    doc.rect(14, tableY, 182, rowH, "F");
    doc.setFontSize(8.5);
    doc.text("Subject (Code)", 16, tableY + 6.2);
    doc.text("1st Term", 78, tableY + 6.2, { align: "center" });
    doc.text("2nd Term", 104, tableY + 6.2, { align: "center" });
    doc.text("3rd Term", 132, tableY + 6.2, { align: "center" });
    doc.text("Total/300", 156, tableY + 6.2, { align: "center" });
    doc.text("%", 174, tableY + 6.2, { align: "center" });
    doc.text("Grade", 189, tableY + 6.2, { align: "center" });

    let y = tableY + rowH;
    let grandObtained = 0;
    let grandMax = 0;

    subjectSummaries.forEach((sub, idx) => {
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, y, 182, rowH, "FD");
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(8.5);
      doc.text(`${sub.subject.code} ${sub.subject.name}`.slice(0, 28), 16, y + 6.2);

      const t1 = sub.termMarks[0];
      const t2 = sub.termMarks[1];
      const t3 = sub.termMarks[2];
      const terms = [t1, t2, t3];
      let subTotal = 0;
      let subMax = 0;
      const xs = [78, 104, 132];
      terms.forEach((tm, ti) => {
        if (!tm) {
          doc.text("—", xs[ti], y + 6.2, { align: "center" });
        } else if (tm.isAbsent) {
          doc.text("AB", xs[ti], y + 6.2, { align: "center" });
          subMax += tm.maxScore;
        } else {
          doc.text(`${tm.score}/${tm.maxScore}`, xs[ti], y + 6.2, { align: "center" });
          subTotal += tm.score;
          subMax += tm.maxScore;
        }
      });

      grandObtained += subTotal;
      grandMax += subMax;

      doc.text(subMax > 0 ? `${subTotal}/${subMax}` : "—", 156, y + 6.2, { align: "center" });
      doc.text(`${sub.overallMarksPct}%`, 174, y + 6.2, { align: "center" });
      doc.text(sub.overallMarksGrade, 189, y + 6.2, { align: "center" });
      y += rowH;
    });

    // Grand Total Row
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.rect(14, y, 182, rowH + 1, "FD");
    doc.setTextColor(6, 95, 70);
    doc.setFontSize(9);
    doc.text("GRAND TOTAL & AGGREGATE RESULT", 16, y + 6.5);
    doc.text(
      grandMax > 0 ? `${grandObtained}/${grandMax}` : "—",
      156,
      y + 6.5,
      { align: "center" }
    );
    doc.text(`${overallMarksPct}%`, 174, y + 6.5, { align: "center" });
    doc.text(overallMarksGrade, 189, y + 6.5, { align: "center" });

    // Attendance Compliance Box
    const attY = y + 18;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text("Attendance & Board Eligibility Summary", 14, attY);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, attY + 4, 182, 22, "FD");
    doc.setFontSize(9.5);
    doc.text(`Working Days Attended: ${attendedDays} / ${totalDays}`, 18, attY + 13);
    doc.text(`Cumulative Attendance: ${percentage}%`, 95, attY + 13);
    doc.setTextColor(compliant ? 5 : 190, compliant ? 150 : 18, compliant ? 105 : 60);
    doc.text(
      `75% Compliance Rule: ${compliant ? "ELIGIBLE FOR FINAL EXAM" : "SHORTAGE WARNING (<75%)"}`,
      18,
      attY + 21
    );

    // Grading Scale Legend
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8);
    doc.text(
      "CBSE 8-Point Grading Scale: A1 (91–100) | A2 (81–90) | B1 (71–80) | B2 (61–70) | C1 (51–60) | C2 (41–50) | D (33–40) | E (<33 Needs Improvement)",
      14,
      250
    );

    // Three Signature Blocks
    doc.setDrawColor(100, 116, 139);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.line(16, 271, 62, 271);
    doc.text("Class Teacher Signature", 21, 276);

    doc.line(82, 271, 128, 271);
    doc.text("Parent / Guardian Signature", 84, 276);

    doc.line(148, 271, 194, 271);
    doc.text("Principal & School Seal", 153, 276);

    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated via SchoolPulse AMS on ${formatDateIN(today)} • Official Digital Marksheet`,
      105,
      284,
      { align: "center" }
    );

    doc.save(`${student.full_name.replace(/\s+/g, "_")}_A4_Marksheet_2026_27.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Top School-Wide Dismissible Notice Banner */}
      {!bannerDismissed && topNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <Megaphone className="h-4 w-4 text-amber-500 shrink-0" />
            <Badge variant="warning" className="shrink-0">
              School Notice • {topNotice.category}
            </Badge>
            <p className="font-medium truncate">{topNotice.title}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setBannerDismissed(true)}
            className="rounded-lg p-1 hover:bg-amber-500/20 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Class-Specific Notices Feed (Posted by Class Teacher) */}
      {(classNotices.length > 0 || schoolNotices.length > 1) && (
        <Card className="border-sky-500/40 bg-sky-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-sky-700 dark:text-sky-300">
              <Bell className="h-4 w-4 text-sky-500" />
              Class &amp; School Announcements ({classLabel})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {classNotices.map((cnNotice) => (
              <div
                key={cnNotice.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-sky-500/30 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">
                    Class Notice • {cnNotice.class_label || classLabel}
                  </Badge>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {cnNotice.title}
                  </span>
                </div>
                <span className="text-slate-500 dark:text-slate-400 shrink-0">
                  {cnNotice.posted_by_name || "Class Teacher"} •{" "}
                  {formatDateIN(cnNotice.created_at)}
                </span>
              </div>
            ))}
            {schoolNotices.slice(1, 3).map((sn) => (
              <div
                key={sn.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="default">School • {sn.category}</Badge>
                  <span className="text-slate-700 dark:text-slate-200">
                    {sn.title}
                  </span>
                </div>
                <span className="text-slate-500 shrink-0">
                  {formatDateIN(sn.created_at)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {student.full_name}
            </h1>
            <Badge variant="default">
              {classLabel} • Roll #{student.roll_no}
            </Badge>
            <Badge variant={compliant ? "success" : "danger"}>
              {compliant ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Good Standing (&ge;75%)
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  At Risk (&lt;75%)
                </>
              )}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Parent: {student.parent_name} • WhatsApp: {student.parent_whatsapp} •
            Admission ID: {student.admission_id || "—"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setLeaveModalOpen(true)}>
            <FilePlus2 className="h-4 w-4" />
            Apply Leave
          </Button>
          <Button size="sm" variant="outline" onClick={handleDownloadPDF}>
            <Download className="h-4 w-4" />
            Download Report Card (PDF)
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setTimetableOpen(true)}>
            <TableProperties className="h-4 w-4" />
            Timetable
          </Button>
        </div>
      </div>

      {leaveSuccess && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {leaveSuccess}
        </div>
      )}

      {/* 4 Hero KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Subjects
            </CardTitle>
            <BookOpen className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{subjectSummaries.length}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Click any subject for 4-tab workspace
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            compliant
              ? "border-emerald-500/40"
              : "border-rose-500/50 bg-rose-500/5"
          }
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Overall Attendance %
            </CardTitle>
            <Badge variant={compliant ? "success" : "danger"}>
              {compliant ? "Good Standing" : "At Risk (<75%)"}
            </Badge>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-3xl font-bold",
                compliant
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              {percentage}%
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {attendedDays} present / {totalDays} days ({absentDays} absent)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Overall Marks % &amp; Grade
            </CardTitle>
            <Award className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 dark:text-white">
                {overallMarksPct}%
              </span>
              <Badge variant="success">Grade {overallMarksGrade}</Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              3-Term CBSE Gradebook Aggregate
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Roll No &amp; Session
            </CardTitle>
            <Hash className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">#{student.roll_no}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Session 2026–27 • {student.admission_id || classLabel}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Subject-Wise Attendance &amp; 3-Term Marks
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any subject card to inspect Syllabus, Marks, Attendance &amp; Study Material
              </p>
            </div>

            {/* Top Term Filter */}
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant={termFilter === "ALL" ? "default" : "outline"}
                onClick={() => setTermFilter("ALL")}
              >
                All Terms
              </Button>
              {EXAM_TERMS.map((t) => (
                <Button
                  key={t.term}
                  size="sm"
                  variant={termFilter === t.term ? "default" : "outline"}
                  onClick={() => setTermFilter(t.term)}
                >
                  {t.shortLabel}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {subjectSummaries.map((item) => {
              const visibleTerms =
                termFilter === "ALL"
                  ? item.termMarks
                  : item.termMarks.filter((t) => t.term === termFilter);

              return (
                <Link
                  key={item.subject.id}
                  href={`/student/subjects/${item.subject.id}`}
                  className="block group"
                >
                  <Card className="h-full transition-all group-hover:border-emerald-500/60 group-hover:shadow-md">
                    <CardContent className="p-4 space-y-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            {item.subject.code}
                          </span>
                          <h3 className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors">
                            {item.subject.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.subject.teacher_name}
                          </p>
                        </div>
                        <Badge variant={item.compliant ? "success" : "danger"}>
                          {item.percentage}% Att
                        </Badge>
                      </div>

                      {/* Attendance Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                          <span>Attendance</span>
                          <span className="font-semibold">
                            {item.attended} / {item.total} classes
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className={cn(
                              "h-full rounded-full animate-progress-bar",
                              item.compliant ? "bg-emerald-500" : "bg-rose-500"
                            )}
                            style={{ width: `${Math.min(item.percentage, 100)}%` }}
                          />
                        </div>
                      </div>

                      {/* 3-Term Marks Breakdown */}
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <span>3-Term Marks (out of 300)</span>
                          <span>
                            {item.overallMarksScore}/{item.overallMarksMax} ({item.overallMarksPct}% •{" "}
                            {item.overallMarksGrade})
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                          {visibleTerms.map((tm) => (
                            <div
                              key={tm.term}
                              className="flex flex-col rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1"
                            >
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                {tm.shortLabel}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {tm.isAbsent
                                  ? "AB"
                                  : tm.grade === "—"
                                  ? "—"
                                  : `${tm.score}/${tm.maxScore}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <span>Open Subject Workspace</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Recent 14-Day Roll-Call Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {recentDailyLogs.map((log) => (
                  <div
                    key={log.id}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                      log.status === "present"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : log.status === "absent"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    )}
                  >
                    <span className="opacity-80">{formatDateIN(log.date).slice(0, 6)}:</span>{" "}
                    <span className="uppercase font-bold">{log.status}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-emerald-500" />
                Academic Calendar &amp; Events
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {academicEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        ev.type === "Exam"
                          ? "danger"
                          : ev.type === "PTM"
                          ? "warning"
                          : ev.type === "Holiday"
                          ? "success"
                          : "info"
                      }
                    >
                      {ev.type}
                    </Badge>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {formatDateIN(ev.date)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {ev.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ev.description}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-sky-500" />
                My Leave Applications
              </CardTitle>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setLeaveModalOpen(true)}
              >
                + New
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {studentLeaves.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No leave requests submitted yet.
                </p>
              ) : (
                studentLeaves.map((lv) => (
                  <div
                    key={lv.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatDateIN(lv.from_date)} → {formatDateIN(lv.to_date)}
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
                    <p className="text-slate-600 dark:text-slate-400">{lv.reason}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Apply Leave Modal */}
      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title={`Apply Leave — ${student.full_name}`}
        description="Leave request is routed immediately to your Class Teacher & Principal."
      >
        <form onSubmit={handleApplyLeave} className="space-y-4">
          {leaveError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {leaveError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">From Date</label>
              <Input
                type="date"
                required
                value={leaveForm.fromDate}
                onChange={(e) =>
                  setLeaveForm({ ...leaveForm, fromDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">To Date</label>
              <Input
                type="date"
                required
                value={leaveForm.toDate}
                onChange={(e) =>
                  setLeaveForm({ ...leaveForm, toDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Reason for Leave</label>
            <textarea
              required
              rows={3}
              placeholder="e.g., Medical rest / Family function..."
              value={leaveForm.reason}
              onChange={(e) =>
                setLeaveForm({ ...leaveForm, reason: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingLeave}>
              {submittingLeave ? "Submitting..." : "Submit Leave Request"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Timetable Modal */}
      <Modal
        open={timetableOpen}
        onClose={() => setTimetableOpen(false)}
        title={`Weekly Timetable — ${classLabel}`}
        description="Session 2026–27 Morning Shift (08:00 AM – 12:50 PM)"
        maxWidthClass="max-w-3xl"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3">Period</th>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Mon</th>
                <th className="py-2 pr-3">Tue</th>
                <th className="py-2 pr-3">Wed</th>
                <th className="py-2 pr-3">Thu</th>
                <th className="py-2 pr-3">Fri</th>
                <th className="py-2">Sat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {timetable.map((slot) => (
                <tr key={slot.period}>
                  <td className="py-2.5 pr-3 font-bold">P{slot.period}</td>
                  <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {slot.time}
                  </td>
                  <td className="py-2.5 pr-3 font-medium">{slot.monday}</td>
                  <td className="py-2.5 pr-3 font-medium">{slot.tuesday}</td>
                  <td className="py-2.5 pr-3 font-medium">{slot.wednesday}</td>
                  <td className="py-2.5 pr-3 font-medium">{slot.thursday}</td>
                  <td className="py-2.5 pr-3 font-medium">{slot.friday}</td>
                  <td className="py-2.5 font-medium">{slot.saturday}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
