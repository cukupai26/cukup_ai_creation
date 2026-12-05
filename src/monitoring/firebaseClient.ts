import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const FOUNDER_ADMIN_APP_NAME = 'founder-admin';

const isPlaceholderConfig =
  !firebaseConfig?.projectId ||
  firebaseConfig.projectId === 'remixed-project-id' ||
  !firebaseConfig.firestoreDatabaseId ||
  firebaseConfig.firestoreDatabaseId === 'remixed-firestore-database-id';

let participantAppInstance: FirebaseApp | null = null;
let participantAuthInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

let founderAppInstance: FirebaseApp | null = null;
let founderAuthInstance: Auth | null = null;

if (!isPlaceholderConfig && typeof window !== 'undefined') {
  const existingApps = getApps();
  const existingDefault = existingApps.find((app) => app.name === '[DEFAULT]');
  participantAppInstance = existingDefault || initializeApp(firebaseConfig);
  dbInstance = getFirestore(participantAppInstance, firebaseConfig.firestoreDatabaseId);
  participantAuthInstance = getAuth(participantAppInstance);

  const existingFounder = existingApps.find((app) => app.name === FOUNDER_ADMIN_APP_NAME);
  founderAppInstance =
    existingFounder || initializeApp(firebaseConfig, FOUNDER_ADMIN_APP_NAME);
  founderAuthInstance = getAuth(founderAppInstance);
}

export const firebaseApp = participantAppInstance;
export const participantAuth = participantAuthInstance;
export const auth = participantAuthInstance;
export const db = dbInstance;

export const founderFirebaseApp = founderAppInstance;
export const founderAuth = founderAuthInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isFirebaseConfigured(): boolean {
  return (
    !isPlaceholderConfig &&
    Boolean(participantAppInstance && participantAuthInstance && dbInstance)
  );
}

export function isFounderFirebaseConfigured(): boolean {
  return !isPlaceholderConfig && Boolean(founderAppInstance && founderAuthInstance);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: participantAuthInstance?.currentUser?.uid ?? null,
      email: participantAuthInstance?.currentUser?.email ?? null,
      emailVerified: participantAuthInstance?.currentUser?.emailVerified ?? null,
      isAnonymous: participantAuthInstance?.currentUser?.isAnonymous ?? null,
      tenantId: participantAuthInstance?.currentUser?.tenantId ?? null,
      providerInfo:
        participantAuthInstance?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  offline: boolean;
  error?: string;
}> {
  if (!dbInstance) {
    return { connected: false, offline: false, error: 'Firebase not configured' };
  }
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
    return { connected: true, offline: false };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const offline = msg.includes('the client is offline');
    if (offline) {
      console.error('Please check your Firebase configuration.');
    }
    return { connected: false, offline, error: msg };
  }
}
