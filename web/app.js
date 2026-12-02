import {createClient} from '@supabase/supabase-js';
import {TIPS,CATEGORIES} from './tips.js';
import {createMap,fetchRoute} from './live-map.js';

const db=createClient(LENS_URL,LENS_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);
const empty=()=>({available:false,lat:0,lon:0,capturedAt:0,accuracy:-1,source:'unavailable'});
const sample=(responder=false)=>({available:true,lat:responder?10.7794:10.7764,lon:responder?122.5489:122.5436,capturedAt:Date.now(),accuracy:-1,source:'sample'});
let timer;
let initiated="",restoring=true;
let sending=false,lastEvent=0,checking=false;
let core,profile,page='home',signup=false,busy=false,channel,live=false,revision=0;
let closedHere=false;
// Live tracking state: own fix (responder), shared fix (sender), route and map.
let liveFix=null,liveRow=null,lastShared=0,watchId=null,shareTimer=null,liveMap=null,liveFor='',route={from:null,at:0,km:-1,min:-1,coords:null,pending:false};
let recentAlert=0,guideCategory='Medical',lastSeen=null,warm=null,warming=null,incomingId='';
let notified=[];
let people=[],circle=[],request=null,row=null, directoryOrigin=sample(),tutorial=false;
const byId=id=>people.find(p=>p.id===id);
const responder=()=>profile?.role==='responder';
const notify=message=>{ $('notice').textContent=message; $('notice').hidden=!message; };
function checked(result){if(result.error)throw result.error;return result.data;}
async function action(fn){
 if(busy)return;busy=true;notify('');render();
 try{await fn();}catch(e){notify(e.message||String(e));$('error-detail').textContent=e.message||String(e);}
 finally{sending=false;busy=false;render();}
}
function navigate(next){page=next;notify('');render();if(profile) refresh().catch(e=>notify(e.message));}
function addRow(parent,person,detail,button,onClick){
 const el=document.createElement('div');el.className='member';
 const avatar=document.createElement('b');avatar.className='avatar';avatar.textContent=person.display_name.split(/\s+/).map(n=>n[0]).slice(0,2).join('');
 const small=document.createElement('small');small.textContent=detail;
 el.append(avatar,document.createTextNode(person.display_name),small);
 if(button){const b=document.createElement('button');b.textContent=button;b.disabled=busy;b.onclick=()=>action(onClick);el.append(b);}
 parent.append(el);
}
function render(){
 $('boot').hidden=!restoring;
 $('tutorial').hidden=restoring||!tutorial;$('login').hidden=restoring||tutorial||!!profile;
 const signed=!!profile&&!tutorial;
 document.querySelector('nav').hidden=!signed;
 for(const [name,id] of [['home','home-shell'],['circle','circle-page'],['guide','guide-page']]) $(id).hidden=!signed||page!==name;
 if(!signed)return;
 $('home-label').textContent=responder()?'Requests':'Home';
 for(const [name,id] of [['home','home'],['circle','circle-nav'],['guide','guide-nav']]) $(id).setAttribute('aria-current',page===name?'page':'false');
 $('guide-label').textContent=responder()?'Rescue guide':'Tips';
 const won=!!row?.accepted_by, other=won&&responder()&&row.accepted_by!==profile.id;
 const waiting=responder()&&!request;
 const coreLabel=request?core.engine.homeLabel(request,notified.join(','),profile.id,row.accepted_by||'',recentAlert?performance.now()-recentAlert:-1):'';
 const status=sending?'Sending…':won?coreLabel+' · '+(byId(row.accepted_by)?.display_name||'Demo responder'):coreLabel||(waiting?'Waiting for SOS':'');
 if($('message').textContent!==status)$('message').textContent=status;
 $('focus').dataset.requestId=request?.id||'';$('focus').dataset.role=responder()?'responder':'user';
 $('focus').dataset.phase=won?'accepted':sending?'sending':request?(responder()?'incoming':coreLabel==='Alerting next responder'?'escalating':'waiting'):'ready';
 $('emblem').hidden=!status;$('emblem').querySelector('use').setAttribute('href',won?'#i-check':'#i-signal');
 $('loading-mark').hidden=true;$('retry').hidden=true;
 const activeSignal=!responder()&&!won&&(sending||!!request);
 $('emergencies').hidden=!!request||responder()||sending;
 $('signal-copy').hidden=!activeSignal&&!(responder()&&row?.payload?.category&&!won);
 const closing=request?core.engine.closeAction(request,profile.id):'';
 $('signal-copy').hidden=$('signal-copy').hidden&&!closing;
 $('signal-copy').textContent=activeSignal?(sending?'Please stand by while your SOS is being sent.':'Waiting for help, hold on. Your circle sees your location as each member is notified.'):closing&&!responder()?'Keep following the tips until your responder reaches you.':[row?.payload?.category,row?.payload?.reason].filter(Boolean).join(' · ');
 $('radar-count').textContent=notified.length?String(notified.length):'';
 const orbit=$('orbit-members');
 const names=notified.map(id=>byId(id)?.display_name||'Responder');
 if(orbit.dataset.names!==JSON.stringify(names)){
   orbit.dataset.names=JSON.stringify(names);orbit.replaceChildren();
   for(const name of names){const item=document.createElement('b');const initial=document.createElement('i');initial.textContent=name.slice(0,1);item.append(initial,document.createTextNode(name));orbit.append(item);}
 }
 $('intro').hidden=!!request||responder()||sending;$('sos').hidden=!!request||responder()||sending;$('sos').disabled=busy||!core;
 $('cancel-sos').hidden=!request||won||!core.engine.canCancel(request,profile.id);
 $('cancel-sos').disabled=busy;
 $('close-sos').hidden=!closing;$('close-sos').disabled=busy;$('close-label').textContent=closing;
 $('standby').hidden=!waiting;
 renderTips();
 $('accept').hidden=!request||!responder()||won;$('accept').disabled=busy||!core;
 $('location-strip').textContent=$('location-mode').value==='sample'?'⌖ Sample location':'⌖ Device location';
 const showMap=!!request&&(won?request.hasAck:responder());
 $('position').hidden=!showMap;
 if(showMap){
  $('coordinates').textContent=(request.location.source==='sample'?'Sample · ':'')+'Help needed at '+request.location.lat.toFixed(5)+', '+request.location.lon.toFixed(5);
  $('position-label').textContent=won?'Live route':'Sender location';
 }
 updateLive();
 const loc=won?(responderPoint()||request?.ack?.location):null;
 $('loc-status').textContent=won&&request?.hasAck&&!loc?.available?'Location off':'';
 $('role').textContent=profile.display_name;$('connection').textContent=live?'Live updates':'Checking updates';
 $('reset').hidden=responder();$('travel-control').hidden=!responder();
 $('location-mode').querySelector('[value="unavailable"]').hidden=!responder();
 $('circle-shortcut').hidden=responder();$('circle-nav').hidden=responder();
 if(page==='guide')renderGuide();
 $('circle-count').textContent=circle.length+' of 4 members';$('avatars').replaceChildren();
 for(const id of (request?.circle.split(',')||circle)){const badge=document.createElement('b');badge.className='avatar';badge.dataset.state=request?core.engine.avatarState(request,notified.join(','),id,row.accepted_by||''):'Ready';badge.title=badge.dataset.state;badge.setAttribute('aria-label',(byId(id)?.display_name||id)+' '+badge.dataset.state);badge.textContent=byId(id)?.display_name[0]||'•';$('avatars').append(badge);}
 if(page==='circle'&&core){
  $('member-list').replaceChildren();$('suggestions').replaceChildren();
  for(const id of circle){const p=byId(id);if(p)addRow($('member-list'),p,'','Remove',()=>editCircle(id,false));}
  $('rank-origin').textContent=directoryOrigin.source==='sample'?'Approximate distance from demo location':'Approximate distance from last SOS';
  const ranked=core.module.rankDirectory(directoryOrigin,people);
  for(const {id,km} of ranked){const p=byId(id);if(circle.includes(id)||!p.display_name.toLowerCase().includes($('search').value.toLowerCase()))continue;
   addRow($('suggestions'),p,km<0?'Location unknown':'~'+Math.round(km)+' km','Add',()=>editCircle(id,true));}
 }
 $('core-proof').textContent=core?Object.entries(core.counts).map(([k,v])=>k+' '+v).join(' · '):'Core unavailable';
}
function steps(list,items){
 if(list.dataset.items===items.join('|'))return;
 list.dataset.items=items.join('|');list.replaceChildren(...items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
}
// Tips follow the category chosen before sending: first aid for the sender, on-scene steps for the responder.
function renderTips(){
 const category=TIPS[row?.payload?.category]?row.payload.category:'Others';
 const show=!!request&&(!responder()||!!row?.payload?.category);
 $('wait-tips').hidden=!show;if(!show)return;
 const rescue=responder();
 $('tips-kicker').textContent=rescue?'On scene':'While you wait';
 $('tips-title').textContent=(rescue?'Rescue tips · ':'First aid · ')+category;
 steps($('tips-list'),TIPS[category][rescue?'rescue':'self'].slice(0,3));
 $('tips-more').onclick=()=>{guideCategory=category;navigate('guide');};
}
function chipsFor(container,name,onPick){
 if(container.childElementCount)return;
 for(const label of document.querySelectorAll('#emergencies .types label')){
  const value=label.querySelector('input').value,item=label.cloneNode(true),input=item.querySelector('input');
  input.name=name;input.checked=false;input.onchange=()=>onPick(value);container.append(item);
 }
}
function renderGuide(){
 const rescue=responder();
 chipsFor($('guide-types'),'guide-type',value=>{guideCategory=value;renderGuide();});
 for(const input of $('guide-types').querySelectorAll('input'))input.checked=input.value===guideCategory;
 $('guide-title').textContent=rescue?'Rescue guide':'First-aid tips';
 $('guide-copy').textContent=rescue?'What to do when you reach someone, by emergency type.':'What to do before help arrives, by emergency type.';
 $('guide-heading').textContent=guideCategory;
 steps($('guide-list'),TIPS[guideCategory][rescue?'rescue':'self']);
}
function responderPoint(){
 if(!request?.hasAck)return null;
 const own=responder()&&request.ack.responderId===profile.id;
 const latest=own?liveFix:liveRow?.id===request.id?liveRow:null;
 return latest?.available?latest:request.ack.location?.available?request.ack.location:null;
}
function resetLive(){
 stopSharing();liveFor='';route={from:null,at:0,km:-1,min:-1,coords:null,pending:false};
 if(liveMap){liveMap.destroy();liveMap=null;}
}
// The map, route and live arrival time render after acceptance and never gate SOS or Accept.
function updateLive(){
 const visible=!$('position').hidden;
 if(!visible||!request){if(liveMap||liveFor)resetLive();$('arrival').hidden=true;return;}
 if(liveFor!==request.id){resetLive();liveFor=request.id;}
 if(responder()&&core.engine.canShare(request,profile.id))startSharing();else stopSharing();
 const from=responderPoint(),now=Date.now();
 if(from&&!route.pending&&core.engine.rerouteNeeded(route.from||empty(),from,route.at,now)){
  route.pending=true;const id=request.id,to=request.location,mode=request.ack.mode,origin={...from};
  fetchRoute(origin,to,mode).then(r=>{if(liveFor!==id)return;route={from:origin,at:Date.now(),km:r?r.km:-1,min:r?r.minutes:-1,coords:r?.coords||null,pending:false};})
   .catch(()=>{route.pending=false;}).finally(()=>{route.pending=false;if(liveFor===id)render();});
 }
 const shared=responder()?liveFix:liveRow?.id===request.id?liveRow:null, fresh=!!shared&&core.engine.liveFresh(shared.capturedAt,now);
 try{if(!liveMap)liveMap=createMap($('live-map'));liveMap.show({to:request.location,from,coords:route.coords,live:fresh});}
 catch(e){$('error-detail').textContent='Map unavailable: '+e.message;}
 const minutes=from&&request.hasAck?core.engine.travelMinutes(request,from,request.ack.mode,route.coords?route.km:-1,route.coords?route.min:-1):-1;
 $('arrival').hidden=minutes<0;
 if(minutes>=0){
  $('eta').textContent=minutes<1?'Arriving now':'Arrives in ~'+minutes+' min';
  const km=core.engine.remainingKm(request,from,route.coords?route.km:-1);
  $('route-detail').textContent=(route.coords?km.toFixed(1)+' km by road':'Straight-line, '+km.toFixed(1)+' km')+(request.ack.mode==='walking'?' · walking':' · vehicle');
 }
 const ago=shared?Math.max(0,Math.round((now-shared.capturedAt)/1000)):-1;
 $('live-status').textContent=!request.hasAck?'':shared?(fresh?'● Live · '+ago+' s ago':'Last update '+Math.round(ago/60)+' min ago'):'Location when accepted';
 $('live-status').dataset.live=String(fresh);
}
function startSharing(){
 if(shareTimer)return;
 const mode=$('location-mode').value;
 if(mode==='live'&&navigator.geolocation)watchId=navigator.geolocation.watchPosition(p=>{
  liveFix={available:true,lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,capturedAt:p.timestamp,source:'live'};shareTick();
 },()=>{}, {enableHighAccuracy:true,maximumAge:5000,timeout:15000});
 shareTimer=setInterval(shareTick,1000);shareTick();
}
function stopSharing(){
 if(watchId!==null)navigator.geolocation.clearWatch(watchId);
 clearInterval(shareTimer);watchId=null;shareTimer=null;liveFix=null;lastShared=0;
}
async function shareTick(){
 if(!request||!profile||!core.engine.canShare(request,profile.id)){stopSharing();return;}
 if($('location-mode').value==='sample')liveFix=sample(true);
 if(!liveFix||!core.engine.shareDue(request,profile.id,lastShared,Date.now()))return;
 lastShared=Date.now();const fix=liveFix;
 const {error}=await db.from('responder_positions').upsert({request_id:request.id,responder_id:profile.id,sender_id:request.senderId,lat:fix.lat,lon:fix.lon,accuracy:fix.accuracy>=0?fix.accuracy:null,source:fix.source,captured_at:new Date(fix.capturedAt).toISOString()},{onConflict:'request_id'});
 if(error)$('error-detail').textContent='Live share: '+error.message;
 if(page==='home')render();
}
async function fetchLive(id){
 const {data,error}=await db.from('responder_positions').select('lat,lon,accuracy,source,captured_at').eq('request_id',id).maybeSingle();
 if(error)return undefined;
 return data?{available:true,lat:data.lat,lon:data.lon,accuracy:data.accuracy??-1,capturedAt:Date.parse(data.captured_at),source:data.source}:null;
}
async function editCircle(id,add){
 if(core.engine.circleChange(profile.id,circle.join(','),id,people.map(p=>p.id).join(','),add)==='INVALID_CIRCLE')throw Error('Choose up to four different responders.');
 const table=db.from('circle_members');
 checked(await(add?table.insert({user_id:profile.id,responder_id:id}):table.delete().eq('user_id',profile.id).eq('responder_id',id)));
 await refresh();
}
async function refresh(){
 if(!core||!profile||document.hidden)return;
 const seq=++revision, uid=profile.id;
 const [directory,links,requests]=await Promise.all([
 db.from('profiles').select('id,display_name,lat,lon').eq('role','responder'),
 db.from('circle_members').select('responder_id').eq('user_id',uid),
 db.from('sos_requests').select('*').order('created_at',{ascending:false})
 ]);
 const list=checked(requests).filter(item=>core.engine.current(item.payload,Date.parse(item.created_at),Date.now())),members=checked(links),contacts=checked(directory);
 const active=responder()?(list.find(r=>!r.accepted_by)||list[0]):list.find(r=>r.user_id===uid);
 let r=null,alerts=[];
 if(active){
  r=core.call('inspect',active.payload);
  alerts=checked(await db.from('request_recipients').select('responder_id,notified_at').eq('request_id',r.id).order('notified_at'));
  if(initiated===r.id&&!responder()&&!active.accepted_by&&!document.hidden&&!tutorial){
   const next=core.engine.tick(r,alerts.map(a=>a.responder_id).join(','),alerts.length?Date.parse(alerts.at(-1).notified_at):0,Date.now());
   if(next){const sent=await db.from('request_recipients').insert({request_id:r.id,owner_id:uid,responder_id:next}).select().single();
    if(!sent.error){alerts.push(sent.data);recentAlert=performance.now();}else if(sent.error.code!=='23505'&&!sent.error.message.includes('closed'))throw sent.error;}
  }
  const receipts=checked(await db.from('request_receipts').select('responder_id').eq('request_id',r.id));
  if(responder()&&!active.accepted_by&&!receipts.some(m=>m.responder_id===uid)){
   const res=await db.from('request_receipts').insert({request_id:r.id,responder_id:uid});
   if(res.error&&res.error.code!=='23505')throw res.error;receipts.push({responder_id:uid});
  }
  for(const m of receipts)r=core.call('receive',r,m.responder_id);
  if(active.accepted_by&&(!responder()||active.accepted_by===uid)){
   const ack=checked(await db.from('acceptances').select('ack').eq('request_id',r.id).maybeSingle());
   if(ack)r=core.call('acknowledge',r,ack.ack);
  }
 }
 const liveData=r?.hasAck&&!responder()?await fetchLive(r.id):undefined;
 if(seq!==revision||profile?.id!==uid)return;
 if(lastSeen&&!active&&lastSeen.uid===uid&&!closedHere&&!requests.data.some(x=>x.id===lastSeen.id))notify(!responder()?'Your responder marked the response finished. You are back at the start.':lastSeen.mine?'The sender confirmed you arrived. Request closed.':'The sender closed this SOS.');
 closedHere=false;lastSeen=active?{id:active.id,mine:active.accepted_by===uid,uid}:null;
 if(responder()&&active&&!active.accepted_by&&incomingId!==active.id){incomingId=active.id;navigator.vibrate?.([180,80,180]);warmLocation(true);}
 notified=alerts.map(a=>a.responder_id);people=contacts;circle=members.map(m=>m.responder_id);row=active||null;request=r;if(liveData!==undefined)liveRow=liveData&&{...liveData,id:r.id};
 if(r&&!responder())directoryOrigin=r.location;
 render();
}
function subscribe(){
 channel=db.channel('lens-'+profile.id);
 channel.on('postgres_changes',{event:'*',schema:'public',table:'responder_positions'},()=>{const id=request?.hasAck&&!responder()&&request.id;if(id)fetchLive(id).then(d=>{if(d!==undefined&&request?.id===id){liveRow=d&&{...d,id};render();}});});
 for(const table of ['sos_requests','request_receipts','request_recipients'])channel.on('postgres_changes',{event:'*',schema:'public',table},()=>{lastEvent=Date.now();refresh().catch(e=>notify(e.message));});
 channel.subscribe(s=>{live=s==='SUBSCRIBED';render();if(live)refresh().catch(e=>notify(e.message));});
}
async function enter(user){
 let p=checked(await db.from('profiles').select('*').eq('id',user.id).maybeSingle());
 if(!p){
  const m=user.user_metadata;
  if(!m.display_name||!['user','responder'].includes(m.role))throw Error('Demo profile missing.');
  p=checked(await db.from('profiles').insert({id:user.id,display_name:m.display_name,role:m.role,
    lat:m.role==='responder'?10.8:null,lon:m.role==='responder'?122.5:null}).select().single());
 }
 localStorage.setItem('lens-signed-in','yes');profile=p;await refresh();
 const {session}=checked(await db.auth.getSession());
 await db.realtime.setAuth(session.access_token);subscribe();clearInterval(timer);timer=setInterval(reconcile,1800);render();
}
// A high-accuracy fix can take several seconds, so it starts as soon as intent is clear
// (emergency type picked, or an SOS arrives) and a fix under a minute old is reused.
const fix=()=>new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({available:true,lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,capturedAt:p.timestamp,source:'live'}),reject,{enableHighAccuracy:true,timeout:10000,maximumAge:30000}));
function warmLocation(){
 if($('location-mode').value!=='live'||!navigator.geolocation||warming)return;
 warming=fix().then(l=>{warm=l;return l;}).finally(()=>{warming=null;});warming.catch(()=>{});
}
async function locate(isResponder){
 const mode=$('location-mode').value;
 if(mode==='sample')return sample(isResponder);
 if(mode==='unavailable'&&isResponder)return empty();
 if(warm&&Date.now()-warm.capturedAt<60000)return warm;
 try{warm=await(warming||fix());return warm;}
 catch{if(isResponder)return empty();throw Error('Location off. Retry or choose Sample location in Menu.');}
}
function clearEmergency(){
 const selected=document.querySelector('[name=emergency]:checked');
 if(selected)selected.checked=false;
 $('reason').value='';$('other-note').hidden=true;
}
$('emergencies').onchange=()=>{warmLocation();const other=document.querySelector('[name=emergency]:checked')?.value==='Others';$('other-note').hidden=!other;if(!other)$('reason').value='';notify('');};
$('sos').onclick=()=>action(async()=>{
 const category=document.querySelector('[name=emergency]:checked')?.value||'';
 const reason=category==='Others'?$('reason').value.trim():'';
 if(!core.engine.validEmergency(category,reason)){document.querySelector('[name=emergency]').focus();throw Error('Choose an emergency type');}
 if(!core.engine.validCircle(circle.join(','))){navigate('circle');throw Error('Add a responder to your circle first.');}
 sending=true;render();
 const key='lens-pending-'+profile.id;
 let draft=JSON.parse(sessionStorage.getItem(key)||'null');
 if(!draft||draft.category!==category||draft.reason!==reason||draft.circle.split(',').some(id=>!circle.includes(id))||draft.circle.split(',').length!==circle.length){
  const loc=await locate(false);
  const order=core.module.rankDirectory(loc,people.filter(p=>circle.includes(p.id))).map(p=>p.id);
  draft=core.call('createCircle',Array.from(crypto.getRandomValues(new Uint8Array(20)),byte=>byte.toString(16).padStart(2,'0')).join(''),profile.id,order.join(','),loc);
  draft=core.call('transition',draft,'Sending');draft=core.call('transition',draft,'Submitted');
  Object.assign(draft,{category,reason});
  sessionStorage.setItem(key,JSON.stringify(draft));
 }
 const existing=checked(await db.from('sos_requests').select('id,payload,created_at').eq('user_id',profile.id).maybeSingle());
 if(existing&&!core.engine.current(existing.payload,Date.parse(existing.created_at),Date.now()))
   checked(await db.from('sos_requests').delete().eq('id',existing.id).eq('user_id',profile.id));
 initiated=draft.id;
 const result=await db.from('sos_requests').insert({id:draft.id,user_id:profile.id,recipients:draft.circle.split(','),payload:draft});
 if(result.error&&result.error.code!=='23505'){
  const sendingDraft=core.call('transition',core.call('createCircle',draft.id.slice(5),draft.senderId,draft.circle,draft.location),'Sending');
  const outcome=core.call('transition',sendingDraft,result.status>=400&&result.status<500?'DefiniteFailure':'Timeout');
  throw Error(outcome.state);
 }
 await refresh();
 if(result.error && request && !core.engine.sameIntent(request,draft))notify('An SOS is already open.');
 sessionStorage.removeItem(key);clearEmergency();
});
$('cancel-sos').onclick=()=>action(async()=>{
 const current=request;
 if(!current||!core.engine.canCancel(current,profile.id))return;
 const removed=checked(await db.from('sos_requests').delete().eq('id',current.id)
   .eq('user_id',profile.id).is('accepted_by',null).select('id'));
 if(removed.length){
   closedHere=true;initiated='';sessionStorage.removeItem('lens-pending-'+profile.id);
 }
 await refresh();
 if(removed.length)notify('SOS canceled');
});
$('accept').onclick=()=>action(async()=>{
 const current=request;if(!current)return;
 if(!core.engine.eligible(current,notified.join(','),profile.id))throw Error('Waiting for notification');
 const loc=await locate(true);
 const accepted=core.call('acceptNotified',current,notified.join(','),profile.id,loc,$('travel-mode').value,Date.now());
 const result=await db.rpc('accept_sos',{incident:current.id,proposal:accepted.ack});
 await refresh();checked(result);
});
$('close-sos').onclick=()=>{
 const action=request&&core.engine.closeAction(request,profile.id);if(!action)return;
 const sender=action==='Responder is here';
 $('confirm-title').textContent=sender?'Is your responder with you?':'Is the response finished?';
 $('confirm-copy').textContent='Are you sure you are done? This closes the SOS for both of you and LENS goes back to the start.';
 $('confirm-yes').textContent=sender?'Yes, they are here':'Yes, it is finished';
 $('confirm-close').showModal();
};
$('confirm-no').onclick=()=>$('confirm-close').close();
$('confirm-yes').onclick=()=>{$('confirm-close').close();action(async()=>{
 const current=request;if(!current)return;
 const closed=core.call('close',current,profile.id);
 closedHere=true;checked(await db.rpc('close_sos',{incident:closed.id}));
 initiated='';sessionStorage.removeItem('lens-pending-'+profile.id);clearEmergency();
 await refresh();navigate('home');notify(responder()?'Response finished. Thank you.':'Glad help reached you. LENS is ready again.');
});};
$('reset').onclick=()=>action(async()=>{
 clearEmergency();
 checked(await db.from('sos_requests').delete().eq('user_id',profile.id));
 checked(await db.from('circle_members').delete().eq('user_id',profile.id));
 sessionStorage.removeItem('lens-pending-'+profile.id);directoryOrigin=sample();await refresh();$('settings').close();navigate('home');
});
const signupRole=()=>document.querySelector('[name=signup-role]:checked')?.value||'user';
$('auth-form').onsubmit=e=>{e.preventDefault();action(async()=>{
 const typed=$('username').value;
 if(signup&&!core?.engine.validUsername(typed.trim().toLowerCase()))throw Error('Usernames use 3 to 24 lowercase letters, numbers, dots, dashes or underscores.');
 if(signup&&!core?.engine.registration($('display-name').value.trim(),signupRole()))throw Error('Add the name others will see.');
 const email=core?.engine.loginEmail(typed);
 if(!email)throw Error('Check your username.');
 const credentials={email,password:$('password').value};
 const result=signup?await db.auth.signUp({...credentials,options:{data:{role:signupRole(),display_name:$('display-name').value.trim()}}}):await db.auth.signInWithPassword(credentials);
 if(result.error){
  const code=result.error.code||'';
  if(code==='user_already_exists'||/already registered/i.test(result.error.message))throw Error('That username is taken. Try another one.');
  if(code==='invalid_credentials'||/invalid login/i.test(result.error.message))throw Error('Wrong username or password.');
  throw result.error;
 }
 const data=result.data;$('password').value='';
 if(data.session)await enter(data.user);else notify('Account made, but Supabase still asks for email confirmation. Turn off Confirm email in Supabase Auth settings.');
});};
function authMode(next){signup=next;$('login').dataset.mode=signup?'signup':'signin';$('signup-fields').hidden=!signup;$('display-name').required=signup;
 $('tab-signin').setAttribute('aria-selected',String(!signup));$('tab-signup').setAttribute('aria-selected',String(signup));
 $('auth-title').textContent=signup?'Create your account':'Log in';
 $('auth-sub').textContent=signup?'Pick a unique username. No email needed.':'Sign in with your username to reach your circle.';
 $('password').autocomplete=signup?'new-password':'current-password';
 $('auth-submit').textContent=signup?'Create account':'Sign in';$('auth-mode').textContent=signup?'Have an account? Sign in':'New here? Create account';
 for(const scene of document.querySelectorAll('#login .scene')){scene.style.animation='none';void scene.offsetWidth;scene.style.animation='';}
 notify('');}
