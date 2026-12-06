import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";
import { LeavesClient } from "@/components/leaves-client";

export const dynamic = "force-dynamic";

export default async function LeavesPage() {
  const session = await requireRole(["student", "teacher", "principal", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <LeavesClient
      leaveRequests={snapshot.leaveRequests}
      students={snapshot.students}
      userRole={session.user.role}
      activeStudentId={session.activeStudentId}
    />
  );
}
