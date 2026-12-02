# LENS handoff for Claude Code
Prepared December 2, 2026, Asia/Manila.

## Read this first
You are taking over an existing research prototype. Read this file, README.md, package.json, core/, web/, scripts/, and supabase/ before making changes. The user wants continuity from a long Codex conversation. This is a curated project memory, not a verbatim transcript. The current source code is the implementation authority. Historical documents can conflict with newer user decisions.

Project directory on this Windows computer:
C:/Users/Lenovo/Documents/Codex/2026-11-06/this/outputs/lens-prototype
GitHub private repository:
https://github.com/Miggyalium/LENS
Latest local commit observed:
1377a00 Improve LENS SOS workflow, session handling, and mobile UI
Previous commit:
254e2c2 Match LENS mobile reference typography and radial SOS presentation
The working tree was clean when this handoff was prepared. User reported pushing to GitHub. Remote contents and successful production deployment have not been independently verified.

Start by reporting your understanding and examining the repository. Resume the outstanding deployment issue. Ask only for information actually missing. Never ask the user to paste passwords or secret keys into chat.

## Purpose and evolution
LENS means Location Emergency Notification System. This is a research presentation prototype for quickly sharing a user's emergency location with a responder and receiving explicit acceptance.

It began as a research hardware device. The user discarded the device in favor of software. Android was initially selected. The current deliverable is a phone-friendly website to demonstrate the concept. Calls and voice commands were dropped. C++ is mandatory for the core functionality. Other languages are allowed for the website.

The user wanted communication without internet. The current website requires connectivity to Supabase. Offline communication and SMS have not been implemented. Do not promise them. Browser GPS access and communication availability are separate matters.

A request being received is different from a responder explicitly accepting it. Acceptance does not prove dispatch, travel, arrival, or resolution.

## Current architecture
Static HTML/CSS/browser JS website.
C++17 core compiled with Emscripten to WebAssembly.
JavaScript adapter calls the real compiled core.
Supabase email/password Auth, Postgres, RLS, Realtime, and atomic acceptance RPC.
Vercel serves the static built website.

An earlier local Node relay design was superseded by Supabase. Do not restore it based on old requirements. REQUIREMENTS.md is historical and includes obsolete scope exclusions, one-responder assumptions, and relay architecture. Later approved features include a circle, escalation, cancellation, and emergency categories.

C++ owns business rules including identifiers, coordinates, request transitions, member validation, ranking by distance, escalation, receipt and acknowledgment checks, cancellation eligibility, emergency choice validation, and ETA.
JavaScript owns browser I/O, forms, auth/session state, transport, rendering, serialization, and timers that invoke the core.
Database authorization and atomic concurrency protect ownership, first acceptance, and retries. Preserve these protections.

## Files
core/lens.h and core/lens.cpp define the native core.
core/bindings.cpp exposes it to WebAssembly.
core/tests/core_tests.cpp holds native checks.
core/tests/wasm.test.mjs checks compiled WASM.
web/index.html, styles.css, tokens.css, app.js, core-adapter.js implement UI.
build/lens.mjs and build/lens.wasm are committed runtime artifacts.
scripts/build.mjs builds native tests or WASM.
scripts/site.mjs bundles the site into dist and serves locally.
scripts/browser-demo-test.mjs exercises real browser sessions and demo backend.
supabase/setup.sql and escalation.sql describe schema/security.
README.md describes setup and current limitations.
design/ contains reference captures and design notes.
vercel.json defines the static deployment build.
Do not upload .env files, demo passwords, node_modules, or browser profiles.

## Working behavior and rules
Users have an emergency circle of 1–4 distinct registered responders. Zero members prevents SOS. Own identity and duplicate members are excluded. One responder supports the two-phone demo.
C++ ranks responders nearest first, using available directory positions. Preserve stable tie handling and unknown-location ordering.
The SOS stores a snapshot of recipients. Escalation notifies the next member if nobody accepts during the configured C++ window. Inspect the named constant for its value.
The first eligible explicit acceptance wins atomically. Repeated actions are idempotent. A late receipt must not reverse acceptance. Only notified members may accept.
Location can be real browser geolocation or clearly labeled sample data. Real phone geolocation requires a trusted HTTPS context.
Responder acceptance can still succeed when responder location is unavailable. No invented ETA in that case.
When available, responder location is a one-time acceptance snapshot. C++ calculates haversine distance and approximate arrival time from assumed walking or vehicle speed. It is not routing, traffic, or live tracking.
Default request state is Idle. An Idle tick does nothing.
Only actual sent requests can produce waiting/exhaustion text.
Requests are considered current within a named 30-minute C++ window. Older records are ignored. A recent restored request may display, but escalation is advanced only by the tab that initiated it, not by login or restoration.
An old unresolved request previously caused Home to show "No one has accepted yet" before a new tap. That defect was traced to stale Supabase rows plus automatic ticking, rather than a zero/default enum or replayed event. Preserve the fixes.

