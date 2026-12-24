// Marks a company as a training company. There is no way to do this in the app,
// and the app's database user is not allowed to, so a client can never use it
// to get around the check for verified rates.
//
// It cannot be undone, and it is refused once payroll has been finalised, so
// real and training payslips never mix.

import { Client } from "pg";

export async function markAsTraining(migrationUrl: string, companyId: string): Promise<string> {
  const client = new Client({ connectionString: migrationUrl });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.company_id', $1, true)", [companyId]);
    const company = await client.query("select name from companies where id = $1 for update", [companyId]);
    if (!company.rowCount) throw new Error("No company has this ID. Copy it from Settings > Company profile.");
    const runs = await client.query(
      "select 1 from pay_runs where company_id = $1 and rates_label not like 'TRAINING-%' limit 1", [companyId]
    );
    if (runs.rowCount) {
      throw new Error("This company has already finalised payroll. Sign up a new company for training.");
    }
    await client.query("update companies set is_training = true where id = $1", [companyId]);
    await client.query("commit");
    return company.rows[0].name as string;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}
