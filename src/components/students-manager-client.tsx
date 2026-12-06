"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import { SchoolClass } from "@/types/database";
import { StudentAttendanceSummary } from "@/lib/data-service";

interface StudentsManagerClientProps {
  classes: SchoolClass[];
  studentSummaries: StudentAttendanceSummary[];
  scopeLabel: string;
  sampleCsv: string;
}

export function StudentsManagerClient({
  classes,
  studentSummaries,
  scopeLabel,
  sampleCsv,
}: StudentsManagerClientProps) {
  const router = useRouter();
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    fullName: string;
    admissionId: string;
    rollNo: number;
    classLabel: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [resettingStudentId, setResettingStudentId] = useState<string | null>(null);
  const [resetStudentBanner, setResetStudentBanner] = useState<{
    fullName: string;
    admissionId: string;
    newPassword: string;
  } | null>(null);

  const [csvText, setCsvText] = useState(sampleCsv);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const defaultClassId = classes[0]?.id || "";
  const [form, setForm] = useState({
    classId: defaultClassId,
    rollNo: "",
    fullName: "",
    parentName: "",
    parentWhatsapp: "+91 ",
  });

  const filtered =
    selectedClassFilter === "ALL"
      ? studentSummaries
      : studentSummaries.filter((s) => s.student.class_id === selectedClassFilter);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setCreatedCredentials(null);
    try {
      const res = await fetch("/api/students/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: form.classId,
          rollNo: Number(form.rollNo),
          fullName: form.fullName,
          parentName: form.parentName,
          parentWhatsapp: form.parentWhatsapp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to enroll student.");
        return;
      }
      setCreatedCredentials({
        fullName: data.student.full_name,
        admissionId: data.credentials.admissionId,
        rollNo: data.credentials.rollNo,
        classLabel: data.credentials.classLabel,
        password: data.credentials.password,
      });
      setAddOpen(false);
      setForm({
        classId: form.classId,
        rollNo: "",
        fullName: "",
        parentName: "",
        parentWhatsapp: "+91 ",
      });
      router.refresh();
    } catch {
      setErrorMsg("Network error creating student.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyCredentials() {
    if (!createdCredentials) return;
    const text = `Student: ${createdCredentials.fullName} (${createdCredentials.classLabel})\nRoll No / Admission ID: ${createdCredentials.admissionId} (or Roll #${createdCredentials.rollNo})\nPassword: ${createdCredentials.password}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleResetStudentPassword(studentId: string, fullName: string, admissionId?: string | null) {
    setResettingStudentId(studentId);
    setErrorMsg(null);
    setResetStudentBanner(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "student", targetId: studentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to reset student password.");
        return;
      }
      setResetStudentBanner({
        fullName: data.fullName || fullName,
        admissionId: data.identifier || admissionId || studentId,
        newPassword: data.newPassword,
      });
    } finally {
      setResettingStudentId(null);
    }
  }

  function handleDownloadSampleCSV() {
    const blob = new Blob([sampleCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "schoolpulse_student_import_template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleCSVFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setCsvText(ev.target.result);
      }
    };
    reader.readAsText(file);
  }

  async function handleBulkImport() {
    setSubmitting(true);
    setImportMsg(null);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const dataLines = lines[0]?.toLowerCase().includes("roll_no")
        ? lines.slice(1)
        : lines;

      const rows = dataLines.map((line) => {
        const [grade, section, roll_no, full_name, parent_name, parent_whatsapp] =
          line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        return {
          grade,
          section,
          roll_no: Number(roll_no),
          full_name,
          parent_name,
          parent_whatsapp,
        };
      });

      const res = await fetch("/api/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportMsg(data.error || "Import failed.");
        return;
      }
      setImportMsg(
        `Imported ${data.imported} student(s) successfully.${
          data.skippedOutsideScope
            ? ` (${data.skippedOutsideScope} out-of-scope row(s) skipped)`
            : ""
        }`
      );
      router.refresh();
    } catch {
      setImportMsg("Failed to parse/import CSV.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Student Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {scopeLabel} • {filtered.length} student(s) shown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by Class"
            value={selectedClassFilter}
            onChange={(e) => setSelectedClassFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="ALL">All Permitted Classes ({classes.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grade}-{c.section}
              </option>
            ))}
          </select>

          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />
            Bulk CSV Import
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Student
          </Button>
        </div>
      </div>

      {/* Copyable Student Credentials Card after Single Add */}
      {createdCredentials && (
        <Card
          data-testid="student-credentials-card"
          className="border-emerald-500/50 bg-emerald-500/10"
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                Student Enrolled: {createdCredentials.fullName} ({createdCredentials.classLabel})
              </div>
              <p className="text-slate-700 dark:text-slate-200 font-mono">
                Roll No: <strong>#{createdCredentials.rollNo}</strong> • Admission ID:{" "}
                <strong>{createdCredentials.admissionId}</strong> • Password:{" "}
                <strong>{createdCredentials.password}</strong>
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={handleCopyCredentials}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy Credentials"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Password Reset Banner */}
      {resetStudentBanner && (
        <Card
          data-testid="student-password-reset-card"
          className="border-amber-500/50 bg-amber-500/10"
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold text-sm">
                <KeyRound className="h-4 w-4" />
                Password Reset: {resetStudentBanner.fullName}
              </div>
              <p className="text-slate-700 dark:text-slate-200 font-mono">
                Admission ID: <strong>{resetStudentBanner.admissionId}</strong> • New Temporary Password:{" "}
                <strong>{resetStudentBanner.newPassword}</strong>
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `Student: ${resetStudentBanner.fullName}\nAdmission ID: ${resetStudentBanner.admissionId}\nNew Password: ${resetStudentBanner.newPassword}`
                );
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy New Password"}
            </Button>
          </CardContent>
        </Card>
      )}

      {errorMsg && !addOpen && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* Roster Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Enrolled Students Roster</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Roll No</th>
                  <th className="py-2 pr-3">Admission ID</th>
                  <th className="py-2 pr-3">Student Name</th>
                  <th className="py-2 pr-3">Parent / Guardian</th>
                  <th className="py-2 pr-3">WhatsApp</th>
                  <th className="py-2 pr-3">Attendance</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.student.id}>
                    <td className="py-2.5 pr-3 font-medium">{s.classLabel}</td>
                    <td className="py-2.5 pr-3 font-semibold">#{s.student.roll_no}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-500 dark:text-slate-400">
                      {s.student.admission_id || "—"}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                      {s.student.full_name}
                    </td>
                    <td className="py-2.5 pr-3">{s.student.parent_name}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {s.student.parent_whatsapp}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={s.compliant ? "success" : "danger"}>
                        {s.compliant ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {s.percentage}%
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={resettingStudentId === s.student.id}
                        onClick={() =>
                          handleResetStudentPassword(
                            s.student.id,
                            s.student.full_name,
                            s.student.admission_id
                          )
                        }
                      >
                        <KeyRound className="h-3 w-3" />
                        {resettingStudentId === s.student.id
                          ? "Resetting..."
                          : "Reset Password"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add Single Student Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Student"
        description="Generates an Admission ID and copyable Student Portal login password."
      >
        <form onSubmit={handleAddStudent} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Class &amp; Section *</label>
              <select
                required
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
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
              <label className="text-xs font-semibold">Roll Number *</label>
              <Input
                type="number"
                min={1}
                required
                placeholder="e.g., 11"
                value={form.rollNo}
                onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">Student Full Name *</label>
            <Input
              required
              placeholder="e.g., Aarohi Kulkarni"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Parent / Guardian Name *</label>
              <Input
                required
                placeholder="e.g., Mr. Nitin Kulkarni"
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Parent WhatsApp *</label>
              <Input
                required
                placeholder="+91 98260 55111"
                value={form.parentWhatsapp}
                onChange={(e) => setForm({ ...form, parentWhatsapp: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Enrolling..." : "Enroll & Generate Password"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk CSV Student Importer"
        description="Format: grade,section,roll_no,full_name,parent_name,parent_whatsapp"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadSampleCSV}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download Sample CSV
            </Button>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload .CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCSVFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs"
          />

          {importMsg && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
              {importMsg}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Close
            </Button>
            <Button type="button" disabled={submitting} onClick={handleBulkImport}>
              {submitting ? "Importing..." : "Import CSV Students"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
