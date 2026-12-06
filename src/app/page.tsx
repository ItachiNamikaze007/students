import { redirect } from "next/navigation";
import { getOptionalSessionContext } from "@/lib/session";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getOptionalSessionContext();
  if (session) {
    redirect(ROLE_HOME_PATH[session.user.role]);
  }
  redirect("/login");
}
