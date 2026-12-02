# Security Specification & Payload-First TDD (`KantorLynk`)

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: Every document under `/users/{userId}/transactions/{txId}`, `/users/{userId}/projects/{projectId}`, and `/users/{userId}/settings/{settingId}` belongs exclusively to `userId` (`ownerId == request.auth.uid == userId`). Buyer PII (`buyerEmail`, `buyerPhone`, `buyerName`) is never readable or listable by any other user.
2. **Verified Identity Required**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **Terminal State Locking**: Once a `LynkTransaction` reaches `supportStatus == 'resolved'` or a `LynkProject` reaches `currentStage == 'completed'`, non-admin updates are rejected.
5. **Bounded Payload & Path IDs**: All path IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and numeric field enforces explicit min/max boundaries.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/users/uidA/transactions/tx1` with `auth == null`.
2. **Unverified Email Spoofing**: Writing `/users/uidA/projects/p1` with `email_verified: false`.
3. **Cross-Tenant PII Theft**: User `uidB` reading `/users/uidA/transactions/tx1`.
4. **Cross-Tenant List Scraping**: User `uidB` listing `/users/uidA/transactions`.
5. **Identity Spoofing on Create**: User `uidA` creating `/users/uidA/projects/p1` with `ownerId: "uidB"`.
6. **Shadow Field Injection**: Creating a `LynkTransaction` with extra ghost field `isAdmin: true`.
7. **ID Poisoning**: Creating a document with path ID `"../../etc/passwd"` or 500-char junk ID.
8. **Client Timestamp Tampering**: Creating a transaction with a forged past `createdAt` instead of `request.time`.
9. **Immutable Field Mutation**: Updating `ownerId`, `referenceId`, or `createdAt` on an existing `LynkTransaction`.
10. **Value Poisoning on Update**: Updating `LynkTransaction.supportStatus` to `"hacked"` or `autoReplyText` to a 5KB string.
11. **Terminal State Bypass**: Updating a `LynkTransaction` whose existing `supportStatus == 'resolved'`.
12. **Negative/Overflow Numeric Injection**: Creating a `LynkProject` with `price: -50000` or `curationProgress: 999`.
