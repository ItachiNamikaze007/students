import {
  AcademicEvent,
  AttendanceLog,
  AttendanceStatus,
  AuditLog,
  BoardType,
  ClassMonitor,
  EXAM_TERMS,
  Holiday,
  LeaveRequest,
  LeaveStatus,
  MarkEntry,
  MonitorRole,
  Notice,
  NoticeCategory,
  PlanTier,
  Profile,
  School,
  SchoolClass,
  Student,
  StudentFee,
  StudyMaterialItem,
  Subject,
  SubscriptionStatus,
  SubstituteAssignment,
  SyllabusChapter,
  TimetableSlot,
  UserRole,
  WhatsAppAlertLog,
} from "@/types/database";
import { getTodayISO } from "./utils";

export const DEMO_SCHOOL_ID = "11111111-1111-4111-8111-111111111111";

export const CLASS_10A_ID = "33333333-3333-4333-8333-333333333301";
export const CLASS_10B_ID = "33333333-3333-4333-8333-333333333302";
export const CLASS_12A_ID = "33333333-3333-4333-8333-333333333303";

export const DEMO_PROFILES: Record<UserRole, Profile> = {
  super_admin: {
    id: "22222222-2222-4222-8222-222222222200",
    school_id: DEMO_SCHOOL_ID,
    role: "super_admin",
    full_name: "Vikramaditya Mehta",
    phone: "+91 98110 00001",
    email: "admin@schoolpulse.in",
    is_active: true,
    employee_id: "SA-001",
  },
  principal: {
    id: "22222222-2222-4222-8222-222222222201",
    school_id: DEMO_SCHOOL_ID,
    role: "principal",
    full_name: "Dr. Arvind Kulshreshtha",
    phone: "+91 98260 11001",
    email: "principal@dpmsgwalior.edu.in",
    is_active: true,
    employee_id: "PR-001",
  },
  teacher: {
    id: "22222222-2222-4222-8222-222222222202",
    school_id: DEMO_SCHOOL_ID,
    role: "teacher",
    full_name: "Mrs. Anita Sharma",
    phone: "+91 98260 22002",
    email: "anita.sharma@dpmsgwalior.edu.in",
    is_active: true,
    employee_id: "TCH-101",
    assigned_class_ids: [CLASS_10A_ID],
    assigned_subject_ids: [
      "44444444-4444-4444-8444-444444444401",
      "44444444-4444-4444-8444-444444444402",
    ],
  },
  student: {
    id: "22222222-2222-4222-8222-222222222203",
    school_id: DEMO_SCHOOL_ID,
    role: "student",
    full_name: "Aarav Verma",
    phone: "+91 98260 33003",
    email: "aarav.verma@student.dpms.in",
    is_active: true,
  },
};

export interface DemoStoreState {
  schools: School[];
  profiles: Profile[];
  classes: SchoolClass[];
  students: Student[];
  subjects: Subject[];
  attendance_logs: AttendanceLog[];
  marks: MarkEntry[];
  leave_requests: LeaveRequest[];
  notices: Notice[];
  holidays: Holiday[];
  audit_logs: AuditLog[];
  class_monitors: ClassMonitor[];
  student_fees: StudentFee[];
  substitute_assignments: SubstituteAssignment[];
  syllabus_chapters: SyllabusChapter[];
  study_materials: StudyMaterialItem[];
  whatsapp_logs: WhatsAppAlertLog[];
  academic_events: AcademicEvent[];
  timetable: TimetableSlot[];
}

