# CUKUP Founder Monitoring System — Security Specification (Phase 0)

## 1. Data Invariants (Privacy, Zero-PII & Zero-Trust)

1. **Zero PII & Zero Financial Data in Monitoring**:
   - No monitoring collection (`monitoring_participants`, `monitoring_participants/{uid}/events`, `pilot_impact_surveys`, `identity_migrations`, `monitoring_config`) may accept or store `email`, `phone`, `nik`, `name`, `address`, `amount`, `balance`, `transaction`, `prompt`, `response`, or `chat` fields.
   - Strict allowlisting (`data.keys().hasAll(...) && data.keys().hasOnly(...)`) rejects any shadow or personal field at the Firestore Rules layer and at the Express API layer.
2. **Backend-Managed Verified Anonymous Identity**:
   - Participant identities use Firebase Anonymous Auth `uid` (`request.auth.uid`), never manual `P001–P020` codes, URL query params, or unverified localStorage IDs.
   - A `monitoring_participants/{uid}` document can only be created when `incoming().uid == request.auth.uid` and `uid == participantUid`.
   - Subcollection `monitoring_participants/{uid}/events/{eventId}` requires the parent participant document to exist AND have `consentAccepted == true && consentStatus == 'accepted'`.
3. **Immutable Audit & Temporal Integrity**:
   - Server timestamp `request.time` is strictly enforced on `createdAt`, `updatedAt`, and `timestamp`.
   - `uid` and `createdAt` are immutable after document creation (`incoming().uid == existing().uid && incoming().createdAt == existing().createdAt`).
   - `pilot_impact_surveys` use terminal state locking (`status == 'submitted'` cannot be altered by non-admins).
4. **Separate Individual Identity vs Family Space**:
   - Individual `uid` (`participantUid`) is strictly separated from `family_spaces/{spaceId}` and `family_spaces/{spaceId}/members/{memberUid}` (`role in ['owner', 'editor', 'viewer']`).
   - Creating a `FamilySpace` or executing an `identity_migrations` mapping requires a permanent verified identity (`request.auth.token.email_verified == true`), never an unverified or anonymous auto-merge.
5. **Strict Admin Authorization**:
   - Admin access requires authenticated identity with `request.auth.token.email_verified == true` matching the bootstrapped verified admin email OR a trusted `admins/{uid}` record.
   - Users are strictly prohibited from writing to `admins/{uid}` to self-escalate privileges.
6. **Consent Revocation & Data Deletion**:
   - Participant owners (`request.auth.uid == participantUid`) may update their `consentStatus` to `'revoked'` or delete their `monitoring_participants/{uid}`, `events/{eventId}`, and `pilot_impact_surveys/{surveyId}` records at any time without affecting their financial `localStorage` data.

---

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Malicious Payload / Context | Expected Result |
|---|---|---|---|---|
| 1 | **Identity Spoofing** | `monitoring_participants/victim_uid` | Authenticated as `attacker_uid`, body sets `uid: "victim_uid"` | `PERMISSION_DENIED` |
| 2 | **Shadow / Ghost Field Injection** | `monitoring_participants/attacker_uid` | Valid fields plus `isAdmin: true` or `email: "leak@test.com"` | `PERMISSION_DENIED` (`hasOnly` rejects ghost key) |
| 3 | **Financial / PII Leak Injection** | `monitoring_participants/uid/events/evt1` | Event payload adds `amount: 50000` or `prompt: "gaji 5jt"` | `PERMISSION_DENIED` |
| 4 | **Unconsented Event Write** | `monitoring_participants/uid/events/evt1` | Parent doc has `consentAccepted: false` or `consentStatus: "revoked"` | `PERMISSION_DENIED` (Master Gate `get()` rejects) |
| 5 | **ID Poisoning (Resource Exhaustion)** | `monitoring_participants/<150-char-id>` | Document ID exceeds 128 chars or contains `/../$` | `PERMISSION_DENIED` (`isValidId` rejects) |
| 6 | **Client Timestamp Forgery** | `monitoring_participants/uid` | `createdAt` set to backdated timestamp instead of `request.time` | `PERMISSION_DENIED` |
| 7 | **Privilege Self-Escalation** | `admins/attacker_uid` | Regular or anonymous user attempts to create `admins/attacker_uid` | `PERMISSION_DENIED` |
| 8 | **Unverified Email Admin Spoof** | `monitoring_config/global` | Token has admin email string with `email_verified: false` | `PERMISSION_DENIED` |
| 9 | **Blanket Collection Scraping (`list`)** | `monitoring_participants` / `pilot_impact_surveys` | Non-admin user calls `list` without `where('uid', '==', auth.uid)` | `PERMISSION_DENIED` |
| 10 | **Terminal State Tampering** | `pilot_impact_surveys/s1` | Non-admin tries to update already `submitted` survey score | `PERMISSION_DENIED` |
| 11 | **Unverified Account Migration Hijack** | `identity_migrations/m1` | Anonymous or unverified user creates migration targeting someone else's `previousUid` or non-existent parent | `PERMISSION_DENIED` |
| 12 | **Unauthorized Global Kill-Switch** | `monitoring_config/global` | Non-admin participant attempts to disable `collectionEnabled` for everyone | `PERMISSION_DENIED` |
