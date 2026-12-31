// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Wonder at Will
// One bounded, explicitly run public check. No credentials, writes, telemetry or retries.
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
 await check('authored connector card and tool names',async()=>{
  const card=await get('/play/mcp/read/server-card');
  assert(JSON.stringify(card).includes(origin+'/play/mcp/read'));
  const wire=await fetcher(new URL('/play/mcp/read',origin),{method:'POST',headers:{...headers,'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(wire.status,200);
  const raw=await wire.text();
  const payload=raw.trim().startsWith('{')?JSON.parse(raw):JSON.parse(raw.split('\n').find(x=>x.startsWith('data: ')).slice(6));
  assert.deepEqual(payload.result.tools.map(t=>t.name).sort(),['read_wonder','verify_connection']);
  for(const tool of payload.result.tools)assert.equal(tool.annotations.readOnlyHint,true);
 });
 log(failed?failed+' checks failed or could not be completed.':'All three checks passed in this run; not a certification or review score.');
 return failed;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)process.exitCode=(await runChecks())?1:0;
