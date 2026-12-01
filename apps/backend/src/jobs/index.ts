import { sequelize } from '../database';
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

const sydneyDate = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const claimDailyRun = async (): Promise<boolean> => {
  try {
    const [rows] = await sequelize.query(
      `INSERT INTO job_runs (job_name, run_date)
       VALUES ('daily', $1)
       ON CONFLICT DO NOTHING
       RETURNING job_name`,
      { bind: [sydneyDate()] }
    );
    return rows.length > 0;
  } catch (error) {
    console.error('Could not claim the daily job run; running anyway:', error);
    return true;
  }
};

const runDailyJobs = async (): Promise<void> => {
  if (!(await claimDailyRun())) {
    console.log('Daily jobs already ran today in another process');
    return;
  }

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

