"use client";

import React, { useMemo } from "react";
import { Lock } from "lucide-react";
import {
  AttendanceStatus,
  Holiday,
  SchoolClass,
  Student,
} from "@/types/database";
import { cn } from "@/lib/utils";

interface AttendanceRegisterGridProps {
  cls: SchoolClass | undefined;
  students: Student[];
  year: number;
  monthIndex: number; // 0-11
  todayISO: string;
  activeDate: string;
  onSelectActiveDate: (dateISO: string) => void;
  holidays: Holiday[];
  /** Map keyed by `${studentId}::${dateISO}` -> AttendanceStatus */
  cellStatusMap: Record<string, AttendanceStatus>;
  onCellCycle: (studentId: string, dateISO: string) => void;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

export function getMonthLabel(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export function AttendanceRegisterGrid({
  cls,
  students,
  year,
  monthIndex,
  todayISO,
  activeDate,
  onSelectActiveDate,
  holidays,
  cellStatusMap,
  onCellCycle,
}: AttendanceRegisterGridProps) {
  const daysInMonth = useMemo(
    () => new Date(year, monthIndex + 1, 0).getDate(),
    [year, monthIndex]
  );

  const holidayMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of holidays) {
      m.set(h.date, h.title);
    }
    return m;
  }, [holidays]);

  const dayColumns = useMemo(() => {
    const cols: Array<{
      day: number;
      dateISO: string;
      dayInitial: string;
      isSunday: boolean;
      holidayTitle: string | null;
      isFuture: boolean;
      isToday: boolean;
      isEditable: boolean;
    }> = [];

    const mm = String(monthIndex + 1).padStart(2, "0");
    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, "0");
      const dateISO = `${year}-${mm}-${dd}`;
      const dateObj = new Date(year, monthIndex, d);
      const dow = dateObj.getDay();
      const isSunday = dow === 0;
      const holidayTitle = holidayMap.get(dateISO) || null;
      const isFuture = dateISO > todayISO;
      const isToday = dateISO === todayISO;
      const isEditable = !isSunday && !holidayTitle && !isFuture;

      cols.push({
        day: d,
        dateISO,
        dayInitial: DAY_INITIALS[dow],
        isSunday,
        holidayTitle,
        isFuture,
        isToday,
        isEditable,
      });
    }
    return cols;
  }, [year, monthIndex, daysInMonth, holidayMap, todayISO]);

  const classLabel = cls ? `${cls.grade}-${cls.section}` : "Class";
  const monthLabel = getMonthLabel(year, monthIndex);

  return (
    <div
      data-testid="attendance-register-book"
      className="rounded-xl border-4 border-red-800 dark:border-red-900 bg-[#fdfbf7] dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
    >
      {/* Classic Register Book Banner */}
      <div className="border-b-2 border-red-800 dark:border-red-900 bg-red-900 text-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold tracking-wide uppercase">
          <span>ATTENDANCE REGISTER</span>
          <span className="opacity-60">|</span>
          <span>Class: {classLabel}</span>
          <span className="opacity-60">|</span>
          <span>Month: {monthLabel}</span>
        </div>
        <div className="text-[11px] font-medium text-amber-100/90">
          Session 2026–27 • Click working day cells to stamp{" "}
          <span className="font-bold text-emerald-300">P</span> /{" "}
          <span className="font-bold text-rose-300">A</span> /{" "}
          <span className="font-bold text-amber-300">L</span> •{" "}
          <span className="font-bold text-sky-300">LV</span> = Approved Leave
        </div>
      </div>

      {/* Scrollable Register Sheet */}
      <div className="overflow-x-auto relative">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-red-800/40 dark:border-slate-700 bg-[#f6f1e7] dark:bg-slate-950">
              {/* Sticky Left Column 1: Roll No */}
              <th className="sticky left-0 z-30 w-14 min-w-[3.5rem] border-r border-red-800/30 dark:border-slate-700 bg-[#f6f1e7] dark:bg-slate-950 px-2 py-2.5 text-center font-bold text-red-900 dark:text-red-300">
                Roll
              </th>
              {/* Sticky Left Column 2: Student Name */}
              <th className="sticky left-[3.5rem] z-30 w-44 min-w-[11rem] border-r-2 border-red-800/50 dark:border-slate-600 bg-[#f6f1e7] dark:bg-slate-950 px-3 py-2.5 text-left font-bold text-red-900 dark:text-red-300">
                Student Name
              </th>

              {/* Date Columns 1..31 */}
              {dayColumns.map((col) => {
                const isSelected = col.dateISO === activeDate;
                return (
                  <th
                    key={col.dateISO}
                    title={
                      col.holidayTitle
                        ? `Holiday: ${col.holidayTitle}`
                        : col.isSunday
                        ? "Sunday (Non-working)"
                        : col.isFuture
                        ? "Future date locked"
                        : `Click to focus ${col.dateISO}`
                    }
                    onClick={() => {
                      if (col.isEditable) onSelectActiveDate(col.dateISO);
                    }}
                    className={cn(
                      "min-w-[2.25rem] border-r border-red-800/20 dark:border-slate-700/80 px-1 py-1.5 text-center select-none transition-colors",
                      col.isEditable && "cursor-pointer hover:bg-amber-100/70 dark:hover:bg-slate-800",
                      (col.isSunday || col.holidayTitle) &&
                        "bg-rose-100/80 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300",
                      col.isFuture &&
                        "opacity-50 bg-slate-100/70 dark:bg-slate-950/60",
                      col.isToday &&
                        "ring-2 ring-inset ring-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
                      isSelected &&
                        !col.isToday &&
                        "ring-2 ring-inset ring-amber-500 bg-amber-50/80 dark:bg-amber-950/30"
                    )}
                  >
                    <div className="flex flex-col items-center leading-tight">
                      <span className="font-bold text-[11px]">{col.day}</span>
                      <span className="text-[10px] opacity-75">
                        {col.dayInitial}
                      </span>
                      {col.isToday && (
                        <span className="mt-0.5 rounded bg-emerald-600 px-1 text-[8px] font-bold text-white">
                          TODAY
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}

              {/* Sticky Right Summary Columns */}
              <th className="sticky right-[6.5rem] z-30 w-12 min-w-[3rem] border-l-2 border-red-800/50 dark:border-slate-600 border-r border-red-800/20 dark:border-slate-700 bg-[#f6f1e7] dark:bg-slate-950 px-1.5 py-2 text-center font-bold text-emerald-800 dark:text-emerald-400">
                Tot P
              </th>
              <th className="sticky right-[3.5rem] z-30 w-12 min-w-[3rem] border-r border-red-800/20 dark:border-slate-700 bg-[#f6f1e7] dark:bg-slate-950 px-1.5 py-2 text-center font-bold text-rose-800 dark:text-rose-400">
                Tot A
              </th>
              <th className="sticky right-0 z-30 w-14 min-w-[3.5rem] bg-[#f6f1e7] dark:bg-slate-950 px-1.5 py-2 text-center font-bold text-red-900 dark:text-red-300">
                Att %
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-red-800/20 dark:divide-slate-800">
            {students.length === 0 ? (
              <tr>
                <td
                  colSpan={daysInMonth + 5}
                  className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  No students enrolled in this class yet.
                </td>
              </tr>
            ) : (
              students.map((stu, rowIdx) => {
                let totalPresent = 0;
                let totalAbsent = 0;
                let totalMarked = 0;

                for (const col of dayColumns) {
                  if (!col.isEditable) continue;
                  const key = `${stu.id}::${col.dateISO}`;
                  const st =
                    cellStatusMap[key] ||
                    (col.dateISO === todayISO ? "present" : undefined);
                  if (st) {
                    totalMarked++;
                    if (st === "absent") {
                      totalAbsent++;
                    } else {
                      // present, late, or leave count toward attended days
                      totalPresent++;
                    }
                  }
                }

                const pct =
                  totalMarked > 0
                    ? Math.round((totalPresent / totalMarked) * 1000) / 10
                    : 100;
                const isLow = pct < 75;

                const rowBg =
                  rowIdx % 2 === 0
                    ? "bg-[#fdfbf7] dark:bg-slate-900"
                    : "bg-[#f8f4eb] dark:bg-slate-950";

                return (
                  <tr key={stu.id} className={rowBg}>
                    {/* Sticky Roll No */}
                    <td
                      className={cn(
                        "sticky left-0 z-20 border-r border-red-800/30 dark:border-slate-700 px-2 py-2 text-center font-bold",
                        rowBg
                      )}
                    >
                      {stu.roll_no}
                    </td>

                    {/* Sticky Student Name */}
                    <td
                      className={cn(
                        "sticky left-[3.5rem] z-20 border-r-2 border-red-800/50 dark:border-slate-600 px-3 py-2 font-semibold truncate max-w-[11rem]",
                        rowBg
                      )}
                    >
                      {stu.full_name}
                    </td>

                    {/* Date Cells */}
                    {dayColumns.map((col) => {
                      if (col.isSunday || col.holidayTitle) {
                        return (
                          <td
                            key={col.dateISO}
                            title={col.holidayTitle || "Sunday"}
                            className="border-r border-red-800/20 dark:border-slate-700/80 bg-rose-100/70 dark:bg-rose-950/40 text-center text-[9px] font-bold tracking-tighter text-rose-700 dark:text-rose-300 select-none"
                          >
                            {col.holidayTitle ? "HOL" : "SUN"}
                          </td>
                        );
                      }

                      const key = `${stu.id}::${col.dateISO}`;
                      const preStatus = cellStatusMap[key];

                      if (col.isFuture) {
                        if (preStatus === "leave") {
                          return (
                            <td
                              key={col.dateISO}
                              data-testid={`reg-cell-${stu.roll_no}-${col.dateISO}`}
                              title="Approved Leave (LV)"
                              className="border-r border-red-800/20 dark:border-slate-700/80 bg-sky-500/15 text-center font-mono text-[11px] font-extrabold text-sky-700 dark:text-sky-400 select-none"
                            >
                              LV
                            </td>
                          );
                        }
                        return (
                          <td
                            key={col.dateISO}
                            title="Future date locked"
                            className="border-r border-red-800/20 dark:border-slate-700/80 bg-slate-100/60 dark:bg-slate-950/50 text-center text-slate-400 cursor-not-allowed"
                          >
                            <Lock className="h-2.5 w-2.5 mx-auto opacity-50" />
                          </td>
                        );
                      }

                      const status =
                        preStatus ||
                        (col.dateISO === todayISO ? "present" : undefined);

                      const stamp =
                        status === "present"
                          ? "P"
                          : status === "leave"
                          ? "LV"
                          : status === "absent"
                          ? "A"
                          : status === "late"
                          ? "L"
                          : "·";

                      return (
                        <td
                          key={col.dateISO}
                          className={cn(
                            "border-r border-red-800/20 dark:border-slate-700/80 p-0 text-center",
                            col.isToday && "bg-emerald-50/70 dark:bg-emerald-950/20"
                          )}
                        >
                          <button
                            type="button"
                            data-testid={`reg-cell-${stu.roll_no}-${col.dateISO}`}
                            aria-label={`Roll ${stu.roll_no} ${stu.full_name} on ${col.dateISO}: ${status || "unmarked"}`}
                            onClick={() => {
                              onSelectActiveDate(col.dateISO);
                              onCellCycle(stu.id, col.dateISO);
                            }}
                            className={cn(
                              "h-8 w-full flex items-center justify-center font-mono text-xs transition-transform active:scale-90 hover:bg-amber-200/50 dark:hover:bg-slate-800",
                              stamp === "P" &&
                                "font-extrabold text-emerald-700 dark:text-emerald-400",
                              stamp === "LV" &&
                                "font-extrabold text-[11px] text-sky-700 dark:text-sky-400 bg-sky-500/15",
                              stamp === "A" &&
                                "font-extrabold text-rose-700 dark:text-rose-400 bg-rose-500/10",
                              stamp === "L" &&
                                "font-extrabold text-amber-700 dark:text-amber-400 bg-amber-500/10",
                              stamp === "·" &&
                                "text-slate-400 dark:text-slate-600"
                            )}
                          >
                            {stamp}
                          </button>
                        </td>
                      );
                    })}

                    {/* Sticky Right Totals */}
                    <td
                      className={cn(
                        "sticky right-[6.5rem] z-20 border-l-2 border-red-800/50 dark:border-slate-600 border-r border-red-800/20 dark:border-slate-700 px-1.5 py-2 text-center font-bold text-emerald-700 dark:text-emerald-400",
                        rowBg
                      )}
                    >
                      {totalPresent}
                    </td>
                    <td
                      className={cn(
                        "sticky right-[3.5rem] z-20 border-r border-red-800/20 dark:border-slate-700 px-1.5 py-2 text-center font-bold text-rose-700 dark:text-rose-400",
                        rowBg
                      )}
                    >
                      {totalAbsent}
                    </td>
                    <td
                      className={cn(
                        "sticky right-0 z-20 px-1.5 py-2 text-center font-extrabold",
                        isLow
                          ? "bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400"
                          : cn(rowBg, "text-emerald-700 dark:text-emerald-400")
                      )}
                    >
                      {pct}%
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
