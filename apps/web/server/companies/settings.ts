// Reads and saves each kind of company setting. When nothing has been saved,
// the defaults apply. The attendance schedule has no default: it is null.

import { desc, eq } from "drizzle-orm";
import {
  DEFAULT_APPEARANCE,
  DEFAULT_CALENDAR_SETTINGS,
  DEFAULT_LEAVE_TYPE_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  type Appearance,
  type AttendanceSettings,
  type CalendarSettings,
  type LeaveTypeSettings,
  type NotificationSettings,
} from "../../domain/companies/settings";
import { findPayrollPack } from "../../domain/countries/packs";
import { Problem } from "../../domain/errors";
import { companyRates, type SavedRates } from "../../domain/payroll/pack";
import {
  parsePayrollSettings,
  serializePayrollSettings,
  type PayrollSettings,
} from "../../domain/payroll/settings";
import type { Actor } from "../../domain/permissions/permissions";
import {
  appearanceSettings,
  attendanceSettings,
  calendarSettings,
  companies,
  leaveTypeSettings,
  notificationSettings,
  payrollAssumptions,
} from "../db/schema";
import type { Transaction } from "../db/transaction";

const stamp = (actor: Actor) => ({ updatedBy: actor.uid, updatedAt: new Date() });

export async function getAppearance(tx: Transaction, actor: Actor): Promise<Appearance> {
  const [row] = await tx
    .select({ color: appearanceSettings.color, corners: appearanceSettings.corners })
    .from(appearanceSettings)
    .where(eq(appearanceSettings.companyId, actor.companyId));
  return (row as Appearance | undefined) ?? DEFAULT_APPEARANCE;
}

export async function saveAppearance(tx: Transaction, actor: Actor, value: Appearance) {
  const row = { ...value, ...stamp(actor) };
  await tx
    .insert(appearanceSettings)
    .values({ companyId: actor.companyId, ...row })
    .onConflictDoUpdate({ target: appearanceSettings.companyId, set: row });
  return value;
}

export async function getCalendar(tx: Transaction, actor: Actor): Promise<CalendarSettings> {
  const [row] = await tx.select().from(calendarSettings).where(eq(calendarSettings.companyId, actor.companyId));
  if (!row) return DEFAULT_CALENDAR_SETTINGS;
  return {
    weekStartsOn: row.weekStartsOn as CalendarSettings["weekStartsOn"],
    includeWeekendsInLeaveDayCount: row.includeWeekendsInLeaveDayCount,
    countryCode: (row.holidayCountryCode ?? "") as CalendarSettings["countryCode"],
  };
}

export async function saveCalendar(tx: Transaction, actor: Actor, value: CalendarSettings) {
  const { countryCode, ...rest } = value;
  const row = { ...rest, holidayCountryCode: countryCode || null, ...stamp(actor) };
  await tx
    .insert(calendarSettings)
    .values({ companyId: actor.companyId, ...row })
    .onConflictDoUpdate({ target: calendarSettings.companyId, set: row });
  return value;
}

export async function getAttendance(tx: Transaction, actor: Actor): Promise<AttendanceSettings | null> {
  const [row] = await tx.select().from(attendanceSettings).where(eq(attendanceSettings.companyId, actor.companyId));
  if (!row) return null;
  // PostgreSQL returns times with seconds, such as 08:00:00.
  return { startTime: row.startTime.slice(0, 5), workdays: row.workdays, dailyHours: row.dailyHours };
}

export async function saveAttendance(tx: Transaction, actor: Actor, value: AttendanceSettings) {
  const row = { ...value, ...stamp(actor) };
  await tx
    .insert(attendanceSettings)
    .values({ companyId: actor.companyId, ...row })
    .onConflictDoUpdate({ target: attendanceSettings.companyId, set: row });
  return value;
}

