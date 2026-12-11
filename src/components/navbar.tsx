"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Award,
  Bell,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CheckSquare,
  CreditCard,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";
import { Profile, School, UserRole } from "@/types/database";
import { ROLE_HOME_PATH } from "@/lib/rbac-config";

interface NavbarProps {
  school: School;
  user: Profile;
}

function UnauthorizedBanner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);

  const isUnauthorized = searchParams.get("unauthorized") === "1";

  useEffect(() => {
    setDismissed(false);
  }, [isUnauthorized, pathname]);

  if (!isUnauthorized || dismissed) return null;

  return (
    <div
      role="alert"
      data-testid="unauthorized-toast"
      className="border-t border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs text-rose-700 dark:text-rose-200"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
          <span>
            Access Denied (403 RBAC Guard): Your role does not have permission to
            open that URL. Redirected to your authorized portal.
          </span>
        </div>
        <button
          type="button"
          aria-label="Dismiss unauthorized alert"
          onClick={() => {
            setDismissed(true);
            router.replace(pathname);
          }}
          className="rounded p-1 hover:bg-rose-500/20"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

const ROLE_NAV_LINKS: Record<
  UserRole,
  Array<{ label: string; href: string; icon: typeof LayoutDashboard }>
> = {
  super_admin: [
    { label: "Schools & Revenue", href: "/super-admin", icon: Building2 },
  ],
  principal: [
    { label: "Overview", href: "/principal", icon: LayoutDashboard },
    { label: "Teachers", href: "/principal/teachers", icon: UserCheck },
    { label: "Students", href: "/principal/students", icon: Users },
    { label: "Academics", href: "/principal/academics", icon: Award },
    { label: "Fees", href: "/principal/fees", icon: IndianRupee },
    { label: "Billing", href: "/principal/billing", icon: CreditCard },
  ],
  teacher: [
    { label: "Attendance", href: "/teacher/attendance", icon: CheckSquare },
    { label: "Leaves", href: "/teacher/leaves", icon: CalendarCheck2 },
    { label: "Term Marks", href: "/teacher/marks", icon: BookOpenCheck },
    { label: "My Students", href: "/teacher/students", icon: Users },
    { label: "Notices", href: "/teacher/notices", icon: Bell },
  ],
  student: [
    { label: "My Portal", href: "/student", icon: GraduationCap },
  ],
};

export function Navbar({ school, user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const homeHref = ROLE_HOME_PATH[user.role];
  const navLinks = ROLE_NAV_LINKS[user.role] || [];

  async function handleLogout() {
    await fetch("/api/demo/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logout: true }),
    });
    router.push(user.role === "super_admin" ? "/super-admin/login" : "/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand + Role-Isolated Links */}
        <div className="flex items-center gap-4 min-w-0">
          <Link href={homeHref} className="flex items-center gap-2.5 min-w-0 group">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm group-hover:bg-emerald-500 transition-colors">
              <Activity className="h-5 w-5" />
            </div>
            <div className="leading-tight min-w-0">
              <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white">
                SchoolPulse <span className="text-emerald-500">AMS</span>
              </span>
              <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                {user.role === "super_admin" ? "Platform Control" : school.name}
              </p>
            </div>
          </Link>

          <nav
            aria-label="Portal Navigation"
            className="hidden lg:flex items-center gap-1 pl-3 border-l border-slate-200 dark:border-slate-800"
          >
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/principal" &&
                  item.href !== "/super-admin" &&
                  item.href !== "/student" &&
                  pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap",
                    isActive
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Session Pill, Theme Toggle, Role Profile, Logout */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
            <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>2026–27</span>
          </div>

          <ThemeToggle />

          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-1">
            <div className="leading-tight">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[130px] truncate">
                {user.full_name}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-bold">
                {user.role.replace("_", " ")}
              </p>
            </div>
            {user.role !== "super_admin" && (
              <Badge
                variant={
                  school.subscription_status === "active"
                    ? "success"
                    : school.subscription_status === "trialing"
                    ? "info"
                    : "danger"
                }
                className="hidden xl:inline-flex"
              >
                {school.plan_tier.toUpperCase()}
              </Badge>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Logout"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>

          {navLinks.length > 1 && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Unauthorized Redirect Toast */}
      <Suspense fallback={null}>
        <UnauthorizedBanner />
      </Suspense>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && navLinks.length > 1 && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium",
                  isActive
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
