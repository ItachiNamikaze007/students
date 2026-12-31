import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_PROFILES,
  DEMO_SCHOOL_ID,
  getDemoStore,
} from "@/lib/demo-store";
import {
  COOKIE_PROFILE_ID,
  COOKIE_ROLE,
  COOKIE_SCHOOL_ID,
  COOKIE_STUDENT_ID,
} from "@/lib/session";
import { isValidRole, ROLE_HOME_PATH } from "@/lib/rbac-config";
import { isAuthorizedSuperAdmin } from "@/lib/super-admin-config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";
import { UserRole } from "@/types/database";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role?: UserRole;
      identifier?: string;
      password?: string;
      isDemo?: boolean;
    };

    const role = body.role;
    if (!role || !isValidRole(role)) {
      return NextResponse.json(
        { error: "Invalid role selected." },
        { status: 400 }
      );
    }

    if (!isDemoMode()) {
      const supabase = await createServerSupabaseClient();
      const admin = createAdminSupabaseClient();
      if (!supabase || !admin) {
        return NextResponse.json(
          { error: "Supabase Auth is not configured." },
          { status: 500 }
        );
      }

      const rawIdentifier = body.identifier?.trim() || "";
      const password = body.password || "";
      if (!rawIdentifier || !password) {
        return NextResponse.json(
          { error: "ID/Email and password are required." },
          { status: 400 }
        );
      }

      let emailToSignIn = rawIdentifier;

      // Allow Student login via Admission ID (e.g. DPMS-10A-01) or Roll No
      if (role === "student" && !rawIdentifier.includes("@")) {
        const { data: stuRow } = await admin
          .from("students")
          .select("student_user_id, parent_user_id, admission_id")
          .ilike("admission_id", rawIdentifier)
          .limit(1)
          .maybeSingle();

        const targetUserId = stuRow?.student_user_id || stuRow?.parent_user_id;
        if (targetUserId) {
          const { data: stuProfile } = await admin
            .from("profiles")
            .select("email")
            .eq("id", targetUserId)
            .single();
          if (stuProfile?.email) {
            emailToSignIn = stuProfile.email;
          }
        }
      }

      // Allow Teacher login via Employee ID (e.g. TCH-101)
      if (role === "teacher" && !rawIdentifier.includes("@")) {
        const { data: tchProfile } = await admin
          .from("profiles")
          .select("email")
          .eq("role", "teacher")
          .ilike("employee_id", rawIdentifier)
          .limit(1)
          .maybeSingle();
        if (tchProfile?.email) {
          emailToSignIn = tchProfile.email;
        }
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToSignIn,
        password,
      });

      if (error || !data.user) {
        const msg = error?.message || "Invalid credentials.";
        if (msg.toLowerCase().includes("email not confirmed")) {
          return NextResponse.json(
            { error: "Please verify your email address before signing in." },
            { status: 403 }
          );
        }
        return NextResponse.json({ error: msg }, { status: 401 });
      }

      if (!data.user.email_confirmed_at) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Please verify your email address before signing in." },
          { status: 403 }
        );
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("role, school_id, is_active, must_change_password")
        .eq("id", data.user.id)
        .single();

      if (!profile) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "User profile not found." },
          { status: 403 }
        );
      }

      if (profile.is_active === false) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Account has been deactivated by Principal." },
          { status: 403 }
        );
      }

      const dbRole = profile.role === "parent" ? "student" : profile.role;
      if (dbRole !== role) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: `Account belongs to '${dbRole}', not '${role}'.` },
          { status: 403 }
        );
      }

      if (
        dbRole === "super_admin" &&
        !isAuthorizedSuperAdmin(data.user.email, dbRole)
      ) {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            error:
              "Forbidden: This email is not authorized for Super Admin access.",
          },
          { status: 403 }
        );
      }

      const requiresMfa = dbRole === "super_admin";
      const res = NextResponse.json({
        ok: true,
        role: dbRole,
        requiresMfa,
        mustChangePassword: Boolean(profile.must_change_password),
        redirectPath: requiresMfa
          ? "/super-admin/login"
          : profile.must_change_password
          ? "/change-password"
          : ROLE_HOME_PATH[role],
      });
      res.cookies.delete(COOKIE_ROLE);
      res.cookies.delete(COOKIE_SCHOOL_ID);
      res.cookies.delete(COOKIE_PROFILE_ID);
      res.cookies.delete(COOKIE_STUDENT_ID);
      res.cookies.delete("sp_mw_ctx");
      return res;
    }

    // Demo Mode Authentication
    const store = getDemoStore();
    let schoolId = DEMO_SCHOOL_ID;
    let profileId = DEMO_PROFILES[role].id;
    let studentId = "55555555-5555-4555-8555-555555550101";

    if (!body.isDemo && body.identifier) {
      const iden = body.identifier.trim().toLowerCase();
      if (role === "student") {
        const matchedStudent = store.students.find(
          (s) =>
            s.admission_id?.toLowerCase() === iden ||
            String(s.roll_no) === iden ||
            (iden.includes("@student") &&
              s.admission_id &&
              iden.startsWith(s.admission_id.toLowerCase())) ||
            (iden === "aarav.verma@student.dpms.in" && s.roll_no === 1)
        );
        if (!matchedStudent) {
          return NextResponse.json(
            {
              error:
                "Student Roll No / Admission ID not found.",
            },
            { status: 401 }
          );
        }
        if (
          matchedStudent.temp_password &&
          body.password &&
          body.password !== matchedStudent.temp_password
        ) {
          return NextResponse.json(
            { error: "Incorrect student password." },
            { status: 401 }
          );
        }
        studentId = matchedStudent.id;
        schoolId = matchedStudent.school_id;
      } else {
        const matchedProfile = store.profiles.find(
          (p) =>
            p.role === role &&
            (p.email.toLowerCase() === iden ||
              p.employee_id?.toLowerCase() === iden)
        );
        if (!matchedProfile) {
          return NextResponse.json(
            {
              error: `No ${role.replace("_", " ")} account matched '${body.identifier}'. Please check your credentials.`,
            },
            { status: 401 }
          );
        }
        if (matchedProfile.is_active === false) {
          return NextResponse.json(
            { error: "This account has been deactivated by the Principal." },
            { status: 403 }
          );
        }
        if (
          matchedProfile.temp_password &&
          body.password &&
          body.password !== matchedProfile.temp_password
        ) {
          return NextResponse.json(
            { error: "Incorrect password for this account." },
            { status: 401 }
          );
        }
        profileId = matchedProfile.id;
        schoolId = matchedProfile.school_id;
      }
    }

    const school =
      store.schools.find((s) => s.id === schoolId) || store.schools[0];

    const res = NextResponse.json({
      ok: true,
      role,
      redirectPath: ROLE_HOME_PATH[role],
    });

    const cookieOpts = {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax" as const,
    };

    res.cookies.set(COOKIE_ROLE, role, cookieOpts);
    res.cookies.set(COOKIE_SCHOOL_ID, school.id, cookieOpts);
    res.cookies.set(COOKIE_PROFILE_ID, profileId, cookieOpts);
    if (role === "student") {
      res.cookies.set(COOKIE_STUDENT_ID, studentId, cookieOpts);
    }
    res.cookies.set("sp_sub_status", school.subscription_status, cookieOpts);
    res.cookies.set("sp_trial_ends_at", school.trial_ends_at, cookieOpts);

    return res;
  } catch {
    return NextResponse.json(
      { error: "Authentication failed." },
      { status: 500 }
    );
  }
}
