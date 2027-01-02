# CashCodes — Phase 1 setup

CashCodes Phase 1 is a static, mobile-first membership site. Pages use plain HTML, CSS, and vanilla JavaScript. Supabase provides authentication, PostgreSQL, protected RPC functions, and safe public views. GitHub Pages serves the files; no PHP, build step, Edge Function, Node server, service-role key, or deployment credential is needed.

## Assumptions and Phase 1 boundary

- CashCodes is for one city in Pakistan. Membership dates and one-redemption-per-day checks use the `Asia/Karachi` calendar date.
- The database generates each blank card's random 16-character hexadecimal code. Its numeric database ID is displayed as `AC-0001`, `AC-0002`, and so on.
- A member's name and phone are required at activation. Birth month and WhatsApp consent are optional. Expiry is set once to one month from activation.
- A shop signs in with its exact registered name and a six-digit PIN. The database keeps only the bcrypt hash. Staff can choose to keep that device signed in for up to 30 days.
- The member's phone is not returned to public card checks or shop staff. Public shop phone numbers are shown only as shop contact details.
- A partnership inquiry is only a request. An admin reviews it, sets the offer and shop PIN, then converts it once into a shop.
- Members can sign in with their QR card code and an admin-issued six-digit PIN. Their dashboard shows visit count, distinct shops, total recorded discounts, membership expiry, and the 100 most recent visits.
- This build stops at Phase 1. Advanced/bonus offers, a shop transaction-history dashboard, offer-change requests, reporting, reminders, WhatsApp support, and language switching are not active. Bill/discount amounts are recorded for each successful redemption.
- Printed QR codes contain a link to the site host serving `v.html`. Choose the final GitHub Pages URL or custom domain before printing any cards.

## Project files

```text
CashCodes-SRSv2/
├── index.html              landing page
├── shops.html              searchable shop directory
├── offers.html             current fixed offers
├── v.html                  public card verification and member self-activation
├── member.html             member QR + PIN sign-in and visit dashboard
├── shop.html               shop sign-in, scan, and redeem
├── admin.html              admin sign-in and workspace
├── about.html
├── contact.html            partner inquiry form
├── css/style.css
├── js/config.js            Supabase URL and public key only
├── js/script.js            shared navigation and year
├── js/supabase.js          pinned Supabase client and safe RPC helpers
├── js/verify.js
├── js/member.js            member sign-in, metrics, and visit history
├── js/shop.js
├── js/admin.js
├── js/shops.js
├── js/offers.js
├── js/contact.js
├── images/
├── sql/schema.sql              fresh-project schema
├── sql/customer-self-activation-shop-scan.sql
├── sql/member-dashboard.sql    additive member dashboard migration
└── tests/acceptance-checklist.md
```

## 1. Create and configure Supabase

1. Create a Supabase project and keep its project URL and public anon/publishable key available. The key is meant for browser use; never use a `service_role` key in this project.
2. Open **SQL Editor → New query**. Open `sql/schema.sql`, copy the complete file, and run it once against a fresh project. It creates `pgcrypto`, tables, RLS, safe views, and the allowlisted functions. Do not paste JavaScript or SQL into a computer terminal.
3. In **Authentication → Users**, create the first administrator with the email and password that will be used on `admin.html`. Confirm the email if the project requires it. For a private admin area, turn off public user sign-ups in Supabase Auth settings; create any further admin accounts from the Supabase dashboard.
4. Copy the new user's UUID from the Users page. In SQL Editor, replace the sample UUID below and run:

   ```sql
   insert into public.admins (user_id)
   values ('00000000-0000-0000-0000-000000000000')
   on conflict (user_id) do nothing;
   ```

   The UUID in `public.admins` is the authorization grant. Creating an Auth user alone does not make it an admin. Never add a route that promotes an account from the browser.
