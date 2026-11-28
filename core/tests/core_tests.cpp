#include "../lens.h"
#include <cmath>
#include <iostream>
#include <limits>
#include <stdexcept>

int checks = 0;
void check(bool value, const char* message) {
  ++checks;
  if (!value) throw std::runtime_error(message);
}
int main() {
  using namespace lens;
  Core c;
  Location user{true, 10.7764, 122.5436, 1700000000000.0, 12, "sample"};
  Location responder{true, 10.7794, 122.5489, 1700000001000.0, 8, "sample"};
  auto prep = c.create("12345678-1234-1234-1234-123456789abc", "user-1", "responder-1", user);
  check(prep.ok && prep.request.state == "Preparing", "create prepares a request");
  check(c.create("12345678-1234-1234-1234-123456789abc", "user-1", "responder-1", user).request.id == prep.request.id, "same intent generates same ID");
  check(c.create("22345678-1234-1234-1234-123456789abc", "user-1", "responder-1", user).request.id != prep.request.id, "distinct intent has unique ID");
  check(!c.create("", "user-1", "responder-1", user).ok, "missing entropy rejected");
  check(!c.create("12345678-1234-1234-1234-123456789abc", "", "responder-1", user).ok, "missing sender rejected");
  check(!c.create("12345678-1234-1234-1234-123456789abc", "user-1", "user-1", user).ok, "same actor roles rejected");
  for (double bad : {91.0, -91.0, std::numeric_limits<double>::infinity(), std::numeric_limits<double>::quiet_NaN()}) {
    auto loc = user; loc.lat = bad;
    check(!c.create("12345678-1234-1234-1234-123456789abc", "user-1", "responder-1", loc).ok, "invalid latitude rejected");
  }
  auto bad = user; bad.lon = 181;
  check(!validLocation(bad), "invalid longitude rejected");
  bad = user; bad.accuracy = -2;
  check(!validLocation(bad), "invalid accuracy rejected");
  check(!c.transition(prep.request, "Received").ok, "out-of-order receive rejected");
  auto sending = c.transition(prep.request, "Sending");
  check(sending.ok, "sending transition");
  auto unknown = c.transition(sending.request, "Timeout");
  check(unknown.ok && unknown.request.state == "Delivery not confirmed", "timeout is unknown not failed");
  auto failed = c.transition(sending.request, "DefiniteFailure");
  check(failed.ok && failed.request.state == "Failed to send", "definitive failure");
  check(c.transition(failed.request, "Sending").ok, "explicit retry allowed");
  auto submitted = c.transition(sending.request, "Submitted");
  auto received = c.transition(submitted.request, "Received");
  check(received.ok && !received.request.hasAck, "receipt is not acceptance");
  check(!c.accept(received.request, "intruder", responder, "vehicle", 1700000002000.0).ok, "wrong responder rejected");
  check(!c.accept(prep.request, "responder-1", responder, "vehicle", 1700000002000.0).ok, "cannot accept unsent request");
  auto accepted = c.accept(received.request, "responder-1", responder, "vehicle", 1700000002000.0);
  check(accepted.ok && accepted.request.state == "Accepted", "acceptance explicit");
  check(accepted.request.ack.distanceKm > .6 && accepted.request.ack.distanceKm < .8, "haversine known sample distance");
  check(accepted.request.ack.etaMinutes == std::ceil(accepted.request.ack.distanceKm / kVehicleKmh * 60), "eta from named speed");
  auto walk = c.accept(received.request, "responder-1", responder, "walking", 1700000002000.0);
  check(walk.request.ack.etaMinutes > accepted.request.ack.etaMinutes, "walking is slower");
  check(c.accept(accepted.request, "responder-1", user, "walking", 1700000003000.0).request.ack.acceptedAt == accepted.request.ack.acceptedAt, "repeated acceptance preserves original snapshot");
  check(c.transition(accepted.request, "Received").request.state == "Accepted", "late receipt cannot reverse acceptance");
  check(!c.transition(accepted.request, "DefiniteFailure").ok, "accepted cannot become failed");
  check(c.acknowledge(submitted.request, accepted.request.ack).ok, "matching ack accepted even before receipt event");
  auto mismatch = accepted.request.ack; mismatch.requestId += "x";
  check(!c.acknowledge(submitted.request, mismatch).ok, "wrong request ack rejected");
  mismatch = accepted.request.ack; mismatch.responderId = "intruder";
  check(!c.acknowledge(submitted.request, mismatch).ok, "wrong actor ack rejected");
  auto missing = c.accept(received.request, "responder-1", Location{}, "vehicle", 1700000002000.0);
  check(missing.ok && missing.request.ack.etaMinutes == -1, "no location still accepts without eta");
  bad = responder; bad.lon = std::numeric_limits<double>::quiet_NaN();
  check(!c.accept(received.request, "responder-1", bad, "vehicle", 1700000002000.0).ok, "invalid responder location rejected");
  check(!c.accept(received.request, "responder-1", responder, "flight", 1700000002000.0).ok, "unknown mode rejected");
  auto same = c.accept(received.request, "responder-1", user, "vehicle", 1700000002000.0);
  check(same.ok && same.request.ack.etaMinutes == 0 && same.request.ack.distanceKm == 0, "zero distance eta zero");
  auto near = user; near.lat += .000001;
  auto shortTrip = c.accept(received.request, "responder-1", near, "walking", 1700000002000.0);
  check(shortTrip.ok && shortTrip.request.ack.etaMinutes == 1, "very short nonzero distance rounds up");
  auto antipode = user; antipode.lat = -user.lat; antipode.lon = user.lon - 180;
  check(std::isfinite(distanceKm(user, antipode)), "antipodal distance finite");
  auto forged = accepted.request; forged.ack.etaMinutes = 99999;
  check(!c.inspect(forged).ok, "tampered eta rejected");
  auto conflict = prep.request; conflict.location.lat += .01;
  check(!c.sameIntent(prep.request, conflict), "same ID different payload conflict");
  std::cout << "PASS: " << checks << " C++ checks\n";
}
