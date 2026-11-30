import { ChallengeStatus } from '../interfaces';
import {
  getChallengesByStatuses,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { notifyChallengeUpdated } from '../services/notification.service';

const TIMEZONE = 'Australia/Sydney';
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const getChallengeEndDate = (startedAt: Date, startingDayOfWeek: string, duration: number): Date => {
  const startDayIndex = DAY_NAMES.indexOf(startingDayOfWeek.toLowerCase());
  const createdDayName = startedAt.toLocaleDateString('en-US', { weekday: 'long', timeZone: TIMEZONE }).toLowerCase();
  const createdDayIndex = DAY_NAMES.indexOf(createdDayName);

  const daysUntilStart = (startDayIndex - createdDayIndex + 7) % 7;

  const firstWeekStart = new Date(startedAt);
  firstWeekStart.setDate(firstWeekStart.getDate() + daysUntilStart);
  firstWeekStart.setHours(0, 0, 0, 0);

  const endDate = new Date(firstWeekStart);
  endDate.setDate(endDate.getDate() + duration * 7);
  return endDate;
};

const expireElapsedChallenges = async (): Promise<void> => {
  try {
    const now = new Date();

    const challenges = await getChallengesByStatuses([
      ChallengeStatus.PENDING,
      ChallengeStatus.ACTIVE,
      ChallengeStatus.INACTIVE,
    ]);

    for (const challenge of challenges) {
      const startedAt = challenge.activated_at ?? challenge.created_at;
      if (!startedAt) continue;

      const endDate = getChallengeEndDate(
        new Date(startedAt),
        challenge.starting_day_of_week,
        challenge.duration
      );

      if (now >= endDate) {
        await updateChallenge(challenge.id, { status: ChallengeStatus.FINISHING });

        await notifyChallengeUpdated(challenge.id);
      }
    }
  } catch (error) {
    console.error('Error expiring elapsed challenges:', error);
  }
};

export default expireElapsedChallenges;
