import {createClient} from '@supabase/supabase-js';

const db=createClient(LENS_URL,LENS_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id);
const empty=()=>({available:false,lat:0,lon:0,capturedAt:0,accuracy:-1,source:'unavailable'});
const sample=(responder=false)=>({available:true,lat:responder?10.7794:10.7764,lon:responder?122.5489:122.5436,capturedAt:Date.now(),accuracy:-1,source:'sample'});
let timer;
let initiated="",restoring=true;
let sending=false,lastEvent=0,checking=false;
let core,profile,page='home',signup=false,busy=false,channel,live=false,revision=0;
let recentAlert=0;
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
 for(const [name,id] of [['home','home-shell'],['circle','circle-page']]) $(id).hidden=!signed||page!==name;
 if(!signed)return;
 $('home-label').textContent=responder()?'Requests':'Home';
 for(const [name,id] of [['home','home'],['circle','circle-nav']]) $(id).setAttribute('aria-current',page===name?'page':'false');
 const won=!!row?.accepted_by, other=won&&responder()&&row.accepted_by!==profile.id;
 const waiting=responder()&&!request;
 const coreLabel=request?core.engine.homeLabel(request,notified.join(','),profile.id,row.accepted_by||'',recentAlert?performance.now()-recentAlert:-1):'';
 const status=sending?'Sending…':won?coreLabel+' · '+(byId(row.accepted_by)?.display_name||'Demo responder'):coreLabel||(waiting?'Waiting for SOS':'');
 if($('message').textContent!==status)$('message').textContent=status;
 $('focus').dataset.requestId=request?.id||'';
 $('focus').dataset.phase=won?'accepted':sending?'sending':request?(responder()?'incoming':coreLabel==='Alerting next responder'?'escalating':'waiting'):'ready';
 $('emblem').hidden=!status;$('emblem').querySelector('use').setAttribute('href',won?'#i-check':'#i-signal');
 $('loading-mark').hidden=true;$('retry').hidden=true;
 const activeSignal=!responder()&&!won&&(sending||!!request);
 $('emergencies').hidden=!!request||responder()||sending;
 $('signal-copy').hidden=!activeSignal&&!(responder()&&row?.payload?.category&&!won);
 $('signal-copy').textContent=activeSignal?(sending?'Please stand by while your SOS is being sent.':'Your circle can see your location as each member is notified.'): [row?.payload?.category,row?.payload?.reason].filter(Boolean).join(' · ');
 $('radar').querySelector('span').textContent=notified.length?String(notified.length).padStart(2,'0'):'SOS';
 const orbit=$('orbit-members');
 const names=notified.map(id=>byId(id)?.display_name||'Responder');
 if(orbit.dataset.names!==JSON.stringify(names)){
   orbit.dataset.names=JSON.stringify(names);orbit.replaceChildren();
   for(const name of names){const item=document.createElement('b');const initial=document.createElement('i');initial.textContent=name.slice(0,1);item.append(initial,document.createTextNode(name));orbit.append(item);}
 }
 $('intro').hidden=!!request||responder()||sending;$('sos').hidden=!!request||responder()||sending;$('sos').disabled=busy||!core;
 $('cancel-sos').hidden=!request||won||!core.engine.canCancel(request,profile.id);
 $('cancel-sos').disabled=busy;
 $('accept').hidden=!request||!responder()||won;$('accept').disabled=busy||!core;
 $('location-strip').textContent=$('location-mode').value==='sample'?'⌖ Sample location':'⌖ Device location';
 const loc=won?request?.ack?.location:responder()?request?.location:null;
 $('position').hidden=!loc?.available||(won&&!request?.hasAck);
 $('arrival').hidden=!request?.hasAck||request.ack.etaMinutes<0;
 if(!$('arrival').hidden)$('eta').textContent='Arrives in ~'+request.ack.etaMinutes+' min';
 if(!$('position').hidden){
  $('coordinates').textContent=loc.lat.toFixed(5)+', '+loc.lon.toFixed(5);
  $('position-label').textContent=(loc.source==='sample'?'Sample · ':'')+(won?'Location when accepted':'Sender location');
  $('map-link').href='https://www.google.com/maps?q='+loc.lat+','+loc.lon;
  const dx=(((loc.lon-request.location.lon+540)%360)-180)*Math.cos(loc.lat*Math.PI/180),dy=request.location.lat-loc.lat;
  const scale=Math.min(140/Math.max(.001,Math.abs(dx)),70/Math.max(.001,Math.abs(dy)));
  const x=dx*scale/2,y=dy*scale/2;
  for(const [id,cx,cy] of [['map-point',100-x,50-y],['responder-point',100+x,50+y]]){$(id).setAttribute('cx',cx);$(id).setAttribute('cy',cy);}
  for(const [k,v] of Object.entries({x1:100-x,y1:50-y,x2:100+x,y2:50+y}))$('route').setAttribute(k,v);
  $('plot').classList.toggle('two-points',won);
 }
 $('loc-status').textContent=won&&request?.hasAck&&!loc?.available?'Location off':'';
 $('role').textContent=profile.display_name;$('connection').textContent=live?'Live updates':'Checking updates';
 $('reset').hidden=responder();$('travel-control').hidden=!responder();
 $('location-mode').querySelector('[value="unavailable"]').hidden=!responder();
 $('circle-shortcut').hidden=responder();$('circle-nav').hidden=responder();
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
  if(initiated===r.id&&!responder()&&!active.accepted_by&&page==='home'&&!document.hidden&&!tutorial){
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
 if(seq!==revision||profile?.id!==uid)return;
 notified=alerts.map(a=>a.responder_id);people=contacts;circle=members.map(m=>m.responder_id);row=active||null;request=r;
 if(r&&!responder())directoryOrigin=r.location;
 render();
}
function subscribe(){
 channel=db.channel('lens-'+profile.id);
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
async function locate(isResponder){
 const mode=$('location-mode').value;
 if(mode==='sample')return sample(isResponder);
 if(mode==='unavailable'&&isResponder)return empty();
 try{
  const p=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:10000,maximumAge:0}));
  return {available:true,lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,capturedAt:p.timestamp,source:'live'};
 }catch{if(isResponder)return empty();throw Error('Location off. Retry or choose Sample location in Menu.');}
}
function clearEmergency(){
 const selected=document.querySelector('[name=emergency]:checked');
 if(selected)selected.checked=false;
 $('reason').value='';$('other-note').hidden=true;
}
$('emergencies').onchange=()=>{const other=document.querySelector('[name=emergency]:checked')?.value==='Others';$('other-note').hidden=!other;if(!other)$('reason').value='';notify('');};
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
   initiated='';sessionStorage.removeItem('lens-pending-'+profile.id);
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
$('reset').onclick=()=>action(async()=>{
 clearEmergency();
 checked(await db.from('sos_requests').delete().eq('user_id',profile.id));
 checked(await db.from('circle_members').delete().eq('user_id',profile.id));
 sessionStorage.removeItem('lens-pending-'+profile.id);directoryOrigin=sample();await refresh();$('settings').close();navigate('home');
});
$('auth-form').onsubmit=e=>{e.preventDefault();action(async()=>{
 if(signup&&!core?.engine.registration($('display-name').value.trim(),$('signup-role').value))throw Error('Check demo name and role.');
 let credentials={email:$('email').value.trim(),password:$('password').value};
 const result=signup?await db.auth.signUp({...credentials,options:{data:{role:$('signup-role').value,display_name:$('display-name').value.trim()}}}):await db.auth.signInWithPassword(credentials);
 const data=checked(result);$('password').value='';
 if(data.session)await enter(data.user);else notify('Confirm your email, then sign in.');
});};
$('auth-mode').onclick=()=>{signup=!signup;$('signup-fields').hidden=!signup;$('display-name').required=signup;
 $('auth-title').textContent=signup?'Create demo account':'Welcome back';$('auth-submit').textContent=signup?'Sign up':'Sign in';$('auth-mode').textContent=signup?'Use existing account':'Create account';};
