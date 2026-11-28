#include "lens.h"
#include <algorithm>
#include <vector>
#include <emscripten/bind.h>
using namespace emscripten;
using namespace lens;
// Directory rows contain only rounded positions. Unknown positions sort last.
val ranked(const Location& origin, val rows) {
  struct Entry { std::string id; double km; };
  std::vector<Entry> entries;
  for (unsigned i=0; i<rows["length"].as<unsigned>(); ++i) {
    auto row=rows[i]; Location point=origin;
    point.available=!row["lat"].isNull() && !row["lon"].isNull();
    if (point.available) { point.lat=row["lat"].as<double>(); point.lon=row["lon"].as<double>(); }
    entries.push_back({row["id"].as<std::string>(),distanceKm(origin,point)});
  }
  std::sort(entries.begin(),entries.end(),[](const Entry& a,const Entry& b){
    if ((a.km<0)!=(b.km<0)) return b.km<0;
    return a.km==b.km ? a.id<b.id : a.km<b.km;
  });
  val result=val::array();
  for (const auto& entry:entries) { val item=val::object(); item.set("id",entry.id);item.set("km",entry.km);result.call<void>("push",item); }
  return result;
}
EMSCRIPTEN_BINDINGS(lens_core) {
  value_object<Location>("Location").field("available", &Location::available)
    .field("lat", &Location::lat).field("lon", &Location::lon)
    .field("capturedAt", &Location::capturedAt).field("accuracy", &Location::accuracy).field("source", &Location::source);
  value_object<Ack>("Ack").field("requestId", &Ack::requestId).field("responderId", &Ack::responderId)
    .field("mode", &Ack::mode).field("location", &Ack::location).field("acceptedAt", &Ack::acceptedAt)
    .field("distanceKm", &Ack::distanceKm).field("etaMinutes", &Ack::etaMinutes).field("speedKmh", &Ack::speedKmh);
  value_object<Request>("Request").field("id", &Request::id).field("senderId", &Request::senderId)
    .field("responderId", &Request::responderId).field("state", &Request::state)
    .field("circle", &Request::circle).field("receipts", &Request::receipts)
    .field("location", &Request::location).field("hasAck", &Request::hasAck).field("ack", &Request::ack);
  value_object<Result>("Result").field("ok", &Result::ok).field("error", &Result::error).field("request", &Result::request);
  emscripten::function("rankDirectory", &ranked);
  class_<Core>("Core").constructor<>().function("create", &Core::create)
    .function("createCircle", &Core::createCircle).function("canAdd",&Core::canAdd).function("validCircle", &Core::validCircle)
    .function("memberState", &Core::memberState).function("receive", &Core::receive)
    .function("transition", &Core::transition).function("accept", &Core::accept)
    .function("acknowledge", &Core::acknowledge).function("inspect", &Core::inspect).function("sameIntent", &Core::sameIntent);
}