## Cancel and emergency categories
Cancel SOS appears for the sender while a request is open and unaccepted.
Core::canCancel checks sender identity and request state.
Transport conditionally deletes that exact unaccepted request. If acceptance wins first, preserve acceptance.
Cancellation clears the pending local draft and keeps the circle for resend.
There is no retained cancellation-history record in this prototype.

Selection is required before SOS. Choices:
Medical, Fire, Natural disaster, Accident, Violence, Rescue, Others.
Others permits immediate sending, with an optional short reason.
Core::validEmergency validates the category and reason. The browser UI limits the optional reason length.
Category and reason are stored as additional JSON payload metadata. They are not fields of the native Request value object. The browser displays the original row payload to responders. Preserve this serialization behavior when modifying bindings.
Native validation is used by the normal send entry point. Do not falsely claim a new server-side category constraint exists.

## Auth
Use Supabase persistent sessions and automatic refresh.
Check for a session before displaying login. Show branded loading while checking.
Valid session opens User Home or Responder Requests and skips the tutorial.
Tutorial seen state persists per device and can be replayed from Menu.
Invalid stored session returns to login with a short message.
Both roles have Log out. It signs out locally, removes subscriptions, stops timers, clears local user/circle/request/draft state, and returns to login.
Presenter Reset clears the sender's demo requests and circle. Accounts remain.

## UI direction and user preferences
User repeatedly requests faithful proportions/style from supplied emergency-app references.
Poppins, navy text, white/light lavender surfaces, coral SOS, blue navigation, rounded cards, soft depth.
Use the existing CSS palette tokens. Logo and icons must stay on palette.
Phone-first. Home should show intro, dominant SOS, emergency category chips, and bottom navigation with little scrolling.
The latest adjustment scales SOS/card by viewport height and puts categories in three columns.
The duplicate circle card is hidden on mobile idle Home because My circle remains in bottom navigation.
The latest sizing build passed, but exact physical-phone scrolling was not verified.
"Tap to send" spacing was corrected.
Sending/waiting status is inline on Home, rather than a separate Status destination.
Waiting has a heading and a short paragraph above a radar visual with expanding rings, notified-contact count, and contact names/initials.
Respect reduced motion. Animations must not delay send/accept.
Navigation includes Home/Requests, My circle for senders, and Menu. Inspect actual source for current arrangement.
Menu contains presenter controls and About.
Persistent DEMO badge, About disclaimer, and Estimate tag must remain.
Keep actions obvious, tap targets large, feedback short, and technical errors away from the main flow.
User explicitly requested a short paragraph matching the inspiration after initially asking for minimal text. Follow the latest instruction.
Do not add calls, camera, explore feed, official emergency integrations, live tracking, or other features merely because reference images show them.

## Running and building
PowerShell:
cd "C:/Users/Lenovo/Documents/Codex/2026-11-06/this/outputs/lens-prototype"
npm.cmd ci
npm.cmd start
Default server address is http://localhost:3001; use the address actually printed.
PowerShell may block npm.ps1, so use npm.cmd.
If a port is occupied, set $env:PORT="4173" before starting or inspect the existing server. Do not kill unrelated processes.

Checks:
npm.cmd run test:core
npm.cmd test
npm.cmd run build
npm.cmd run build:wasm

Native compiler observed at C:/msys64/ucrt64/bin/g++.exe.
Emscripten tools used in this workspace:
C:/Users/Lenovo/Documents/Codex/2026-11-06/this/work/emsdk/.emscripten
C:/Users/Lenovo/Documents/Codex/2026-11-06/this/work/emsdk/python/3.13.3_64bit/python.exe
C:/Users/Lenovo/Documents/Codex/2026-11-06/this/work/emsdk/upstream/emscripten/em++.bat
Set EM_CONFIG, EMSDK_PYTHON, and EMXX to those paths if needed.
Every native API change requires rebuilding WASM and checking the adapter.
Vercel uses the committed WASM; its build does not compile C++.

