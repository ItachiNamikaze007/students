import { Navbar } from "@/components/navbar";
import { BillingClient } from "@/components/billing-client";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function PrincipalBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const session = await requireRole(["principal", "super_admin"]);
  const snapshot = await getSchoolSnapshotAsync(session.school.id);
  const resolvedParams = await searchParams;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar school={session.school} user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <BillingClient
          school={snapshot.school}
          expiredReason={resolvedParams.reason === "expired"}
          totalStudents={snapshot.students.length}
        />
      </main>
    </div>
  );
}
