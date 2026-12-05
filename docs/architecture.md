# Initial architecture

This document describes intended boundaries, not completed features.

## Principles

- Keep each product feature in its own folder; UI pages should call feature services rather than Firebase SDKs directly.
- Keep Firebase access behind `src/shared/firebase/` and feature service modules so data access can be tested and changed independently.
- Treat journal entries as private by default. Enforce ownership in Firebase Security Rules and trusted backend code, not only in the UI.
- Never expose model credentials or privileged Firebase credentials to the browser. Summary generation belongs in a trusted backend.
- Keep social sharing opt-in and separate from private journal data. A future friend must only receive explicitly finalized/shared summaries.
- Keep the UI responsive and accessible for Mac and iPhone browsers. Evaluate native packaging only after the web experience is established.

## Intended data areas

- User profile and preferences: Firebase Auth UID as the stable internal identity; unique invite code for friend discovery; timezone, chosen summary weekday/time, and consent settings. Do not expose email as a friend identifier.
- Journal entries: owner, local calendar date, text, timestamps, and optional transcription metadata.
- Summary drafts: owner, exact covered date range, generated text, review/redaction state, and lifecycle status.
- Friend requests and canonical friendship edges: implemented as separate top-level relationship documents. Shared summaries remain future-only; never infer sharing consent from account or friend status.

Finalize Firestore collection paths, retention/deletion behavior, timezone policy, and access rules before enabling persistence.

## Friend identity

- Every account keeps its Firebase Auth UID as its immutable internal identifier. Do not use the invite code as a document ownership key.
- Each account receives a random, high-entropy invite code displayed in Settings. It is claimed with an atomic Firestore transaction and a matching code registry document, preventing duplicate claims.
- The registry contains no profile or email data and cannot be listed. The current authenticated client performs a direct lookup of a high-entropy code to resolve the target UID; the UI displays invite codes, not UIDs or emails. Add App Check and rate limiting (or move lookup behind trusted backend code) before broad public growth.
- A code only identifies a potential friend; it does not create a friendship or grant feed access. Invite-code lookup uses a direct document get (no directory listing).
- Store directed requests in `friendRequests/{senderUid}__{recipientUid}` with participant IDs, invite-code snapshots, status, and timestamps. Use composite indexes for bounded incoming/outgoing pending-request queries.
- Store an accepted friendship once in `friendships/{lowerUid}__{higherUid}` with the two member UIDs and invite-code snapshots. Query connections with `array-contains` on the signed-in UID; do not duplicate the friendship under both users.
- Firestore rules restrict request reads/updates to participants, edge reads/deletes to members, and create the friendship edge atomically with acceptance. Journal entry paths and sharing permissions remain separate.
- A code only creates a pending request; it does not grant feed access. Blocking, rate limiting/App Check, and explicit summary sharing remain follow-up protections/features before broad public growth.

## Summary lifecycle

1. A trusted scheduler determines each user's due summary using the user's timezone and configured morning time.
2. It gathers that user's entries for the seven dates immediately preceding the summary date; the summary date itself is excluded.
3. A server-side privacy pass detects likely names, locations, and other identifiers and marks them for review. Automated detection is imperfect and must not be presented as a guarantee of anonymization.
4. A trusted AI provider adapter produces a draft. The chosen open-source model must be hosted and operated separately; "free" model weights do not make compute/hosting free.
5. The user reviews redactions and the draft. Only an explicit finalize action can transition it to finalized; sharing remains a separate opt-in action.

## Open decisions before implementation

- Firebase project, supported environments, and local emulator workflow.
- Exact summary weekday/time configuration and behavior for daylight-saving changes or missed runs.
- Self-hosted model and hosting location, data retention, and safeguards for sending journal content to it.
- Speech-to-text implementation and browser/device support; request microphone permission only after a user action.
- Whether generated drafts and transcripts are retained, and account/data deletion requirements.
- Apple sign-in provider configuration and the native wrapper strategy, if App Store distribution is pursued.
- Whether invite codes should be permanent or rotatable, plus the trusted lookup/friend-request flow and abuse/rate-limit controls.