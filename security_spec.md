# AL ANWAR Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny:** All unmatched Firestore paths deny reads and writes.
2. **Verified Identity:** Any authenticated write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Authority:** Admin-only collections (`/admins`, `/readings`, `/achievements`, `/tasks` writes) require `isAdmin()`, verified via `request.auth.token.email_verified == true && (request.auth.token.email == 'play123playff@gmail.com' || exists(/databases/$(database)/documents/admins/$(request.auth.uid)))`.
4. **PII Isolation:** Private `email` and `address` live exclusively in `/users/{userId}` and are readable only by the owner (`request.auth.uid == userId`) or an admin. Public `/leaderboard/{userId}` stores only non-PII display scoreboard fields (`name`, `locality`, `photoUrl`, coin counters).
5. **Attempt Integrity & Coin Bounds:** `/users/{userId}/attempts/{taskId}` requires both parent `/users/{userId}` and `/tasks/{taskId}` to exist, is immutable after creation (`update`/`delete` denied), and profile/leaderboard coin updates are bounded to `+10` max per write.
6. **Temporal & Structural Integrity:** `createdAt == request.time` on create and stays immutable; `updatedAt == request.time` on create and update; all strings enforce `.size()` limits; all IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated write to `/readings/r1`.
2. Non-admin verified user creating `/tasks/2026-11-30_q1`.
3. Admin creating `/tasks/2026-11-30_q1` with unverified email (`email_verified: false`) spoofed as `play123playff@gmail.com`.
4. User A reading `/users/userB` (PII blanket/cross-user read).
5. User A creating `/users/userA` with `totalCoins: 500` (initial coin inflation).
6. User A updating `/users/userA` with an extra shadow field `{ isAdmin: true }`.
7. User A updating `/users/userA` with `totalCoins: existing + 100` (exceeding 10-coin per-question bound).
8. User A creating `/users/userA/attempts/nonexistent_task` (orphan attempt without parent task).
9. User A updating `/users/userA/attempts/2026-11-30_q1` after submission (attempt mutability).
10. Admin writing `/readings/bad..id` with invalid document ID path traversal characters.
11. Admin creating `/tasks/2026-11-30_q1` with `options: ["A", "B"]` (array size != 4) or non-string option.
12. User A writing client-forged `createdAt` timestamp instead of `request.time`.
