CREATE TABLE "sent_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"recipient" text NOT NULL,
	"sent_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sent_emails_kind_check" CHECK ("sent_emails"."kind" in ('team_invitation', 'portal_activation'))
);
--> statement-breakpoint
ALTER TABLE "sent_emails" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "employment_terms" DROP CONSTRAINT "employment_terms_company_id_employee_id_valid_from_pk";--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "leaving_date" date;--> statement-breakpoint
ALTER TABLE "employment_terms" ADD COLUMN "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "sent_emails" ADD CONSTRAINT "sent_emails_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sent_emails_company_idx" ON "sent_emails" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "employment_terms_employee_idx" ON "employment_terms" USING btree ("company_id","employee_id","valid_from");--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_leaving_check" CHECK ("employees"."leaving_date" >= "employees"."start_date");--> statement-breakpoint
-- Written by hand from here. See 0001_security.sql.
ALTER TABLE sent_emails FORCE ROW LEVEL SECURITY;
CREATE POLICY company_isolation ON sent_emails
  USING (company_id = app_company_id())
  WITH CHECK (company_id = app_company_id());
GRANT SELECT, INSERT ON sent_emails TO arcurate_app;
GRANT UPDATE (leaving_date) ON employees TO arcurate_app;
