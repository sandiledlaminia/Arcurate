// Money is stored as a whole number of minor units, such as cents. These are
// the only functions that turn it into something people read or type.

import { COUNTRIES } from "../countries/countries";

function findCurrency(code: string) {
  const match = COUNTRIES.find((country) => country.currency === code);
  if (!match) throw new Error(`Unknown currency: ${code}`);
  return match;
}

export function currencySymbol(currency: string): string {
  return findCurrency(currency).symbol;
}

// The smallest amount a form field can step by: "0.01", or "1" when the
// currency has no decimals.
export function currencyStep(currency: string): string {
  return (1 / 10 ** findCurrency(currency).decimals).toString();
}

// "1,234.00", for tables where the currency is already clear.
export function formatAmount(minor: number, currency: string): string {
  const { decimals } = findCurrency(currency);
  return (minor / 10 ** decimals).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

// "E 1,234.00"
export function formatMoney(minor: number, currency: string): string {
  return `${currencySymbol(currency)} ${formatAmount(minor, currency)}`;
}

// Turns a typed amount into minor units. Returns null if it is not a number,
// is negative, or is too large to store exactly.
export function parseMoney(text: string, currency: string): number | null {
  const amount = Number(text);
  if (!text.trim() || !Number.isFinite(amount) || amount < 0) return null;
  const minor = Math.round(amount * 10 ** findCurrency(currency).decimals);
  return Number.isSafeInteger(minor) ? minor : null;
}

// "1234.00", for files that a spreadsheet will read as a number.
export function plainAmount(minor: number, currency: string): string {
  const { decimals } = findCurrency(currency);
  return (minor / 10 ** decimals).toFixed(decimals);
}
