-- SchoolPulse AMS — 002 RBAC & Hardening Migration
-- PostgreSQL 15+ (Supabase)

-- 1. Expand profiles for 'student' role, active flag, and employee ID
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('super_admin', 'principal', 'teacher', 'student', 'parent'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS employee_id text;

-- 2. Link subjects to assigned teacher profile ID & students to student auth ID + admission_id
ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS student_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admission_id text;

CREATE INDEX IF NOT EXISTS idx_students_student_user ON public.students(student_user_id);
CREATE INDEX IF NOT EXISTS idx_subjects_teacher_id ON public.subjects(teacher_id);

-- 3. Holidays table (excluded from 10 AM Pending Classes Alert)
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  date date NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, date)
);

-- 4. Term-Wise Marks table (Unit Test 1, Half-Yearly, Unit Test 2, Annual Exam)
CREATE TABLE IF NOT EXISTS public.marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  exam_name text NOT NULL CHECK (exam_name IN ('Unit Test 1', 'Half-Yearly', 'Unit Test 2', 'Annual Exam')),
  score numeric(6,2) NOT NULL DEFAULT 0 CHECK (score >= 0),
  max_score numeric(6,2) NOT NULL CHECK (max_score > 0),
  is_absent boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject_id, exam_name)
);

CREATE INDEX IF NOT EXISTS idx_marks_school_student ON public.marks(school_id, student_id);
CREATE INDEX IF NOT EXISTS idx_marks_subject ON public.marks(subject_id);

-- 5. WhatsApp Notification Audit Logs
CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attendance_log_id uuid REFERENCES public.attendance_logs(id) ON DELETE SET NULL,
  phone text NOT NULL,
  message text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('meta_cloud', 'aisensy', 'demo')),
  receipt_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'simulated', 'failed')),
  error_detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_school_created ON public.whatsapp_logs(school_id, created_at DESC);

-- 6. Principal Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  actor_name text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  details text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_school_created ON public.audit_logs(school_id, created_at DESC);

-- 7. Enable RLS on new tables
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 8. Hardened Role-Scoped RLS Policies
DROP POLICY IF EXISTS "students_select_scoped" ON public.students;
CREATE POLICY "students_select_scoped" ON public.students
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (school_id = public.get_my_school_id() AND (student_user_id = auth.uid() OR parent_user_id = auth.uid()))
  );

DROP POLICY IF EXISTS "students_manage_staff" ON public.students;
DROP POLICY IF EXISTS "students_manage_principal" ON public.students;
CREATE POLICY "students_manage_principal" ON public.students
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  )
  WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "students_insert_teacher_assigned_class" ON public.students
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = students.class_id AND c.class_teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "attendance_select_scoped" ON public.attendance_logs;
CREATE POLICY "attendance_select_scoped" ON public.attendance_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = attendance_logs.student_id
          AND (s.student_user_id = auth.uid() OR s.parent_user_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "attendance_write_staff" ON public.attendance_logs;
DROP POLICY IF EXISTS "attendance_write_principal" ON public.attendance_logs;
CREATE POLICY "attendance_write_principal" ON public.attendance_logs
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  )
  WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

DROP POLICY IF EXISTS "attendance_write_teacher_assigned_class" ON public.attendance_logs;
CREATE POLICY "attendance_write_teacher_assigned_class" ON public.attendance_logs
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "attendance_update_teacher_assigned_class" ON public.attendance_logs;
CREATE POLICY "attendance_update_teacher_assigned_class" ON public.attendance_logs
  FOR UPDATE USING (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "marks_select_scoped" ON public.marks;
CREATE POLICY "marks_select_scoped" ON public.marks
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = marks.student_id
          AND (s.student_user_id = auth.uid() OR s.parent_user_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "marks_manage_principal" ON public.marks;
CREATE POLICY "marks_manage_principal" ON public.marks
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  )
  WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

DROP POLICY IF EXISTS "marks_write_teacher_assigned_subject" ON public.marks;
CREATE POLICY "marks_write_teacher_assigned_subject" ON public.marks
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.subjects sub
      WHERE sub.id = marks.subject_id AND sub.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "marks_update_teacher_assigned_subject" ON public.marks;
CREATE POLICY "marks_update_teacher_assigned_subject" ON public.marks
  FOR UPDATE USING (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.subjects sub
      WHERE sub.id = marks.subject_id AND sub.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.subjects sub
      WHERE sub.id = marks.subject_id AND sub.teacher_id = auth.uid()
    )
  );

CREATE POLICY "holidays_select_same_school" ON public.holidays
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "holidays_manage_principal" ON public.holidays
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "whatsapp_logs_select_staff" ON public.whatsapp_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
  );

CREATE POLICY "whatsapp_logs_insert_staff" ON public.whatsapp_logs
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
  );

CREATE POLICY "audit_logs_select_principal" ON public.audit_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "audit_logs_insert_staff" ON public.audit_logs
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
  );
