# Security Specification: H_gph CGP Studio Firestore Rules

## 1. Data Invariants
1. All Firestore documents belong exclusively to an authenticated, email-verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. No unauthenticated or cross-user read, list, create, update, or delete operations are ever permitted.
3. No plaintext encryption keys, passphrases, or unencrypted prompts are stored in Firestore; only AES-256-GCM envelopes and PBKDF2 salt/verifier metadata are permitted.
4. `ownerUid` must equal `request.auth.uid` on creation and is immutable on updates.
5. `createdAt` and `updatedAt` timestamps must equal `request.time`.
6. Every string field has strict `.size()` bounds and enum/regex checks to prevent resource exhaustion and shadow fields.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1/records/rec1`.
2. Unverified email user (`email_verified: false`) attempting write to `/users/uid1/records/rec1`.
3. Cross-user read/list to `/users/uid2/records` by `uid1`.
4. Spoofed `ownerUid` (`ownerUid: "uid2"`) in create payload by `uid1`.
5. Shadow field injection (`isAdmin: true`) in `EncryptedExecutionRecord` create.
6. Client-forged `createdAt` timestamp (`createdAt != request.time`).
7. Oversized `ciphertextBase64` (> 150,000 chars) denial-of-wallet payload.
8. Invalid document ID path traversal or oversized ID (`> 128` chars or special chars).
9. Invalid `provenanceSha256` format (not 64 lowercase hex chars).
10. Invalid `algorithm` (`"NONE"` instead of `"AES-256-GCM"`).
11. Mutating immutable `ownerUid` or `createdAt` during `UserVaultConfig` update.
12. Deleting another user's record `/users/uid2/records/rec1` by `uid1`.
