CREATE TABLE "appearance_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"color" text NOT NULL,
	"corners" text NOT NULL,
	CONSTRAINT "appearance_settings_check" CHECK ("appearance_settings"."color" in ('original', 'red', 'blue', 'green', 'purple', 'orange') and "appearance_settings"."corners" in ('square', 'rounded'))
);
--> statement-breakpoint
ALTER TABLE "appearance_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"employee_name" text NOT NULL,
	"firebase_uid" text NOT NULL,
	"day" date NOT NULL,
	"check_in_at" timestamp with time zone NOT NULL,
	"check_in_request_id" text NOT NULL,
	"check_in_tag_id" uuid,
	"check_out_at" timestamp with time zone,
	"check_out_request_id" text,
	"check_out_tag_id" uuid,
	"verification" text DEFAULT 'unverified' NOT NULL,
	"review_status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "attendance_records_day_key" UNIQUE("company_id","employee_id","day"),
	CONSTRAINT "attendance_records_verification_check" CHECK ("attendance_records"."verification" = 'unverified'),
	CONSTRAINT "attendance_records_checkout_check" CHECK (("attendance_records"."check_out_at" is null) = ("attendance_records"."check_out_request_id" is null)),
	CONSTRAINT "attendance_records_review_check" CHECK ("attendance_records"."review_status" in ('pending', 'approved', 'rejected') and ("attendance_records"."review_status" = 'pending') = ("attendance_records"."reviewed_by" is null) and ("attendance_records"."reviewed_by" is null) = ("attendance_records"."reviewed_at" is null))
);
--> statement-breakpoint
ALTER TABLE "attendance_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance_requests" (
	"company_id" uuid NOT NULL,
	"firebase_uid" text NOT NULL,
	"request_id" text NOT NULL,
	"employee_id" uuid NOT NULL,
	"tag_id" uuid,
	"requested_action" text,
	"action" text NOT NULL,
	"day" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_requests_company_id_firebase_uid_request_id_pk" PRIMARY KEY("company_id","firebase_uid","request_id"),
	CONSTRAINT "attendance_requests_id_check" CHECK ("attendance_requests"."request_id" ~ '^[A-Za-z0-9_-]{1,128}$'),
	CONSTRAINT "attendance_requests_source_check" CHECK (("attendance_requests"."tag_id" is null) = ("attendance_requests"."requested_action" is not null)),
	CONSTRAINT "attendance_requests_action_check" CHECK ("attendance_requests"."requested_action" in ('check-in', 'check-out') and "attendance_requests"."action" in ('check-in', 'check-out', 'duplicate', 'complete'))
);
--> statement-breakpoint
ALTER TABLE "attendance_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"start_time" time(0) NOT NULL,
	"workdays" smallint[] NOT NULL,
	"daily_hours" numeric(4, 2) NOT NULL,
	CONSTRAINT "attendance_settings_check" CHECK (cardinality("attendance_settings"."workdays") between 1 and 7 and "attendance_settings"."workdays" <@ '{0,1,2,3,4,5,6}'::smallint[] and "attendance_settings"."daily_hours" > 0 and "attendance_settings"."daily_hours" <= 24)
);
--> statement-breakpoint
ALTER TABLE "attendance_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "attendance_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_tags_company_id_key" UNIQUE("company_id","id"),
	CONSTRAINT "attendance_tags_name_check" CHECK (char_length("attendance_tags"."name") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "attendance_tags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_events_text_check" CHECK (char_length("calendar_events"."title") between 1 and 120 and char_length("calendar_events"."description") <= 500),
	CONSTRAINT "calendar_events_category_check" CHECK ("calendar_events"."category" in ('company', 'holiday', 'training', 'birthday')),
	CONSTRAINT "calendar_events_dates_check" CHECK ("calendar_events"."start_date" <= "calendar_events"."end_date")
);
--> statement-breakpoint
ALTER TABLE "calendar_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "calendar_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"week_starts_on" smallint NOT NULL,
	"include_weekends_in_leave_day_count" boolean NOT NULL,
	"holiday_country_code" char(2),
	CONSTRAINT "calendar_settings_check" CHECK ("calendar_settings"."week_starts_on" in (0, 1) and "calendar_settings"."holiday_country_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
ALTER TABLE "calendar_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"owner_uid" text NOT NULL,
	"status" text DEFAULT 'setup' NOT NULL,
	"country_code" char(2),
	"currency" char(3),
	"time_zone" text,
	"language" text,
	"contact_email" text DEFAULT '' NOT NULL,
	"contact_phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"logo_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_status_check" CHECK ("companies"."status" in ('setup', 'active')),
	CONSTRAINT "companies_name_check" CHECK (char_length("companies"."name") between 1 and 120),
	CONSTRAINT "companies_contact_check" CHECK (char_length("companies"."contact_email") <= 254 and char_length("companies"."contact_phone") <= 40 and char_length("companies"."address") <= 500),
	CONSTRAINT "companies_country_check" CHECK ("companies"."country_code" ~ '^[A-Z]{2}$' and "companies"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "companies_active_check" CHECK ("companies"."status" = 'setup' or ("companies"."country_code" is not null and "companies"."currency" is not null and "companies"."time_zone" is not null and "companies"."language" is not null))
);
--> statement-breakpoint
ALTER TABLE "companies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"email" text,
	"id_number" text NOT NULL,
	"start_date" date NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"date_of_birth" date,
	"tax_number" text,
	"paypoint" text,
	"grade" text,
	"cost_centre" text,
	"photo_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_company_id_key" UNIQUE("company_id","id"),
	CONSTRAINT "employees_status_check" CHECK ("employees"."status" in ('active', 'inactive')),
	CONSTRAINT "employees_name_check" CHECK (char_length("employees"."full_name") between 1 and 200),
	CONSTRAINT "employees_email_check" CHECK (char_length("employees"."email") between 4 and 254)
);
--> statement-breakpoint
ALTER TABLE "employees" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "employment_terms" (
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"valid_from" date NOT NULL,
	"job_title" text NOT NULL,
	"basic_salary_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employment_terms_company_id_employee_id_valid_from_pk" PRIMARY KEY("company_id","employee_id","valid_from"),
	CONSTRAINT "employment_terms_job_check" CHECK (char_length("employment_terms"."job_title") <= 200),
	CONSTRAINT "employment_terms_salary_check" CHECK ("employment_terms"."basic_salary_minor" >= 0),
	CONSTRAINT "employment_terms_currency_check" CHECK ("employment_terms"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "employment_terms" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"employee_id" uuid,
	"object_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "files_company_id_key" UNIQUE("company_id","id"),
	CONSTRAINT "files_purpose_check" CHECK ("files"."purpose" in ('profile_photo', 'company_logo', 'leave_attachment')),
	CONSTRAINT "files_employee_check" CHECK (("files"."purpose" = 'company_logo') = ("files"."employee_id" is null)),
	CONSTRAINT "files_status_check" CHECK ("files"."status" in ('pending', 'ready', 'removed')),
	CONSTRAINT "files_name_check" CHECK (char_length("files"."original_name") between 1 and 255),
	CONSTRAINT "files_size_check" CHECK ("files"."size_bytes" between 1 and 5242880)
);
--> statement-breakpoint
ALTER TABLE "files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leave_notification_reads" (
	"company_id" uuid NOT NULL,
	"firebase_uid" text NOT NULL,
	"leave_request_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leave_notification_reads_company_id_firebase_uid_leave_request_id_pk" PRIMARY KEY("company_id","firebase_uid","leave_request_id")
);
--> statement-breakpoint
ALTER TABLE "leave_notification_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"employee_name" text NOT NULL,
	"requested_by" text NOT NULL,
	"leave_type" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attachment_file_id" uuid,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leave_requests_company_id_key" UNIQUE("company_id","id"),
	CONSTRAINT "leave_requests_type_check" CHECK ("leave_requests"."leave_type" in ('annual', 'sick', 'other')),
	CONSTRAINT "leave_requests_dates_check" CHECK ("leave_requests"."start_date" <= "leave_requests"."end_date"),
	CONSTRAINT "leave_requests_reason_check" CHECK (char_length("leave_requests"."reason") between 1 and 1000),
	CONSTRAINT "leave_requests_review_check" CHECK ("leave_requests"."status" in ('pending', 'approved', 'declined') and ("leave_requests"."status" = 'pending') = ("leave_requests"."reviewed_by" is null) and ("leave_requests"."reviewed_by" is null) = ("leave_requests"."reviewed_at" is null))
);
--> statement-breakpoint
ALTER TABLE "leave_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leave_type_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sick_enabled" boolean NOT NULL,
	"other_enabled" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leave_type_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "memberships" (
	"firebase_uid" text PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"employee_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_role_check" CHECK ("memberships"."role" in ('owner', 'payroll', 'hr', 'employee')),
	CONSTRAINT "memberships_employee_check" CHECK (("memberships"."role" = 'employee') = ("memberships"."employee_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"in_app_leave_requests" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pay_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"taxable" boolean NOT NULL,
	"reduces_taxable" boolean DEFAULT false NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "pay_items_kind_check" CHECK ("pay_items"."kind" in ('earning', 'deduction')),
	CONSTRAINT "pay_items_name_check" CHECK (char_length("pay_items"."name") between 1 and 200),
	CONSTRAINT "pay_items_amount_check" CHECK ("pay_items"."amount_minor" >= 0),
	CONSTRAINT "pay_items_currency_check" CHECK ("pay_items"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "pay_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pay_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"period" char(7) NOT NULL,
	"status" text DEFAULT 'finalized' NOT NULL,
	"country_code" char(2) NOT NULL,
	"currency" char(3) NOT NULL,
	"pack_id" text NOT NULL,
	"pack_status" text NOT NULL,
	"rates_label" text NOT NULL,
	"calculation_settings" jsonb NOT NULL,
	"employee_count" integer NOT NULL,
	"total_gross_minor" bigint NOT NULL,
	"total_paye_minor" bigint NOT NULL,
	"total_employee_contribution_minor" bigint NOT NULL,
	"total_net_minor" bigint NOT NULL,
	"total_employer_cost_minor" bigint NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL,
	CONSTRAINT "pay_runs_period_key" UNIQUE("company_id","period"),
	CONSTRAINT "pay_runs_company_id_key" UNIQUE("company_id","id","period","currency"),
	CONSTRAINT "pay_runs_period_check" CHECK ("pay_runs"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "pay_runs_status_check" CHECK ("pay_runs"."status" = 'finalized' and "pay_runs"."pack_status" in ('draft', 'verified')),
	CONSTRAINT "pay_runs_currency_check" CHECK ("pay_runs"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "pay_runs_count_check" CHECK ("pay_runs"."employee_count" > 0)
);
--> statement-breakpoint
ALTER TABLE "pay_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payroll_assumptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"valid_from" date NOT NULL,
	"pack_id" text NOT NULL,
	"settings" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payroll_assumptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"pay_run_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"period" char(7) NOT NULL,
	"currency" char(3) NOT NULL,
	"full_name" text NOT NULL,
	"job_title" text NOT NULL,
	"id_number" text,
	"start_date" date,
	"date_of_birth" date,
	"tax_number" text,
	"paypoint" text,
	"grade" text,
	"cost_centre" text,
	"basic_minor" bigint NOT NULL,
	"extra_taxable_earnings_minor" bigint NOT NULL,
	"extra_non_taxable_earnings_minor" bigint NOT NULL,
	"gross_minor" bigint NOT NULL,
	"taxable_minor" bigint NOT NULL,
	"paye_minor" bigint NOT NULL,
	"employee_contribution_minor" bigint NOT NULL,
	"employer_contribution_minor" bigint NOT NULL,
	"other_deductions_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	"employer_cost_minor" bigint NOT NULL,
	"lines" jsonb NOT NULL,
	"rates_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payslips_run_employee_key" UNIQUE("company_id","pay_run_id","employee_id")
);
--> statement-breakpoint
ALTER TABLE "payslips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "timesheets" (
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"day" date NOT NULL,
	"hours" numeric(4, 2) NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timesheets_company_id_employee_id_day_pk" PRIMARY KEY("company_id","employee_id","day"),
	CONSTRAINT "timesheets_hours_check" CHECK ("timesheets"."hours" between 0 and 24)
);
--> statement-breakpoint
ALTER TABLE "timesheets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appearance_settings" ADD CONSTRAINT "appearance_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_in_tag_fk" FOREIGN KEY ("company_id","check_in_tag_id") REFERENCES "public"."attendance_tags"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_out_tag_fk" FOREIGN KEY ("company_id","check_out_tag_id") REFERENCES "public"."attendance_tags"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_requests" ADD CONSTRAINT "attendance_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_requests" ADD CONSTRAINT "attendance_requests_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_requests" ADD CONSTRAINT "attendance_requests_tag_fk" FOREIGN KEY ("company_id","tag_id") REFERENCES "public"."attendance_tags"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_tags" ADD CONSTRAINT "attendance_tags_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_settings" ADD CONSTRAINT "calendar_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_logo_fk" FOREIGN KEY ("id","logo_file_id") REFERENCES "public"."files"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_photo_fk" FOREIGN KEY ("company_id","photo_file_id") REFERENCES "public"."files"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_terms" ADD CONSTRAINT "employment_terms_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_terms" ADD CONSTRAINT "employment_terms_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_notification_reads" ADD CONSTRAINT "leave_notification_reads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_notification_reads" ADD CONSTRAINT "leave_notification_reads_request_fk" FOREIGN KEY ("company_id","leave_request_id") REFERENCES "public"."leave_requests"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_attachment_fk" FOREIGN KEY ("company_id","attachment_file_id") REFERENCES "public"."files"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_type_settings" ADD CONSTRAINT "leave_type_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_items" ADD CONSTRAINT "pay_items_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_items" ADD CONSTRAINT "pay_items_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_assumptions" ADD CONSTRAINT "payroll_assumptions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_run_fk" FOREIGN KEY ("company_id","pay_run_id","period","currency") REFERENCES "public"."pay_runs"("company_id","id","period","currency") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_employee_fk" FOREIGN KEY ("company_id","employee_id") REFERENCES "public"."employees"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_records_company_day_idx" ON "attendance_records" USING btree ("company_id","day");--> statement-breakpoint
CREATE INDEX "calendar_events_company_idx" ON "calendar_events" USING btree ("company_id","start_date");--> statement-breakpoint
CREATE UNIQUE INDEX "employees_email_key" ON "employees" USING btree ("company_id",lower("email"));--> statement-breakpoint
CREATE INDEX "leave_requests_employee_idx" ON "leave_requests" USING btree ("company_id","employee_id","created_at");--> statement-breakpoint
CREATE INDEX "leave_requests_created_idx" ON "leave_requests" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "memberships_company_idx" ON "memberships" USING btree ("company_id","employee_id");--> statement-breakpoint
CREATE INDEX "pay_items_employee_idx" ON "pay_items" USING btree ("company_id","employee_id");--> statement-breakpoint
CREATE INDEX "payroll_assumptions_company_idx" ON "payroll_assumptions" USING btree ("company_id","valid_from","created_at");--> statement-breakpoint
CREATE INDEX "payslips_employee_idx" ON "payslips" USING btree ("company_id","employee_id","period");--> statement-breakpoint
CREATE INDEX "timesheets_company_day_idx" ON "timesheets" USING btree ("company_id","day");