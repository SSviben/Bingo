export interface FirebaseConfig {
  projectId: string;
  privateKey: string;
  clientEmail: string;
}

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
}

export interface TopicMessage {
  topic: string;
  notification: NotificationPayload;
  data?: Record<string, string>;
}

export interface TokenMessage {
  token: string;
  notification: NotificationPayload;
  data?: Record<string, string>;
}

export interface MulticastMessage {
  tokens: string[];
  notification: NotificationPayload;
  data?: Record<string, string>;
}

export interface FirestoreQueryCondition {
  field: string;
  operator:
    | '=='
    | '!='
    | '<'
    | '<='
    | '>'
    | '>='
    | 'array-contains'
    | 'array-contains-any'
    | 'in'
    | 'not-in';
  value: unknown;
}

export interface FirebaseUserData {
  uid: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  emailVerified?: boolean;
  disabled?: boolean;
  metadata?: {
    creationTime?: string;
    lastSignInTime?: string;
  };
}

export interface FirebaseAuthResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}
