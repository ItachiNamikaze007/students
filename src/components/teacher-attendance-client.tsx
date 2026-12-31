"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  LayoutGrid,
  MessageSquare,
  Printer,
  RotateCcw,
  Send,
  UserCheck,
  UserX,
} from "lucide-react";
import { Card, CardContent } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { BulkImportModal } from "./bulk-import-modal";
import {
  AttendanceRegisterGrid,
  getMonthLabel,
} from "./attendance-register-grid";
import {
  AttendanceLog,
  AttendanceStatus,
  Holiday,
  LeaveRequest,
  SchoolClass,
  Student,
  WhatsAppAlertLog,
} from "@/types/database";
import { cn, formatDateIN } from "@/lib/utils";

interface TeacherAttendanceClientProps {
  schoolName?: string;
  teacherName?: string;
  classes: SchoolClass[];
  students: Student[];
  existingLogs: AttendanceLog[];
  holidays: Holiday[];
  approvedLeaves?: LeaveRequest[];
  todayISO: string;
}

const NEXT_STATUS: Record<AttendanceStatus, AttendanceStatus> = {
  present: "absent",
  absent: "late",
  late: "present",
  leave: "present",
};

export function TeacherAttendanceClient({
  schoolName = "SchoolPulse AMS",
  teacherName = "Class Teacher",
  classes,
  students,
  existingLogs,
  holidays,
  approvedLeaves = [],
  todayISO,
}: TeacherAttendanceClientProps) {
  const router = useRouter();

  const [viewMode, setViewMode] = useState<"register" | "cards">("register");
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id || ""
  );

  // Active focused date (defaults to todayISO or last working date if today is Sunday)
  const initialWorkingDate = useMemo(() => {
    const d = new Date(`${todayISO}T00:00:00`);
    if (d.getDay() === 0) {
      d.setDate(d.getDate() - 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }
    return todayISO;
  }, [todayISO]);

  const [selectedDate, setSelectedDate] = useState<string>(initialWorkingDate);
  const [registerYear, setRegisterYear] = useState<number>(() =>
    parseInt(todayISO.slice(0, 4), 10)
  );
  const [registerMonth, setRegisterMonth] = useState<number>(
    () => parseInt(todayISO.slice(5, 7), 10) - 1
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    datesSaved: string[];
    presentCount: number;
    absentCount: number;
    lateCount: number;
    whatsappSentCount: number;
    skippedDuplicatesCount: number;
    whatsappLogs: WhatsAppAlertLog[];
    absentFallbackLinks: Array<{
      studentId: string;
      studentName: string;
      rollNo: number;
      parentName: string;
      parentWhatsapp: string;
      waUrl: string;
      alreadyNotifiedEarlier: boolean;
    }>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isValidISODate = /^\d{4}-\d{2}-\d{2}$/.test(selectedDate);

  const nonWorkingReason = useMemo(() => {
    if (!isValidISODate) return "Please select a valid date.";
    if (selectedDate > todayISO) {
      return "Future dates cannot be marked in advance.";
    }
    const d = new Date(`${selectedDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) {
      return "Please select a valid date.";
    }
    if (d.getDay() === 0) {
      return "Sunday is a weekly off — attendance marking is disabled.";
    }
    const holiday = holidays.find((h) => h.date === selectedDate);
    if (holiday) {
      return `School Holiday (${holiday.title}) — attendance marking is disabled.`;
    }
    return null;
  }, [selectedDate, isValidISODate, todayISO, holidays]);

  const isPastDate = isValidISODate && selectedDate < todayISO;

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.class_id === selectedClassId)
        .sort((a, b) => a.roll_no - b.roll_no),
    [students, selectedClassId]
  );

  // Unified map across all dates in selected class: `${studentId}::${dateISO}` -> AttendanceStatus
  const buildCellMapFromLogs = (classId: string) => {
    const map: Record<string, AttendanceStatus> = {};
    for (const log of existingLogs) {
      if (log.class_id === classId) {
        map[`${log.student_id}::${log.date}`] = log.status;
      }
    }
    // Ensure all approved leave working dates display as 'leave' (LV) in Register Book
    const classStudentIds = new Set(
      students.filter((s) => s.class_id === classId).map((s) => s.id)
    );
    const holidaySet = new Set(holidays.map((h) => h.date));
    for (const lv of approvedLeaves) {
      if (lv.status !== "approved" || !classStudentIds.has(lv.student_id)) continue;
      const start = new Date(`${lv.from_date}T00:00:00Z`);
      const end = new Date(`${lv.to_date}T00:00:00Z`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
      const cur = new Date(start);
      let guard = 0;
      while (cur <= end && guard < 60) {
        const iso = cur.toISOString().slice(0, 10);
        if (cur.getUTCDay() !== 0 && !holidaySet.has(iso)) {
          map[`${lv.student_id}::${iso}`] = "leave";
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
        guard += 1;
      }
    }
    // Default today's unmarked working cells to "present"
    const todayDateObj = new Date(`${todayISO}T00:00:00`);
    const todayIsHoliday =
      todayDateObj.getDay() === 0 ||
      holidays.some((h) => h.date === todayISO);
    if (!todayIsHoliday) {
      for (const stu of students.filter((s) => s.class_id === classId)) {
        const key = `${stu.id}::${todayISO}`;
        if (!map[key]) {
          map[key] = "present";
        }
      }
    }
    return map;
  };

  const [cellStatusMap, setCellStatusMap] = useState<
    Record<string, AttendanceStatus>
  >(() => buildCellMapFromLogs(classes[0]?.id || ""));
  const [dirtyDates, setDirtyDates] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setCellStatusMap(buildCellMapFromLogs(selectedClassId));
    setDirtyDates(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId, existingLogs]);

  useEffect(() => {
    setSubmitResult(null);
    setErrorMsg(null);
  }, [selectedClassId]);

  const activeCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const stu of classStudents) {
      const st =
        cellStatusMap[`${stu.id}::${selectedDate}`] ||
        (selectedDate === todayISO ? "present" : "present");
      if (st === "absent") absent++;
      else if (st === "late") late++;
      else present++;
    }
    return { present, absent, late };
  }, [classStudents, cellStatusMap, selectedDate, todayISO]);

  function handleCycleStatus(studentId: string, dateISO: string) {
    setCellStatusMap((prev) => {
      const key = `${studentId}::${dateISO}`;
      const current = prev[key];
      const nextStatus: AttendanceStatus = current
        ? NEXT_STATUS[current]
        : "present";
      return {
        ...prev,
        [key]: nextStatus,
      };
    });
    setDirtyDates((prev) => {
      const next = new Set(prev);
      next.add(dateISO);
      return next;
    });
  }

  function handleMarkAllPresentForActiveDate() {
    if (nonWorkingReason) return;
    setCellStatusMap((prev) => {
      const next = { ...prev };
      for (const stu of classStudents) {
        next[`${stu.id}::${selectedDate}`] = "present";
      }
      return next;
    });
    setDirtyDates((prev) => {
      const next = new Set(prev);
      next.add(selectedDate);
      return next;
    });
  }

  function handlePrevMonth() {
    if (registerMonth === 0) {
      setRegisterYear((y) => y - 1);
      setRegisterMonth(11);
    } else {
      setRegisterMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (registerMonth === 11) {
      setRegisterYear((y) => y + 1);
      setRegisterMonth(0);
    } else {
      setRegisterMonth((m) => m + 1);
    }
  }

  async function handleSubmit() {
    if (!selectedClassId || classStudents.length === 0) return;

    // Determine which dates to submit:
    // If Register mode has dirtyDates, submit all dirty working dates;
    // otherwise submit the active selectedDate (if valid working day).
    const datesToSubmit = new Set<string>(dirtyDates);
    if (datesToSubmit.size === 0) {
      if (nonWorkingReason) {
        setErrorMsg(nonWorkingReason);
        return;
      }
      datesToSubmit.add(selectedDate);
    }

    const sortedDates = Array.from(datesToSubmit).sort();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      let totalWhatsappSent = 0;
      let totalSkippedDupes = 0;
      const allLogs: WhatsAppAlertLog[] = [];
      const fallbackMap = new Map<
        string,
        {
          studentId: string;
          studentName: string;
          rollNo: number;
          parentName: string;
          parentWhatsapp: string;
          waUrl: string;
          alreadyNotifiedEarlier: boolean;
        }
      >();

      for (const dateISO of sortedDates) {
        const entries = classStudents.map((stu) => ({
          student_id: stu.id,
          status:
            cellStatusMap[`${stu.id}::${dateISO}`] ||
            (dateISO === todayISO ? "present" : "present"),
        }));

        const res = await fetch("/api/attendance/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            classId: selectedClassId,
            date: dateISO,
            entries,
            sendWhatsApp: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || `Failed to save attendance for ${dateISO}.`);
          return;
        }

        totalWhatsappSent += data.whatsappSentCount || 0;
        totalSkippedDupes += data.skippedDuplicatesCount || 0;
        if (Array.isArray(data.whatsappLogs)) {
          allLogs.push(...data.whatsappLogs);
        }
        if (Array.isArray(data.absentFallbackLinks)) {
          for (const link of data.absentFallbackLinks) {
            fallbackMap.set(link.studentId, link);
          }
        }
      }

      setDirtyDates(new Set());
      setSubmitResult({
        datesSaved: sortedDates,
        presentCount: activeCounts.present,
        absentCount: activeCounts.absent,
        lateCount: activeCounts.late,
        whatsappSentCount: totalWhatsappSent,
        skippedDuplicatesCount: totalSkippedDupes,
        whatsappLogs: allLogs,
        absentFallbackLinks: Array.from(fallbackMap.values()),
      });
      router.refresh();
    } catch {
      setErrorMsg("Network error while submitting attendance.");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrintRegister() {
    const cls = classes.find((c) => c.id === selectedClassId);
    const classLabel = cls ? `${cls.grade}-${cls.section}` : "Class";
    const monthLabel = getMonthLabel(registerYear, registerMonth);
    const daysInMonth = new Date(registerYear, registerMonth + 1, 0).getDate();
    const mm = String(registerMonth + 1).padStart(2, "0");
    const holidaySet = new Set(holidays.map((h) => h.date));

    const headerCells = Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const dt = new Date(registerYear, registerMonth, d);
      const isSun = dt.getDay() === 0;
      return `<th style="border:1px solid #991b1b;padding:3px 2px;font-size:9px;background:${
        isSun ? "#fee2e2" : "#f6f1e7"
      };">${d}</th>`;
    }).join("");

    const bodyRows = classStudents
      .map((stu) => {
        let p = 0;
        let a = 0;
        let m = 0;
        const cells = Array.from({ length: daysInMonth }, (_, i) => {
          const d = i + 1;
          const dd = String(d).padStart(2, "0");
          const dateISO = `${registerYear}-${mm}-${dd}`;
          const dt = new Date(registerYear, registerMonth, d);
          const isSun = dt.getDay() === 0;
          const isHol = holidaySet.has(dateISO);
          if (isSun || isHol) {
            return `<td style="border:1px solid #d1d5db;text-align:center;font-size:8px;background:#fee2e2;color:#991b1b;">${
              isHol ? "H" : "S"
            }</td>`;
          }
          const st =
            cellStatusMap[`${stu.id}::${dateISO}`] ||
            (dateISO === todayISO ? "present" : undefined);
          let txt = "";
          let color = "#334155";
          if (st === "present" || st === "leave") {
            txt = "P";
            color = "#047857";
            p++;
            m++;
          } else if (st === "absent") {
            txt = "A";
            color = "#be123c";
            a++;
            m++;
          } else if (st === "late") {
            txt = "L";
            color = "#b45309";
            p++;
            m++;
          }
          return `<td style="border:1px solid #d1d5db;text-align:center;font-size:9px;font-weight:700;color:${color};">${txt}</td>`;
        }).join("");

        const pct = m > 0 ? Math.round((p / m) * 1000) / 10 : 100;
        return `<tr>
          <td style="border:1px solid #991b1b;padding:4px;text-align:center;font-weight:700;">${stu.roll_no}</td>
          <td style="border:1px solid #991b1b;padding:4px 6px;font-weight:600;white-space:nowrap;">${stu.full_name}</td>
          ${cells}
          <td style="border:1px solid #991b1b;padding:4px;text-align:center;font-weight:700;color:#047857;">${p}</td>
          <td style="border:1px solid #991b1b;padding:4px;text-align:center;font-weight:700;color:#be123c;">${a}</td>
          <td style="border:1px solid #991b1b;padding:4px;text-align:center;font-weight:700;color:${
            pct < 75 ? "#be123c" : "#047857"
          };">${pct}%</td>
        </tr>`;
      })
      .join("");

    const printWin = window.open("", "_blank", "width=1100,height=750");
    if (!printWin) return;
    printWin.document.write(`<!doctype html>
      <html>
        <head>
          <title>Attendance Register - ${classLabel} - ${monthLabel}</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 12px; background: #fff; }
            .banner { background: #7f1d1d; color: #fffbeb; padding: 10px 14px; font-weight: 700; font-size: 13px; display: flex; justify-content: space-between; border-radius: 6px 6px 0 0; }
            table { width: 100%; border-collapse: collapse; border: 2px solid #7f1d1d; font-size: 10px; }
            .signatures { margin-top: 28px; display: flex; justify-content: space-between; padding: 0 24px; font-size: 11px; }
            .sig-line { border-top: 1px solid #334155; padding-top: 6px; width: 220px; text-align: center; font-weight: 600; }
          </style>
        </head>
        <body>
          <div class="banner">
            <span>${schoolName} — ATTENDANCE REGISTER | Class: ${classLabel} | Month: ${monthLabel}</span>
            <span>Session 2026–27</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="border:1px solid #991b1b;padding:4px;background:#f6f1e7;">Roll</th>
                <th style="border:1px solid #991b1b;padding:4px 6px;text-align:left;background:#f6f1e7;">Student Name</th>
                ${headerCells}
                <th style="border:1px solid #991b1b;padding:4px;background:#f6f1e7;">Tot P</th>
                <th style="border:1px solid #991b1b;padding:4px;background:#f6f1e7;">Tot A</th>
                <th style="border:1px solid #991b1b;padding:4px;background:#f6f1e7;">Att %</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <div class="signatures">
            <div class="sig-line">Class Teacher (${teacherName})</div>
            <div class="sig-line">Principal Signature &amp; School Seal</div>
          </div>
        </body>
      </html>`);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 250);
  }

  const activeClass = classes.find((c) => c.id === selectedClassId);

  return (
    <div className="space-y-5 pb-28">
      {/* Top Workspace Bar: View Mode Switcher, Class, Month/Date Controls, Print */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle Bar */}
            <div
              role="group"
              aria-label="Attendance View Mode"
              className="inline-flex rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode("register")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "register"
                    ? "bg-red-800 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Register Book View
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "cards"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Quick Card View
              </button>
            </div>

            {isPastDate && !nonWorkingReason && (
              <Badge variant="warning">
                <CalendarClock className="h-3 w-3" />
                Focused Date: {formatDateIN(selectedDate)}
              </Badge>
            )}

            {dirtyDates.size > 0 && (
              <Badge variant="info">
                {dirtyDates.size} Unsaved Date{dirtyDates.size === 1 ? "" : "s"}
              </Badge>
            )}

            <BulkImportModal
              role="teacher"
              classes={classes}
              triggerLabel="Bulk Import (CSV)"
            />
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Class Attendance Register
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {viewMode === "register"
                ? "Classic monthly register grid — tap any working day cell to cycle P → A → L."
                : "Quick 30-second roll-call cards — tap any student card to cycle PRESENT → ABSENT → LATE."}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Assigned Class
            </label>
            <select
              aria-label="Select Class"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.grade}-{cls.section}
                </option>
              ))}
            </select>
          </div>

          {viewMode === "register" ? (
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Register Month
              </label>
              <div className="flex items-center h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1">
                <button
                  type="button"
                  aria-label="Previous Month"
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-3 text-xs font-semibold whitespace-nowrap min-w-[115px] text-center">
                  {getMonthLabel(registerYear, registerMonth)}
                </span>
                <button
                  type="button"
                  aria-label="Next Month"
                  onClick={handleNextMonth}
                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Date (Today or Past)
              </label>
              <Input
                type="date"
                aria-label="Attendance Date"
                max={todayISO}
                value={selectedDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedDate(val);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                    setRegisterYear(parseInt(val.slice(0, 4), 10));
                    setRegisterMonth(parseInt(val.slice(5, 7), 10) - 1);
                  }
                }}
                className="w-44"
              />
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={handleMarkAllPresentForActiveDate}
            disabled={Boolean(nonWorkingReason)}
          >
            <RotateCcw className="h-4 w-4" />
            All Present
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="default"
            onClick={handlePrintRegister}
          >
            <Printer className="h-4 w-4" />
            Print / Export Month Register
          </Button>
        </div>
      </div>

      {/* Holiday / Sunday Warning (shown in Card mode or when focused date is non-working) */}
      {nonWorkingReason && viewMode === "cards" && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
          <span>
            {nonWorkingReason} (Tip: Switch to Register Book View or pick{" "}
            {formatDateIN(initialWorkingDate)} to mark a working day.)
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}

      {/* Submission Result & WhatsApp Dispatch Summary */}
      {submitResult && (
        <Card className="border-emerald-500/50 bg-emerald-500/5">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="h-5 w-5" />
                <span>
                  Register saved for {activeClass?.grade}-{activeClass?.section} (
                  {submitResult.datesSaved.map((d) => formatDateIN(d)).join(", ")})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">
                  {submitResult.whatsappSentCount} New WhatsApp Alert
                  {submitResult.whatsappSentCount === 1 ? "" : "s"} Dispatched
                </Badge>
                {submitResult.skippedDuplicatesCount > 0 && (
                  <Badge variant="info">
                    {submitResult.skippedDuplicatesCount} Duplicate
                    {submitResult.skippedDuplicatesCount === 1 ? "" : "s"} Skipped
                  </Badge>
                )}
              </div>
            </div>

            {submitResult.whatsappLogs.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Dispatched Bilingual Parent WhatsApp Alerts:
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {submitResult.whatsappLogs.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {w.student_name} ({w.parent_whatsapp})
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="info">{w.provider.toUpperCase()}</Badge>
                          <Badge variant="default" className="font-mono text-[10px]">
                            {w.receipt_id}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {w.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {submitResult.absentFallbackLinks.length > 0 && (
              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1-Click WhatsApp App Fallback:
                </p>
                <div className="flex flex-wrap gap-2">
                  {submitResult.absentFallbackLinks.map((item) => (
                    <a
                      key={item.studentId}
                      href={item.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>
                        Send on WhatsApp App — #{item.rollNo} {item.studentName}
                      </span>
                      {item.alreadyNotifiedEarlier && (
                        <span className="text-[10px] opacity-75">(already sent)</span>
                      )}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Workspace: Register Book View OR Quick Card View */}
      {viewMode === "register" ? (
        <AttendanceRegisterGrid
          cls={activeClass}
          students={classStudents}
          year={registerYear}
          monthIndex={registerMonth}
          todayISO={todayISO}
          activeDate={selectedDate}
          onSelectActiveDate={(d) => setSelectedDate(d)}
          holidays={holidays}
          cellStatusMap={cellStatusMap}
          onCellCycle={handleCycleStatus}
        />
      ) : classStudents.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No students enrolled in this class yet. Add students in &ldquo;My Students&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {classStudents.map((stu) => {
            const st =
              cellStatusMap[`${stu.id}::${selectedDate}`] || "present";
            const isPresent = st === "present" || st === "leave";
            const isAbsent = st === "absent";
            const isLate = st === "late";

            return (
              <button
                key={stu.id}
                type="button"
                data-testid={`student-card-${stu.roll_no}`}
                onClick={() => handleCycleStatus(stu.id, selectedDate)}
                className={cn(
                  "group relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-emerald-500 active:scale-[0.98]",
                  isPresent &&
                    "border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15",
                  isAbsent &&
                    "border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/20 shadow-sm shadow-rose-500/10",
                  isLate &&
                    "border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/20"
                )}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <span className="inline-flex h-7 min-w-[2.25rem] items-center justify-center rounded-lg bg-white/80 dark:bg-slate-950/70 px-2 text-xs font-bold text-slate-900 dark:text-white border border-slate-200/70 dark:border-slate-800">
                    #{stu.roll_no}
                  </span>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider",
                      isPresent && "bg-emerald-600 text-white",
                      isAbsent && "bg-rose-600 text-white",
                      isLate && "bg-amber-500 text-slate-950"
                    )}
                  >
                    {isPresent && <UserCheck className="h-3 w-3" />}
                    {isAbsent && <UserX className="h-3 w-3" />}
                    {isLate && <Clock className="h-3 w-3" />}
                    {st}
                  </span>
                </div>

                <div className="mt-3">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                    {stu.full_name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {stu.parent_name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {stu.parent_whatsapp}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-4 left-0 right-0 z-30 px-4">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-5 py-3.5 shadow-2xl backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {formatDateIN(selectedDate)}:
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Present: {activeCounts.present}
            </span>
            <span className="text-slate-400">|</span>
            <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Absent: {activeCounts.absent}
            </span>
            <span className="text-slate-400">|</span>
            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Late: {activeCounts.late}
            </span>
          </div>

          <Button
            size="lg"
            disabled={
              submitting ||
              classStudents.length === 0 ||
              (dirtyDates.size === 0 && Boolean(nonWorkingReason))
            }
            onClick={handleSubmit}
            className="w-full sm:w-auto shadow-lg shadow-emerald-600/20"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? "Saving Register & Sending Alerts..."
              : "Save Register & Send Parent WhatsApp Alerts"}
          </Button>
        </div>
      </div>
    </div>
  );
}
