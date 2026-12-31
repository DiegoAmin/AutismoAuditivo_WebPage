# Voyager Musique v2.0 — Product specification

Status: approved product direction; Foundation approved with React + Vite and incremental TypeScript. Subsequent phases follow ROADMAP.md. Baseline reviewed: master commit 63d80ea926b84b2b9a674afb212a61167b75526a, 2026-11-19.

## Identity and purpose
Voyager Musique is the product (display brand: musique.). Autismo Auditivo is the existing community inside it. Every authenticated member receives their own personal space; its private data is not automatically exposed to other members. Personal Voyager integration is a later optional extension, not a dependency for other users. Primary visual theme: After Hours; Midnight Honey and Damson Haze are freely selectable.

Core loop: discover music → save for later → listen and record impressions → optionally share a recommendation or review → revisit favorites or collect a physical record.

## Current functionality to preserve
- Google sign-in; member profiles with a highlighted track, ranked favorite tracks and albums.
- Weekly artist dashboard and listening progress.
- Roulette, current/OG categories, official/suggestion/history lists and administrator operations.
- Weekly artist reviews with rating, favorite tracks and album, comments and reactions.
- Bangers: recommendations of tracks/albums with tags and reactions.
- Spotify discovery and external links. MusicBrainz is the independent catalog for persistent selections.

## v2.0 scope (prioritized, staged)
| ID | Feature | Acceptance |
|---|---|---|
| M01 | Navigation / identity | Five clear sections (Inicio, Explorar, Comunidad, Biblioteca, Perfil), mobile bottom navigation and appropriate desktop navigation; legacy links remain reachable or redirect safely. |
| M02 | Atmospheres | After Hours default; two alternate themes; single component system; choice persists per user with local fallback; no visual regressions when switching. |
| M03 | Personal library | Save albums/tracks from search or Bangers, mark pending/listened/favorite, record rating and optional note, search/filter own library; owner-only by default. Distinguish a music item from a user's entry. |
| M04 | Listening diary | Record a dated listening entry for an album, browse chronological entries, edit/delete own records; no fabricated listening history or inferred plays. |
| M05 | Physical collection | Add a vinyl manually or with available catalog metadata, format/edition optional, condition and notes optional, own inventory and wishlist; export independent of Spotify. |
| M06 | Weekly community experience | Maintain existing roulette and lists; display current weekly selection/progress and accessible historical sessions created in the new model. Preserve old reviews and links; mark unknown legacy weeks as unknown rather than invent dates. |
| M07 | Reviews and Bangers | Preserve interactions; make it easy to save music into personal library. Prevent avoidable lost updates when two members interact; improve error states and editing experience. |
| M08 | Profile and insights | Personal totals derived from real records, favorites, showcase track; distinguish public member-visible fields from private data; opt-in sharing of personal activity. |
| M09 | PWA and portability | Install on supported target browsers, correct icons, useful offline shell/last-known state with clear offline indicator, safe update behavior, export user's own personal data in JSON and/or CSV. |

## Information architecture
Inicio: weekly artist, personal library snapshot, discoveries and community activity.
Explorar: search for artists/albums/tracks with clear provider labels; curated suggestions and genre exploration when data supports it.
Comunidad: existing dashboard, roulette, forum/reviews, Bangers and artist archive.
Biblioteca: personal list, listening diary, vinyl collection and wishlist.
Perfil: showcase, favorites, privacy preferences, settings including theme and export.

## Access/visibility
Public landing page may describe product. Community content continues to be member-visible unless deliberately configured otherwise; do not accidentally broaden access. Personal library, diary, collection and wishlist private by default, explicit sharing optional. Admin access is enforced by rules/server, not by UI. A shared music catalog contains only metadata permitted for storage. User email is not public profile content.

## Non-goals for initial release
Streaming/playback service, music piracy/downloads, premium paywall, multi-community platform, broad AI automation, mandatory integration with Voyager Finance, social network complexity, heavyweight analytics, global notification campaigns, automatic paid services. Public profile indexing, Discogs/Last.fm integrations, challenges/voting and AI recommendations can be considered later after verifying access, terms, costs and demand. Existing Spotify metadata retrieval is not personal listening history.

## UX rules
Spanish first, fast mobile interactions, editorial focus on music imagery, clear empty/loading/error states. Do not force registration again for existing Firebase users. No fake claims of synchronization, offline writes or privacy protection.
