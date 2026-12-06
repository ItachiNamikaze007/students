-- SchoolPulse AMS — Seed Data for "Delhi Public Model School, Gwalior"
-- Academic Session 2026–27

DO $$
DECLARE
  v_school_id uuid := '11111111-1111-4111-8111-111111111111';
  v_principal_id uuid := '22222222-2222-4222-8222-222222222201';
  v_teacher_id uuid := '22222222-2222-4222-8222-222222222202';
  v_parent_id uuid := '22222222-2222-4222-8222-222222222203';

  v_class_10a uuid := '33333333-3333-4333-8333-333333333301';
  v_class_10b uuid := '33333333-3333-4333-8333-333333333302';
  v_class_12a uuid := '33333333-3333-4333-8333-333333333303';

  v_subj_math uuid := '44444444-4444-4444-8444-444444444401';
  v_subj_sci  uuid := '44444444-4444-4444-8444-444444444402';
  v_subj_eng  uuid := '44444444-4444-4444-8444-444444444403';
  v_subj_sst  uuid := '44444444-4444-4444-8444-444444444404';
  v_subj_hin  uuid := '44444444-4444-4444-8444-444444444405';
  v_subj_cs   uuid := '44444444-4444-4444-8444-444444444406';

  v_student record;
  v_day int;
  v_log_date date;
  v_status text;
  v_roll int;
