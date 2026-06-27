import { DayOfWeek } from '../interfaces';

const TIMEZONE = 'Australia/Sydney';

export const getDayOfWeek = (daysOffset: number): DayOfWeek => {
  const now = new Date();
  const targetDate = new Date(now.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return targetDate.toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: TIMEZONE
  }).toLowerCase() as DayOfWeek;
};

export const getTodayDayOfWeek = (): DayOfWeek => {
  const today = new Date();
  return today.toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: TIMEZONE
  }).toLowerCase() as DayOfWeek;
};

