ALTER TABLE "memberships" DROP CONSTRAINT "memberships_employee_check";--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_employee_check" CHECK (case "memberships"."role" when 'employee' then "memberships"."employee_id" is not null when 'owner' then "memberships"."employee_id" is null else true end);--> statement-breakpoint
-- Written by hand from here. See 0002_team.sql.
-- An employee may be given the HR or payroll role, and lose it again. Their
-- link to the employee record never changes and is never switched off here, so
-- they always keep their own portal. The owner stays protected.
CREATE OR REPLACE FUNCTION protect_memberships() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role = 'owner' OR NEW.role = 'owner' THEN
    RAISE EXCEPTION 'The owner cannot be changed, and nobody can be made owner.'
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.company_id <> OLD.company_id THEN
    RAISE EXCEPTION 'A login cannot be moved to another employee or company.'
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW.employee_id IS NOT NULL AND NEW.status <> 'active' THEN
    RAISE EXCEPTION 'An employee keeps their portal. Change the role to employee instead.'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
