import { ParticipantStatus, UserAttributes } from '../interfaces';
import { getChallengeById } from './database.service/challenge.service';
import { getParticipants } from './database.service/participants.service';
import { getUserById } from './database.service/user.service';
import { firebaseService } from './firebase.service';

interface ParticipantWithUser {
  user_id?: string;
  status: ParticipantStatus;
  user?: UserAttributes;
}

// Best-effort RTDB ping telling clients a challenge changed. Every caller
// treats a Firebase outage as non-fatal, so the failure is swallowed here.
export const notifyChallengeUpdated = async (
  challengeId: string
): Promise<void> => {
  try {
    await firebaseService.writeChallengeUpdateNotification(challengeId);
  } catch (error) {
    console.error('Failed to write challenge update notification:', error);
  }
};

export const sendMessageNotification = async (
  challengeId: string,
  messageId: string,
  senderId: string,
  messageContent: string
): Promise<void> => {
  try {
    const isSystemMessage = senderId === 'System';

    const [participants, challenge, sender] = await Promise.all([
      getParticipants(undefined, challengeId, undefined, true),
      getChallengeById(challengeId),
      isSystemMessage ? Promise.resolve(null) : getUserById(senderId),
    ]);

    const tokens: string[] = [];
    for (const participant of participants as ParticipantWithUser[]) {
      if (
        participant.user_id &&
        participant.user_id !== senderId &&
        participant.status === ParticipantStatus.JOINED &&
        participant.user &&
        participant.user.fcm_token &&
        participant.user.push_reminders
      ) {
        tokens.push(participant.user.fcm_token);
      }
    }

    if (tokens.length === 0) {
      return;
    }

    const challengeTitle = challenge?.title || 'Challenge';
    const senderName = isSystemMessage
      ? 'System'
      : sender
        ? `${sender.first_name} ${sender.last_name}`.trim()
        : 'Someone';

    const notificationTitle = `New message in ${challengeTitle}`;
    const notificationBody = `${senderName}: ${messageContent.substring(0, 100)}`;

    const firstToken = tokens[0];
    if (!firstToken) {
      return;
    }

    if (tokens.length === 1) {
      await firebaseService.sendToToken({
        token: firstToken,
        notification: {
          title: notificationTitle,
          body: notificationBody,
        },
        data: {
          type: 'new_message',
          challenge_id: challengeId,
          message_id: messageId,
          sender_id: senderId,
        },
      });
    } else {
      await firebaseService.sendMulticast({
        tokens,
        notification: {
          title: notificationTitle,
          body: notificationBody,
        },
        data: {
          type: 'new_message',
          challenge_id: challengeId,
          message_id: messageId,
          sender_id: senderId,
        },
      });
    }
  } catch (error) {
    console.error('Failed to send message notifications:', error);
  }
};

