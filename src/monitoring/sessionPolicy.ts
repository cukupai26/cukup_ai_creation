import { type ConsentStatus, MONITORING_FEATURES } from './types.ts';

export interface LocalConsentRecord {
  status: ConsentStatus;
  consentVersion: string;
  updatedAt: string;
  promptDismissed?: boolean;
  /**
   * Local random anonymous UUID stored in browser localStorage when user accepts participation.
   */
  anonymousParticipantId?: string;
  /**
   * True only when the participant explicitly chose "Tautkan ke Akun Google Permanen".
   */
  linkedPermanently?: boolean;
  /**
   * Last participant UID synced with backend for this browser profile.
   * Informational only; never used to auto-merge separate UIDs.
   */
  lastParticipantUid?: string;
}

export const DEFAULT_LOCAL_CONSENT: LocalConsentRecord = {
  status: 'pending',
  consentVersion: 'v1.0',
  updatedAt: '',
  promptDismissed: false,
  linkedPermanently: false,
};

export interface AuthUserLike {
  uid?: string | null;
  isAnonymous?: boolean | null;
}

export const LOCAL_ANON_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidLocalAnonymousUuid(value: unknown): value is string {
  return typeof value === 'string' && LOCAL_ANON_UUID_REGEX.test(value.trim());
}

/**
 * Generates an RFC-4122 v4 random UUID using Web Crypto APIs (no PII, no hardware IDs).
 */
export function generateLocalAnonymousUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Determines whether an existing Firebase Auth user in [DEFAULT] (participantAuth)
 * represents an explicitly linked permanent participant account.
 */
export function canReuseParticipantUser(
  user: AuthUserLike | null | undefined,
  consent: Pick<LocalConsentRecord, 'linkedPermanently'>
): boolean {
  if (!user?.uid) return false;
  if (consent.linkedPermanently === true) return true;
  return false;
}

/**
 * Checks whether startup should register/sync participant consent with backend
 * for the active participant UID / local anonymous UUID.
 */
export function shouldSyncParticipantConsentOnStartup(
  uid: string | null | undefined,
  consent: LocalConsentRecord
): boolean {
  if (consent.status !== 'accepted' || !uid) return false;
  return consent.lastParticipantUid !== uid;
}

export function shouldTrackParticipantEvent(
  consentStatus: ConsentStatus,
  featureKey: string
): boolean {
  if (consentStatus !== 'accepted') return false;
  return (MONITORING_FEATURES as readonly string[]).includes(featureKey);
}

export function validateDualSessionIsolation(
  participant: AuthUserLike | null | undefined,
  founder: AuthUserLike | null | undefined
): { isolated: boolean; sameUid: boolean } {
  const pUid = participant?.uid || null;
  const fUid = founder?.uid || null;
  if (!pUid || !fUid) {
    return { isolated: true, sameUid: false };
  }
  const sameUid = pUid === fUid;
  return {
    isolated: !sameUid,
    sameUid,
  };
}
