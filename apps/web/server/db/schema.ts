// Every table in the database, described for Drizzle.
//
// Change this file, then run "npm run db:generate" to create a migration.
// Row-level security policies, permissions and triggers cannot be fully
// described here. They live in migrations/0001_security.sql.
//
// Rules for a new table:
// - it has company_id, and calls .enableRLS()
// - its foreign keys include company_id, so a row can never point at another
//   company's data (PostgreSQL skips row-level security for foreign keys)
// - it gets a policy and permissions in a new migration
// tests/schema.db.test.ts fails if any of these are forgotten.

import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  type PgTableExtraConfigValue,
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// PostgreSQL's own number for a transaction. Used to lock finished pay runs.
const xid8 = customType<{ data: string }>({ dataType: () => "xid8" });

// Money is always a whole number of minor units (cents), never a decimal.
const minor = (name: string) => bigint(name, { mode: "number" });
const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment("created_at").notNull().defaultNow();
const updatedAt = () => moment("updated_at").notNull().defaultNow();
const companyId = () =>
  uuid("company_id").notNull().references((): AnyPgColumn => companies.id);

const PERIOD = sql.raw("'^[0-9]{4}-(0[1-9]|1[0-2])$'");
const CURRENCY = sql.raw("'^[A-Z]{3}$'");
const COUNTRY = sql.raw("'^[A-Z]{2}$'");

// ---------------------------------------------------------------------------
// Companies and people
// ---------------------------------------------------------------------------

export const companies = pgTable("companies", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  ownerUid: text("owner_uid").notNull(),
  // "setup" until the owner chooses a country, then "active".
  status: text("status", { enum: ["setup", "active"] }).notNull().default("setup"),
  countryCode: char("country_code", { length: 2 }),
  currency: char("currency", { length: 3 }),
  timeZone: text("time_zone"),
  language: text("language"),
  contactEmail: text("contact_email").notNull().default(""),
  contactPhone: text("contact_phone").notNull().default(""),
  address: text("address").notNull().default(""),
  logoFileId: uuid("logo_file_id"),
  // For teaching, with made-up people. Only server/db/scripts/training.ts sets it.
  isTraining: boolean("is_training").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  check("companies_status_check", sql`${t.status} in ('setup', 'active')`),
  check("companies_name_check", sql`char_length(${t.name}) between 1 and 120`),
  check("companies_contact_check", sql`char_length(${t.contactEmail}) <= 254 and char_length(${t.contactPhone}) <= 40 and char_length(${t.address}) <= 500`),
  check("companies_country_check", sql`${t.countryCode} ~ ${COUNTRY} and ${t.currency} ~ ${CURRENCY}`),
  check("companies_active_check", sql`${t.status} = 'setup' or (${t.countryCode} is not null and ${t.currency} is not null and ${t.timeZone} is not null and ${t.language} is not null)`),
  foreignKey({
    name: "companies_logo_fk",
    columns: [t.id, t.logoFileId],
    foreignColumns: [files.companyId, files.id],
  }),
]).enableRLS();

