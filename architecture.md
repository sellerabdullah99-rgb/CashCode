# CashCodes — Architecture and Design

## Architecture
- Static, framework-free HTML pages hosted from the repository root on GitHub Pages.
- CSS and browser-native ES modules; no package manager, transpiler, bundler, or build step.
- Supabase JS v2 is loaded from a pinned jsDelivr ES module URL. `js/config.js` is the only place for the project URL and public anon key.
- PostgreSQL schema, views, RLS policies, and narrowly scoped `SECURITY DEFINER` RPC functions live in the single runnable `sql/schema.sql`. The browser never receives service-role credentials.
- Supabase Auth email/password authenticates admins; explicit rows in `public.admins` grant admin privileges.
- Public data uses `public_shops` and `public_offers` views. Shop sessions and card actions use SQL RPCs. QR scanning code is loaded on demand from a pinned CDN only after shop staff request camera scanning; manual ID entry is the fallback.
- No Manus-specific link, service, or reference is required in the deliverable. The existing CashCodes app and the Riwaaj Webdev workspace remain unchanged.

## Design direction
**Warm neighbourhood utility**: a polished local-business membership product that feels welcoming and trustworthy, not like a generic enterprise console.

- **Core principles**: readable outdoors; one obvious next action; sensitive data kept off shop screens; familiar local-business language.
- **Color philosophy**: warm paper backgrounds lower glare; deep forest green marks valid membership and trusted actions; dark ink keeps text crisp; restrained coral signals errors/expiry without ambiguity.
- **Layout paradigm**: mobile-first stacked sections with a narrow utility header, large card/status panel, sticky bottom action where useful, and responsive tables that become cards on small screens.
- **Signature elements**: CashCodes monogram tile; embossed-looking membership pass with a QR badge; quiet sage separators and small gold print accent.
- **Interaction philosophy**: direct and forgiving; explicit confirmation for destructive/admin changes; scan → see offer/status → redeem with one tap.
- **Animation**: tiny state transitions (120–180 ms opacity/translate); no looping movement, 3D dependency, or motion needed to understand state. Respect `prefers-reduced-motion`.
- **Typography**: system sans-serif for interface performance and legibility; Georgia for a few large landing-page headlines only. Minimum body text 16 px; controls at least 44 px high.
- **Brand essence**: “One local membership card for everyday perks at the independent places you already visit.” Personality: neighbourly, clear, dependable.
- **Brand voice**: clear and friendly, never technical in member/shop errors. Examples: “Card ready to activate.” / “This card has already been used at this shop today.”
- **Wordmark & logo**: a geometric C monogram framed like a membership stamp beside a lowercase CashCodes wordmark.
- **Signature brand color**: forest green `#176b4a`, paired with warm paper `#f6f5ef` and dark ink `#17251e`.

## Scope boundaries
The app implements SRS v2.0 Phase 1 only. Member history and enhanced offers are clearly deferred; no payments, POS, native app, or multiple cities are added.
