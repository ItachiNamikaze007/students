-- SchoolPulse AMS — 004 Production Hardening: Proxy Teachers, Multi-Class Assignments & Auth Indexes
-- PostgreSQL 15+ (Supabase)

-- 1. Multi-class assignments table for teachers
CREATE TABLE IF NOT EXISTS public.teacher_class_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, class_id)
);

-- 2. Substitute / Proxy Teacher assignments for specific dates
CREATE TABLE IF NOT EXISTS public.substitute_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  substitute_teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date date NOT NULL,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, date)
);

CREATE INDEX IF NOT EXISTS idx_students_school_admission
  ON public.students(school_id, admission_id);
CREATE INDEX IF NOT EXISTS idx_substitute_assignments_date
  ON public.substitute_assignments(school_id, date, substitute_teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_assignments_teacher
  ON public.teacher_class_assignments(teacher_id);

-- 3. Enable RLS
ALTER TABLE public.teacher_class_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.substitute_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tca_select_school" ON public.teacher_class_assignments
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "tca_manage_principal" ON public.teacher_class_assignments
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "substitute_select_school" ON public.substitute_assignments
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "substitute_manage_principal" ON public.substitute_assignments
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

-- 4. Expand teacher attendance RLS to also allow assigned proxy/substitute teachers for that date
DROP POLICY IF EXISTS "attendance_write_teacher_assigned_class" ON public.attendance_logs;
CREATE POLICY "attendance_write_teacher_assigned_class" ON public.attendance_logs
  FOR INSERT WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND (
      EXISTS (
        SELECT 1 FROM public.classes c
        WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.teacher_class_assignments tca
        WHERE tca.class_id = attendance_logs.class_id AND tca.teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.substitute_assignments sa
        WHERE sa.class_id = attendance_logs.class_id
          AND sa.substitute_teacher_id = auth.uid()
          AND sa.date = attendance_logs.date
      )
    )
  );

-- 5. Allow 'Class' notice category alongside Fee, Exam, PTM, Holiday
ALTER TABLE public.notices DROP CONSTRAINT IF EXISTS notices_category_check;
ALTER TABLE public.notices
  ADD CONSTRAINT notices_category_check
  CHECK (category IN ('Fee', 'Exam', 'PTM', 'Holiday', 'Class'));

-- 6. Session academic_year on classes & active status on students
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT '2026-27';

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 7. Revoke anonymous RPC execution of RLS helper functions
REVOKE EXECUTE ON FUNCTION public.get_my_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_my_school_id() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM anon;

DROP POLICY IF EXISTS "attendance_update_teacher_assigned_class" ON public.attendance_logs;
CREATE POLICY "attendance_update_teacher_assigned_class" ON public.attendance_logs
  FOR UPDATE USING (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND (
      EXISTS (
        SELECT 1 FROM public.classes c
        WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.teacher_class_assignments tca
        WHERE tca.class_id = attendance_logs.class_id AND tca.teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.substitute_assignments sa
        WHERE sa.class_id = attendance_logs.class_id
          AND sa.substitute_teacher_id = auth.uid()
          AND sa.date = attendance_logs.date
      )
    )
  )
  WITH CHECK (
    school_id = public.get_my_school_id()
    AND public.get_my_role() = 'teacher'
    AND (
      EXISTS (
        SELECT 1 FROM public.classes c
        WHERE c.id = attendance_logs.class_id AND c.class_teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.teacher_class_assignments tca
        WHERE tca.class_id = attendance_logs.class_id AND tca.teacher_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.substitute_assignments sa
        WHERE sa.class_id = attendance_logs.class_id
          AND sa.substitute_teacher_id = auth.uid()
          AND sa.date = attendance_logs.date
      )
    )
  );

-- 5. Allow 'Class' notice category alongside Fee, Exam, PTM, Holiday
ALTER TABLE public.notices DROP CONSTRAINT IF EXISTS notices_category_check;
ALTER TABLE public.notices
  ADD CONSTRAINT notices_category_check
  CHECK (category IN ('Fee', 'Exam', 'PTM', 'Holiday', 'Class'));

-- 6. Session academic_year on classes & active status on students
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS academic_year text NOT NULL DEFAULT '2026-27';

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 7. Revoke anonymous RPC execution of RLS helper functions
REVOKE EXECUTE ON FUNCTION public.get_my_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_my_school_id() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM anon;
