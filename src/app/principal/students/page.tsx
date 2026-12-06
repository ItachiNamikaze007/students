import { Navbar } from "@/components/navbar";
import { StudentsManagerClient } from "@/components/students-manager-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

const PRINCIPAL_SAMPLE_CSV = `grade,section,roll_no,full_name,parent_name,parent_whatsapp
Class 11,A,1,Kabir Malhotra,Mr. Deepak Malhotra,+91 98260 55101
Class 11,A,2,Niharika Dubey,Mrs. Seema Dubey,+91 98260 55102`;

export default async function PrincipalStudentsPage() {
  const session = await requireRole(["principal", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <StudentsManagerClient
          classes={snapshot.classes}
          studentSummaries={snapshot.studentSummaries}
          scopeLabel="Principal Full-School Access (Any Class / Section)"
          sampleCsv={PRINCIPAL_SAMPLE_CSV}
        />
      </main>
    </div>
  );
}
