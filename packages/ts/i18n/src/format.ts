export function formatDateTime(value: string | number | Date, locale: string, options: Intl.DateTimeFormatOptions = {}): string {
  const hasDateParts = ['year', 'month', 'day', 'weekday', 'hour', 'minute', 'second'].some((key) => key in options);
  return new Intl.DateTimeFormat(locale, {
    ...(hasDateParts ? {} : { dateStyle: 'medium' as const, timeStyle: 'short' as const }),
    ...options,
    timeZone: options.timeZone ?? 'UTC',
  }).format(new Date(value));
}

export function formatNumber(value: number, locale: string, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

export function formatCurrency(value: number, currency: string, locale: string, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(locale, { ...options, style: 'currency', currency }).format(value);
}
