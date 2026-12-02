import { build, context } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const url=process.env.SUPABASE_URL, key=process.env.SUPABASE_ANON_KEY;
if (!url?.startsWith('https://') || !key) throw Error('Set SUPABASE_URL and SUPABASE_ANON_KEY.');
if (!key.startsWith('sb_publishable_')) {
  let role; try {role=JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role;}catch{}
  if(role!=='anon') throw Error('A public browser key is required.');
}
await mkdir('dist/build',{recursive:true});
await cp('web','dist',{recursive:true,filter:p=>!p.endsWith('app.js')&&!p.endsWith('core-adapter.js')});
for(const name of ['lens.mjs','lens.wasm']) await cp('build/'+name,'dist/build/'+name);
// Map styles ship with the site; tiles and routes load only after acceptance.
await cp('node_modules/leaflet/dist/leaflet.css','dist/leaflet.css');
const options={entryPoints:['web/app.js'],bundle:true,outfile:'dist/app.js',format:'esm',minify:true,external:['/build/lens.mjs'],define:{'LENS_URL':JSON.stringify(url),'LENS_KEY':JSON.stringify(key)}};
await build(options);
if(process.argv.includes('--serve')){
 const ctx=await context({stdin:{contents:'',loader:'js'},write:false});
 const {port}=await ctx.serve({servedir:'dist',host:'127.0.0.1',port:Number(process.env.PORT||3001)});
 console.log('LENS ready at http://localhost:'+port);
}

