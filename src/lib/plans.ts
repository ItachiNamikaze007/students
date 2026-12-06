import { PlanTier } from "@/types/database";

export interface PricingPlan {
  id: Exclude<PlanTier, "trial">;
  name: string;
  priceINR: number;
  maxStudents: number | null;
  tagline: string;
  badge?: string;
  whatsappAlerts: boolean;
  features: string[];
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "starter",
    name: "Starter",
    priceINR: 1499,
    maxStudents: 300,
    tagline: "For primary & growing K-12 schools digitizing roll-call",
    whatsappAlerts: false,
    features: [
      "Up to 300 students",
      "30-Second Class Teacher Attendance Grid",
      "Parent & Student Portal (75% Compliance)",
      "Online Leave Requests & Notices",
      "CSV Student Import & Defaulter Export",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceINR: 3499,
    maxStudents: 1500,
    tagline: "Complete automated parent WhatsApp alerts & Principal command",
    badge: "Most Popular",
    whatsappAlerts: true,
    features: [
      "Up to 1,500 students",
      "Instant Parent WhatsApp Absence Alerts (Interakt / AiSensy)",
      "10 AM Pending Classes Principal Alert",
      "Subject-Wise & Daily Homeroom Tracking",
      "Downloadable PDF Attendance Cards",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    priceINR: 6999,
    maxStudents: null,
    tagline: "For multi-branch CBSE / ICSE school chains & trusts",
    whatsappAlerts: true,
    features: [
      "Unlimited students & sections",
      "Multi-campus Principal & Trust Oversight",
      "Dedicated WhatsApp Business Sender ID",
      "Priority SLA & Custom CBSE/ICSE Reports",
      "Biometric / RFID Webhook Ready",
    ],
  },
];
