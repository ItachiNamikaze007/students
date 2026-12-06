import { Navbar } from "@/components/navbar";
import { TeacherAttendanceClient } from "@/components/teacher-attendance-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TeacherAttendancePage() {
  const session = await requireRole(["teacher"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  const proxyClassIds = new Set(
    snapshot.substituteAssignments
      .filter(
        (sa) =>
          sa.substitute_teacher_id === session.user.id &&
          sa.date === snapshot.today
      )
      .map((sa) => sa.class_id)
  );

  // Strictly scope classes to those assigned to this teacher (or today's proxy)
  const assignedClasses = snapshot.classes.filter(
    (c) =>
      c.class_teacher_id === session.user.id ||
      session.user.assigned_class_ids?.includes(c.id) ||
      proxyClassIds.has(c.id)
  );
  const effectiveClassIds = new Set(assignedClasses.map((c) => c.id));
  const scopedStudents = snapshot.students.filter((s) =>
    effectiveClassIds.has(s.class_id)
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <TeacherAttendanceClient
          schoolName={snapshot.school.name}
          teacherName={session.user.full_name}
          classes={assignedClasses}
          students={scopedStudents}
          existingLogs={snapshot.dailyLogs}
          holidays={snapshot.holidays}
          approvedLeaves={snapshot.leaveRequests.filter(
            (l) => l.status === "approved"
          )}
          todayISO={snapshot.today}
        />
      </main>
    </div>
  );
}
