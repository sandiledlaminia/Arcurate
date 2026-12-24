// Whether someone works for the company at a given time. Days are YYYY-MM-DD.
//
// "inactive" ends portal access at once. The leaving date decides pay and
// attendance. Older records may be inactive without a leaving date.

export type Employment = { startDate: string; leavingDate: string | null; status: "active" | "inactive" };

export function hasLeft(person: Pick<Employment, "leavingDate" | "status">, today: string): boolean {
  return person.status === "inactive" || (person.leavingDate !== null && person.leavingDate < today);
}

// Includes someone who left during the month, so they get a last payslip.
export function isPaidFor(person: Employment, firstDay: string, lastDay: string): boolean {
  if (person.startDate > lastDay) return false;
  return person.leavingDate ? person.leavingDate >= firstDay : person.status === "active";
}

export function isPartMonth(person: Employment, firstDay: string, lastDay: string): boolean {
  return person.startDate > firstDay || (person.leavingDate !== null && person.leavingDate < lastDay);
}
