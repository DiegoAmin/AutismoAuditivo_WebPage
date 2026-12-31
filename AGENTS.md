# Voyager Musique — Development

## Mission
Evolve Autismo Auditivo into Voyager Musique v2.0, an original music-culture PWA with a personal space for every user and the existing Autismo Auditivo community. Use GitHub as the source of truth.

Read [PRODUCT_SPEC.md](PRODUCT_SPEC.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), and [ROADMAP.md](ROADMAP.md) before modifying code. Product requirements and technical constraints apply to all agents.

## Working agreement
- Inspect the actual repository and environment before implementation. Report facts separately from assumptions.
- Prefer simple, maintainable solutions. React + Vite with incremental TypeScript is the approved architecture. Type new contracts and modules first, keep compatible JSX where it works, and revisit Next.js only when concrete server-rendering or backend needs justify it.
- Retain Firebase Auth, Firestore, and Vercel unless verified constraints make them impractical. Do not access production data unnecessarily.
- Keep the original community capabilities and data; do not remove, reset, overwrite, or destructively migrate them. Use additive changes and backward-compatible reads where possible. Never write to production as part of tests.
- Do not expose credentials, member emails, tokens, or private notes. Do not commit .env files. Validate server-side authorization or Firestore rules for ownership/admin access; a frontend check is not sufficient.
- Keep security proportional: authentication, access rules, credentials, input validation, and reasonable API abuse protection. No enterprise authorization layers or redundant gates without a concrete need.
- Group related work in a small number of feature PRs. Write focused tests only where regressions are meaningful (access, migrated data, intended workflows); lint/build and smoke test the changed path. No large test matrix for low-risk visual changes.
- Use installed tooling when actually available: Graphify for architecture if useful, relevant agent skills, GitHub, Firebase, Vercel, computer-use for visual QA. Do not install additional tools, delegate, or use a third-party paid service without authorization. Do not invent tool results.
- Do not merge to the default branch, deploy to production, rename the repository, modify live Firebase configuration, or perform destructive changes without the maintainer's approval. Nonproduction implementation and previews may be prepared on feature branches.
- Keep Spanish UI labels clear and concise; use original visual expression, not pixel-identical copies of other music products.
- For a phase update: completed work, evidence, remaining work, risks/decisions, and next task. Avoid unnecessary ceremony.

## Definition of done
Feature acceptance criteria satisfied; relevant lint/build or focused validation reported; no known data loss or critical access regression; responsive navigation verified for modified screens; changelog notes for user-visible changes. Report skipped or unavailable checks honestly.
