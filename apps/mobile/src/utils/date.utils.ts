import moment from 'moment-timezone';
import { DEFAULT_TIMEZONE } from '../constants';
import { DAYS_OF_WEEK, getDayOfWeekIndex, formatCountdown } from '@healthbingo/utils';

// Pure day/countdown helpers now come from the shared package (single source of truth).
export { DAYS_OF_WEEK, getDayOfWeekIndex, formatCountdown };

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const getNextOccurrenceOfDay = (dayOfWeek: string): Date => {
  const now = moment.tz(DEFAULT_TIMEZONE);
  const today = now.clone().startOf('day');

  const targetDayIndex = getDayOfWeekIndex(dayOfWeek);
  const currentDayIndex = today.day();

  const daysUntilTarget = (targetDayIndex - currentDayIndex + 7) % 7;

  let nextDateInSydney;
  if (daysUntilTarget === 0) {
    nextDateInSydney = today.clone().add(7, 'days');
  } else {
    nextDateInSydney = today.clone().add(daysUntilTarget, 'days');
  }

  return nextDateInSydney.toDate();
};

export const getTimeRemaining = (
  targetDate: Date
): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
} => {
  const now = moment.tz(DEFAULT_TIMEZONE);
  const target = moment.tz(targetDate, DEFAULT_TIMEZONE);

  const diff = target.diff(now);

  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  }

  const duration = moment.duration(diff);
  const days = Math.floor(duration.asDays());
  const hours = duration.hours();
  const minutes = duration.minutes();
  const seconds = duration.seconds();

  return { days, hours, minutes, seconds, totalMs: diff };
};

export const getWeekStartDate = (
  dayOfWeek: string,
  weekNumber: number,
  currentWeek: number
): Date => {
  const today = moment.tz(DEFAULT_TIMEZONE).startOf('day');

  const targetDayIndex = getDayOfWeekIndex(dayOfWeek);
  const currentDayIndex = today.day();

  // Days since the most recent occurrence of the target day (0 if today is the target day)
  const daysSinceLast = (currentDayIndex - targetDayIndex + 7) % 7;
  const mostRecentOccurrence = today.clone().subtract(daysSinceLast, 'days');

  const diff = weekNumber - currentWeek;
  return mostRecentOccurrence.add(diff * 7, 'days').toDate();
};
