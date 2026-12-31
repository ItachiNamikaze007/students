import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      identifier?: string;
      role?: "student" | "teacher" | "principal" | "super_admin";
    };
    const rawIdentifier = body.identifier?.trim() || "";
    if (!rawIdentifier) {
      return NextResponse.json(
        { error: "Please enter your registered email address or Login ID." },
        { status: 400 }
      );
    }

    if (isDemoMode()) {
      return NextResponse.json({
        ok: true,
        message:
          "Password reset instructions sent (Demo mode). Use your demo login or ask your Principal to reset your password.",
      });
    }

    const supabase = await createServerSupabaseClient();
    const admin = createAdminSupabaseClient();
    if (!supabase || !admin) {
      return NextResponse.json(
        { error: "Supabase Auth is not configured." },
        { status: 500 }
      );
    }

    let emailToSend = rawIdentifier;
    if (!rawIdentifier.includes("@")) {
      if (body.role === "student") {
        const { data: stu } = await admin
          .from("students")
          .select("student_user_id, parent_user_id")
          .ilike("admission_id", rawIdentifier)
          .limit(1)
          .maybeSingle();
        const uid = stu?.student_user_id || stu?.parent_user_id;
        if (uid) {
          const { data: prof } = await admin
            .from("profiles")
            .select("email")
            .eq("id", uid)
            .maybeSingle();
          if (prof?.email) emailToSend = prof.email;
        }
      } else if (body.role === "teacher") {
        const { data: prof } = await admin
          .from("profiles")
          .select("email")
          .ilike("employee_id", rawIdentifier)
          .limit(1)
          .maybeSingle();
        if (prof?.email) emailToSend = prof.email;
      }
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      req.nextUrl.origin ||
      "https://schoolpulse-ams.vercel.app";

    await supabase.auth.resetPasswordForEmail(emailToSend, {
      redirectTo: `${origin}/auth/callback?next=/change-password`,
    });

    // Always return generic success message to prevent email enumeration
    return NextResponse.json({
      ok: true,
      message:
        "If an account matches that email/ID, a password reset link has been sent to your email address.",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to initiate password reset." },
      { status: 500 }
    );
  }
}
