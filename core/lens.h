#pragma once
#include <string>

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
  std::string id, senderId, responderId, state;
  Location location;
  bool hasAck = false;
  Ack ack;
};
struct Result {
  bool ok = false;
  std::string error;
  Request request;
};
class Core {
 public:
  Result create(const std::string& entropy, const std::string& sender,
                const std::string& responder, const Location& location) const;
  Result transition(const Request& request, const std::string& event) const;
  Result accept(const Request& request, const std::string& actor,
                const Location& responderLocation, const std::string& mode,
                double acceptedAt) const;
  Result acknowledge(const Request& request, const Ack& ack) const;
  Result inspect(const Request& request) const;
  bool sameIntent(const Request& a, const Request& b) const;
};
bool validLocation(const Location& location);
double distanceKm(const Location& a, const Location& b);
}
