import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "SchoolPulse AMS — Multi-Tenant K-12 Attendance & Parent Portal",
  description:
    "30-Second Attendance Grid, instant Parent WhatsApp Absence Alerts, 75% CBSE/ICSE Compliance Tracking, and Principal Control Center for Indian K-12 Schools.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="font-sans min-h-screen overflow-x-hidden">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