$('auth-mode').onclick=()=>authMode(!signup);$('tab-signin').onclick=()=>authMode(false);$('tab-signup').onclick=()=>authMode(true);
$('menu').onclick=()=>$('settings').showModal();$('close').onclick=()=>$('settings').close();
function about(open){$('options').hidden=open;$('about-page').hidden=!open;$('panel-title').textContent=open?'About LENS':'Settings';}
$('about').onclick=()=>about(true);$('back').onclick=()=>about(false);$('settings').onclose=()=>about(false);
$('leave').onclick=()=>action(async()=>{resetLive();checked(await db.auth.signOut({scope:'local'}));localStorage.removeItem('lens-signed-in');clearEmergency();clearInterval(timer);++revision;
 if(channel)await db.removeChannel(channel);
 sessionStorage.removeItem('lens-pending-'+profile.id);profile=null;request=null;row=null;circle=[];people=[];notified=[];initiated='';page='home';tutorial=false;authMode(false);lastSeen=null;incomingId='';warm=null;directoryOrigin=sample();recentAlert=0;lastEvent=0;live=false;channel=null;$('settings').close();$('auth-form').reset();$('login').hidden=false;render();});
$('home').onclick=()=>navigate('home');
$('guide-nav').onclick=()=>navigate('guide');
$('circle-nav').onclick=$('circle-shortcut').onclick=()=>navigate('circle');
$('search').oninput=render;$('location-mode').onchange=render;
$('replay').onclick=()=>{$('settings').close();tutorial=true;render();};
$('continue').onclick=$('skip').onclick=()=>{localStorage.setItem('lens-tutorial','seen');tutorial=false;render();};
for(const slot of document.querySelectorAll('[data-art=ambulance]'))slot.append($('ambulance-art').content.cloneNode(true));
for(const slot of document.querySelectorAll('#login .scene,#tutorial .scene,.radar-core .scene'))slot.classList.add('moving');
// Responder standby shortcuts open the rescue guide at that emergency type.
for(const label of document.querySelectorAll('#emergencies .types label')){
 const value=label.querySelector('input').value,b=document.createElement('button');b.type='button';
 b.append(label.querySelector('svg').cloneNode(true),document.createTextNode(value));b.onclick=()=>{guideCategory=value;navigate('guide');};$('guide-links').append(b);
}
authMode(false);
render();
try{const {loadCore}=await import("./core-adapter.js");core=await loadCore();const {session}=checked(await db.auth.getSession());if(session){localStorage.setItem('lens-tutorial','seen');await enter(session.user);}else if(localStorage.getItem('lens-signed-in')){localStorage.removeItem('lens-signed-in');notify('Session expired. Please sign in again.');}else tutorial=!localStorage.getItem('lens-tutorial');}
catch(e){profile=null;tutorial=false;notify(core?'Session unavailable. Please sign in again.':'App unavailable. Reload to retry WebAssembly.');}
restoring=false;render();
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&profile&&!busy)location.reload();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh().catch(e=>notify(e.message));});
// Reconcile on visible demo screens even if a subscribed channel silently misses a change.
async function reconcile(){
 if(checking||busy||!profile||document.hidden||tutorial||Date.now()-lastEvent<1800)return;
 checking=true;
 try{await refresh();}catch(e){notify(e.message);}finally{checking=false;}
}

