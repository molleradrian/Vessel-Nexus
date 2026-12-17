# Vessel Nexus Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every document path not explicitly matched is denied for all reads and writes.
2. **Verified Identity**: All writes and private reads require an authenticated user (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`) and strict ownership (`request.auth.uid == userId`).
3. **PII Isolation**: User email and display metadata are stored exclusively under `/users/{userId}/private/profile`, accessible only by the owner (`userId == request.auth.uid`).
4. **Path Variable Hardening**: Every single-document operation validates path IDs (`userId`, `execId`, `snapshotId`, `actionId`) against `^[a-zA-Z0-9_\\-]+$` and `size() <= 128`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must strictly equal `request.time`, and `createdAt` / `uid` / `userId` / `actionId` are immutable after creation.
6. **Strict Key & Type Enforcement**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, numeric bounds, and bounded string/list sizes.
7. **List Query Isolation**: Subcollection `list` operations are strictly scoped to `request.auth.uid == userId` and `resource.data.userId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `get /users/uid1/private/profile` with `auth = null`.
2. **Cross-Tenant PII Read**: `get /users/uid1/private/profile` as `uid2` (`email_verified: true`).
3. **Unverified Email Write**: `create /users/uid1/private/profile` with `auth.token.email_verified = false`.
4. **Identity Spoofing on Create**: `create /users/uid1/directive_executions/exec1` with `userId: "uid2"`.
5. **Shadow Ghost Field Injection**: `create /users/uid1/trajectory_snapshots/snap1` adding `"isAdmin": true`.
6. **Document ID Poisoning**: `create /users/uid1/day2_custom_actions/bad$id..with spaces` (fails `isValidId`).
7. **Client-Spoofed Timestamp**: `create /users/uid1/directive_executions/exec1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Immutable Owner Mutation**: `update /users/uid1/progress/day2_actions` changing `userId` to `"uid2"`.
9. **Denial-of-Wallet Oversized String**: `create /users/uid1/day2_custom_actions/act1` with `title` of length 500 chars (`> 160`).
10. **Unbounded Array / Invalid Element Type**: `create /users/uid1/progress/day2_actions` with `completedActionIds: [123]` or 51 items.
11. **Out-of-Bounds / Invalid Enum Payload**: `create /users/uid1/day2_custom_actions/act1` with `leverage: "Ultra"` or `coherenceScore: 9999`.
12. **Blanket Collection Group / Unmatched Path Write**: `write /test/connection` or `list /users/uid1/day2_custom_actions` as `uid2`.
