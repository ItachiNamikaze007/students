import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/session";
import { ROLE_HOME_PATH } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function DashboardIndexPage() {
  const session = await getSessionContext();
  redirect(ROLE_HOME_PATH[session.user.role]);
}
