import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogInDemoStore,
  getDemoStore,
  upsertMarkInDemoStore,
} from "@/lib/demo-store";
import { assertSchoolScope, requireApiRole } from "@/lib/rbac";
import { EXAM_TERMS, ExamTerm } from "@/types/database";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole(["teacher", "principal", "super_admin"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  try {
    const body = (await req.json()) as {
      classId?: string;
      subjectId?: string;
      examName?: ExamTerm;
      entries?: Array<{
        studentId: string;
        examName?: ExamTerm;
        score: number;
        isAbsent?: boolean;
      }>;
      studentId?: string;
      score?: number;
      maxScore?: number;
      isAbsent?: boolean;
    };

    const defaultTermMeta =
      EXAM_TERMS.find((t) => t.term === body.examName) || EXAM_TERMS[0];

    const batch = body.entries
      ? body.entries
      : body.studentId
      ? [
          {
            studentId: body.studentId,
            examName: defaultTermMeta.term,
            score: Number(body.score || 0),
            isAbsent: Boolean(body.isAbsent),
          },
        ]
      : [];

    if (batch.length === 0) {
      return NextResponse.json(
        { error: "At least one student mark entry is required." },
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

      const { data: subject } = await admin
        .from("subjects")
        .select("*")
        .eq("id", body.subjectId)
        .single();
      if (!subject) {
        return NextResponse.json({ error: "Subject not found." }, { status: 404 });
      }

      try {
        assertSchoolScope(session.school.id, subject.school_id, session.user.role);
      } catch {
        return NextResponse.json(
          { error: "Forbidden: Cross-school tenant access denied." },
          { status: 403 }
        );
      }

      if (session.user.role === "teacher") {
        const assignedToTeacher =
          subject.teacher_id === session.user.id ||
          Boolean(session.user.assigned_subject_ids?.includes(subject.id)) ||
          Boolean(session.user.assigned_class_ids?.includes(subject.class_id));
        if (!assignedToTeacher) {
          return NextResponse.json(
            { error: "Forbidden: Teacher not assigned to this subject." },
            { status: 403 }
          );
        }
      }

      const rowsToUpsert = batch.map((item) => {
        const termMeta =
          EXAM_TERMS.find((t) => t.term === (item.examName || body.examName)) ||
          defaultTermMeta;
        const numericScore = Math.max(
          0,
          Math.min(termMeta.maxMarks, Number(item.score || 0))
        );
        return {
          school_id: session.school.id,
          class_id: body.classId || subject.class_id,
          subject_id: subject.id,
          student_id: item.studentId,
          exam_name: termMeta.term,
          score: item.isAbsent ? 0 : numericScore,
          max_score: termMeta.maxMarks,
          is_absent: Boolean(item.isAbsent),
          updated_by: session.user.id,
          updated_at: new Date().toISOString(),
        };
      });

      const { data: saved, error } = await admin
        .from("marks")
        .upsert(rowsToUpsert, {
          onConflict: "student_id,subject_id,exam_name",
        })
        .select("*");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await admin.from("audit_logs").insert({
        school_id: session.school.id,
        actor_name: session.user.full_name,
        actor_role: session.user.role,
        action: "SAVED_TERM_MARKS",
        target: `${subject.code} • ${body.examName || "All 3 Terms"}`,
        details: `Saved ${(saved || []).length} mark record(s)`,
      });

      return NextResponse.json({
        ok: true,
        savedCount: (saved || []).length,
        marks: saved || [],
      });
    }

    const store = getDemoStore();
    const subject = store.subjects.find((s) => s.id === body.subjectId);
    if (!subject) {
      return NextResponse.json({ error: "Subject not found." }, { status: 404 });
    }

    try {
      assertSchoolScope(session.school.id, subject.school_id, session.user.role);
    } catch {
      return NextResponse.json(
        { error: "Forbidden: Cross-school tenant access denied." },
        { status: 403 }
      );
    }

    if (session.user.role === "teacher") {
      const assignedToTeacher =
        subject.teacher_id === session.user.id ||
        Boolean(session.user.assigned_subject_ids?.includes(subject.id)) ||
        Boolean(session.user.assigned_class_ids?.includes(subject.class_id));
      if (!assignedToTeacher) {
        return NextResponse.json(
          { error: "Forbidden: Teacher not assigned to this subject." },
          { status: 403 }
        );
      }
    }

    const saved = [];
    for (const item of batch) {
      const student = store.students.find(
        (s) => s.id === item.studentId && s.school_id === session.school.id
      );
      if (!student) continue;

      const termMeta =
        EXAM_TERMS.find((t) => t.term === (item.examName || body.examName)) ||
        defaultTermMeta;
      const numericScore = Math.max(
        0,
        Math.min(termMeta.maxMarks, Number(item.score || 0))
      );

      saved.push(
        upsertMarkInDemoStore({
          schoolId: student.school_id,
          classId: body.classId || student.class_id,
          subjectId: subject.id,
          studentId: student.id,
          examName: termMeta.term,
          score: numericScore,
          maxScore: termMeta.maxMarks,
          isAbsent: Boolean(item.isAbsent),
          updatedBy: session.user.id,
        })
      );
    }

    appendAuditLogInDemoStore({
      schoolId: session.school.id,
      actorName: session.user.full_name,
      actorRole: session.user.role,
      action: "SAVED_TERM_MARKS",
      target: `${subject.code} • ${body.examName || "All 3 Terms"}`,
      details: `Saved ${saved.length} mark record(s)`,
    });

    return NextResponse.json({
      ok: true,
      savedCount: saved.length,
      marks: saved,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to save term marks." },
      { status: 500 }
    );
  }
}