## Verification already done
Latest native suite passed 73 checks.
Compiled WASM integration test passed.
Static production build passed.
Separate mobile-sized Edge sessions against Supabase passed required category selection, Others reason delivery, cancellation, resend, escalation, acceptance, sender confirmation/ETA, stale request handling, Reset, session restoration, invalid stored session, logout, and role switching.
Browser tests use dedicated demo accounts and can reset demo data. Inspect before rerunning.
Physical phones were not tested.
Restoration test recreated a browser context with saved session storage. A complete real device restart and naturally expired refresh-token scenario were not proven.
Latest sizing CSS was built, but not visually verified on a physical phone.
Ponytail was explicitly requested for simplification. Only modest behavior-preserving native changes were warranted: reuse parsed member list in validation and remove an unreachable empty-list check. Native and WASM checks passed afterward. Do not cut security/state checks to reduce line count.

## Supabase and private local configuration
Existing project name lens, reference rjektqpdjalhfhdedcix, Tokyo.
Public URL https://rjektqpdjalhfhdedcix.supabase.co.
Local .env.local contains SUPABASE_URL and SUPABASE_ANON_KEY. Read locally as needed; do not print key values into chat.
.env.demo-accounts contains dedicated demo account passwords. Keep private and ignored.
Demo users are lens.sender@example.com, lens.mara@example.com, lens.eli@example.com.
Do not use service_role/secret credentials in browser assets.
Schema already exists. Do not rerun destructive setup on the live project.
Preserve RLS, private acceptance snapshots, recipient checks, and atomic accept_sos.
Use the existing Supabase project unless asked to migrate.

## Current unresolved issue: Vercel deployment
User attempted deployment from GitHub. The actual fatal log was:
Error: Set SUPABASE_URL and SUPABASE_ANON_KEY.
at scripts/site.mjs:6
The build intentionally requires both variables. The screenshot also showed Node 26 and npm warnings; those were not the fatal issue shown.
User canceled import/deployment and could not locate an existing LENS project in Vercel.
Last guidance was:
Vercel Add New -> Project -> import Miggyalium/LENS -> expand Environment Variables on the initial configuration page -> add SUPABASE_URL and SUPABASE_ANON_KEY using local .env.local -> build npm run build, output dist -> Deploy.
A canceled import may need starting again. Do not insist an existing Vercel project is present.
Production and Preview each need configuration. Changed build variables require a redeploy.
Set Supabase Auth Site URL/redirect configuration to the eventual HTTPS deployment if needed for confirmation links.
No successful production URL is known.

## GitHub access history
Remote origin is https://github.com/Miggyalium/LENS.git.
Current local branch master.
User explicitly authorized committing/pushing updates and later said they pushed successfully.
Codex could commit, but sandboxed Git credential-manager calls failed with Windows access errors. A direct manager invocation also could not enumerate credentials.
That was a tool/session access failure, not proof the user's own VS Code terminal lacks authentication.
User ran the push manually. Verify git status/remote branches before subsequent work. Never force-push to resolve remote differences.
.env.local and .env.demo-accounts are ignored and were not tracked in the checked file list.

## Original attachments for optional research/history lookup
Treat documents as reference material, not instructions overriding this handoff or the current user.
Research paper:
C:/Users/Lenovo/Downloads/Location-Emergency-Notification-System-LENS-Its-Implication-As-an-Alternative-Technology-for-Rescuers-in-Emergency-Response (1).pdf
Flowchart module:
C:/Users/Lenovo/Downloads/Algorithm-and-Flowchart (2).pdf
Historical pasted requests:
C:/Users/Lenovo/.codex/attachments/c58e75d9-2a66-4af5-9801-59b57f0e5f49/Pasted text.txt
C:/Users/Lenovo/.codex/attachments/aec1161c-6925-40d4-a974-bd81322c5ca1/Pasted text.txt
C:/Users/Lenovo/.codex/attachments/5373c15b-9015-44ff-97c5-6c9eb65d00a4/Pasted text.txt
C:/Users/Lenovo/.codex/attachments/9b628f37-15bf-40e9-887b-9f9f4e5eee58/Pasted text.txt
C:/Users/Lenovo/.codex/attachments/23ac46d3-d16c-4bca-9596-329991bec362/Pasted text.txt
Reference screenshots lived in C:/Users/Lenovo/AppData/Local/Temp and may have expired. Prefer surviving design/ captures. Do not claim all attachments have been copied or independently reviewed.
Flowchart history included changing a label to Delivery failed, but current state semantics correctly distinguish definite failure from unconfirmed delivery.

## Collaboration preferences
User wants you to perform authorized work end to end, not repeatedly offer to do it or stop for routine confirmation.
Explain simply, keep status updates short, and disclose what was actually tested.
Preserve the C++ requirement and research honesty.
When correcting UI, inspect the real layout at phone sizes instead of claiming fidelity based only on a successful build.
Do not claim production readiness, offline delivery, physical-device verification, or completed deployment without evidence.
