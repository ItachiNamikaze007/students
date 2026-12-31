import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  DEMO_PROFILES,
  DEMO_SCHOOL_ID,
  getDemoStore,
  getSchoolOrDefault,
} from "./demo-store";
import { createServerSupabaseClient } from "./supabase/server";
import { createAdminSupabaseClient } from "./supabase/admin";
import { isDemoMode, isSupabaseConfigured } from "./supabase/config";
import { isAuthorizedSuperAdmin } from "./super-admin-config";
import { Profile, School, UserRole } from "@/types/database";
import { getTodayISO } from "./utils";

export interface SessionContext {
  mode: "supabase" | "demo";
  user: Profile;
  school: School;
  activeStudentId: string;
}

export const COOKIE_ROLE = "sp_demo_role";
export const COOKIE_SCHOOL_ID = "sp_school_id";
export const COOKIE_STUDENT_ID = "sp_demo_student_id";
export const COOKIE_PROFILE_ID = "sp_demo_profile_id";

function normalizeRole(raw: string | undefined): UserRole | null {
  if (!raw) return null;
  if (raw === "parent") return "student";
  if (["super_admin", "principal", "teacher", "student"].includes(raw)) {
    return raw as UserRole;
  }
  return null;
}

export const getOptionalSessionContext = cache(async (): Promise<SessionContext | null> => {
  const cookieStore = await cookies();
  const roleCookie = normalizeRole(cookieStore.get(COOKIE_ROLE)?.value);
  const schoolCookie = cookieStore.get(COOKIE_SCHOOL_ID)?.value;
  const studentCookie = cookieStore.get(COOKIE_STUDENT_ID)?.value;
  const profileIdCookie = cookieStore.get(COOKIE_PROFILE_ID)?.value;

  const supabase = await createServerSupabaseClient();
  if (supabase && (!isDemoMode() || (!roleCookie && isSupabaseConfigured()))) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && user.email_confirmed_at) {
      const admin = createAdminSupabaseClient() || supabase;
      const { data: profile } = await admin
        .from("profiles")
        .select(
          "id, school_id, role, full_name, phone, email, employee_id, is_active, must_change_password, school:schools(id, name, board, city, plan_tier, subscription_status, trial_ends_at, razorpay_sub_id, created_at)"
        )
        .eq("id", user.id)
        .single();
      if (profile && profile.is_active !== false) {
        const normalized = normalizeRole(profile.role) || "student";
        if (
          normalized === "super_admin" &&
          !isAuthorizedSuperAdmin(user.email, normalized)
        ) {
          return null;
        }
        const schoolRaw = Array.isArray(profile.school)
          ? profile.school[0]
          : profile.school;
        if (schoolRaw) {
          let resolvedProfile: Profile = {
            id: profile.id,
            school_id: profile.school_id,
            role: normalized,
            full_name: profile.full_name,
            phone: profile.phone,
            email: profile.email,
            employee_id: profile.employee_id,
            is_active: profile.is_active,
            must_change_password: Boolean(profile.must_change_password),
          };
          let resolvedStudentId =
            studentCookie || "55555555-5555-4555-8555-555555550101";

          if (normalized === "teacher") {
            const today = getTodayISO();
            const [clsRes, tcaRes, subRes, subjRes] = await Promise.all([
              admin
                .from("classes")
                .select("id")
                .eq("school_id", profile.school_id)
                .eq("class_teacher_id", user.id),
              admin
                .from("teacher_class_assignments")
                .select("class_id")
                .eq("school_id", profile.school_id)
                .eq("teacher_id", user.id),
              admin
                .from("substitute_assignments")
                .select("class_id")
                .eq("school_id", profile.school_id)
                .eq("substitute_teacher_id", user.id)
                .eq("date", today),
              admin
                .from("subjects")
                .select("id")
                .eq("school_id", profile.school_id)
                .eq("teacher_id", user.id),
            ]);
            const classIds = new Set<string>([
              ...(clsRes.data || []).map((r: { id: string }) => r.id),
              ...(tcaRes.data || []).map((r: { class_id: string }) => r.class_id),
              ...(subRes.data || []).map((r: { class_id: string }) => r.class_id),
            ]);
            resolvedProfile = {
              ...resolvedProfile,
              assigned_class_ids: Array.from(classIds),
              assigned_subject_ids: (subjRes.data || []).map(
                (r: { id: string }) => r.id
              ),
            };
          } else if (normalized === "student") {
            const { data: stu } = await admin
              .from("students")
              .select("id")
              .eq("school_id", profile.school_id)
              .or(`student_user_id.eq.${user.id},parent_user_id.eq.${user.id}`)
              .limit(1)
              .maybeSingle();
            if (stu?.id) {
              resolvedStudentId = stu.id;
            }
          }

          return {
            mode: "supabase",
            user: resolvedProfile,
            school: schoolRaw as School,
            activeStudentId: resolvedStudentId,
          };
        }
      }
    }
  }

  if (!isDemoMode()) {
    return null;
  }

  if (!roleCookie) {
    return null;
  }

  const store = getDemoStore();
  const school = getSchoolOrDefault(schoolCookie || DEMO_SCHOOL_ID);

  const matchedById = profileIdCookie
    ? store.profiles.find(
        (p) => p.id === profileIdCookie && p.role === roleCookie
      )
    : undefined;

  let matchedProfile =
    matchedById ||
    store.profiles.find((p) => p.school_id === school.id && p.role === roleCookie) || {
      ...DEMO_PROFILES[roleCookie],
      school_id: school.id,
    };

  if (roleCookie === "teacher") {
    const today = getTodayISO();
    const proxyClassIds = store.substitute_assignments
      .filter(
        (sa) =>
          sa.school_id === school.id &&
          sa.substitute_teacher_id === matchedProfile.id &&
          sa.date === today
      )
      .map((sa) => sa.class_id);
    if (proxyClassIds.length > 0) {
      matchedProfile = {
        ...matchedProfile,
        assigned_class_ids: Array.from(
          new Set([
            ...(matchedProfile.assigned_class_ids || []),
            ...proxyClassIds,
          ])
        ),
      };
    }
  }

  const schoolStudents = store.students.filter((s) => s.school_id === school.id);
  const activeStudent =
    (studentCookie && schoolStudents.find((s) => s.id === studentCookie)) ||
    schoolStudents[0];
  const activeStudentId =
    activeStudent?.id || "55555555-5555-4555-8555-555555550101";

  if (roleCookie === "student" && activeStudent) {
    matchedProfile = {
      ...matchedProfile,
      full_name: activeStudent.full_name,
      phone: activeStudent.parent_whatsapp,
    };
  }

  return {
    mode: "demo",
    user: matchedProfile,
    school,
    activeStudentId,
  };
});

export async function getSessionContext(): Promise<SessionContext> {
  const session = await getOptionalSessionContext();
  if (!session) {
    redirect("/login");
  }
  return session;
}
