// Two fictional companies, used for local work and by the tests.
// Every name, number and address here is made up. IDs are fixed, so running
// the seed twice changes nothing.

import type { Role } from "../../domain/permissions/permissions";
import type { Database } from "./client";
import {
  appearanceSettings,
  attendanceSettings,
  attendanceTags,
  calendarEvents,
  calendarSettings,
  companies,
  employees,
  employmentTerms,
  leaveRequests,
  memberships,
  payItems,
  timesheets,
} from "./schema";
import { enterCompany, inUserTransaction } from "./transaction";

export type SeedUser = { uid: string; email: string; role: Role; employeeId: string | null };

type SeedCompany = {
  id: string;
  name: string;
  countryCode: string;
  currency: string;
  timeZone: string;
  language: string;
  color: string;
  people: { id: string; name: string; job: string; salaryMinor: number; status: "active" | "inactive"; email: string }[];
  users: SeedUser[];
  tagId: string;
  eventId: string;
  leaveId: string;
  payItemId: string;
};

function makeCompany(
  key: "sibane" | "kopano",
  digit: string,
  details: Pick<SeedCompany, "name" | "countryCode" | "currency" | "timeZone" | "language" | "color">,
  people: [name: string, job: string, salaryMinor: number][]
): SeedCompany {
  // Example: 10000000-0000-4000-8000-000000000001
  const id = (group: number, item = 0) =>
    `${digit}${group}000000-0000-4000-8000-${String(item).padStart(12, "0")}`;
  const domain = `${key}.example.test`;
  const staff = (role: "owner" | "payroll" | "hr"): SeedUser => ({
    uid: `${key}-${role}`, email: `${role}@${domain}`, role, employeeId: null,
  });
  return {
    ...details,
    id: id(0),
    people: people.map(([name, job, salaryMinor], index) => ({
      id: id(1, index + 1),
      name,
      job,
      salaryMinor,
      // The second person has left the company.
      status: index === 1 ? "inactive" : "active",
      email: index === 0 ? `employee@${domain}` : index === 1 ? `inactive@${domain}` : `person${index + 1}@${domain}`,
    })),
    users: [
      staff("owner"),
      staff("payroll"),
      staff("hr"),
      { uid: `${key}-employee`, email: `employee@${domain}`, role: "employee", employeeId: id(1, 1) },
      { uid: `${key}-inactive`, email: `inactive@${domain}`, role: "employee", employeeId: id(1, 2) },
    ],
    tagId: id(2),
    eventId: id(3),
    leaveId: id(4),
    payItemId: id(5),
  };
}

export const SIBANE = makeCompany("sibane", "1", {
  name: "Sibane Traders", countryCode: "SZ", currency: "SZL",
  timeZone: "Africa/Mbabane", language: "en", color: "blue",
}, [
  ["Nomsa Example", "Shop manager", 1_000_000],
  ["Themba Example", "Driver", 650_000],
  ["Lindiwe Example", "Bookkeeper", 1_450_000],
]);

export const KOPANO = makeCompany("kopano", "2", {
  name: "Kopano Works", countryCode: "BW", currency: "BWP",
  timeZone: "Africa/Gaborone", language: "en", color: "green",
}, [
  ["Kagiso Example", "Site supervisor", 1_200_000],
  ["Boitumelo Example", "Welder", 800_000],
]);

export async function seedCompanies(database: Database): Promise<void> {
  for (const company of [SIBANE, KOPANO]) {
    const owner = company.users[0].uid;
    const employee = company.people[0];
    const companyId = company.id;

    await inUserTransaction(owner, async (tx) => {
      await enterCompany(tx, companyId);
      await tx.insert(companies).values({
        id: companyId, name: company.name, ownerUid: owner, status: "active",
        countryCode: company.countryCode, currency: company.currency,
        timeZone: company.timeZone, language: company.language,
      }).onConflictDoNothing();
      await tx.insert(employees).values(company.people.map((person, index) => ({
        id: person.id, companyId, fullName: person.name, email: person.email,
        idNumber: `FAKE-${index + 1}`, startDate: "2025-01-06", status: person.status,
      }))).onConflictDoNothing();
      await tx.insert(memberships).values(company.users.map((user) => ({
        firebaseUid: user.uid, companyId, email: user.email, role: user.role, employeeId: user.employeeId,
      }))).onConflictDoNothing();
      await tx.insert(employmentTerms).values(company.people.map((person) => ({
        companyId, employeeId: person.id, validFrom: "2025-01-06", jobTitle: person.job,
        basicSalaryMinor: person.salaryMinor, currency: company.currency, createdBy: owner,
      }))).onConflictDoNothing();
      await tx.insert(payItems).values({
        id: company.payItemId, companyId, employeeId: employee.id, name: "Transport allowance",
        kind: "earning", taxable: true, amountMinor: 50_000, currency: company.currency,
      }).onConflictDoNothing();
      await tx.insert(appearanceSettings).values({
        companyId, color: company.color, corners: "square", updatedBy: owner,
      }).onConflictDoNothing();
      await tx.insert(calendarSettings).values({
        companyId, weekStartsOn: 1, includeWeekendsInLeaveDayCount: true,
        holidayCountryCode: company.countryCode, updatedBy: owner,
      }).onConflictDoNothing();
      await tx.insert(attendanceSettings).values({
        companyId, startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8, updatedBy: owner,
      }).onConflictDoNothing();
      await tx.insert(attendanceTags).values({
        id: company.tagId, companyId, name: "Front door", createdBy: owner,
      }).onConflictDoNothing();
      await tx.insert(calendarEvents).values({
        id: company.eventId, companyId, title: "Safety training", category: "training",
        startDate: "2027-02-10", endDate: "2027-02-11", createdBy: owner,
      }).onConflictDoNothing();
      await tx.insert(leaveRequests).values({
        id: company.leaveId, companyId, employeeId: employee.id, employeeName: employee.name,
        requestedBy: company.users[3].uid, leaveType: "annual",
        startDate: "2027-03-01", endDate: "2027-03-05", reason: "Family visit",
      }).onConflictDoNothing();
      await tx.insert(timesheets).values({
        companyId, employeeId: employee.id, day: "2026-12-01", hours: 7.5, updatedBy: company.users[3].uid,
      }).onConflictDoNothing();
    }, database);
  }
}
