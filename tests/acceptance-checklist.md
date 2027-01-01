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
| [ ] | Open a generated QR before activation while signed out. | Link opens the final site's `v.html?c=<code>` route; page says the card is not active and asks the member to contact CashCodes. No activation form appears. |
| [ ] | Open the same blank QR while a CashCodes admin is signed in. | Admin-only activation form appears. A non-admin Auth account does not get the form. |
| [ ] | Submit activation without a name or phone. | Browser/database validation blocks it with a clear message. |
| [ ] | Activate a blank card with a name and phone, leaving birth month blank and WhatsApp consent unchecked. | Card activates; expiry is one year from the Karachi activation date; optional values remain absent/false. |
| [ ] | Try activating that card a second time. | Database rejects the second activation; expiry and member details are not silently reset. |
| [ ] | Check the active card publicly and in shop staff flow. | Status is clearly **VALID**; member name and expiry are visible; member phone is absent from the page and RPC result. |
| [ ] | Check a deliberately expired card. | Status is **Expired**; shop flow does not show an enabled redeem action. |
| [ ] | Check an unknown or malformed code. | Page says the card was not found; no private details are returned. |
| [ ] | Create a shop with a fixed offer and six-digit PIN. | Shop appears in admin and active public views. Database stores only a bcrypt PIN hash. |
| [ ] | Sign in to the shop page with the correct exact shop name and PIN. | Shop offer, terms, and end date load; no member phone or PIN hash is returned. |
| [ ] | Enter five incorrect PINs for a test shop. | The fifth wrong attempt locks that shop for 15 minutes in the database. Correct PIN attempts remain blocked until the lock expires. |
| [ ] | Sign in with the correct PIN after the lock expires. | Login succeeds; the wrong-attempt counter resets. Optional “remember” stores a 30-day session on that device. |
| [ ] | Scan an active card QR on HTTPS/localhost. | Camera permission is requested only after the user starts the scanner; decoded CashCodes QR fills the card lookup and shows valid status. |
| [ ] | Deny camera permission or use a non-secure host. | Clear guidance appears; manual code entry remains available. |
| [ ] | Redeem a valid card at its shop. | Fixed offer is applied and one visit is stored with member, shop, offer, and Karachi date. Phone stays private. |
| [ ] | Redeem the same member at the same shop again on the same Karachi date. | Second attempt is rejected as already redeemed today; database uniqueness prevents a race-condition duplicate. |
| [ ] | Redeem the same member at a different shop on the same date. | A visit can be recorded at the other shop. |
| [ ] | Redeem a valid member at the same shop on a later Karachi date in the test project. | A new visit can be recorded on the next date. |
| [ ] | Try redeeming an inactive, expired, or unknown card. | No visit is recorded; the page explains the reason in plain language. |
| [ ] | Pause a shop that has a saved staff session. | It disappears from public directory/offers, staff redemption is blocked, and the existing session is revoked. |
| [ ] | Change a shop PIN while staff are signed in. | Existing shop sessions are revoked; the new PIN works and the old PIN does not. |
| [ ] | Edit shop name, area, contact, map link, fixed offer, terms, and end date as admin. | Changes save; only active shops with current offers appear publicly. |
| [ ] | Filter the public shop directory by category and area. | Results match filters and search; user text is rendered as text, not executable HTML. |
| [ ] | Open a public shop card with phone and map link. | Call and directions links use the shop's public contact values. |
| [ ] | Submit the public partnership form. | Request is recorded without automatically creating a shop or shop PIN. |
| [ ] | Review and convert a partnership request. | Admin can view the original message, prefilled shop/contact details, add an offer and PIN, and create a linked shop once. A second conversion is unavailable/rejected. |
| [ ] | Try converting a request with a blank or non-six-digit PIN. | Form/database validation blocks it. |
| [ ] | Attempt direct browser reads of `members`, `visits`, `shop_sessions`, `pin_attempts`, and `shops`. | Table access is denied to anon/authenticated browser roles. Public pages read only `public_shops` and `public_offers`. |
| [ ] | Inspect public views, card lookup, shop login/dashboard, and redemption responses. | No PIN hash, session token hash, or member phone is exposed. Shop actions use RPCs. |
| [ ] | Enter HTML-like text in a test name, shop name, offer, or partner message. | It displays literally and does not execute as markup or script. |
| [ ] | Review the print preview for one generated card. | One card per page at 85.6 × 54 mm; QR is black on white and at least 20 mm. Actual-size printing is selected. |
| [ ] | Scan a final-domain printed test card on three separate phones. | Each phone opens the same correct `v.html?c=<code>` page. |
| [ ] | Test at phone width and desktop width. | Navigation, forms, status, shop actions, admin forms, and tables remain usable with touch targets and readable contrast. |

## Deferred to Phase 2

Do not mark these complete in Phase 1. They are outside this build's requested stop point:

- Bill entry, savings calculations, and savings history.
- Welcome offers, 5th-visit bonuses, slow-day offers, and multiple offer rules.
- Member visit history and the shop's monthly/new/returning-member analytics.
- Shop offer-change requests and approval flow.
- Advanced offer start-date management, reports, and expiry-in-15-days dashboard.
- English/Roman Urdu language toggle.

## Deferred to Phase 3

- Deal of the month, birthday and referral rewards.
- Complete savings calculations and history.
- WhatsApp help and automated marketing/expiry reminders.

## Results

| Build/test date | Tester | Supabase project (test/staging) | Passed | Failed / notes |
|---|---|---|---|---|
|  |  |  |  |  |
