import { ChallengeStatus } from '../interfaces';
import { getChallengesByStatuses, updateChallenge } from '../services/database.service/challenge.service';

const moveFinishingChallenges = async (): Promise<void> => {
  try {
    const graceHours = parseInt(process.env['FINISHING_GRACE_HOURS'] ?? '24', 10);
    const cutoff = new Date(Date.now() - graceHours * 60 * 60 * 1000);

    const finishingChallenges = await getChallengesByStatuses([ChallengeStatus.FINISHING]);

    for (const challenge of finishingChallenges) {
      if (challenge.updated_at && new Date(challenge.updated_at) <= cutoff) {
        await updateChallenge(challenge.id, { status: ChallengeStatus.FINISH });
      }
    }
  } catch (error) {
    console.error('Error moving finishing challenges to completed:', error);
  }
};

export default moveFinishingChallenges;