function addDaysISO(baseDateStr: string, offsetDays: number): string {
  const date = new Date(`${baseDateStr}T00:00:00`);
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function sortClassesNaturally(classes: SchoolClass[]): SchoolClass[] {
  return [...classes].sort((a, b) => {
    const numA = parseInt(a.grade.replace(/\D/g, ""), 10) || 99;
    const numB = parseInt(b.grade.replace(/\D/g, ""), 10) || 99;
    if (numA !== numB) return numA - numB;
    return a.section.localeCompare(b.section);
  });
}

function createSeededState(): DemoStoreState {
  const today = getTodayISO();
  const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const school: School = {
    id: DEMO_SCHOOL_ID,
    name: "Delhi Public Model School, Gwalior",
    board: "CBSE",
    city: "Gwalior",
    plan_tier: "pro",
    subscription_status: "trialing",
    trial_ends_at: trialEnds,
    razorpay_sub_id: null,
    created_at: new Date().toISOString(),
  };

  const secondarySchool: School = {
    id: "11111111-1111-4111-8111-222222222222",
    name: "St. Paul's Convent School, Indore",
    board: "ICSE",
    city: "Indore",
    plan_tier: "starter",
    subscription_status: "active",
    trial_ends_at: trialEnds,
    razorpay_sub_id: "sub_rzp_indore_9012",
    created_at: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
  };

  const extraTeachers: Profile[] = [
    {
      id: "22222222-2222-4222-8222-222222222212",
      school_id: DEMO_SCHOOL_ID,
      role: "teacher",
      full_name: "Mr. Vivek Tiwari",
      phone: "+91 98260 22012",
      email: "vivek.tiwari@dpmsgwalior.edu.in",
      is_active: true,
      employee_id: "TCH-102",
      assigned_class_ids: [CLASS_10B_ID],
      assigned_subject_ids: ["44444444-4444-4444-8444-444444444402"],
    },
    {
      id: "22222222-2222-4222-8222-222222222213",
      school_id: DEMO_SCHOOL_ID,
      role: "teacher",
      full_name: "Ms. Priya Nair",
      phone: "+91 98260 22013",
      email: "priya.nair@dpmsgwalior.edu.in",
      is_active: true,
      employee_id: "TCH-103",
      assigned_class_ids: [CLASS_12A_ID],
      assigned_subject_ids: ["44444444-4444-4444-8444-444444444403"],
    },
  ];

  // Seed ALL K-12 classes (Class 1-A through Class 12-B) so every dropdown shows complete school structure
  const classes: SchoolClass[] = [
    { id: "33333333-3333-4333-8333-333333330101", school_id: DEMO_SCHOOL_ID, grade: "Class 1", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330201", school_id: DEMO_SCHOOL_ID, grade: "Class 2", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330301", school_id: DEMO_SCHOOL_ID, grade: "Class 3", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330401", school_id: DEMO_SCHOOL_ID, grade: "Class 4", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330501", school_id: DEMO_SCHOOL_ID, grade: "Class 5", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330601", school_id: DEMO_SCHOOL_ID, grade: "Class 6", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330701", school_id: DEMO_SCHOOL_ID, grade: "Class 7", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330801", school_id: DEMO_SCHOOL_ID, grade: "Class 8", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330901", school_id: DEMO_SCHOOL_ID, grade: "Class 9", section: "A", class_teacher_id: null },
    { id: "33333333-3333-4333-8333-333333330902", school_id: DEMO_SCHOOL_ID, grade: "Class 9", section: "B", class_teacher_id: null },
    { id: CLASS_10A_ID, school_id: DEMO_SCHOOL_ID, grade: "Class 10", section: "A", class_teacher_id: DEMO_PROFILES.teacher.id },
    { id: CLASS_10B_ID, school_id: DEMO_SCHOOL_ID, grade: "Class 10", section: "B", class_teacher_id: extraTeachers[0].id },
    { id: "33333333-3333-4333-8333-333333331101", school_id: DEMO_SCHOOL_ID, grade: "Class 11", section: "A", class_teacher_id: null },
    { id: CLASS_12A_ID, school_id: DEMO_SCHOOL_ID, grade: "Class 12", section: "A", class_teacher_id: extraTeachers[1].id },
    { id: "33333333-3333-4333-8333-333333331202", school_id: DEMO_SCHOOL_ID, grade: "Class 12", section: "B", class_teacher_id: null },
  ];

  const subjects: Subject[] = [
    {
      id: "44444444-4444-4444-8444-444444444401",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "Mathematics (Standard)",
      code: "MAT101",
      teacher_name: "Mrs. Anita Sharma",
      teacher_id: DEMO_PROFILES.teacher.id,
    },
    {
      id: "44444444-4444-4444-8444-444444444402",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "Science & Lab",
      code: "SCI102",
      teacher_name: "Mr. Vivek Tiwari",
      teacher_id: DEMO_PROFILES.teacher.id,
    },
    {
      id: "44444444-4444-4444-8444-444444444403",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "English Communicative",
      code: "ENG103",
      teacher_name: "Ms. Priya Nair",
      teacher_id: extraTeachers[1].id,
    },
    {
      id: "44444444-4444-4444-8444-444444444404",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "Social Science",
      code: "SST104",
      teacher_name: "Mr. Deepak Joshi",
      teacher_id: null,
    },
    {
      id: "44444444-4444-4444-8444-444444444405",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "Hindi Course-A",
      code: "HIN105",
      teacher_name: "Mrs. Sunita Dubey",
      teacher_id: null,
    },
    {
      id: "44444444-4444-4444-8444-444444444406",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      name: "Artificial Intelligence",
      code: "AI106",
      teacher_name: "Mr. Rohan Saxena",
      teacher_id: null,
    },
    // Class 10-B & 12-A Subjects so subject dropdowns work per class
    {
      id: "44444444-4444-4444-8444-444444444407",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10B_ID,
      name: "Mathematics (Standard)",
      code: "MAT101B",
      teacher_name: "Mr. Vivek Tiwari",
      teacher_id: extraTeachers[0].id,
    },
    {
      id: "44444444-4444-4444-8444-444444444408",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10B_ID,
      name: "Science & Lab",
      code: "SCI102B",
      teacher_name: "Mr. Vivek Tiwari",
      teacher_id: extraTeachers[0].id,
    },
    {
      id: "44444444-4444-4444-8444-444444444409",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_12A_ID,
      name: "Physics & Practicals",
      code: "PHY121",
      teacher_name: "Ms. Priya Nair",
      teacher_id: extraTeachers[1].id,
    },
  ];

  const students: Student[] = [
    // Class 10-A
    { id: "55555555-5555-4555-8555-555555550101", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 1, admission_id: "DPMS-10A-01", full_name: "Aarav Verma", parent_name: "Mr. Rajesh Verma", parent_whatsapp: "+91 98260 33003", parent_user_id: DEMO_PROFILES.student.id },
    { id: "55555555-5555-4555-8555-555555550102", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 2, admission_id: "DPMS-10A-02", full_name: "Ananya Singh", parent_name: "Mrs. Kavita Singh", parent_whatsapp: "+91 98260 41002", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550103", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 3, admission_id: "DPMS-10A-03", full_name: "Devansh Tomar", parent_name: "Mr. Surendra Tomar", parent_whatsapp: "+91 98260 41003", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550104", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 4, admission_id: "DPMS-10A-04", full_name: "Ishita Agrawal", parent_name: "Mr. Pankaj Agrawal", parent_whatsapp: "+91 98260 41004", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550105", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 5, admission_id: "DPMS-10A-05", full_name: "Kabir Chauhan", parent_name: "Mrs. Meena Chauhan", parent_whatsapp: "+91 98260 41005", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550106", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 6, admission_id: "DPMS-10A-06", full_name: "Myra Shrivastava", parent_name: "Mr. Alok Shrivastava", parent_whatsapp: "+91 98260 41006", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550107", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 7, admission_id: "DPMS-10A-07", full_name: "Pranav Bhadoria", parent_name: "Mr. Harish Bhadoria", parent_whatsapp: "+91 98260 41007", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550108", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 8, admission_id: "DPMS-10A-08", full_name: "Riya Kushwah", parent_name: "Mrs. Seema Kushwah", parent_whatsapp: "+91 98260 41008", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550109", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 9, admission_id: "DPMS-10A-09", full_name: "Shaurya Bansal", parent_name: "Mr. Nitin Bansal", parent_whatsapp: "+91 98260 41009", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550110", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10A_ID, roll_no: 10, admission_id: "DPMS-10A-10", full_name: "Tanvi Jadon", parent_name: "Mr. Manoj Jadon", parent_whatsapp: "+91 98260 41010", parent_user_id: null },

    // Class 10-B
    { id: "55555555-5555-4555-8555-555555550201", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 1, admission_id: "DPMS-10B-01", full_name: "Aditya Mishra", parent_name: "Mr. Sanjay Mishra", parent_whatsapp: "+91 98260 42001", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550202", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 2, admission_id: "DPMS-10B-02", full_name: "Bhavya Goyal", parent_name: "Mrs. Rekha Goyal", parent_whatsapp: "+91 98260 42002", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550203", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 3, admission_id: "DPMS-10B-03", full_name: "Chirag Rathore", parent_name: "Mr. Vikram Rathore", parent_whatsapp: "+91 98260 42003", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550204", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 4, admission_id: "DPMS-10B-04", full_name: "Diya Chaturvedi", parent_name: "Mr. Rakesh Chaturvedi", parent_whatsapp: "+91 98260 42004", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550205", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 5, admission_id: "DPMS-10B-05", full_name: "Eshan Kulkarni", parent_name: "Mrs. Swati Kulkarni", parent_whatsapp: "+91 98260 42005", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550206", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 6, admission_id: "DPMS-10B-06", full_name: "Fatima Khan", parent_name: "Mr. Imran Khan", parent_whatsapp: "+91 98260 42006", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550207", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 7, admission_id: "DPMS-10B-07", full_name: "Gaurav Parmar", parent_name: "Mr. Ashok Parmar", parent_whatsapp: "+91 98260 42007", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550208", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 8, admission_id: "DPMS-10B-08", full_name: "Harshita Garg", parent_name: "Mrs. Pooja Garg", parent_whatsapp: "+91 98260 42008", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550209", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 9, admission_id: "DPMS-10B-09", full_name: "Ishan Dixit", parent_name: "Mr. Neeraj Dixit", parent_whatsapp: "+91 98260 42009", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550210", school_id: DEMO_SCHOOL_ID, class_id: CLASS_10B_ID, roll_no: 10, admission_id: "DPMS-10B-10", full_name: "Jhanvi Patel", parent_name: "Mr. Ramesh Patel", parent_whatsapp: "+91 98260 42010", parent_user_id: null },

    // Class 12-A
    { id: "55555555-5555-4555-8555-555555550301", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 1, admission_id: "DPMS-12A-01", full_name: "Kartikeya Joshi", parent_name: "Mr. Sudhir Joshi", parent_whatsapp: "+91 98260 43001", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550302", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 2, admission_id: "DPMS-12A-02", full_name: "Lavanya Sharma", parent_name: "Mrs. Nidhi Sharma", parent_whatsapp: "+91 98260 43002", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550303", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 3, admission_id: "DPMS-12A-03", full_name: "Manan Gupta", parent_name: "Mr. Vivek Gupta", parent_whatsapp: "+91 98260 43003", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550304", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 4, admission_id: "DPMS-12A-04", full_name: "Nandini Tiwari", parent_name: "Mr. Pradeep Tiwari", parent_whatsapp: "+91 98260 43004", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550305", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 5, admission_id: "DPMS-12A-05", full_name: "Omkar Deshmukh", parent_name: "Mrs. Anjali Deshmukh", parent_whatsapp: "+91 98260 43005", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550306", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 6, admission_id: "DPMS-12A-06", full_name: "Palak Sengar", parent_name: "Mr. Jitendra Sengar", parent_whatsapp: "+91 98260 43006", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550307", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 7, admission_id: "DPMS-12A-07", full_name: "Raghavendra Rao", parent_name: "Mr. Srinivas Rao", parent_whatsapp: "+91 98260 43007", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550308", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 8, admission_id: "DPMS-12A-08", full_name: "Sanya Malhotra", parent_name: "Mrs. Kiran Malhotra", parent_whatsapp: "+91 98260 43008", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550309", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 9, admission_id: "DPMS-12A-09", full_name: "Utkarsh Pandey", parent_name: "Mr. Manoj Pandey", parent_whatsapp: "+91 98260 43009", parent_user_id: null },
    { id: "55555555-5555-4555-8555-555555550310", school_id: DEMO_SCHOOL_ID, class_id: CLASS_12A_ID, roll_no: 10, admission_id: "DPMS-12A-10", full_name: "Vanshika Jain", parent_name: "Mr. Amit Jain", parent_whatsapp: "+91 98260 43010", parent_user_id: null },
  ];

  const attendance_logs: AttendanceLog[] = [];
  let logSeq = 1;

  for (const student of students) {
    for (let dayOffset = 1; dayOffset <= 30; dayOffset++) {
      const logDate = addDaysISO(today, -dayOffset);
      const dayOfWeek = new Date(`${logDate}T00:00:00`).getDay();
      if (dayOfWeek === 0) continue;

      let status: AttendanceStatus = "present";
      if ((student.roll_no === 4 || student.roll_no === 9) && dayOffset % 3 === 0) {
        status = "absent";
      } else if (student.roll_no === 7 && dayOffset % 5 === 0) {
        status = "late";
      } else if ((student.roll_no + dayOffset) % 13 === 0) {
        status = "absent";
      }

      attendance_logs.push({
        id: `log-daily-${logSeq++}`,
        school_id: DEMO_SCHOOL_ID,
        class_id: student.class_id,
        student_id: student.id,
        subject_id: null,
        date: logDate,
        status,
        marked_by: DEMO_PROFILES.teacher.id,
        whatsapp_sent: status === "absent",
      });

      if (student.class_id === CLASS_10A_ID) {
        for (let sIdx = 0; sIdx < 6; sIdx++) {
          const subject = subjects[sIdx];
          let subjStatus: AttendanceStatus = status;
          if (status === "present" && (student.roll_no + sIdx + dayOffset) % 17 === 0) {
            subjStatus = "absent";
          }
          attendance_logs.push({
            id: `log-subj-${logSeq++}`,
            school_id: DEMO_SCHOOL_ID,
            class_id: student.class_id,
            student_id: student.id,
            subject_id: subject.id,
            date: logDate,
            status: subjStatus,
            marked_by: DEMO_PROFILES.teacher.id,
            whatsapp_sent: false,
          });
        }
      }
    }
  }

  for (const student of students.filter((s) => s.class_id === CLASS_12A_ID)) {
    attendance_logs.push({
      id: `log-today-12a-${student.roll_no}`,
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_12A_ID,
      student_id: student.id,
      subject_id: null,
      date: today,
      status: student.roll_no === 4 ? "absent" : "present",
      marked_by: DEMO_PROFILES.teacher.id,
      whatsapp_sent: student.roll_no === 4,
    });
  }

  // Seed 3-Term Marks across Class 10-A, Class 10-B, and Class 12-A (100 max per term = 300 total)
  const marks: MarkEntry[] = [];
  let markSeq = 1;
  const class10ASubjects = subjects.filter((s) => s.class_id === CLASS_10A_ID);

  for (const student of students) {
    const stuSubjects = subjects.filter((s) => s.class_id === student.class_id);
    const effectiveSubs = stuSubjects.length > 0 ? stuSubjects : class10ASubjects.slice(0, 2);
    for (let sIdx = 0; sIdx < effectiveSubs.length; sIdx++) {
      const sub = effectiveSubs[sIdx];
      for (let tIdx = 0; tIdx < EXAM_TERMS.length; tIdx++) {
        const termMeta = EXAM_TERMS[tIdx];
        const basePct =
          student.roll_no === 1
            ? 0.93
            : student.roll_no === 2
            ? 0.90
            : student.roll_no === 6
            ? 0.88
            : student.roll_no === 4
            ? 0.61
            : 0.76 + ((student.roll_no % 4) * 0.03);
        const variance = ((student.roll_no + sIdx + tIdx) % 5) * 1.5;
        const score = Math.min(
          termMeta.maxMarks,
          Math.max(32, Math.round(termMeta.maxMarks * basePct - variance))
        );
        marks.push({
          id: `mark-${markSeq++}`,
          school_id: DEMO_SCHOOL_ID,
          class_id: student.class_id,
          subject_id: sub.id,
          student_id: student.id,
          exam_name: termMeta.term,
          score,
          max_score: termMeta.maxMarks,
          is_absent: false,
          updated_by: DEMO_PROFILES.teacher.id,
          updated_at: new Date().toISOString(),
        });
      }
    }
  }

  // Class Monitors
  const class_monitors: ClassMonitor[] = [
    {
      id: "mon-1",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      student_id: "55555555-5555-4555-8555-555555550101", // Aarav Verma
      monitor_role: "Head Monitor",
      appointed_at: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: "mon-2",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      student_id: "55555555-5555-4555-8555-555555550102", // Ananya Singh
      monitor_role: "Girl Monitor",
      appointed_at: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: "mon-3",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10B_ID,
      student_id: "55555555-5555-4555-8555-555555550201", // Aditya Mishra
      monitor_role: "Head Monitor",
      appointed_at: new Date(Date.now() - 18 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: "mon-4",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_12A_ID,
      student_id: "55555555-5555-4555-8555-555555550302", // Lavanya Sharma
      monitor_role: "Head Monitor",
      appointed_at: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
    },
  ];

  // Student Fees (INR)
  const student_fees: StudentFee[] = students.map((stu, idx) => {
    const totalFee = stu.class_id === CLASS_12A_ID ? 24500 : 18500;
    let status: StudentFee["status"] = "paid";
    let paidAmount = totalFee;
    if (idx % 4 === 1) {
      status = "pending";
      paidAmount = 0;
    } else if (idx % 4 === 3) {
      status = "partial";
      paidAmount = 10000;
    }
    return {
      id: `fee-${idx + 1}`,
      school_id: DEMO_SCHOOL_ID,
      student_id: stu.id,
      term_name: "Term-2 Tuition & Lab Fee (2026–27)",
      total_fee: totalFee,
      paid_amount: paidAmount,
      due_amount: Math.max(totalFee - paidAmount, 0),
      due_date: addDaysISO(today, 10),
      status,
      updated_at: new Date().toISOString(),
    };
  });

  // Syllabus Chapters for Subjects
  const syllabus_chapters: SyllabusChapter[] = [];
  subjects.forEach((sub) => {
    syllabus_chapters.push(
      {
        id: `syl-${sub.id}-1`,
        subject_id: sub.id,
        chapter_no: 1,
        title: `${sub.name.split(" ")[0]} Foundations & Core Concepts`,
        topics: ["Introduction & Definitions", "Solved NCERT Examples", "Exercise 1.1 – 1.3"],
        status: "Completed",
      },
      {
        id: `syl-${sub.id}-2`,
        subject_id: sub.id,
        chapter_no: 2,
        title: "Applied Problem Solving & Case Studies",
        topics: ["Board Exam Case Questions", "Lab / Practical Worksheet", "Previous Year Questions"],
        status: "Completed",
      },
      {
        id: `syl-${sub.id}-3`,
        subject_id: sub.id,
        chapter_no: 3,
        title: "Intermediate Theory & Analytical Models",
        topics: ["Core Theorems & Proofs", "Group Activity", "Unit Worksheet"],
        status: "In Progress",
      },
      {
        id: `syl-${sub.id}-4`,
        subject_id: sub.id,
        chapter_no: 4,
        title: "Final Term Revision & Sample Papers",
        topics: ["CBSE Sample Paper 1 & 2", "Doubt Clearing Clinic", "Mock Assessment"],
        status: "Upcoming",
      }
    );
  });

  // Study Materials & Homework
  const study_materials: StudyMaterialItem[] = [];
  subjects.forEach((sub) => {
    study_materials.push(
      {
        id: `mat-${sub.id}-1`,
        subject_id: sub.id,
        title: `${sub.code} Chapter 1 & 2 Revision Notes (PDF Summary)`,
        kind: "Notes",
        description: `Compiled formula sheet and key definitions prepared by ${sub.teacher_name}.`,
        created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      },
      {
        id: `mat-${sub.id}-2`,
        subject_id: sub.id,
        title: `Weekend Practice Worksheet #4 — ${sub.name}`,
        kind: "Homework",
        due_date: addDaysISO(today, 3),
        description: "Complete Questions 1 to 10 in your fair notebook and submit for checking.",
        created_at: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
      },
      {
        id: `mat-${sub.id}-3`,
        subject_id: sub.id,
        title: `2nd Term Practical & Oral Assessment Schedule`,
        kind: "Test Schedule",
        due_date: addDaysISO(today, 9),
        description: "Covers Chapters 1–3. Bring practical file and geometry/lab kit.",
        created_at: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      }
    );
  });

  const holidays: Holiday[] = [
    {
      id: "hol-1",
      school_id: DEMO_SCHOOL_ID,
      date: addDaysISO(today, 22),
      title: "Makar Sankranti Holiday",
    },
    {
      id: "hol-2",
      school_id: DEMO_SCHOOL_ID,
      date: addDaysISO(today, 30),
      title: "Republic Day National Holiday",
    },
  ];

  const notices: Notice[] = [
    {
      id: "66666666-6666-4666-8666-666666666600",
      school_id: DEMO_SCHOOL_ID,
      class_id: CLASS_10A_ID,
      class_label: "Class 10-A",
      posted_by_name: "Mrs. Anita Sharma",
      posted_by_role: "teacher",
      title: "Bring Geometry Box & Graph Notebook tomorrow for Mathematics Lab Activity",
      category: "Class",
      created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    },
    {
      id: "66666666-6666-4666-8666-666666666601",
      school_id: DEMO_SCHOOL_ID,
      class_id: null,
      posted_by_name: "Dr. Arvind Kulshreshtha",
      posted_by_role: "principal",
      title: "NOTICE: Payment of Term-2 School Fees (2026–27 Session) due by 20th of this month",
      category: "Fee",
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
    {
      id: "66666666-6666-4666-8666-666666666602",
      school_id: DEMO_SCHOOL_ID,
      class_id: null,
      posted_by_name: "Dr. Arvind Kulshreshtha",
      posted_by_role: "principal",
      title: "Parent-Teacher Meeting (PTM) for Class 10 & 12 Attendance Review on Saturday, 10:00 AM",
      category: "PTM",
      created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: "66666666-6666-4666-8666-666666666603",
      school_id: DEMO_SCHOOL_ID,
      class_id: null,
      posted_by_name: "Dr. Arvind Kulshreshtha",
      posted_by_role: "principal",
      title: "CBSE 2nd Term (Half-Yearly) Timetable & 75% Mandatory Attendance Circular Published",
      category: "Exam",
      created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    },
  ];

  const leave_requests: LeaveRequest[] = [
    {
      id: "77777777-7777-4777-8777-777777777701",
      school_id: DEMO_SCHOOL_ID,
      student_id: "55555555-5555-4555-8555-555555550101",
      from_date: addDaysISO(today, 2),
      to_date: addDaysISO(today, 3),
      reason: "Attending cousin sister wedding in Indore",
      status: "pending",
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    },
    {
      id: "77777777-7777-4777-8777-777777777702",
      school_id: DEMO_SCHOOL_ID,
      student_id: "55555555-5555-4555-8555-555555550104",
      from_date: addDaysISO(today, -4),
      to_date: addDaysISO(today, -3),
      reason: "Viral fever & medical rest (Doctor certificate submitted)",
      status: "approved",
      created_at: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
    },
  ];

  const seedMsg =
    "Dear Mr. Pradeep Tiwari, your ward Nandini Tiwari (Class 12-A, Roll #4) was marked ABSENT today at Delhi Public Model School, Gwalior. Attendance: 69.2%.\nप्रिय Mr. Pradeep Tiwari, आपका पाल्य Nandini Tiwari (Class 12-A, रोल #4) आज विद्यालय में अनुपस्थित रहा।";

  const whatsapp_logs: WhatsAppAlertLog[] = [
    {
      id: "wa-seed-1",
      school_id: DEMO_SCHOOL_ID,
      student_id: "55555555-5555-4555-8555-555555550304",
      student_name: "Nandini Tiwari",
      parent_name: "Mr. Pradeep Tiwari",
      parent_whatsapp: "+919826043004",
      date: today,
      message: seedMsg,
      provider: "demo",
      receipt_id: "rcpt_demo_seed_001",
      status: "simulated",
      delivered: true,
      wa_fallback_url: `https://wa.me/919826043004?text=${encodeURIComponent(seedMsg)}`,
      created_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    },
  ];

  const audit_logs: AuditLog[] = [
    {
      id: "aud-1",
      school_id: DEMO_SCHOOL_ID,
      actor_name: "Dr. Arvind Kulshreshtha",
      actor_role: "principal",
      action: "PUBLISHED_NOTICE",
      target: "School Notice Board",
      details: "Published Term-2 Fee & 75% CBSE Attendance circular",
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
    {
      id: "aud-2",
      school_id: DEMO_SCHOOL_ID,
      actor_name: "Mrs. Anita Sharma",
      actor_role: "teacher",
      action: "UPDATED_MARKS",
      target: "Class 10-A (MAT101)",
      details: "Saved 1st Term & 2nd Term marks for 10 students",
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    },
  ];

  const academic_events: AcademicEvent[] = [
    {
      id: "ev-1",
      title: "PTM & Term-2 Progress Review",
      date: addDaysISO(today, 5),
      type: "PTM",
      description: "Mandatory parent interaction for students below 75% attendance",
    },
    {
      id: "ev-2",
      title: "2nd Term (Half-Yearly) Exams",
      date: addDaysISO(today, 11),
      type: "Exam",
      description: "Morning shift 08:30 AM – 11:30 AM | Admit cards require 75% attendance",
    },
    {
      id: "ev-3",
      title: "Annual Science & AI Expo",
      date: addDaysISO(today, 16),
      type: "Event",
      description: "Atal Tinkering Lab & Senior Secondary Hall",
    },
    {
      id: "ev-4",
      title: "Makar Sankranti Holiday",
      date: addDaysISO(today, 22),
      type: "Holiday",
      description: "School closed on account of Makar Sankranti",
    },
  ];

  const timetable: TimetableSlot[] = [
    { period: 1, time: "08:00 - 08:45", monday: "MAT101", tuesday: "SCI102", wednesday: "MAT101", thursday: "ENG103", friday: "MAT101", saturday: "AI106" },
    { period: 2, time: "08:45 - 09:30", monday: "SCI102", tuesday: "MAT101", wednesday: "ENG103", thursday: "SCI102", friday: "SST104", saturday: "MAT101" },
    { period: 3, time: "09:30 - 10:15", monday: "ENG103", tuesday: "SST104", wednesday: "HIN105", thursday: "MAT101", friday: "SCI102", saturday: "ENG103" },
    { period: 4, time: "10:35 - 11:20", monday: "SST104", tuesday: "HIN105", wednesday: "SCI102", thursday: "AI106", friday: "ENG103", saturday: "PT / Club" },
    { period: 5, time: "11:20 - 12:05", monday: "HIN105", tuesday: "ENG103", wednesday: "AI106", thursday: "SST104", friday: "HIN105", saturday: "Library" },
    { period: 6, time: "12:05 - 12:50", monday: "AI106", tuesday: "AI106", wednesday: "SST104", thursday: "HIN105", friday: "AI106", saturday: "Half Day" },
  ];

  return {
    schools: [school, secondarySchool],
    profiles: [...Object.values(DEMO_PROFILES), ...extraTeachers],
    classes,
    students,
    subjects,
    attendance_logs,
    marks,
    leave_requests,
    notices,
    holidays,
    audit_logs,
    class_monitors,
    student_fees,
    substitute_assignments: [],
    syllabus_chapters,
    study_materials,
    whatsapp_logs,
    academic_events,
    timetable,
  };
}

const globalForDemo = globalThis as unknown as {
  __schoolPulseDemoStoreV4?: DemoStoreState;
};

export function getDemoStore(): DemoStoreState {
  if (!globalForDemo.__schoolPulseDemoStoreV4) {
    globalForDemo.__schoolPulseDemoStoreV4 = createSeededState();
  }
  return globalForDemo.__schoolPulseDemoStoreV4;
}

export function getSchoolOrDefault(schoolId?: string | null): School {
  const store = getDemoStore();
  if (schoolId) {
    const found = store.schools.find((s) => s.id === schoolId);
    if (found) return found;
  }
  return store.schools[0];
}

export function isNonWorkingDay(schoolId: string, dateISO: string): {
  nonWorking: boolean;
  reason?: string;
} {
  const d = new Date(`${dateISO}T00:00:00`);
  if (d.getDay() === 0) {
    return { nonWorking: true, reason: "Sunday (Weekly Off)" };
  }
  const store = getDemoStore();
  const hol = store.holidays.find(
    (h) => h.school_id === schoolId && h.date === dateISO
  );
  if (hol) {
    return { nonWorking: true, reason: `Holiday: ${hol.title}` };
  }
  return { nonWorking: false };
}

export function appendAuditLogInDemoStore(params: {
  schoolId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
}): AuditLog {
  const store = getDemoStore();
  const entry: AuditLog = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    school_id: params.schoolId,
    actor_name: params.actorName,
    actor_role: params.actorRole,
    action: params.action,
    target: params.target,
    details: params.details,
    created_at: new Date().toISOString(),
  };
  store.audit_logs.unshift(entry);
  return entry;
}

export function createClassInDemoStore(params: {
  schoolId: string;
  grade: string;
  section: string;
}): SchoolClass {
  const store = getDemoStore();
  const existing = store.classes.find(
    (c) =>
      c.school_id === params.schoolId &&
      c.grade.toLowerCase() === params.grade.trim().toLowerCase() &&
      c.section.toLowerCase() === params.section.trim().toLowerCase()
  );
  if (existing) return existing;

  const created: SchoolClass = {
    id: `class-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    school_id: params.schoolId,
    grade: params.grade.trim(),
    section: params.section.trim().toUpperCase(),
    class_teacher_id: null,
  };
  store.classes.push(created);
  return created;
}

export function upsertAttendanceInDemoStore(params: {
  schoolId: string;
  classId: string;
  date: string;
  markedBy: string;
  entries: Array<{ student_id: string; status: AttendanceStatus }>;
}): {
  updatedCount: number;
  allAbsentStudents: Student[];
  pendingWhatsAppStudents: Student[];
  alreadyNotifiedStudents: Student[];
} {
  const store = getDemoStore();
  let updatedCount = 0;
  const allAbsentStudents: Student[] = [];
  const pendingWhatsAppStudents: Student[] = [];
  const alreadyNotifiedStudents: Student[] = [];

  for (const entry of params.entries) {
    const existingIdx = store.attendance_logs.findIndex(
      (log) =>
        log.school_id === params.schoolId &&
        log.student_id === entry.student_id &&
        log.date === params.date &&
        log.subject_id === null
    );

    const isAbsent = entry.status === "absent";
    const hasApprovedLeave = store.leave_requests.some(
      (lr) =>
        lr.school_id === params.schoolId &&
        lr.student_id === entry.student_id &&
        lr.status === "approved" &&
        params.date >= lr.from_date &&
        params.date <= lr.to_date
    );
    const effectiveStatus: AttendanceStatus =
      isAbsent && hasApprovedLeave ? "leave" : entry.status;
    let wasAlreadyNotified = false;

    if (existingIdx >= 0) {
      wasAlreadyNotified = store.attendance_logs[existingIdx].whatsapp_sent;
      store.attendance_logs[existingIdx] = {
        ...store.attendance_logs[existingIdx],
        status: effectiveStatus,
        marked_by: params.markedBy,
        whatsapp_sent:
          effectiveStatus === "absent"
            ? wasAlreadyNotified
            : effectiveStatus === "leave"
            ? true
            : false,
      };
    } else {
      store.attendance_logs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        school_id: params.schoolId,
        class_id: params.classId,
        student_id: entry.student_id,
        subject_id: null,
        date: params.date,
        status: effectiveStatus,
        marked_by: params.markedBy,
        whatsapp_sent: effectiveStatus === "leave",
      });
    }
    updatedCount++;

    if (effectiveStatus === "absent" && !hasApprovedLeave) {
      const student = store.students.find(
        (s) => s.id === entry.student_id && s.school_id === params.schoolId
      );
      if (student) {
        allAbsentStudents.push(student);
        if (wasAlreadyNotified) {
          alreadyNotifiedStudents.push(student);
        } else {
          pendingWhatsAppStudents.push(student);
        }
      }
    }
  }

  return {
    updatedCount,
    allAbsentStudents,
    pendingWhatsAppStudents,
    alreadyNotifiedStudents,
  };
}

export function markAttendanceWhatsAppSent(params: {
  schoolId: string;
  date: string;
  studentIds: string[];
}): void {
  const store = getDemoStore();
  const idSet = new Set(params.studentIds);
  for (const log of store.attendance_logs) {
    if (
      log.school_id === params.schoolId &&
      log.date === params.date &&
      log.subject_id === null &&
      idSet.has(log.student_id)
    ) {
      log.whatsapp_sent = true;
    }
  }
}

export function createStudentInDemoStore(params: {
  schoolId: string;
  classId: string;
  rollNo: number;
  fullName: string;
  parentName: string;
  parentWhatsapp: string;
}): { student: Student; generatedPassword: string } {
  const store = getDemoStore();
  const cls = store.classes.find((c) => c.id === params.classId);
  const gradeNum = cls ? cls.grade.replace(/\D/g, "") || "10" : "10";
  const sec = cls ? cls.section : "A";
  const admissionId = `DPMS-${gradeNum}${sec}-${String(params.rollNo).padStart(2, "0")}`;
  const generatedPassword = `Pulse@${params.rollNo}${sec}`;

  const student: Student = {
    id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: params.schoolId,
    class_id: params.classId,
    roll_no: params.rollNo,
    admission_id: admissionId,
    temp_password: generatedPassword,
    full_name: params.fullName.trim(),
    parent_name: params.parentName.trim(),
    parent_whatsapp: params.parentWhatsapp.trim(),
    parent_user_id: null,
  };
  store.students.push(student);

  // Create default fee ledger entry for newly enrolled student
  store.student_fees.push({
    id: `fee-${Date.now()}`,
    school_id: params.schoolId,
    student_id: student.id,
    term_name: "Term-2 Tuition & Lab Fee (2026–27)",
    total_fee: 18500,
    paid_amount: 0,
    due_amount: 18500,
    due_date: addDaysISO(getTodayISO(), 15),
    status: "pending",
    updated_at: new Date().toISOString(),
  });

  return { student, generatedPassword };
}

export function createTeacherInDemoStore(params: {
  schoolId: string;
  fullName: string;
  email: string;
  phone: string;
  assignedClassIds?: string[];
  assignedSubjectIds?: string[];
}): { teacher: Profile; generatedPassword: string } {
  const store = getDemoStore();
  const teacherId = `teacher-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const randomCode = Math.floor(1000 + Math.random() * 9000);
  const firstClass = params.assignedClassIds?.[0]
    ? store.classes.find((c) => c.id === params.assignedClassIds![0])
    : undefined;
  const classTag = firstClass
    ? `${firstClass.grade.replace(/\D/g, "")}${firstClass.section}`
    : "GEN";
  const employeeId = `TCH-${classTag}-${randomCode}`;
  const generatedPassword = `Pass@${randomCode}`;

  const teacher: Profile = {
    id: teacherId,
    school_id: params.schoolId,
    role: "teacher",
    full_name: params.fullName.trim(),
    email: params.email.trim().toLowerCase(),
    phone: params.phone.trim(),
    is_active: true,
    employee_id: employeeId,
    temp_password: generatedPassword,
    assigned_class_ids: params.assignedClassIds || [],
    assigned_subject_ids: params.assignedSubjectIds || [],
  };
  store.profiles.push(teacher);

  for (const cid of teacher.assigned_class_ids || []) {
    const cls = store.classes.find(
      (c) => c.id === cid && c.school_id === params.schoolId
    );
    if (cls) cls.class_teacher_id = teacher.id;
  }

  for (const sid of teacher.assigned_subject_ids || []) {
    const sub = store.subjects.find(
      (s) => s.id === sid && s.school_id === params.schoolId
    );
    if (sub) {
      sub.teacher_id = teacher.id;
      sub.teacher_name = teacher.full_name;
    }
  }

  return { teacher, generatedPassword };
}

export function updateTeacherInDemoStore(params: {
  schoolId: string;
  teacherId: string;
  fullName?: string;
  phone?: string;
  isActive?: boolean;
  assignedClassIds?: string[];
  assignedSubjectIds?: string[];
}): Profile | null {
  const store = getDemoStore();
  const teacher = store.profiles.find(
    (p) =>
      p.id === params.teacherId &&
      p.school_id === params.schoolId &&
      p.role === "teacher"
  );
  if (!teacher) return null;

  if (params.fullName !== undefined) teacher.full_name = params.fullName.trim();
  if (params.phone !== undefined) teacher.phone = params.phone.trim();
  if (params.isActive !== undefined) teacher.is_active = params.isActive;
  if (params.assignedClassIds !== undefined) {
    teacher.assigned_class_ids = params.assignedClassIds;
    for (const cls of store.classes) {
      if (cls.school_id === params.schoolId) {
        if (params.assignedClassIds.includes(cls.id)) {
          cls.class_teacher_id = teacher.id;
        } else if (cls.class_teacher_id === teacher.id) {
          cls.class_teacher_id = null;
        }
      }
    }
  }
  if (params.assignedSubjectIds !== undefined) {
    teacher.assigned_subject_ids = params.assignedSubjectIds;
    for (const sub of store.subjects) {
      if (sub.school_id === params.schoolId) {
        if (params.assignedSubjectIds.includes(sub.id)) {
          sub.teacher_id = teacher.id;
          sub.teacher_name = teacher.full_name;
        } else if (sub.teacher_id === teacher.id) {
          sub.teacher_id = null;
        }
      }
    }
  }

  return teacher;
}

export function upsertMarkInDemoStore(params: {
  schoolId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  examName: MarkEntry["exam_name"];
  score: number;
  maxScore: number;
  isAbsent?: boolean;
  updatedBy: string;
}): MarkEntry {
  const store = getDemoStore();
  const existing = store.marks.find(
    (m) =>
      m.school_id === params.schoolId &&
      m.student_id === params.studentId &&
      m.subject_id === params.subjectId &&
      m.exam_name === params.examName
  );

  if (existing) {
    existing.score = params.isAbsent ? 0 : params.score;
    existing.max_score = params.maxScore;
    existing.is_absent = Boolean(params.isAbsent);
    existing.updated_by = params.updatedBy;
    existing.updated_at = new Date().toISOString();
    return existing;
  }

  const entry: MarkEntry = {
    id: `mark-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: params.schoolId,
    class_id: params.classId,
    subject_id: params.subjectId,
    student_id: params.studentId,
    exam_name: params.examName,
    score: params.isAbsent ? 0 : params.score,
    max_score: params.maxScore,
    is_absent: Boolean(params.isAbsent),
    updated_by: params.updatedBy,
    updated_at: new Date().toISOString(),
  };
  store.marks.push(entry);
  return entry;
}

export function upsertClassMonitorInDemoStore(params: {
  schoolId: string;
  classId: string;
  studentId: string;
  monitorRole: MonitorRole;
}): ClassMonitor {
  const store = getDemoStore();
  const existing = store.class_monitors.find(
    (m) =>
      m.school_id === params.schoolId &&
      m.class_id === params.classId &&
      m.monitor_role === params.monitorRole
  );
  if (existing) {
    existing.student_id = params.studentId;
    existing.appointed_at = new Date().toISOString();
    return existing;
  }
  const created: ClassMonitor = {
    id: `mon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    school_id: params.schoolId,
    class_id: params.classId,
    student_id: params.studentId,
    monitor_role: params.monitorRole,
    appointed_at: new Date().toISOString(),
  };
  store.class_monitors.push(created);
  return created;
}

export function markStudentFeePaidInDemoStore(params: {
  schoolId: string;
  feeId: string;
}): StudentFee | null {
  const store = getDemoStore();
  const fee = store.student_fees.find(
    (f) => f.id === params.feeId && f.school_id === params.schoolId
  );
  if (!fee) return null;
  fee.paid_amount = fee.total_fee;
  fee.due_amount = 0;
  fee.status = "paid";
  fee.updated_at = new Date().toISOString();
  return fee;
}

export function promoteSchoolSessionInDemoStore(schoolId: string): {
  promotedClasses: number;
  summary: string[];
} {
  const store = getDemoStore();
  const schoolClasses = store.classes.filter((c) => c.school_id === schoolId);
  const summary: string[] = [];

  for (const cls of schoolClasses) {
    const match = cls.grade.match(/(\d+)/);
    if (match) {
      const currentGrade = parseInt(match[1], 10);
      const nextGrade = currentGrade >= 12 ? "Alumni" : `Class ${currentGrade + 1}`;
      summary.push(`${cls.grade}-${cls.section} → ${nextGrade}-${cls.section}`);
      cls.grade = nextGrade;
    }
  }

  return {
    promotedClasses: schoolClasses.length,
    summary,
  };
}

export function createLeaveInDemoStore(params: {
  schoolId: string;
  studentId: string;
  fromDate: string;
  toDate: string;
  reason: string;
}): LeaveRequest {
  const store = getDemoStore();
  const created: LeaveRequest = {
    id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: params.schoolId,
    student_id: params.studentId,
    from_date: params.fromDate,
    to_date: params.toDate,
    reason: params.reason,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  store.leave_requests.unshift(created);
  return created;
}

export function updateLeaveStatusInDemoStore(params: {
  schoolId: string;
  leaveId: string;
  status: LeaveStatus;
  markedBy?: string;
}): LeaveRequest | null {
  const store = getDemoStore();
  const item = store.leave_requests.find(
    (l) => l.id === params.leaveId && l.school_id === params.schoolId
  );
  if (!item) return null;
  item.status = params.status;

  // Sync approved leaves directly into attendance_logs as 'leave' (excluding absent WhatsApp alerts)
  if (params.status === "approved") {
    const stu = store.students.find(
      (s) => s.id === item.student_id && s.school_id === params.schoolId
    );
    if (stu) {
      const cur = new Date(`${item.from_date}T00:00:00`);
      const end = new Date(`${item.to_date}T00:00:00`);
      while (cur <= end) {
        if (cur.getDay() !== 0) {
          const y = cur.getFullYear();
          const m = String(cur.getMonth() + 1).padStart(2, "0");
          const d = String(cur.getDate()).padStart(2, "0");
          const dateISO = `${y}-${m}-${d}`;
          const nonWorking = isNonWorkingDay(params.schoolId, dateISO);
          if (!nonWorking.nonWorking) {
            const idx = store.attendance_logs.findIndex(
              (log) =>
                log.school_id === params.schoolId &&
                log.student_id === stu.id &&
                log.date === dateISO &&
                log.subject_id === null
            );
            if (idx >= 0) {
              store.attendance_logs[idx] = {
                ...store.attendance_logs[idx],
                status: "leave",
                whatsapp_sent: true,
              };
            } else {
              store.attendance_logs.push({
                id: `log-leave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                school_id: params.schoolId,
                class_id: stu.class_id,
                student_id: stu.id,
                subject_id: null,
                date: dateISO,
                status: "leave",
                marked_by: params.markedBy || null,
                whatsapp_sent: true,
              });
            }
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
  }
  return item;
}

export function assignSubstituteTeacherInDemoStore(params: {
  schoolId: string;
  classId: string;
  substituteTeacherId: string;
  date: string;
  assignedBy: string;
}): SubstituteAssignment {
  const store = getDemoStore();
  const existing = store.substitute_assignments.find(
    (s) =>
      s.school_id === params.schoolId &&
      s.class_id === params.classId &&
      s.date === params.date
  );
  if (existing) {
    existing.substitute_teacher_id = params.substituteTeacherId;
    existing.assigned_by = params.assignedBy;
    return existing;
  }
  const created: SubstituteAssignment = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    school_id: params.schoolId,
    class_id: params.classId,
    substitute_teacher_id: params.substituteTeacherId,
    date: params.date,
    assigned_by: params.assignedBy,
    created_at: new Date().toISOString(),
  };
  store.substitute_assignments.unshift(created);
  return created;
}

export function resetPasswordInDemoStore(params: {
  schoolId: string;
  targetType: "teacher" | "student";
  targetId: string;
}): {
  displayName: string;
  loginIdentifier: string;
  newPassword: string;
} | null {
  const store = getDemoStore();
  const randomCode = Math.floor(1000 + Math.random() * 9000);
  const newPassword = `Pulse@${randomCode}`;

  if (params.targetType === "teacher") {
    const teacher = store.profiles.find(
      (p) =>
        p.id === params.targetId &&
        p.school_id === params.schoolId &&
        p.role === "teacher"
    );
    if (!teacher) return null;
    teacher.temp_password = newPassword;
    return {
      displayName: teacher.full_name,
      loginIdentifier: teacher.email,
      newPassword,
    };
  }

  const student = store.students.find(
    (s) => s.id === params.targetId && s.school_id === params.schoolId
  );
  if (!student) return null;
  student.temp_password = newPassword;
  return {
    displayName: student.full_name,
    loginIdentifier: student.admission_id || String(student.roll_no),
    newPassword,
  };
}

export function createNoticeInDemoStore(params: {
  schoolId: string;
  title: string;
  category: NoticeCategory;
  classId?: string | null;
  classLabel?: string | null;
  postedByName?: string;
  postedByRole?: UserRole;
}): Notice {
  const store = getDemoStore();
  const notice: Notice = {
    id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: params.schoolId,
    class_id: params.classId || null,
    class_label: params.classLabel || null,
    posted_by_name: params.postedByName || "Principal",
    posted_by_role: params.postedByRole || "principal",
    title: params.title,
    category: params.category,
    created_at: new Date().toISOString(),
  };
  store.notices.unshift(notice);
  return notice;
}

export function importStudentsInDemoStore(params: {
  schoolId: string;
  allowedClassIds?: string[];
  rows: Array<{
    grade: string;
    section: string;
    roll_no: number;
    full_name: string;
    parent_name: string;
    parent_whatsapp: string;
  }>;
}): { imported: number; createdClasses: number; skippedOutsideScope: number } {
  const store = getDemoStore();
  let imported = 0;
  let createdClasses = 0;
  let skippedOutsideScope = 0;

  for (const row of params.rows) {
    let cls = store.classes.find(
      (c) =>
        c.school_id === params.schoolId &&
        c.grade.toLowerCase() === row.grade.trim().toLowerCase() &&
        c.section.toLowerCase() === row.section.trim().toLowerCase()
    );

    if (params.allowedClassIds) {
      if (!cls || !params.allowedClassIds.includes(cls.id)) {
        skippedOutsideScope++;
        continue;
      }
    }

    if (!cls) {
      cls = {
        id: `class-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        school_id: params.schoolId,
        grade: row.grade.trim(),
        section: row.section.trim().toUpperCase(),
        class_teacher_id: DEMO_PROFILES.teacher.id,
      };
      store.classes.push(cls);
      createdClasses++;
    }

    const existing = store.students.find(
      (s) =>
        s.school_id === params.schoolId &&
        s.class_id === cls!.id &&
        s.roll_no === row.roll_no
    );
    if (existing) {
      existing.full_name = row.full_name.trim();
      existing.parent_name = row.parent_name.trim();
      existing.parent_whatsapp = row.parent_whatsapp.trim();
    } else {
      const gradeNum = cls.grade.replace(/\D/g, "") || "10";
      const password = `Pulse@${row.roll_no}${cls.section}`;
      store.students.push({
        id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        school_id: params.schoolId,
        class_id: cls.id,
        roll_no: row.roll_no,
        admission_id: `DPMS-${gradeNum}${cls.section}-${String(row.roll_no).padStart(2, "0")}`,
        temp_password: password,
        full_name: row.full_name.trim(),
        parent_name: row.parent_name.trim(),
        parent_whatsapp: row.parent_whatsapp.trim(),
        parent_user_id: null,
      });
    }
    imported++;
  }

  return { imported, createdClasses, skippedOutsideScope };
}

export function createTrialSchoolInDemoStore(params: {
  schoolName: string;
  board: BoardType;
  city: string;
  principalName: string;
  email: string;
  phone: string;
  planTier?: PlanTier;
  subscriptionStatus?: SubscriptionStatus;
}): { school: School; principal: Profile } {
  const store = getDemoStore();
  const schoolId = `school-${Date.now()}`;
  const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const school: School = {
    id: schoolId,
    name: params.schoolName.trim(),
    board: params.board,
    city: params.city.trim(),
    plan_tier: params.planTier || "trial",
    subscription_status: params.subscriptionStatus || "trialing",
    trial_ends_at: trialEnds,
    razorpay_sub_id: null,
    created_at: new Date().toISOString(),
  };

  const principal: Profile = {
    id: `principal-${Date.now()}`,
    school_id: schoolId,
    role: "principal",
    full_name: params.principalName.trim(),
    phone: params.phone.trim(),
    email: params.email.trim(),
    is_active: true,
    employee_id: "PR-001",
  };

  const starterClassId = `class-${Date.now()}-10a`;
  store.schools.push(school);
  store.profiles.push(principal);
  store.classes.push({
    id: starterClassId,
    school_id: schoolId,
    grade: "Class 10",
    section: "A",
    class_teacher_id: principal.id,
  });
  store.notices.unshift({
    id: `notice-${Date.now()}-welcome`,
    school_id: schoolId,
    class_id: null,
    posted_by_name: principal.full_name,
    posted_by_role: "principal",
    title: `Welcome to SchoolPulse AMS! Workspace active for ${school.name} (2026–27 Session).`,
    category: "Exam",
    created_at: new Date().toISOString(),
  });

  return { school, principal };
}

export function updateSubscriptionInDemoStore(params: {
  schoolId: string;
  planTier?: PlanTier;
  status: SubscriptionStatus;
  razorpaySubId?: string | null;
}): School | null {
  const store = getDemoStore();
  const school = store.schools.find((s) => s.id === params.schoolId);
  if (!school) return null;
  if (params.planTier) school.plan_tier = params.planTier;
  school.subscription_status = params.status;
  if (params.razorpaySubId !== undefined) {
    school.razorpay_sub_id = params.razorpaySubId;
  }
  return school;
}
