-- SchoolPulse AMS — Multi-Tenant Database Schema & Row-Level Security
-- PostgreSQL 15+ (Supabase)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  board text NOT NULL CHECK (board IN ('CBSE', 'ICSE', 'State')),
  city text NOT NULL,
  plan_tier text NOT NULL DEFAULT 'trial' CHECK (plan_tier IN ('trial', 'starter', 'pro', 'enterprise')),
  subscription_status text NOT NULL DEFAULT 'trialing' CHECK (subscription_status IN ('trialing', 'active', 'expired')),
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  razorpay_sub_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('super_admin', 'principal', 'teacher', 'parent')),
  full_name text NOT NULL,
  phone text,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  grade text NOT NULL,
  section text NOT NULL,
  class_teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, grade, section)
);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  roll_no int NOT NULL CHECK (roll_no > 0),
  full_name text NOT NULL,
  parent_name text NOT NULL,
  parent_whatsapp text NOT NULL,
  parent_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, roll_no)
);

CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  teacher_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, class_id, code)
);

CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late', 'leave')),
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  whatsapp_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_student_date_subject UNIQUE NULLS NOT DISTINCT (student_id, date, subject_id)
);

CREATE TABLE IF NOT EXISTS public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  from_date date NOT NULL,
  to_date date NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date)
);

CREATE TABLE IF NOT EXISTS public.notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('Fee', 'Exam', 'PTM', 'Holiday')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES FOR MULTI-TENANT QUERY PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_school_id ON public.profiles(school_id);
CREATE INDEX IF NOT EXISTS idx_classes_school_id ON public.classes(school_id);
CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students(school_id, class_id, roll_no);
CREATE INDEX IF NOT EXISTS idx_students_parent_user ON public.students(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_subjects_school_class ON public.subjects(school_id, class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_school_date ON public.attendance_logs(school_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance_logs(student_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON public.attendance_logs(class_id, date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_school ON public.leave_requests(school_id, status);
CREATE INDEX IF NOT EXISTS idx_notices_school_created ON public.notices(school_id, created_at DESC);

-- ============================================================================
-- 3. HELPER SECURITY DEFINER FUNCTIONS (AVOIDS RLS RECURSION)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_school_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT school_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role = 'super_admin' FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- ============================================================================
-- 4. ENABLE ROW-LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. STRICT MULTI-TENANT RLS POLICIES
-- ============================================================================

-- SCHOOLS
CREATE POLICY "schools_select_own_or_super" ON public.schools
  FOR SELECT USING (id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "schools_update_principal_or_super" ON public.schools
  FOR UPDATE USING (
    (id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'super_admin'))
    OR public.is_super_admin()
  );

-- PROFILES
CREATE POLICY "profiles_select_same_school" ON public.profiles
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "profiles_update_self_or_principal" ON public.profiles
  FOR UPDATE USING (
    id = auth.uid()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
    OR public.is_super_admin()
  );

-- CLASSES
CREATE POLICY "classes_select_same_school" ON public.classes
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "classes_manage_staff" ON public.classes
  FOR ALL USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );

-- STUDENTS
CREATE POLICY "students_select_scoped" ON public.students
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (school_id = public.get_my_school_id() AND parent_user_id = auth.uid())
  );

CREATE POLICY "students_manage_staff" ON public.students
  FOR ALL USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );

-- SUBJECTS
CREATE POLICY "subjects_select_same_school" ON public.subjects
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "subjects_manage_staff" ON public.subjects
  FOR ALL USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );

-- ATTENDANCE LOGS
CREATE POLICY "attendance_select_scoped" ON public.attendance_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = attendance_logs.student_id AND s.parent_user_id = auth.uid()
      )
    )
  );

CREATE POLICY "attendance_write_staff" ON public.attendance_logs
  FOR ALL USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );

-- LEAVE REQUESTS
CREATE POLICY "leave_select_scoped" ON public.leave_requests
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = leave_requests.student_id AND s.parent_user_id = auth.uid()
      )
    )
  );

CREATE POLICY "leave_insert_parent_or_staff" ON public.leave_requests
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = leave_requests.student_id AND s.parent_user_id = auth.uid()
      )
    )
  );

CREATE POLICY "leave_update_staff" ON public.leave_requests
  FOR UPDATE USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );

-- NOTICES
CREATE POLICY "notices_select_same_school" ON public.notices
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "notices_manage_principal" ON public.notices
  FOR ALL USING (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (school_id = public.get_my_school_id() AND public.get_my_role() IN ('principal', 'teacher'))
    OR public.is_super_admin()
  );
