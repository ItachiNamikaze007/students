import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  importStudentsInDemoStore,
} from "@/lib/demo-store";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      rows?: Array<{
        grade: string;
        section: string;
        roll_no: number;
        full_name: string;
        parent_name: string;
        parent_whatsapp: string;
      }>;
    };

    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json(
        { error: "At least one valid CSV student row is required." },
        { status: 400 }
      );
    }

    const validRows = body.rows.filter(
      (r) =>
        r.grade?.trim() &&
        r.section?.trim() &&
        Number.isFinite(Number(r.roll_no)) &&
        Number(r.roll_no) > 0 &&
        r.full_name?.trim() &&
        r.parent_name?.trim() &&
        r.parent_whatsapp?.trim()
    );

    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid student rows found in CSV payload." },
        { status: 400 }
      );
    }

    if (!isDemoMode()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Supabase Service Role not configured." },
          { status: 500 }
        );
      }

      const { data: existingClasses } = await admin
        .from("classes")
        .select("*")
        .eq("school_id", session.school.id);

      const classesList = (existingClasses || []) as Array<{
        id: string;
        grade: string;
        section: string;
        class_teacher_id: string | null;
      }>;

      let imported = 0;
      let createdClasses = 0;
      let skippedOutsideScope = 0;

      for (const row of validRows) {
        let cls = classesList.find(
          (c) =>
            c.grade.toLowerCase() === row.grade.trim().toLowerCase() &&
            c.section.toLowerCase() === row.section.trim().toLowerCase()
        );

        if (session.user.role === "teacher") {
          const allowed =
            cls &&
            (cls.class_teacher_id === session.user.id ||
              session.user.assigned_class_ids?.includes(cls.id));
          if (!allowed) {
            skippedOutsideScope++;
            continue;
          }
        }

        if (!cls) {
          const { data: newCls } = await admin
            .from("classes")
            .insert({
              school_id: session.school.id,
              grade: row.grade.trim(),
              section: row.section.trim().toUpperCase(),
            })
            .select("*")
            .single();
          if (!newCls) continue;
          cls = newCls;
          classesList.push(newCls);
          createdClasses++;
        }

        const gradeNum = cls!.grade.replace(/\D/g, "") || "10";
        const rollNo = Number(row.roll_no);
        const admissionId = `DPMS-${gradeNum}${cls!.section}-${String(rollNo).padStart(2, "0")}`;

        await admin.from("students").upsert(
          {
            school_id: session.school.id,
            class_id: cls!.id,
            roll_no: rollNo,
            admission_id: admissionId,
            full_name: row.full_name.trim(),
            parent_name: row.parent_name.trim(),
            parent_whatsapp: row.parent_whatsapp.trim(),
          },
          { onConflict: "class_id,roll_no" }
        );
        imported++;
      }

      if (session.user.role === "teacher" && imported === 0 && skippedOutsideScope > 0) {
        return NextResponse.json(
          {
            error:
              "Forbidden: CSV rows did not match your assigned class(es).",
          },
          { status: 403 }
        );
      }

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "CSV_STUDENT_IMPORT",
        target: `${imported} Student(s)`,
        details: `Created ${createdClasses} class(es), skipped ${skippedOutsideScope} out-of-scope row(s)`,
      });

      return NextResponse.json(
        { ok: true, imported, createdClasses, skippedOutsideScope },
        { status: 201 }
      );
    }

    let allowedClassIds: string[] | undefined;
    if (session.user.role === "teacher") {
      const store = getDemoStore();
      allowedClassIds = store.classes
        .filter(
          (c) =>
            c.school_id === session.school.id &&
            (c.class_teacher_id === session.user.id ||
              session.user.assigned_class_ids?.includes(c.id))
        )
        .map((c) => c.id);
    }

    const result = importStudentsInDemoStore({
      schoolId: session.school.id,
      allowedClassIds,
      rows: validRows.map((r) => ({
        ...r,
        roll_no: Number(r.roll_no),
      })),
    });

    if (session.user.role === "teacher" && result.imported === 0 && result.skippedOutsideScope > 0) {
      return NextResponse.json(
        {
          error:
            "Forbidden: CSV rows did not match your assigned class(es). Teachers can only import into their own class.",
        },
        { status: 403 }
      );
    }

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "CSV_STUDENT_IMPORT",
      target: `${result.imported} Student(s)`,
      details: `Created ${result.createdClasses} class(es), skipped ${result.skippedOutsideScope} out-of-scope row(s)`,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to import students." },
      { status: 500 }
    );
  }
}
