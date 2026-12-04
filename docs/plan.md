# BreadCrumbs Project Plan

This plan turns the current product direction and architecture into an ordered path. The current repository is only a structural skeleton; all application behavior remains to be implemented.

## First: Initial release

The first release is a private, responsive web app/PWA for Mac and iPhone browsers. It includes account access, daily entries, and a private weekly-summary draft that the user reviews and finalizes. Social features and a native iPhone app are not required for this release.

### 1. Confirm decisions and development setup

- [ ] Choose the initial Firebase project and environments (local/development and production).
- [ ] Decide whether to use the Firebase Emulator Suite during development and document setup.
- [ ] Confirm the summary weekday, local morning time, timezone behavior, and handling of daylight-saving changes or missed runs. The entry range remains the seven calendar dates before the summary date, excluding that date.
- [ ] Decide retention and deletion behavior for entries, generated drafts, and any speech transcripts.
- [ ] Choose a self-hosted open-source language model and hosting location. Define whether journal text may leave the Firebase environment and how it is protected in transit, at rest, and in logs.
- [ ] Choose the speech-to-text approach and the browsers/devices it must support.
- [ ] Add local environment templates and setup instructions without committing credentials or secrets.

**Ready to proceed when:** development environments and the key privacy, scheduling, and provider decisions are documented.

### 2. Define the data model and security rules

- [ ] Define Firestore documents for user preferences, journal entries, and summary drafts, including ownership, timestamps, local dates, and lifecycle state.
- [ ] Define a user profile with an immutable Firebase Auth UID and a unique human-readable username for future friend discovery; never use email as the friend identifier.
- [ ] Define username normalization, allowed characters/length, reserved names, and rename policy. Enforce uniqueness atomically, not with a client-only availability check.
- [ ] Define entry date and timezone conventions so the same entry is grouped consistently across devices.
- [ ] Implement and test owner-scoped Firestore rules; keep the existing deny-all rules until the tests pass.
- [ ] Define trusted backend authorization and validation for scheduled generation and user-triggered actions.
- [ ] Add account deletion and user-data deletion behavior before storing real journal data.
- [ ] Set up and verify Firebase Authentication providers: email/password, Apple, and Google.

**Ready to proceed when:** users can only access their own private records and the tested rules are safe to deploy.

### 3. Implement sign-in and app navigation

- [ ] Build login and create-account screens with validation, loading, verification, and error states.
- [ ] Restore the signed-in session and add a route guard for signed-in-only pages.
- [ ] Add a profile/username setup step after account creation so every user claims a unique friend-discovery handle before completing onboarding.
- [ ] Add sign-out and account recovery flows.
- [ ] Send signed-in users directly to the current-day journal entry screen.
- [ ] Make navigation and forms accessible and usable on small touch screens and desktop.

**Ready to proceed when:** an account can be created, signed in/out, and returned to the journal landing page after reload.

### 4. Implement private daily journaling

- [ ] Build the typed-entry composer with save, edit, delete, and clear save/error feedback.
- [ ] Save entries to Firestore under the authenticated user's ownership and the correct local calendar date.
- [ ] Add the user's entry history and a way to revisit/edit past entries.
- [ ] Add voice-to-text behind an explicit microphone action, with permission handling and an editable transcript before saving.
- [ ] Test cross-device synchronization and behavior when offline or connectivity is interrupted.

**Ready to proceed when:** a user can add and manage entries on Mac and iPhone browsers and see the same data after signing in on another device.

### 5. Implement weekly summary generation and review

- [ ] Implement a timezone-aware scheduled backend job with idempotency and retry handling.
- [ ] Select only the user's entries from the seven dates immediately before the summary date; exclude entries from the summary date.
- [ ] Add a server-side redaction-detection step for names, locations, and other likely identifying information.
- [ ] Integrate the selected self-hosted model through the backend provider adapter; keep credentials and prompts out of browser code and sensitive logs.
- [ ] Save generated output as a private draft with its covered date range and review status.
- [ ] Build the review screen so users can inspect and redact/unredact detected spans and edit the draft.
- [ ] Require an explicit finalize action. Keep finalization distinct from any future sharing action.
- [ ] Explain that automated redaction can miss identifying details; do not promise anonymization.

**Ready to proceed when:** an eligible user receives a private draft with the correct date range, can review/edit redactions, and must explicitly finalize it.

### 6. Finish the web/PWA first release

- [ ] Build responsive layouts and verify the core flows in current Mac and iPhone browsers.
- [ ] Add installable PWA metadata and app icons; decide whether offline behavior is in scope and avoid caching private content unintentionally.
- [ ] Add tests for authentication gates, entry ownership, date-range selection, scheduling/idempotency, redaction review, and finalization permissions.
- [ ] Configure production hosting, HTTPS, Firebase rules deployment, monitoring, backups, and a recovery procedure.
- [ ] Complete a privacy/security review before inviting users or storing real journal content.
- [ ] Write user-facing privacy information and explain AI processing and data retention.

**Initial release complete when:** private account, journal, and summary-review flows work across devices; security rules and critical tests pass; deployment and privacy documentation are in place.

## Later: Future enhancements

Only begin these after the private first release is stable. They are intentionally outside the initial release unless the scope is changed.

### Social features

- [ ] Design friend requests, acceptance/removal, blocking, reporting, and abuse handling.
- [ ] Let users find friends by exact username/handle; keep Firebase UIDs internal and do not reveal emails or provide unrestricted directory browsing.
- [ ] Add explicit per-summary sharing controls and an unshare/revoke flow.
- [ ] Build a friends feed that exposes only finalized summaries explicitly shared by the owner—never raw journal entries or drafts.
- [ ] Add comments with deletion, reporting, moderation, and notification preferences.
- [ ] Test authorization for every social read/write path, including revoked access and blocked users.

### Native Apple distribution

- [ ] Evaluate a native wrapper or a native client against the App Store requirements and product needs.
- [ ] Add native-specific sign-in, permissions, notifications, and secure storage where required.
- [ ] Complete Apple developer account, privacy disclosures, review assets, and App Store review preparation.
- [ ] Preserve the same Firebase identity, data ownership, and privacy guarantees across web and native clients.

### Additional product improvements

- [ ] Add export/backup tools and richer search or filters for journal history.
- [ ] Consider attachments only after storage access rules, file limits, and retention are specified.
- [ ] Improve summary editing, model evaluation, and user feedback without weakening privacy protections.
- [ ] Consider reminders, widgets, or notifications with opt-in controls.

## Keep out of scope until explicitly approved

- Public-by-default profiles or summaries.
- Sharing journal entries or unreviewed drafts with friends or AI providers beyond the selected, documented processing path.
- Treating automated redaction as a guarantee that a summary contains no identifying information.
- Enabling Firebase access by relaxing the current deny-all rules without tested ownership rules.