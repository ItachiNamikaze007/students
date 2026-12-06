import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  createNoticeInDemoStore,
  getDemoStore,
} from "@/lib/demo-store";
import { getSchoolSnapshotAsync } from "@/lib/live-data";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { NoticeCategory } from "@/types/database";

export async function GET() {
  const auth = await requireApiRole(["student", "teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;

  const snapshot = await getSchoolSnapshotAsync(auth.session.school.id);
  return NextResponse.json({ notices: snapshot.notices });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["principal", "teacher", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      title?: string;
      category?: NoticeCategory;
      classId?: string | null;
    };

    if (!body.title?.trim()) {
      return NextResponse.json(
        { error: "Notice title is required." },
        { status: 400 }
      );
    }

    const category: NoticeCategory =
      body.category &&
      ["Fee", "Exam", "PTM", "Holiday", "Class"].includes(body.category)
        ? body.category
        : session.user.role === "teacher"
        ? "Class"
        : "Exam";

    if (isDemoMode()) {
      const store = getDemoStore();
      let targetClassId: string | null = body.classId || null;
      let targetClassLabel: string | null = null;

      if (session.user.role === "teacher") {
        const teacherClasses = store.classes.filter(
          (c) =>
            c.school_id === session.school.id &&
            (c.class_teacher_id === session.user.id ||
              session.user.assigned_class_ids?.includes(c.id))
        );
        const chosenClass = targetClassId
          ? teacherClasses.find((c) => c.id === targetClassId)
          : teacherClasses[0];

        if (!chosenClass) {
          return NextResponse.json(
            { error: "Forbidden: Teachers may only post notices for their assigned class." },
            { status: 403 }
          );
        }
        targetClassId = chosenClass.id;
        targetClassLabel = `${chosenClass.grade}-${chosenClass.section}`;
      } else if (targetClassId) {
        const cls = store.classes.find(
          (c) => c.id === targetClassId && c.school_id === session.school.id
        );
        if (cls) targetClassLabel = `${cls.grade}-${cls.section}`;
      }

      const notice = createNoticeInDemoStore({
        schoolId: session.school.id,
        title: body.title.trim(),
        category,
        classId: targetClassId,
        classLabel: targetClassLabel,
        postedByName: session.user.full_name,
        postedByRole: session.user.role,
      });

      appendAuditLogInDemoStore({
        schoolId: session.school.id,
        actorName: session.user.full_name,
        actorRole: session.user.role,
        action: targetClassLabel ? "POSTED_CLASS_NOTICE" : "PUBLISHED_NOTICE",
        target: targetClassLabel || "All School",
        details: notice.title,
      });

      return NextResponse.json({ ok: true, notice }, { status: 201 });
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Supabase admin client unavailable." }, { status: 500 });
    }
    const { data: schoolClasses } = await admin
      .from("classes")
      .select("id, grade, section, class_teacher_id")
      .eq("school_id", session.school.id);

    let targetClassId: string | null = body.classId || null;
    let targetClassLabel: string | null = null;

    if (session.user.role === "teacher") {
      const assignedIds = new Set(session.user.assigned_class_ids || []);
      const teacherClasses = (schoolClasses ?? []).filter(
        (c) => c.class_teacher_id === session.user.id || assignedIds.has(c.id)
      );
      const chosenClass = targetClassId
        ? teacherClasses.find((c) => c.id === targetClassId)
        : teacherClasses[0];

      if (!chosenClass) {
        return NextResponse.json(
          { error: "Forbidden: Teachers may only post notices for their assigned class." },
          { status: 403 }
        );
      }
      targetClassId = chosenClass.id;
      targetClassLabel = `${chosenClass.grade}-${chosenClass.section}`;
    } else if (targetClassId) {
      const cls = (schoolClasses ?? []).find((c) => c.id === targetClassId);
      if (cls) {
        targetClassLabel = `${cls.grade}-${cls.section}`;
      } else {
        targetClassId = null;
      }
    }

    const { data: inserted, error } = await admin
      .from("notices")
      .insert({
        school_id: session.school.id,
        title: body.title.trim(),
        category,
        class_id: targetClassId,
        posted_by_name: session.user.full_name,
        posted_by_role: session.user.role,
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { error: error?.message || "Failed to publish notice." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      school_id: session.school.id,
      actor_name: session.user.full_name,
      actor_role: session.user.role,
      action: targetClassLabel ? "POSTED_CLASS_NOTICE" : "PUBLISHED_NOTICE",
      target: targetClassLabel || "All School",
      details: body.title.trim(),
    });

    return NextResponse.json(
      {
        ok: true,
        notice: {
          ...inserted,
          class_label: targetClassLabel,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to publish notice." },
      { status: 500 }
    );
  }
}