BEGIN
  -- 1. Seed School
  INSERT INTO public.schools (id, name, board, city, plan_tier, subscription_status, trial_ends_at)
  VALUES (
    v_school_id,
    'Delhi Public Model School, Gwalior',
    'CBSE',
    'Gwalior',
    'pro',
    'trialing',
    now() + interval '14 days'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Seed Auth Users for Demo Accounts (idempotent)
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES
    (v_principal_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'principal@dpmsgwalior.edu.in', '', now(), now(), now()),
    (v_teacher_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'anita.sharma@dpmsgwalior.edu.in', '', now(), now(), now()),
    (v_parent_id,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rajesh.verma@parent.dpms.in', '', now(), now(), now())
  ON CONFLICT (id) DO NOTHING;

  -- 3. Seed Profiles
  INSERT INTO public.profiles (id, school_id, role, full_name, phone, email)
  VALUES
    (v_principal_id, v_school_id, 'principal', 'Dr. Arvind Kulshreshtha', '+91 98260 11001', 'principal@dpmsgwalior.edu.in'),
    (v_teacher_id,   v_school_id, 'teacher',   'Mrs. Anita Sharma',       '+91 98260 22002', 'anita.sharma@dpmsgwalior.edu.in'),
    (v_parent_id,    v_school_id, 'parent',    'Mr. Rajesh Verma',        '+91 98260 33003', 'rajesh.verma@parent.dpms.in')
  ON CONFLICT (id) DO NOTHING;

  -- 4. Seed 3 Classes (Class 10-A, Class 10-B, Class 12-A)
  INSERT INTO public.classes (id, school_id, grade, section, class_teacher_id)
  VALUES
    (v_class_10a, v_school_id, 'Class 10', 'A', v_teacher_id),
    (v_class_10b, v_school_id, 'Class 10', 'B', v_teacher_id),
    (v_class_12a, v_school_id, 'Class 12', 'A', v_teacher_id)
  ON CONFLICT (id) DO NOTHING;

  -- 5. Seed 6 Subjects
  INSERT INTO public.subjects (id, school_id, class_id, name, code, teacher_name)
  VALUES
    (v_subj_math, v_school_id, v_class_10a, 'Mathematics (Standard)',   'MAT101', 'Mrs. Anita Sharma'),
    (v_subj_sci,  v_school_id, v_class_10a, 'Science & Lab',            'SCI102', 'Mr. Vivek Tiwari'),
    (v_subj_eng,  v_school_id, v_class_10a, 'English Communicative',    'ENG103', 'Ms. Priya Nair'),
    (v_subj_sst,  v_school_id, v_class_10a, 'Social Science',           'SST104', 'Mr. Deepak Joshi'),
    (v_subj_hin,  v_school_id, v_class_10a, 'Hindi Course-A',           'HIN105', 'Mrs. Sunita Dubey'),
    (v_subj_cs,   v_school_id, v_class_10a, 'Artificial Intelligence',  'AI106',  'Mr. Rohan Saxena')
  ON CONFLICT (id) DO NOTHING;

  -- 6. Seed 30 Students (10 per class)
  INSERT INTO public.students (id, school_id, class_id, roll_no, full_name, parent_name, parent_whatsapp, parent_user_id)
  VALUES
    -- Class 10-A (Roll 1-10)
    ('55555555-5555-4555-8555-555555550101', v_school_id, v_class_10a, 1,  'Aarav Verma',      'Mr. Rajesh Verma',     '+91 98260 33003', v_parent_id),
    ('55555555-5555-4555-8555-555555550102', v_school_id, v_class_10a, 2,  'Ananya Singh',     'Mrs. Kavita Singh',    '+91 98260 41002', NULL),
    ('55555555-5555-4555-8555-555555550103', v_school_id, v_class_10a, 3,  'Devansh Tomar',    'Mr. Surendra Tomar',   '+91 98260 41003', NULL),
    ('55555555-5555-4555-8555-555555550104', v_school_id, v_class_10a, 4,  'Ishita Agrawal',   'Mr. Pankaj Agrawal',   '+91 98260 41004', NULL),
    ('55555555-5555-4555-8555-555555550105', v_school_id, v_class_10a, 5,  'Kabir Chauhan',    'Mrs. Meena Chauhan',   '+91 98260 41005', NULL),
    ('55555555-5555-4555-8555-555555550106', v_school_id, v_class_10a, 6,  'Myra Shrivastava', 'Mr. Alok Shrivastava', '+91 98260 41006', NULL),
    ('55555555-5555-4555-8555-555555550107', v_school_id, v_class_10a, 7,  'Pranav Bhadoria',  'Mr. Harish Bhadoria',  '+91 98260 41007', NULL),
    ('55555555-5555-4555-8555-555555550108', v_school_id, v_class_10a, 8,  'Riya Kushwah',     'Mrs. Seema Kushwah',   '+91 98260 41008', NULL),
    ('55555555-5555-4555-8555-555555550109', v_school_id, v_class_10a, 9,  'Shaurya Bansal',   'Mr. Nitin Bansal',     '+91 98260 41009', NULL),
    ('55555555-5555-4555-8555-555555550110', v_school_id, v_class_10a, 10, 'Tanvi Jadon',      'Mr. Manoj Jadon',      '+91 98260 41010', NULL),

    -- Class 10-B (Roll 1-10)
    ('55555555-5555-4555-8555-555555550201', v_school_id, v_class_10b, 1,  'Aditya Mishra',    'Mr. Sanjay Mishra',    '+91 98260 42001', NULL),
    ('55555555-5555-4555-8555-555555550202', v_school_id, v_class_10b, 2,  'Bhavya Goyal',     'Mrs. Rekha Goyal',     '+91 98260 42002', NULL),
    ('55555555-5555-4555-8555-555555550203', v_school_id, v_class_10b, 3,  'Chirag Rathore',   'Mr. Vikram Rathore',   '+91 98260 42003', NULL),
    ('55555555-5555-4555-8555-555555550204', v_school_id, v_class_10b, 4,  'Diya Chaturvedi',  'Mr. Rakesh Chaturvedi','+91 98260 42004', NULL),
    ('55555555-5555-4555-8555-555555550205', v_school_id, v_class_10b, 5,  'Eshan Kulkarni',   'Mrs. Swati Kulkarni',  '+91 98260 42005', NULL),
    ('55555555-5555-4555-8555-555555550206', v_school_id, v_class_10b, 6,  'Fatima Khan',      'Mr. Imran Khan',       '+91 98260 42006', NULL),
    ('55555555-5555-4555-8555-555555550207', v_school_id, v_class_10b, 7,  'Gaurav Parmar',    'Mr. Ashok Parmar',     '+91 98260 42007', NULL),
    ('55555555-5555-4555-8555-555555550208', v_school_id, v_class_10b, 8,  'Harshita Garg',    'Mrs. Pooja Garg',      '+91 98260 42008', NULL),
    ('55555555-5555-4555-8555-555555550209', v_school_id, v_class_10b, 9,  'Ishan Dixit',      'Mr. Neeraj Dixit',     '+91 98260 42009', NULL),
    ('55555555-5555-4555-8555-555555550210', v_school_id, v_class_10b, 10, 'Jhanvi Patel',     'Mr. Ramesh Patel',     '+91 98260 42010', NULL),

    -- Class 12-A (Roll 1-10)
    ('55555555-5555-4555-8555-555555550301', v_school_id, v_class_12a, 1,  'Kartikeya Joshi',  'Mr. Sudhir Joshi',     '+91 98260 43001', NULL),
    ('55555555-5555-4555-8555-555555550302', v_school_id, v_class_12a, 2,  'Lavanya Sharma',   'Mrs. Nidhi Sharma',    '+91 98260 43002', NULL),
    ('55555555-5555-4555-8555-555555550303', v_school_id, v_class_12a, 3,  'Manan Gupta',      'Mr. Vivek Gupta',      '+91 98260 43003', NULL),
    ('55555555-5555-4555-8555-555555550304', v_school_id, v_class_12a, 4,  'Nandini Tiwari',   'Mr. Pradeep Tiwari',   '+91 98260 43004', NULL),
    ('55555555-5555-4555-8555-555555550305', v_school_id, v_class_12a, 5,  'Omkar Deshmukh',   'Mrs. Anjali Deshmukh', '+91 98260 43005', NULL),
    ('55555555-5555-4555-8555-555555550306', v_school_id, v_class_12a, 6,  'Palak Sengar',     'Mr. Jitendra Sengar',  '+91 98260 43006', NULL),
    ('55555555-5555-4555-8555-555555550307', v_school_id, v_class_12a, 7,  'Raghavendra Rao',  'Mr. Srinivas Rao',     '+91 98260 43007', NULL),
    ('55555555-5555-4555-8555-555555550308', v_school_id, v_class_12a, 8,  'Sanya Malhotra',   'Mrs. Kiran Malhotra',  '+91 98260 43008', NULL),
    ('55555555-5555-4555-8555-555555550309', v_school_id, v_class_12a, 9,  'Utkarsh Pandey',   'Mr. Manoj Pandey',     '+91 98260 43009', NULL),
    ('55555555-5555-4555-8555-555555550310', v_school_id, v_class_12a, 10, 'Vanshika Jain',    'Mr. Amit Jain',        '+91 98260 43010', NULL)
  ON CONFLICT (id) DO NOTHING;

  -- 7. Seed 30 Days of Historical Daily Attendance (skipping Sundays)
  -- Leaves today unmarked for Class 10-B & 12-A so 10 AM Pending Classes Alert shows active items
  FOR v_student IN SELECT id, class_id, roll_no FROM public.students WHERE school_id = v_school_id LOOP
    v_roll := v_student.roll_no;
    FOR v_day IN 1..30 LOOP
      v_log_date := current_date - v_day;
      IF EXTRACT(DOW FROM v_log_date) <> 0 THEN
        -- Make roll numbers 4 and 9 fall below 75% compliance for realistic defaulter tracking
        IF v_roll IN (4, 9) AND (v_day % 3 = 0) THEN
          v_status := 'absent';
        ELSIF v_roll = 7 AND (v_day % 5 = 0) THEN
          v_status := 'late';
        ELSIF (v_roll + v_day) % 13 = 0 THEN
          v_status := 'absent';
        ELSE
          v_status := 'present';
        END IF;

        INSERT INTO public.attendance_logs (school_id, class_id, student_id, subject_id, date, status, marked_by, whatsapp_sent)
        VALUES (
          v_school_id,
          v_student.class_id,
          v_student.id,
          NULL,
          v_log_date,
          v_status,
          v_teacher_id,
          (v_status = 'absent')
        )
        ON CONFLICT ON CONSTRAINT uq_attendance_student_date_subject DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  -- 8. Seed Active Notices
  INSERT INTO public.notices (id, school_id, title, category)
  VALUES
    ('66666666-6666-4666-8666-666666666601', v_school_id, 'NOTICE: Payment of Term-2 School Fees (2026–27 Session) due by 20th of this month', 'Fee'),
    ('66666666-6666-4666-8666-666666666602', v_school_id, 'Parent-Teacher Meeting (PTM) for Class 10 & 12 Attendance Review on Saturday, 10:00 AM', 'PTM'),
    ('66666666-6666-4666-8666-666666666603', v_school_id, 'CBSE Unit Test-II Timetable & 75% Mandatory Attendance Circular Published', 'Exam'),
    ('66666666-6666-4666-8666-666666666604', v_school_id, 'Winter Break & Republic Day Rehearsal Holiday Schedule Updated', 'Holiday')
  ON CONFLICT (id) DO NOTHING;

  -- 9. Seed Sample Leave Requests
  INSERT INTO public.leave_requests (id, school_id, student_id, from_date, to_date, reason, status)
  VALUES
    ('77777777-7777-4777-8777-777777777701', v_school_id, '55555555-5555-4555-8555-555555550101', current_date + 2, current_date + 3, 'Attending cousin sister wedding in Indore', 'pending'),
    ('77777777-7777-4777-8777-777777777702', v_school_id, '55555555-5555-4555-8555-555555550104', current_date - 4, current_date - 3, 'Viral fever & medical rest (Doctor note attached)', 'approved')
  ON CONFLICT (id) DO NOTHING;
END $$;
