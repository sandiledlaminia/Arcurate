// The company-wide settings: what is allowed, and what applies when a company
// has not saved any. Limits match firestore.rules.
import { z } from "zod";
import { COUNTRY_CODES } from "../countries/countries";

export const APPEARANCE_COLORS = ["original", "red", "blue", "green", "purple", "orange"] as const;
export const CORNER_STYLES = ["square", "rounded"] as const;

export const appearanceSchema = z.strictObject({
  color: z.enum(APPEARANCE_COLORS),
  corners: z.enum(CORNER_STYLES),
});
export type Appearance = z.infer<typeof appearanceSchema>;
export const DEFAULT_APPEARANCE: Appearance = { color: "original", corners: "square" };

export const calendarSettingsSchema = z.strictObject({
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  includeWeekendsInLeaveDayCount: z.boolean(),
  // Chooses which public holidays to show. Empty means none.
  countryCode: z.enum(["", ...COUNTRY_CODES]),
});
export type CalendarSettings = z.infer<typeof calendarSettingsSchema>;
export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  weekStartsOn: 1,
  includeWeekendsInLeaveDayCount: true,
  countryCode: "",
};

export const attendanceSettingsSchema = z.strictObject({
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time, such as 08:00."),
  workdays: z
    .array(z.int().min(0).max(6))
    .min(1, "Choose at least one working day.")
    .refine((days) => new Set(days).size === days.length, "Each day can only be chosen once."),
  dailyHours: z
    .number()
    .gt(0, "Enter more than 0 hours.")
    .max(24, "Enter 24 hours or fewer.")
    .refine((hours) => Math.abs(hours * 100 - Math.round(hours * 100)) < 1e-9, "Use at most two decimal places."),
});
export type AttendanceSettings = z.infer<typeof attendanceSettingsSchema>;

export const notificationSettingsSchema = z.strictObject({ inAppLeaveRequests: z.boolean() });
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { inAppLeaveRequests: true };

export const leaveTypeSettingsSchema = z.strictObject({ sickEnabled: z.boolean(), otherEnabled: z.boolean() });
export type LeaveTypeSettings = z.infer<typeof leaveTypeSettingsSchema>;
export const DEFAULT_LEAVE_TYPE_SETTINGS: LeaveTypeSettings = { sickEnabled: true, otherEnabled: true };
