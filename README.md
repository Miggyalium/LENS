# LENS · Emergency Circle

Research demonstration using a static website, browser C++/WebAssembly, Supabase Auth (username/password through a synthetic sign-in address), Postgres and Realtime. The DEMO badge is persistent. Responders self-select their role, with no identity verification. Acknowledgment means explicit acceptance. Distance and arrival time use a one-time position, straight-line distance and assumed speed (5 km/h walking or 30 km/h vehicle). No dispatch, live tracking, SMS or offline operation.

## Run locally

Use Node 22 or 24. In this folder run `npm.cmd ci` and `npm.cmd start` in PowerShell. Open the address printed by the static server (default http://localhost:3001). Stop any old LENS server occupying that port first, or set `$env:PORT="4173"`. macOS/Linux use `npm` instead of `npm.cmd`. Refresh/restart after editing source. Local and deployed copies sharing the same Supabase project share the same demo rows.

The ignored local file `.env.local` already contains the public project URL and public browser key. Never provide a service-role key. A fresh installation needs these same two variables.

## Existing Supabase project

Project **lens**, reference **rjektqpdjalhfhdedcix**, Tokyo. The schema and publication are already installed. Three dedicated Auth logins have confirmed email addresses and also sign in by username (`lens.sender`, `lens.mara`, `lens.eli`).

| Role | Email |
|---|---|
| Sender | lens.sender@example.com |
| Responder | lens.mara@example.com |
| Responder | lens.eli@example.com |

Passwords are in the local, Git-ignored `.env.demo-accounts` file. It is excluded from Vercel uploads. Keep it on the presenter’s device. Demo responder profiles use rounded fictional positions. New responders receive a labeled demo-area directory position; no device GPS is requested at registration. The directory displays rounded distances relative to the labeled demo origin or the sender's last SOS.

**Fresh project setup.** Run `supabase/setup.sql` and then `supabase/escalation.sql` once in an empty project's SQL Editor. Enable email/password Auth and the Data API for public. The SQL grants table/column privileges, enables RLS, and adds requests and receipts to the Realtime publication. For presentation accounts use Dashboard → Authentication → Users → Add user with auto-confirm, then insert matching profiles in SQL Editor (id = Auth UUID, display_name = demo name, role = user/responder, lat/lon = coarse coordinates or null). Ordinary app sign-ups create their own profile after authentication. Use fictional names and example locations. Set Authentication → URL Configuration → Site URL to your final HTTPS address for signup confirmation links.

## Usernames, arrival and completion (December 2026 update)

**One-time SQL.** Run `supabase/close.sql` in the SQL Editor. It only adds the `close_sos` function, which lets the sender ("Responder is here") or the accepting responder ("Response finished") close an accepted SOS. Tables, RLS and `accept_sos` are unchanged.

**Username sign-in.** Supabase Auth needs an email, so C++ (`Core::loginEmail`) maps a username such as `mara_01` to the private address `mara_01@example.com`. Auth's unique email constraint keeps usernames unique (case-insensitive). Typing a full email still works. Usernames are 3 to 24 lowercase letters, digits, dots, dashes or underscores. Because these addresses receive no mail, turn **off** Authentication → Sign In / Providers → Email → **Confirm email**. Otherwise new accounts cannot finish sign-up. There is no password reset by email for username accounts.

**Live route (run `supabase/live.sql` once).** After acceptance, the accepting responder's phone shares its position every 5 seconds into `responder_positions`, readable only by that responder and the sender, and deleted with the SOS. Both sides see an in-app Leaflet map with OpenStreetMap tiles and a road route from the free FOSSGIS/OSRM routers (`web/live-map.js`). C++ decides who may share, how often, when to reroute, and the arrival time (router time when believable for the travel mode, otherwise road distance at the assumed speed, otherwise straight-line). If routing fails, the straight-line estimate is shown. Sending and accepting never wait for the map. No traffic data. Tiles and routers are free community services meant for light demo use, and the map shows the required OpenStreetMap credit.

**Tips.** First-aid tips (sender, while waiting) and rescue tips (responder) are general guidance in `web/tips.js`, not medical advice.

## Deploy the static website on Vercel

From this directory, using a signed-in Vercel account eligible for Hobby:

1. Run `npx vercel login` and `npx vercel link`. Create/select your **lens** project. Use the current directory as project root, framework **Other**.
2. Add production build variables with `npx vercel env add SUPABASE_URL production` and `npx vercel env add SUPABASE_ANON_KEY production`. Paste the corresponding values from `.env.local`. The URL is https://rjektqpdjalhfhdedcix.supabase.co. The second value is the project's **publishable** key. For preview deployments, add both to Preview as well.
3. Run `npx vercel --prod`. The repository's vercel.json sets build command `npm run build` and output directory `dist`. Node bundles the browser client and copies the committed `build/lens.wasm` and `build/lens.mjs`. No Emscripten, API routes, or relay process runs on Vercel.
4. Open the resulting production HTTPS URL in a private window and on both phones. A changed build variable requires redeployment.

## C++ and database responsibilities

C++ owns request construction, coordinate validation, valid transitions, duplicate intent checks, distinct non-self circle membership (1–4; zero rejects SOS), directory distance ordering, per-member receipt state, acceptance/ACK matching and ETA. A single member is supported for the two-phone presentation. Browser JavaScript handles device I/O, sessions, serialization, subscriptions, and display. A pending SOS retains its ID across transport retries in the same tab.

The database is the authority for access and concurrency. RLS binds profile and circle writes to the owner, restricts directory reads to responder profiles and self, checks submitted recipient IDs against the sender's circle, and freezes that request’s recipient snapshot. ID/ownership and submitted-envelope checks guard the stored payload. Primary/unique keys guard duplicate membership, active incidents, receipts and acknowledgments. Only matching recipients can record receipts. Exact responder acknowledgment rows are visible only to the sender and winner. The sole RPC, `accept_sos`, verifies authenticated membership and ACK IDs, conditionally sets an empty winner and stores the private snapshot in one transaction. Same-winner retries return the original result. Competing winners receive an error. The function intentionally has restricted definer privileges; direct client writes to winner/snapshot fields are unavailable. SQL does not calculate ETA, rank responders or implement the C++ transition graph.

Realtime Postgres Changes refresh the active request and receipt views. Visible signed-in screens also reconcile after 1.8 seconds of event silence. Menu → Reset demo clears the signed-in sender's requests (including receipts and snapshots) and circle. Accounts remain available. Other senders' data is outside this reset.

## Build and checks

- `npm.cmd run test:core` compiles and runs native tests (requires g++ or CXX).
- `npm.cmd test` runs the compiled WASM test.
- Activate **Emscripten 4.0.20**, then `npm.cmd run build:wasm` to regenerate WASM and glue. On Windows set EMXX to the SDK's em++.bat and EMSDK_PYTHON to the SDK Python executable if the activated shell does not expose them.
- `node scripts/verify-wasm.mjs` rebuilds and compares both generated files byte for byte.
- `npm.cmd run build` creates the static deployment.
- **Dedicated demo data only:** `node --env-file=.env.local supabase/demo-test.mjs` signs in with the three local presenter credentials, exercises real database permissions, Realtime, duplicate sends, competing accepts, private snapshots and ETA, and resets this sender.

Verified native tests (63 checks), compiled WASM test, byte-identical fresh artifacts, static build, three hosted Auth logins, actual Realtime INSERT and database concurrency/privacy checks. Two 360 × 640 Edge tabs exercised the bundled UI with sample locations and HTTP requests forwarded by the test harness to this Supabase project. Tested tutorial skip, login, empty circle, instant add, simulated permission denial, SOS, acceptance, ETA, reset and simulated WASM load failure. Physical handset GPS, actual Vercel hosting and live signup email delivery remain unverified. The database advisor flags the intentionally authenticated definer RPC and that breached-password checking is disabled.

## Hosting references

Supabase Free currently permits two active projects and pauses after one week of inactivity. [Supabase pricing](https://supabase.com/pricing). Realtime uses published tables and authorized row access. [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes). Vercel Hobby is for personal, non-commercial use. [Vercel Hobby](https://vercel.com/docs/plans/hobby). Vercel manages deployment certificates and provides environment variables per deployment environment. [SSL](https://vercel.com/docs/domains/working-with-ssl) · [Environment variables](https://vercel.com/docs/environment-variables).

See PRESENTATION.md for the two-phone rehearsal. Earlier design captures and REQUIREMENTS.md describe prior prototype iterations; this guide describes the hosted backend.


## Nearest-first SOS

The sender's open, visible Home requests the next notification from C++. Each successful insert starts the next window. Sleeping the phone, closing the page or leaving Home pauses escalation. On return, the next eligible member is added; later members each get their own window. Previously notified members can still accept. All notified without acceptance means continued waiting. Distances use registered coarse or sample positions, not live responder tracking. Set kEscalationWindowMs in core/lens.h and rebuild to change the 20-second default.

| Mechanism | C++ implementation | Browser call site in web/app.js |
|---|---|---|
| SOS identity and validation | core/lens.cpp Core::createCircle, Core::create, validLocation | sos.onclick |
| Transitions and late receipts | core/lens.cpp Core::transition, Core::receive | sos.onclick, refresh |
| Registration and membership | core/lens.cpp Core::registration, Core::circleChange, Core::canAdd | auth-form.onsubmit, editCircle |
| Directory and SOS ranking | core/bindings.cpp ranked; core/lens.cpp nearestFirst and distanceKm | render, sos.onclick |
| Notification schedule | core/lens.cpp Core::tick | refresh |
| Inline labels and rings | core/lens.cpp Core::homeLabel, Core::waitingLabel, Core::avatarState | render |
| Acceptance, ACK and ETA | core/lens.cpp Core::acceptNotified, Core::accept, Core::acknowledge, distanceKm | accept.onclick, refresh |

Menu → Details displays WASM call counts. The browser reads the clock, persists notifications and renders labels. Supabase RLS restricts incident reads and acceptance to notified members, in addition to the sender's read access. Member/incident uniqueness prevents duplicate notifications. A row lock prevents new notifications after acceptance, and the existing conditional first-accept update chooses a single winner. SQL never orders recipients or schedules a window.

Run node scripts/check-core-boundary.mjs for a source smoke check. For the Windows Edge demo test, build first, then run node scripts/browser-demo-test.mjs from this folder. It uses the local three demo logins, resets their sender data and saves browser print captures under browser-checks. The harness forwards HTTP and supplies denied geolocation and broken WASM fixtures.
