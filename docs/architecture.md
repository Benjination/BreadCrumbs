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

- User profile and preferences: identity, timezone, chosen summary weekday/time, and consent settings.
- Journal entries: owner, local calendar date, text, timestamps, and optional transcription metadata.
- Summary drafts: owner, exact covered date range, generated text, review/redaction state, and lifecycle status.
- Shared summaries and friendships: future feature only; never infer sharing consent from account or friend status.

Finalize Firestore collection paths, retention/deletion behavior, timezone policy, and access rules before enabling persistence.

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