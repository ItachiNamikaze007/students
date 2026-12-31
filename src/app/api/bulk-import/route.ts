import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/demo-store";

interface RawImportRow {
  name?: string;
  role?: string;
  class_section?: string;
  login_id?: string;
  email?: string;
  dob?: string;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseCsvText(csvText: string): RawImportRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.toLowerCase().replace(/\s+/g, "_")
  );
  const hasHeader =
    firstCols.includes("name") ||
    firstCols.includes("email") ||
    firstCols.includes("login_id");

  const headers = hasHeader
    ? firstCols
    : ["name", "role", "class_section", "login_id", "email", "dob"];
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.map((line) => {
    const cols = splitCsvLine(line);
    const get = (key: string, fallbackIdx: number) => {
      const idx = headers.indexOf(key);
      if (idx !== -1) return (cols[idx] ?? "").trim();
      return (cols[fallbackIdx] ?? "").trim();
    };
    return {
      name: get("name", 0),
      role: get("role", 1),
      class_section: get("class_section", 2),
      login_id: get("login_id", 3),
      email: get("email", 4),
      dob: get("dob", 5),
    };
  });
}

function normalizeClassKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^class\s*/i, "")
    .replace(/[^a-z0-9]/g, "");
}

function deriveRollNo(loginId: string, usedRolls: Set<number>): number {
  const m = loginId.match(/(\d{1,3})$/);
  const candidate = m ? Number(m[1]) : 0;
  if (candidate > 0 && !usedRolls.has(candidate)) {
    return candidate;
  }
  let next = 1;
  while (usedRolls.has(next)) next++;
  return next;
}

