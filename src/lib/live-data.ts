import { createAdminSupabaseClient } from "./supabase/admin";
import { isDemoMode } from "./supabase/config";
import {
  getDemoStore,
  sortClassesNaturally,
} from "./demo-store";
import {
  getParentStudentData as getDemoParentStudentData,
  getSchoolSnapshot as getDemoSchoolSnapshot,
  getStudentSubjectDetail as getDemoStudentSubjectDetail,
} from "./data-service";
import {
  AcademicEvent,
  AttendanceLog,
  AuditLog,
  ClassMonitor,
  EXAM_TERMS,
  Holiday,
  LeaveRequest,
  MarkEntry,
  Notice,
  Profile,
  School,
  SchoolClass,
  Student,
  StudentFee,
  StudyMaterialItem,
  Subject,
  SubstituteAssignment,
  SyllabusChapter,
  TimetableSlot,
  WhatsAppAlertLog,
} from "@/types/database";
import {
  ClassAttendanceOverview,
  StudentAcademicRank,
  StudentAttendanceSummary,
  SubjectAttendanceSummary,
  SubjectTermMark,
} from "./data-service";
import {
  getAttendancePercentage,
  getGradeFromPercentage,
  getTodayISO,
  isCompliantAttendance,
} from "./utils";
import { buildWhatsAppAppFallbackUrl } from "./whatsapp";

const DEFAULT_EVENTS: AcademicEvent[] = [
  {
    id: "ev-1",
    title: "PTM & Term-2 Progress Review",
    date: getTodayISO(),
    type: "PTM",
    description: "Mandatory parent interaction for students below 75% attendance",
  },
  {
    id: "ev-2",
    title: "2nd Term (Half-Yearly) Exams",
    date: getTodayISO(),
    type: "Exam",
    description: "Morning shift 08:30 AM – 11:30 AM | Admit cards require 75% attendance",
  },
];

const DEFAULT_TIMETABLE: TimetableSlot[] = [
  { period: 1, time: "08:00 - 08:45", monday: "MAT101", tuesday: "SCI102", wednesday: "MAT101", thursday: "ENG103", friday: "MAT101", saturday: "AI106" },
  { period: 2, time: "08:45 - 09:30", monday: "SCI102", tuesday: "MAT101", wednesday: "ENG103", thursday: "SCI102", friday: "SST104", saturday: "MAT101" },
  { period: 3, time: "09:30 - 10:15", monday: "ENG103", tuesday: "SST104", wednesday: "HIN105", thursday: "MAT101", friday: "SCI102", saturday: "ENG103" },
  { period: 4, time: "10:35 - 11:20", monday: "SST104", tuesday: "HIN105", wednesday: "SCI102", thursday: "AI106", friday: "ENG103", saturday: "PT / Club" },
  { period: 5, time: "11:20 - 12:05", monday: "HIN105", tuesday: "ENG103", wednesday: "AI106", thursday: "SST104", friday: "HIN105", saturday: "Library" },
  { period: 6, time: "12:05 - 12:50", monday: "AI106", tuesday: "AI106", wednesday: "SST104", thursday: "HIN105", friday: "AI106", saturday: "Half Day" },
];

