import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
await mkdir('browser-checks',{recursive:true});const profile=await mkdtemp(resolve('browser-checks/edge-ui-'));
const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--enable-features=NetworkServiceInProcess','--remote-debugging-port=0','--disable-gpu','--no-proxy-server','--remote-allow-origins=*','--disable-background-networking','--disable-crash-reporter','--no-first-run','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','inherit']});
const wait=()=>new Promise(r=>setTimeout(r,100));
let ws;const watchdog=setTimeout(()=>{console.error('Timed out');edge.kill();process.exit(1)},90000);
try {
let port,path;
for(let i=0;i<100&&!path;i++){try{[port,path]=(await readFile(profile+'/DevToolsActivePort','utf8')).trim().split(/\r?\n/)}catch{await wait()}}
console.log('Connecting to Edge',port);ws=new WebSocket('ws://127.0.0.1:'+port+path);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
console.log('Edge connected');let id=0;const pending=new Map();
ws.onmessage=async e=>{const m=JSON.parse(typeof e.data==="string"?e.data:await e.data.text());if(m.method==='Runtime.bindingCalled'){
  const {key,path,init}=JSON.parse(m.params.payload);
  if(!path.startsWith('https://rjektqpdjalhfhdedcix.supabase.co/'))throw Error('Unexpected destination');
  delete init.signal;const response=await fetch(path,init);const body=await response.text();
  await cmd('Runtime.evaluate',{expression:'window.reply('+JSON.stringify([key,response.status,body,Object.fromEntries(response.headers)])+')'},m.sessionId);
}pending.get(m.id)?.(m);pending.delete(m.id)};
function cmd(method,params={},sessionId){return new Promise((res,rej)=>{const n=++id;if(method!=='Runtime.evaluate')console.log(method);pending.set(n,m=>m.error?rej(Error(m.error.message)):res(m.result));ws.send(JSON.stringify({id:n,method,params,sessionId}))})}
const sessions=[];
const web='web/';
const content=async p=>readFile(p,'utf8');
const moduleUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const logo='data:image/png;base64,'+(await readFile(web+'lens.png')).toString('base64');
const wasm=(await readFile('build/lens.wasm')).toString('base64');
const glue=moduleUrl(await content('build/lens.mjs'));
const wrapper=moduleUrl("import init from '"+glue+"';export default ()=>init({locateFile:p=>p,wasmBinary:Uint8Array.from(atob('"+wasm+"'),c=>c.charCodeAt(0))})");
const app=moduleUrl((await content('dist/app.js')).replaceAll('/build/lens.mjs',wrapper));
const css=(await content(web+'styles.css')).replace('@import url("/tokens.css");',await content(web+'tokens.css'));
const bridge=`Object.defineProperty(document,"hidden",{value:false});const calls=new Map();let seq=0;
for (const k of ['sessionStorage','localStorage']) {const map=new Map();Object.defineProperty(window,k,{configurable:true,value:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}})}
Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(a,b)=>b({code:1})}});
window.fetch=(path,init={})=>new Promise(resolve=>{const key=++seq;calls.set(key,resolve);relayFetch(JSON.stringify({key,path:String(path),init:{...init,headers:Object.fromEntries(new Headers(init.headers))}}))});
window.reply=([key,status,body,headers])=>{calls.get(key)(new Response(body||null,{status,headers}));calls.delete(key)};`;
const page=(await content(web+'index.html')).replaceAll('/lens.png',logo).replace(/<link[^>]+>/g,'').replace(/<script type="module"[^>]*><\/script>/,()=>'<style>'+css+'</style><script>'+bridge+'</script><script type="module" src="'+app+'"></script>');
async function tab(broken=false){const {targetId}=await cmd('Target.createTarget',{url:'about:blank',background:false});const {sessionId:s}=await cmd('Target.attachToTarget',{targetId,flatten:true});sessions.push(s);await cmd('Emulation.setEmulatedMedia',{media:'screen',features:[{name:'prefers-reduced-motion',value:'reduce'}]},s);await cmd('Emulation.setDeviceMetricsOverride',{width:360,height:640,deviceScaleFactor:1,mobile:true},s);await cmd('Runtime.addBinding',{name:'relayFetch'},s);const {frameTree}=await cmd('Page.getFrameTree',{},s);await cmd('Page.setDocumentContent',{frameId:frameTree.frame.id,html:broken?page.replace(app,moduleUrl((await content("dist/app.js")).replace("/build/lens.mjs",moduleUrl("throw Error()")))):page},s);return async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true},s);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}}
async function until(t,expr){for(let i=0;i<100;i++){if(await t(expr))return;await wait()}throw Error(expr+' '+await t('document.body.innerText'))}
const accounts=JSON.parse(await readFile('.env.demo-accounts','utf8'));
const a=await tab(),b=await tab();
async function sign(t,n){await until(t,"!document.querySelector('#tutorial').hidden");await t("document.querySelector('#skip').click();");await t("document.querySelector('#email').value="+JSON.stringify(accounts[n].email)+";document.querySelector('#password').value="+JSON.stringify(accounts[n].password)+";document.querySelector('#auth-submit').click()");await until(t,"!document.querySelector('#home-shell').hidden");}
async function shot(name){const pdf=await cmd('Page.printToPDF',{printBackground:true,paperWidth:3.75,paperHeight:6.667,marginTop:0,marginBottom:0,marginLeft:0,marginRight:0},sessions[0]);await writeFile('browser-checks/lens-'+name+'.pdf',Buffer.from(pdf.data,'base64'))}
await sign(a,0);await sign(b,1);const c=await tab();await sign(c,2);await a("menu.click();reset.click()");await until(a,"!settings.open && !sos.disabled");
await a("sos.click()");await until(a,"notice.innerText.includes('Add a responder')");
await until(a,"!!document.querySelector('#suggestions button')");await a("document.querySelector('#search').value='Mara';document.querySelector('#search').dispatchEvent(new Event('input'));document.querySelector('#suggestions button').click()");
await until(a,"document.querySelector('#member-list').innerText.includes('Mara')");
await a("document.querySelector('#search').value='Eli';document.querySelector('#search').dispatchEvent(new Event('input'));document.querySelector('#suggestions button').click()");
await until(a,"document.querySelector('#member-list').innerText.includes('Eli')");
await a("document.querySelector('#home').click();sos.click()");await until(a,"notice.innerText.includes('Location off')");
const sample="document.querySelector('#location-mode').value='sample';document.querySelector('#location-mode').dispatchEvent(new Event('change'))";
await shot("ready");await a(sample+";sos.click()");await shot("press");await new Promise(r=>setTimeout(r,900));console.log("Sender after SOS",await a("document.body.innerText"));await until(b,"!accept.hidden && !accept.disabled");await shot('signal');
await new Promise(r=>setTimeout(r,2300));await shot('waiting');if(!await c('accept.hidden'))throw Error('Eli saw SOS before escalation');
await new Promise(r=>setTimeout(r,20000));await until(c,"!accept.hidden && !accept.disabled");
await shot("escalation");await c(sample+";accept.click()");await until(a,"message.textContent.includes('Eli') && !arrival.hidden");
await shot('accepted');console.log('PASS browser tutorial, demo login, empty circle, instant add, denied location, SOS, Accept, ETA',await a('eta.textContent'));
await a("menu.click();reset.click()");await until(a,"!sos.hidden && document.querySelector('#circle-count').innerText.startsWith('0')");
console.log('PASS browser reset');const bad=await tab(true);await until(bad,"notice.textContent.includes('WebAssembly')");console.log('PASS browser WASM load failure');
}finally{clearTimeout(watchdog);ws?.close();edge.kill();}



