-- Who may touch which rows, and which changes are never allowed.
--
-- The app connects as arcurate_app. That user owns nothing, so everything it
-- can do is listed here. "npm run db:migrate" creates the user beforehand.

-- 1. Row-level security -----------------------------------------------------

-- The company for the current transaction. If none is set the answer is NULL,
-- which matches no rows, so a forgotten filter returns nothing.
CREATE FUNCTION app_company_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.company_id', true), '')::uuid $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'memberships', 'employees', 'employment_terms', 'pay_items',
    'appearance_settings', 'calendar_settings', 'attendance_settings',
    'notification_settings', 'leave_type_settings', 'payroll_assumptions',
    'pay_runs', 'payslips', 'leave_requests', 'leave_notification_reads',
    'calendar_events', 'attendance_tags', 'attendance_records',
    'attendance_requests', 'timesheets', 'files'
  ] LOOP
    -- FORCE applies the policy to the table's owner as well.
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY company_isolation ON %I
         USING (company_id = app_company_id())
         WITH CHECK (company_id = app_company_id())', t);
  END LOOP;
END $$;

ALTER TABLE companies FORCE ROW LEVEL SECURITY;
CREATE POLICY company_isolation ON companies
  USING (id = app_company_id())
  WITH CHECK (id = app_company_id());

-- A signed-in user may read their own membership before the company is known.
-- This is how the server finds out which company they belong to.
CREATE POLICY own_membership ON memberships FOR SELECT
  USING (firebase_uid = nullif(current_setting('app.user_uid', true), ''));

-- During activation only, a user may find the active employee record that
-- matches their verified email. Used in phase 2.
CREATE POLICY activation_by_verified_email ON employees FOR SELECT
  USING (
    status = 'active'
    AND lower(email) = nullif(lower(current_setting('app.activation_email', true)), '')
  );

-- 2. What the app's user may do ---------------------------------------------
-- There is no DELETE anywhere. UPDATE is limited to the columns that change.

GRANT USAGE ON SCHEMA public TO arcurate_app;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO arcurate_app;

GRANT UPDATE (name, status, country_code, currency, time_zone, language,
  contact_email, contact_phone, address, logo_file_id) ON companies TO arcurate_app;
GRANT UPDATE (full_name, email, id_number, start_date, status, date_of_birth,
  tax_number, paypoint, grade, cost_centre, photo_file_id) ON employees TO arcurate_app;
GRANT UPDATE (ended_at) ON pay_items TO arcurate_app;
GRANT UPDATE (color, corners, updated_by, updated_at) ON appearance_settings TO arcurate_app;
GRANT UPDATE (week_starts_on, include_weekends_in_leave_day_count,
  holiday_country_code, updated_by, updated_at) ON calendar_settings TO arcurate_app;
GRANT UPDATE (start_time, workdays, daily_hours, updated_by, updated_at)
  ON attendance_settings TO arcurate_app;
GRANT UPDATE (in_app_leave_requests, updated_by, updated_at)
  ON notification_settings TO arcurate_app;
GRANT UPDATE (sick_enabled, other_enabled, updated_by, updated_at)
  ON leave_type_settings TO arcurate_app;
GRANT UPDATE (status, reviewed_by, reviewed_at) ON leave_requests TO arcurate_app;
GRANT UPDATE (read_at) ON leave_notification_reads TO arcurate_app;
GRANT UPDATE (active) ON attendance_tags TO arcurate_app;
GRANT UPDATE (check_out_at, check_out_request_id, check_out_tag_id,
  review_status, reviewed_by, reviewed_at) ON attendance_records TO arcurate_app;
GRANT UPDATE (hours, updated_by, updated_at) ON timesheets TO arcurate_app;
GRANT UPDATE (status, content_type, size_bytes) ON files TO arcurate_app;

-- 3. Finalised payroll can never change -------------------------------------
-- arcurate_app already has no UPDATE or DELETE here. These triggers also stop
-- every other user, including the tables' owner.

CREATE FUNCTION refuse_finalised_payroll_change() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Finalised payroll cannot be changed or deleted.'
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER pay_runs_locked BEFORE UPDATE OR DELETE ON pay_runs
  FOR EACH ROW EXECUTE FUNCTION refuse_finalised_payroll_change();
CREATE TRIGGER pay_runs_no_truncate BEFORE TRUNCATE ON pay_runs
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_finalised_payroll_change();
CREATE TRIGGER payslips_locked BEFORE UPDATE OR DELETE ON payslips
  FOR EACH ROW EXECUTE FUNCTION refuse_finalised_payroll_change();
CREATE TRIGGER payslips_no_truncate BEFORE TRUNCATE ON payslips
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_finalised_payroll_change();

-- Record which transaction created the run, whatever the app sends.
CREATE FUNCTION stamp_pay_run() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  NEW.created_xid := pg_current_xact_id();
  RETURN NEW;
END $$;

CREATE TRIGGER pay_runs_stamp BEFORE INSERT ON pay_runs
  FOR EACH ROW EXECUTE FUNCTION stamp_pay_run();

-- A payslip is only accepted in the transaction that created its run, so
-- nobody can add one to a finished run later.
CREATE FUNCTION require_open_pay_run() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pay_runs
    WHERE id = NEW.pay_run_id
      AND company_id = NEW.company_id
      AND created_xid = pg_current_xact_id()
  ) THEN
    RAISE EXCEPTION 'Payslips can only be saved together with their pay run.'
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER payslips_only_with_run BEFORE INSERT ON payslips
  FOR EACH ROW EXECUTE FUNCTION require_open_pay_run();
