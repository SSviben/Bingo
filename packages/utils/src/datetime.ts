// Framework-agnostic, dependency-free date/day helpers.

export const DAYS_OF_WEEK = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

type WeekDay = (typeof DAYS_OF_WEEK)[number];

/** Index (0=sunday) of a day name, case-insensitive; -1 if not a valid day. */
export function getDayOfWeekIndex(day: string): number {
  return DAYS_OF_WEEK.indexOf(day.toLowerCase() as WeekDay);
}

/** Human-readable countdown, dropping leading zero units. */
export function formatCountdown(
  days: number,
  hours: number,
  minutes: number,
  seconds: number
): string {
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}
