#include "lens.h"
#include <emscripten/bind.h>
using namespace emscripten;
using namespace lens;
EMSCRIPTEN_BINDINGS(lens_core) {
  value_object<Location>("Location").field("available", &Location::available)
    .field("lat", &Location::lat).field("lon", &Location::lon)
    .field("capturedAt", &Location::capturedAt).field("accuracy", &Location::accuracy).field("source", &Location::source);
  value_object<Ack>("Ack").field("requestId", &Ack::requestId).field("responderId", &Ack::responderId)
    .field("mode", &Ack::mode).field("location", &Ack::location).field("acceptedAt", &Ack::acceptedAt)
    .field("distanceKm", &Ack::distanceKm).field("etaMinutes", &Ack::etaMinutes).field("speedKmh", &Ack::speedKmh);
  value_object<Request>("Request").field("id", &Request::id).field("senderId", &Request::senderId)
    .field("responderId", &Request::responderId).field("state", &Request::state)
    .field("location", &Request::location).field("hasAck", &Request::hasAck).field("ack", &Request::ack);
  value_object<Result>("Result").field("ok", &Result::ok).field("error", &Result::error).field("request", &Result::request);
  class_<Core>("Core").constructor<>().function("create", &Core::create)
    .function("transition", &Core::transition).function("accept", &Core::accept)
    .function("acknowledge", &Core::acknowledge).function("inspect", &Core::inspect).function("sameIntent", &Core::sameIntent);
}
