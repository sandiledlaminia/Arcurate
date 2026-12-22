// What a valid company profile looks like. Limits match firestore.rules.
import { z } from "zod";
import { COUNTRY_CODES } from "../countries/countries";
import { appearanceSchema } from "./settings";

const companyName = z.string().trim().min(1, "Enter the company name.").max(120, "Use 120 characters or fewer.");

export const newCompanySchema = z.strictObject({ name: companyName });

export const companySetupSchema = appearanceSchema.extend({
  countryCode: z.enum(COUNTRY_CODES, "Select a country."),
});

export const companyProfileSchema = z.strictObject({
  name: companyName,
  contactEmail: z.string().trim().max(254, "Use 254 characters or fewer."),
  contactPhone: z.string().trim().max(40, "Use 40 characters or fewer."),
  address: z.string().trim().max(500, "Use 500 characters or fewer."),
});

export type CompanyProfile = z.infer<typeof companyProfileSchema>;
