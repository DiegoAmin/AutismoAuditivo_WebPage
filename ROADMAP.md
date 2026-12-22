# Voyager Musique v2.0 — Roadmap & Codex handoff

Baseline: master 63d80ea926b84b2b9a674afb212a61167b75526a. This document does not assert that production configuration, rules, installability, or runtime behavior have been verified.

## Technical audit summary
- React 19.2.3 / Vite 7.3.7 / JavaScript + JSX, React Router 7.18.5, Firebase 12.7.0, Framer Motion 14.9.1 per lockfile.
- Firebase client Auth + Google sign-in; Firestore direct reads and writes; Vercel api/spotify.js uses server env credentials and client-credentials search.
- Existing collections referenced by source: users, artists, globals/general, progress, reviews, recommendations. Inspect actual rules, indexes and representative schemas using a source-approved read-only method; never infer live documents from code.
- Source findings: admin email list in client, Firestore rules not versioned, email stored alongside profile data while several views read entire users collection, duplicate auth provider, review ID based on sanitized artist name, weekly progress keyed by user/artist name, reaction/comment read-modify-write concurrency risk, broad listeners, duplicated Spotify search logic, no token cache or request limit in endpoint, tiny README, no test/CI files in inspected tree.
- Manifest points to nonexistent /logo-192.png and /logo-512.png; actual tracked files /AA_logo_192.png and /AA_logo_512.png. No service worker found. Theme initialization ignores saved choice; viewport disables zoom. Runtime, dependencies advisories, production rules, and installation require verification.

## Target architecture (proposal)
Next.js + TypeScript, Firebase Auth client, Firestore and Vercel remain the preferred candidate. Compare incremental migration with retaining Vite + TypeScript. Only migrate if Next.js offers clear development and backend benefits relative to porting the eight existing routes (landing, dashboard, roulette, lists, reviews, recommendations, profile, member profile). Verify actual supported versions via package docs and lockfile; avoid a version change without reason.

Use feature modules for personal library/diary/collection, community, profile, discovery, and shared UI. Keep thin presentation components, typed domain models and data-access helpers; common search adapter with normalized music identity (provider ID when available, carefully handled legacy text). Put credentials only on the server. Use client auth rather than introducing extra sessions/cookies by default; server endpoints requiring identity validate it using appropriate Firebase controls. Server-side data access only where it adds value, not an extra API wrapper for every query.

Potential additive data model, to validate before implementing:
- Existing collections remain readable and protected; don't rename them in-place blindly.
- Private user subcollections for personal library, listening entries, physical items and preferences; store stable item references; separate public profile data from private contact data.
- Weekly sessions with stable sessionId and artist identity; preserve globals/general behavior during transition. Legacy review/progress records linked only when unambiguous; no invented timestamps. For shared reactions/comments use transaction/atomic updates or appropriately scoped documents.
- Server timestamps for newly created records. Add schema/version markers only where migration needs them (no global ledger/version architecture).
- Paginate or constrain high-volume feeds; cache Spotify access tokens with expiry; validate API parameters, errors, and minimum necessary rate limiting. Confirm current Spotify API capabilities/terms before persisting or caching catalog content.

## Data safety and release
Inventory present data/rules, obtain authorized backup/export and verify recoverability before a production schema change. Use emulator or distinct dev environment and sanitized fixtures. Build additive compatibility/migration with dry-run counts, idempotent reruns and reconciliation; preserve UIDs and existing document IDs, explicitly report unmatched data. No production writes, schema changes, repository rename or default-branch merge without maintainer approval. Preview deployments are isolated from live data, and release rollback is known. Never test by changing a real member's records.

## Work packages (small number of grouped PRs)
| Phase | Deliverable | Acceptance / gate |
|---|---|---|
| 0 — Discovery | Baseline build and lint results; actual routing, data/rules inventory that can be obtained safely; decide Vite vs Next.js and justify. | Report verified status and blockers; present architecture recommendation before structural migration; do not touch prod. |
| 1 — Foundation | Approved migration/retention, integrated theme registry, shared app shell, Google auth parity, basic access verification and safe dev configuration. | Existing UIDs can sign in in dev; no doubled providers; routes reach parity or safe redirects; 3 palettes persist; build/lint pass or inherited issues documented. |
| 2 — Community | Preserve/rework weekly artist, roulette, archive, forum and Bangers; design session IDs and safe interactions. | Existing functionality demonstrated using safe fixtures; concurrent reaction/comment updates handled; legacy histories accessible. |
| 3 — Personal | Library, diary, physical collection, wishlist and profile/insights using real user data in dev. | Owner isolation; save from Bangers, listen/rate, add vinyl, filter and export; no imaginary history; profiles intentionally share only chosen/public fields. |
| 4 — PWA & Polish | Fixed manifest/icons, offline shell and safe updates, mobile and desktop responsiveness, accessibility and performance pass. | Verify installation behavior on supported test browser; offline indicator and appropriate cached shell; no misleading synchronization; theme settings persist; changed key screens checked. |
| 5 — Release | Migration verification, staged deployment, release notes and rollback plan. | Maintainer approves backup/migration and production release; data reconciliation and key workflow smoke checks complete. |

Use 5–6 meaningful phases, not dozens of micro-issues. Create grouped issues/PRs only when implementation starts. If a phase has substantial risk, divide by user-visible feature; avoid redundant test suites. Tests: minimum focused authorization boundaries and migration idempotency, critical community/personal workflows, theme persistence, build/lint, quick visual/mobile smoke for changed screens. Run dependency audit and evaluate actionable results before release; don't claim vulnerability-free. Avoid expensive full-suite reruns for copy/color-only changes.

## Starting prompt for Codex
Work in DiegoAmin/AutismoAuditivo_WebPage. Start from the docs/musique-v2-blueprint branch or confirmed successor, and read AGENTS.md, PRODUCT_SPEC.md, DESIGN_SYSTEM.md and this ROADMAP.md. The user approved an original hybrid product, the existing Autismo Auditivo community, and three free atmosphere themes with After Hours default.

Execute Phase 0 first. Inspect the actual working tree and check status. Verify how the existing app builds/lints in a safe environment, inventory its routes and data from source, evaluate Next.js + TypeScript migration versus extending Vite, and propose the smallest practical implementation plan. Identify and preserve all current features and existing data. If you can safely address nonstructural documentation gaps, do so on a feature branch; do not change production, live Firebase, credentials or protected data. Before structural migration, present a concise recommendation, concrete cost/risk, and proposed phase scope for approval. Use available plugins and agent skills where useful, not as ceremony. Do not create a new repository or change the default branch. Report actual commands/results, not hypothetical successes. No overengineering: small grouped PRs, proportional security and focused tests.
