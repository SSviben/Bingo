import { RequestHandler, Router } from 'express';
import advanceToNextWeek from '../jobs/advanceToNextWeek';
import { sendNotificationForWeighIn } from '../jobs/notification';
import { calculatePoints } from '../jobs/pointCalculator';

const router = Router();

const runJob =
  (job: () => Promise<unknown>): RequestHandler =>
    async (_req, res) => {
      await job();
      res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
    };

router.post('/advance-to-next-week', runJob(advanceToNextWeek));
router.post('/send-notification-for-weigh-in', runJob(sendNotificationForWeighIn));
router.post('/calculate-points', runJob(calculatePoints));

export default router;
