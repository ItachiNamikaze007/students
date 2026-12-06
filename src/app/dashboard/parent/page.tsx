import { redirect } from "next/navigation";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function LegacyParentPortalPage() {
  await requireRole(["student"]);
  redirect("/student");
}
