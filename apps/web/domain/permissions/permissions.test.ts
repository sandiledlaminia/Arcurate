import { describe, expect, it } from "vitest";
import { can, mayAct, permissions, type Permission, type Role } from "./permissions";

// Written out by hand from firestore.rules, not derived from the code, so a
// mistake in the permission map shows up here.
const roles: Role[] = ["owner", "payroll", "hr", "employee"];

function allowed(permission: Permission) {
  return roles.filter((role) => can(role, permission)).join(" ");
}

describe("permissions carried over from firestore.rules", () => {
  it.each<[Permission, string]>([
    ["company.read", "owner payroll hr employee"],
    ["company.update", "owner"],
    ["team.manage", "owner"], // new, see C11 in the migration plan
    ["team.invite", "owner hr"], // new, see C12
    ["employees.read", "owner payroll hr"],
    ["employees.update", "owner payroll hr"],
    ["payroll.read", "owner payroll"],
    ["payroll.finalise", "owner payroll"],
    ["settings.payroll.update", "owner payroll hr"],
    ["settings.calendar.update", "owner payroll hr"],
    ["settings.appearance.update", "owner hr"],
    ["settings.attendance.read", "owner hr"],
    ["settings.notifications.read", "owner hr"],
    ["settings.leaveTypes.read", "owner payroll hr employee"],
    ["leave.read", "owner hr"],
    ["leave.review", "owner hr"],
    ["calendar.create", "owner payroll hr"],
    ["attendance.review", "owner hr"],
    ["attendance.tags.create", "owner hr"],
    ["files.logo.update", "owner"],
    ["own.payslips.read", "employee"],
    ["own.leave.create", "employee"],
  ])("%s is allowed for: %s", (permission, expected) => {
    expect(allowed(permission)).toBe(expected);
  });

  it("gives a portal to anyone with an employee record, and to nobody else", () => {
    for (const role of roles) {
      expect(mayAct({ role, employeeId: "e1" }, "own.payslips.read")).toBe(true);
      expect(mayAct({ role, employeeId: null }, "own.payslips.read")).toBe(false);
    }
    expect(mayAct({ role: "hr", employeeId: "e1" }, "payroll.read")).toBe(false);
  });

  it("gives employees nothing beyond their own records and shared reads", () => {
    const granted = (Object.keys(permissions) as Permission[]).filter(
      (permission) => can("employee", permission) && !permission.startsWith("own.")
    );
    expect(granted.sort()).toEqual([
      "calendar.read",
      "company.read",
      "files.logo.read",
      "settings.appearance.read",
      "settings.calendar.read",
      "settings.leaveTypes.read",
    ]);
  });
});
