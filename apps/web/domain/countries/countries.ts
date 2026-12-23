// The SADC countries Arcurate knows about. This is the only list of countries,
// currencies and time zones in the app. Tax rules are separate: they live in
// one pack per country.
//
// decimals: how many digits follow the point in the currency (ISO 4217).
// language: the language Arcurate starts with, not the only one spoken there.
// DR Congo has two time zones. This uses the capital's.

export const COUNTRIES = [
  { code: "AO", name: "Angola", currency: "AOA", symbol: "Kz", decimals: 2, timeZone: "Africa/Luanda", language: "pt" },
  { code: "BW", name: "Botswana", currency: "BWP", symbol: "P", decimals: 2, timeZone: "Africa/Gaborone", language: "en" },
  { code: "KM", name: "Comoros", currency: "KMF", symbol: "CF", decimals: 0, timeZone: "Indian/Comoro", language: "fr" },
  { code: "CD", name: "DR Congo", currency: "CDF", symbol: "FC", decimals: 2, timeZone: "Africa/Kinshasa", language: "fr" },
  { code: "SZ", name: "Eswatini", currency: "SZL", symbol: "E", decimals: 2, timeZone: "Africa/Mbabane", language: "en" },
  { code: "LS", name: "Lesotho", currency: "LSL", symbol: "M", decimals: 2, timeZone: "Africa/Maseru", language: "en" },
  { code: "MG", name: "Madagascar", currency: "MGA", symbol: "Ar", decimals: 2, timeZone: "Indian/Antananarivo", language: "fr" },
  { code: "MW", name: "Malawi", currency: "MWK", symbol: "MK", decimals: 2, timeZone: "Africa/Blantyre", language: "en" },
  { code: "MU", name: "Mauritius", currency: "MUR", symbol: "Rs", decimals: 2, timeZone: "Indian/Mauritius", language: "en" },
  { code: "MZ", name: "Mozambique", currency: "MZN", symbol: "MT", decimals: 2, timeZone: "Africa/Maputo", language: "pt" },
  { code: "NA", name: "Namibia", currency: "NAD", symbol: "N$", decimals: 2, timeZone: "Africa/Windhoek", language: "en" },
  { code: "SC", name: "Seychelles", currency: "SCR", symbol: "SR", decimals: 2, timeZone: "Indian/Mahe", language: "en" },
  { code: "ZA", name: "South Africa", currency: "ZAR", symbol: "R", decimals: 2, timeZone: "Africa/Johannesburg", language: "en" },
  { code: "TZ", name: "Tanzania", currency: "TZS", symbol: "TSh", decimals: 2, timeZone: "Africa/Dar_es_Salaam", language: "en" },
  { code: "ZM", name: "Zambia", currency: "ZMW", symbol: "K", decimals: 2, timeZone: "Africa/Lusaka", language: "en" },
  { code: "ZW", name: "Zimbabwe", currency: "ZWG", symbol: "ZiG", decimals: 2, timeZone: "Africa/Harare", language: "en" },
] as const;

// Where a country's public holidays come from. Most use the default source,
// which has every year. A country listed here uses another one, for the years
// that source covers.
export type HolidaySource = { provider: "openworkdays"; from: number; to: number };

const HOLIDAY_SOURCES: Partial<Record<string, HolidaySource>> = {
  MU: { provider: "openworkdays", from: 2024, to: 2030 },
};

export function findHolidaySource(code: string): HolidaySource | null {
  return HOLIDAY_SOURCES[code] ?? null;
}

export type Country = (typeof COUNTRIES)[number];
export type CountryCode = Country["code"];

export const COUNTRY_CODES = COUNTRIES.map((country) => country.code) as [CountryCode, ...CountryCode[]];

export function findCountry(code: string | null | undefined): Country | undefined {
  return COUNTRIES.find((country) => country.code === code);
}
