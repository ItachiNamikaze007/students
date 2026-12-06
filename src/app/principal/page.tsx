import { Navbar } from "@/components/navbar";
import { PrincipalDashboardClient } from "@/components/principal-dashboard-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function PrincipalPortalPage() {
  const session = await requireRole(["principal", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <PrincipalDashboardClient
          school={snapshot.school}
          schoolWideAvg={snapshot.schoolWideAvg}
          totalStudents={snapshot.students.length}
          totalTeachers={snapshot.teachers.length}
          classOverviews={snapshot.classOverviews}
          pendingClassesToday={snapshot.pendingClassesToday}
          todayIsNonWorking={snapshot.todayIsNonWorking}
          defaulters={snapshot.defaulters}
          notices={snapshot.notices}
          leaveRequests={snapshot.leaveRequests}
          students={snapshot.students}
          whatsappLogs={snapshot.whatsappLogs}
          auditLogs={snapshot.auditLogs}
          todayISO={snapshot.today}
        />
      </main>
    </div>
  );
}
