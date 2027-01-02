# CashCodes Phase 1 acceptance checklist

Run these tests against a separate Supabase test project before using real member data or printing a production batch. Use test names, phone numbers, shops, and cards. Do not test PIN lockouts on a live shop account.

## Phase 1 acceptance

| Done | Test | Expected result |
|---|---|---|
| [ ] | Load the site with Supabase URL and anon/publishable key configured. | Static pages load over HTTP/HTTPS; no build step or service-role key is needed. |
| [ ] | Load with placeholder configuration. | A clear “not connected yet” message appears; no browser crash. |
| [ ] | Sign in to `admin.html` with an Auth user that is absent from `public.admins`. | Admin workspace remains closed; no admin RPC succeeds. |
| [ ] | Add an Auth user's UUID to `public.admins`, then sign in. | Admin workspace opens with cards, shops, requests, and metrics. |
| [ ] | Generate a batch of blank cards. | Each card is inserted before printing; codes are unique random 16-character uppercase hex strings; numbers display as `AC-0001` style. |
| [ ] | Open a generated QR before activation while signed out. | Link opens the final site's `v.html?c=<code>` route and shows the customer self-activation form without requiring an admin login. |
| [ ] | Open the same blank QR in another browser/device. | The blank card form is available to the cardholder; no CashCodes Auth account or admin session is needed. |
| [ ] | Submit activation without a name or phone. | Browser/database validation blocks it with a clear message. |
| [ ] | Activate a blank card with a name and phone, leaving birth month blank and WhatsApp consent unchecked. | Card activates; expiry is one month from the Karachi activation date; optional values remain absent/false. |
| [ ] | Try activating that card a second time. | Database rejects the second activation; expiry and member details are not silently reset. |
| [ ] | Check the active card in a public browser and in the shop staff flow. | Public check shows validity/expiry without member name or phone. After shop PIN sign-in, scanning in `shop.html` shows member name and expiry; phone stays private. |
| [ ] | Check a deliberately expired card. | Status is **Expired**; shop flow does not show an enabled redeem action. |
| [ ] | Check an unknown or malformed code. | Page says the card was not found; no private details are returned. |
| [ ] | Create a shop with a fixed offer and six-digit PIN. | Shop appears in admin and active public views. Database stores only a bcrypt PIN hash. |
| [ ] | Sign in to the shop page with the correct exact shop name and PIN. | Shop offer, terms, and end date load; no member phone or PIN hash is returned. |
| [ ] | Enter five incorrect PINs for a test shop. | The fifth wrong PIN at sign-in or per-discount confirmation locks that shop for 15 minutes. No discount/visit is recorded on failed confirmation. |
| [ ] | Sign in with the correct PIN after the lock expires. | Login succeeds; the wrong-attempt counter resets. Optional “remember” stores a 30-day session on that device. |
| [ ] | Sign in on `shop.html` with the shop name and PIN, then scan an active card QR on HTTPS/localhost. | Camera permission is requested only after starting the scanner; the scan shows valid member name/expiry and opens required bill amount, discount amount, and PIN fields. Scanning on the public `v.html` page does not expose member details. |
| [ ] | Deny camera permission or use a non-secure host. | Clear guidance appears; manual code entry remains available. |
| [ ] | Redeem a valid card at its shop. | Correct six-digit shop PIN approves the offer; one `public.visits` record stores the member/card relationship, shop, offer, bill amount, discount amount, Karachi date, and timestamp. The confirmation displays the receipt ID and values; phone and PIN are not stored. |
| [ ] | Redeem the same member at the same shop again on the same Karachi date. | Second attempt is rejected as already redeemed today; database uniqueness prevents a race-condition duplicate. |
| [ ] | Redeem the same member at a different shop on the same date. | A visit can be recorded at the other shop. |
| [ ] | Redeem a valid member at the same shop on a later Karachi date in the test project. | A new visit can be recorded on the next date. |
| [ ] | Try redeeming an inactive, expired, or unknown card. | No visit is recorded; the page explains the reason in plain language. |
| [ ] | Pause a shop that has a saved staff session. | It disappears from public directory/offers, staff redemption is blocked, and the existing session is revoked. |
| [ ] | Change a shop PIN while staff are signed in. | Existing shop sessions are revoked; the new PIN works and the old PIN does not. |
| [ ] | From a valid admin session, issue a six-digit member dashboard PIN for an activated card in **Member access**. | The card is accepted, the PIN is saved as a bcrypt hash, and the PIN or hash is not returned. The admin can share the PIN with the member privately. |
| [ ] | Try issuing a member PIN for a blank, unknown, or malformed card code. | The request is rejected; no credentials or member session are created. |
| [ ] | Open an activated QR verification page and follow its member dashboard link. Sign in with that card code and its admin-issued PIN. | The dashboard opens without email or username and shows the correct member name, display card number, membership expiry, visit count, distinct shops, and total recorded discounts. |
| [ ] | Sign in for a member with recorded visits at multiple shops. | History shows shop, offer, bill, discount, and visit date/time, newest first; it contains no more than the 100 most recent records. Metrics match the successful `public.visits` records. |
| [ ] | Sign in for a member with no recorded visits. | Visit and savings metrics are zero; a clear empty-history message appears. |
| [ ] | Enter an incorrect member PIN five times using a test card. | Attempts one to four show a generic incorrect-code message; the fifth and subsequent attempts show a 15-minute member-dashboard lockout. No member details are returned. |
| [ ] | Use a valid member session, then have an admin reset that member's PIN. | The prior session is revoked immediately; the old PIN fails and the new PIN can sign in. |
| [ ] | Reopen a dashboard with an expired or invalid member token. | The session is rejected and the member is asked to sign in again. A valid activated card can still view its member dashboard after membership expiry. |
| [ ] | Edit shop name, area, contact, map link, fixed offer, terms, and end date as admin. | Changes save; only active shops with current offers appear publicly. |
| [ ] | Filter the public shop directory by category and area. | Results match filters and search; user text is rendered as text, not executable HTML. |
| [ ] | Open a public shop card with phone and map link. | Call and directions links use the shop's public contact values. |
| [ ] | Submit the public partnership form. | Request is recorded without automatically creating a shop or shop PIN. |
| [ ] | Review and convert a partnership request. | Admin can view the original message, prefilled shop/contact details, add an offer and PIN, and create a linked shop once. A second conversion is unavailable/rejected. |
| [ ] | Try converting a request with a blank or non-six-digit PIN. | Form/database validation blocks it. |
| [ ] | Attempt direct browser reads of `members`, `visits`, `shop_sessions`, `pin_attempts`, `member_credentials`, `member_sessions`, `member_pin_attempts`, and `shops`. | Table access is denied to anon/authenticated browser roles. Public pages read only `public_shops` and `public_offers`. |
| [ ] | Inspect public views, public card lookup, shop-only lookup, member login/dashboard, and redemption responses. | Public lookup exposes no member name/phone. Shop lookup exposes name/expiry only. Member dashboard exposes only approved identity, metrics, and visit details; phone, physical QR code, PIN/hash, and session-token hash are not exposed. |
| [ ] | Enter HTML-like text in a test name, shop name, offer, or partner message. | It displays literally and does not execute as markup or script. |
| [ ] | Review the print preview for one generated card. | One card per page at 85.6 × 54 mm; QR is black on white and at least 20 mm. Actual-size printing is selected. |
| [ ] | Scan a final-domain printed test card on three separate phones. | Each phone opens the same correct `v.html?c=<code>` page. |
| [ ] | Test at phone width and desktop width. | Navigation, forms, status, shop actions, admin forms, and tables remain usable with touch targets and readable contrast. |

## Deferred to Phase 2

Do not mark these complete in Phase 1. They are outside this build's requested stop point:

- Expanded savings/reward calculations beyond the discount amounts recorded on successful visits.
- Welcome offers, 5th-visit bonuses, slow-day offers, and multiple offer rules.
- The shop's monthly/new/returning-member analytics.
- Shop offer-change requests and approval flow.
- Advanced offer start-date management, reports, and expiry-in-15-days dashboard.
- English/Roman Urdu language toggle.

## Deferred to Phase 3

- Deal of the month, birthday and referral rewards.
- WhatsApp help and automated marketing/expiry reminders.

## Results

| Build/test date | Tester | Supabase project (test/staging) | Passed | Failed / notes |
|---|---|---|---|---|
|  |  |  |  |  |
