"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  AttendanceLog,
  School,
  StudyMaterialItem,
  SyllabusChapter,
} from "@/types/database";
import {
  StudentAttendanceSummary,
  SubjectAttendanceSummary,
} from "@/lib/data-service";
import { cn, formatDateIN } from "@/lib/utils";

interface StudentSubjectDetailClientProps {
  school: School;
  activeSummary: StudentAttendanceSummary;
  subjectSummary: SubjectAttendanceSummary;
  attendanceHistory: AttendanceLog[];
  syllabus: SyllabusChapter[];
  materials: StudyMaterialItem[];
}

type SubjectTab = "syllabus" | "marks" | "attendance" | "materials";

export function StudentSubjectDetailClient({
  school,
  activeSummary,
  subjectSummary,
  attendanceHistory,
  syllabus,
  materials,
}: StudentSubjectDetailClientProps) {
  const [activeTab, setActiveTab] = useState<SubjectTab>("syllabus");
  const { subject, attended, total, percentage, compliant, termMarks } =
    subjectSummary;

  function handleDownloadSyllabus() {
    const lines = [
      `${school.name} — Syllabus Tracker (Session 2026–27)`,
      `Subject: ${subject.code} ${subject.name} (${subject.teacher_name})`,
      `Student: ${activeSummary.student.full_name} (${activeSummary.classLabel})`,
      "",
      ...syllabus.map(
        (c) =>
          `Chapter ${c.chapter_no}: ${c.title} [${c.status}]\n  Topics: ${c.topics.join(", ")}`
      ),
    ].join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${subject.code}_Syllabus_2026_27.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const TABS: Array<{ id: SubjectTab; label: string; icon: typeof BookOpen }> = [
    { id: "syllabus", label: "Syllabus", icon: BookOpen },
    { id: "marks", label: "Marks & Performance", icon: TrendingUp },
    { id: "attendance", label: "Attendance History", icon: CalendarDays },
    { id: "materials", label: "Study Material & Homework", icon: FileText },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="space-y-3">
        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Student Portal
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{subject.code}</Badge>
              <Badge variant={compliant ? "success" : "danger"}>
                {percentage}% Attendance ({attended}/{total})
              </Badge>
              <Badge variant="default">
                Overall Grade: {subjectSummary.overallMarksGrade} (
                {subjectSummary.overallMarksPct}%)
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight mt-2">
              {subject.name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Faculty: {subject.teacher_name} • {activeSummary.student.full_name} (
              {activeSummary.classLabel}, Roll #{activeSummary.student.roll_no})
            </p>
          </div>
        </div>
      </div>

      {/* 4 Clean Tabs */}
      <div
        role="tablist"
        aria-label="Subject Workspace Tabs"
        className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              role="tab"
              aria-selected={active}
              size="sm"
              variant={active ? "default" : "outline"}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* Tab 1: Syllabus */}
      {activeTab === "syllabus" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-emerald-500" />
              Chapter-Wise Syllabus Tracker ({syllabus.length} Chapters)
            </CardTitle>
            <Button size="sm" variant="outline" onClick={handleDownloadSyllabus}>
              <Download className="h-3.5 w-3.5" />
              Download Syllabus
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {syllabus.map((ch) => (
              <div
                key={ch.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm">
                    Chapter {ch.chapter_no}: {ch.title}
                  </span>
                  <Badge
                    variant={
                      ch.status === "Completed"
                        ? "success"
                        : ch.status === "In Progress"
                        ? "warning"
                        : "default"
                    }
                  >
                    {ch.status === "Completed" && (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {ch.status}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ch.topics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Marks & Performance */}
      {activeTab === "marks" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-amber-500" />
              3-Term Marks &amp; Class Comparison
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              {termMarks.map((tm) => (
                <div
                  key={tm.term}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      {tm.term}
                    </span>
                    <Badge variant={tm.grade === "AB" ? "danger" : "info"}>
                      Grade {tm.grade}
                    </Badge>
                  </div>
                  <div className="text-2xl font-bold">
                    {tm.isAbsent
                      ? "ABSENT"
                      : tm.grade === "—"
                      ? "Pending"
                      : `${tm.score} / ${tm.maxScore}`}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <p>Class Highest: {tm.classHighest} / {tm.maxScore}</p>
                    <p>Class Average: {tm.classAverage} / {tm.maxScore}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">
                Cumulative Total: {subjectSummary.overallMarksScore} /{" "}
                {subjectSummary.overallMarksMax}
              </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                Aggregate: {subjectSummary.overallMarksPct}% (Grade{" "}
                {subjectSummary.overallMarksGrade})
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Attendance History */}
      {activeTab === "attendance" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-sky-500" />
              Date-by-Date Attendance Log ({attendanceHistory.length} records)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {attendanceHistory.map((log) => (
                <div
                  key={log.id}
                  className={cn(
                    "flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium",
                    log.status === "present"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : log.status === "absent"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  )}
                >
                  <span>{formatDateIN(log.date)}</span>
                  <span className="uppercase font-bold">{log.status}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 4: Study Material & Homework */}
      {activeTab === "materials" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4 text-emerald-500" />
              Teacher-Shared Notes, Homework &amp; Test Schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {materials.map((mat) => (
              <div
                key={mat.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        mat.kind === "Homework"
                          ? "warning"
                          : mat.kind === "Test Schedule"
                          ? "danger"
                          : "info"
                      }
                    >
                      {mat.kind}
                    </Badge>
                    <span className="font-semibold text-sm">{mat.title}</span>
                  </div>
                  {mat.due_date && (
                    <span className="text-xs text-slate-500">
                      Due: {formatDateIN(mat.due_date)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {mat.description}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
