import { Navbar } from "@/components/navbar";
import { ParentPortalClient } from "@/components/parent-portal-client";
import { getParentStudentDataAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function StudentPortalPage() {
  const session = await requireRole(["student"]);
  const data = await getParentStudentDataAsync(
    session.school.id,
    session.activeStudentId
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {!data ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <h2 className="text-lg font-semibold">No students enrolled yet</h2>
          </div>
        ) : (
          <ParentPortalClient
            school={data.school}
            activeSummary={data.activeSummary}
            subjectSummaries={data.subjectSummaries}
            overallMarksPct={data.overallMarksPct}
            overallMarksGrade={data.overallMarksGrade}
            schoolNotices={data.schoolNotices}
            classNotices={data.classNotices}
            academicEvents={data.academicEvents}
            timetable={data.timetable}
            studentLeaves={data.studentLeaves}
            recentDailyLogs={data.recentDailyLogs}
          />
        )}
      </main>
    </div>
  );
}
