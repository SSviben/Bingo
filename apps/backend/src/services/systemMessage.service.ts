import { CategoryPlan, MessageCreationAttributes } from '../interfaces';
import { isWeightTrackingCategory } from './database.service';
import { createMessage } from './database.service/message.service';
import { firebaseService } from './firebase.service';
import { sendMessageNotification } from './notification.service';

export const WEIGH_IN_PROMPT =
  'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.';

interface WeighInCandidate {
  id: string;
  category_id?: string;
  plan?: string;
}

export const postSystemMessage = async (
  challengeId: string,
  content: string
): Promise<void> => {
  try {
    const messageData: MessageCreationAttributes = {
      content,
      challenge_id: challengeId,
      sent_time: new Date(),
    };

    const message = await createMessage(messageData);

    await firebaseService.writeMessageNotification(challengeId, message.id, {
      id: message.id,
      challenge_id: challengeId,
      sent_by: 'System',
      sent_time: message.sent_time?.toISOString() || new Date().toISOString(),
    });

    await sendMessageNotification(challengeId, message.id, 'System', content);
  } catch (error) {
    console.error('Failed to post system message:', error);
  }
};

export const postWeighInPromptIfDue = async (
  challenge: WeighInCandidate
): Promise<void> => {
  if (challenge.plan !== CategoryPlan.PRO) {
    return;
  }

  if (!(await isWeightTrackingCategory(challenge.category_id))) {
    return;
  }

  await postSystemMessage(challenge.id, WEIGH_IN_PROMPT);
};
