import { Navbar } from "@/components/navbar";
import { TeacherLeavesClient } from "@/components/teacher-leaves-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TeacherLeavesPage() {
  const session = await requireRole(["teacher"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  const assignedClasses = snapshot.classes.filter(
    (c) =>
      c.class_teacher_id === session.user.id ||
      session.user.assigned_class_ids?.includes(c.id)
  );
  const assignedClassIds = new Set(assignedClasses.map((c) => c.id));
  const scopedStudents = snapshot.students.filter((s) =>
    assignedClassIds.has(s.class_id)
  );
  const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
  const scopedLeaves = snapshot.leaveRequests.filter((l) =>
    scopedStudentIds.has(l.student_id)
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <TeacherLeavesClient
          classes={assignedClasses}
          students={scopedStudents}
          leaveRequests={scopedLeaves}
        />
      </main>
    </div>
  );
}
