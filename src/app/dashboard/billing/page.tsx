import { redirect } from "next/navigation";
import { requireRole } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function LegacyBillingPage() {
  await requireRole(["principal", "super_admin"]);
  redirect("/principal/billing");
}
