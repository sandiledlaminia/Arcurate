"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import {
  Briefcase,
  Calendar,
  ChartColumn,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Wallet,
  LifeBuoy,
} from "lucide-react";
import { HierarchySquare3 } from "iconsax-react";
import { auth, db } from "@/lib/firebase";
import { APP_NAME } from "@/lib/config";
import { Avatar } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import ScreenLoading from "@/components/ScreenLoading";
import LeaveRequestNotification from "@/components/LeaveRequestNotification";
import TimesheetNotification from "@/components/TimesheetNotification";
import { useTenantAppearance } from "@/hooks/useTenantAppearance";
import { needsCompanySetup } from "@/lib/appearance";
import { useLeaveNotifications } from "@/hooks/useLeaveNotifications";
import { EntitlementsContext, useTenantEntitlements } from "@/hooks/useTenantEntitlements";
import { routeEnabled } from "@/lib/entitlements";
import { SuspendedCompany, FeatureUnavailable } from "@/components/EntitlementScreens";
import { NotificationContext } from "@/components/NotificationContext";

const navGroups = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "People",
    items: [
      { href: "/dashboard/employees", label: "Users", icon: Users },
      { href: "/dashboard/leave", label: "Leave & Day Offs", icon: Clock },
      { href: "/dashboard/attendance", label: "Attendance", icon: Clock },
      { href: "/dashboard/recruitment", label: "Recruitment", icon: Briefcase },
      { href: "/dashboard/performance", label: "Performance", icon: ChartColumn },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/documents", label: "Documents", icon: FileText },
      { href: "/dashboard/payroll", label: "Payroll", icon: Wallet },
    ],
  },
  {
    label: "Company",
    items: [
      { href: "/dashboard/calendar", label: "Calendar", icon: Calendar },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
      { href: "/dashboard/support", label: "Help & support", icon: LifeBuoy },
    ],
  },
];

