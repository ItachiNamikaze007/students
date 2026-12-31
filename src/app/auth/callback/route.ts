import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { searchParams, origin } = req.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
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
    return NextResponse.redirect(
      `${origin}/login?error=verification_failed`
    );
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
    return NextResponse.redirect(
      `${origin}/login?error=verification_failed`
    );
  }

  // Sign out temporary exchange session so user signs in cleanly under their selected role tab
  await supabase.auth.signOut();

  const res = NextResponse.redirect(`${origin}/login?verified=1`);
  res.cookies.delete("sp_mw_ctx");
  return res;
}
