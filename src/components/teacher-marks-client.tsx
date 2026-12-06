"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, CheckCircle2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  EXAM_TERMS,
  ExamTerm,
  MarkEntry,
  SchoolClass,
  Student,
  Subject,
} from "@/types/database";
import { getGradeFromPercentage } from "@/lib/utils";

interface TeacherMarksClientProps {
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  existingMarks: MarkEntry[];
}

type StudentTermInputs = Record<
  ExamTerm,
  { score: string; isAbsent: boolean }
>;

export function TeacherMarksClient({
  classes,
  subjects,
  students,
  existingMarks,
}: TeacherMarksClientProps) {
  const router = useRouter();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || "");
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    subjects[0]?.id || ""
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.class_id === selectedClassId)
        .sort((a, b) => a.roll_no - b.roll_no),
    [students, selectedClassId]
  );

  const [markInputs, setMarkInputs] = useState<Record<string, StudentTermInputs>>(
    {}
  );

  useEffect(() => {
    const next: Record<string, StudentTermInputs> = {};
    for (const stu of classStudents) {
      const stuEntry = {} as StudentTermInputs;
      for (const t of EXAM_TERMS) {
        const found = existingMarks.find(
          (m) =>
            m.student_id === stu.id &&
            m.subject_id === selectedSubjectId &&
            m.exam_name === t.term
        );
        stuEntry[t.term] = found
          ? {
              score: found.is_absent ? "0" : String(found.score),
              isAbsent: Boolean(found.is_absent),
            }
          : { score: "", isAbsent: false };
      }
      next[stu.id] = stuEntry;
    }
    setMarkInputs(next);
  }, [classStudents, selectedSubjectId, existingMarks]);

  function updateCell(
    studentId: string,
    term: ExamTerm,
    patch: Partial<{ score: string; isAbsent: boolean }>
  ) {
    setMarkInputs((prev) => {
      const currStudent = prev[studentId] || {
        "1st Term": { score: "", isAbsent: false },
        "2nd Term (Half-Yearly)": { score: "", isAbsent: false },
        "3rd Term (Final Exam)": { score: "", isAbsent: false },
      };
      return {
        ...prev,
        [studentId]: {
          ...currStudent,
          [term]: {
            ...currStudent[term],
            ...patch,
          },
        },
      };
    });
  }

  async function handleSaveAllTerms() {
    if (!selectedSubjectId || classStudents.length === 0) return;
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const entries: Array<{
        studentId: string;
        examName: ExamTerm;
        score: number;
        isAbsent: boolean;
      }> = [];

      for (const stu of classStudents) {
        const stuRow = markInputs[stu.id];
        if (!stuRow) continue;
        for (const t of EXAM_TERMS) {
          const cell = stuRow[t.term];
          if (!cell) continue;
          if (cell.score === "" && !cell.isAbsent) continue;
          const clamped = Math.max(
            0,
            Math.min(t.maxMarks, Number(cell.score || 0))
          );
          entries.push({
            studentId: stu.id,
            examName: t.term,
            score: cell.isAbsent ? 0 : clamped,
            isAbsent: cell.isAbsent,
          });
        }
      }

      if (entries.length === 0) {
        setErrorMsg("Enter at least one mark before saving.");
        return;
      }

      const res = await fetch("/api/marks/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          entries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save term marks.");
        return;
      }
      setSavedMsg(
        `Saved 3-Term marks (${data.savedCount} entries) with live Total / 300 & CBSE Grades.`
      );
      router.refresh();
    } catch {
      setErrorMsg("Network error saving marks.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-2">
            <BookOpenCheck className="h-3.5 w-3.5" />
            3-Term CBSE Gradebook (1st Term • Half-Yearly • Final Exam)
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Term-Wise Marks Entry
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enter marks (0–100 or AB) across all 3 school terms; Total (out of 300),
            %, and Grade calculate automatically
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Assigned Class
            </label>
            <select
              aria-label="Select Class"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade}-{c.section}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Assigned Subject
            </label>
            <select
              aria-label="Select Subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <CardTitle className="text-base">
            3-Term Marks Register (Max 100 per term • Total 300)
          </CardTitle>
          <Button
            size="sm"
            disabled={saving || classStudents.length === 0}
            onClick={handleSaveAllTerms}
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Term Marks"}
          </Button>
        </CardHeader>
        <CardContent>
          {classStudents.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No students enrolled in this class yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Roll</th>
                    <th className="py-2 pr-3">Student Name</th>
                    {EXAM_TERMS.map((t) => (
                      <th key={t.term} className="py-2 pr-3 whitespace-nowrap">
                        {t.term} (100)
                      </th>
                    ))}
                    <th className="py-2 pr-3">Total (300)</th>
                    <th className="py-2 pr-3">%</th>
                    <th className="py-2">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {classStudents.map((stu) => {
                    const row = markInputs[stu.id];
                    let totalObtained = 0;
                    let totalMax = 0;

                    if (row) {
                      for (const t of EXAM_TERMS) {
                        const cell = row[t.term];
                        if (cell && (cell.score !== "" || cell.isAbsent)) {
                          totalObtained += cell.isAbsent ? 0 : Number(cell.score || 0);
                          totalMax += t.maxMarks;
                        }
                      }
                    }

                    const pct =
                      totalMax > 0
                        ? Math.round((totalObtained / totalMax) * 1000) / 10
                        : 0;
                    const grade =
                      totalMax > 0 ? getGradeFromPercentage(pct) : "—";

                    return (
                      <tr key={stu.id}>
                        <td className="py-2.5 pr-3 font-semibold">
                          #{stu.roll_no}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {stu.full_name}
                        </td>
                        {EXAM_TERMS.map((t) => {
                          const cell = row?.[t.term] || {
                            score: "",
                            isAbsent: false,
                          };
                          return (
                            <td key={t.term} className="py-2.5 pr-3">
                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  aria-label={`${stu.full_name} ${t.term}`}
                                  disabled={cell.isAbsent}
                                  value={cell.isAbsent ? "0" : cell.score}
                                  onChange={(e) =>
                                    updateCell(stu.id, t.term, {
                                      score: e.target.value,
                                    })
                                  }
                                  className="h-8 w-20 text-xs"
                                />
                                <label
                                  title="Mark Absent (AB)"
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={cell.isAbsent}
                                    onChange={(e) =>
                                      updateCell(stu.id, t.term, {
                                        isAbsent: e.target.checked,
                                      })
                                    }
                                  />
                                  AB
                                </label>
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-2.5 pr-3 font-bold whitespace-nowrap">
                          {totalMax > 0 ? `${totalObtained} / ${totalMax}` : "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {totalMax > 0 ? `${pct}%` : "—"}
                        </td>
                        <td className="py-2.5">
                          <Badge
                            variant={
                              grade === "E"
                                ? "danger"
                                : grade === "—"
                                ? "default"
                                : "success"
                            }
                          >
                            {grade}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
