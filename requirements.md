# CashCodes — Requirements (SRS v2.0 Phase 1)

## Product
CashCodes is a mobile-first web membership-card system for a single city. Customers carry a unique QR membership card, activate it with an admin, and redeem a partner shop's fixed offer. The product is plain HTML, CSS, and vanilla JavaScript on GitHub Pages, with Supabase Auth and PostgreSQL. No PHP, build step, payment system, POS, multi-city support, or native mobile app.

## Phase 1 included
- Admin signs in with Supabase email/password; membership in the protected `admins` table authorizes admin operations.
- Admin generates batches of blank cards with unique 16-character codes and printable card numbers (`AC-0001` style). Every CR80 print page is 85.6 × 54 mm with a high-contrast QR of at least 20 mm, linking to `v.html?c=<code>`.
- A blank card shows “Card not active” to a non-admin. An authenticated admin may activate it with required name and phone, optional birth month and WhatsApp consent, and one-year expiry set only once.
- Verification distinguishes missing, inactive, valid, and expired cards. It may display member name/status/expiry, but never phone. Expired cards cannot be redeemed.
- Shops authenticate by exact shop name and six-digit PIN. Successful shop sessions are stored by hash and may be remembered for 30 days. Five incorrect PIN attempts block the shop for 15 minutes.
- A shop scans a card QR or enters its code, sees only necessary member status/name and its fixed offer, and redeems once per member/shop/day. Duplicate attempts receive a clear “already redeemed today” response.
- Public directory and offers pages read only safe views; active shops can be browsed/filtered by category and area and include phone-call and map links.
- Admin can create/edit shops with name, category, area, address, phone, map URL, fixed offer, terms, end date, PIN, and active/paused state.
- Partnership request submission and review remain available. Admin can convert a request into a shop with prefilled editable details and a new PIN; a request can be converted only once.
- Interface is mobile-first, high-contrast and touch-friendly, with prominent green valid and red error/expired states. Redeem is optimized for scan → tap → done.

## Deferred to later phases
- Phase 2: bill amount/savings, welcome/slow-day/bonus offers, member history, shop dashboard metrics, offer-change requests, offer date management/reporting, expiry reminders, and Roman Urdu/English language toggle.
- Phase 3: deal of the month, birthday/referral rewards, full savings calculations, WhatsApp support/marketing notifications.
- No feature outside Phase 1 is presented as complete in this build. `member.html` is an explicit Phase 2 placeholder.

## Security and privacy
- RLS is enabled on every application table; anon/authenticated browser roles have no direct table access.
- Browser reads are limited to safe public views. Sensitive reads and writes use allowlisted `SECURITY DEFINER` RPC functions with a fixed `search_path` and `auth.uid()` admin checks where needed.
- The public anon key may appear in `js/config.js`; service-role keys and PIN hashes never appear in frontend files or returned JSON.
- PINs are hashed with pgcrypto bcrypt. Session tokens are random and persisted only as hashes.
- User-supplied text is rendered with DOM `textContent`/text nodes, not interpolated into HTML.
- Member phone is never returned to public verification or shop staff. WhatsApp marketing is not sent in Phase 1.

## Acceptance focus
The `tests/acceptance-checklist.md` covers blank/active/expired/missing cards, admin-only activation, valid PIN redemption, daily duplicate protection, five-attempt lock, public shop filtering, safe data exposure, and print dimensions/QR URL.
