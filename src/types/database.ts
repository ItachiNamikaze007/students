export type BoardType = "CBSE" | "ICSE" | "State";
export type PlanTier = "trial" | "starter" | "pro" | "enterprise";
export type SubscriptionStatus = "trialing" | "active" | "expired";
export type UserRole = "super_admin" | "principal" | "teacher" | "student";
export type AttendanceStatus = "present" | "absent" | "late" | "leave";
export type LeaveStatus = "pending" | "approved" | "rejected";
export type NoticeCategory = "Fee" | "Exam" | "PTM" | "Holiday" | "Class";
export type WhatsAppProvider = "meta_cloud" | "aisensy" | "demo";
export type ExamTerm =
  | "1st Term"
  | "2nd Term (Half-Yearly)"
  | "3rd Term (Final Exam)";

export const EXAM_TERMS: Array<{
  term: ExamTerm;
  shortLabel: string;
  maxMarks: number;
}> = [
  { term: "1st Term", shortLabel: "1st Term", maxMarks: 100 },
  { term: "2nd Term (Half-Yearly)", shortLabel: "2nd Term", maxMarks: 100 },
  { term: "3rd Term (Final Exam)", shortLabel: "3rd Term", maxMarks: 100 },
];

export type FeeStatus = "paid" | "partial" | "pending";
export type MonitorRole = "Head Monitor" | "Boy Monitor" | "Girl Monitor";

export interface School {
  id: string;
  name: string;
  board: BoardType;
  city: string;
  plan_tier: PlanTier;
  subscription_status: SubscriptionStatus;
  trial_ends_at: string;
  razorpay_sub_id: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  school_id: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  email: string;
  is_active?: boolean;
  must_change_password?: boolean;
  employee_id?: string;
  temp_password?: string;
  assigned_class_ids?: string[];
  assigned_subject_ids?: string[];
}

export interface SchoolClass {
  id: string;
  school_id: string;
  grade: string;
  section: string;
  class_teacher_id: string | null;
}

export interface Student {
  id: string;
  school_id: string;
  class_id: string;
  roll_no: number;
  admission_id?: string;
  temp_password?: string;
  full_name: string;
  parent_name: string;
  parent_whatsapp: string;
  parent_user_id: string | null;
}

export interface Subject {
  id: string;
  school_id: string;
  class_id: string;
  name: string;
  code: string;
  teacher_name: string;
  teacher_id?: string | null;
}

export interface AttendanceLog {
  id: string;
  school_id: string;
  class_id: string;
  student_id: string;
  subject_id: string | null;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  marked_by: string | null;
  whatsapp_sent: boolean;
}

export interface MarkEntry {
  id: string;
  school_id: string;
  class_id: string;
  subject_id: string;
  student_id: string;
  exam_name: ExamTerm;
  score: number;
  max_score: number;
  is_absent?: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface LeaveRequest {
  id: string;
  school_id: string;
  student_id: string;
  from_date: string;
  to_date: string;
  reason: string;
  status: LeaveStatus;
  created_at: string;
}

export interface Notice {
  id: string;
  school_id: string;
  class_id?: string | null;
  class_label?: string | null;
  posted_by_name?: string;
  posted_by_role?: UserRole;
  title: string;
  category: NoticeCategory;
  created_at: string;
}

export interface StudentFee {
  id: string;
  school_id: string;
  student_id: string;
  term_name: string;
  total_fee: number;
  paid_amount: number;
  due_amount: number;
  due_date: string;
  status: FeeStatus;
  updated_at: string;
}

export interface ClassMonitor {
  id: string;
  school_id: string;
  class_id: string;
  student_id: string;
  monitor_role: MonitorRole;
  appointed_at: string;
}

export interface SyllabusChapter {
  id: string;
  subject_id: string;
  chapter_no: number;
  title: string;
  topics: string[];
  status: "Completed" | "In Progress" | "Upcoming";
}

export interface SubstituteAssignment {
  id: string;
  school_id: string;
  class_id: string;
  substitute_teacher_id: string;
  date: string; // YYYY-MM-DD
  assigned_by: string | null;
  created_at: string;
}

export interface StudyMaterialItem {
  id: string;
  subject_id: string;
  title: string;
  kind: "Notes" | "Homework" | "Test Schedule";
  due_date?: string;
  description: string;
  created_at: string;
}

export interface Holiday {
  id: string;
  school_id: string;
  date: string; // YYYY-MM-DD
  title: string;
}

export interface AuditLog {
  id: string;
  school_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  target: string;
  details: string;
  created_at: string;
}

export interface WhatsAppAlertLog {
  id: string;
  school_id: string;
  student_id: string;
  student_name: string;
  parent_name: string;
  parent_whatsapp: string;
  date: string;
  message: string;
  provider: WhatsAppProvider;
  receipt_id: string;
  status: "sent" | "simulated" | "failed";
  delivered: boolean;
  wa_fallback_url: string;
  error_detail?: string | null;
  created_at: string;
}

export interface AcademicEvent {
  id: string;
  title: string;
  date: string;
  type: "PTM" | "Exam" | "Holiday" | "Event";
  description: string;
}

export interface TimetableSlot {
  period: number;
  time: string;
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
}
