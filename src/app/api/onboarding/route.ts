import { NextRequest, NextResponse } from "next/server";
import { createTrialSchoolInDemoStore } from "@/lib/demo-store";
import { COOKIE_ROLE, COOKIE_SCHOOL_ID } from "@/lib/session";
import { BoardType } from "@/types/database";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      schoolName?: string;
      board?: BoardType;
      city?: string;
      principalName?: string;
      email?: string;
      phone?: string;
    };

    if (!body.schoolName || !body.city || !body.principalName || !body.email) {
      return NextResponse.json(
        { error: "School name, city, principal name, and email are required." },
        { status: 400 }
      );
    }

    const board: BoardType =
      body.board && ["CBSE", "ICSE", "State"].includes(body.board)
        ? body.board
        : "CBSE";

    const { school, principal } = createTrialSchoolInDemoStore({
      schoolName: body.schoolName,
      board,
      city: body.city,
      principalName: body.principalName,
      email: body.email,
      phone: body.phone || "+91 98000 00000",
    });

    const res = NextResponse.json({ ok: true, school, principal }, { status: 201 });
    const cookieOpts = { path: "/", maxAge: 60 * 60 * 24 * 14, sameSite: "lax" as const };
    res.cookies.set(COOKIE_SCHOOL_ID, school.id, cookieOpts);
    res.cookies.set(COOKIE_ROLE, "principal", cookieOpts);
    res.cookies.set("sp_sub_status", school.subscription_status, cookieOpts);
    res.cookies.set("sp_trial_ends_at", school.trial_ends_at, cookieOpts);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to create 14-day free trial school." },
      { status: 500 }
    );
  }
}
