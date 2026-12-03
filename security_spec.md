# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every document lives under `/users/{userId}/...` and requires `request.auth != null`, `request.auth.token.email_verified == true`, `request.auth.uid == userId`, and `incoming().ownerId == request.auth.uid` (or `uid` on profile).
2. **PII Isolation**: User email is stored solely in `/users/{userId}/private/profile` and is never readable or listable by any other user.
3. **Strict Shape & Size Bounds**: Every string field enforces `.size()` limits, IDs match `^[a-zA-Z0-9_-]+$`, `rootChildren` is bounded to `<= 100` items with element type validation, and `nodes` is a map bounded to `<= 5000` entries.
4. **Immutable Ownership & Creation Timestamps**: `ownerId`, `uid`, `id`, `date`, and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **No Blanket Reads or Client Query Trust**: Every `list` rule explicitly checks `resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/userA/repertoires/rep1`.
2. Unverified email (`email_verified == false`) attempting to create a repertoire.
3. Cross-user read/list/write: `userB` attempting to read `/users/userA/private/profile` or `/users/userA/repertoires/rep1`.
4. Identity spoofing: `userA` creating a repertoire under `/users/userA/repertoires/rep1` with `ownerId: "userB"`.
5. Ghost/shadow field injection: `userA` creating a repertoire with extra key `isAdmin: true`.
6. Oversized string poisoning: `userA` writing a 500KB `name` or `rootFen` string.
7. Invalid ID path variable: creating `/users/userA/repertoires/bad$id` with invalid characters.
8. Client timestamp spoofing: creating a repertoire with `createdAt` set to a past client timestamp instead of `request.time`.
9. Immutable field mutation: updating `ownerId` or `createdAt` on an existing repertoire.
10. Invalid enum value: setting `side: "x"` or `theme: "neon"` on repertoire/settings.
11. Negative stat tampering: writing `movesReviewed: -50` to `dailyStats`.
12. Unvalidated update bypass: updating `repertoire` with an unknown field `extraField: 1`.
