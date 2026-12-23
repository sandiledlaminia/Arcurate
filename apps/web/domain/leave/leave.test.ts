import { expect, it } from "vitest";
import { isLeaveTypeEnabled, newLeaveRequestSchema } from "./leave";

const request = { leaveType: "annual", startDate: "2027-03-01", endDate: "2027-03-01", reason: " Family " };

it("accepts a one-day request and tidies the reason", () => {
  expect(newLeaveRequestSchema.parse(request).reason).toBe("Family");
});

it.each([
  { startDate: "2027-03-02" }, // after the last day
  { endDate: "2027-02-30" }, // not a real date
  { reason: "   " },
  { reason: "x".repeat(1001) },
  { leaveType: "study" },
  { status: "approved" }, // employees cannot approve their own request
  { employeeId: "someone-else" },
])("refuses %o", (change) => {
  expect(newLeaveRequestSchema.safeParse({ ...request, ...change }).success).toBe(false);
});

it("always allows annual leave, and others only when switched on", () => {
  const off = { sickEnabled: false, otherEnabled: false };
  expect(isLeaveTypeEnabled("annual", off)).toBe(true);
  expect(isLeaveTypeEnabled("sick", off)).toBe(false);
  expect(isLeaveTypeEnabled("other", { ...off, otherEnabled: true })).toBe(true);
});
