"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";
import { Badge } from "./ui/badge";
import { SchoolClass } from "@/types/database";

interface ParsedRow {
  name: string;
  role: string;
  class_section: string;
  login_id: string;
  email: string;
  dob: string;
}

interface BulkImportModalProps {
  role: "principal" | "teacher";
  classes: SchoolClass[];
  triggerLabel?: string;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parsePreviewRows(csvText: string): ParsedRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const first = splitCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/\s+/g, "_"));
  const hasHeader =
    first.includes("name") || first.includes("email") || first.includes("login_id");
  const headers = hasHeader
    ? first
    : ["name", "role", "class_section", "login_id", "email", "dob"];
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.map((line) => {
    const cols = splitCsvLine(line);
    const get = (key: string, idxFallback: number) => {
      const idx = headers.indexOf(key);
      return idx !== -1 ? cols[idx] || "" : cols[idxFallback] || "";
    };
    return {
      name: get("name", 0),
      role: get("role", 1),
      class_section: get("class_section", 2),
      login_id: get("login_id", 3),
      email: get("email", 4),
      dob: get("dob", 5),
    };
  });
}

export function BulkImportModal({
  role,
  classes,
  triggerLabel = "Bulk Import (CSV)",
}: BulkImportModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    createdCount: number;
    skippedCount: number;
    errors: string[];
  } | null>(null);

  const primaryClassLabel = classes[0]
    ? `${classes[0].grade}-${classes[0].section}`
    : "Class 10-A";

  const sampleCsv = useMemo(() => {
    if (role === "principal") {
      return `name,role,class_section,login_id,email,dob
Kabir Sharma,student,Class 10-A,DPMS-10A-21,kabir.sharma@student.dpms.in,15082010
Meera Joshi,teacher,Class 10-B,TCH-10B-201,meera.joshi@dpmsgwalior.edu.in,`;
    }
    return `name,role,class_section,login_id,email,dob
Aarohi Kulkarni,student,${primaryClassLabel},DPMS-IMP-21,aarohi.kulkarni@student.dpms.in,12052010
Siddharth Verma,student,${primaryClassLabel},DPMS-IMP-22,siddharth.verma@student.dpms.in,`;
  }, [role, primaryClassLabel]);

  const previewRows = useMemo(() => parsePreviewRows(csvText), [csvText]);

  function handleDownloadSample() {
    const blob = new Blob([sampleCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      role === "principal"
        ? "schoolpulse_principal_bulk_import_sample.csv"
        : "schoolpulse_teacher_students_import_sample.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setCsvText(ev.target.result);
      }
    };
    reader.readAsText(file);
  }

  async function handleConfirmImport() {
    if (previewRows.length === 0) {
      setErrorMsg("Please upload or paste a CSV with at least one row.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await fetch("/api/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: previewRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Bulk import failed.");
        return;
      }
      setResult({
        createdCount: data.createdCount ?? 0,
        skippedCount: data.skippedCount ?? 0,
        errors: Array.isArray(data.errors) ? data.errors : [],
      });
      router.refresh();
    } catch {
      setErrorMsg("Network error while importing CSV.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        data-testid="open-bulk-import-btn"
        onClick={() => {
          setOpen(true);
          setResult(null);
          setErrorMsg(null);
        }}
      >
        <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
        {triggerLabel}
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          role === "principal"
            ? "Bulk Import Users (Students & Teachers)"
            : "Bulk Import Students (Assigned Class Only)"
        }
        description={
          role === "principal"
            ? "Columns: name, role (student/teacher), class_section, login_id, email, optional dob (DDMMYYYY). Temp password = dob or Welcome@123. Users must change password on first login."
            : `Only 'student' rows for your assigned class(es) (${classes
                .map((c) => `${c.grade}-${c.section}`)
                .join(", ") || "None"}) are permitted.`
        }
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5 text-emerald-500" />
              <span>{fileName ? `Selected: ${fileName}` : "Upload CSV File"}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleDownloadSample}
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </Button>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Or Paste CSV Content
            </label>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setResult(null);
                setErrorMsg(null);
              }}
              placeholder={sampleCsv}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {/* Preview Table */}
          {previewRows.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">
                  Preview ({previewRows.length} row{previewRows.length === 1 ? "" : "s"})
                </span>
                <Badge variant="info">Temp pwd: DOB or Welcome@123</Badge>
              </div>
              <div className="max-h-48 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-2.5 py-1.5">Name</th>
                      <th className="px-2.5 py-1.5">Role</th>
                      <th className="px-2.5 py-1.5">Class</th>
                      <th className="px-2.5 py-1.5">Login ID</th>
                      <th className="px-2.5 py-1.5">Email</th>
                      <th className="px-2.5 py-1.5">DOB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {previewRows.slice(0, 20).map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-2.5 py-1.5 font-medium">{row.name}</td>
                        <td className="px-2.5 py-1.5 uppercase">{row.role}</td>
                        <td className="px-2.5 py-1.5">{row.class_section}</td>
                        <td className="px-2.5 py-1.5 font-mono">{row.login_id}</td>
                        <td className="px-2.5 py-1.5">{row.email}</td>
                        <td className="px-2.5 py-1.5 font-mono">{row.dob || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && (
            <div
              data-testid="bulk-import-result"
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Created: {result.createdCount} • Skipped: {result.skippedCount}
                </span>
              </div>
              {result.errors.length > 0 && (
                <ul className="list-disc pl-5 space-y-0.5 text-amber-700 dark:text-amber-300 max-h-28 overflow-y-auto">
                  {result.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              disabled={submitting || previewRows.length === 0}
              onClick={handleConfirmImport}
            >
              {submitting ? "Importing..." : `Confirm Import (${previewRows.length})`}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
