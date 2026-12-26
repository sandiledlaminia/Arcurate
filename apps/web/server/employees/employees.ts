import { and, asc, eq, isNull, ne } from "drizzle-orm";
import {
  MAX_PAY_ITEMS,
  type Employee,
  type EmployeeChanges,
  type NewEmployee,
  type NewPayItem,
} from "../../domain/employees/employee";
import { hasLeft } from "../../domain/employees/employment";
import { termsHistory, termsOn, type EmploymentTerms, type NewTerms } from "../../domain/employees/terms";
import { localDay } from "../../domain/attendance/clock";
import { Problem } from "../../domain/errors";
import { isOwnRecord, type Actor } from "../../domain/permissions/permissions";
import { brokeUniqueRule } from "../db/errors";
import { companies, employees, employmentTerms, files, memberships, payItems } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { imageColumns, imageUrl } from "../files/files";

export const EMPLOYEE_NOT_FOUND = "Employee not found.";

const notFound = () => new Problem("not_found", "not_found", EMPLOYEE_NOT_FOUND);
const emailTaken = () =>
  new Problem("conflict", "email_taken", "That work email is already assigned to an employee.");

// Reads people with the job and salary in force on a day, and their current
// pay items. Pass an ID for one person, or leave it out for the whole company.
export async function loadPeople(tx: Transaction, actor: Actor, day: string, id?: string) {
  const { companyId } = actor;
  const people = await tx
    .select({ person: employees, photo: imageColumns })
    .from(employees)
    .leftJoin(files, and(eq(files.companyId, employees.companyId), eq(files.id, employees.photoFileId)))
    .where(and(eq(employees.companyId, companyId), id ? eq(employees.id, id) : undefined))
    .orderBy(asc(employees.fullName), asc(employees.id));
  const terms = await tx
    .select()
    .from(employmentTerms)
    .where(and(eq(employmentTerms.companyId, companyId), id ? eq(employmentTerms.employeeId, id) : undefined));
  const items = await tx
    .select()
    .from(payItems)
    .where(and(
      eq(payItems.companyId, companyId),
      isNull(payItems.endedAt),
      id ? eq(payItems.employeeId, id) : undefined
    ))
    .orderBy(asc(payItems.createdAt), asc(payItems.id));

  const termsByEmployee = Map.groupBy(terms, (entry) => entry.employeeId);
  const itemsByEmployee = Map.groupBy(items, (item) => item.employeeId);

  return people.map(({ person, photo }) => {
    const current = termsOn(termsByEmployee.get(person.id) ?? [], day);
    if (!current) throw new Error("An employee has no employment terms.");
    return { person, photo, terms: current, items: itemsByEmployee.get(person.id) ?? [] };
  });
}

async function readEmployees(tx: Transaction, actor: Actor, id?: string): Promise<Employee[]> {
  const [company] = await tx
    .select({ timeZone: companies.timeZone })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  const today = localDay(new Date(), company?.timeZone ?? "UTC"); // empty until set-up is finished
  const people = await loadPeople(tx, actor, today, id);
  return Promise.all(people.map(async ({ person, photo, terms, items }) => ({
    id: person.id,
    fullName: person.fullName,
    email: person.email,
    idNumber: person.idNumber,
    jobTitle: terms.jobTitle,
    startDate: person.startDate,
    leavingDate: person.leavingDate,
    status: hasLeft(person, today) ? "inactive" as const : "active" as const,
    basicSalaryMinor: terms.basicSalaryMinor,
    currency: terms.currency,
    photoUrl: await imageUrl(photo),
    payItems: items.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.kind,
      taxable: item.taxable,
      reducesTaxable: item.reducesTaxable,
      amountMinor: item.amountMinor,
    })),
  })));
}

export function listEmployees(tx: Transaction, actor: Actor) {
  return readEmployees(tx, actor);
}

export async function getEmployee(tx: Transaction, actor: Actor, id: string): Promise<Employee> {
  const [employee] = await readEmployees(tx, actor, id);
  if (!employee) throw notFound();
  return employee;
}

async function getCurrency(tx: Transaction, actor: Actor): Promise<string> {
  const [company] = await tx
    .select({ currency: companies.currency })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  if (!company?.currency) {
    throw new Problem("conflict", "setup_required", "Finish setting up your company first.");
  }
  return company.currency;
}

export async function createEmployee(tx: Transaction, actor: Actor, input: NewEmployee): Promise<Employee> {
  const currency = await getCurrency(tx, actor);
  const { companyId } = actor;
  let id: string;
  try {
    const [created] = await tx
      .insert(employees)
      .values({
        companyId,
        fullName: input.fullName,
        email: input.email,
        idNumber: input.idNumber,
        startDate: input.startDate,
      })
      .returning({ id: employees.id });
    id = created.id;
  } catch (error) {
    throw brokeUniqueRule(error, "employees_email_key") ? emailTaken() : error;
  }
  await tx.insert(employmentTerms).values({
    companyId,
    employeeId: id,
    validFrom: input.startDate,
    jobTitle: input.jobTitle,
    basicSalaryMinor: input.basicSalaryMinor,
    currency,
    createdBy: actor.uid,
  });
  return getEmployee(tx, actor, id);
}

