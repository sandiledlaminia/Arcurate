CREATE TABLE "team_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_by" text,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "team_invitations_role_check" CHECK ("team_invitations"."role" in ('payroll', 'hr')),
	CONSTRAINT "team_invitations_status_check" CHECK ("team_invitations"."status" in ('pending', 'accepted', 'cancelled')),
	CONSTRAINT "team_invitations_email_check" CHECK (char_length("team_invitations"."email") between 4 and 254)
);
--> statement-breakpoint
ALTER TABLE "team_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "changed_by" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "team_invitations_pending_key" ON "team_invitations" USING btree ("company_id",lower("email")) WHERE "team_invitations"."status" = 'pending';--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_status_check" CHECK ("memberships"."status" in ('active', 'removed'));--> statement-breakpoint
-- Written by hand from here: who may touch these rows. See 0001_security.sql.
ALTER TABLE team_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY company_isolation ON team_invitations
  USING (company_id = app_company_id())
  WITH CHECK (company_id = app_company_id());

-- While joining, a user may find open invitations for their verified email.
CREATE POLICY invitation_by_verified_email ON team_invitations FOR SELECT
  USING (
    status = 'pending'
    AND expires_at > now()
    AND lower(email) = nullif(lower(current_setting('app.invitation_email', true)), '')
  );

GRANT SELECT, INSERT ON team_invitations TO arcurate_app;
GRANT UPDATE (status, accepted_by, accepted_at) ON team_invitations TO arcurate_app;
GRANT UPDATE (role, status, changed_by, changed_at) ON memberships TO arcurate_app;

-- Even a mistake in the app cannot create, demote or remove an owner this way.
CREATE FUNCTION protect_memberships() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role NOT IN ('payroll', 'hr') OR NEW.role NOT IN ('payroll', 'hr') THEN
    RAISE EXCEPTION 'Only payroll and HR team members can be changed.'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER memberships_protected BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION protect_memberships();
