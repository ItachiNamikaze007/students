import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { searchParams, origin } = req.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const nextRaw = searchParams.get("next");
  const safeNext =
    nextRaw && nextRaw.startsWith("/") && !nextRaw.startsWith("//")
      ? nextRaw
      : null;

  const type = searchParams.get("type") as
    | "signup"
    | "invite"
    | "magiclink"
    | "recovery"
    | "email_change"
    | "email"
    | null;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  let verified = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    verified = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    verified = !error;
  }

  if (!verified) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  // Keep session signed in for password recovery redirect (/change-password)
  if (safeNext === "/change-password" || type === "recovery") {
    const target = safeNext || "/change-password";
    const sep = target.includes("?") ? "&" : "?";
    const res = NextResponse.redirect(`${origin}${target}${sep}recovery=1`);
    res.cookies.delete("sp_mw_ctx");
    return res;
  }

  // Sign out temporary exchange session so newly verified users sign in cleanly under their role tab
  await supabase.auth.signOut();

  const res = NextResponse.redirect(`${origin}/login?verified=1`);
  res.cookies.delete("sp_mw_ctx");
  return res;
}
