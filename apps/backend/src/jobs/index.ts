import advanceToNextWeek from './advanceToNextWeek';
import expireElapsedChallenges from './expireElapsedChallenges';
import moveFinishingChallenges from './moveFinishingChallenges';
import { sendAutoRolloverReminder, sendNotificationForWeighIn } from './notification';
import { calculatePoints, calculatePointsForBingoTask } from './pointCalculator';

export { calculatePointsForBingoTask };

const runDailyJobs = async (): Promise<void> => {
  try {
    console.log('Running daily jobs');
    await calculatePoints();
    await advanceToNextWeek();
    await expireElapsedChallenges();
    await moveFinishingChallenges();
    await sendNotificationForWeighIn();
    await sendAutoRolloverReminder();
  } catch (error) {
    console.error('Error running daily jobs:', error);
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

