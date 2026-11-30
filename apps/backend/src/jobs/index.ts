import advanceToNextWeek from './advanceToNextWeek';
import expireElapsedChallenges from './expireElapsedChallenges';
import moveFinishingChallenges from './moveFinishingChallenges';
import { sendAutoRolloverReminder, sendNotificationForWeighIn } from './notification';
import { calculatePoints, calculatePointsForBingoTask } from './pointCalculator';

export { calculatePointsForBingoTask };

const DAILY_JOBS: Array<[string, () => Promise<unknown>]> = [
  ['calculatePoints', calculatePoints],
  ['advanceToNextWeek', advanceToNextWeek],
  ['expireElapsedChallenges', expireElapsedChallenges],
  ['moveFinishingChallenges', moveFinishingChallenges],
  ['sendNotificationForWeighIn', sendNotificationForWeighIn],
  ['sendAutoRolloverReminder', sendAutoRolloverReminder],
];

const runDailyJobs = async (): Promise<void> => {
  console.log('Running daily jobs');

  for (const [name, job] of DAILY_JOBS) {
    try {
      await job();
    } catch (error) {
      console.error(`Daily job ${name} failed:`, error);
    }
  }
};

export const startJobScheduler = async (): Promise<void> => {
  const { schedule } = await import('node-cron');
  schedule('0 0 * * *', () => {
    runDailyJobs();
  }, {
    timezone: 'Australia/Sydney'
  });
};

