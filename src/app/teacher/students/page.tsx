import { Navbar } from "@/components/navbar";
import { StudentsManagerClient } from "@/components/students-manager-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TeacherStudentsPage() {
  const session = await requireRole(["teacher"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  const assignedClasses = snapshot.classes.filter(
    (c) =>
      c.class_teacher_id === session.user.id ||
      session.user.assigned_class_ids?.includes(c.id)
  );
  const effectiveClassIds = new Set(assignedClasses.map((c) => c.id));
  const scopedSummaries = snapshot.studentSummaries.filter((s) =>
    effectiveClassIds.has(s.student.class_id)
  );

  const firstClass = assignedClasses[0];
  const sampleCsv = `grade,section,roll_no,full_name,parent_name,parent_whatsapp
${firstClass?.grade || "Class 10"},${firstClass?.section || "A"},11,Aarohi Kulkarni,Mr. Nitin Kulkarni,+91 98260 55111`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <StudentsManagerClient
          classes={assignedClasses}
          studentSummaries={scopedSummaries}
          scopeLabel={`Teacher Class-Scoped Access (${
            assignedClasses.map((c) => `${c.grade}-${c.section}`).join(", ") ||
            "No Class Assigned"
          })`}
          sampleCsv={sampleCsv}
        />
      </main>
    </div>
  );
}
