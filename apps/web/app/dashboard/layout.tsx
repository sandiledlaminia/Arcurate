"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import {
  Briefcase,
  Calendar,
  ChartColumn,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plane,
  Settings,
  UserCog,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { HierarchySquare3 } from "iconsax-react";
import { can, type Permission, type Role } from "@/domain/permissions/permissions";
import { guidesFor } from "@/domain/tips/tips";
import { ApiError, errorMessage } from "@/lib/api";
import { auth } from "@/lib/firebase";
import { APP_NAME } from "@/lib/config";
import { Avatar, buttonSecondary } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import Tips from "@/components/Tips";
import TrainingBanner from "@/components/TrainingBanner";
import ScreenLoading from "@/components/ScreenLoading";
import LeaveRequestNotification from "@/components/LeaveRequestNotification";
import { useSession } from "@/components/Providers";
import { useMe } from "@/hooks/useApi";
import { useCompanyAppearance } from "@/hooks/useCompanyAppearance";
import { useLeaveNotifications } from "@/hooks/useLeaveNotifications";
import { NotificationContext } from "@/components/NotificationContext";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission; // leave out to show it to everyone in the dashboard
  soon?: true; // not built yet
};

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "People",
    items: [
      { href: "/dashboard/employees", label: "Employees", icon: Users },
      { href: "/dashboard/leave", label: "Leave", icon: Plane, permission: "leave.read" },
      { href: "/dashboard/attendance", label: "Attendance", icon: Clock, permission: "attendance.read" },
      { href: "/dashboard/recruitment", label: "Recruitment", icon: Briefcase, soon: true },
      { href: "/dashboard/performance", label: "Performance", icon: ChartColumn, soon: true },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/documents", label: "Documents", icon: FileText, soon: true },
      { href: "/dashboard/payroll", label: "Payroll", icon: Wallet, permission: "payroll.preview" },
    ],
  },
  {
    label: "Company",
    items: [
      { href: "/dashboard/calendar", label: "Calendar", icon: Calendar },
      { href: "/dashboard/team", label: "Team", icon: UserCog, permission: "team.read" },
    ],
  },
];

// Sits at the bottom, with the company name and "Log out".
function SettingsLink({ onNavigate }: { onNavigate: () => void }) {
  const active = usePathname().startsWith("/dashboard/settings");
  return (
    <Link
      href="/dashboard/settings"
      data-tip="nav:/dashboard/settings"
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={`ui-nav-link mb-1 flex items-center gap-3 pl-5 pr-4 py-2 text-sm ${active ? "ui-nav-selected" : "text-muted hover-tint"}`}
    >
      <Settings size={18} strokeWidth={active ? 2.5 : 2} />
      Settings
    </Link>
  );
}

