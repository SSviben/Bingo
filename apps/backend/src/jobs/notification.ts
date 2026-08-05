import { CategoryPlan, ChallengeStatus, MessageCreationAttributes } from "../interfaces";
import { getChallengesByStatuses, getCurrentBingoTask, getWeightTrackingCategoryIds } from "../services/database.service";
import { createMessage } from "../services/database.service/message.service";
import { firebaseService } from "../services/firebase.service";
import { sendMessageNotification } from "../services/notification.service";
import { getDayOfWeek, getTodayDayOfWeek } from "../utils/date";

export const sendNotificationForWeighIn = async () => {
  try {
    const todayDayOfWeek = getTodayDayOfWeek();

    const allActiveChallenges = await getChallengesByStatuses([ChallengeStatus.ACTIVE]);
    const weightTrackingCategoryIds = await getWeightTrackingCategoryIds();

    const activeChallenges = allActiveChallenges.filter(
      (challenge) =>
        challenge.starting_day_of_week === todayDayOfWeek &&
        weightTrackingCategoryIds.has(challenge.category_id) &&
        challenge.plan === CategoryPlan.PRO
    );

    for (const challenge of activeChallenges) {
      const currentBingoTask = await getCurrentBingoTask(challenge.id);
      if (!currentBingoTask) {
        continue;
      }

      const messageData: MessageCreationAttributes = {
        content: 'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.',
        challenge_id: challenge.id || '',
        sent_time: new Date(),
      };

      const message = await createMessage(messageData);

      firebaseService.writeMessageNotification(
        challenge.id,
        message.id,
        {
          id: message.id,
          challenge_id: challenge.id,
          sent_by: 'System',
          sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
        }
      );

      sendMessageNotification(
        challenge.id,
        message.id,
        'System',
        'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.'
      );
    }
  } catch (error) {
    console.error('Failed to send notification:', error);
  }
};

const COMPLETION_MESSAGES = [
  (title: string) => `🎉 That's a wrap! The ${title} is complete – amazing effort everyone! Check out the leaderboard to see how you placed.`,
  (_title: string) => `👏 Challenge complete! You showed up, stayed consistent, and made it count. Head to the leaderboard for final results!`,
  (title: string) => `🔥 Boom! The ${title} has officially finished. Time to celebrate your wins and see the final standings!`,
];

export const sendChallengeCompletionMessage = async (challengeId: string, challengeTitle: string) => {
  try {
    const index = Math.floor(Math.random() * COMPLETION_MESSAGES.length);
    const content = COMPLETION_MESSAGES[index]!(challengeTitle);

    const messageData: MessageCreationAttributes = {
      content,
      challenge_id: challengeId,
      sent_time: new Date(),
    };

    const message = await createMessage(messageData);

    firebaseService.writeMessageNotification(
      challengeId,
      message.id,
      {
        id: message.id,
        challenge_id: challengeId,
        sent_by: 'System',
        sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
      }
    );

    sendMessageNotification(
      challengeId,
      message.id,
      'System',
      content
    );
  } catch (error) {
    console.error('Failed to send challenge completion message:', error);
  }
};

export const sendAutoRolloverReminder = async () => {
  try {
    const tomorrowDayOfWeek = getDayOfWeek(1);

    const challenges = await getChallengesByStatuses([ChallengeStatus.ACTIVE, ChallengeStatus.PENDING, ChallengeStatus.INACTIVE]);

    // Filter to challenges that roll over tomorrow and are not on their final week
    const rollingOverTomorrow = await Promise.all(
      challenges.map(async (challenge) => {
        if (challenge.starting_day_of_week !== tomorrowDayOfWeek) return null;
        const currentBingoTask = await getCurrentBingoTask(challenge.id);
        if ((currentBingoTask?.week_number ?? 0) >= challenge.duration) return null;
        return challenge;
      })
    );

    const qualifyingChallenges = rollingOverTomorrow.filter(Boolean);

    await Promise.all(
      qualifyingChallenges.map(async (challenge) => {
        const messageData: MessageCreationAttributes = {
          content: "Your challenge rolls into a new week tomorrow! Your bingo card will carry over, or your host can mix things up for the next round if you'd like a change.",
          challenge_id: challenge!.id || '',
          sent_time: new Date(),
        };

        const message = await createMessage(messageData);

        firebaseService.writeMessageNotification(
          challenge!.id,
          message.id,
          {
            id: message.id,
            challenge_id: challenge!.id,
            sent_by: 'System',
            sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
          }
        );

        sendMessageNotification(
          challenge!.id,
          message.id,
          'System',
          messageData.content
        );
      })
    );
  } catch (error) {
    console.error('Failed to send auto-rollover reminder:', error);
  }
};
