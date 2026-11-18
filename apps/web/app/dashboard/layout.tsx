"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import {
  Briefcase,
  Calendar,
  ChartSquare,
  Clock,
  DocumentText,
  Element3,
  HambergerMenu,
  HierarchySquare3,
  Logout,
  People,
  Setting2,
  Wallet2,
} from "iconsax-react";
import { auth, db } from "@/lib/firebase";
import { APP_NAME } from "@/lib/config";
import { Avatar } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

const navGroups = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: Element3 }],
  },
  {
    label: "People",
    items: [
      { href: "/dashboard/employees", label: "Users", icon: People },
      { href: "/dashboard/leave", label: "Leave & Day Offs", icon: Clock },
      { href: "/dashboard/recruitment", label: "Recruitment", icon: Briefcase },
      { href: "/dashboard/performance", label: "Performance", icon: ChartSquare },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/documents", label: "Documents", icon: DocumentText },
      { href: "/dashboard/payroll", label: "Payroll", icon: Wallet2 },
    ],
  },
  {
    label: "Company",
    items: [
      { href: "/dashboard/calendar", label: "Calendar", icon: Calendar },
      { href: "/dashboard/settings", label: "Settings", icon: Setting2 },
    ],
  },
];

// The navigation links. This is the only part that needs the current address,
// so it lives in its own component and gets wrapped in <Suspense> below.
function NavLinks({ onNavigate }: { onNavigate: () => void }) {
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
            {items.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 border-l-4 px-4 py-2.5 text-sm ${
                    active
                      ? "border-accent bg-tint text-main"
                      : "border-transparent text-muted hover-tint"
                  }`}
                >
                  <Icon
                    size={18}
                    variant={active ? "Bold" : "Linear"}
                    color="currentColor"
                  />
                  {label}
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
    calendar: "Company calendar",
    documents: "Documents",
    leave: "Leave & Day Offs",
    performance: "Performance",
    recruitment: "Recruitment",
    settings: "Settings",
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
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let unsubscribeTenant: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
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
        const userData = userSnap.data();
        if (userData?.employeeId) {
          router.replace("/portal");
          return;
        }
        const tenantId = userData?.tenantId;
        if (tenantId) {
          unsubscribeTenant = onSnapshot(
            doc(db, "tenants", tenantId),
            (tenantSnap) => setCompanyName(tenantSnap.data()?.name ?? ""),
            () => setCompanyName("")
          );
        }
      } catch {
        // Each page shows its own errors. The layout shows what it can.
      }
      setReady(true);
    });
    return () => {
      unsubscribe();
      if (unsubscribeTenant) unsubscribeTenant();
    };
  }, [router]);

  async function handleLogout() {
    await signOut(auth);
    router.push("/login");
  }

  if (!ready) {
    return (
      <div className="flex items-center gap-3 p-8 text-sm text-muted">
        <SegmentedLoadingIndicator label="Loading the admin dashboard" />
        <span>Loading...</span>
      </div>
    );
  }

  // The sidebar content, defined once and used twice
  // (fixed on large screens, slide-over on small ones).
  const sidebar = (
    <div className="flex h-full flex-col border-r border-line bg-surface p-5 text-main">
      <div className="mb-8 flex items-center gap-2 px-2 font-brand text-[29px] leading-none font-extrabold">
        <span aria-hidden="true" className="flex text-violet-500">
          <HierarchySquare3 size={26} variant="Bold" color="currentColor" />
        </span>
        {APP_NAME.toLowerCase()}
      </div>

      {/* The empty <nav> is shown for a split second while the links load.
          It keeps the footer pinned to the bottom. */}
      <Suspense fallback={<nav className="flex-1" />}>
        <NavLinks onNavigate={() => setMenuOpen(false)} />
      </Suspense>

      <div className="border-t border-line pt-4">
        <p className="truncate px-4 text-sm font-medium">{companyName}</p>
        <p className="mb-3 truncate px-4 text-xs text-muted">{email}</p>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2 border-l-4 border-transparent px-4 py-2 text-sm text-muted hover-tint"
        >
          <Logout size={16} color="currentColor" />
          Log out
        </button>
      </div>
    </div>
  );

  return (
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
                <HambergerMenu size={22} color="currentColor" />
              </button>
              <Suspense fallback={<h1 className="text-xl font-semibold">Dashboard</h1>}>
                <CurrentPageHeading />
              </Suspense>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/dashboard/calendar"
                aria-label="View company calendar"
                title="View company calendar"
                className="flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint"
              >
                <Calendar size={18} color="currentColor" />
              </Link>
              <ThemeToggle />
              <Avatar name={companyName || email} />
            </div>
          </header>
        </div>

        <div className="gutter py-8">{children}</div>
      </div>
    </div>
  );
}