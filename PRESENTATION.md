# LENS · Presentation checklist

**Before the session**

- Open the Supabase lens dashboard. Restore the project if paused, then verify Auth and the database are available.
- Open the Vercel production URL over HTTPS on both phones. Confirm the DEMO badge and location permission prompt. Keep the phones online and the tabs visible.
- Have the local demo credential file available to the presenter. Phone A signs in as the sender. Phone B signs in as Mara. An optional third device signs in as Eli.
- On phone A use Menu → Reset demo. Tap Send SOS with an empty circle and confirm the prompt opens My circle. Add Mara and optionally Eli.
- For predictable presentation coordinates select Menu → Location → Sample location on each phone. For an actual device GPS rehearsal select Device location and grant access. If denied on the sender, choose the sample explicitly.

**Show the exchange**

1. Phone A taps Send SOS once. Watch for Signal sent and Waiting for responders.
2. Phone B sees the incoming SOS and explicitly taps Accept request.
3. Phone A shows who accepted, the labeled snapshot and estimated arrival time. On sample locations with Walking selected, expect about nine minutes.
4. A second responder should see Already accepted. Only the sender and accepting responder can read the precise acceptance snapshot.
5. In a separate run select No snapshot on the responder. Acceptance should succeed without an ETA.

**Finish**

- Use Reset demo on phone A, verify requests and circle clear, then sign out on all phones.
- Describe this as an online research demonstration. Acceptance does not establish dispatch or emergency delivery reliability.


**Escalation rehearsal.** Add Mara and Eli, select sample location, and leave the sender on Home. Confirm Mara sees the request first. Leave it unanswered for 20 seconds, then have Eli accept. Confirm the sender sees Eli and Mara sees Already accepted. Repeat without accepting to see No one has accepted yet. Repeat with the sender tab closed to demonstrate the clock pause.