// The navigation links. This is the only part that needs the current address,
// so it lives in its own component and gets wrapped in <Suspense> below.
function NavLinks({ onNavigate, unreadCount, features }: { onNavigate: () => void; unreadCount: number | null; features: Set<string> }) {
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
            {items.filter(({ href }) => routeEnabled(href, features)).map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={`ui-nav-link flex items-center gap-3 border-l-4 px-4 py-2.5 text-sm ${
                    active
                      ? "ui-nav-selected"
                      : "border-transparent text-muted hover-tint"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.5 : 2} />
                  {label}
                  {href === "/dashboard/leave" && unreadCount !== null && unreadCount > 0 && (
                    <span className="ml-auto rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${unreadCount} unread leave notifications`}>
                      {unreadCount > 99 ? "99+" : unreadCount}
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
  if (section === "employees") return subsection ? "User details" : "Users";
  if (section === "payroll") {
    if (!subsection) return "Payroll run";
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
    calendar: "Company calendar",
    documents: "Documents",
    leave: "Leave & Day Offs",
    performance: "Performance",
    recruitment: "Recruitment",
    settings: "Settings",
    notifications: "Notifications",
    support: "Help & support",
  };
  return titles[section] ?? "Dashboard";
}

function CurrentPageHeading() {
  const pathname = usePathname();
  return <h1 className="text-xl font-semibold">{getPageTitle(pathname)}</h1>;
}

function DashboardRouteContent({
  children,
  features,
}: {
  children: React.ReactNode;
  features: Set<string>;
}) {
  const pathname = usePathname();
  return routeEnabled(pathname, features) ? children : <FeatureUnavailable />;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const appearanceError = useTenantAppearance(tenantId || null);
  const entitlements = useTenantEntitlements(tenantId || null);
  const notifications = useLeaveNotifications(entitlements?.value && !entitlements.value.suspended && entitlements.value.features.has("notifications") && entitlements.value.features.has("leave") ? tenantId : null);

  useEffect(() => {
    let active = true;
    let generation = 0;
    let unsubscribeTenant: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const currentGeneration = ++generation;
      setReady(false);
      setTenantId("");
      if (unsubscribeTenant) {
        unsubscribeTenant();
        unsubscribeTenant = null;
      }
      if (!user) {
        router.push("/login");
        return;
      }
      setEmail(user.email ?? "");
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (!active || currentGeneration !== generation) return;
        const userData = userSnap.data();
        if (userData?.employeeId) {
          router.replace("/portal");
          return;
        }
        const tenantId = userData?.tenantId;
        if (typeof tenantId === "string" && tenantId) {
          const tenant = await getDoc(doc(db, "tenants", tenantId));
          if (!active || currentGeneration !== generation) return;
          if (!tenant.exists()) throw new Error("Company profile not found.");
          if (tenant.data().setupRequired === true && tenant.data().status !== "suspended") {
            const appearance = await getDoc(doc(db, "tenants", tenantId, "settings", "appearance"));
            if (!active || currentGeneration !== generation) return;
            if (needsCompanySetup(tenant.data(), appearance.exists())) {
              router.replace("/setup");
              return;
            }
          }
          setTenantId(tenantId);
          unsubscribeTenant = onSnapshot(
            doc(db, "tenants", tenantId),
            (tenantSnap) => setCompanyName(tenantSnap.data()?.name ?? ""),
            () => setCompanyName("")
          );
        } else {
          throw new Error("No company is linked to this account.");
        }
        setLoadError("");
      } catch (error) {
        if (!active || currentGeneration !== generation) return;
        setLoadError(error instanceof Error ? error.message : "Could not load the company dashboard.");
      }
      setReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
      if (unsubscribeTenant) unsubscribeTenant();
    };
  }, [router]);

  async function handleLogout() {
    await signOut(auth);
    router.push("/login");
  }

  if (!ready) {
    return <ScreenLoading label="Loading the admin dashboard" />;
  }
  if (loadError) {
    return <main className="p-8"><p role="alert" className="text-danger">{loadError}</p></main>;
  }

  if (!entitlements || (!entitlements.value && !entitlements.error)) return <ScreenLoading label="Loading company access" />;
  if (entitlements.error || !entitlements.value) return <main className="p-8"><p role="alert" className="text-danger">{entitlements.error}</p></main>;
  if (entitlements.value.suspended) return <SuspendedCompany />;
  const features = entitlements.value.features;

  // The sidebar content, defined once and used twice
  // (fixed on large screens, slide-over on small ones).
  const sidebar = (
    <div className="flex h-full flex-col border-r border-line bg-surface p-5 text-main">
      <div className="mb-8 flex items-center gap-2 px-2 font-brand text-[29px] leading-none font-extrabold">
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
        <NavLinks features={features} onNavigate={() => setMenuOpen(false)} unreadCount={notifications.visible && !notifications.error ? notifications.unreadCount : null} />
      </Suspense>

      <div className="border-t border-line pt-4">
        <p className="truncate px-4 text-sm font-medium">{companyName}</p>
        <p className="mb-3 truncate px-4 text-xs text-muted">{email}</p>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2 border-l-4 border-transparent px-4 py-2 text-sm text-muted hover-tint"
        >
          <LogOut size={16} />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <EntitlementsContext.Provider value={entitlements.value}>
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
              className="absolute inset-0 bg-black/50"
              onClick={() => setMenuOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-64">{sidebar}</aside>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="print:hidden">
          <header className="gutter flex items-center justify-between border-b border-line bg-surface py-4">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden"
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
              {features.has("notifications") && features.has("leave") && tenantId && <LeaveRequestNotification />}
              {features.has("notifications") && features.has("timesheets") && tenantId && <TimesheetNotification tenantId={tenantId} />}
              {features.has("calendar") && <Link
                href="/dashboard/calendar"
                aria-label="View company calendar"
                title="View company calendar"
                className="flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint"
              >
                <Calendar size={18} />
              </Link>}
              <ThemeToggle />
              <Avatar name={companyName || email} />
            </div>
          </header>
        </div>

        {appearanceError && <p role="alert" className="gutter pt-4 text-sm text-danger">{appearanceError}</p>}
        <Suspense fallback={<div className="gutter py-8"><ScreenLoading label="Loading dashboard page" /></div>}>
          <div className="gutter py-8">
            <DashboardRouteContent features={features}>{children}</DashboardRouteContent>
          </div>
        </Suspense>
      </div>
    </div>
    </NotificationContext.Provider>
    </EntitlementsContext.Provider>
  );
}