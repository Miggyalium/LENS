#pragma once
#include <string>
#include <vector>

namespace lens {
inline constexpr double kWalkingKmh = 5.0;
inline constexpr double kVehicleKmh = 30.0;
struct Location {
  bool available = false;
  double lat = 0, lon = 0, capturedAt = 0, accuracy = -1;
  std::string source = "unavailable";
};
struct Ack {
  std::string requestId, responderId, mode;
  Location location;
  double acceptedAt = 0, distanceKm = -1, etaMinutes = -1, speedKmh = 0;
};
struct Request {
  std::string id, senderId, responderId, state = "Idle";
  std::string circle; // Ordered comma-separated identifiers; commas are invalid in member IDs.
  unsigned receipts = 0;
  Location location;
  bool hasAck = false;
  Ack ack;
};
struct Result {
  bool ok = false;
  std::string error;
  Request request;
};
inline constexpr double kEscalationWindowMs = 20000;
// Live tracking after acceptance: share every 5 s, treat a fix older than 60 s as stale,
// and ask the road router again only after 50 m of movement or 30 s.
inline constexpr double kLiveShareMs = 5000;
inline constexpr double kLiveStaleMs = 60000;
inline constexpr double kRerouteKm = 0.05;
inline constexpr double kRerouteMs = 30000;
// Usernames sign in through a synthetic Supabase Auth address that never receives mail.
inline constexpr const char* kUsernameDomain = "example.com";
class Core {
 public:
  Result create(const std::string& entropy, const std::string& sender,
                const std::string& responder, const Location& location) const;
  Result createCircle(const std::string& entropy, const std::string& sender, const std::string& members, const Location& location) const;
  bool validCircle(const std::string& members) const;
  bool current(const Request&, double created, double now) const;
  std::string tick(const Request&, const std::string& notified, double last, double now) const;
  std::string avatarState(const Request&,const std::string& notified,const std::string& actor,const std::string& winner) const;
  std::string homeLabel(const Request&,const std::string& notified,const std::string& viewer,const std::string& winner,double sinceAlert) const;
  std::string waitingLabel(const Request&,const std::string& notified) const;
  bool eligible(const Request&,const std::string& notified,const std::string& actor) const;
  bool registration(const std::string& name,const std::string& role) const;
  std::string circleChange(const std::string& owner,const std::string& list,const std::string& actor,const std::string& registered,bool add) const;
  Result acceptNotified(const Request& r,const std::string& notified,const std::string& actor,const Location& location,const std::string& mode,double now) const;
  bool canAdd(const std::string& owner, const std::string& list, const std::string& member) const;
  Result receive(const Request& request, const std::string& actor) const;
  std::string memberState(const Request& request, const std::string& actor) const;
  bool validEmergency(const std::string& category, const std::string& note) const;
  bool canCancel(const Request& request, const std::string& actor) const;
  // After acceptance the sender confirms arrival and the accepting responder confirms completion.
  std::string closeAction(const Request& request, const std::string& actor) const;
  Result close(const Request& request, const std::string& actor) const;
  bool validUsername(const std::string& name) const;
  bool canShare(const Request& request, const std::string& actor) const;
  bool shareDue(const Request& request, const std::string& actor, double lastSent, double now) const;
  bool liveFresh(double capturedAt, double now) const;
  bool rerouteNeeded(const Location& routedFrom, const Location& now, double routedAt, double time) const;
  double remainingKm(const Request& request, const Location& from, double roadKm) const;
  double travelMinutes(const Request& request, const Location& from, const std::string& mode, double roadKm, double routerMinutes) const;
  std::string loginEmail(const std::string& input) const;
  Result transition(const Request& request, const std::string& event) const;
  Result accept(const Request& request, const std::string& actor,
                const Location& responderLocation, const std::string& mode,
                double acceptedAt) const;
  Result acknowledge(const Request& request, const Ack& ack) const;
  Result inspect(const Request& request) const;
  bool sameIntent(const Request& a, const Request& b) const;
};
struct RankedMember { std::string id; double km; };
void nearestFirst(std::vector<RankedMember>& members);
bool validLocation(const Location& location);
double distanceKm(const Location& a, const Location& b);
}
