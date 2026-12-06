"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import {
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  MessageSquare,
  Printer,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { School, SchoolClass, Student, StudentFee } from "@/types/database";
import { formatDateIN, formatINR } from "@/lib/utils";
import { buildWhatsAppAppFallbackUrl } from "@/lib/whatsapp";

interface PrincipalFeesClientProps {
  school: School;
  classes: SchoolClass[];
  students: Student[];
  studentFees: StudentFee[];
}

export function PrincipalFeesClient({
  school,
  classes,
  students,
  studentFees,
}: PrincipalFeesClientProps) {
  const router = useRouter();
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "pending" | "partial" | "paid">("ALL");
  const [updatingFeeId, setUpdatingFeeId] = useState<string | null>(null);

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`]));

  const totalCollected = studentFees.reduce((acc, f) => acc + f.paid_amount, 0);
  const totalPending = studentFees.reduce((acc, f) => acc + f.due_amount, 0);

  const rows = useMemo(() => {
    return studentFees
      .map((fee) => {
        const stu = studentMap.get(fee.student_id);
        return {
          fee,
          student: stu,
          classLabel: stu ? classMap.get(stu.class_id) || "—" : "—",
        };
      })
      .filter((item) => {
        if (!item.student) return false;
        if (classFilter !== "ALL" && item.student.class_id !== classFilter)
          return false;
        if (statusFilter !== "ALL" && item.fee.status !== statusFilter)
          return false;
        return true;
      });
  }, [studentFees, classFilter, statusFilter, studentMap, classMap]);

  async function handleMarkPaid(feeId: string) {
    setUpdatingFeeId(feeId);
    try {
      const res = await fetch("/api/fees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feeId }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setUpdatingFeeId(null);
    }
  }

  function handlePrintReceipt(
    fee: StudentFee,
    student: Student,
    classLabel: string
  ) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const receiptNo = `RCPT-${fee.id.slice(-6).toUpperCase()}`;

    // Border & Header
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.6);
    doc.rect(12, 12, 186, 148);

    doc.setFillColor(15, 23, 42);
    doc.rect(12, 12, 186, 30, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text(school.name, 18, 24);
    doc.setFontSize(9.5);
    doc.text(
      `${school.board} Board • ${school.city} • OFFICIAL FEE PAYMENT RECEIPT (Session 2026–27)`,
      18,
      34
    );

    // Receipt metadata
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.text(`Receipt No: ${receiptNo}`, 18, 52);
    doc.text(`Issue Date: ${formatDateIN(fee.updated_at.slice(0, 10))}`, 138, 52);

    doc.setDrawColor(203, 213, 225);
    doc.line(18, 56, 192, 56);

    // Student details
    doc.setFontSize(10.5);
    doc.text(`Student Name: ${student.full_name}`, 18, 65);
    doc.text(`Class & Section: ${classLabel} (Roll #${student.roll_no})`, 18, 72);
    doc.text(`Admission ID: ${student.admission_id || "—"}`, 125, 65);
    doc.text(`Parent: ${student.parent_name}`, 125, 72);

    // Fee Breakdown Table
    doc.setFillColor(241, 245, 249);
    doc.rect(18, 82, 174, 9, "F");
    doc.setFontSize(9.5);
    doc.text("Fee Particulars / Term", 22, 88);
    doc.text("Total Fee", 110, 88);
    doc.text("Paid Amount", 138, 88);
    doc.text("Balance Due", 168, 88);

    doc.rect(18, 91, 174, 14);
    doc.text(fee.term_name, 22, 100);
    doc.text(`INR ${fee.total_fee.toLocaleString("en-IN")}`, 110, 100);
    doc.text(`INR ${fee.paid_amount.toLocaleString("en-IN")}`, 138, 100);
    doc.text(`INR ${fee.due_amount.toLocaleString("en-IN")}`, 168, 100);

    // Payment Status Pill
    doc.setFontSize(10.5);
    doc.setTextColor(fee.status === "paid" ? 5 : 180, fee.status === "paid" ? 150 : 83, fee.status === "paid" ? 105 : 9);
    doc.text(`Payment Status: ${fee.status.toUpperCase()}`, 18, 118);

    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8.5);
    doc.text(
      "Note: System-generated receipt issued via SchoolPulse AMS. Retain for school records.",
      18,
      146
    );
    doc.setTextColor(15, 23, 42);
    doc.line(142, 140, 190, 140);
    doc.setFontSize(9);
    doc.text("Accounts Officer / Principal", 146, 146);

    doc.save(
      `Fee_Receipt_${student.full_name.replace(/\s+/g, "_")}_${receiptNo}.pdf`
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pending Fees Tracker (INR)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track school fee dues, send 1-click WhatsApp reminders, and reconcile payments
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter Fees by Class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="ALL">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grade}-{c.section}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Fees by Status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | "pending" | "partial" | "paid"
              )
            }
            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-emerald-500/40">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500">
              Total Fee Collected
            </CardTitle>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatINR(totalCollected)}
            </div>
          </CardContent>
        </Card>

        <Card className="border-rose-500/40">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500">
              Total Pending Dues
            </CardTitle>
            <IndianRupee className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-rose-600 dark:text-rose-400">
              {formatINR(totalPending)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs uppercase tracking-wider text-slate-500">
              Defaulter / Partial Accounts
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-600 dark:text-amber-400">
              {studentFees.filter((f) => f.status !== "paid").length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Student Fee Ledger ({rows.length} records)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Total Fee</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Due Amount</th>
                  <th className="py-2 pr-3">Due Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map(({ fee, student, classLabel }) => {
                  if (!student) return null;
                  const reminderMsg = `Dear ${student.parent_name}, gentle reminder from ${school.name}: ${fee.term_name} due amount ${formatINR(
                    fee.due_amount
                  )} for ${student.full_name} (${classLabel}, Roll #${student.roll_no}) is due by ${formatDateIN(
                    fee.due_date
                  )}.`;
                  const waUrl = buildWhatsAppAppFallbackUrl(
                    student.parent_whatsapp,
                    reminderMsg
                  );

                  return (
                    <tr key={fee.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                        #{student.roll_no} {student.full_name}
                      </td>
                      <td className="py-2.5 pr-3">{classLabel}</td>
                      <td className="py-2.5 pr-3">{formatINR(fee.total_fee)}</td>
                      <td className="py-2.5 pr-3 text-emerald-600 dark:text-emerald-400">
                        {formatINR(fee.paid_amount)}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-rose-600 dark:text-rose-400">
                        {formatINR(fee.due_amount)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {formatDateIN(fee.due_date)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            fee.status === "paid"
                              ? "success"
                              : fee.status === "partial"
                              ? "warning"
                              : "danger"
                          }
                        >
                          {fee.status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(fee.status === "paid" || fee.status === "partial") && (
                            <Button
                              size="sm"
                              variant="outline"
                              data-testid={`print-receipt-${fee.id}`}
                              onClick={() =>
                                handlePrintReceipt(fee, student, classLabel)
                              }
                            >
                              <Printer className="h-3 w-3" />
                              Print Receipt
                            </Button>
                          )}
                          {fee.status !== "paid" ? (
                            <>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <MessageSquare className="h-3 w-3" />
                                Send Fee Reminder on WhatsApp
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                              <Button
                                size="sm"
                                disabled={updatingFeeId === fee.id}
                                onClick={() => handleMarkPaid(fee.id)}
                              >
                                {updatingFeeId === fee.id ? "Saving..." : "Mark Paid"}
                              </Button>
                            </>
                          ) : (
                            <span className="text-emerald-500 font-medium text-[11px]">
                              Cleared
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
