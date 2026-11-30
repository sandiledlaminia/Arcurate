export const SADC_COUNTRIES = [
  ["AO", "Angola"], ["BW", "Botswana"], ["KM", "Comoros"], ["CD", "DR Congo"],
  ["SZ", "Eswatini"], ["LS", "Lesotho"], ["MG", "Madagascar"], ["MW", "Malawi"],
  ["MU", "Mauritius"], ["MZ", "Mozambique"], ["NA", "Namibia"], ["SC", "Seychelles"],
  ["ZA", "South Africa"], ["TZ", "Tanzania"], ["ZM", "Zambia"], ["ZW", "Zimbabwe"],
] as const;

export function isSADCCountry(value: string) {
  return SADC_COUNTRIES.some(([code]) => code === value);
}
