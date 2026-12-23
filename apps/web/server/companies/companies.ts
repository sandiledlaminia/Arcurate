import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import type { CompanyProfile, companySetupSchema } from "../../domain/companies/company";
import { DEFAULT_CALENDAR_SETTINGS } from "../../domain/companies/settings";
import { findCountry } from "../../domain/countries/countries";
import { Problem } from "../../domain/errors";
import type { Actor } from "../../domain/permissions/permissions";
import { companies, files } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { imageColumns, imageUrl } from "../files/files";
import { saveAppearance, saveCalendar } from "./settings";

const profileColumns = {
  id: companies.id,
  name: companies.name,
  contactEmail: companies.contactEmail,
  contactPhone: companies.contactPhone,
  address: companies.address,
};

export async function getLogoUrl(tx: Transaction, actor: Actor): Promise<string | null> {
  const [logo] = await tx
    .select(imageColumns)
    .from(companies)
    .innerJoin(files, and(eq(files.companyId, companies.id), eq(files.id, companies.logoFileId)))
    .where(eq(companies.id, actor.companyId));
  return imageUrl(logo ?? null);
}

export async function getCompany(tx: Transaction, actor: Actor) {
  const [company] = await tx.select(profileColumns).from(companies).where(eq(companies.id, actor.companyId));
  return { ...company, logoUrl: await getLogoUrl(tx, actor) };
}

export async function updateCompany(tx: Transaction, actor: Actor, profile: CompanyProfile) {
  await tx.update(companies).set(profile).where(eq(companies.id, actor.companyId));
  return getCompany(tx, actor);
}

// Finishes sign-up: the country decides the currency, time zone and language.
export async function setUpCompany(tx: Transaction, actor: Actor, setup: z.infer<typeof companySetupSchema>) {
  const country = findCountry(setup.countryCode)!; // the input check only allows known countries
  const changed = await tx
    .update(companies)
    .set({
      status: "active",
      countryCode: country.code,
      currency: country.currency,
      timeZone: country.timeZone,
      language: country.language,
    })
    .where(and(eq(companies.id, actor.companyId), eq(companies.status, "setup")))
    .returning({ id: companies.id });
  if (changed.length === 0) {
    throw new Problem("conflict", "already_set_up", "This company has already been set up.");
  }
  await saveAppearance(tx, actor, { color: setup.color, corners: setup.corners });
  await saveCalendar(tx, actor, { ...DEFAULT_CALENDAR_SETTINGS, countryCode: country.code });
  return { status: "active" };
}
