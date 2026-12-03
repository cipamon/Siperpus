# Security Specification — SIPERPUS SMASA KUDUS

## 1. Data Invariants & Relational Ownership
1. **Default-Deny Safety Net**: Every path not explicitly matched is rejected (`allow read, write: if false;`).
2. **Verified Identity Invariant**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Bootstrap & Registry Invariant**: `isAdmin()` is true only if `isVerifiedUser()` and either `request.auth.token.email == 'cipamon@gmail.com'` or `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`.
4. **Privilege Escalation Prevention**: During `/users/{userId}` creation, non-admin users cannot assign themselves `ADMIN` or `PETUGAS` roles (must be `SISWA`, `GURU`, `TENDIK`, or `TAMU`), and cannot modify `role` during updates unless `isAdmin()`.
5. **PII Split Collection Invariant**: Sensitive PII (`email`, `nisNip`, `telepon`, `alamat`) is isolated in `/users/{userId}/private/{infoId}` and readable/writable strictly by `isOwner(userId) || isAdmin()`, with parent existence check (`exists(/databases/$(database)/documents/users/$(userId))`).
6. **Master Gate for Subcollections**: Access to `/users/{userId}/chats/{chatId}` and `/users/{userId}/private/{infoId}` requires that the parent `/users/{userId}` document exists and its `status != 'DIBLOKIR'`.
7. **Temporal Integrity**: `createdAt == request.time` on `create`; `updatedAt == request.time` and `createdAt == existing().createdAt` on `update`.
8. **Terminal State Locking**: Once a `ChatSession` reaches `status == 'CLOSED'` or a `LibrarySyncShard` reaches `status == 'ARCHIVED'`, no further updates are permitted unless `isAdmin()`.

## 2. The "Dirty Dozen" Payloads
1. **Shadow Field Injection**: Adding `"isSuperAdmin": true` to `/users/{userId}` — rejected by `data.keys().hasOnly(...)`.
2. **Unverified Email Spoof**: Calling write with `email: "cipamon@gmail.com"` but `email_verified: false` — rejected by `isVerifiedUser()`.
3. **Self-Assigned Admin Role**: Creating `/users/{userId}` with `role: "ADMIN"` as a normal user — rejected by role creation gate.
4. **Cross-User Profile Hijack**: Writing `/users/userB` where `incoming().uid == "userB"` while authenticated as `userA` — rejected by `isOwner(userId) && data.uid == request.auth.uid`.
5. **PII Lateral Scraping**: Authenticated user `userA` attempting `get` or `list` on `/users/userB/private/info` — rejected by `isOwner(userId) || isAdmin()`.
6. **ID Poisoning / Oversized Path ID**: Creating document with 500-char or special-char ID — rejected by `isValidId(id)`.
7. **Timestamp Forgery**: Sending client-side past/future `createdAt` or `updatedAt` — rejected by `request.time` equality check.
8. **Immutable Field Mutation**: Updating `uid` or `createdAt` on `/users/{userId}` — rejected by immutability guards and `affectedKeys().hasOnly(...)`.
9. **Terminal State Bypass**: Updating a `CLOSED` chat session in `/users/{userId}/chats/{chatId}` — rejected by terminal state lock `existing().status != 'CLOSED'`.
10. **Unbounded Array Exhaustion**: Sending 100 messages in `ChatSession.messages` — rejected by `data.messages.size() <= 50`.
11. **Orphaned Subcollection Write**: Creating `/users/{userId}/chats/{chatId}` when `/users/{userId}` does not exist — rejected by Master Gate `get()` check.
12. **Value Poisoning on Update**: Updating `displayName` with an integer `12345` or 10KB string — rejected because `isValidUserPublicProfile(incoming())` wraps the entire `allow update` block.
