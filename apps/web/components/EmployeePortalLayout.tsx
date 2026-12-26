"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { Building2, Clock, LayoutDashboard, Lightbulb, LightbulbOff, LogOut, Plane, Wallet } from "lucide-react";
import { HierarchySquare3 } from "iconsax-react";
import { Avatar } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import Tips from "@/components/Tips";
import TrainingBanner from "@/components/TrainingBanner";
import { PORTAL_GUIDES } from "@/domain/tips/tips";
import { errorMessage } from "@/lib/api";
import { auth } from "@/lib/firebase";
import { APP_NAME } from "@/lib/config";
import ScreenLoading from "@/components/ScreenLoading";
import { useSession } from "@/components/Providers";
import { useMe } from "@/hooks/useApi";
import { useTips } from "@/hooks/useTips";
import { useCompanyAppearance } from "@/hooks/useCompanyAppearance";

type PortalIdentity = {
  uid: string;
  email: string;
  tenantId: string;
  employeeId: string;
  employeeName: string;
  jobTitle: string;
  companyName: string;
  logoUrl: string;
};

const PortalContext = createContext<PortalIdentity | null>(null);

export function useEmployeePortal() {
  const identity = useContext(PortalContext);
  if (!identity) {
    throw new Error("Employee portal pages must be rendered inside the portal layout.");
  }
  return identity;
}

const navigation = [
  { href: "/portal", label: "Overview", icon: LayoutDashboard },
  { href: "/portal/leave", label: "Leave", icon: Plane },
  { href: "/portal/attendance", label: "Attendance", icon: Clock },
  { href: "/portal/payslips", label: "Payslips", icon: Wallet },
];

const pageTitles: Record<string, string> = {
  "/portal": "My portal",
  "/portal/leave": "Leave",
  "/portal/attendance": "Attendance",
  "/portal/payslips": "Payslips",
};

export default function EmployeePortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const { data: me, error: loadError } = useMe();
  const [error, setError] = useState("");
  const tips = useTips(session.uid);
  const signedOut = session.ready && !session.uid;

  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  const identity = useMemo<PortalIdentity | null>(
    () =>
      me?.employee
        ? {
            uid: me.uid,
            email: me.email,
            tenantId: me.company.id,
            employeeId: me.employee.id,
            employeeName: me.employee.fullName,
            jobTitle: me.employee.jobTitle,
            companyName: me.company.name,
            logoUrl: me.company.logoUrl ?? "",
          }
        : null,
    [me]
  );
  // HR and payroll users who are also employees can go back to their work.
  const onTeam = me !== undefined && me.role !== "employee";
  const appearanceError = useCompanyAppearance(identity !== null);

  async function handleLogout() {
    setError("");
    try {
      await signOut(auth);
      router.replace("/login");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not log out. Please try again."
      );
    }
  }

  if (signedOut || (!me && !loadError)) {
    return <ScreenLoading label="Loading your portal" />;
  }

  if (!identity) {
    return (
      <main className="mx-auto max-w-lg p-8">
        <p className="mb-4 text-sm text-danger">{errorMessage(loadError, "This account is not linked to an employee profile.")}</p>
        <Link href="/dashboard" className="text-sm underline">
          Return to company dashboard
        </Link>
      </main>
    );
  }

  return (
    <PortalContext.Provider value={identity}>
      <div className="flex min-h-screen flex-col bg-page text-main md:flex-row">
        <aside className="flex shrink-0 flex-col border-b border-line bg-surface md:sticky md:top-0 md:h-screen md:w-64 md:border-b-0 md:border-r">
          <div className="flex items-center gap-2 px-5 py-5 font-brand text-[29px] leading-none font-extrabold">
            <span style={{ color: "var(--logo-color)" }}>
              <HierarchySquare3 size={26} variant="Bold" color="currentColor" />
            </span>
            {APP_NAME.toLowerCase()}
          </div>
          <nav
            aria-label="Employee portal"
            className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:gap-1 md:overflow-y-auto"
          >
            {navigation.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  data-tip={`nav:${href}`}
                  aria-current={active ? "page" : undefined}
                  className={`ui-nav-link flex shrink-0 items-center gap-3 pl-4 pr-3 py-2 text-sm ${
                    active
                      ? "ui-nav-selected"
                      : "text-muted hover-tint"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.5 : 2} />
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="hidden border-t border-line p-4 md:block">
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={identity.employeeName} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{identity.employeeName}</p>
                <p className="truncate text-xs text-muted">{identity.jobTitle}</p>
              </div>
            </div>
            {onTeam && (
              <Link href="/dashboard" className="ui-nav-link flex items-center gap-2 pl-4 pr-3 py-2 text-sm text-muted hover-tint">
                <Building2 size={16} />
                Company dashboard
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 pl-4 pr-3 py-2 text-sm text-muted hover-tint"
            >
              <LogOut size={16} />
              Log out
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <TrainingBanner />
          <header className="gutter flex items-center justify-between gap-4 border-b border-line bg-surface py-4">
            <div>
              <h1 className="text-xl font-semibold">
                {pageTitles[pathname] ?? "My portal"}
              </h1>
              <p className="text-xs text-muted">{identity.companyName}</p>
            </div>
            <div className="flex items-center gap-3">
              {onTeam && (
                <Link
                  href="/dashboard"
                  aria-label="Company dashboard"
                  title="Company dashboard"
                  className="flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint md:hidden"
                >
                  <Building2 size={16} />
                </Link>
              )}
              <button
                type="button"
                onClick={() => (tips.on ? tips.turn(false) : tips.startAgain())}
                aria-label="Show tips"
                aria-pressed={tips.on}
                title={tips.on ? "Turn off tips" : "Show tips from the start"}
                className={`flex h-8 w-8 items-center justify-center border border-line bg-surface hover-tint ${tips.on ? "text-accent" : "text-muted"}`}
              >
                {tips.on ? <Lightbulb size={16} /> : <LightbulbOff size={16} />}
              </button>
              <ThemeToggle />
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                title="Log out"
                className="flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint md:hidden"
              >
                <LogOut size={16} />
              </button>
            </div>
          </header>
          {error && (
            <p role="alert" className="gutter pt-4 text-sm text-danger">
              {error}
            </p>
          )}
          {appearanceError && <p role="alert" className="gutter pt-4 text-sm text-danger">{appearanceError}</p>}
          <main className="gutter flex flex-1 flex-col py-6">{children}</main>
        </div>
      </div>
      <Tips guides={PORTAL_GUIDES} home="/portal" howToTurnOn="Select the light bulb at the top to turn them on again." />
    </PortalContext.Provider>
  );
}
