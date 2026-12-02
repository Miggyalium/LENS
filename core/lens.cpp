#include "lens.h"
#include <algorithm>
#include <vector>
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
    s == "Accepted" || s == "Resolved" || s == "Failed to send" || s == "Delivery not confirmed";
}
double speed(const std::string& mode) {
  return mode == "walking" ? kWalkingKmh : mode == "vehicle" ? kVehicleKmh : 0;
}
std::vector<std::string> members(const std::string& list) {
  std::vector<std::string> result;
  size_t start = 0;
  for (;;) {
    const auto end = list.find(',', start);
    result.push_back(list.substr(start, end - start));
    if (end == std::string::npos) return result;
    start = end + 1;
  }
}
int memberIndex(const Request& r, const std::string& actor) {
  const auto ids = members(r.circle.empty() ? r.responderId : r.circle);
  const auto it = std::find(ids.begin(), ids.end(), actor);
  return it == ids.end() ? -1 : static_cast<int>(it - ids.begin());
}
bool baseValid(const Request& r) {
  return identifier(r.id, 20) && r.id.rfind("LENS-", 0) == 0 && identifier(r.senderId) &&
    identifier(r.responderId) && r.senderId != r.responderId && validLocation(r.location) && stateValid(r.state);
}
}
void nearestFirst(std::vector<RankedMember>& entries) {
  std::sort(entries.begin(),entries.end(),[](const RankedMember& a,const RankedMember& b){
    if ((a.km<0)!=(b.km<0)) return b.km<0;
    return a.km==b.km ? a.id<b.id : a.km<b.km;
  });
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
bool Core::validCircle(const std::string& list) const {
  const auto ids = members(list);
  if (ids.size() > 4) return false;
  for (auto it = ids.begin(); it != ids.end(); ++it)
    if (!identifier(*it) || std::find(ids.begin(), it, *it) != it) return false;
  return true;
}
bool Core::registration(const std::string& name,const std::string& role) const {
  return name.find_first_not_of(" \t\n\r") != std::string::npos && name.size() <= 48 && (role=="user" || role=="responder");
}
bool Core::eligible(const Request& r,const std::string& notified,const std::string& actor) const {
  const auto ids=members(notified);
  return memberIndex(r,actor)>=0 && std::find(ids.begin(),ids.end(),actor)!=ids.end();
}
std::string Core::avatarState(const Request& r,const std::string& notified,const std::string& actor,const std::string& winner) const {
  if(actor==winner) return "Accepted";
  if(eligible(r,notified,actor)) return "Notified";
  const auto order=members(r.circle);
  const size_t count=notified.empty()?0:members(notified).size();
  return winner.empty() && count<order.size() && actor==order[count] ? "Next":"Waiting";
}
bool Core::current(const Request& r,double created,double now) const {
  constexpr double activeWindowMs = 30 * 60 * 1000;
  return inspect(r).ok && created > 0 && now >= created-60000 && now-created < activeWindowMs;
}
std::string Core::homeLabel(const Request& r,const std::string& notified,const std::string& viewer,const std::string& winner,double sinceAlert) const {
  if(!inspect(r).ok || (r.state!="Submitted" && r.state!="Received" && r.state!="Accepted")) return "Idle";
  if(!winner.empty()) return viewer==r.senderId || viewer==winner ? "Responder accepted":"Already accepted";
  if(viewer!=r.senderId) return "Incoming SOS";
  if(sinceAlert>=0 && sinceAlert<1500)
    return notified.find(',')==std::string::npos ? "Signal sent":"Alerting next responder";
  return waitingLabel(r,notified);
}
std::string Core::waitingLabel(const Request& r,const std::string& notified) const {
  if(!inspect(r).ok || (r.state!="Submitted" && r.state!="Received" && r.state!="Accepted")) return "Idle";
  if(r.hasAck) return "Responder accepted";
  if(notified.empty()) return "Signal sent";
  return notified==r.circle ? "No one has accepted yet" : "Waiting for responders";
}
std::string Core::tick(const Request& r,const std::string& notified,double last,double now) const {
  if(!inspect(r).ok || r.hasAck || (r.state!="Received" && r.state!="Submitted") || !std::isfinite(now)) return {};
  const auto order=members(r.circle);
  if(notified.empty()) return order.front();
  const auto sent=members(notified);
  if(sent.size()>=order.size() || !std::equal(sent.begin(),sent.end(),order.begin()) ||
     !std::isfinite(last) || now-last<kEscalationWindowMs) return {};
  return order[sent.size()];
}
std::string Core::circleChange(const std::string& owner,const std::string& list,const std::string& actor,const std::string& registered,bool add) const {
  const auto known=members(registered);
  if (add) {
    if(std::find(known.begin(),known.end(),actor)==known.end() || !canAdd(owner,list,actor)) return "INVALID_CIRCLE";
    return list.empty()?actor:list+","+actor;
  }
  const auto ids=members(list);
  if(std::find(ids.begin(),ids.end(),actor)==ids.end()) return "INVALID_CIRCLE";
  std::string result;
  for(const auto& id:ids) if(id!=actor){if(!result.empty()) result+=",";result+=id;}
  return result;
}
Result Core::acceptNotified(const Request& r,const std::string& notified,const std::string& actor,const Location& location,const std::string& mode,double now) const {
  if(!eligible(r,notified,actor)) return fail("UNAUTHORIZED_RESPONDER",r);
  return accept(r,actor,location,mode,now);
}
bool Core::canAdd(const std::string& owner, const std::string& list, const std::string& member) const {
  if (!identifier(owner) || member == owner) return false;
  const auto combined = list.empty() ? member : list + "," + member;
  const auto ids = members(combined);
  return validCircle(combined) && std::find(ids.begin(),ids.end(),owner) == ids.end();
}
Result Core::createCircle(const std::string& entropy, const std::string& sender,
                          const std::string& list, const Location& loc) const {
  if (!validCircle(list)) return fail("INVALID_CIRCLE");
  auto result = create(entropy, sender, members(list).front(), loc);
  if (!result.ok) return result;
  result.request.circle = list;
  return inspect(result.request);
}
std::string Core::memberState(const Request& r, const std::string& actor) const {
  const int index = memberIndex(r, actor);
  if (index < 0 || index >= 4) return "Unauthorized";
  if (r.hasAck) return r.ack.responderId == actor ? "Accepted" : "Already accepted";
  return r.receipts & (1u << index) ? "Received" : "Pending";
}
Result Core::receive(const Request& input, const std::string& actor) const {
  const int index = memberIndex(input, actor);
  if (index < 0 || index >= 4) return fail("UNAUTHORIZED_RESPONDER", input);
  auto result = transition(input, "Received");
  if (result.ok) result.request.receipts |= 1u << index;
  return result;
}
Result Core::inspect(const Request& r) const {
  if (!r.circle.empty()) {
    const auto ids = members(r.circle);
    if (!validCircle(r.circle) || ids.front() != r.responderId ||
        std::find(ids.begin(), ids.end(), r.senderId) != ids.end() ||
        r.receipts >= (1u << ids.size())) return fail("INVALID_CIRCLE", r);
  }
  if (!baseValid(r)) return fail("INVALID_REQUEST", r);
  if ((r.state == "Accepted" || r.state == "Resolved") != r.hasAck) return fail("INVALID_ACK_STATE", r);
  if (r.hasAck) {
    const auto& a = r.ack;
    if (a.requestId != r.id || memberIndex(r, a.responderId) < 0 || !std::isfinite(a.acceptedAt) ||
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
bool Core::validEmergency(const std::string& category, const std::string& note) const {
  if (category == "Others") return note.size() <= 640;
  return note.empty() && (category == "Medical" || category == "Fire" ||
    category == "Natural disaster" || category == "Accident" ||
    category == "Violence" || category == "Rescue");
}

bool Core::canCancel(const Request& request, const std::string& actor) const {
  return actor == request.senderId && (request.state == "Submitted" || request.state == "Received") && inspect(request).ok;
}

std::string Core::closeAction(const Request& r, const std::string& actor) const {
  if (!r.hasAck || (r.state != "Accepted" && r.state != "Resolved") || !inspect(r).ok) return {};
  if (actor == r.senderId) return "Responder is here";
  if (actor == r.ack.responderId) return "Response finished";
  return {};
}
Result Core::close(const Request& r, const std::string& actor) const {
  if (closeAction(r, actor).empty()) return fail(r.hasAck ? "UNAUTHORIZED_CLOSE" : "NOT_ACCEPTED", r);
  Request closed = r; closed.state = "Resolved";
  return success(closed);
}
bool Core::canShare(const Request& r, const std::string& actor) const {
  return r.state == "Accepted" && r.hasAck && r.ack.responderId == actor && inspect(r).ok;
}
bool Core::shareDue(const Request& r, const std::string& actor, double lastSent, double now) const {
  return canShare(r, actor) && std::isfinite(now) && (lastSent <= 0 || !std::isfinite(lastSent) || now - lastSent >= kLiveShareMs);
}
bool Core::liveFresh(double capturedAt, double now) const {
  return std::isfinite(capturedAt) && std::isfinite(now) && capturedAt > 0 && now - capturedAt < kLiveStaleMs && capturedAt - now < 60000;
}
bool Core::rerouteNeeded(const Location& from, const Location& now, double routedAt, double time) const {
  if (!validLocation(now)) return false;
  if (!validLocation(from) || !std::isfinite(routedAt) || routedAt <= 0) return true;
  return distanceKm(from, now) >= kRerouteKm || time - routedAt >= kRerouteMs;
}
double Core::remainingKm(const Request& r, const Location& from, double roadKm) const {
  if (!validLocation(from) || !validLocation(r.location)) return -1;
  return std::isfinite(roadKm) && roadKm >= 0 && roadKm < 20000 ? roadKm : distanceKm(r.location, from);
}
// Road routes give distance and the router's travel time. The router time is used only when
// its implied speed is believable for the travel mode; otherwise the assumed speed applies.
double Core::travelMinutes(const Request& r, const Location& from, const std::string& mode,
                           double roadKm, double routerMinutes) const {
  const double kmh = speed(mode);
  const double km = remainingKm(r, from, roadKm);
  if (!kmh || km < 0) return -1;
  if (km == 0) return 0;
  const bool road = std::isfinite(roadKm) && roadKm >= 0 && roadKm == km;
  if (road && std::isfinite(routerMinutes) && routerMinutes > 0) {
    const double implied = km / (routerMinutes / 60);
    const double low = mode == "walking" ? 1 : 3, high = mode == "walking" ? 10 : 130;
    if (implied >= low && implied <= high) return std::ceil(routerMinutes);
  }
  return std::ceil(km / kmh * 60);
}
bool Core::validUsername(const std::string& name) const {
  return name.size() >= 3 && name.size() <= 24 && std::isalnum(static_cast<unsigned char>(name.front())) &&
    std::all_of(name.begin(), name.end(), [](unsigned char c) {
      return std::islower(c) || std::isdigit(c) || c == '.' || c == '_' || c == '-';
    });
}
std::string Core::loginEmail(const std::string& raw) const {
  const auto first = raw.find_first_not_of(" \t\r\n"), last = raw.find_last_not_of(" \t\r\n");
  if (first == std::string::npos) return {};
  std::string input = raw.substr(first, last - first + 1);
  std::transform(input.begin(), input.end(), input.begin(), [](unsigned char c) { return std::tolower(c); });
  const auto at = input.find('@');
  if (at == std::string::npos) return validUsername(input) ? input + "@" + kUsernameDomain : std::string{};
  // Existing email accounts keep working.
  const bool shaped = at > 0 && at == input.rfind('@') && input.find('.', at) != std::string::npos &&
    input.back() != '.' && input.size() <= 254 && input.find_first_of(" \t,;") == std::string::npos;
  return shaped ? input : std::string{};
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
  if (memberIndex(input, actor) < 0) return fail("UNAUTHORIZED_RESPONDER", input);
  if (input.hasAck) return input.ack.responderId == actor ? success(input) : fail("ALREADY_ACCEPTED", input);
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
  if (memberIndex(r, a.responderId) < 0) return fail("UNAUTHORIZED_RESPONDER", r);
  Request candidate = r; candidate.state = "Accepted"; candidate.hasAck = true; candidate.ack = a;
  auto validAck = inspect(candidate); if (!validAck.ok) return fail(validAck.error, r);
  if (r.hasAck) return r.ack.responderId == a.responderId ? success(r) : fail("ACK_MEMBER_MISMATCH", r);
  return accept(r, a.responderId, a.location, a.mode, a.acceptedAt);
}
bool Core::sameIntent(const Request& a, const Request& b) const {
  return a.circle == b.circle && a.id == b.id && a.senderId == b.senderId && a.responderId == b.responderId && sameLocation(a.location, b.location);
}
}
