import {
  DataSnapshot,
  getDatabase,
  onChildAdded,
  onValue,
  orderByChild,
  query,
  Query,
  ref,
  startAt,
} from '@react-native-firebase/database';
import { ChatMessage } from '../types/chat.type';

type MessageListener = (message: ChatMessage) => void;
type SubscriptionErrorListener = (error: Error) => void;

const MESSAGES_PATH = 'challenges';

// A cancelled RTDB listener never recovers on its own, so every failure is
// reported to the caller (and surfaced in dev) instead of dying silently.
const handleSubscriptionError = (
  context: string,
  error: Error,
  onError?: SubscriptionErrorListener
): void => {
  if (__DEV__) {
    console.warn(`[firebase-chat] ${context}: ${error.message}`);
  }
  onError?.(error);
};

export const subscribeToChallengeMessages = (
  challengeId: string,
  onMessage: MessageListener,
  onError?: SubscriptionErrorListener
): (() => void) => {
  const db = getDatabase();
  const messagesRef = ref(db, `${MESSAGES_PATH}/${challengeId}/messages`);

  const unsubscribe = onChildAdded(
    messagesRef,
    (snapshot: DataSnapshot) => {
      if (snapshot.exists()) {
        const messageData = snapshot.val();
        onMessage(messageData);
      }
    },
    (error: Error) => handleSubscriptionError('messages', error, onError)
  );

  return unsubscribe;
};

export const subscribeToNewMessages = (
  challengeId: string,
  onNewMessage: (messageId: string) => void,
  onError?: SubscriptionErrorListener
): (() => void) => {
  const db = getDatabase();
  const messagesRef = ref(db, `${MESSAGES_PATH}/${challengeId}/messages`);

  const unsubscribe = onChildAdded(
    messagesRef,
    (snapshot: DataSnapshot) => {
      if (snapshot.exists()) {
        const messageId = snapshot.key;
        if (messageId) {
          onNewMessage(messageId);
        }
      }
    },
    (error: Error) => handleSubscriptionError('new messages', error, onError)
  );

  return unsubscribe;
};

export const getUnreadMessageCount = (
  challengeId: string,
  lastSeenTimestamp: number | null,
  userId: string,
  onCountUpdate: (count: number) => void,
  onError?: SubscriptionErrorListener
): (() => void) => {
  const db = getDatabase();
  const messagesRef = ref(db, `${MESSAGES_PATH}/${challengeId}/messages`);

  let queryRef: ReturnType<typeof ref> | Query;

  // If we have a last seen timestamp, filter messages after that time
  if (lastSeenTimestamp !== null) {
    queryRef = query(messagesRef, orderByChild('timestamp'), startAt(lastSeenTimestamp + 1));
  } else {
    // If no last seen time, get all messages
    queryRef = query(messagesRef, orderByChild('timestamp'));
  }

  const unsubscribe = onValue(queryRef, (snapshot: DataSnapshot) => {
    if (!snapshot.exists()) {
      onCountUpdate(0);
      return;
    }

    const messages = snapshot.val();
    let unreadCount = 0;

    // Count messages that are not sent by current user
    if (messages && typeof messages === 'object') {
      Object.values(messages).forEach((message: any) => {
        if (message && message.sent_by && message.sent_by !== userId) {
          // If lastSeenTimestamp is null, count all messages
          // Otherwise, timestamp should already be filtered by the query
          if (lastSeenTimestamp === null || (message.timestamp && message.timestamp > lastSeenTimestamp)) {
            unreadCount++;
          }
        }
      });
    }

    onCountUpdate(unreadCount);
  }, (error: Error) => {
    handleSubscriptionError('unread count', error, onError);
    onCountUpdate(0);
  });

  return unsubscribe;
};

export const subscribeToChallengeUpdate = (
  challengeId: string,
  onUpdate: (updateData: { timestamp?: number; updated_at?: string; challenge_id?: string }) => void,
  onError?: SubscriptionErrorListener
): (() => void) => {
  const db = getDatabase();
  const updateRef = ref(db, `${MESSAGES_PATH}/${challengeId}/update`);

  const unsubscribe = onValue(updateRef, (snapshot: DataSnapshot) => {
    if (snapshot.exists()) {
      const updateData = snapshot.val();
      onUpdate(updateData || {});
    }
  }, (error: Error) => handleSubscriptionError('challenge update', error, onError));

  return unsubscribe;
};