// Marking someone as having left also ends their HR or payroll access, and
// undoing it brings that back. Only the owner may do either.
async function checkMayEndEmployment(tx: Transaction, actor: Actor, id: string) {
  if (actor.role === "owner") return;
  const [teamMember] = await tx
    .select({ uid: memberships.firebaseUid })
    .from(memberships)
    .where(and(
      eq(memberships.companyId, actor.companyId), eq(memberships.employeeId, id), ne(memberships.role, "employee")
    ));
  if (teamMember) {
    throw new Problem("forbidden", "owner_only", "This person is on your team, so only the company owner can change this.");
  }
}

export async function updateEmployee(tx: Transaction, actor: Actor, id: string, input: EmployeeChanges) {
  if (input.status !== undefined || input.leavingDate !== undefined) await checkMayEndEmployment(tx, actor, id);
  const changes = input.status === "active" ? { ...input, leavingDate: null } : input;
  if (changes.leavingDate) {
    const employee = await getEmployee(tx, actor, id);
    if (changes.leavingDate < employee.startDate) {
      throw new Problem("invalid", "invalid_input", "The last working day cannot be before the start date.");
    }
  }
  try {
    const changed = await tx
      .update(employees)
      .set(changes)
      .where(and(eq(employees.companyId, actor.companyId), eq(employees.id, id)))
      .returning({ id: employees.id });
    if (changed.length === 0) throw notFound();
  } catch (error) {
    throw brokeUniqueRule(error, "employees_email_key") ? emailTaken() : error;
  }
  return getEmployee(tx, actor, id);
}

export async function listTerms(tx: Transaction, actor: Actor, id: string): Promise<EmploymentTerms[]> {
  const terms = await tx
    .select()
    .from(employmentTerms)
    .where(and(eq(employmentTerms.companyId, actor.companyId), eq(employmentTerms.employeeId, id)));
  if (terms.length === 0) throw notFound();
  return termsHistory(terms).map(({ validFrom, jobTitle, basicSalaryMinor, currency }) =>
    ({ validFrom, jobTitle, basicSalaryMinor, currency }));
}

// Salary, allowances and deductions are always changed by somebody else.
function refuseOwnPay(actor: Actor, id: string) {
  if (isOwnRecord(actor, id)) {
    throw new Problem("forbidden", "own_pay", "You cannot change your own pay. Ask someone else on your team to do it.");
  }
}

// Finished payslips never change. Months that are not finished use the new terms.
export async function addTerms(tx: Transaction, actor: Actor, id: string, input: NewTerms) {
  refuseOwnPay(actor, id);
  const employee = await getEmployee(tx, actor, id);
  if (input.validFrom < employee.startDate) {
    throw new Problem("invalid", "invalid_input", "The change cannot start before the employee's start date.");
  }
  await tx.insert(employmentTerms).values({
    companyId: actor.companyId, employeeId: id, currency: employee.currency, createdBy: actor.uid, ...input,
  });
  return getEmployee(tx, actor, id);
}

// Locks the employee, so two people adding items at once cannot pass the limit.
async function lockEmployee(tx: Transaction, actor: Actor, id: string) {
  const [locked] = await tx
    .select({ id: employees.id })
    .from(employees)
    .where(and(eq(employees.companyId, actor.companyId), eq(employees.id, id)))
    .for("update");
  if (!locked) throw notFound();
}

export async function addPayItem(tx: Transaction, actor: Actor, employeeId: string, input: NewPayItem) {
  refuseOwnPay(actor, employeeId);
  await lockEmployee(tx, actor, employeeId);
  const employee = await getEmployee(tx, actor, employeeId);
  // As before, adding an identical item again changes nothing.
  const isSame = employee.payItems.some((item) =>
    item.name === input.name && item.kind === input.kind && item.taxable === input.taxable
    && item.reducesTaxable === input.reducesTaxable && item.amountMinor === input.amountMinor);
  if (isSame) return employee;
  if (employee.payItems.length >= MAX_PAY_ITEMS) {
    throw new Problem("conflict", "too_many_pay_items", `An employee can have at most ${MAX_PAY_ITEMS} pay items.`);
  }
  await tx.insert(payItems).values({
    companyId: actor.companyId, employeeId, currency: employee.currency, ...input,
  });
  return getEmployee(tx, actor, employeeId);
}

// Ends the item instead of deleting it, so its history stays.
export async function endPayItem(tx: Transaction, actor: Actor, employeeId: string, itemId: string) {
  refuseOwnPay(actor, employeeId);
  await tx
    .update(payItems)
    .set({ endedAt: new Date() })
    .where(and(
      eq(payItems.companyId, actor.companyId),
      eq(payItems.employeeId, employeeId),
      eq(payItems.id, itemId),
      isNull(payItems.endedAt)
    ));
  return getEmployee(tx, actor, employeeId);
}
