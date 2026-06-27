// Framework-agnostic number/currency formatting (defaults to Australian locale).

export function formatCurrency(
  amount: number,
  currency = 'AUD',
  locale = 'en-AU'
): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

export function formatNumber(value: number, locale = 'en-AU'): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** `value` is a ratio (0.15 -> "15.0%"). */
export function formatPercent(
  value: number,
  fractionDigits = 1,
  locale = 'en-AU'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
