"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Crown, ShieldCheck, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";
import {
  ClassMonitor,
  MonitorRole,
  SchoolClass,
  Student,
} from "@/types/database";
import {
  StudentAcademicRank,
  StudentAttendanceSummary,
} from "@/lib/data-service";

interface PrincipalAcademicsClientProps {
  classes: SchoolClass[];
  students: Student[];
  studentSummaries: StudentAttendanceSummary[];
  studentRankings: StudentAcademicRank[];
  classMonitors: ClassMonitor[];
}

export function PrincipalAcademicsClient({
  classes,
  students,
  studentSummaries,
  studentRankings,
  classMonitors,
}: PrincipalAcademicsClientProps) {
  const router = useRouter();
  const [selectedClassId, setSelectedClassId] = useState<string>("ALL");
  const [appointOpen, setAppointOpen] = useState(false);
  const [savingMonitor, setSavingMonitor] = useState(false);

  const [monitorForm, setMonitorForm] = useState({
    classId: classes.find((c) => students.some((s) => s.class_id === c.id))?.id || classes[0]?.id || "",
    studentId: "",
    monitorRole: "Head Monitor" as MonitorRole,
  });

  const classMap = new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`]));
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const attMap = new Map(studentSummaries.map((s) => [s.student.id, s]));
  const rankMap = new Map(studentRankings.map((r) => [r.student.id, r]));

  const top10List = useMemo(() => {
    const filtered =
      selectedClassId === "ALL"
        ? studentRankings
        : studentRankings.filter((r) => r.student.class_id === selectedClassId);
    return filtered.slice(0, 10).map((r, idx) => ({ ...r, rank: idx + 1 }));
  }, [studentRankings, selectedClassId]);

  const classStudentsForModal = useMemo(
    () =>
      students
        .filter((s) => s.class_id === monitorForm.classId)
        .sort((a, b) => a.roll_no - b.roll_no),
    [students, monitorForm.classId]
  );

  async function handleAppointMonitor(e: React.FormEvent) {
    e.preventDefault();
    const chosenStu = monitorForm.studentId || classStudentsForModal[0]?.id;
    if (!monitorForm.classId || !chosenStu) return;
    setSavingMonitor(true);
    try {
      const res = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: monitorForm.classId,
          studentId: chosenStu,
          monitorRole: monitorForm.monitorRole,
        }),
      });
      if (res.ok) {
        setAppointOpen(false);
        router.refresh();
      }
    } finally {
      setSavingMonitor(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Academics: Top 10 Rankers &amp; Class Monitors
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Session 2026–27 merit rankings across all classes &amp; appointed student monitors
          </p>
        </div>

        <Button size="sm" onClick={() => setAppointOpen(true)}>
          <Crown className="h-4 w-4" />
          Appoint / Change Monitor
        </Button>
      </div>

      {/* Top 10 Students Per Class */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-amber-500" />
              Top 10 Students Leaderboard
            </CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ranked by aggregated 3-Term Exam Percentage
            </p>
          </div>
          <select
            aria-label="Filter Top 10 by Class"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="ALL">All Classes ({classes.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grade}-{c.section}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent>
          {top10List.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No exam marks recorded for this class yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Rank</th>
                    <th className="py-2 pr-3">Student Name</th>
                    <th className="py-2 pr-3">Roll No</th>
                    <th className="py-2 pr-3">Class</th>
                    <th className="py-2 pr-3">Attendance %</th>
                    <th className="py-2 pr-3">Total Marks</th>
                    <th className="py-2 pr-3">Percentage</th>
                    <th className="py-2">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {top10List.map((r) => (
                    <tr key={r.student.id}>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            r.rank === 1
                              ? "warning"
                              : r.rank <= 3
                              ? "success"
                              : "default"
                          }
                        >
                          #{r.rank}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                        {r.student.full_name}
                      </td>
                      <td className="py-2.5 pr-3">#{r.student.roll_no}</td>
                      <td className="py-2.5 pr-3">{r.classLabel}</td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={r.attendancePct >= 75 ? "success" : "danger"}
                        >
                          {r.attendancePct}%
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {r.totalObtained} / {r.totalMax}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {r.overallPct}%
                      </td>
                      <td className="py-2.5">
                        <Badge variant="info">{r.grade}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Class Monitors Grid */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Award className="h-5 w-5 text-emerald-500" />
          Appointed Class Monitors
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classMonitors.map((mon) => {
            const stu = studentMap.get(mon.student_id);
            if (!stu) return null;
            const clsLabel = classMap.get(mon.class_id) || "Class";
            const att = attMap.get(stu.id);
            const rank = rankMap.get(stu.id);

            return (
              <Card key={mon.id} className="border-emerald-500/30">
                <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2 space-y-0">
                  <div>
                    <Badge variant="success" className="mb-1.5">
                      <ShieldCheck className="h-3 w-3" />
                      {mon.monitor_role}
                    </Badge>
                    <CardTitle className="text-base">{stu.full_name}</CardTitle>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {clsLabel} • Roll #{stu.roll_no}
                    </p>
                  </div>
                  <Badge variant="default">{clsLabel}</Badge>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-lg bg-slate-100 dark:bg-slate-950 p-2">
                      <span className="text-slate-500 block">Overall Marks</span>
                      <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                        {rank ? `${rank.overallPct}% (${rank.grade})` : "—"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-100 dark:bg-slate-950 p-2">
                      <span className="text-slate-500 block">Attendance</span>
                      <span className="font-bold text-sm">
                        {att ? `${att.percentage}%` : "—"}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 pt-1">
                    Parent: {stu.parent_name} ({stu.parent_whatsapp})
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Appoint / Change Class Monitor Modal */}
      <Modal
        open={appointOpen}
        onClose={() => setAppointOpen(false)}
        title="Appoint / Change Class Monitor"
      >
        <form onSubmit={handleAppointMonitor} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Select Class</label>
            <select
              value={monitorForm.classId}
              onChange={(e) =>
                setMonitorForm({
                  ...monitorForm,
                  classId: e.target.value,
                  studentId: "",
                })
              }
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade}-{c.section}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Monitor Role</label>
            <select
              value={monitorForm.monitorRole}
              onChange={(e) =>
                setMonitorForm({
                  ...monitorForm,
                  monitorRole: e.target.value as MonitorRole,
                })
              }
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="Head Monitor">Head Monitor</option>
              <option value="Boy Monitor">Boy Monitor</option>
              <option value="Girl Monitor">Girl Monitor</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Select Student</label>
            <select
              value={monitorForm.studentId || classStudentsForModal[0]?.id || ""}
              onChange={(e) =>
                setMonitorForm({ ...monitorForm, studentId: e.target.value })
              }
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {classStudentsForModal.length === 0 ? (
                <option value="">No students enrolled in this class</option>
              ) : (
                classStudentsForModal.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.roll_no} {s.full_name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAppointOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={savingMonitor || classStudentsForModal.length === 0}
            >
              {savingMonitor ? "Saving..." : "Save Monitor"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
