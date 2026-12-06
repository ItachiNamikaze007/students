-- SchoolPulse AMS — 003 Upgrades: Student Fees, Class Monitors, Class Notices, Syllabus & 3-Term Marks
-- PostgreSQL 15+ (Supabase)

-- 1. Update marks exam_name constraint to the 3 official school terms
ALTER TABLE public.marks DROP CONSTRAINT IF EXISTS marks_exam_name_check;
ALTER TABLE public.marks
  ADD CONSTRAINT marks_exam_name_check
  CHECK (exam_name IN ('1st Term', '2nd Term (Half-Yearly)', '3rd Term (Final Exam)'));

-- 2. Extend notices for class-scoped teacher notices
ALTER TABLE public.notices
  ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS posted_by_name text,
  ADD COLUMN IF NOT EXISTS posted_by_role text DEFAULT 'principal';

-- 3. Class Monitors table
CREATE TABLE IF NOT EXISTS public.class_monitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  monitor_role text NOT NULL CHECK (monitor_role IN ('Head Monitor', 'Boy Monitor', 'Girl Monitor')),
  appointed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, monitor_role)
);

-- 4. Student Fees table
CREATE TABLE IF NOT EXISTS public.student_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  term_name text NOT NULL,
  total_fee numeric(10,2) NOT NULL CHECK (total_fee >= 0),
  paid_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount numeric(10,2) GENERATED ALWAYS AS (GREATEST(total_fee - paid_amount, 0)) STORED,
  due_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('paid', 'partial', 'pending')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_fees_school ON public.student_fees(school_id, status);
CREATE INDEX IF NOT EXISTS idx_class_monitors_school ON public.class_monitors(school_id, class_id);

-- 5. Syllabus & Study Material tables for Student Subject Drill-Down
CREATE TABLE IF NOT EXISTS public.subject_syllabus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_no int NOT NULL,
  title text NOT NULL,
  topics text[] NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK (status IN ('Completed', 'In Progress', 'Upcoming'))
);

CREATE TABLE IF NOT EXISTS public.subject_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Notes', 'Homework', 'Test Schedule')),
  due_date date,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Enable RLS
ALTER TABLE public.class_monitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_syllabus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "class_monitors_select_school" ON public.class_monitors
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "class_monitors_manage_principal" ON public.class_monitors
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "student_fees_select_scoped" ON public.student_fees
  FOR SELECT USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
    OR (
      school_id = public.get_my_school_id()
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.id = student_fees.student_id
          AND (s.student_user_id = auth.uid() OR s.parent_user_id = auth.uid())
      )
    )
  );

CREATE POLICY "student_fees_manage_principal" ON public.student_fees
  FOR ALL USING (
    public.is_super_admin()
    OR (school_id = public.get_my_school_id() AND public.get_my_role() = 'principal')
  );

CREATE POLICY "subject_syllabus_select_school" ON public.subject_syllabus
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());

CREATE POLICY "subject_materials_select_school" ON public.subject_materials
  FOR SELECT USING (school_id = public.get_my_school_id() OR public.is_super_admin());
