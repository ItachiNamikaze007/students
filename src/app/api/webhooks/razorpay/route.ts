import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { updateSubscriptionInDemoStore } from "@/lib/demo-store";
import { PlanTier, SubscriptionStatus } from "@/types/database";

interface RazorpayWebhookBody {
  event: string;
  payload?: {
    subscription?: {
      entity?: {
        id: string;
        status: string;
        notes?: {
          school_id?: string;
          plan_tier?: PlanTier;
        };
      };
    };
  };
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (
      webhookSecret &&
      !webhookSecret.includes("your_webhook") &&
      signature
    ) {
      const expectedSignature = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

      if (expectedSignature !== signature) {
        return NextResponse.json(
          { error: "Invalid Razorpay webhook signature." },
          { status: 401 }
        );
      }
    }

    const payload = JSON.parse(rawBody) as RazorpayWebhookBody;
    const subEntity = payload.payload?.subscription?.entity;
    const schoolId = subEntity?.notes?.school_id;
    const planTier = subEntity?.notes?.plan_tier;

    let nextStatus: SubscriptionStatus | null = null;
    if (
      payload.event === "subscription.activated" ||
      payload.event === "subscription.charged"
    ) {
      nextStatus = "active";
    } else if (
      payload.event === "subscription.halted" ||
      payload.event === "subscription.cancelled" ||
      payload.event === "subscription.expired"
    ) {
      nextStatus = "expired";
    }

    if (schoolId && nextStatus) {
      updateSubscriptionInDemoStore({
        schoolId,
        planTier,
        status: nextStatus,
        razorpaySubId: subEntity?.id,
      });
    }

    return NextResponse.json({
      received: true,
      event: payload.event,
      updatedStatus: nextStatus,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid webhook payload." },
      { status: 400 }
    );
  }
}
