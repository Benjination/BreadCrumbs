# BreadCrumbs

An installable web app for private daily journaling and reviewed weekly summaries, designed to work across Mac and iPhone and leave a path to a native Apple app later.

## Project status

The initial Firebase Authentication screens are implemented for email/password and Google sign-in, including account creation, sign-out, and password reset. The signed-in screen is still a placeholder; journal persistence, speech recognition, scheduling, AI summarization, and social features are not implemented yet.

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

1. In GitHub, open **Settings → Pages** and select **Deploy from a branch**.
2. Choose branch `gh-pages` and folder `/(root)`, then save. The branch is created the first time you deploy.
3. Keep the Firebase web app settings in your local ignored `.env.local` file; the build embeds these public client settings in the static site. No GitHub Actions variables are needed.
4. In Firebase Console, add `benjination.github.io` to **Authentication → Settings → Authorized domains**. Keep the Firebase project's `firebaseapp.com` domain authorized as well.
5. From your local project folder, run `npm run deploy`. This builds the site and pushes the contents of `dist/` to `gh-pages`. Repeat after changes you want to publish.

Firebase web configuration is public client configuration, not an Admin credential. Never place service-account keys or other privileged secrets in GitHub variables or the web build.

GitHub Pages only hosts the static frontend. It does not host Firebase Functions or other backend code. The current login uses Firebase Authentication; Firestore rules still deny all access, and journal persistence/backend features are not implemented yet.

Firebase rules are deliberately deny-all until owner-scoped access rules have been designed and tested. Do not deploy the placeholder rules or backend as a finished product.

Google's public-facing name is configured in Firebase Authentication provider settings, not in the web client. Firebase web configuration values are intended for client applications; never put service-account/Admin credentials in `.env.local` or browser code.

## Product decisions captured so far

- Responsive web app/PWA first; keep eventual iPhone App Store publication feasible.
- Firebase Authentication and Firestore for sign-in and cross-device data; Firebase Storage only if attachments are added.
- Initial sign-in methods: email/password and Google. Apple sign-in is deferred.
- Initial release is private-first, with data boundaries that can support friends and shared summaries later.
- Each account will have a unique human-readable username for future friend lookup; Firebase Auth UID remains the internal, stable identity, and email is not used for friend discovery.
- Weekly draft covers the seven calendar dates before the selected summary date, excluding that date (Sunday: prior Sunday through Saturday).
- Draft generation should be scheduled for the user's local morning, then reviewed and explicitly finalized by the user.
- Summary generation is intended to use a self-hosted open-source model. Provider choice and hosting are not configured.
- Names, locations, and other identifying details need a privacy/redaction review before any summary is shared.

See [docs/architecture.md](docs/architecture.md) for the initial boundaries and open implementation work.