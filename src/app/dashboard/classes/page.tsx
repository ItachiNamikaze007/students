import Link from "next/link";
import { CheckCircle2, AlertTriangle, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ClassesStudentsPage() {
  const session = await requireRole(["principal", "teacher", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Classes &amp; Student Directory
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {snapshot.school.name} • {snapshot.classes.length} active sections •{" "}
            {snapshot.students.length} enrolled students
          </p>
        </div>
        {session.user.role === "teacher" && (
          <Link href="/teacher">
            <Button size="sm">Mark Today&apos;s Roll Call</Button>
          </Link>
        )}
      </div>

      {/* Classes Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {snapshot.classOverviews.map((item) => (
          <Card key={item.cls.id}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">
                {item.cls.grade} — Section {item.cls.section}
              </CardTitle>
              <Badge variant={item.markedToday ? "success" : "warning"}>
                {item.markedToday ? "Marked Today" : "Pending"}
              </Badge>
            </CardHeader>
            <CardContent className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                <Users className="h-3.5 w-3.5 text-emerald-500" />
                {item.totalStudents} Students • Avg {item.avgPercentage}%
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Full Student Roster */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Complete Student Roster (Session 2026–27)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Roll No</th>
                  <th className="py-2 pr-3">Student Name</th>
                  <th className="py-2 pr-3">Parent / Guardian</th>
                  <th className="py-2 pr-3">WhatsApp</th>
                  <th className="py-2 pr-3">Attended / Total</th>
                  <th className="py-2">75% Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {snapshot.studentSummaries.map((s) => (
                  <tr key={s.student.id}>
                    <td className="py-2.5 pr-3 font-medium">{s.classLabel}</td>
                    <td className="py-2.5 pr-3 font-semibold">#{s.student.roll_no}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                      {s.student.full_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                      {s.student.parent_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {s.student.parent_whatsapp}
                    </td>
                    <td className="py-2.5 pr-3">
                      {s.presentDays + s.lateDays} / {s.totalDays}
                    </td>
                    <td className="py-2.5">
                      <Badge variant={s.compliant ? "success" : "danger"}>
                        {s.compliant ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {s.percentage}%
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
