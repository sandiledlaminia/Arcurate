"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { Clock, LayoutDashboard, LogOut, Wallet } from "lucide-react";
import { HierarchySquare3 } from "iconsax-react";
import { Avatar } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import { auth, db } from "@/lib/firebase";
import { APP_NAME } from "@/lib/config";
import ScreenLoading from "@/components/ScreenLoading";
import DailyClockPrompt from "@/components/DailyClockPrompt";
import { EntitlementsContext, useTenantEntitlements } from "@/hooks/useTenantEntitlements";
import { routeEnabled } from "@/lib/entitlements";
import { SuspendedCompany, FeatureUnavailable } from "@/components/EntitlementScreens";
import { useTenantAppearance } from "@/hooks/useTenantAppearance";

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
  { href: "/portal/leave", label: "Leave requests", icon: Clock },
  { href: "/portal/attendance", label: "Attendance", icon: Clock },
  { href: "/portal/payslips", label: "Payslips", icon: Wallet },
];

const pageTitles: Record<string, string> = {
  "/portal": "My portal",
  "/portal/leave": "Leave requests",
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
  const [identity, setIdentity] = useState<PortalIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const entitlements = useTenantEntitlements(identity?.tenantId ?? null);
  const appearanceError = useTenantAppearance(identity?.tenantId ?? null);

  useEffect(() => {
    let active = true;
    let unsubscribeTenant: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeTenant) {
        unsubscribeTenant();
        unsubscribeTenant = null;
      }
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const userData = userSnap.data();
        const tenantId = userData?.tenantId;
        const employeeId = userData?.employeeId;
        if (typeof tenantId !== "string" || typeof employeeId !== "string") {
          throw new Error("This account is not linked to an employee profile.");
        }

        const [employeeSnap, tenantSnap] = await Promise.all([
          getDoc(doc(db, "tenants", tenantId, "employees", employeeId)),
          getDoc(doc(db, "tenants", tenantId)),
        ]);
        if (!employeeSnap.exists() || employeeSnap.data().status !== "active") {
          throw new Error("This employee profile is not active.");
        }

        if (!active) return;
        const employee = employeeSnap.data();
        setIdentity({
          uid: user.uid,
          email: user.email ?? "",
          tenantId,
          employeeId,
          employeeName: employee.fullName,
          jobTitle: employee.jobTitle,
          companyName: tenantSnap.data()?.name ?? "",
          logoUrl: typeof tenantSnap.data()?.logoUrl === "string" ? tenantSnap.data()?.logoUrl ?? "" : "",
        });
        unsubscribeTenant = onSnapshot(
          doc(db, "tenants", tenantId),
          (snapshot) => {
            if (!active) return;
            setIdentity((current) =>
              current?.tenantId === tenantId
                ? {
                    ...current,
                    companyName: snapshot.data()?.name ?? "",
                    logoUrl:
                      typeof snapshot.data()?.logoUrl === "string"
                        ? snapshot.data()?.logoUrl ?? ""
                        : "",
                  }
                : current
            );
          },
          (error) => {
            if (active) setError(error.message);
          }
        );
        setError("");
      } catch (err) {
        if (active) {
          setIdentity(null);
          setError(
            err instanceof Error
              ? err.message
              : "Could not load your employee profile."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (unsubscribeTenant) unsubscribeTenant();
    };
  }, [router]);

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

  if (loading) {
    return <ScreenLoading label="Loading your portal" />;
  }

  if (!identity) {
    return (
      <main className="mx-auto max-w-lg p-8">
        <p className="mb-4 text-sm text-danger">{error || "No employee profile is linked to this account."}</p>
        <Link href="/dashboard" className="text-sm underline">
          Return to company dashboard
        </Link>
      </main>
    );
  }

  if (!entitlements || (!entitlements.value && !entitlements.error)) return <ScreenLoading label="Loading company access" />;
  if (entitlements.error || !entitlements.value) return <main className="p-8"><p role="alert" className="text-danger">{entitlements.error}</p></main>;
  if (entitlements.value.suspended) return <SuspendedCompany />;
  const features = entitlements.value.features;

  return (
    <EntitlementsContext.Provider value={entitlements.value}>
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
            className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:gap-2 md:overflow-y-auto"
          >
            {navigation.filter(({ href }) => routeEnabled(href, features)).map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`ui-nav-link flex shrink-0 items-center gap-3 border-l-4 px-3 py-2.5 text-sm ${
                    active
                      ? "ui-nav-selected"
                      : "border-transparent text-muted hover-tint"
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
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 border-l-4 border-transparent px-3 py-2 text-sm text-muted hover-tint"
            >
              <LogOut size={16} />
              Log out
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="gutter flex items-center justify-between gap-4 border-b border-line bg-surface py-4">
            <div>
              <h1 className="text-xl font-semibold">
                {pageTitles[pathname] ?? "My portal"}
              </h1>
              <p className="text-xs text-muted">{identity.companyName}</p>
            </div>
            <div className="flex items-center gap-3">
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
          <main className="gutter py-8">
            <DailyClockPrompt identity={identity}>
              {routeEnabled(pathname, features) ? children : <FeatureUnavailable />}
            </DailyClockPrompt>
          </main>
        </div>
      </div>
    </PortalContext.Provider>
    </EntitlementsContext.Provider>
  );
}
