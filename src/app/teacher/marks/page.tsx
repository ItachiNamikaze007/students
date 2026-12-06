import { Navbar } from "@/components/navbar";
import { TeacherMarksClient } from "@/components/teacher-marks-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TeacherMarksPage() {
  const session = await requireRole(["teacher"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  const assignedClasses = snapshot.classes.filter(
    (c) =>
      c.class_teacher_id === session.user.id ||
      session.user.assigned_class_ids?.includes(c.id)
  );
  const assignedClassIds = new Set(assignedClasses.map((c) => c.id));

  const assignedSubjects = snapshot.subjects.filter(
    (sub) =>
      sub.teacher_id === session.user.id ||
      session.user.assigned_subject_ids?.includes(sub.id) ||
      assignedClassIds.has(sub.class_id)
  );
  const effectiveSubjects =
    assignedSubjects.length > 0
      ? assignedSubjects
      : snapshot.subjects.slice(0, 2);

  const scopedStudents = snapshot.students.filter((s) =>
    assignedClassIds.has(s.class_id)
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <TeacherMarksClient
          classes={assignedClasses}
          subjects={effectiveSubjects}
          students={scopedStudents}
          existingMarks={snapshot.marks}
        />
      </main>
    </div>
  );
}
