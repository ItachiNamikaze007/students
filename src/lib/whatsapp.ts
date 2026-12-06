import { getDemoStore } from "./demo-store";
import { formatDateIN } from "./utils";
import { WhatsAppAlertLog, WhatsAppProvider } from "@/types/database";
import { createAdminSupabaseClient } from "./supabase/admin";
import { isDemoMode } from "./supabase/config";

export interface WhatsAppAlertRequestItem {
  studentId: string;
  studentName: string;
  parentName: string;
  parentWhatsapp: string;
  classLabel: string;
  rollNo: number;
  attendancePct?: number;
}

/**
 * Normalizes Indian phone numbers to E.164 (`+91XXXXXXXXXX`).
 * Auto-prefixes `+91` for 10-digit mobile numbers.
 */
export function normalizeIndianPhone(rawPhone: string): {
  e164: string;
  waDigits: string;
} {
  const digits = rawPhone.replace(/\D/g, "");
  let tenDigit = digits;
  if (digits.length === 12 && digits.startsWith("91")) {
    tenDigit = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    tenDigit = digits.slice(1);
  } else if (digits.length > 10) {
    tenDigit = digits.slice(-10);
  }

  return {
    e164: `+91${tenDigit}`,
    waDigits: `91${tenDigit}`,
  };
}

export function buildWhatsAppAppFallbackUrl(
  rawPhone: string,
  message: string
): string {
  const { waDigits } = normalizeIndianPhone(rawPhone);
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
}

export function formatBilingualAbsentMessage(params: {
  parentName: string;
  studentName: string;
  classLabel: string;
  rollNo: number;
  date: string;
  schoolName: string;
  attendancePct?: number;
}): string {
  const formattedDate = formatDateIN(params.date);
  const pctText =
    params.attendancePct !== undefined
      ? ` Attendance: ${params.attendancePct}%${
          params.attendancePct < 75 ? " (Below 75% CBSE limit)" : ""
        }.`
      : "";

  const englishPart = `Dear ${params.parentName}, your ward ${params.studentName} (${params.classLabel}, Roll #${params.rollNo}) was marked ABSENT on ${formattedDate} at ${params.schoolName}.${pctText}`;
  const hindiPart = `प्रिय ${params.parentName}, आपका पाल्य ${params.studentName} (${params.classLabel}, रोल #${params.rollNo}) आज ${formattedDate} को विद्यालय में अनुपस्थित रहा। कृपया स्कूल पोर्टल पर अवकाश आवेदन भेजें।`;

  return `${englishPart}\n${hindiPart}`;
}

function resolveWhatsAppProvider(): WhatsAppProvider {
  const envVal = (process.env.WHATSAPP_PROVIDER || "demo").toLowerCase();
  if (envVal === "meta_cloud") return "meta_cloud";
  if (envVal === "aisensy") return "aisensy";
  return "demo";
}