// The navigation links. These and SettingsLink are the only parts that need the
// current address, so they get wrapped in <Suspense> below.
function NavLinks({ role, onNavigate, waitingCount }: { role: Role; onNavigate: () => void; waitingCount: number | null }) {
  const pathname = usePathname();

  // The "/dashboard" link should only light up on that exact page.
  // The others light up for their own page and any page beneath them.
  function isActive(href: string) {
    return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
  }

  return (
    <nav
      aria-label="Main navigation"
      className="flex flex-1 flex-col gap-5 overflow-y-auto"
    >
      {navGroups.map(({ label: groupLabel, items }) => (
        <section key={groupLabel}>
          <h2 className="mb-1 px-4 text-xs font-medium uppercase tracking-wider text-muted">
            {groupLabel}
          </h2>
          <div className="flex flex-col gap-1">
            {items.filter((item) => !item.permission || can(role, item.permission)).map(({ href, label, icon: Icon, soon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  data-tip={`nav:${href}`}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={`ui-nav-link flex items-center gap-3 pl-5 pr-4 py-2 text-sm ${
                    active
                      ? "ui-nav-selected"
                      : "text-muted hover-tint"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.5 : 2} />
                  {label}
                  {soon && <span className="ml-auto border border-current px-1.5 text-[11px] leading-4 opacity-70">Soon</span>}
                  {href === "/dashboard/leave" && waitingCount !== null && waitingCount > 0 && (
                    <span className="ml-auto rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${waitingCount} leave requests waiting`}>
                      {waitingCount > 99 ? "99+" : waitingCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}

function getPageTitle(pathname: string) {
  const [root, section, subsection, detail] = pathname.split("/").filter(Boolean);

  if (root !== "dashboard") return "Dashboard";
  if (!section) return "Dashboard";
  if (section === "employees") return subsection ? "Employee details" : "Employees";
  if (section === "payroll") {
    if (!subsection) return "Payroll";
    if (detail) return "Payslip";

    const [year, month] = subsection.split("-").map(Number);
    if (year && month >= 1 && month <= 12) {
      const period = new Date(year, month - 1, 1).toLocaleString("en", {
        month: "long",
        year: "numeric",
      });
      return `Payslips for ${period}`;
    }
    return `Payslips for ${subsection}`;
  }

  const titles: Record<string, string> = {
    attendance: "Attendance",
    calendar: "Calendar",
    documents: "Documents",
    leave: "Leave",
    performance: "Performance",
    recruitment: "Recruitment",
    settings: "Settings",
    team: "Team",
    notifications: "Notifications",
  };
  return titles[section] ?? "Dashboard";
}

function CurrentPageHeading() {
  const pathname = usePathname();
  return <h1 className="text-xl font-semibold">{getPageTitle(pathname)}</h1>;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const session = useSession();
  const me = useMe();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = me.data?.role;
  const guides = useMemo(() => (role ? guidesFor(role) : []), [role]);

  // Decide where this person belongs before showing anything.
  const errorCode = me.error instanceof ApiError ? me.error.code : "";
  const redirect = session.ready && !session.uid
    ? "/login"
    : me.data?.role === "employee" || errorCode === "employee_inactive" || errorCode === "email_not_verified"
      ? "/portal"
      : me.data?.role === "owner" && me.data.company.status === "setup"
        ? "/setup"
        : null;
  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  const ready = redirect === null && me.data !== undefined;
  const tenantId = ready ? me.data.company.id : "";
  const companyName = me.data?.company.name ?? "";
  const email = session.email;
  const appearanceError = useCompanyAppearance(ready);
  const notifications = useLeaveNotifications();

  async function handleLogout() {
    await signOut(auth);
    router.push("/login");
  }

  if (!ready) {
    if (redirect === null && me.error) {
      return (
        <main className="p-8">
          <p role="alert" className="mb-4 text-danger">{errorMessage(me.error, "Could not load the company dashboard.")}</p>
          <button type="button" className={buttonSecondary} onClick={handleLogout}>Log out</button>
        </main>
      );
    }
    return <ScreenLoading label="Loading the admin dashboard" />;
  }

  // The sidebar content, defined once and used twice
  // (fixed on large screens, slide-over on small ones).
  const sidebar = (
    <div className="flex h-full flex-col border-r border-line bg-surface p-5 text-main">
      <div className="mb-6 flex items-center gap-2 px-2 font-brand text-[29px] leading-none font-extrabold">
        <span
          aria-hidden="true"
          className="flex"
          style={{ color: "var(--logo-color)" }}
        >
          <HierarchySquare3 size={26} variant="Bold" color="currentColor" />
        </span>
        {APP_NAME.toLowerCase()}
      </div>

      {/* The empty <nav> is shown for a split second while the links load.
          It keeps the footer pinned to the bottom. */}
      <Suspense fallback={<nav className="flex-1" />}>
        <NavLinks role={me.data.role} onNavigate={() => setMenuOpen(false)} waitingCount={notifications.visible && !notifications.error ? notifications.waitingCount : null} />
      </Suspense>

      <div className="border-t border-line pt-4">
        <p className="truncate px-4 text-sm font-medium">{companyName}</p>
        <p className="mb-3 truncate px-4 text-xs text-muted">{email}</p>
        {/* For HR and payroll users who are also employees. */}
        {me.data.employee && (
          <Link href="/portal" className="ui-nav-link mb-1 flex items-center gap-3 pl-5 pr-4 py-2 text-sm text-muted hover-tint">
            <UserRound size={18} />
            My portal
          </Link>
        )}
        <Suspense fallback={<div className="mb-1 h-9" />}>
          <SettingsLink onNavigate={() => setMenuOpen(false)} />
        </Suspense>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 pl-5 pr-4 py-2 text-sm text-muted hover-tint"
        >
          <LogOut size={18} />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <NotificationContext.Provider value={notifications}>
    <div className="flex min-h-screen bg-page text-main">
      {/* Sidebar for large screens. Hidden when printing. */}
      <div className="print:hidden">
        <aside className="sticky top-0 hidden h-screen w-64 md:block">{sidebar}</aside>
      </div>

      {/* Slide-over sidebar for small screens. */}
      <div className="print:hidden">
        {menuOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div
              className="motion-fade absolute inset-0 bg-black/50"
              onClick={() => setMenuOpen(false)}
            />
            <aside className="motion-drawer absolute inset-y-0 left-0 w-64">{sidebar}</aside>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <TrainingBanner />
        <div className="print:hidden">
          <header className="gutter flex items-center justify-between border-b border-line bg-surface py-4">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden"
                data-tip="open-menu"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={22} />
              </button>
              <Suspense fallback={<h1 className="text-xl font-semibold">Dashboard</h1>}>
                <CurrentPageHeading />
              </Suspense>
            </div>
            <div className="flex items-center gap-3">
              {tenantId && <LeaveRequestNotification />}
              <Link
                href="/dashboard/calendar"
                aria-label="View company calendar"
                title="View company calendar"
                className="flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint"
              >
                <Calendar size={18} />
              </Link>
              <ThemeToggle />
              <Avatar name={companyName || email} />
            </div>
          </header>
        </div>

        {appearanceError && <p role="alert" className="gutter pt-4 text-sm text-danger">{appearanceError}</p>}
        <div className="gutter flex flex-1 flex-col py-6">{children}</div>
      </div>
    </div>
    <Suspense>
      <Tips guides={guides} home="/dashboard" howToTurnOn="You can turn them on again in Settings, under Company." />
    </Suspense>
    </NotificationContext.Provider>
  );
}