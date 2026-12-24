// Who may do what. This replaces the role checks in firestore.rules.
// See section 8 of docs/MIGRATION-PLAN.md for how each rule was carried over.
//
// "employee" here means an active employee with a verified email. Actions that
// start with "own" only ever apply to that employee's own records.

export type Role = "owner" | "payroll" | "hr" | "employee";

// The signed-in person, after the server has looked them up in the database.
export type Actor = {
  uid: string;
  email: string;
  companyId: string;
  role: Role;
  employeeId: string | null; // only set for employees
};

const EVERYONE = ["owner", "payroll", "hr", "employee"] as const;
const MANAGERS = ["owner", "payroll", "hr"] as const; // canManageEmployees
const PAYROLL = ["owner", "payroll"] as const; // canRunPayroll
const REVIEWERS = ["owner", "hr"] as const; // canReviewLeave
const OWNER = ["owner"] as const;
const EMPLOYEE = ["employee"] as const;

export const permissions = {
  "company.read": EVERYONE,
  "company.update": OWNER,
  "company.setup": OWNER,

  "team.manage": OWNER,

  "settings.appearance.read": EVERYONE,
  "settings.appearance.update": REVIEWERS,
  "settings.leaveTypes.read": EVERYONE,
  "settings.leaveTypes.update": REVIEWERS,
  "settings.calendar.read": EVERYONE,
  "settings.calendar.update": MANAGERS,
  "settings.attendance.read": REVIEWERS,
  "settings.attendance.update": REVIEWERS,
  "settings.notifications.read": REVIEWERS,
  "settings.notifications.update": REVIEWERS,
  "settings.payroll.read": MANAGERS,
  "settings.payroll.update": MANAGERS,

  "employees.read": MANAGERS,
  "employees.create": MANAGERS,
  "employees.update": MANAGERS,

  "payroll.preview": PAYROLL,
  "payroll.read": PAYROLL,
  "payroll.finalise": PAYROLL,

  "leave.read": REVIEWERS,
  "leave.review": REVIEWERS,
  "leaveNotifications.read": REVIEWERS,
  "leaveNotifications.markRead": REVIEWERS,

  "calendar.read": EVERYONE,
  "calendar.create": MANAGERS,

  "attendance.read": REVIEWERS,
  "attendance.review": REVIEWERS,
  "attendance.tags.read": REVIEWERS,
  "attendance.tags.create": REVIEWERS,
  "attendance.tags.revoke": REVIEWERS,

  "own.profile.read": EMPLOYEE,
  "own.payslips.read": EMPLOYEE,
  "own.leave.read": EMPLOYEE,
  "own.leave.create": EMPLOYEE,
  "own.attendance.create": EMPLOYEE,
  "own.timesheets.read": EMPLOYEE,
  "own.timesheets.update": EMPLOYEE,

  "files.photo.read": MANAGERS,
  "files.photo.update": MANAGERS,
  "files.logo.read": EVERYONE,
  "files.logo.update": OWNER,
  "files.leaveAttachment.read": REVIEWERS,
  "own.photo.read": EMPLOYEE,
  "own.leaveAttachment.read": EMPLOYEE,
  "own.leaveAttachment.create": EMPLOYEE,
} satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof permissions;

export function can(role: Role, permission: Permission): boolean {
  return (permissions[permission] as readonly Role[]).includes(role);
}
