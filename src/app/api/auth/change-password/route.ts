import { NextRequest, NextResponse } from "next/server";
import { getOptionalSessionContext } from "@/lib/session";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/demo-store";

export async function POST(req: NextRequest) {
  const session = await getOptionalSessionContext();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized: Please sign in first." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      newPassword?: string;
      confirmPassword?: string;
    };

    const newPassword = body.newPassword || "";
    const confirmPassword = body.confirmPassword;

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      const store = getDemoStore();
      const prof = store.profiles.find((p) => p.id === session.user.id);
      if (prof) {
        prof.temp_password = newPassword;
        prof.must_change_password = false;
      }
      const res = NextResponse.json({
        ok: true,
        redirectPath: ROLE_HOME_PATH[session.user.role],
      });
      res.cookies.delete("sp_mw_ctx");
      return res;
    }

    const admin = createAdminSupabaseClient();
    const supabase = await createServerSupabaseClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client unavailable." },
        { status: 500 }
      );
    }

    // Update password on the active user session first so GoTrue does not invalidate current session cookies
    let authErr: { message?: string } | null = null;
    if (supabase) {
      const { error: userUpdateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (userUpdateErr) {
        authErr = userUpdateErr;
      }
    } else {
      const { error: adminUpdateErr } = await admin.auth.admin.updateUserById(
        session.user.id,
        { password: newPassword }
      );
      if (adminUpdateErr) {
        authErr = adminUpdateErr;
      }
    }

    if (authErr) {
      return NextResponse.json(
        { error: authErr.message || "Failed to update password." },
        { status: 500 }
      );
    }

    const { error: profErr } = await admin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", session.user.id);

    if (profErr) {
      return NextResponse.json(
        { error: profErr.message || "Failed to clear password-change flag." },
        { status: 500 }
      );
    }

    // Re-establish fresh session cookies so middleware immediately accepts the next navigation
    if (supabase) {
      await supabase.auth
        .signInWithPassword({
          email: session.user.email,
          password: newPassword,
        })
        .catch(() => {});
    }

    const res = NextResponse.json({
      ok: true,
      redirectPath: ROLE_HOME_PATH[session.user.role],
    });
    res.cookies.delete("sp_mw_ctx");
    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to change password." },
      { status: 500 }
    );
  }
}