// Links one Firebase sign-in to one company and one role.
export const memberships = pgTable("memberships", {
  firebaseUid: text("firebase_uid").primaryKey(),
  companyId: companyId(),
  email: text("email").notNull(),
  role: text("role", { enum: ["owner", "payroll", "hr", "employee"] }).notNull(),
  employeeId: uuid("employee_id"),
  // "removed" keeps the row, so there is a record of who had access. A trigger
  // protects the owner, and keeps an employee's portal when their role changes.
  status: text("status", { enum: ["active", "removed"] }).notNull().default("active"),
  changedBy: text("changed_by"),
  changedAt: moment("changed_at"),
  createdAt: createdAt(),
}, (t) => [
  check("memberships_status_check", sql`${t.status} in ('active', 'removed')`),
  check("memberships_role_check", sql`${t.role} in ('owner', 'payroll', 'hr', 'employee')`),
  // The portal needs an employee record. HR and payroll users may have one too.
  check("memberships_employee_check", sql`case ${t.role} when 'employee' then ${t.employeeId} is not null when 'owner' then ${t.employeeId} is null else true end`),
  uniqueIndex("memberships_employee_key").on(t.employeeId), // one login for each employee
  index("memberships_company_idx").on(t.companyId, t.employeeId),
  foreignKey({
    name: "memberships_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();

// Invites someone to join the company's team. They are found by their verified
// email, so the link in the invitation is not a secret.
export const teamInvitations = pgTable("team_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  email: text("email").notNull(),
  role: text("role", { enum: ["payroll", "hr"] }).notNull(),
  status: text("status", { enum: ["pending", "accepted", "cancelled"] }).notNull().default("pending"),
  invitedBy: text("invited_by").notNull(),
  createdAt: createdAt(),
  expiresAt: moment("expires_at").notNull(),
  acceptedBy: text("accepted_by"),
  acceptedAt: moment("accepted_at"),
}, (t) => [
  check("team_invitations_role_check", sql`${t.role} in ('payroll', 'hr')`),
  check("team_invitations_status_check", sql`${t.status} in ('pending', 'accepted', 'cancelled')`),
  check("team_invitations_email_check", sql`char_length(${t.email}) between 4 and 254`),
  uniqueIndex("team_invitations_pending_key").on(t.companyId, sql`lower(${t.email})`).where(sql`${t.status} = 'pending'`),
]).enableRLS();

// One row for each email the app was asked to send. It keeps the daily limits.
export const sentEmails = pgTable("sent_emails", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  kind: text("kind", { enum: ["team_invitation", "portal_activation"] }).notNull(),
  recipient: text("recipient").notNull(),
  sentBy: text("sent_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("sent_emails_company_idx").on(t.companyId, t.createdAt),
  check("sent_emails_kind_check", sql`${t.kind} in ('team_invitation', 'portal_activation')`),
]).enableRLS();

export const employees = pgTable("employees", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  fullName: text("full_name").notNull(),
  email: text("email"),
  idNumber: text("id_number").notNull(),
  startDate: date("start_date").notNull(),
  leavingDate: date("leaving_date"), // the last working day
  status: text("status", { enum: ["active", "inactive"] }).notNull().default("active"),
  dateOfBirth: date("date_of_birth"),
  taxNumber: text("tax_number"),
  paypoint: text("paypoint"),
  grade: text("grade"),
  costCentre: text("cost_centre"),
  photoFileId: uuid("photo_file_id"),
  createdAt: createdAt(),
}, (t): PgTableExtraConfigValue[] => [
  unique("employees_company_id_key").on(t.companyId, t.id),
  uniqueIndex("employees_email_key").on(t.companyId, sql`lower(${t.email})`),
  check("employees_leaving_check", sql`${t.leavingDate} >= ${t.startDate}`),
  check("employees_status_check", sql`${t.status} in ('active', 'inactive')`),
  check("employees_name_check", sql`char_length(${t.fullName}) between 1 and 200`),
  check("employees_email_check", sql`char_length(${t.email}) between 4 and 254`),
  foreignKey({
    name: "employees_photo_fk",
    columns: [t.companyId, t.photoFileId],
    foreignColumns: [files.companyId, files.id],
  }),
]).enableRLS();

// Job and pay history. A change adds a row, so old values are never lost. If two
// rows start on the same day, the one added last is a correction and wins.
export const employmentTerms = pgTable("employment_terms", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  employeeId: uuid("employee_id").notNull(),
  validFrom: date("valid_from").notNull(),
  jobTitle: text("job_title").notNull(),
  basicSalaryMinor: minor("basic_salary_minor").notNull(),
  currency: char("currency", { length: 3 }).notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("employment_terms_employee_idx").on(t.companyId, t.employeeId, t.validFrom),
  check("employment_terms_job_check", sql`char_length(${t.jobTitle}) <= 200`),
  check("employment_terms_salary_check", sql`${t.basicSalaryMinor} >= 0`),
  check("employment_terms_currency_check", sql`${t.currency} ~ ${CURRENCY}`),
  foreignKey({
    name: "employment_terms_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();

// Allowances and deductions that repeat every month until they are ended.
export const payItems = pgTable("pay_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  employeeId: uuid("employee_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["earning", "deduction"] }).notNull(),
  taxable: boolean("taxable").notNull(),
  reducesTaxable: boolean("reduces_taxable").notNull().default(false),
  amountMinor: minor("amount_minor").notNull(),
  currency: char("currency", { length: 3 }).notNull(),
  createdAt: createdAt(),
  endedAt: moment("ended_at"),
}, (t) => [
  index("pay_items_employee_idx").on(t.companyId, t.employeeId),
  check("pay_items_kind_check", sql`${t.kind} in ('earning', 'deduction')`),
  check("pay_items_name_check", sql`char_length(${t.name}) between 1 and 200`),
  check("pay_items_amount_check", sql`${t.amountMinor} >= 0`),
  check("pay_items_currency_check", sql`${t.currency} ~ ${CURRENCY}`),
  foreignKey({
    name: "pay_items_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();

// ---------------------------------------------------------------------------
// Settings: one row per company. No row means "use the defaults".
// ---------------------------------------------------------------------------

const settingsColumns = () => ({
  companyId: companyId().primaryKey(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: updatedAt(),
});

export const appearanceSettings = pgTable("appearance_settings", {
  ...settingsColumns(),
  color: text("color").notNull(),
  corners: text("corners").notNull(),
}, (t) => [
  check("appearance_settings_check", sql`${t.color} in ('original', 'red', 'blue', 'green', 'purple', 'orange') and ${t.corners} in ('square', 'rounded')`),
]).enableRLS();

export const calendarSettings = pgTable("calendar_settings", {
  ...settingsColumns(),
  weekStartsOn: smallint("week_starts_on").notNull(),
  includeWeekendsInLeaveDayCount: boolean("include_weekends_in_leave_day_count").notNull(),
  // Which public holidays to show. Separate from the company's own country,
  // so changing it can never change which tax rules apply.
  holidayCountryCode: char("holiday_country_code", { length: 2 }),
}, (t) => [
  check("calendar_settings_check", sql`${t.weekStartsOn} in (0, 1) and ${t.holidayCountryCode} ~ ${COUNTRY}`),
]).enableRLS();

export const attendanceSettings = pgTable("attendance_settings", {
  ...settingsColumns(),
  startTime: time("start_time", { precision: 0 }).notNull(),
  workdays: smallint("workdays").array().notNull(), // 0 = Sunday
  dailyHours: numeric("daily_hours", { precision: 4, scale: 2, mode: "number" }).notNull(),
}, (t) => [
  check("attendance_settings_check", sql`cardinality(${t.workdays}) between 1 and 7 and ${t.workdays} <@ '{0,1,2,3,4,5,6}'::smallint[] and ${t.dailyHours} > 0 and ${t.dailyHours} <= 24`),
]).enableRLS();

export const notificationSettings = pgTable("notification_settings", {
  ...settingsColumns(),
  inAppLeaveRequests: boolean("in_app_leave_requests").notNull(),
}).enableRLS();

export const leaveTypeSettings = pgTable("leave_type_settings", {
  ...settingsColumns(),
  sickEnabled: boolean("sick_enabled").notNull(),
  otherEnabled: boolean("other_enabled").notNull(),
}).enableRLS();

// Rows are only ever added, so earlier assumptions stay on record.
export const payrollAssumptions = pgTable("payroll_assumptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  validFrom: date("valid_from").notNull(),
  packId: text("pack_id").notNull(),
  settings: jsonb("settings").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("payroll_assumptions_company_idx").on(t.companyId, t.validFrom, t.createdAt),
]).enableRLS();

// ---------------------------------------------------------------------------
// Payroll: the app may add rows here, but never change or delete them.
// ---------------------------------------------------------------------------

export const payRuns = pgTable("pay_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  period: char("period", { length: 7 }).notNull(), // YYYY-MM
  status: text("status", { enum: ["finalized"] }).notNull().default("finalized"),
  countryCode: char("country_code", { length: 2 }).notNull(),
  currency: char("currency", { length: 3 }).notNull(),
  packId: text("pack_id").notNull(),
  packStatus: text("pack_status", { enum: ["draft", "verified"] }).notNull(),
  ratesLabel: text("rates_label").notNull(),
  calculationSettings: jsonb("calculation_settings").notNull(),
  employeeCount: integer("employee_count").notNull(),
  totalGrossMinor: minor("total_gross_minor").notNull(),
  totalPayeMinor: minor("total_paye_minor").notNull(),
  totalEmployeeContributionMinor: minor("total_employee_contribution_minor").notNull(),
  totalNetMinor: minor("total_net_minor").notNull(),
  totalEmployerCostMinor: minor("total_employer_cost_minor").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
  // Set by a trigger. Payslips are only accepted in this same transaction.
  createdXid: xid8("created_xid").notNull().default(sql`pg_current_xact_id()`),
}, (t) => [
  // This is what makes finalising twice safe.
  unique("pay_runs_period_key").on(t.companyId, t.period),
  unique("pay_runs_company_id_key").on(t.companyId, t.id, t.period, t.currency),
  check("pay_runs_period_check", sql`${t.period} ~ ${PERIOD}`),
  check("pay_runs_status_check", sql`${t.status} = 'finalized' and ${t.packStatus} in ('draft', 'verified')`),
  check("pay_runs_currency_check", sql`${t.currency} ~ ${CURRENCY}`),
  check("pay_runs_count_check", sql`${t.employeeCount} > 0`),
]).enableRLS();

export const payslips = pgTable("payslips", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  payRunId: uuid("pay_run_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  period: char("period", { length: 7 }).notNull(),
  currency: char("currency", { length: 3 }).notNull(),
  // The employee's details as they were when the run was finalised.
  fullName: text("full_name").notNull(),
  jobTitle: text("job_title").notNull(),
  idNumber: text("id_number"),
  startDate: date("start_date"),
  dateOfBirth: date("date_of_birth"),
  taxNumber: text("tax_number"),
  paypoint: text("paypoint"),
  grade: text("grade"),
  costCentre: text("cost_centre"),
  basicMinor: minor("basic_minor").notNull(),
  extraTaxableEarningsMinor: minor("extra_taxable_earnings_minor").notNull(),
  extraNonTaxableEarningsMinor: minor("extra_non_taxable_earnings_minor").notNull(),
  grossMinor: minor("gross_minor").notNull(),
  taxableMinor: minor("taxable_minor").notNull(),
  payeMinor: minor("paye_minor").notNull(),
  employeeContributionMinor: minor("employee_contribution_minor").notNull(),
  employerContributionMinor: minor("employer_contribution_minor").notNull(),
  otherDeductionsMinor: minor("other_deductions_minor").notNull(),
  netMinor: minor("net_minor").notNull(),
  employerCostMinor: minor("employer_cost_minor").notNull(),
  lines: jsonb("lines").notNull(),
  ratesLabel: text("rates_label").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("payslips_run_employee_key").on(t.companyId, t.payRunId, t.employeeId),
  index("payslips_employee_idx").on(t.companyId, t.employeeId, t.period),
  foreignKey({
    name: "payslips_run_fk",
    columns: [t.companyId, t.payRunId, t.period, t.currency],
    foreignColumns: [payRuns.companyId, payRuns.id, payRuns.period, payRuns.currency],
  }),
  foreignKey({
    name: "payslips_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();

// ---------------------------------------------------------------------------
// Leave and calendar
// ---------------------------------------------------------------------------

export const leaveRequests = pgTable("leave_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  employeeId: uuid("employee_id").notNull(),
  employeeName: text("employee_name").notNull(),
  requestedBy: text("requested_by").notNull(),
  leaveType: text("leave_type", { enum: ["annual", "sick", "other"] }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["pending", "approved", "declined"] }).notNull().default("pending"),
  attachmentFileId: uuid("attachment_file_id"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: moment("reviewed_at"),
  createdAt: createdAt(),
}, (t) => [
  unique("leave_requests_company_id_key").on(t.companyId, t.id),
  index("leave_requests_employee_idx").on(t.companyId, t.employeeId, t.createdAt),
  index("leave_requests_created_idx").on(t.companyId, t.createdAt),
  check("leave_requests_type_check", sql`${t.leaveType} in ('annual', 'sick', 'other')`),
  check("leave_requests_dates_check", sql`${t.startDate} <= ${t.endDate}`),
  check("leave_requests_reason_check", sql`char_length(${t.reason}) between 1 and 1000`),
  check("leave_requests_review_check", sql`${t.status} in ('pending', 'approved', 'declined') and (${t.status} = 'pending') = (${t.reviewedBy} is null) and (${t.reviewedBy} is null) = (${t.reviewedAt} is null)`),
  foreignKey({
    name: "leave_requests_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
  foreignKey({
    name: "leave_requests_attachment_fk",
    columns: [t.companyId, t.attachmentFileId],
    foreignColumns: [files.companyId, files.id],
  }),
]).enableRLS();

// Which leave notifications each reviewer has read.
export const leaveNotificationReads = pgTable("leave_notification_reads", {
  companyId: companyId(),
  firebaseUid: text("firebase_uid").notNull(),
  leaveRequestId: uuid("leave_request_id").notNull(),
  readAt: moment("read_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.companyId, t.firebaseUid, t.leaveRequestId] }),
  foreignKey({
    name: "leave_notification_reads_request_fk",
    columns: [t.companyId, t.leaveRequestId],
    foreignColumns: [leaveRequests.companyId, leaveRequests.id],
  }),
]).enableRLS();

export const calendarEvents = pgTable("calendar_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  title: text("title").notNull(),
  category: text("category", { enum: ["company", "holiday", "training", "birthday"] }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  description: text("description").notNull().default(""),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("calendar_events_company_idx").on(t.companyId, t.startDate),
  check("calendar_events_text_check", sql`char_length(${t.title}) between 1 and 120 and char_length(${t.description}) <= 500`),
  check("calendar_events_category_check", sql`${t.category} in ('company', 'holiday', 'training', 'birthday')`),
  check("calendar_events_dates_check", sql`${t.startDate} <= ${t.endDate}`),
]).enableRLS();

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export const attendanceTags = pgTable("attendance_tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("attendance_tags_company_id_key").on(t.companyId, t.id),
  check("attendance_tags_name_check", sql`char_length(${t.name}) between 1 and 120`),
]).enableRLS();

export const attendanceRecords = pgTable("attendance_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  employeeId: uuid("employee_id").notNull(),
  employeeName: text("employee_name").notNull(),
  firebaseUid: text("firebase_uid").notNull(),
  day: date("day").notNull(),
  checkInAt: moment("check_in_at").notNull(),
  checkInRequestId: text("check_in_request_id").notNull(),
  checkInTagId: uuid("check_in_tag_id"), // empty means the button was used
  checkOutAt: moment("check_out_at"),
  checkOutRequestId: text("check_out_request_id"),
  checkOutTagId: uuid("check_out_tag_id"),
  verification: text("verification", { enum: ["unverified"] }).notNull().default("unverified"),
  reviewStatus: text("review_status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: moment("reviewed_at"),
}, (t) => [
  // One check-in and one check-out per employee per day.
  unique("attendance_records_day_key").on(t.companyId, t.employeeId, t.day),
  index("attendance_records_company_day_idx").on(t.companyId, t.day),
  check("attendance_records_verification_check", sql`${t.verification} = 'unverified'`),
  check("attendance_records_checkout_check", sql`(${t.checkOutAt} is null) = (${t.checkOutRequestId} is null)`),
  check("attendance_records_review_check", sql`${t.reviewStatus} in ('pending', 'approved', 'rejected') and (${t.reviewStatus} = 'pending') = (${t.reviewedBy} is null) and (${t.reviewedBy} is null) = (${t.reviewedAt} is null)`),
  foreignKey({
    name: "attendance_records_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
  foreignKey({
    name: "attendance_records_in_tag_fk",
    columns: [t.companyId, t.checkInTagId],
    foreignColumns: [attendanceTags.companyId, attendanceTags.id],
  }),
  foreignKey({
    name: "attendance_records_out_tag_fk",
    columns: [t.companyId, t.checkOutTagId],
    foreignColumns: [attendanceTags.companyId, attendanceTags.id],
  }),
]).enableRLS();

// Remembers each clock-in request, so a retry gets the same answer.
export const attendanceRequests = pgTable("attendance_requests", {
  companyId: companyId(),
  firebaseUid: text("firebase_uid").notNull(),
  requestId: text("request_id").notNull(),
  employeeId: uuid("employee_id").notNull(),
  tagId: uuid("tag_id"),
  requestedAction: text("requested_action", { enum: ["check-in", "check-out"] }),
  action: text("action", { enum: ["check-in", "check-out", "duplicate", "complete"] }).notNull(),
  day: date("day").notNull(),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.companyId, t.firebaseUid, t.requestId] }),
  check("attendance_requests_id_check", sql`${t.requestId} ~ '^[A-Za-z0-9_-]{1,128}$'`),
  // Either a door tag was tapped or a button was pressed, never both.
  check("attendance_requests_source_check", sql`(${t.tagId} is null) = (${t.requestedAction} is not null)`),
  check("attendance_requests_action_check", sql`${t.requestedAction} in ('check-in', 'check-out') and ${t.action} in ('check-in', 'check-out', 'duplicate', 'complete')`),
  foreignKey({
    name: "attendance_requests_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
  foreignKey({
    name: "attendance_requests_tag_fk",
    columns: [t.companyId, t.tagId],
    foreignColumns: [attendanceTags.companyId, attendanceTags.id],
  }),
]).enableRLS();

export const timesheets = pgTable("timesheets", {
  companyId: companyId(),
  employeeId: uuid("employee_id").notNull(),
  day: date("day").notNull(),
  hours: numeric("hours", { precision: 4, scale: 2, mode: "number" }).notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: updatedAt(),
}, (t) => [
  primaryKey({ columns: [t.companyId, t.employeeId, t.day] }),
  index("timesheets_company_day_idx").on(t.companyId, t.day),
  check("timesheets_hours_check", sql`${t.hours} between 0 and 24`),
  foreignKey({
    name: "timesheets_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();

// ---------------------------------------------------------------------------
// Files: details only. The file itself will be in Cloudflare R2 (phase 5).
// ---------------------------------------------------------------------------

export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: companyId(),
  purpose: text("purpose", { enum: ["profile_photo", "company_logo", "leave_attachment"] }).notNull(),
  employeeId: uuid("employee_id"),
  objectKey: text("object_key").notNull().unique(),
  originalName: text("original_name").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  status: text("status", { enum: ["pending", "ready", "removed"] }).notNull().default("pending"),
  uploadedBy: text("uploaded_by").notNull(),
  createdAt: createdAt(),
}, (t): PgTableExtraConfigValue[] => [
  unique("files_company_id_key").on(t.companyId, t.id),
  check("files_purpose_check", sql`${t.purpose} in ('profile_photo', 'company_logo', 'leave_attachment')`),
  // A logo belongs to the company. Everything else belongs to an employee.
  check("files_employee_check", sql`(${t.purpose} = 'company_logo') = (${t.employeeId} is null)`),
  check("files_status_check", sql`${t.status} in ('pending', 'ready', 'removed')`),
  check("files_name_check", sql`char_length(${t.originalName}) between 1 and 255`),
  check("files_size_check", sql`${t.sizeBytes} between 1 and 5242880`),
  foreignKey({
    name: "files_employee_fk",
    columns: [t.companyId, t.employeeId],
    foreignColumns: [employees.companyId, employees.id],
  }),
]).enableRLS();
