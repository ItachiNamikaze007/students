import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";
import { NoticesClient } from "@/components/notices-client";

export const dynamic = "force-dynamic";

export default async function NoticesPage() {
  const session = await requireRole(["student", "teacher", "principal", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <NoticesClient
      notices={snapshot.notices}
      userRole={session.user.role}
    />
  );
}
