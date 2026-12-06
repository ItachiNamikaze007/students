import { Navbar } from "@/components/navbar";
import { StudentSubjectDetailClient } from "@/components/student-subject-detail-client";
import { getStudentSubjectDetailAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function StudentSubjectDetailPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const session = await requireRole(["student"]);
  const { subjectId } = await params;
  const detail = await getStudentSubjectDetailAsync(
    session.school.id,
    session.activeStudentId,
    subjectId
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {!detail ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <h2 className="text-lg font-semibold">Subject not found</h2>
          </div>
        ) : (
          <StudentSubjectDetailClient
            school={detail.school}
            activeSummary={detail.activeSummary}
            subjectSummary={detail.subjectSummary}
            attendanceHistory={detail.attendanceHistory}
            syllabus={detail.syllabus}
            materials={detail.materials}
          />
        )}
      </main>
    </div>
  );
}
