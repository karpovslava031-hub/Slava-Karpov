# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Publications (`/posts/{postId}`)**:
   - Only verified admins may create, edit, or delete publications.
   - Unpublished drafts (`published == false`) are strictly invisible to non-admins on both `get` and `list` operations.
   - Non-admin verified users may only increment/decrement `likesCount` by `±1` atomically alongside creating/deleting their own `/posts/{postId}/likes/{uid}` document, or increment `commentsCount` by `+1` / `-1` atomically alongside creating/deleting their own comment.
2. **Comments (`/posts/{postId}/comments/{commentId}`)**:
   - A comment can only be created on an existing, published post by a verified signed-in user whose `authorId == request.auth.uid`.
   - Only the comment author (or an admin) can edit `content` or delete the comment; `authorId`, `postId`, and `createdAt` are immutable.
3. **Discussions & Messages (`/discussions/{topicId}`, `/discussions/{topicId}/messages/{messageId}`)**:
   - Verified signed-in users can create discussions with `pinned == false`, `repliesCount == 0`, and `authorId == request.auth.uid`.
   - Only admins can toggle `pinned` or delete arbitrary topics.
   - Topic authors can edit `title`, `body`, `tag`, `updatedAt` or delete their own topic.
   - Messages require the parent discussion to exist (`exists()`). Message `repliesCount` on parent increments atomically (`±1`) with message creation/deletion.
4. **PII Isolation (`/users/{userId}/private/{docId}`)**:
   - User email and preferences are strictly isolated under `/users/{userId}/private/info` and readable/writable only by `isOwner(userId)` or `isAdmin()`.
   - Public `/userProfiles/{userId}` contains no email, phone, or role fields; `allow list: if false` prevents scraping.
5. **Bookmarks, User Comment Index, Notifications**:
   - Bookmarks and `myComments` are strictly owned by `userId`.
   - Notifications can be created by a verified user (`senderId == request.auth.uid`) with `read == false`, and read/marked-read/deleted only by the recipient (`isOwner(userId)`).
6. **Temporal & Identity Integrity**:
   - All `createdAt` and `updatedAt` fields must equal `request.time`.
   - All IDs match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoofing**: Admin email in token with `email_verified: false` attempting to create a post -> `PERMISSION_DENIED`.
2. **Draft Scraping (`list` bypass)**: Reader listing `/posts` without `where('published', '==', true)` -> `PERMISSION_DENIED`.
3. **Ghost Field Injection (Shadow Update)**: User updating `/userProfiles/{uid}` with extra field `{ role: 'admin' }` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Comment**: User creating comment with `authorId: 'other-uid'` -> `PERMISSION_DENIED`.
5. **Orphaned Comment**: Creating comment under non-existent or unpublished `postId` -> `PERMISSION_DENIED`.
6. **Pin Escalation in Discussion**: Non-admin creating discussion with `pinned: true` -> `PERMISSION_DENIED`.
7. **Likes Inflation Attack**: User updating `posts/{postId}` `likesCount` by `+500` without matching `/likes/{uid}` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Creating discussion with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Reading or creating document with 500-char ID or invalid characters (`../hack`) -> `PERMISSION_DENIED`.
10. **PII Cross-Read**: User A attempting `get` on `/users/userB/private/info` -> `PERMISSION_DENIED`.
11. **Notification Pre-Read / Forged Sender**: Creating notification for `userB` with `senderId: 'userC'` or `read: true` -> `PERMISSION_DENIED`.
12. **Site Settings Tampering**: Non-admin attempting to update `/siteSettings/main` or `/siteLinks/{id}` -> `PERMISSION_DENIED`.