5. In **Authentication → URL Configuration**, set the Site URL to the final website origin. Add the local test origin and final GitHub Pages/custom-domain URL to the allowed redirect URLs if you use those flows. Password sign-in on this page does not need a redirect.

   For an existing project, run the latest `sql/customer-self-activation-shop-scan.sql` in **SQL Editor**. If you already ran the earlier version of this migration, run the updated file again: it replaces the RPCs and removes the old no-PIN redemption function. Each shop redemption now requires a valid shop session plus PIN confirmation, and stores bill/discount amounts with the card, shop, offer, Karachi date, and timestamp in `public.visits`. Do not rerun the full schema on a live database just for this change.
   For an existing database, then run `sql/member-dashboard.sql` in **SQL Editor**. It adds the member PIN, session, and lockout tables plus the member dashboard RPCs. A fresh database already gets these objects from the latest `sql/schema.sql`. In `admin.html`, open **Member access**, enter the activated card's 16-character QR code, and set a six-digit PIN. Give that PIN to the member privately. Resetting it revokes their old dashboard sessions. Members use the QR/card code and PIN; no member email or username is required.
6. In `js/config.js`, replace both placeholders:

   ```js
   export const CASHCODES_CONFIG = Object.freeze({
     supabaseUrl: 'https://YOUR_PROJECT_REF.supabase.co',
     supabaseAnonKey: 'YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY'
   });
   ```

   Put the project URL and anon/publishable key in those two strings. Do not put a password, database password, JWT secret, or `service_role` key in the file.

## 2. Test locally

1. Open the project folder in VS Code and use the Live Server extension, or run a simple static HTTP server from the project root. Do not open pages using `file://`; browser modules and Supabase requests need an HTTP origin.
2. Use the Live Server address for the public pages. Camera access is supported on HTTPS and on localhost; a non-secure LAN IP may not permit camera use. Manual 16-character entry remains available.
3. Verify the Supabase project is connected by loading `shops.html`. An empty directory is normal before shops have been added. A configuration notice means `js/config.js` still has placeholder values.
4. Visit `admin.html`, sign in with the Auth user, and confirm its UUID was inserted into `public.admins`. If the page says the account is not an admin, check that row and the Supabase project URL.
5. Generate one or two test cards. Open a blank card QR in a signed-out browser: the cardholder should see the self-activation form, enter their own name and phone, and activate it without admin sign-in. Trying the same card again must be rejected.
6. Add a test shop with an offer and a six-digit PIN. Test login, scanning/manual entry, PIN re-entry after scan, bill/discount capture, Supabase visit logging, duplicate rejection, pause, and PIN reset. Use a new test card or shop for repeated tests because the database allows one redemption for a member/shop/Karachi date.
7. In **Member access**, issue a six-digit PIN for the activated test card. Open `member.html?c=<card-code>` and sign in with that code and PIN. Check visit count, unique shops, total savings, membership expiry, and visit history. Confirm an unconfigured card cannot sign in, five wrong PINs lock it for 15 minutes, and resetting its PIN revokes an existing session.
8. Test printing only from the eventual final site URL. A locally generated QR will contain the local host and is not suitable for distribution.

## 3. Publish with GitHub Pages

1. Create a GitHub repository and upload the contents of this folder to its repository root. Do not upload `node_modules`, `.env` files, database passwords, or service-role keys. This project has no dependencies to install or build command to run.
2. Push the files, including the configured public Supabase URL/key in `js/config.js`.
3. In the repository, open **Settings → Pages**. Choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save. Wait for GitHub Pages to show the published HTTPS URL.
4. Test the HTTPS site: `index.html`, `shops.html`, `offers.html`, `contact.html`, `admin.html`, `shop.html`, and a generated `v.html?c=...` link. Keep the source repository private if that fits your workflow; GitHub Pages plan and repository visibility rules can change, so check GitHub's current Pages settings for your account.
5. If using a custom domain, configure it in GitHub Pages and verify HTTPS before printing. Do not print codes while using a preview URL, localhost, or a temporary domain.

## 4. Generate and print real cards

1. Open the final live `admin.html` URL and sign in.
2. In **Generate blank cards**, choose a batch size from 1 to 250. The database stores the card records before the page builds their QRs.
3. Review card IDs and QR links. Each QR opens `v.html?c=<16-character-code>` on the current site host. Card activation adds the member's details later; the blank card itself contains no member data.
4. Print one card per CR80 page at **actual size / 100%**. Disable “fit to page” or scaling. Use the browser print preview to check the card number, contrast, and QR size. The QR is black on white and at least 20 mm square.
5. Test a physical card on several phones before printing a full batch. Use matte stock and protect unactivated cards like inventory.

