import { COUNTRIES, findCountry } from "@/domain/countries/countries";

export const SADC_COUNTRIES = COUNTRIES.map(({ code, name }) => [code, name] as const);

export function isSADCCountry(value: string) {
  return findCountry(value) !== undefined;
}
