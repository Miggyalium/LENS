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
  mismatch = accepted.request.ack; mismatch.distanceKm = std::numeric_limits<double>::quiet_NaN();
  check(!c.acknowledge(submitted.request, mismatch).ok, "nonfinite acknowledgment distance rejected");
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
  for (auto invalid : {"", "a,a", "a,,b", "a,b,c,d,e", "a,b!"})
    check(!c.validCircle(invalid), "invalid circle");
  auto circle = c.createCircle("abcdefghijklmnopqrst", "sender", "a,b,c", user);
  check(circle.ok, "circle creation");
  check(!c.receive(circle.request,"a").ok, "early receipt rejected");
  auto submittedCircle = c.transition(c.transition(circle.request,"Sending").request,"Submitted").request;
  auto delivered = c.receive(submittedCircle,"b").request;
  check(c.memberState(delivered,"b") == "Received" && c.memberState(delivered,"a") == "Pending","individual receipts");
  check(!c.accept(delivered,"x",user,"walking",1).ok,"outsider rejected");
  auto first = c.accept(delivered,"b",user,"walking",1).request;
  check(!c.accept(first,"a",user,"walking",1).ok,"same-time second actor rejected");
  check(c.accept(first,"b",user,"walking",2).request.ack.acceptedAt == 1,"winning replay idempotent");
  check(c.memberState(c.receive(first,"a").request,"a") == "Already accepted","late receipt preserves winner");
  auto other = first.ack; other.responderId = "a";
  check(!c.acknowledge(first,other).ok,"conflicting member acknowledgment rejected");
  check(c.tick(delivered,"",0,100)=="a","nearest first");
  check(c.tick(delivered,"a",100,20099).empty(),"window not elapsed");
  check(c.tick(delivered,"a",100,20100)=="b","next at boundary");
  check(c.tick(first,"a,b",100,99999).empty(),"accepted stops clock");
  check(c.tick(delivered,"a,b,c",100,99999).empty(),"no duplicate recipient");
  check(!c.eligible(delivered,"a","b") && c.eligible(delivered,"a,b","a"),"notified eligibility");
  check(c.waitingLabel(delivered,"a,b,c")=="No one has accepted yet","all notified still pending");
  std::vector<RankedMember> ranking={{"missing",-1},{"z",1},{"far",3},{"a",1}};
  nearestFirst(ranking);
  check(ranking[0].id=="a" && ranking[1].id=="z" && ranking[2].id=="far" && ranking[3].id=="missing","nearest ties and missing");
  auto single=c.createCircle("abcdefghijklmnopqrst","sender","a",user);
  auto one=c.transition(c.transition(single.request,"Sending").request,"Submitted").request;
  check(c.tick(one,"",0,1)=="a" && c.tick(one,"a",1,99999).empty(),"one member waits");
  check(!c.acceptNotified(delivered,"a","b",user,"walking",1).ok,"unnotified cannot accept");
  check(c.circleChange("sender","a","x","a,b",true)=="INVALID_CIRCLE","registered responders only");
  Request idle;
  check(idle.state=="Idle" && c.tick(idle,"",0,1).empty(),"idle no tick action");
  check(c.waitingLabel(idle,"")=="Idle" && c.homeLabel(idle,"","sender","",0)=="Idle","idle has no incident label");
  check(!c.current(delivered,100,1800100) && c.current(delivered,100,101),"stale boundary");
  check(c.waitingLabel(circle.request,"a,b,c")=="Idle","unsent cannot exhaust circle");
  check(c.canCancel(one,"sender") && c.canCancel(c.receive(one,"a").request,"sender"),"sender can withdraw an open SOS");
  check(!c.canCancel(one,"a") && !c.canCancel(idle,"sender"),"only sender of active SOS can cancel");
  check(!c.canCancel(c.accept(one,"a",user,"walking",100).request,"sender"),"acceptance closes cancellation");
  check(!c.validEmergency("","") && !c.validEmergency("invalid",""),"SOS needs an emergency type");
  check(c.validEmergency("Others","") && c.validEmergency("Others","Trapped upstairs"),"optional other reason");
  check(c.validEmergency("Medical","") && !c.validEmergency("Medical","old note"),"standard category");
  auto taken=c.accept(one,"a",user,"walking",100).request;
  check(c.closeAction(taken,"sender")=="Responder is here" && c.closeAction(taken,"a")=="Response finished","both sides can close after acceptance");
  check(c.closeAction(taken,"b").empty() && c.closeAction(one,"sender").empty() && c.closeAction(idle,"sender").empty(),"only participants close accepted requests");
  auto done=c.close(taken,"sender");
  check(done.ok && done.request.state=="Resolved" && c.inspect(done.request).ok,"arrival resolves the request");
  check(c.close(taken,"a").ok && c.close(done.request,"a").ok,"responder completion and repeated close are safe");
  check(!c.close(one,"sender").ok && c.close(one,"sender").error=="NOT_ACCEPTED","open requests use Cancel instead");
  check(c.close(taken,"b").error=="UNAUTHORIZED_CLOSE","outsider cannot close");
  check(c.homeLabel(done.request,"a","sender","a",-1)=="Idle" && c.tick(done.request,"a",1,99999).empty() && !c.canCancel(done.request,"sender"),"resolved returns to idle");
  auto unacked=done.request; unacked.hasAck=false;
  check(!c.inspect(unacked).ok,"resolved requires an acceptance");
  check(c.validUsername("mara_01") && c.validUsername("lens.sender") && !c.validUsername("ab") && !c.validUsername("Mara") && !c.validUsername(".mara") && !c.validUsername("a b c"),"username rules");
  check(c.loginEmail("  Mara_01 ")=="mara_01@example.com","username maps to a private sign-in address");
  check(c.loginEmail("Lens.Sender@Example.com")=="lens.sender@example.com","email sign-in still works");
  check(c.loginEmail("").empty() && c.loginEmail("bad name").empty() && c.loginEmail("a@b").empty() && c.loginEmail("a@@b.com").empty(),"invalid sign-in rejected");
  std::cout << "PASS: " << checks << " C++ checks\n";
}