async function sendSingleWhatsApp(params: {
  provider: WhatsAppProvider;
  schoolId: string;
  schoolName: string;
  date: string;
  item: WhatsAppAlertRequestItem;
}): Promise<WhatsAppAlertLog> {
  const { e164, waDigits } = normalizeIndianPhone(params.item.parentWhatsapp);
  const message = formatBilingualAbsentMessage({
    parentName: params.item.parentName,
    studentName: params.item.studentName,
    classLabel: params.item.classLabel,
    rollNo: params.item.rollNo,
    date: params.date,
    schoolName: params.schoolName,
    attendancePct: params.item.attendancePct,
  });
  const waFallbackUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    message
  )}`;
  const formattedDate = formatDateIN(params.date);

  let status: WhatsAppAlertLog["status"] = "simulated";
  let delivered = true;
  let receiptId = `rcpt_demo_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  let errorDetail: string | null = null;
  let effectiveProvider: WhatsAppProvider = params.provider;

  if (params.provider === "meta_cloud") {
    const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN;
    const templateName =
      process.env.META_WHATSAPP_TEMPLATE_NAME || "student_absent_alert";

    if (
      phoneNumberId &&
      accessToken &&
      !accessToken.includes("your_meta_access_token")
    ) {
      try {
        const res = await fetch(
          `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: waDigits,
              type: "template",
              template: {
                name: templateName,
                language: { code: "en_IN" },
                components: [
                  {
                    type: "body",
                    parameters: [
                      { type: "text", text: params.item.parentName },
                      { type: "text", text: params.item.studentName },
                      { type: "text", text: params.item.classLabel },
                      { type: "text", text: formattedDate },
                      { type: "text", text: params.schoolName },
                    ],
                  },
                ],
              },
            }),
          }
        );
        const json = (await res.json()) as {
          messages?: Array<{ id?: string }>;
          error?: { message?: string };
        };
        if (res.ok && json.messages?.[0]?.id) {
          status = "sent";
          delivered = true;
          receiptId = json.messages[0].id;
        } else {
          status = "failed";
          delivered = false;
          errorDetail = json.error?.message || `Meta HTTP ${res.status}`;
        }
      } catch (err) {
        status = "failed";
        delivered = false;
        errorDetail = err instanceof Error ? err.message : "Meta network error";
      }
    } else {
      effectiveProvider = "demo";
    }
  } else if (params.provider === "aisensy") {
    const apiKey =
      process.env.AISENSY_API_KEY || process.env.WHATSAPP_API_KEY;
    const apiUrl =
      process.env.WHATSAPP_API_URL ||
      "https://backend.aisensy.com/campaign/t1/api/v2";
    const campaignName =
      process.env.AISENSY_CAMPAIGN_NAME || "schoolpulse_absent_alert";

    if (
      apiKey &&
      !apiKey.includes("your_aisensy_api_key") &&
      !apiKey.includes("your_interakt")
    ) {
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey,
            campaignName,
            destination: e164,
            userName: params.item.parentName,
            templateParams: [
              params.item.parentName,
              params.item.studentName,
              params.item.classLabel,
              formattedDate,
              params.schoolName,
            ],
            message,
          }),
        });
        if (res.ok) {
          status = "sent";
          delivered = true;
          receiptId = `rcpt_aisensy_${Date.now().toString(36)}`;
        } else {
          status = "failed";
          delivered = false;
          errorDetail = `AiSensy HTTP ${res.status}`;
        }
      } catch (err) {
        status = "failed";
        delivered = false;
        errorDetail =
          err instanceof Error ? err.message : "AiSensy network error";
      }
    } else {
      effectiveProvider = "demo";
    }
  }

  return {
    id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    school_id: params.schoolId,
    student_id: params.item.studentId,
    student_name: params.item.studentName,
    parent_name: params.item.parentName,
    parent_whatsapp: e164,
    date: params.date,
    message,
    provider: effectiveProvider,
    receipt_id: receiptId,
    status,
    delivered,
    wa_fallback_url: waFallbackUrl,
    error_detail: errorDetail,
    created_at: new Date().toISOString(),
  };
}

export async function dispatchWhatsAppAlerts(params: {
  schoolId: string;
  schoolName: string;
  date: string;
  alerts: WhatsAppAlertRequestItem[];
}): Promise<WhatsAppAlertLog[]> {
  if (params.alerts.length === 0) return [];

  const store = getDemoStore();
  const provider = resolveWhatsAppProvider();

  const settled = await Promise.allSettled(
    params.alerts.map((item) =>
      sendSingleWhatsApp({
        provider,
        schoolId: params.schoolId,
        schoolName: params.schoolName,
        date: params.date,
        item,
      })
    )
  );

  const logs: WhatsAppAlertLog[] = [];
  const admin = !isDemoMode() ? createAdminSupabaseClient() : null;

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i];
    if (res.status === "fulfilled") {
      if (isDemoMode()) {
        store.whatsapp_logs.unshift(res.value);
      } else if (admin) {
        await admin.from("whatsapp_logs").insert({
          school_id: res.value.school_id,
          student_id: res.value.student_id,
          phone: res.value.parent_whatsapp,
          message: res.value.message,
          provider: res.value.provider,
          receipt_id: res.value.receipt_id,
          status: res.value.status,
          error_detail: res.value.error_detail,
        });
      }
      logs.push(res.value);
    } else {
      const item = params.alerts[i];
      const { e164 } = normalizeIndianPhone(item.parentWhatsapp);
      const msg = formatBilingualAbsentMessage({
        parentName: item.parentName,
        studentName: item.studentName,
        classLabel: item.classLabel,
        rollNo: item.rollNo,
        date: params.date,
        schoolName: params.schoolName,
        attendancePct: item.attendancePct,
      });
      const failedLog: WhatsAppAlertLog = {
        id: `wa-err-${Date.now()}-${i}`,
        school_id: params.schoolId,
        student_id: item.studentId,
        student_name: item.studentName,
        parent_name: item.parentName,
        parent_whatsapp: e164,
        date: params.date,
        message: msg,
        provider,
        receipt_id: `err_${Date.now().toString(36)}`,
        status: "failed",
        delivered: false,
        wa_fallback_url: buildWhatsAppAppFallbackUrl(item.parentWhatsapp, msg),
        error_detail: String(res.reason),
        created_at: new Date().toISOString(),
      };
      if (isDemoMode()) {
        store.whatsapp_logs.unshift(failedLog);
      } else if (admin) {
        await admin.from("whatsapp_logs").insert({
          school_id: failedLog.school_id,
          student_id: failedLog.student_id,
          phone: failedLog.parent_whatsapp,
          message: failedLog.message,
          provider: failedLog.provider,
          receipt_id: failedLog.receipt_id,
          status: failedLog.status,
          error_detail: failedLog.error_detail,
        });
      }
      logs.push(failedLog);
    }
  }

  return logs;
}
