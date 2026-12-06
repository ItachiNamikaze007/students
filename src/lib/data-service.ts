import { getDemoStore, isNonWorkingDay, sortClassesNaturally } from "./demo-store";
import {
  AttendanceLog,
  ClassMonitor,
  EXAM_TERMS,
  ExamTerm,
  MarkEntry,
  Profile,
  School,
  SchoolClass,
  Student,
  StudentFee,
  Subject,
} from "@/types/database";
import {
  getAttendancePercentage,
  getGradeFromPercentage,
  getTodayISO,
  isCompliantAttendance,
} from "./utils";

export interface StudentAttendanceSummary {
  student: Student;
  classLabel: string;
  totalDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  percentage: number;
  compliant: boolean;
}

export interface StudentAcademicRank {
  rank: number;
  student: Student;
  classLabel: string;
  attendancePct: number;
  totalObtained: number;
  totalMax: number;
  overallPct: number;
  grade: string;
}

export interface SubjectTermMark {
  term: ExamTerm;
  shortLabel: string;
  score: number;
  maxScore: number;
  isAbsent: boolean;
  percentage: number;
  grade: string;
  classHighest: number;
  classAverage: number;
}

export interface SubjectAttendanceSummary {
  subject: Subject;
  attended: number;
  total: number;
  percentage: number;
  compliant: boolean;
  termMarks: SubjectTermMark[];
  overallMarksScore: number;
  overallMarksMax: number;
  overallMarksPct: number;
  overallMarksGrade: string;
}

export interface ClassAttendanceOverview {
  cls: SchoolClass;
  totalStudents: number;
  markedToday: boolean;
  presentToday: number;
  absentToday: number;
  lateToday: number;
  avgPercentage: number;
}

