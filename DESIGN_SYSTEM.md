# Musique — Design system v2.0

Status: three approved atmospheres with Foundation tokens implemented as CSS custom properties. Validate contrast and actual rendering on changed screens.

## Visual identity
Brand: **musique.** (Voyager Musique). Community: Autismo Auditivo. Dark-first editorial visual language inspired by record sleeves, listening rooms and music culture. Large artwork and restrained gradients; not a replica of any existing service. Work with the existing logo/brand assets until replacement artwork is approved. Define the new brand mark before renaming installable app production assets.

## Shared semantic tokens
The three atmospheres are a single design system, not three separate UI implementations. Expose CSS custom properties (or an equivalent shared token mechanism) from one theme registry and map components to semantic names. No hardcoded theme-specific classes scattered through feature views.

| Token | After Hours (default) | Midnight Honey | Damson Haze |
|---|---|---|---|
| --background | #09090B | #0B1020 | #120D19 |
| --surface | #19191E | #1E1B32 | #29172D |
| --gradient-mid | #412A1A | #302044 | #421047 |
| --gradient-glow | #624321 | #493769 | #662A58 |
| --accent | #D9A441 | #FFE09A | #FFE09A |
| --text-primary | #F5F0E8 | #F5F0E8 | #F5F0E8 |
| --text-muted | #AAAAB3 | #B3A9CB | #C1A8C3 |
| --text-on-accent | #19191E | #1E1B32 | #29172D |
| --border | #333338 | #373049 | #422E45 |

Theme IDs: after-hours, midnight-honey, damson-haze. Default is after-hours. Store preference locally for initial paint, then reconcile with the authenticated user's own preferences. Unknown values fall back to after-hours. Keep shared status palettes readable and distinguish statuses by text/icons, never solely color.

## Gradient rules
- Use dark background → gradient-mid → a controlled glow on page headers and editorial hero areas; preserve text contrast with a tinted scrim where needed.
- Use album/artist accents only in localized hero/preview sections. The original code uses fast-average-color; reuse or replace if the implementation proves suitable.
- Clamp extracted colors for readability; don't let album color replace global navigation, primary actions or status colors.
- User-toggle for dynamic artwork atmospheres, default enabled as proposal. Use nonanimated gradients and honor reduced-motion preference.
- Avoid broad neon effects, excessive glassmorphism, shadows on all surfaces or continuously animated backgrounds.

## Typography and layout
Existing Plus Jakarta Sans and Space Grotesk are candidates, not final locks. Prefer a readable sans family for body and expressive heading face. Start with a 4px spacing base, consistent 8/12/16/24/32 spacing, 12–16px common radii, larger editorial artwork. Design with 360px mobile viewport first, safe areas, 44px touch targets where feasible and desktop sidebar or header navigation. Enable zoom, visible focus, keyboard navigation, accessible labels, readable contrast and reduced-motion fallback. Do not disable user zoom.

## Component vocabulary
App shell, mobile navigation, desktop navigation, artist hero, music/album card, library status chips, searchable music picker, review card, reaction row, progress selection, episode/session summary, physical inventory row, profile card, data/empty/error states, theme settings, dialog and notification.

## References
- Color exploration: Dev Patel (@DevDsgn): https://x.com/DevDsgn and https://stylemoth.com/brand-palettes
- Animation and interaction inspiration: Himanshu Hingorani: https://x.com/himanshubuildss and https://scrolltide.co
- Component hierarchy: Augustas: https://x.com/augustasdesign
These are references for principles, not permission to replicate their visual work or copy implementation without reviewing licensing. All example data and album selections in conceptual mockups were illustrative.
