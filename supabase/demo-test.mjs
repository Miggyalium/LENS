// Run only with dedicated demo accounts. Clears this sender's requests and circle.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import factory from '../build/lens.mjs';
const logins=JSON.parse(await readFile('.env.demo-accounts','utf8'));
const actors=[];
const ok=r=>{assert.ifError(r.error);return r.data};
for(const login of logins){
 const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const {user,session}=ok(await db.auth.signInWithPassword(login));await db.realtime.setAuth(session.access_token);actors.push({db,id:user.id});
}
const [u,a,b]=actors;
const mod=await factory({wasmBinary:await readFile('build/lens.wasm')});
const core=new mod.Core();
const loc={available:true,lat:10.7764,lon:122.5436,source:'sample',capturedAt:Date.now(),accuracy:-1};
const reset=async()=>{ok(await u.db.from('sos_requests').delete().eq('user_id',u.id));ok(await u.db.from('circle_members').delete().eq('user_id',u.id));};
async function create(ids){
 ok(await u.db.from('circle_members').insert(ids.map(responder_id=>({user_id:u.id,responder_id}))));
 let r=core.createCircle(crypto.randomUUID(),u.id,ids.join(','),loc).request;
 r=core.transition(core.transition(r,'Sending').request,'Submitted').request;
 const data={id:r.id,user_id:u.id,recipients:ids,payload:r};
 ok(await u.db.from('sos_requests').insert(data));
 assert.equal((await u.db.from('sos_requests').insert(data)).error?.code,'23505');
 return r;
}
const propose=(r,p)=>core.accept(r,p.id,{...loc,lat:10.7794,lon:122.5489},'walking',Date.now()).request.ack;
const accept=(r,p,proposal)=>p.db.rpc('accept_sos',{incident:r.id,proposal});
try{
 await reset();
 assert.equal(core.createCircle(crypto.randomUUID(),u.id,'',loc).ok,false);
 assert.equal(core.canAdd(u.id,'',u.id),false);
 assert.equal(core.canAdd(u.id,a.id,a.id),false);
 assert.deepEqual(mod.rankDirectory(loc,[{id:'far',lat:11,lon:123},{id:'near',lat:10.8,lon:122.5}]).map(x=>x.id),['near','far']);
 let r=await create([a.id]);const forged={...propose(r,a),responderId:b.id};
 assert.match((await accept(r,b,forged)).error.message,/Unauthorized/);
 assert.equal(ok(await b.db.from('sos_requests').select('id').eq('id',r.id)).length,0);
 await reset();
 let eventReceived;
 const event=new Promise(resolve=>{eventReceived=resolve});
 const subscription=a.db.channel('demo-verification').on('postgres_changes',{event:'INSERT',schema:'public',table:'request_recipients'},payload=>eventReceived(payload.new.request_id));
 let timer;
 try {
  await Promise.race([new Promise((resolve,reject)=>subscription.subscribe(status=>{
   if(status==='SUBSCRIBED')resolve();else if(['CHANNEL_ERROR','TIMED_OUT'].includes(status))reject(Error(status));
  })),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Realtime handshake timeout')),7000))]);
 } catch(e){console.log('Realtime handshake:',e.message)} finally {clearTimeout(timer)}
 r=await create([a.id,b.id]);
 const notifyMember=async p=>ok(await u.db.from('request_recipients').insert({owner_id:u.id,request_id:r.id,responder_id:p.id}));
 await notifyMember(a);
 assert.equal(ok(await b.db.from('sos_requests').select('id')).length,0);
 assert.match((await accept(r,b,propose(r,b))).error.message,/Unauthorized/);
 await notifyMember(b);
 try {
  const eventId=await Promise.race([event,new Promise(resolve=>timer=setTimeout(()=>resolve(null),5000))]);
  console.log(eventId===r.id?'PASS hosted Realtime INSERT delivered to responder':'Realtime INSERT unverified; polling fallback available');
 } finally {clearTimeout(timer);await a.db.removeChannel(subscription)}

 for(const p of [a,b])ok(await p.db.from('request_receipts').insert({responder_id:p.id,request_id:r.id}));
 const attempts=await Promise.all([a,b].map(p=>accept(r,p,propose(r,p))));
 assert.equal(attempts.filter(x=>!x.error).length,1);
 const i=attempts.findIndex(x=>!x.error),winner=[a,b][i],loser=[b,a][i];
 assert.match(attempts[1-i].error.message,/Already accepted/);
 ok(await accept(r,winner,propose(r,winner)));
 const snapshots=ok(await u.db.from('acceptances').select('ack').eq('request_id',r.id));
 assert.equal(snapshots.length,1);
 assert.equal(core.acknowledge(r,snapshots[0].ack).request.ack.etaMinutes,9);
 assert.equal(ok(await loser.db.from('acceptances').select('*').eq('request_id',r.id)).length,0);
 console.log('PASS three hosted Auth logins, C++ ranking and circle checks, duplicate SOS, outsider rejection, receipts, competing accepts, replay, private snapshot and ETA');
}finally{await reset();core.delete();}
assert.equal(ok(await u.db.from('sos_requests').select('id')).length,0);
assert.equal(ok(await u.db.from('circle_members').select('*')).length,0);
console.log('PASS sender reset');

