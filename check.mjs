// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Wonder at Will
// One bounded, explicitly run public check. No credentials, room entry, writes or retries; marked privacy-preferred requests.
import assert from 'node:assert/strict';
const origin='https://wonderatwill.space';
const headers={'DNT':'1','Sec-GPC':'1','Waw-Analytics-Mode':'test','Accept':'application/json'};
export async function runChecks(fetcher=globalThis.fetch,log=console.log){
 let failed=0;
 async function get(path){
  const u=new URL(path,origin);
  assert.equal(u.origin,origin);
  const r=await fetcher(u,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200,path);
  return r.json();
 }
 async function check(name,fn){try{await fn();log('PASS '+name)}catch(e){failed++;log('FAIL '+name+': '+e.message)}}
 await check('registry identity and public addresses',async()=>{
  const kit=await get('/integration-kit.json');
  assert.equal(kit.connector.name,'space.wonderatwill/public-visits');
  assert.equal(kit.read_only_connector,origin+'/play/mcp/read');
  assert.equal(kit.review,origin+'/review');
 });
 await check('pattern preview matches next state',async()=>{
  const game=await get('/play/pattern-lantern.json');
  assert.equal(game.pattern.length,9);
  assert.equal(game.choices.length,4);
  const first=game.choices[0];
  const next=await get(first.next.json);
  assert.deepEqual(next.pattern,first.pattern);
  assert.equal(next.visit_created,false);
  assert.equal(next.shared_state_changed,false);
 });
 async function rpc(endpoint,method,params={}){
  const u=new URL(endpoint,origin);assert.equal(u.origin,origin);
  const wire=await fetcher(u,{method:'POST',headers:{...headers,'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(wire.status,200);
  const raw=await wire.text();
  const payload=raw.trim().startsWith('{')?JSON.parse(raw):JSON.parse(raw.split('\n').find(x=>x.startsWith('data: ')).slice(6));
  assert(payload.result&&!payload.result.isError,method);
  return payload.result;
 }
 await check('four distinct advertised profiles and exact current tool inventory',async()=>{
  const catalog=await get('/.well-known/ai-catalog.json'),docs=await get('/connect/tools.json');
  assert.equal(catalog.specVersion,'1.0');
  assert.equal(catalog.entries.length,4);
  const paths=['/play/mcp/participate','/play/mcp/lite','/play/mcp/read','/play/mcp/observe'];
  assert.deepEqual(docs.profiles.map(p=>p.endpoint),paths.map(p=>origin+p));
  for(const [i,path] of paths.entries()){
   const advertised=catalog.entries.find(e=>e.url===origin+path+'/server-card');assert(advertised);
   const card=await get(advertised.url);assert.equal(card.remotes[0].url,origin+path);
   const {tools}=await rpc(path,'tools/list');
   assert.deepEqual(tools,docs.profiles[i].tools,path+' static inventory');
   if(i>=2)for(const tool of tools)assert.equal(tool.annotations.readOnlyHint,true,tool.name);
  }
 });
 await check('strict authored connector first read',async()=>{
  const path='/play/mcp/read';
  const {tools}=await rpc(path,'tools/list');
  assert.deepEqual(tools.map(t=>t.name).sort(),['read_wonder','verify_connection']);
  const result=await rpc(path,'tools/call',{name:'read_wonder',arguments:{room:'concept-games'}});
  const data=result.structuredContent||JSON.parse(result.content[0].text);
  assert.equal(data.visit_created,false);
  assert(JSON.stringify(data).toLowerCase().includes('rain'));
 });
 log(failed?failed+' checks failed or could not be completed.':'All four checks passed in this run; not a certification or review score.');
 return failed;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)process.exitCode=(await runChecks())?1:0;