export async function getNotifications(tx: Transaction, actor: Actor): Promise<NotificationSettings> {
  const [row] = await tx
    .select({ inAppLeaveRequests: notificationSettings.inAppLeaveRequests })
    .from(notificationSettings)
    .where(eq(notificationSettings.companyId, actor.companyId));
  return row ?? DEFAULT_NOTIFICATION_SETTINGS;
}

export async function saveNotifications(tx: Transaction, actor: Actor, value: NotificationSettings) {
  const row = { ...value, ...stamp(actor) };
  await tx
    .insert(notificationSettings)
    .values({ companyId: actor.companyId, ...row })
    .onConflictDoUpdate({ target: notificationSettings.companyId, set: row });
  return value;
}

export async function getLeaveTypes(tx: Transaction, actor: Actor): Promise<LeaveTypeSettings> {
  const [row] = await tx
    .select({ sickEnabled: leaveTypeSettings.sickEnabled, otherEnabled: leaveTypeSettings.otherEnabled })
    .from(leaveTypeSettings)
    .where(eq(leaveTypeSettings.companyId, actor.companyId));
  return row ?? DEFAULT_LEAVE_TYPE_SETTINGS;
}

export async function saveLeaveTypes(tx: Transaction, actor: Actor, value: LeaveTypeSettings) {
  const row = { ...value, ...stamp(actor) };
  await tx
    .insert(leaveTypeSettings)
    .values({ companyId: actor.companyId, ...row })
    .onConflictDoUpdate({ target: leaveTypeSettings.companyId, set: row });
  return value;
}

// Payroll assumptions. Each save adds a row, so earlier ones stay on record.

export async function getPayrollCompany(tx: Transaction, actor: Actor) {
  const [company] = await tx
    .select({ countryCode: companies.countryCode, currency: companies.currency, isTraining: companies.isTraining })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  return { currency: company.currency, isTraining: company.isTraining, pack: findPayrollPack(company.countryCode) };
}

export async function getSavedRates(tx: Transaction, actor: Actor): Promise<SavedRates | null> {
  const [row] = await tx
    .select({ asOf: payrollAssumptions.validFrom, settings: payrollAssumptions.settings })
    .from(payrollAssumptions)
    .where(eq(payrollAssumptions.companyId, actor.companyId))
    .orderBy(desc(payrollAssumptions.createdAt))
    .limit(1);
  return row
    ? { asOf: row.asOf, settings: parsePayrollSettings(row.settings as Record<string, unknown>) }
    : null;
}

// The rates in use today. "settings" is null when Arcurate has no payroll
// rules for the country.
export async function getPayroll(
  tx: Transaction,
  actor: Actor
): Promise<{ asOf: string; settings: PayrollSettings | null }> {
  const asOf = new Date().toISOString().slice(0, 10);
  const { pack } = await getPayrollCompany(tx, actor);
  if (!pack) return { asOf, settings: null };
  return { asOf, settings: companyRates(pack, await getSavedRates(tx, actor), asOf).settings };
}

// "asOf" is the day the form's rates were for. Comparing with that day's
// official rates shows which values the company really changed, even if the
// form stayed open over New Year.
export async function savePayroll(
  tx: Transaction,
  actor: Actor,
  input: { asOf: string; settings: Record<string, unknown> }
) {
  const { pack } = await getPayrollCompany(tx, actor);
  if (!pack) {
    throw new Problem("conflict", "payroll_unavailable", "Payroll is not available for your company's country yet.");
  }
  let settings: PayrollSettings;
  try {
    settings = parsePayrollSettings(input.settings);
  } catch (error) {
    throw new Problem("invalid", "invalid_payroll_settings", error instanceof Error ? error.message : "Check the payroll settings.");
  }
  await tx.insert(payrollAssumptions).values({
    companyId: actor.companyId,
    validFrom: input.asOf,
    packId: pack.id,
    settings: serializePayrollSettings(settings),
    createdBy: actor.uid,
  });
  return getPayroll(tx, actor);
}
