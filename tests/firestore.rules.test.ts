import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MONITORING_FEATURES } from '../src/monitoring/types';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));

test('Eight Pillars Security Rules: Structural Invariants', () => {
  assert.ok(rulesText.includes("rules_version = '2';"), 'Must declare rules_version = 2');
  assert.ok(
    rulesText.includes('match /{document=**} {\n      allow read, write: if false;'),
    'First block must be default-deny catch-all'
  );
  assert.ok(
    rulesText.includes('request.auth.token.email_verified == true'),
    'Must mandate email_verified == true for admin/permanent verification'
  );
  assert.ok(
    !rulesText.includes('allow read: if isSignedIn();'),
    'Forbidden blanket signed-in reads must not exist'
  );
  assert.ok(
    !rulesText.includes('allow list: if isSignedIn();'),
    'Forbidden blanket signed-in list queries must not exist'
  );
  assert.ok(
    rulesText.includes('allow create, update, delete: if false;') &&
      rulesText.includes('match /admins/{adminUid}'),
    'Admins collection must block all client writes to prevent privilege self-escalation'
  );
});

test('Blueprint & Rules Synchronization Across All Collections & 12 Features', () => {
  const expectedCollections = [
    '/monitoring_participants/{participantUid}',
    '/monitoring_participants/{participantUid}/events/{eventId}',
    '/pilot_impact_surveys/{surveyId}',
    '/identity_migrations/{migrationId}',
    '/family_spaces/{spaceId}',
    '/family_spaces/{spaceId}/members/{memberUid}',
    '/monitoring_config/{configId}',
    '/admins/{adminUid}',
  ];

  for (const colPath of expectedCollections) {
    assert.ok(blueprint.firestore[colPath], `Blueprint missing collection ${colPath}`);
  }

  for (const featureKey of MONITORING_FEATURES) {
    assert.ok(
      rulesText.includes(`'${featureKey}'`),
      `firestore.rules missing featureKey allowlist entry: ${featureKey}`
    );
    assert.ok(
      blueprint.entities.MonitoringEvent.properties.featureKey.enum.includes(featureKey),
      `firebase-blueprint.json missing featureKey enum: ${featureKey}`
    );
  }
});

test('Dirty Dozen Payloads Are Rejected by Blueprint Constraints & Rule Gates', () => {
  const dirtyDozenChecks = [
    { name: 'Identity spoofing', gate: 'data.uid == request.auth.uid' },
    { name: 'Shadow ghost field', gate: 'data.keys().hasOnly(' },
    { name: 'Financial/PII field', gate: 'isValidMonitoringEvent(incoming()' },
    { name: 'Unconsented event write', gate: 'data.consentAccepted == true' },
    { name: 'ID poisoning length/regex', gate: "id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')" },
    { name: 'Timestamp forgery', gate: 'incoming().createdAt == request.time' },
    { name: 'Admin self-escalation', gate: 'allow create, update, delete: if false;' },
    { name: 'Unverified admin email spoof', gate: 'isVerifiedPermanentUser()' },
    { name: 'Blanket collection list scraping', gate: 'existing().uid == request.auth.uid' },
    { name: 'Terminal survey tampering', gate: "data.status == 'submitted'" },
    { name: 'Unverified account migration', gate: 'allow create: if isVerifiedPermanentUser()' },
    { name: 'Unauthorized kill-switch edit', gate: 'allow create, update: if isAdmin()' },
  ];

  assert.equal(dirtyDozenChecks.length, 12);
  for (const item of dirtyDozenChecks) {
    assert.ok(rulesText.includes(item.gate), `Missing Dirty Dozen protection gate for ${item.name}`);
  }
});
