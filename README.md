# BreadCrumbs

An installable web app for private daily journaling and reviewed weekly summaries, designed to work across Mac and iPhone and leave a path to a native Apple app later.

## Project status

This repository currently contains the initial structure only. Feature files document their responsibility and the work still required; no sign-in, persistence, speech recognition, scheduling, AI summarization, or social features are implemented yet.

## Structure

- `src/app/` — app entry point, shell, and future navigation/authentication gate.
- `src/features/` — feature-owned pages, components, services, and types.
- `src/shared/` — Firebase client setup and shared infrastructure.
- `functions/` — trusted Firebase backend, scheduled summary generation, AI provider boundary, and privacy processing.
- `firebase/` — conservative starter security rules.
- `docs/` — [project plan](docs/plan.md), architecture, and product notes.

## Getting started

1. Install Node.js and npm.
2. Run `npm install`.
3. Configure a Firebase project and copy its web configuration into a local environment file (never commit credentials or secrets).
4. Run `npm run dev` to start the web shell.

Firebase rules are deliberately deny-all until owner-scoped access rules have been designed and tested. Do not deploy the placeholder rules or backend as a finished product.

## Product decisions captured so far

- Responsive web app/PWA first; keep eventual iPhone App Store publication feasible.
- Firebase Authentication and Firestore for sign-in and cross-device data; Firebase Storage only if attachments are added.
- Email/password, Sign in with Apple, and Google sign-in are desired.
- Initial release is private-first, with data boundaries that can support friends and shared summaries later.
- Weekly draft covers the seven calendar dates before the selected summary date, excluding that date (Sunday: prior Sunday through Saturday).
- Draft generation should be scheduled for the user's local morning, then reviewed and explicitly finalized by the user.
- Summary generation is intended to use a self-hosted open-source model. Provider choice and hosting are not configured.
- Names, locations, and other identifying details need a privacy/redaction review before any summary is shared.

See [docs/architecture.md](docs/architecture.md) for the initial boundaries and open implementation work.