import type { ServiceAccount } from 'firebase-admin';
import * as admin from 'firebase-admin';
import {
  FirestoreQueryCondition,
  MulticastMessage,
  TokenMessage,
  TopicMessage,
} from '../interfaces/firebase.interface';
import { AppError } from '../utils/error';

class FirebaseService {
  private app!: admin.app.App;
  private messaging!: admin.messaging.Messaging;
  private auth!: admin.auth.Auth;
  private firestore!: admin.firestore.Firestore;
  private database!: admin.database.Database;

  constructor() {
    this.initializeApp();
    this.messaging = admin.messaging(this.app);
    this.auth = admin.auth(this.app);
    this.firestore = admin.firestore(this.app);
    this.database = admin.database(this.app);
  }

  private initializeApp(): void {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const serviceAccount: ServiceAccount = require('../config/health-bingo-a4f88-firebase-adminsdk-fbsvc-2ea199d779');

      if (!serviceAccount) {
        throw new AppError(
          new Error('Firebase service account configuration not found'),
          500
        );
      }

      const databaseURL =
        process.env['FIREBASE_DATABASE_URL'] ||
        `https://${serviceAccount.projectId}.firebaseio.com`;

      this.app = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        databaseURL,
        ...(serviceAccount.projectId && {
          projectId: serviceAccount.projectId,
        }),
      });
    } catch (error) {
      throw new AppError(
        new Error(`Failed to initialize Firebase: ${error}`),
        500
      );
    }
  }

  // Authentication methods
  async verifyIdToken(idToken: string): Promise<admin.auth.DecodedIdToken> {
    try {
      return await this.auth.verifyIdToken(idToken);
    } catch (error) {
      throw new AppError(new Error(`Failed to verify ID token: ${error}`), 401);
    }
  }

  async createCustomToken(
    uid: string,
    additionalClaims?: object
  ): Promise<string> {
    try {
      return await this.auth.createCustomToken(uid, additionalClaims);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to create custom token: ${error}`),
        500
      );
    }
  }

  async getUserByUid(uid: string): Promise<admin.auth.UserRecord> {
    try {
      return await this.auth.getUser(uid);
    } catch (error) {
      throw new AppError(new Error(`Failed to get user by UID: ${error}`), 404);
    }
  }

  async getUserByEmail(email: string): Promise<admin.auth.UserRecord> {
    try {
      return await this.auth.getUserByEmail(email);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to get user by email: ${error}`),
        404
      );
    }
  }

  async createUser(
    userData: admin.auth.CreateRequest
  ): Promise<admin.auth.UserRecord> {
    try {
      return await this.auth.createUser(userData);
    } catch (error) {
      throw new AppError(new Error(`Failed to create user: ${error}`), 500);
    }
  }

  async updateUser(
    uid: string,
    userData: admin.auth.UpdateRequest
  ): Promise<admin.auth.UserRecord> {
    try {
      return await this.auth.updateUser(uid, userData);
    } catch (error) {
      throw new AppError(new Error(`Failed to update user: ${error}`), 500);
    }
  }

  async deleteUser(uid: string): Promise<void> {
    try {
      await this.auth.deleteUser(uid);
    } catch (error) {
      throw new AppError(new Error(`Failed to delete user: ${error}`), 500);
    }
  }

  // Messaging methods
  async sendToTopic(message: TopicMessage): Promise<string> {
    try {
      const payload: admin.messaging.Message = {
        topic: message.topic,
        notification: {
          title: message.notification.title,
          body: message.notification.body,
          ...(message.notification.imageUrl && {
            imageUrl: message.notification.imageUrl,
          }),
        },
        ...(message.data && { data: message.data }),
      };

      return await this.messaging.send(payload);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to send message to topic: ${error}`),
        500
      );
    }
  }

  async sendToToken(message: TokenMessage): Promise<string> {
    try {
      const payload: admin.messaging.Message = {
        token: message.token,
        notification: {
          title: message.notification.title,
          body: message.notification.body,
          ...(message.notification.imageUrl && {
            imageUrl: message.notification.imageUrl,
          }),
        },
        ...(message.data && { data: message.data }),
      };

      return await this.messaging.send(payload);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to send message to token: ${error}`),
        500
      );
    }
  }

  async sendMulticast(
    message: MulticastMessage
  ): Promise<admin.messaging.BatchResponse> {
    try {
      const payload: admin.messaging.MulticastMessage = {
        tokens: message.tokens,
        notification: {
          title: message.notification.title,
          body: message.notification.body,
          ...(message.notification.imageUrl && {
            imageUrl: message.notification.imageUrl,
          }),
        },
        ...(message.data && { data: message.data }),
      };

      return await this.messaging.sendEachForMulticast(payload);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to send multicast message: ${error}`),
        500
      );
    }
  }

  async subscribeToTopic(
    tokens: string[],
    topic: string
  ): Promise<admin.messaging.MessagingTopicManagementResponse> {
    try {
      return await this.messaging.subscribeToTopic(tokens, topic);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to subscribe to topic: ${error}`),
        500
      );
    }
  }

  async unsubscribeFromTopic(
    tokens: string[],
    topic: string
  ): Promise<admin.messaging.MessagingTopicManagementResponse> {
    try {
      return await this.messaging.unsubscribeFromTopic(tokens, topic);
    } catch (error) {
      throw new AppError(
        new Error(`Failed to unsubscribe from topic: ${error}`),
        500
      );
    }
  }

  // Firestore methods
  async createDocument(
    collection: string,
    data: Record<string, unknown>,
    docId?: string
  ): Promise<string> {
    try {
      const docRef = docId
        ? this.firestore.collection(collection).doc(docId)
        : this.firestore.collection(collection).doc();

      await docRef.set(data);
      return docRef.id;
    } catch (error) {
      throw new AppError(new Error(`Failed to create document: ${error}`), 500);
    }
  }

  async getDocument(
    collection: string,
    docId: string
  ): Promise<Record<string, unknown>> {
    try {
      const doc = await this.firestore.collection(collection).doc(docId).get();

      if (!doc.exists) {
        throw new AppError(new Error('Document not found'), 404);
      }

      return { id: doc.id, ...doc.data() };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(new Error(`Failed to get document: ${error}`), 500);
    }
  }

  async updateDocument(
    collection: string,
    docId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.firestore.collection(collection).doc(docId).update(data);
    } catch (error) {
      throw new AppError(new Error(`Failed to update document: ${error}`), 500);
    }
  }

  async deleteDocument(collection: string, docId: string): Promise<void> {
    try {
      await this.firestore.collection(collection).doc(docId).delete();
    } catch (error) {
      throw new AppError(new Error(`Failed to delete document: ${error}`), 500);
    }
  }

  async queryDocuments(
    collection: string,
    query: FirestoreQueryCondition[]
  ): Promise<Record<string, unknown>[]> {
    try {
      let ref: admin.firestore.Query = this.firestore.collection(collection);

      for (const condition of query) {
        ref = ref.where(condition.field, condition.operator, condition.value);
      }

      const snapshot = await ref.get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      throw new AppError(new Error(`Failed to query documents: ${error}`), 500);
    }
  }

  // Utility methods
  async verifyConnection(): Promise<boolean> {
    try {
      await this.auth.listUsers(1);
      return true;
    } catch (error) {
      console.error('Firebase connection verification failed:', error);
      return false;
    }
  }

  getApp(): admin.app.App {
    return this.app;
  }

  getMessaging(): admin.messaging.Messaging {
    return this.messaging;
  }

  getAuth(): admin.auth.Auth {
    return this.auth;
  }

  getFirestore(): admin.firestore.Firestore {
    return this.firestore;
  }

  getDatabase(): admin.database.Database {
    return this.database;
  }

  // Realtime Database methods
  async writeMessageNotification(
    challengeId: string,
    messageId: string,
    messageData: {
      id: string;
      challenge_id: string;
      sent_by: string;
      sent_time: string;
    }
  ): Promise<void> {
    try {
      const messageRef = this.database.ref(
        `challenges/${challengeId}/messages/${messageId}`
      );
      await messageRef.set({
        ...messageData,
        timestamp: Date.now(),
      });
    } catch (error) {
      throw new AppError(
        new Error(
          `Failed to write message notification to Firebase: ${error instanceof Error ? error.message : 'Unknown error'
          }`
        ),
        500
      );
    }
  }

  async writeChallengeUpdateNotification(
    challengeId: string
  ): Promise<void> {
    try {
      const updateRef = this.database.ref(
        `challenges/${challengeId}/update`
      );
      await updateRef.set({
        challenge_id: challengeId,
        timestamp: Date.now(),
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      throw new AppError(
        new Error(
          `Failed to write challenge update notification to Firebase: ${error instanceof Error ? error.message : 'Unknown error'}`
        ),
        500
      );
    }
  }
}

export const firebaseService = new FirebaseService();
