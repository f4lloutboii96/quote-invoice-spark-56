export function formatMoney(value: number | string | null | undefined, currency = "GBP") {
  const n = typeof value === "string" ? parseFloat(value) : (value ?? 0);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(isFinite(n) ? n : 0);
  } catch {
    return `${currency} ${(isFinite(n) ? n : 0).toFixed(2)}`;
  }
}

export function formatDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export const CURRENCIES = ["GBP", "USD", "EUR", "AUD", "CAD", "NZD", "ZAR", "CHF", "SEK", "NOK", "DKK", "JPY"];