export async function getAllSchoolsAsync(): Promise<{
  schools: School[];
  totalStudents: number;
  totalWhatsAppLogs: number;
}> {
  if (isDemoMode()) {
    const store = getDemoStore();
    return {
      schools: store.schools,
      totalStudents: store.students.length,
      totalWhatsAppLogs: store.whatsapp_logs.length,
    };
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    const store = getDemoStore();
    return {
      schools: store.schools,
      totalStudents: store.students.length,
      totalWhatsAppLogs: store.whatsapp_logs.length,
    };
  }

  const [schoolsRes, stuCountRes, waCountRes] = await Promise.all([
    admin
      .from("schools")
      .select("id, name, board, city, plan_tier, subscription_status, trial_ends_at, razorpay_sub_id, created_at")
      .order("created_at", { ascending: false }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("whatsapp_logs").select("id", { count: "exact", head: true }),
  ]);

  return {
    schools: (schoolsRes.data || []) as School[],
    totalStudents: stuCountRes.count || 0,
    totalWhatsAppLogs: waCountRes.count || 0,
  };
}

export async function getSchoolSnapshotAsync(schoolId: string) {
  if (isDemoMode()) {
    return getDemoSchoolSnapshot(schoolId);
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return getDemoSchoolSnapshot(schoolId);
  }

  const [
    schoolRes,
    classesRes,
    teachersRes,
    tcaRes,
    studentsRes,
    subjectsRes,
    logsRes,
    marksRes,
    holidaysRes,
    monitorsRes,
    feesRes,
    subsRes,
    auditRes,
    leavesRes,
    noticesRes,
    waRes,
  ] = await Promise.all([
    admin
      .from("schools")
      .select("id, name, board, city, plan_tier, subscription_status, trial_ends_at, razorpay_sub_id, created_at")
      .eq("id", schoolId)
      .single(),
    admin
      .from("classes")
      .select("id, school_id, grade, section, class_teacher_id, academic_year")
      .eq("school_id", schoolId),
    admin
      .from("profiles")
      .select("id, school_id, role, full_name, phone, email, employee_id, is_active, created_at")
      .eq("school_id", schoolId)
      .eq("role", "teacher"),
    admin
      .from("teacher_class_assignments")
      .select("teacher_id, class_id")
      .eq("school_id", schoolId),
    admin
      .from("students")
      .select("id, school_id, class_id, roll_no, admission_id, full_name, parent_name, parent_whatsapp, student_user_id, parent_user_id, is_active")
      .eq("school_id", schoolId)
      .order("roll_no"),
    admin
      .from("subjects")
      .select("id, school_id, class_id, name, code, teacher_name, teacher_id")
      .eq("school_id", schoolId),
    admin
      .from("attendance_logs")
      .select("id, school_id, class_id, student_id, subject_id, date, status, marked_by, whatsapp_sent, created_at")
      .eq("school_id", schoolId),
    admin
      .from("marks")
      .select("id, school_id, class_id, subject_id, student_id, exam_name, score, max_score, is_absent, updated_by, updated_at")
      .eq("school_id", schoolId),
    admin
      .from("holidays")
      .select("id, school_id, date, title")
      .eq("school_id", schoolId),
    admin
      .from("class_monitors")
      .select("id, school_id, class_id, student_id, monitor_role, appointed_at")
      .eq("school_id", schoolId),
    admin
      .from("student_fees")
      .select("id, school_id, student_id, term_name, total_fee, paid_amount, due_amount, due_date, status, updated_at")
      .eq("school_id", schoolId),
    admin
      .from("substitute_assignments")
      .select("id, school_id, class_id, substitute_teacher_id, date, assigned_by, created_at")
      .eq("school_id", schoolId),
    admin
      .from("audit_logs")
      .select("id, school_id, actor_name, actor_role, action, target, details, created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("leave_requests")
      .select("id, school_id, student_id, from_date, to_date, reason, status, created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false }),
    admin
      .from("notices")
      .select("id, school_id, class_id, title, category, posted_by_name, posted_by_role, created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false }),
    admin
      .from("whatsapp_logs")
      .select("id, school_id, student_id, phone, message, provider, receipt_id, status, error_detail, created_at")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const school = schoolRes.data as School;
  if (!school) {
    return getDemoSchoolSnapshot(schoolId);
  }

  const classes = sortClassesNaturally((classesRes.data || []) as SchoolClass[]);
  const subjects = (subjectsRes.data || []) as Subject[];
  const tcaRows = (tcaRes.data || []) as Array<{ teacher_id: string; class_id: string }>;

  const teachers: Profile[] = ((teachersRes.data || []) as Profile[]).map((t) => {
    const fromClasses = classes
      .filter((c) => c.class_teacher_id === t.id)
      .map((c) => c.id);
    const fromTca = tcaRows
      .filter((r) => r.teacher_id === t.id)
      .map((r) => r.class_id);
    const assignedClassIds = Array.from(new Set([...fromClasses, ...fromTca]));
    const assignedSubjectIds = subjects
      .filter((s) => s.teacher_id === t.id)
      .map((s) => s.id);
    return {
      ...t,
      assigned_class_ids: assignedClassIds,
      assigned_subject_ids: assignedSubjectIds,
    };
  });

  const students = (studentsRes.data || []) as Student[];
  const logs = (logsRes.data || []) as AttendanceLog[];
  const marks = (marksRes.data || []) as MarkEntry[];
  const holidays = (holidaysRes.data || []) as Holiday[];
  const classMonitors = (monitorsRes.data || []) as ClassMonitor[];
  const studentFees = ((feesRes.data || []) as StudentFee[]).map((f) => ({
    ...f,
    total_fee: Number(f.total_fee),
    paid_amount: Number(f.paid_amount),
    due_amount: Number(f.due_amount ?? Math.max(Number(f.total_fee) - Number(f.paid_amount), 0)),
  }));
  const substituteAssignments = (subsRes.data || []) as SubstituteAssignment[];
  const auditLogs = (auditRes.data || []) as AuditLog[];
  const leaveRequests = (leavesRes.data || []) as LeaveRequest[];
  const classMap = new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`]));
  const notices = ((noticesRes.data || []) as Notice[]).map((n) => ({
    ...n,
    class_label: n.class_id ? classMap.get(n.class_id) || null : null,
  }));

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const whatsappLogs: WhatsAppAlertLog[] = ((waRes.data || []) as Array<{
    id: string;
    school_id: string;
    student_id: string;
    phone: string;
    message: string;
    provider: WhatsAppAlertLog["provider"];
    receipt_id: string;
    status: WhatsAppAlertLog["status"];
    error_detail?: string | null;
    created_at: string;
  }>).map((w) => {
    const stu = studentMap.get(w.student_id);
    return {
      id: w.id,
      school_id: w.school_id,
      student_id: w.student_id,
      student_name: stu?.full_name || "Student",
      parent_name: stu?.parent_name || "Parent",
      parent_whatsapp: w.phone,
      date: w.created_at.slice(0, 10),
      message: w.message,
      provider: w.provider,
      receipt_id: w.receipt_id,
      status: w.status,
      delivered: w.status !== "failed",
      wa_fallback_url: buildWhatsAppAppFallbackUrl(w.phone, w.message),
      error_detail: w.error_detail,
      created_at: w.created_at,
    };
  });

  const today = getTodayISO();
  const dObj = new Date(`${today}T00:00:00`);
  const todayIsNonWorking =
    dObj.getDay() === 0 || holidays.some((h) => h.date === today);

  const dailyLogs = logs.filter((l) => l.subject_id === null);

  const studentSummaries: StudentAttendanceSummary[] = students.map((student) => {
    const stuLogs = dailyLogs.filter((l) => l.student_id === student.id);
    const totalDays = stuLogs.length;
    const presentDays = stuLogs.filter((l) => l.status === "present").length;
    const lateDays = stuLogs.filter((l) => l.status === "late").length;
    const absentDays = stuLogs.filter((l) => l.status === "absent").length;
    const leaveDays = stuLogs.filter((l) => l.status === "leave").length;
    const attended = presentDays + lateDays + leaveDays;
    const percentage = getAttendancePercentage(attended, totalDays);
    return {
      student,
      classLabel: classMap.get(student.class_id) || "Unassigned",
      totalDays,
      presentDays,
      lateDays,
      absentDays,
      leaveDays,
      percentage,
      compliant: isCompliantAttendance(percentage),
    };
  });

  const summaryByStudentId = new Map(
    studentSummaries.map((s) => [s.student.id, s])
  );
  const studentRankings: StudentAcademicRank[] = students
    .map((student) => {
      const stuMarks = marks.filter((m) => m.student_id === student.id);
      const totalObtained = stuMarks.reduce(
        (acc, m) => acc + (m.is_absent ? 0 : Number(m.score)),
        0
      );
      const totalMax = stuMarks.reduce((acc, m) => acc + Number(m.max_score), 0);
      const overallPct =
        totalMax > 0
          ? Math.round((totalObtained / totalMax) * 1000) / 10
          : 0;
      const attSummary = summaryByStudentId.get(student.id);
      return {
        rank: 0,
        student,
        classLabel: classMap.get(student.class_id) || "Unassigned",
        attendancePct: attSummary?.percentage ?? 100,
        totalObtained,
        totalMax,
        overallPct,
        grade: totalMax > 0 ? getGradeFromPercentage(overallPct) : "—",
      };
    })
    .filter((r) => r.totalMax > 0)
    .sort((a, b) => b.overallPct - a.overallPct)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const classOverviews: ClassAttendanceOverview[] = classes.map((cls) => {
    const clsStudents = students.filter((s) => s.class_id === cls.id);
    const todayLogs = dailyLogs.filter(
      (l) => l.class_id === cls.id && l.date === today
    );
    const markedToday = todayLogs.length > 0;
    const presentToday = todayLogs.filter((l) => l.status === "present").length;
    const absentToday = todayLogs.filter((l) => l.status === "absent").length;
    const lateToday = todayLogs.filter((l) => l.status === "late").length;
    const clsSummaries = studentSummaries.filter(
      (s) => s.student.class_id === cls.id
    );
    const avgPercentage =
      clsSummaries.length > 0
        ? Math.round(
            (clsSummaries.reduce((acc, s) => acc + s.percentage, 0) /
              clsSummaries.length) *
              10
          ) / 10
        : 100;

    return {
      cls,
      totalStudents: clsStudents.length,
      markedToday,
      presentToday,
      absentToday,
      lateToday,
      avgPercentage,
    };
  });

  const pendingClassesToday = todayIsNonWorking
    ? []
    : classOverviews.filter((c) => c.totalStudents > 0 && !c.markedToday);

  const defaulters = studentSummaries
    .filter((s) => !s.compliant)
    .sort((a, b) => a.percentage - b.percentage);

  const schoolWideAvg =
    studentSummaries.length > 0
      ? Math.round(
          (studentSummaries.reduce((acc, s) => acc + s.percentage, 0) /
            studentSummaries.length) *
            10
        ) / 10
      : 100;

  return {
    school,
    classes,
    teachers,
    students,
    subjects,
    dailyLogs,
    allLogs: logs,
    marks,
    holidays,
    classMonitors,
    studentFees,
    substituteAssignments,
    auditLogs,
    leaveRequests,
    notices,
    whatsappLogs,
    academicEvents: DEFAULT_EVENTS,
    timetable: DEFAULT_TIMETABLE,
    studentSummaries,
    studentRankings,
    classOverviews,
    pendingClassesToday,
    todayIsNonWorking,
    defaulters,
    schoolWideAvg,
    today,
  };
}

export async function getParentStudentDataAsync(
  schoolId: string,
  studentId: string
) {
  if (isDemoMode()) {
    return getDemoParentStudentData(schoolId, studentId);
  }

  const admin = createAdminSupabaseClient();
  const [snapshot, extraRes] = await Promise.all([
    getSchoolSnapshotAsync(schoolId),
    admin
      ? Promise.all([
          admin
            .from("subject_syllabus")
            .select("id, subject_id, chapter_no, title, topics, status")
            .eq("school_id", schoolId),
          admin
            .from("subject_materials")
            .select("id, subject_id, title, kind, due_date, description, created_at")
            .eq("school_id", schoolId),
        ])
      : Promise.resolve(null),
  ]);
  const summary =
    snapshot.studentSummaries.find((s) => s.student.id === studentId) ||
    snapshot.studentSummaries[0];
  if (!summary) return null;

  const studentSubjects = snapshot.subjects.filter(
    (sub) => sub.class_id === summary.student.class_id
  );
  const effectiveSubjects =
    studentSubjects.length > 0 ? studentSubjects : snapshot.subjects.slice(0, 6);

  const subjectSummaries: SubjectAttendanceSummary[] = effectiveSubjects.map(
    (subject, idx) => {
      const subjLogs = snapshot.allLogs.filter(
        (l) =>
          l.student_id === summary.student.id && l.subject_id === subject.id
      );

      let attended = 0;
      let total = 0;
      let percentage = 100;

      if (subjLogs.length > 0) {
        total = subjLogs.length;
        attended = subjLogs.filter(
          (l) => l.status === "present" || l.status === "late" || l.status === "leave"
        ).length;
        percentage = getAttendancePercentage(attended, total);
      } else {
        total = Math.max(summary.totalDays, 20);
        const baseAttended = Math.round((summary.percentage / 100) * total);
        const offset = ((idx % 3) - 1) * 1;
        attended = Math.min(total, Math.max(0, baseAttended + offset));
        percentage = getAttendancePercentage(attended, total);
      }

      const termMarks: SubjectTermMark[] = EXAM_TERMS.map((termMeta) => {
        const classTermEntries = snapshot.marks.filter(
          (m) => m.subject_id === subject.id && m.exam_name === termMeta.term
        );
        const classHighest =
          classTermEntries.length > 0
            ? Math.max(
                ...classTermEntries.map((e) =>
                  e.is_absent ? 0 : Number(e.score)
                )
              )
            : termMeta.maxMarks;
        const classAverage =
          classTermEntries.length > 0
            ? Math.round(
                (classTermEntries.reduce(
                  (acc, e) => acc + (e.is_absent ? 0 : Number(e.score)),
                  0
                ) /
                  classTermEntries.length) *
                  10
              ) / 10
            : 0;

        const found = classTermEntries.find(
          (m) => m.student_id === summary.student.id
        );
        if (found) {
          const numScore = Number(found.score);
          const numMax = Number(found.max_score);
          const pct = found.is_absent
            ? 0
            : Math.round((numScore / numMax) * 1000) / 10;
          return {
            term: termMeta.term,
            shortLabel: termMeta.shortLabel,
            score: found.is_absent ? 0 : numScore,
            maxScore: numMax,
            isAbsent: Boolean(found.is_absent),
            percentage: pct,
            grade: found.is_absent ? "AB" : getGradeFromPercentage(pct),
            classHighest,
            classAverage,
          };
        }
        return {
          term: termMeta.term,
          shortLabel: termMeta.shortLabel,
          score: 0,
          maxScore: termMeta.maxMarks,
          isAbsent: false,
          percentage: 0,
          grade: "—",
          classHighest,
          classAverage,
        };
      });

      const recordedTerms = termMarks.filter((t) => t.grade !== "—");
      const overallMarksScore = recordedTerms.reduce((acc, t) => acc + t.score, 0);
      const overallMarksMax = recordedTerms.reduce((acc, t) => acc + t.maxScore, 0);
      const overallMarksPct =
        overallMarksMax > 0
          ? Math.round((overallMarksScore / overallMarksMax) * 1000) / 10
          : 0;

      return {
        subject,
        attended,
        total,
        percentage,
        compliant: isCompliantAttendance(percentage),
        termMarks,
        overallMarksScore,
        overallMarksMax,
        overallMarksPct,
        overallMarksGrade:
          overallMarksMax > 0 ? getGradeFromPercentage(overallMarksPct) : "—",
      };
    }
  );

  const totalScoreSum = subjectSummaries.reduce(
    (acc, s) => acc + s.overallMarksScore,
    0
  );
  const totalMaxSum = subjectSummaries.reduce(
    (acc, s) => acc + s.overallMarksMax,
    0
  );
  const overallMarksPct =
    totalMaxSum > 0
      ? Math.round((totalScoreSum / totalMaxSum) * 1000) / 10
      : 0;
  const overallMarksGrade =
    totalMaxSum > 0 ? getGradeFromPercentage(overallMarksPct) : "—";

  const visibleNotices = snapshot.notices.filter(
    (n) => !n.class_id || n.class_id === summary.student.class_id
  );
  const classNotices = visibleNotices.filter(
    (n) => n.class_id === summary.student.class_id
  );
  const schoolNotices = visibleNotices.filter((n) => !n.class_id);

  const syllabusChapters = (extraRes?.[0]?.data || []) as SyllabusChapter[];
  const studyMaterials = (extraRes?.[1]?.data || []) as StudyMaterialItem[];

  return {
    ...snapshot,
    activeSummary: summary,
    subjectSummaries,
    overallMarksPct,
    overallMarksGrade,
    visibleNotices,
    classNotices,
    schoolNotices,
    studentLeaves: snapshot.leaveRequests.filter(
      (l) => l.student_id === summary.student.id
    ),
    recentDailyLogs: snapshot.dailyLogs
      .filter((l) => l.student_id === summary.student.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14),
    syllabusChapters,
    studyMaterials,
  };
}

export async function getStudentSubjectDetailAsync(
  schoolId: string,
  studentId: string,
  subjectId: string
) {
  if (isDemoMode()) {
    return getDemoStudentSubjectDetail(schoolId, studentId, subjectId);
  }

  const data = await getParentStudentDataAsync(schoolId, studentId);
  if (!data) return null;

  const subjectSummary =
    data.subjectSummaries.find((s) => s.subject.id === subjectId) ||
    data.subjectSummaries[0];
  if (!subjectSummary) return null;

  const subjectLogs = data.allLogs
    .filter(
      (l) =>
        l.student_id === data.activeSummary.student.id &&
        (l.subject_id === subjectSummary.subject.id || l.subject_id === null)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const specificLogs = subjectLogs.filter(
    (l) => l.subject_id === subjectSummary.subject.id
  );
  const attendanceHistory = (
    specificLogs.length > 0
      ? specificLogs
      : subjectLogs.filter((l) => l.subject_id === null)
  ).slice(0, 25);

  const syllabus = data.syllabusChapters
    .filter((c) => c.subject_id === subjectSummary.subject.id)
    .sort((a, b) => a.chapter_no - b.chapter_no);

  const materials = data.studyMaterials.filter(
    (m) => m.subject_id === subjectSummary.subject.id
  );

  // Fallback chapters/materials if table rows weren't seeded for newly added subjects
  const effectiveSyllabus: SyllabusChapter[] =
    syllabus.length > 0
      ? syllabus
      : [
          {
            id: `syl-def-1`,
            subject_id: subjectSummary.subject.id,
            chapter_no: 1,
            title: `${subjectSummary.subject.name} Core Units`,
            topics: ["Foundations", "NCERT Practice", "Unit Worksheet"],
            status: "In Progress",
          },
        ];

  const effectiveMaterials: StudyMaterialItem[] =
    materials.length > 0
      ? materials
      : [
          {
            id: `mat-def-1`,
            subject_id: subjectSummary.subject.id,
            title: `${subjectSummary.subject.code} Lecture Notes & Homework`,
            kind: "Notes",
            description: `Prepared by ${subjectSummary.subject.teacher_name}.`,
            created_at: new Date().toISOString(),
          },
        ];

  return {
    school: data.school,
    activeSummary: data.activeSummary,
    subjectSummary,
    attendanceHistory,
    syllabus: effectiveSyllabus,
    materials: effectiveMaterials,
  };
}
