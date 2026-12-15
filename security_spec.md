# Security Specification — Opus SalesPro V9.5

## 1. Data Invariants
1. Every user workspace and all nested subcollection folders (`customers`, `quotations`, `proofs`, `vehicles`, `ledger`, `testDrives`, `expenses`, `brokers`, `services`, `activities`, `playbook`) are strictly isolated under `/users/{userId}`.
2. No unauthenticated or unverified-email user can read, list, create, update, or delete any document.
3. Every subcollection document MUST carry `ownerId == request.auth.uid`, which is immutable on update.
4. Every document ID path variable must pass `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on single-document operations (`get`, `create`, `update`, `delete`).
5. Every string field is bounded by `.size()` and every array field (`docs`, `timeline`, `mediaItems`, `brochureTable`, `done`) is bounded by `.size()`.
6. Timestamps (`createdAt`, `updatedAt`) MUST equal `request.time` (serverTimestamp).

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/{uid}/customers/{id}`
2. Unverified email (`email_verified: false`) create on `/users/{uid}/customers/{id}`
3. Cross-tenant read by User B on `/users/{userA}/customers/{id}`
4. Cross-tenant list by User B on `/users/{userA}/proofs`
5. Identity spoofing: User A writing `ownerId: userB` inside `/users/{userA}/customers/{id}`
6. Shadow field injection: Adding `isAdmin: true` to `/users/{userA}` or `/users/{userA}/customers/{id}`
7. Path ID poisoning: Creating `/users/{userA}/customers/bad$id..with..chars`
8. Timestamp spoofing: Setting `updatedAt` to a client-provided past timestamp instead of `request.time`
9. Immutable field mutation: Changing `ownerId` or `createdAt` during `update`
10. Resource exhaustion: Injecting >2000 char string in `notes` or >20 items in `mediaItems`
11. Invalid enum status: Setting customer `status: "SuperAdmin"`
12. Root catch-all probe: Attempting read/write on `/unknown/doc`