## 5. Shop setup and request conversion

- An admin can add a shop directly and set its offer, details, active state, and six-digit PIN.
- A partner can submit the public form on `contact.html`. The request does not create a shop or login automatically.
- In **Partnership requests**, use **View** to review the message. Use **Add as shop** to prefill available details, then add category, area, fixed offer, and a new PIN before saving. The request becomes linked to the shop and cannot be converted a second time.
- A shop can be edited. Leaving its PIN field empty keeps the existing PIN. Setting a new PIN or pausing the shop revokes existing shop sessions. Paused shops disappear from public views and cannot redeem.

## Security and data handling

- RLS is enabled on every application table. Browser roles do not receive direct table grants. Public directory pages query only `public_shops` and `public_offers`.
- Admin and shop actions go through named PostgreSQL RPC functions. Admin functions check the signed-in Auth user against `public.admins`.
- Shop PINs use pgcrypto bcrypt hashes. Shop sessions use random bearer tokens; PostgreSQL stores their hashes. Five wrong PINs at sign-in or discount confirmation trigger a 15-minute database lock. The PIN is checked server-side and never stored in the visit record.
- Member dashboard PINs also use bcrypt hashes. Member sessions store only SHA-256 token hashes and expire after 12 hours. Five incorrect PIN attempts lock that member's dashboard for 15 minutes; an admin PIN reset revokes existing sessions.
- Public `get_card` returns card status and expiry, but no member name or phone. `check_shop_card` requires a valid shop-session token and returns the member name and expiry only. `redeem_card` also requires the shop PIN and records `visit_id`, shop, card/member, offer, bill amount, discount amount, visit date, and timestamp; phone and PIN hashes are never returned. User-provided text is inserted with DOM `textContent` or text nodes.
- `member_dashboard` requires the private member-session token and returns the member name, display card number, expiry, visit metrics, and up to 100 recent visits. It does not return the member phone, physical QR code, PIN, or stored hashes.
- Public self-activation is one-time and requires the random 16-character physical card code. Possession of an unactivated physical card/QR allows its holder to claim that card.
- The browser-visible anon/publishable key is expected. A leaked `service_role` key is not safe: never place one in HTML, JavaScript, this repository, or GitHub Actions variables used by static pages.
- Back up the Supabase database regularly. Treat member names, phone numbers, consent, and shop request messages as private. The SRS does not yet set a retention period.

## Troubleshooting

| Message or symptom | Check |
|---|---|
| “CashCodes is not connected yet” | Replace placeholders in `js/config.js`; verify the Supabase URL starts with `https://`. |
| “Database setup is incomplete” | Run the full `sql/schema.sql` in the intended Supabase project and reload the page. |
| Customer activation or shop scan says the database function is missing | For an existing database, run `sql/customer-self-activation-shop-scan.sql` in Supabase SQL Editor. |
| Member sign-in or admin PIN setup says the function is missing | Run `sql/member-dashboard.sql` for an existing database, or run the latest `sql/schema.sql` on a fresh database. |
| Admin sign-in succeeds but workspace stays closed | Check the signed-in Auth user's UUID exists in `public.admins`. |
| Shop sign-in is rejected | Use the exact shop name and current six-digit PIN. Five failures pause attempts for 15 minutes. |
| QR scanner cannot open | Use HTTPS or localhost and allow camera permission; enter the code manually if needed. |
| QR opens the wrong address | It was generated from a different host. Generate/print cards only from the final live domain. |
| Public shops do not appear | Add an active shop in admin and check that it has a current fixed offer. |
| Browser console shows “function not found” | Confirm the schema was run in the same Supabase project configured in `js/config.js`. |

For the manual Phase 1 test steps, expected results, and deferred tests, see [`tests/acceptance-checklist.md`](tests/acceptance-checklist.md).
