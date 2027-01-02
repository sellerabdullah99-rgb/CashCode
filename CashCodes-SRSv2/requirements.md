# CashCodes — Requirements (SRS v2.0 Phase 1)

## Product
CashCodes is a mobile-first web membership-card system for a single city. Customers carry a unique QR membership card, self-activate it, and redeem a partner shop's fixed offer. The product is plain HTML, CSS, and vanilla JavaScript on GitHub Pages, with Supabase Auth and PostgreSQL. No PHP, build step, payment system, POS, multi-city support, or native mobile app.

## Phase 1 included
- Admin signs in with Supabase email/password; membership in the protected `admins` table authorizes admin operations.
- Admin generates batches of blank cards with unique 16-character codes and printable card numbers (`AC-0001` style). Every CR80 print page is 85.6 × 54 mm with a high-contrast QR of at least 20 mm, linking to `v.html?c=<code>`.
- A blank card QR opens a self-activation form for the cardholder to enter required name and phone, optional birth month and WhatsApp consent; a one-month expiry is set only once.
- Public verification distinguishes missing, inactive, valid, and expired cards and shows status/expiry without member identity or phone. Shop-authenticated lookup may show member name and expiry. Expired cards cannot be redeemed.
- Shops authenticate by exact shop name and six-digit PIN. Successful shop sessions are stored by hash and may be remembered for 30 days. Five incorrect PIN attempts block the shop for 15 minutes.
- A shop staff member scans a QR or enters its code, sees necessary member status/name and its fixed offer, then re-enters the six-digit shop PIN and records bill/discount amounts to approve the discount. Each successful redemption stores card/member, shop, offer, amounts, Karachi visit date, and timestamp in `visits`; only one redemption per member/shop/day is allowed.
- A member signs in with the 16-character code from their QR card and a six-digit PIN issued or reset by an admin. No member email or username is required. The PIN is bcrypt-hashed in Supabase; five incorrect attempts lock that member for 15 minutes. Sessions store only token hashes, expire after 12 hours, and are revoked when an admin resets the PIN.
- The private member dashboard shows the member name, display card number, membership expiry, total visits, distinct shops visited, total recorded discount, and up to 100 recent visits with shop, offer, bill, discount, and date/time. It never returns the member phone, physical QR code, PIN, or credential/session hashes. The activated-card verification page links to this dashboard.
- Public directory and offers pages read only safe views; active shops can be browsed/filtered by category and area and include phone-call and map links.
- Admin can create/edit shops with name, category, area, address, phone, map URL, fixed offer, terms, end date, PIN, and active/paused state.
- Partnership request submission and review remain available. Admin can convert a request into a shop with prefilled editable details and a new PIN; a request can be converted only once.
- Interface is mobile-first, high-contrast and touch-friendly, with prominent green valid and red error/expired states. Redeem is optimized for scan → tap → done.

## Deferred to later phases

- Phase 2: welcome/slow-day/bonus offers, staff transaction-history dashboard/analytics, offer-change requests, offer date management/reporting, expiry reminders, and Roman Urdu/English language toggle. Member visit history and aggregate savings from recorded discounts are included in Phase 1.
- Phase 3: deal of the month, birthday/referral rewards, WhatsApp support/marketing notifications.
- No feature outside Phase 1 is presented as complete in this build.

## Security and privacy
- RLS is enabled on every application table; anon/authenticated browser roles have no direct table access.
- Browser reads are limited to safe public views. Sensitive reads and writes use allowlisted `SECURITY DEFINER` RPC functions with a fixed `search_path` and `auth.uid()` admin checks where needed.
- The public anon key may appear in `js/config.js`; service-role keys and PIN hashes never appear in frontend files or returned JSON.
- Shop and member PINs are hashed with pgcrypto bcrypt. Shop and member session tokens are random and persisted only as hashes. Member PIN resets revoke active member sessions.
- User-supplied text is rendered with DOM `textContent`/text nodes, not interpolated into HTML.
- Member phone is never returned to public verification or shop staff. WhatsApp marketing is not sent in Phase 1.

## Acceptance focus
The `tests/acceptance-checklist.md` covers customer self-activation, monthly expiry, shop PIN confirmation after scan, transaction amounts and Supabase visit logging, daily duplicate protection, shop and member PIN lockouts, member dashboard metrics/history and PIN reset, public shop filtering, safe data exposure, and print dimensions/QR URL.
