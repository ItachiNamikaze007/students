-- SchoolPulse AMS — 005 Forced First-Login Password Change
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
