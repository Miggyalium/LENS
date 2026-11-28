#include "lens.h"
#include <algorithm>
#include <cmath>
#include <cctype>

namespace lens {
namespace {
bool identifier(const std::string& s, std::size_t min = 1) {
  return s.size() >= min && s.size() <= 96 &&
    std::all_of(s.begin(), s.end(), [](unsigned char c) { return std::isalnum(c) || c == '-'; });
}
Result fail(const std::string& error, const Request& r = {}) { return {false, error, r}; }
Result success(const Request& r) { return {true, "", r}; }
bool sameLocation(const Location& a, const Location& b) {
  return a.available == b.available && a.lat == b.lat && a.lon == b.lon &&
    a.capturedAt == b.capturedAt && a.accuracy == b.accuracy && a.source == b.source;
}
bool stateValid(const std::string& s) {
  return s == "Preparing" || s == "Sending" || s == "Submitted" || s == "Received" ||
    s == "Accepted" || s == "Failed to send" || s == "Delivery not confirmed";
}
double speed(const std::string& mode) {
  return mode == "walking" ? kWalkingKmh : mode == "vehicle" ? kVehicleKmh : 0;
}
bool baseValid(const Request& r) {
  return identifier(r.id, 20) && r.id.rfind("LENS-", 0) == 0 && identifier(r.senderId) &&
    identifier(r.responderId) && r.senderId != r.responderId && validLocation(r.location) && stateValid(r.state);
}
}
bool validLocation(const Location& l) {
  return l.available && std::isfinite(l.lat) && std::isfinite(l.lon) &&
    l.lat >= -90 && l.lat <= 90 && l.lon >= -180 && l.lon <= 180 &&
    std::isfinite(l.capturedAt) && l.capturedAt > 0 && std::isfinite(l.accuracy) &&
    (l.accuracy == -1 || l.accuracy >= 0) && (l.source == "sample" || l.source == "live");
}
double distanceKm(const Location& a, const Location& b) {
  if (!validLocation(a) || !validLocation(b)) return -1;
  constexpr double radians = 3.14159265358979323846 / 180.0;
  const double dlat = (b.lat - a.lat) * radians, dlon = (b.lon - a.lon) * radians;
  double h = std::pow(std::sin(dlat / 2), 2) + std::cos(a.lat * radians) *
    std::cos(b.lat * radians) * std::pow(std::sin(dlon / 2), 2);
  return 6371.0088 * 2 * std::asin(std::sqrt(std::clamp(h, 0.0, 1.0)));
}
Result Core::create(const std::string& entropy, const std::string& sender,
                    const std::string& responder, const Location& loc) const {
  if (!identifier(entropy, 20) || !identifier(sender) || !identifier(responder) || sender == responder)
    return fail("INVALID_FIELDS");
  if (!validLocation(loc)) return fail("INVALID_LOCATION");
  // Browser/Node crypto supplies high-entropy seed; C++ owns incident ID construction.
  Request r; r.id = "LENS-" + entropy; r.senderId = sender; r.responderId = responder;
  r.location = loc; r.state = "Preparing";
  return success(r);
}
Result Core::inspect(const Request& r) const {
  if (!baseValid(r)) return fail("INVALID_REQUEST", r);
  if ((r.state == "Accepted") != r.hasAck) return fail("INVALID_ACK_STATE", r);
  if (r.hasAck) {
    const auto& a = r.ack;
    if (a.requestId != r.id || a.responderId != r.responderId || !std::isfinite(a.acceptedAt) ||
        a.acceptedAt <= 0 || speed(a.mode) == 0 || a.speedKmh != speed(a.mode)) return fail("INVALID_ACK", r);
    double km = -1, eta = -1;
    if (a.location.available) {
      if (!validLocation(a.location)) return fail("INVALID_LOCATION", r);
      km = distanceKm(r.location, a.location);
      eta = std::ceil(km / speed(a.mode) * 60);
    }
    if (!std::isfinite(a.distanceKm) || !std::isfinite(a.etaMinutes) ||
        std::abs(a.distanceKm - km) > 1e-8 || a.etaMinutes != eta) return fail("INVALID_ESTIMATE", r);
  }
  return success(r);
}
Result Core::transition(const Request& input, const std::string& event) const {
  auto valid = inspect(input); if (!valid.ok) return valid;
  Request r = input;
  if (event == r.state || (r.state == "Accepted" && (event == "Received" || event == "Submitted"))) return success(r);
  const auto& s = r.state;
  if (event == "Sending" && (s == "Preparing" || s == "Failed to send" || s == "Delivery not confirmed")) r.state = "Sending";
  else if (event == "Submitted" && (s == "Sending" || s == "Delivery not confirmed")) r.state = "Submitted";
  else if (event == "Received" && (s == "Submitted" || s == "Delivery not confirmed")) r.state = "Received";
  else if (event == "Timeout" && (s == "Sending" || s == "Submitted")) r.state = "Delivery not confirmed";
  else if (event == "DefiniteFailure" && s == "Sending") r.state = "Failed to send";
  else return fail("INVALID_TRANSITION", r);
  return success(r);
}
Result Core::accept(const Request& input, const std::string& actor, const Location& loc,
                    const std::string& mode, double time) const {
  auto valid = inspect(input); if (!valid.ok) return valid;
  if (actor != input.responderId) return fail("UNAUTHORIZED_RESPONDER", input);
  if (input.hasAck) return success(input);
  if (input.state != "Received" && input.state != "Submitted" && input.state != "Delivery not confirmed")
    return fail("INVALID_TRANSITION", input);
  if (!std::isfinite(time) || time <= 0 || !speed(mode)) return fail("INVALID_FIELDS", input);
  if (loc.available && !validLocation(loc)) return fail("INVALID_LOCATION", input);
  Request r = input;
  r.state = "Accepted"; r.hasAck = true;
  r.ack.requestId = r.id; r.ack.responderId = actor; r.ack.mode = mode;
  r.ack.location = loc.available ? loc : Location{};
  r.ack.acceptedAt = time; r.ack.speedKmh = speed(mode);
  if (loc.available) {
    r.ack.distanceKm = distanceKm(r.location, loc);
    r.ack.etaMinutes = std::ceil(r.ack.distanceKm / speed(mode) * 60);
  }
  return success(r);
}
Result Core::acknowledge(const Request& r, const Ack& a) const {
  auto valid = inspect(r); if (!valid.ok) return valid;
  if (a.requestId != r.id) return fail("ACK_REQUEST_MISMATCH", r);
  if (a.responderId != r.responderId) return fail("UNAUTHORIZED_RESPONDER", r);
  if (r.hasAck) return success(r);
  auto result = accept(r, a.responderId, a.location, a.mode, a.acceptedAt);
  if (result.ok && (result.request.ack.speedKmh != a.speedKmh ||
      result.request.ack.etaMinutes != a.etaMinutes || std::abs(result.request.ack.distanceKm - a.distanceKm) > 1e-8))
    return fail("INVALID_ESTIMATE", r);
  return result;
}
bool Core::sameIntent(const Request& a, const Request& b) const {
  return a.id == b.id && a.senderId == b.senderId && a.responderId == b.responderId && sameLocation(a.location, b.location);
}
}
