import { ChallengeStatus } from '../interfaces';
import {
  getChallengesByStatuses,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { notifyChallengeUpdated } from '../services/notification.service';

const TIMEZONE = 'Australia/Sydney';
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const DAY_MS = 24 * 60 * 60 * 1000;

const sydneyDayNumber = (date: Date): number => {
  const isoDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  return Date.parse(`${isoDay}T00:00:00Z`) / DAY_MS;
};

const getChallengeEndDay = (
  startedAt: Date,
  startingDayOfWeek: string,
  duration: number
): number => {
  const startedDay = sydneyDayNumber(startedAt);
  const startedDayIndex = new Date(startedDay * DAY_MS).getUTCDay();
  const startDayIndex = DAY_NAMES.indexOf(startingDayOfWeek.toLowerCase());
  const daysUntilStart = (startDayIndex - startedDayIndex + 7) % 7;

  return startedDay + daysUntilStart + duration * 7;
};

const expireElapsedChallenges = async (): Promise<void> => {
  try {
    const today = sydneyDayNumber(new Date());

    const challenges = await getChallengesByStatuses([
      ChallengeStatus.PENDING,
      ChallengeStatus.ACTIVE,
      ChallengeStatus.INACTIVE,
    ]);

    for (const challenge of challenges) {
      const startedAt = challenge.activated_at ?? challenge.created_at;
      if (!startedAt) continue;

      const endDay =
        getChallengeEndDay(
          new Date(startedAt),
          challenge.starting_day_of_week,
          challenge.duration
        ) +
        Math.min(challenge.idle_weeks ?? 0, challenge.duration) * 7;

      if (today >= endDay) {
        await updateChallenge(challenge.id, { status: ChallengeStatus.FINISHING });

        await notifyChallengeUpdated(challenge.id);
      }
    }
  } catch (error) {
    console.error('Error expiring elapsed challenges:', error);
  }
};

export default expireElapsedChallenges;
