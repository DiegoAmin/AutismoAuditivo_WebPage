# Voyager Musique v2.0 — Roadmap & Codex handoff

Baseline: master 63d80ea926b84b2b9a674afb212a61167b75526a. The four implementation phases are consolidated for review in [PR #4](https://github.com/DiegoAmin/AutismoAuditivo_WebPage/pull/4). The release is blocked by the conditions below.

## Discovery baseline
- React 19.2.3 / Vite 7.3.7 / JavaScript + JSX, React Router 7.18.5, Firebase 12.7.0, Framer Motion 14.9.1 per lockfile.
- Firebase client Auth + Google sign-in; Firestore direct reads and writes; Vercel api/spotify.js uses server env credentials and client-credentials search.
- Existing collections referenced by source: users, artists, globals/general, progress, reviews, recommendations. Inspect actual rules, indexes and representative schemas using a source-approved read-only method; never infer live documents from code.
- Source findings: admin email list in client, Firestore rules not versioned, email stored alongside profile data while several views read entire users collection, duplicate auth provider, review ID based on sanitized artist name, weekly progress keyed by user/artist name, reaction/comment read-modify-write concurrency risk, broad listeners, duplicated Spotify search logic, no token cache or request limit in endpoint, tiny README, no test/CI files in inspected tree.
- Manifest points to nonexistent /logo-192.png and /logo-512.png; actual tracked files /AA_logo_192.png and /AA_logo_512.png. No service worker found. Theme initialization ignores saved choice; viewport disables zoom. Runtime, dependencies advisories, production rules, and installation require verification.

## Approved architecture
Discovery compared the eight existing routes and the Spotify endpoint. The approved architecture is React + Vite with incremental TypeScript, React Router, client Firebase Auth, Firestore and Vercel. Use TypeScript for new modules and data contracts, keep compatible JSX, and run a separate type check. Load screens on demand and measure the JavaScript required at initial navigation. Revisit Next.js if public indexing, authenticated server rendering or sustained backend work gives it a concrete advantage.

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
| 0 — Discovery | Established the React + Vite baseline and documented the legacy data contracts. | Complete. |
| 1 — Foundation | Incremental TypeScript, split routes, one Auth provider, five-section navigation and three atmospheres. | Accepted. Legacy routes and emulator behavior validated during the phase. |
| 2 — Community | Weekly sessions, preserved archive, atomic reactions and comments, and a catalog provider contract. | Accepted. Synthetic emulator and browser flows covered access, concurrency and legacy history. |
| 3 — Personal | Private library, wishlist, diary, physical collection, favorites and JSON export. | Accepted. Owner isolation, simultaneous deduplication, save flows and export validated with synthetic data. |
| 4 — PWA & Polish | Installation assets, public offline shell, explicit updates, mobile navigation and artist saving. | Accepted. Chrome install eligibility and offline/privacy behavior validated. Native installation remains pending. |
| 5 — Release | Consolidated proposal, v2.0.0, deployment settings, compatibility review and release gates. | Blocked from launch. See the checklist below. |

Use 5–6 meaningful phases, not dozens of micro-issues. Create grouped issues/PRs only when implementation starts. If a phase has substantial risk, divide by user-visible feature; avoid redundant test suites. Tests: minimum focused authorization boundaries and migration idempotency, critical community/personal workflows, theme persistence, build/lint, quick visual/mobile smoke for changed screens. Run dependency audit and evaluate actionable results before release; don't claim vulnerability-free. Avoid expensive full-suite reruns for copy/color-only changes.

## Release readiness

### Firebase compatibility

The production Firestore rules were retrieved read-only on 2026-12-31. No member documents were needed for this comparison.

| Area | Observed production behavior | Release requirement |
|---|---|---|
| Weekly sessions and personal data | The rules have no matches for `weeklySessions/{id}`, its progress, or the personal and appearance subcollections under `users/{uid}`. The rule for the user document itself does not extend to subcollections. | Add explicit rules for those paths. Verify that private collections only allow their UID owner, including when the caller has a community admin claim. |
| Reviews and recommendations | Any authenticated account can update these documents. That authorization applies to content and ownership fields as well as interactions. | Replace the broad update grants with scoped ownership and interaction rules. A narrower overlapping rule cannot override a broader grant. Check legacy and new clients before rollout because the current app versions write different interaction fields. |
| Administration | The live rules grant administration by email without checking `email_verified`. They contain four entries and the legacy client contains three, all present in the server list. The live rules do not check the `admin` claim used by Community when enabled. | Reconcile the authorized UIDs with the maintainer, verify the intended claims through Firebase Auth and test the transition. Assign approved claims from a privileged environment only after authorization. |
| Member profiles | The rules allow any authenticated account to read each user document. The legacy client stores email with profile fields, so stored emails on these documents can be read by members. | Verify the approved profile visibility and separate private contact fields through an additive plan. |

Keep `firestore.emulator.rules` as a reference for test coverage. Prepare a candidate ruleset against the active release and test it with compatible fixtures in an isolated project. [Firestore rule matching](https://firebase.google.com/docs/firestore/security/rules-structure#overlapping_match_statements) · [Firebase custom claims](https://firebase.google.com/docs/auth/admin/custom-claims)

### Spotify metadata

The current terms limit storage of Spotify content to temporary, essential use and require prompt removal once that need ends. The developer policy also requires source attribution and links to the matching Spotify content. The implementation stores snapshots with no expiration in Personal and in legacy flows such as Bangers and reviews. The Personal flag controls the new feature, while the legacy flows can still persist metadata. Release requires a reviewed retention and deletion model for both, attribution in each view that displays Spotify content, and review of which Spotify-sourced fields may be included in exports. User-authored notes, ratings and listening dates should remain portable. [Spotify Developer Terms](https://developer.spotify.com/terms) · [Spotify Developer Policy](https://developer.spotify.com/policy)

### Before authorization to publish

1. Record the current ruleset and deployment references. Obtain and verify an authorized backup before any data migration. Preserve UIDs, legacy routes and Firestore document IDs.
2. Resolve the Firebase and Spotify conditions above. Confirm production branch, system variables and environment isolation in Vercel, then use the activation plan in [README](README.md#activación-en-vercel). Test only the changed access paths and rollback with synthetic users in isolation.
3. Confirm native PWA installation on Android and iOS and an installed desktop window. The phase already covered Chrome install eligibility, offline recovery, cache isolation and user-controlled updates.
4. Resolve or document the applicability of the eight production dependency findings from `npm audit --omit=dev` (one critical and seven high across dependency entries). The lockfile includes `websocket-driver@0.7.5` and `@grpc/grpc-js@1.9.16` transitively through Firebase. The audit establishes vulnerable versions in the dependency graph. Runtime exposure in the deployed application remains unverified. [websocket-driver advisory](https://github.com/advisories/GHSA-v36f-rjg3-3v46) · [grpc-js advisory](https://github.com/advisories/GHSA-m9gg-hp2v-232j)
5. Obtain maintainer approval for the merge, deployment and any separately authorized data or rules changes. Use a GitHub merge commit for PR #4 to preserve the individual commits. Validate rollback of the app, flags and compatible rules together.
