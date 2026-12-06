# SchoolPulse AMS — Project Standards & Architecture Rules

## 1. Tech Stack
- **Framework:** Next.js 15 (App Router) with React 19 / TypeScript (`strict: true` in `tsconfig.json`)
- **Styling & UI:** Tailwind CSS v4 (or v3), Shadcn UI primitives (Radix / CVA / `clsx` / `tailwind-merge`), Lucide React icons
- **Backend & Auth:** Supabase (`@supabase/ssr`, `@supabase/supabase-js`) with PostgreSQL Row-Level Security (RLS)
- **Payments:** Razorpay Subscriptions API (INR `₹`)
- **PDF & CSV:** Client-side printable/downloadable Attendance Card PDF & CSV import/export

## 2. Multi-Tenancy & Security
- **Strict Tenant Isolation:** Every domain table (`profiles`, `classes`, `students`, `subjects`, `attendance_logs`, `leave_requests`, `notices`) MUST include `school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE`.
- **Row-Level Security:** RLS MUST be enabled on all tables. Policies must scope read/write access by `auth.uid()`'s `school_id` and role (`super_admin`, `principal`, `teacher`, `parent`).
- **Demo Mode:** Supports instant preview of Principal, Teacher, and Parent roles via signed/cookie-backed demo context and local/in-memory fallback when Supabase environment variables are not configured, while using real Supabase queries whenever configured.
- **Subscription Gate:** `src/middleware.ts` checks `schools.subscription_status` (`trialing`, `active`, `expired`) and `trial_ends_at`. Expired tenants are redirected to `/dashboard/billing` while `super_admin` retains full access.

## 3. Design System
- **Dark-Mode First:** Default dark theme (`bg-slate-950` canvas, `bg-slate-900` cards, `border-slate-800`, crisp emerald/rose/amber status pills, animated progress bars) with a working Light Mode toggle (`class` strategy via `next-themes` / custom theme provider) persisted across routes.
- **Responsive & Accessible:** Mobile-first grid layouts, sticky action bars with safe spacing, keyboard accessible controls, zero horizontal overflow.

## 4. Indian K-12 Localization
- **Currency:** INR (`₹`) formatted in Indian numbering (`₹1,499/mo`, `₹3,499/mo`, `₹6,999/mo`).
- **Academic Session:** `2026–27` active session context across navigation and reports.
- **Structure:** Classes `Class 1` to `Class 12` with Sections `A`, `B`, `C`, integer Roll Numbers (`roll_no`), CBSE/ICSE/State boards.
- **Compliance Rule:** **75% minimum attendance** threshold (`>= 75%` Good Standing in Emerald, `< 75%` At Risk / Shortage Defaulter in Rose).
