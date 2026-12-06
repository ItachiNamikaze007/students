import { BarChart3, MessageSquare, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";
import { cn, formatDateIN } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await requireRole(["principal", "teacher", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Compliance Reports &amp; WhatsApp Audit
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          CBSE / ICSE 75% compliance analytics and automated parent WhatsApp dispatch logs
        </p>
      </div>

      {/* Class-Wise Attendance Progress Bars */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-emerald-500" />
            Class-Wise Average Attendance (Session 2026–27)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {snapshot.classOverviews.map((item) => {
            const compliant = item.avgPercentage >= 75;
            return (
              <div key={item.cls.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold">
                    {item.cls.grade}-{item.cls.section} ({item.totalStudents} students)
                  </span>
                  <Badge variant={compliant ? "success" : "danger"}>
                    {item.avgPercentage}%
                  </Badge>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={cn(
                      "h-full rounded-full animate-progress-bar",
                      compliant ? "bg-emerald-500" : "bg-rose-500"
                    )}
                    style={{ width: `${Math.min(item.avgPercentage, 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* WhatsApp Dispatch Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-sky-500" />
            Parent WhatsApp Alert Dispatch Log ({snapshot.whatsappLogs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.whatsappLogs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No WhatsApp absence alerts triggered yet. Mark a student absent in Teacher Roll-Call to trigger an alert.
            </p>
          ) : (
            snapshot.whatsappLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {log.student_name} → {log.parent_name} ({log.parent_whatsapp})
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">{log.provider.toUpperCase()}</Badge>
                    <Badge variant={log.delivered ? "success" : "danger"}>
                      {log.delivered ? "DELIVERED" : "FAILED"}
                    </Badge>
                    <span className="text-slate-500">{formatDateIN(log.date)}</span>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{log.message}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Compliance Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-rose-500" />
            75% Shortage Summary ({snapshot.defaulters.length} Students)
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 dark:text-slate-300">
          {snapshot.defaulters.map((d) => (
            <div
              key={d.student.id}
              className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 py-2 last:border-0"
            >
              <span>
                #{d.student.roll_no} {d.student.full_name} ({d.classLabel})
              </span>
              <Badge variant="danger">{d.percentage}%</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
