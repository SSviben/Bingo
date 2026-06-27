import { ChallengeStatus } from '../interfaces';
import {
  getChallengesByStatuses,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { firebaseService } from '../services/firebase.service';

const TIMEZONE = 'Australia/Sydney';
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const getChallengeEndDate = (createdAt: Date, startingDayOfWeek: string, duration: number): Date => {
  const startDayIndex = DAY_NAMES.indexOf(startingDayOfWeek.toLowerCase());
  const createdDayName = createdAt.toLocaleDateString('en-US', { weekday: 'long', timeZone: TIMEZONE }).toLowerCase();
  const createdDayIndex = DAY_NAMES.indexOf(createdDayName);

  // Days until the first occurrence of starting_day_of_week on or after created_at
  const daysUntilStart = (startDayIndex - createdDayIndex + 7) % 7;

  const firstWeekStart = new Date(createdAt);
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
      if (!challenge.created_at) continue;

      const endDate = getChallengeEndDate(
        new Date(challenge.created_at),
        challenge.starting_day_of_week,
        challenge.duration
      );

      if (now >= endDate) {
        await updateChallenge(challenge.id, { status: ChallengeStatus.FINISHING });

        try {
          await firebaseService.writeChallengeUpdateNotification(challenge.id);
        } catch {
          // Continue even if Firebase notification fails
        }
      }
    }
  } catch (error) {
    console.error('Error expiring elapsed challenges:', error);
  }
};

export default expireElapsedChallenges;