export function getSchoolSnapshot(schoolId: string) {
  const store = getDemoStore();
  const school: School =
    store.schools.find((s) => s.id === schoolId) || store.schools[0];
  const classes = sortClassesNaturally(
    store.classes.filter((c) => c.school_id === school.id)
  );
  const teachers: Profile[] = store.profiles.filter(
    (p) => p.school_id === school.id && p.role === "teacher"
  );
  const students = store.students
    .filter((s) => s.school_id === school.id)
    .sort((a, b) => a.roll_no - b.roll_no);
  const subjects = store.subjects.filter((sub) => sub.school_id === school.id);
  const logs = store.attendance_logs.filter((l) => l.school_id === school.id);
  const marks = store.marks.filter((m) => m.school_id === school.id);
  const holidays = store.holidays.filter((h) => h.school_id === school.id);
  const classMonitors = store.class_monitors.filter(
    (m) => m.school_id === school.id
  );
  const studentFees = store.student_fees.filter(
    (f) => f.school_id === school.id
  );
  const substituteAssignments = store.substitute_assignments.filter(
    (sa) => sa.school_id === school.id
  );
  const auditLogs = store.audit_logs
    .filter((a) => a.school_id === school.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const leaveRequests = store.leave_requests
    .filter((l) => l.school_id === school.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const notices = store.notices
    .filter((n) => n.school_id === school.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const whatsappLogs = store.whatsapp_logs
    .filter((w) => w.school_id === school.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const today = getTodayISO();
  const nonWorkingStatus = isNonWorkingDay(school.id, today);
  const dailyLogs = logs.filter((l) => l.subject_id === null);

  const classMap = new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`]));

  const studentSummaries: StudentAttendanceSummary[] = students.map((student) => {
    const stuLogs = dailyLogs.filter((l) => l.student_id === student.id);
    const totalDays = stuLogs.length;
    const presentDays = stuLogs.filter((l) => l.status === "present").length;
    const lateDays = stuLogs.filter((l) => l.status === "late").length;
    const absentDays = stuLogs.filter((l) => l.status === "absent").length;
    const leaveDays = stuLogs.filter((l) => l.status === "leave").length;
    const attended = presentDays + lateDays;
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

  // Academic rankings per student
  const summaryByStudentId = new Map(
    studentSummaries.map((s) => [s.student.id, s])
  );
  const studentRankings: StudentAcademicRank[] = students
    .map((student) => {
      const stuMarks = marks.filter((m) => m.student_id === student.id);
      const totalObtained = stuMarks.reduce(
        (acc, m) => acc + (m.is_absent ? 0 : m.score),
        0
      );
      const totalMax = stuMarks.reduce((acc, m) => acc + m.max_score, 0);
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

  // Only flag classes that actually have enrolled students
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

  // 10 AM Pending Classes Alert excludes Sundays, Holidays, and empty placeholder classes
  const pendingClassesToday = nonWorkingStatus.nonWorking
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
    academicEvents: store.academic_events,
    timetable: store.timetable,
    studentSummaries,
    studentRankings,
    classOverviews,
    pendingClassesToday,
    todayIsNonWorking: nonWorkingStatus.nonWorking,
    defaulters,
    schoolWideAvg,
    today,
  };
}

export function getParentStudentData(schoolId: string, studentId: string) {
  const snapshot = getSchoolSnapshot(schoolId);
  const store = getDemoStore();
  const summary =
    snapshot.studentSummaries.find((s) => s.student.id === studentId) ||
    snapshot.studentSummaries[0];

  if (!summary) {
    return null;
  }

  const studentSubjects = snapshot.subjects.filter(
    (sub) => sub.class_id === summary.student.class_id
  );
  const effectiveSubjects =
    studentSubjects.length > 0
      ? studentSubjects
      : snapshot.subjects.filter((s) => s.class_id === "33333333-3333-4333-8333-333333333301");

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
          (l) => l.status === "present" || l.status === "late"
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
            ? Math.max(...classTermEntries.map((e) => (e.is_absent ? 0 : e.score)))
            : termMeta.maxMarks;
        const classAverage =
          classTermEntries.length > 0
            ? Math.round(
                (classTermEntries.reduce(
                  (acc, e) => acc + (e.is_absent ? 0 : e.score),
                  0
                ) /
                  classTermEntries.length) *
                  10
              ) / 10
            : 0;

        const found: MarkEntry | undefined = classTermEntries.find(
          (m) => m.student_id === summary.student.id
        );
        if (found) {
          const pct = found.is_absent
            ? 0
            : Math.round((found.score / found.max_score) * 1000) / 10;
          return {
            term: termMeta.term,
            shortLabel: termMeta.shortLabel,
            score: found.is_absent ? 0 : found.score,
            maxScore: found.max_score,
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

  // Notices scoped to school-wide (class_id == null) OR student's own class_id
  const visibleNotices = snapshot.notices.filter(
    (n) => !n.class_id || n.class_id === summary.student.class_id
  );
  const classNotices = visibleNotices.filter(
    (n) => n.class_id === summary.student.class_id
  );
  const schoolNotices = visibleNotices.filter((n) => !n.class_id);

  const studentLeaves = snapshot.leaveRequests.filter(
    (l) => l.student_id === summary.student.id
  );

  const recentDailyLogs: AttendanceLog[] = snapshot.dailyLogs
    .filter((l) => l.student_id === summary.student.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 14);

  return {
    ...snapshot,
    activeSummary: summary,
    subjectSummaries,
    overallMarksPct,
    overallMarksGrade,
    visibleNotices,
    classNotices,
    schoolNotices,
    studentLeaves,
    recentDailyLogs,
    syllabusChapters: store.syllabus_chapters,
    studyMaterials: store.study_materials,
  };
}

export function getStudentSubjectDetail(
  schoolId: string,
  studentId: string,
  subjectId: string
) {
  const data = getParentStudentData(schoolId, studentId);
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

  // Prefer subject-specific logs if present, else daily homeroom logs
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

  return {
    school: data.school,
    activeSummary: data.activeSummary,
    subjectSummary,
    attendanceHistory,
    syllabus,
    materials,
  };
}
