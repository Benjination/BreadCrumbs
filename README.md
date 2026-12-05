# BreadCrumbs

An installable web app for private daily journaling and reviewed weekly summaries, designed to work across Mac and iPhone and leave a path to a native Apple app later.

## Project status

Firebase Authentication screens are implemented for email/password and Google sign-in, including account creation, sign-out, and password reset. Signed-in users land on a responsive journal screen with local-date selection, typed entry, and browser speech recognition where supported. They can choose a saved entry for that day and edit it. In Settings, users set a non-unique profile username and get a unique, copyable invite code. A username is required before sending invite-code friend requests, and usernames—not invite codes—are shown in connection lists. Email-based friend lookup is not included so the current friendship flow can remain on Firebase's no-cost services. A shared friends feed, scheduling, and AI summarization are not implemented yet.

## Structure

- `src/app/` — app entry point, shell, and future navigation/authentication gate.
- `src/features/` — feature-owned pages, components, services, and types.
- `src/shared/` — Firebase client setup and shared infrastructure.
- `functions/` — trusted Firebase backend, scheduled summary generation, AI provider boundary, and privacy processing.
- `firebase/` — conservative starter security rules.
- `docs/` — [project plan](docs/plan.md), architecture, and product notes.

## Local development

1. Install Node.js and npm.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the Firebase web app settings from **Firebase Console → Project settings → General → Your apps**. The project ID is already set to `breadcrumbs-fb58a`.
4. In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password** and **Google**. Set Google's public-facing name to `project-846266861997` and provide a support email if requested.
5. Add `localhost` and `127.0.0.1` to Firebase Authentication's authorized domains for local sign-in.
6. Run `npm run dev` to start the app.

## Deploying to GitHub Pages

The web client is built locally and published to a dedicated `gh-pages` branch. GitHub Pages serves the built files from that branch at `https://benjination.github.io/BreadCrumbs/`.

Signed-in screens are separate hash-routed pages (`#/journal`, `#/settings`, and `#/friends`) so direct refreshes work on GitHub Pages and browser Back/Forward follows the page history.

The home page includes Open Graph and Twitter Card share metadata. The preview image in `images/` is copied into the production site during the Vite build.

The interface palette is sampled from the supplied artwork: cream `#FDF8EF`, logo brown `#4C3421`, bread gold `#D8A862`, and illustration sage `#809060`. The logo is used in the app header, and the bread illustration decorates the journal footer.

1. In GitHub, open **Settings → Pages** and select **Deploy from a branch**.
2. Choose branch `gh-pages` and folder `/(root)`, then save. The branch is created the first time you deploy.
3. Keep the Firebase web app settings in your local ignored `.env.local` file; the build embeds these public client settings in the static site. No GitHub Actions variables are needed.
4. In Firebase Console, add `benjination.github.io` to **Authentication → Settings → Authorized domains**. Keep the Firebase project's `firebaseapp.com` domain authorized as well.
5. From your local project folder, run `npm run deploy`. This builds the site and pushes the contents of `dist/` to `gh-pages`. Repeat after changes you want to publish.

Firebase web configuration is public client configuration, not an Admin credential. Never place service-account keys or other privileged secrets in GitHub variables or the web build.

GitHub Pages hosts only the static frontend. Firebase Authentication and Firestore provide the current backend services. Owner-scoped Firestore rules are deployed for journal entries, profiles, invite codes, and friend relationships. Friend discovery uses invite codes rather than email lookup, so this flow does not need a deployed Cloud Function.

Firestore rules allow authenticated owners to access their own journal entries and profile, friends to read one another's display usernames, plus authenticated direct lookups of high-entropy invite-code documents and participant-scoped friend requests/connections. Collection listing and other data remain denied. The deployed rules and indexes can be updated with `firebase deploy --only firestore:rules,firestore:indexes --project breadcrumbs-fb58a`.

Google's public-facing name is configured in Firebase Authentication provider settings, not in the web client. Firebase web configuration values are intended for client applications; never put service-account/Admin credentials in `.env.local` or browser code.

## Product decisions captured so far

- Responsive web app/PWA first; keep eventual iPhone App Store publication feasible.
- Firebase Authentication and Firestore for sign-in and cross-device data; Firebase Storage only if attachments are added.
- Initial sign-in methods: email/password and Google. Apple sign-in is deferred.
- Initial release is private-first, with data boundaries that can support friends and shared summaries later.
- Each account must set a display username before sending friend requests. Usernames are not unique; the unique invite code initiates requests. Firebase Auth UID remains the internal, stable identity, and email is not used for friend discovery.
- Weekly draft covers the seven calendar dates before the selected summary date, excluding that date (Sunday: prior Sunday through Saturday).
- Draft generation should be scheduled for the user's local morning, then reviewed and explicitly finalized by the user.
- Summary generation is intended to use a self-hosted open-source model. Provider choice and hosting are not configured.
- Names, locations, and other identifying details need a privacy/redaction review before any summary is shared.

See [docs/architecture.md](docs/architecture.md) for the initial boundaries and open implementation work.