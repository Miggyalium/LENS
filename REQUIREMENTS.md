PROJECT: LENS (Location Emergency Notification System) — research presentation prototype (website)

GOAL
Build a website prototype where a USER on one phone sends an SOS with their location, a designated RESPONDER on a second phone receives it and explicitly taps "Accept request", and the user then sees confirmation, where the responder was when they accepted, and an approximate arrival time.

Core flow: User sends SOS with location -> responder receives -> responder explicitly accepts -> user receives confirmation.
Receiving an alert is NOT accepting it. Acceptance does NOT mean the responder is travelling, dispatched, or that the emergency is resolved.

HARD REQUIREMENTS
1. The core logic MUST be written in C++ and compiled to WebAssembly with Emscripten, then called from JavaScript/TypeScript in the browser. Do NOT reimplement core logic in JS. An unused C++ file does not count.
2. The web interface may use HTML/CSS/JS/TS (or a suitable framework). Keep dependencies minimal.
3. Two views: User view and Responder view. Must work on two separate phones AND on desktop. Fully responsive.
4. Prominent Send SOS button in the user view.
5. The SOS contains a location (sample location OR browser geolocation, clearly labeled which).
6. Responder view has an explicit "Accept request" button.
7. User view shows "Responder accepted your request" on acknowledgment.
8. Clearly label everything that is simulated vs real. Show a persistent banner: "DEMO — research prototype, not an emergency service."
9. Do not claim SMS, offline operation, or real emergency delivery. The future Android SMS version is out of scope.

C++ CORE RESPONSIBILITIES (all must live in C++)
- Validate coordinates (lat -90..90, lon -180..180, finite numbers) and required fields; reject invalid input with explicit error codes.
- Create SOS requests with unique IDs.
- Request state machine: Preparing, Sending, Sent/Submitted, Received, Accepted, Failed to send, Delivery not confirmed.
- Validate state transitions; reject out-of-order or invalid ones with explicit errors.
- Check that the accepting responder is the assigned demo responder.
- Process explicit acceptance and create an acknowledgment tied to the correct request ID.
- Match acknowledgments to requests; reject mismatches.
- Idempotency: repeated SOS taps or Accept taps must not create duplicate incidents or acceptance events. A late "Received" event must never reverse "Accepted".
- A confirmation timeout alone => "Delivery not confirmed", NOT "Failed to send". "Failed to send" only for a definite sending error.
- Never infer human acceptance from message delivery.

NEW FEATURE: RESPONDER LOCATION + ARRIVAL ESTIMATE (C++)
- When the responder taps Accept, the responder's phone supplies a location snapshot (browser geolocation, or a labeled sample location). The C++ core validates it and attaches it to the acknowledgment with a capture timestamp and accuracy if available.
- The C++ core computes the straight-line (haversine) distance between responder and user, and an approximate arrival time using a clearly labeled assumed average speed (make the speed a named constant that is easy to change; also offer a simple "walking / vehicle" assumption if it stays small).
- The user view shows: "Responder accepted your request", a map/coordinates view of where the responder was WHEN THEY ACCEPTED, the time that location was captured, and "Estimated arrival: ~X min (approximate)".
- Do NOT implement live tracking. Responders may not keep their phone with them, so this is a one-time snapshot at acceptance. Label it: "Location when accepted" and "Estimate only: straight-line distance, assumed speed, not real routing or traffic."
- If responder location is denied or unavailable, acceptance still works; show "Responder location unavailable" and no ETA. Do not fabricate one.
- ETA validation (e.g., invalid or missing coordinates, zero or very short distance) must be handled in C++ with tests.

ARCHITECTURE
- C++ core -> WebAssembly (Emscripten) -> JS/TS adapter -> UI. The UI reports events to the core; the core decides whether the transition is valid.
- Because two separate phones must communicate, add a minimal relay server (Node.js, WebSocket or HTTP) that forwards the SOS to the assigned responder and the acknowledgment back to the user. Keep it as small as possible. The server must independently check that only the assigned demo responder can accept; client-side checks are not authorization. State in the README that this is a demonstration transport, not a production service.
- Support running on a local network (phones and laptop on the same Wi-Fi). IMPORTANT: browser geolocation generally requires HTTPS (a secure context) on phones. Provide a documented way to run over HTTPS for local testing (e.g., a local certificate or a secure tunnel), and fall back to labeled sample locations if geolocation is unavailable.
- Pair the two phones with a simple demo mechanism (e.g., a short room code or fixed demo IDs). One designated responder per user (this is a proposal, keep it simple).
- Include a Reset control so the presenter can repeat the demo.
- Show visible errors for: browser location denial, WebAssembly load failure, relay connection failure.

SCOPE: DO NOT BUILD
Emergency categories, multiple responders, backup escalation, alert cancellation, availability management, live location tracking, medical profiles, incident completion, production accounts or database, official emergency-service integration, real SMS, voice/calling, hardware integration. Do not add unrequested features.

UI/UX
I am attaching UI/UX inspiration images separately. Follow them for visual style and layout. Phone-first, also works well on desktop. Keep the interface focused on the SOS-to-acceptance interaction.

DELIVERABLES: FULL FOLDER I CAN BROWSE
Create a complete project folder with a clear structure, for example:
  /core        C++ source (headers + implementation), CMake or Emscripten build script
  /core/tests  Standalone C++ tests
  /web         HTML/CSS/JS(or TS) UI and the WASM adapter
  /server      Relay server
  /build       Compiled .wasm and glue output (or build instructions that generate it)
  README.md    Setup, build, run (two phones), HTTPS notes, demo script, honest limitations
Show me the final tree and all source files.

VERIFICATION (run and report actual results; do not claim anything you did not run)
1. C++ compiles to a real .wasm module.
2. SOS creation and acceptance invoke the compiled C++ core in the browser, not only in standalone tests.
3. Invalid coordinates and missing data are rejected.
4. Receiving an alert does not mark it accepted.
5. Only the assigned demo responder can accept.
6. Acknowledgments match the correct request ID.
7. Repeated clicks create no duplicate incidents or acceptance events.
8. Invalid or out-of-order transitions are handled; late "Received" does not undo "Accepted".
9. Location denial and WASM loading errors are visible in the UI.
10. Simulated parts are labeled honestly.
11. ETA and distance calculation tests pass, including edge cases.
If something could not be tested (e.g., real two-phone run), say so plainly. Do not invent test results or present a demo as evidence of real emergency delivery reliability.

Before coding, briefly state your plan and any assumptions. If something blocks you, ask one focused question rather than guessing.