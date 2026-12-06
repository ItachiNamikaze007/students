import { NextRequest, NextResponse } from "next/server";
import { getDemoStore } from "@/lib/demo-store";
import { assertSchoolScope, requireApiRole } from "@/lib/rbac";
import {
  dispatchWhatsAppAlerts,
  WhatsAppAlertRequestItem,
} from "@/lib/whatsapp";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      schoolId?: string;
      schoolName?: string;
      date?: string;
      alerts?: WhatsAppAlertRequestItem[];
    };

    if (!body.alerts || !Array.isArray(body.alerts) || !body.date) {
      return NextResponse.json(
        { error: "date and alerts array are required." },
        { status: 400 }
      );
    }

    const targetSchoolId = body.schoolId || session.school.id;
    try {
      assertSchoolScope(session.school.id, targetSchoolId, session.user.role);
    } catch {
      return NextResponse.json(
        { error: "Forbidden: Cross-school tenant access denied." },
        { status: 403 }
      );
    }

    const store = getDemoStore();
    const school =
      store.schools.find((s) => s.id === targetSchoolId) || session.school;

    const logs = await dispatchWhatsAppAlerts({
      schoolId: school.id,
      schoolName: body.schoolName || school.name,
      date: body.date,
      alerts: body.alerts,
    });

    return NextResponse.json({
      ok: true,
      sent: logs.length,
      logs,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to dispatch WhatsApp alerts." },
      { status: 500 }
    );
  }
}