$('menu').onclick=()=>$('settings').showModal();$('close').onclick=()=>$('settings').close();
function about(open){$('options').hidden=open;$('about-page').hidden=!open;$('panel-title').textContent=open?'About LENS':'Settings';}
$('about').onclick=()=>about(true);$('back').onclick=()=>about(false);$('settings').onclose=()=>about(false);
$('leave').onclick=()=>action(async()=>{checked(await db.auth.signOut({scope:'local'}));localStorage.removeItem('lens-signed-in');clearEmergency();clearInterval(timer);++revision;
 if(channel)await db.removeChannel(channel);
 sessionStorage.removeItem('lens-pending-'+profile.id);profile=null;request=null;row=null;circle=[];people=[];notified=[];initiated='';page='home';signup=false;tutorial=false;directoryOrigin=sample();recentAlert=0;lastEvent=0;live=false;channel=null;$('settings').close();$('auth-form').reset();$('login').hidden=false;render();});
$('home').onclick=()=>navigate('home');
$('circle-nav').onclick=$('circle-shortcut').onclick=()=>navigate('circle');
$('search').oninput=render;$('location-mode').onchange=render;
$('replay').onclick=()=>{$('settings').close();tutorial=true;render();};
$('continue').onclick=$('skip').onclick=()=>{localStorage.setItem('lens-tutorial','seen');tutorial=false;render();};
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