export async function POST(req: NextRequest) {
  // Strictly allow ONLY principal or teacher (reject student with 403)
  const auth = await requireApiRole(["principal", "teacher"]);
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const schoolId = session.school.id;
  const requesterRole = session.user.role;

  let rawRows: RawImportRow[] = [];
  const contentType = req.headers.get("content-type") || "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (file && typeof file !== "string") {
        const text = await file.text();
        rawRows = parseCsvText(text);
      } else {
        const text = String(formData.get("csvText") || "");
        rawRows = parseCsvText(text);
      }
    } else {
      const body = (await req.json()) as {
        rows?: RawImportRow[];
        csvText?: string;
      };
      if (Array.isArray(body.rows)) {
        rawRows = body.rows;
      } else if (typeof body.csvText === "string") {
        rawRows = parseCsvText(body.csvText);
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid CSV payload." },
      { status: 400 }
    );
  }

  if (rawRows.length === 0) {
    return NextResponse.json(
      { error: "No CSV rows found to import." },
      { status: 400 }
    );
  }

  if (rawRows.length > 500) {
    return NextResponse.json(
      { error: "Maximum 500 rows allowed per bulk import batch." },
      { status: 400 }
    );
  }

  let createdCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  if (isDemoMode()) {
    const store = getDemoStore();
    const schoolClasses = store.classes.filter((c) => c.school_id === schoolId);
    const assignedSet = new Set(
      requesterRole === "teacher"
        ? [
            ...(session.user.assigned_class_ids || []),
            ...schoolClasses
              .filter((c) => c.class_teacher_id === session.user.id)
              .map((c) => c.id),
          ]
        : schoolClasses.map((c) => c.id)
    );
    const classByKey = new Map(
      schoolClasses.map((c) => [normalizeClassKey(`${c.grade}-${c.section}`), c])
    );

    const existingEmails = new Set(
      store.profiles.map((p) => p.email.toLowerCase())
    );
    const existingEmpIds = new Set(
      store.profiles
        .filter((p) => p.school_id === schoolId && p.employee_id)
        .map((p) => p.employee_id!.toLowerCase())
    );
    const existingAdmissions = new Set(
      store.students
        .filter((s) => s.school_id === schoolId && s.admission_id)
        .map((s) => s.admission_id!.toLowerCase())
    );

    for (let i = 0; i < rawRows.length; i++) {
      const rowNum = i + 1;
      const r = rawRows[i];
      const name = (r.name || "").trim();
      const role = (r.role || "").trim().toLowerCase();
      const classSection = (r.class_section || "").trim();
      const loginId = (r.login_id || "").trim();
      const email = (r.email || "").trim().toLowerCase();
      const dobRaw = (r.dob || "").replace(/\D/g, "");
      const tempPassword = dobRaw.length === 8 ? dobRaw : "Welcome@123";

      if (!name || !role || !classSection || !loginId || !email) {
        errors.push(`Row ${rowNum}: Missing required field(s).`);
        skippedCount++;
        continue;
      }
      if (role !== "student" && role !== "teacher") {
        errors.push(`Row ${rowNum} (${name}): Invalid role '${role}'.`);
        skippedCount++;
        continue;
      }
      if (requesterRole === "teacher" && role !== "student") {
        errors.push(
          `Row ${rowNum} (${name}): Teachers can only import student accounts.`
        );
        skippedCount++;
        continue;
      }
      const cls = classByKey.get(normalizeClassKey(classSection));
      if (!cls) {
        errors.push(
          `Row ${rowNum} (${name}): Class '${classSection}' not found in this school.`
        );
        skippedCount++;
        continue;
      }
      if (requesterRole === "teacher" && !assignedSet.has(cls.id)) {
        errors.push(
          `Row ${rowNum} (${name}): Class '${classSection}' is not assigned to you.`
        );
        skippedCount++;
        continue;
      }
      if (
        existingEmails.has(email) ||
        (role === "teacher" && existingEmpIds.has(loginId.toLowerCase())) ||
        (role === "student" && existingAdmissions.has(loginId.toLowerCase()))
      ) {
        errors.push(`Row ${rowNum} (${loginId} / ${email}): Duplicate skipped.`);
        skippedCount++;
        continue;
      }

      const id = `demo-imp-${Date.now()}-${i}`;
      store.profiles.push({
        id,
        school_id: schoolId,
        role: role as "student" | "teacher",
        full_name: name,
        phone: null,
        email,
        employee_id: role === "teacher" ? loginId : undefined,
        temp_password: tempPassword,
        is_active: true,
        must_change_password: true,
        assigned_class_ids: role === "teacher" ? [cls.id] : undefined,
      });
      if (role === "student") {
        const usedRolls = new Set(
          store.students
            .filter((s) => s.class_id === cls.id)
            .map((s) => s.roll_no)
        );
        store.students.push({
          id: `stu-${id}`,
          school_id: schoolId,
          class_id: cls.id,
          roll_no: deriveRollNo(loginId, usedRolls),
          admission_id: loginId,
          full_name: name,
          parent_name: "Parent",
          parent_whatsapp: "+91 00000 00000",
          parent_user_id: id,
          temp_password: tempPassword,
        });
        existingAdmissions.add(loginId.toLowerCase());
      } else {
        existingEmpIds.add(loginId.toLowerCase());
      }
      existingEmails.add(email);
      createdCount++;
    }

    return NextResponse.json({
      ok: true,
      createdCount,
      skippedCount,
      errors,
    });
  }

  // Live Supabase Mode
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase admin client unavailable." },
      { status: 500 }
    );
  }

  const [classesRes, profilesRes, studentsRes, tcaRes] = await Promise.all([
    admin
      .from("classes")
      .select("id, grade, section, class_teacher_id")
      .eq("school_id", schoolId),
    admin
      .from("profiles")
      .select("email, employee_id")
      .eq("school_id", schoolId),
    admin
      .from("students")
      .select("class_id, roll_no, admission_id")
      .eq("school_id", schoolId),
    requesterRole === "teacher"
      ? admin
          .from("teacher_class_assignments")
          .select("class_id")
          .eq("school_id", schoolId)
          .eq("teacher_id", session.user.id)
      : Promise.resolve({ data: [] as Array<{ class_id: string }> }),
  ]);

  const schoolClasses = classesRes.data || [];
  const classByKey = new Map(
    schoolClasses.map((c) => [normalizeClassKey(`${c.grade}-${c.section}`), c])
  );

  const teacherAssignedIds = new Set<string>(
    requesterRole === "teacher"
      ? [
          ...(session.user.assigned_class_ids || []),
          ...schoolClasses
            .filter((c) => c.class_teacher_id === session.user.id)
            .map((c) => c.id),
          ...(tcaRes.data || []).map((r) => r.class_id),
        ]
      : schoolClasses.map((c) => c.id)
  );

  const existingEmails = new Set(
    (profilesRes.data || []).map((p) => (p.email || "").toLowerCase())
  );
  const existingEmpIds = new Set(
    (profilesRes.data || [])
      .filter((p) => p.employee_id)
      .map((p) => String(p.employee_id).toLowerCase())
  );
  const existingAdmissions = new Set(
    (studentsRes.data || [])
      .filter((s) => s.admission_id)
      .map((s) => String(s.admission_id).toLowerCase())
  );
  const rollsByClass = new Map<string, Set<number>>();
  for (const s of studentsRes.data || []) {
    const set = rollsByClass.get(s.class_id) || new Set<number>();
    set.add(s.roll_no);
    rollsByClass.set(s.class_id, set);
  }

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = i + 1;
    const r = rawRows[i];
    const name = (r.name || "").trim();
    const role = (r.role || "").trim().toLowerCase();
    const classSection = (r.class_section || "").trim();
    const loginId = (r.login_id || "").trim();
    const email = (r.email || "").trim().toLowerCase();
    const dobRaw = (r.dob || "").replace(/\D/g, "");
    const tempPassword = dobRaw.length === 8 ? dobRaw : "Welcome@123";

    if (!name || !role || !classSection || !loginId || !email) {
      errors.push(`Row ${rowNum}: Missing required field (name, role, class_section, login_id, email).`);
      skippedCount++;
      continue;
    }

    if (!email.includes("@")) {
      errors.push(`Row ${rowNum} (${name}): Invalid email '${email}'.`);
      skippedCount++;
      continue;
    }

    if (role !== "student" && role !== "teacher") {
      errors.push(`Row ${rowNum} (${name}): Role must be 'student' or 'teacher'.`);
      skippedCount++;
      continue;
    }

    if (requesterRole === "teacher" && role !== "student") {
      errors.push(
        `Row ${rowNum} (${name}): Forbidden — teachers may only import student rows.`
      );
      skippedCount++;
      continue;
    }

    const cls = classByKey.get(normalizeClassKey(classSection));
    if (!cls) {
      errors.push(
        `Row ${rowNum} (${name}): Class '${classSection}' does not exist in your school.`
      );
      skippedCount++;
      continue;
    }

    if (requesterRole === "teacher" && !teacherAssignedIds.has(cls.id)) {
      errors.push(
        `Row ${rowNum} (${name}): Class '${classSection}' is not assigned to you.`
      );
      skippedCount++;
      continue;
    }

    if (existingEmails.has(email)) {
      errors.push(`Row ${rowNum} (${email}): Duplicate email skipped.`);
      skippedCount++;
      continue;
    }

    if (role === "teacher" && existingEmpIds.has(loginId.toLowerCase())) {
      errors.push(`Row ${rowNum} (${loginId}): Duplicate teacher login_id skipped.`);
      skippedCount++;
      continue;
    }

    if (role === "student" && existingAdmissions.has(loginId.toLowerCase())) {
      errors.push(`Row ${rowNum} (${loginId}): Duplicate student login_id skipped.`);
      skippedCount++;
      continue;
    }

    const { data: createdAuth, error: authErr } =
      await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: name, role },
      });

    if (authErr || !createdAuth?.user) {
      const msg = authErr?.message || "Failed creating auth user.";
      if (
        msg.toLowerCase().includes("already been registered") ||
        msg.toLowerCase().includes("already exists")
      ) {
        errors.push(`Row ${rowNum} (${email}): Duplicate email in Auth skipped.`);
      } else {
        errors.push(`Row ${rowNum} (${email}): ${msg}`);
      }
      skippedCount++;
      continue;
    }

    const userId = createdAuth.user.id;
    const { error: profErr } = await admin.from("profiles").insert({
      id: userId,
      school_id: schoolId,
      role,
      full_name: name,
      email,
      employee_id: role === "teacher" ? loginId : null,
      is_active: true,
      must_change_password: true,
    });

    if (profErr) {
      await admin.auth.admin.deleteUser(userId);
      errors.push(`Row ${rowNum} (${email}): Profile error — ${profErr.message}`);
      skippedCount++;
      continue;
    }

    if (role === "student") {
      const usedRolls = rollsByClass.get(cls.id) || new Set<number>();
      const rollNo = deriveRollNo(loginId, usedRolls);
      const { error: stuErr } = await admin.from("students").insert({
        school_id: schoolId,
        class_id: cls.id,
        roll_no: rollNo,
        admission_id: loginId,
        full_name: name,
        parent_name: "Parent",
        parent_whatsapp: "+91 00000 00000",
        student_user_id: userId,
        parent_user_id: userId,
        is_active: true,
      });

      if (stuErr) {
        await admin.from("profiles").delete().eq("id", userId);
        await admin.auth.admin.deleteUser(userId);
        errors.push(`Row ${rowNum} (${loginId}): Student error — ${stuErr.message}`);
        skippedCount++;
        continue;
      }

      usedRolls.add(rollNo);
      rollsByClass.set(cls.id, usedRolls);
      existingAdmissions.add(loginId.toLowerCase());
    } else {
      await admin.from("teacher_class_assignments").upsert(
        {
          school_id: schoolId,
          teacher_id: userId,
          class_id: cls.id,
        },
        { onConflict: "teacher_id,class_id" }
      );
      if (!cls.class_teacher_id) {
        await admin
          .from("classes")
          .update({ class_teacher_id: userId })
          .eq("id", cls.id)
          .eq("school_id", schoolId);
        cls.class_teacher_id = userId;
      }
      existingEmpIds.add(loginId.toLowerCase());
    }

    existingEmails.add(email);
    createdCount++;
  }

  await admin.from("audit_logs").insert({
    school_id: schoolId,
    actor_name: session.user.full_name,
    actor_role: requesterRole,
    action: "BULK_CSV_IMPORT",
    target: `${createdCount} created, ${skippedCount} skipped`,
    details: `Bulk CSV import processed ${rawRows.length} row(s).`,
  });

  return NextResponse.json({
    ok: true,
    createdCount,
    skippedCount,
    errors,
  });
}
