/**
 * Idempotent Live Supabase Seed Script for SchoolPulse AMS
 * Usage:
 *   node scripts/seed-supabase.mjs
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in env or .env.local
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local"
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || "Pass@1234";

async function ensureAuthUser({ email, fullName, role, schoolId, phone = null, employeeId = null }) {
  const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const existing = listData?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );

  let userId = existing?.id;
  if (!userId) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });
    if (error || !created.user) {
      throw new Error(`Failed creating auth user ${email}: ${error?.message}`);
    }
    userId = created.user.id;
  }

  const { error: profileErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      school_id: schoolId,
      role,
      full_name: fullName,
      email,
      phone,
      employee_id: employeeId,
      is_active: true,
    },
    { onConflict: "id" }
  );
  if (profileErr) {
    throw new Error(`Failed upserting profile ${email}: ${profileErr.message}`);
  }
  return userId;
}

async function run() {
  console.log("Seeding SchoolPulse AMS into Supabase:", supabaseUrl);

  // 1. Ensure Demo School
  const schoolName = "Delhi Public Model School, Gwalior";
  const { data: existingSchools } = await admin
    .from("schools")
    .select("*")
    .eq("name", schoolName)
    .limit(1);

  let school = existingSchools?.[0];
  if (!school) {
    const { data: insertedSchool, error } = await admin
      .from("schools")
      .insert({
        name: schoolName,
        board: "CBSE",
        city: "Gwalior",
        plan_tier: "pro",
        subscription_status: "active",
        trial_ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      })
      .select("*")
      .single();
    if (error || !insertedSchool) {
      throw new Error(`Failed creating school: ${error?.message}`);
    }
    school = insertedSchool;
  }

  // 2. Provision optional Super Admin (only when SUPER_ADMIN_EMAIL env var is provided), Principal & Teachers
  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const superAdminId = superAdminEmail
    ? await ensureAuthUser({
        email: superAdminEmail,
        fullName: process.env.SUPER_ADMIN_NAME?.trim() || "Platform Super Admin",
        role: "super_admin",
        schoolId: school.id,
        phone: null,
      })
    : null;
  const principalId = await ensureAuthUser({
    email: "principal@dpmsgwalior.edu.in",
    fullName: "Dr. Arvind Kulshreshtha",
    role: "principal",
    schoolId: school.id,
    phone: "+91 98260 11000",
  });
  const teacher1Id = await ensureAuthUser({
    email: "anita.sharma@dpmsgwalior.edu.in",
    fullName: "Mrs. Anita Sharma",
    role: "teacher",
    schoolId: school.id,
    phone: "+91 98260 22001",
    employeeId: "TCH-101",
  });
  const teacher2Id = await ensureAuthUser({
    email: "rajesh.verma@dpmsgwalior.edu.in",
    fullName: "Mr. Rajesh Verma",
    role: "teacher",
    schoolId: school.id,
    phone: "+91 98260 22002",
    employeeId: "TCH-102",
  });

  // 3. Ensure Classes 1..12 (Sections A & B)
  const classRows = [];
  for (let g = 1; g <= 12; g++) {
    for (const sec of ["A", "B"]) {
      const grade = `Class ${g}`;
      let classTeacherId = null;
      if (g === 10 && sec === "A") classTeacherId = teacher1Id;
      if (g === 10 && sec === "B") classTeacherId = teacher2Id;

      const { data: existingCls } = await admin
        .from("classes")
        .select("*")
        .eq("school_id", school.id)
        .eq("grade", grade)
        .eq("section", sec)
        .maybeSingle();

      if (existingCls) {
        classRows.push(existingCls);
      } else {
        const { data: createdCls, error } = await admin
          .from("classes")
          .insert({
            school_id: school.id,
            grade,
            section: sec,
            class_teacher_id: classTeacherId,
            academic_year: "2026-27",
          })
          .select("*")
          .single();
        if (error) throw new Error(`Failed class ${grade}-${sec}: ${error.message}`);
        classRows.push(createdCls);
      }
    }
  }

  const class10A = classRows.find((c) => c.grade === "Class 10" && c.section === "A");
  const class10B = classRows.find((c) => c.grade === "Class 10" && c.section === "B");

  if (class10A) {
    await admin.from("teacher_class_assignments").upsert(
      { school_id: school.id, teacher_id: teacher1Id, class_id: class10A.id },
      { onConflict: "teacher_id,class_id" }
    );
  }
  if (class10B) {
    await admin.from("teacher_class_assignments").upsert(
      { school_id: school.id, teacher_id: teacher2Id, class_id: class10B.id },
      { onConflict: "teacher_id,class_id" }
    );
  }

  // 4. Subjects for Class 10-A
  const subjectDefs = [
    { name: "Mathematics", code: "MAT101", teacher_name: "Mrs. Anita Sharma", teacher_id: teacher1Id },
    { name: "Science", code: "SCI102", teacher_name: "Mr. Rajesh Verma", teacher_id: teacher2Id },
    { name: "English", code: "ENG103", teacher_name: "Mrs. Anita Sharma", teacher_id: teacher1Id },
    { name: "Social Science", code: "SST104", teacher_name: "Mr. Rajesh Verma", teacher_id: teacher2Id },
  ];
  const subjects10A = [];
  if (class10A) {
    for (const s of subjectDefs) {
      const { data: exSub } = await admin
        .from("subjects")
        .select("*")
        .eq("school_id", school.id)
        .eq("class_id", class10A.id)
        .eq("code", s.code)
        .maybeSingle();
      if (exSub) {
        subjects10A.push(exSub);
      } else {
        const { data: createdSub, error } = await admin
          .from("subjects")
          .insert({
            school_id: school.id,
            class_id: class10A.id,
            ...s,
          })
          .select("*")
          .single();
        if (error) throw new Error(`Failed subject ${s.code}: ${error.message}`);
        subjects10A.push(createdSub);
      }
    }
  }

  // 5. Students in Class 10-A
  const studentDefs = [
    {
      roll_no: 1,
      admission_id: "DPMS-10A-01",
      email: "aarav.verma@student.dpms.in",
      full_name: "Aarav Verma",
      parent_name: "Mr. Sandeep Verma",
      parent_whatsapp: "+91 98260 44101",
    },
    {
      roll_no: 2,
      admission_id: "DPMS-10A-02",
      email: "diya.sharma@student.dpms.in",
      full_name: "Diya Sharma",
      parent_name: "Mrs. Kavita Sharma",
      parent_whatsapp: "+91 98260 44102",
    },
    {
      roll_no: 3,
      admission_id: "DPMS-10A-03",
      email: "rohan.gupta@student.dpms.in",
      full_name: "Rohan Gupta",
      parent_name: "Mr. Manoj Gupta",
      parent_whatsapp: "+91 98260 44103",
    },
    {
      roll_no: 4,
      admission_id: "DPMS-10A-04",
      email: "ananya.singh@student.dpms.in",
      full_name: "Ananya Singh",
      parent_name: "Mr. Vikram Singh",
      parent_whatsapp: "+91 98260 44104",
    },
    {
      roll_no: 5,
      admission_id: "DPMS-10A-05",
      email: "vivaan.patel@student.dpms.in",
      full_name: "Vivaan Patel",
      parent_name: "Mrs. Nidhi Patel",
      parent_whatsapp: "+91 98260 44105",
    },
  ];

  let firstStudentId = null;
  if (class10A) {
    for (const st of studentDefs) {
      const stuUserId = await ensureAuthUser({
        email: st.email,
        fullName: st.full_name,
        role: "student",
        schoolId: school.id,
        phone: st.parent_whatsapp,
      });

      const { data: exStu } = await admin
        .from("students")
        .select("*")
        .eq("class_id", class10A.id)
        .eq("roll_no", st.roll_no)
        .maybeSingle();

      let studentId = exStu?.id;
      if (!studentId) {
        const { data: createdStu, error } = await admin
          .from("students")
          .insert({
            school_id: school.id,
            class_id: class10A.id,
            roll_no: st.roll_no,
            admission_id: st.admission_id,
            full_name: st.full_name,
            parent_name: st.parent_name,
            parent_whatsapp: st.parent_whatsapp,
            student_user_id: stuUserId,
            parent_user_id: stuUserId,
            is_active: true,
          })
          .select("*")
          .single();
        if (error) throw new Error(`Failed student ${st.full_name}: ${error.message}`);
        studentId = createdStu.id;
      }

      if (!firstStudentId) firstStudentId = studentId;

      // Seed Term Fee Ledger
      const { data: exFee } = await admin
        .from("student_fees")
        .select("id")
        .eq("student_id", studentId)
        .limit(1);
      if (!exFee?.length) {
        await admin.from("student_fees").insert({
          school_id: school.id,
          student_id: studentId,
          term_name: "Term-2 Tuition & Exam Fee (2026-27)",
          total_fee: 18500,
          paid_amount: st.roll_no === 1 ? 18500 : st.roll_no === 2 ? 10000 : 0,
          due_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
          status: st.roll_no === 1 ? "paid" : st.roll_no === 2 ? "partial" : "pending",
        });
      }

      // Seed 3-Term Marks
      for (const sub of subjects10A) {
        const terms = [
          { exam_name: "1st Term", score: 82 + ((st.roll_no * 3) % 15) },
          { exam_name: "2nd Term (Half-Yearly)", score: 78 + ((st.roll_no * 4) % 18) },
          { exam_name: "3rd Term (Final Exam)", score: 85 + ((st.roll_no * 2) % 13) },
        ];
        for (const tm of terms) {
          await admin.from("marks").upsert(
            {
              school_id: school.id,
              class_id: class10A.id,
              subject_id: sub.id,
              student_id: studentId,
              exam_name: tm.exam_name,
              score: tm.score,
              max_score: 100,
              is_absent: false,
              updated_by: teacher1Id,
            },
            { onConflict: "student_id,subject_id,exam_name" }
          );
        }
      }
    }
  }

  // 6. Seed Sample Notices & Pending Leave Request
  const { data: exNotices } = await admin
    .from("notices")
    .select("id")
    .eq("school_id", school.id)
    .limit(1);
  if (!exNotices?.length) {
    await admin.from("notices").insert([
      {
        school_id: school.id,
        title: "CBSE 75% Attendance Compliance Circular — Term-2 Admit Cards",
        category: "Exam",
        posted_by_name: "Dr. Arvind Kulshreshtha",
        posted_by_role: "principal",
      },
      {
        school_id: school.id,
        title: "Winter Parent-Teacher Meeting scheduled this Saturday 09:00 AM",
        category: "PTM",
        posted_by_name: "Dr. Arvind Kulshreshtha",
        posted_by_role: "principal",
      },
    ]);
  }

  if (firstStudentId) {
    const { data: exLeave } = await admin
      .from("leave_requests")
      .select("id")
      .eq("student_id", firstStudentId)
      .limit(1);
    if (!exLeave?.length) {
      const todayISO = new Date().toISOString().slice(0, 10);
      await admin.from("leave_requests").insert({
        school_id: school.id,
        student_id: firstStudentId,
        from_date: todayISO,
        to_date: todayISO,
        reason: "Family medical appointment (submitted for Class Teacher review)",
        status: "pending",
      });
    }
  }

  console.log("\n✅ Seed complete!");
  console.log("   School ID:", school.id);
  if (superAdminEmail && superAdminId) {
    console.log("   Super Admin (/super-admin/login):", `${superAdminEmail} /`, DEMO_PASSWORD, `(uid: ${superAdminId})`);
  } else {
    console.log("   Super Admin (/super-admin/login): Skipped (set SUPER_ADMIN_EMAIL to provision or manage in Supabase Auth)");
  }
  console.log("   Principal (/login):              ", "principal@dpmsgwalior.edu.in /", DEMO_PASSWORD, `(uid: ${principalId})`);
  console.log("   Teacher 10-A (/login):           ", "anita.sharma@dpmsgwalior.edu.in (or TCH-101) /", DEMO_PASSWORD);
  console.log("   Teacher 10-B (/login):           ", "rajesh.verma@dpmsgwalior.edu.in (or TCH-102) /", DEMO_PASSWORD);
  for (const st of studentDefs) {
    console.log(`   Student #${st.roll_no} (/login):             `, `${st.email} (or ${st.admission_id}) /`, DEMO_PASSWORD);
  }
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
