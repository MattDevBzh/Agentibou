const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib');
const {spawnSync}=require('node:child_process');
const {normalize}=require('../scripts/bridge.cjs');
const {install}=require('../src/integrations.cjs');
const {SessionStore}=require('../src/state.cjs');
const {Watcher}=require('../src/watcher.cjs');
const {UsageStore}=require('../src/usage.cjs');
const {BUILTINS,CompanionLibrary,imageType}=require('../src/companions.cjs');
const {fileURLToPath}=require('node:url');

function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'agentibou-vibe-usage-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
const BRIDGE=path.resolve('scripts/bridge.cjs');
function runBridge(root,state,input){return spawnSync(process.execPath,[BRIDGE,'vibe',state],{input:JSON.stringify(input),env:{...process.env,AGENTIBOU_HOME:root}});}
function eventFile(root,session,usage=false){const id=require('node:crypto').createHash('sha256').update('vibe:'+session).digest('hex');return path.join(root,'events',id+(usage?'.usage':'')+'.json');}
function readEvent(root,session,usage=false){return JSON.parse(fs.readFileSync(eventFile(root,session,usage),'utf8'));}

test('vibe usage pseudo-state extracts token deltas and rejects invalid usage',()=>{
 const e=normalize('vibe','usage',{session_id:'s',cwd:'/tmp/p',usage:{total_tokens:1280,input_tokens:1200,output_tokens:80}});
 assert.equal(e.state,'usage');assert.equal(e.usageDelta,1280);assert.equal(e.session,'s');
 const fallback=normalize('vibe','usage',{session_id:'s',usage:{input_tokens:100,output_tokens:40}});
 assert.equal(fallback.usageDelta,140);
 const invalid=normalize('vibe','usage',{session_id:'s',usage:{total_tokens:-5}});
 assert.equal(invalid.usageDelta,undefined);
 const noUsage=normalize('vibe','usage',{session_id:'s'});
 assert.equal(noUsage.usageDelta,undefined);
 // The pseudo-state is exclusive to vibe: other providers still reject it.
 assert.throws(()=>normalize('claude','usage',{session_id:'s'}));
 assert.throws(()=>normalize('vibe','bogus',{session_id:'s'}));
 // No prompt or response content leaks into the event.
 const private_ = normalize('vibe','usage',{session_id:'s',cwd:'/tmp/p',usage:{total_tokens:10},response_text:'SECRET',prompt:'SECRET'});
 assert.ok(!JSON.stringify(private_).includes('SECRET'));
});

test('vibe subagent events are attributed to the parent session',()=>{
 const sub=normalize('vibe','working',{session_id:'sub-1',parent_session_id:'main-1',cwd:'/tmp/p'});
 assert.equal(sub.session,'main-1');
 const main=normalize('vibe','working',{session_id:'main-1',parent_session_id:null,cwd:'/tmp/p'});
 assert.equal(main.session,'main-1');
 // Other providers ignore parent_session_id.
 const claude=normalize('claude','working',{session_id:'sub-1',parent_session_id:'main-1',cwd:'/tmp/p'});
 assert.equal(claude.session,'sub-1');
});

test('bridge accumulates cumulative vibe tokens in a separate usage file',t=>{
 const root=temp(t);
 assert.equal(runBridge(root,'thinking',{session_id:'s1',cwd:'/tmp/p'}).status,0);
 assert.equal(fs.existsSync(eventFile(root,'s1',true)),false);
 assert.equal(runBridge(root,'usage',{session_id:'s1',cwd:'/tmp/p',usage:{total_tokens:100}}).status,0);
 assert.equal(readEvent(root,'s1',true).tokens,100);
 assert.equal(readEvent(root,'s1',true).state,'usage');
 // The state event file is untouched by usage events.
 assert.equal(readEvent(root,'s1').state,'thinking');
 assert.equal(readEvent(root,'s1').tokens,undefined);
 assert.equal(runBridge(root,'usage',{session_id:'s1',cwd:'/tmp/p',usage:{total_tokens:50}}).status,0);
 assert.equal(readEvent(root,'s1',true).tokens,150);
 assert.equal(runBridge(root,'done',{session_id:'s1',cwd:'/tmp/p',response_text:'SECRET',prompt:'SECRET'}).status,0);
 assert.equal(readEvent(root,'s1').state,'done');
 assert.equal(readEvent(root,'s1',true).tokens,150);
 // Subagent usage is attributed to the parent session file.
 assert.equal(runBridge(root,'usage',{session_id:'sub-1',parent_session_id:'s1',cwd:'/tmp/p',usage:{total_tokens:30}}).status,0);
 assert.equal(readEvent(root,'s1',true).tokens,180);
 assert.equal(fs.readdirSync(path.join(root,'events')).length,2);
 // No prompt or response content is persisted in either file.
 for(const name of fs.readdirSync(path.join(root,'events')))assert.ok(!fs.readFileSync(path.join(root,'events',name),'utf8').includes('SECRET'));
});

test('usage pseudo-state never reaches the session state machine',t=>{
 const root=temp(t),store=new SessionStore(),usage=new UsageStore(path.join(root,'no-claude'),path.join(root,'no-vibe'));
 const watcher=new Watcher(store,root,path.join(root,'no-codex'),usage);
 runBridge(root,'thinking',{session_id:'s1',cwd:'/tmp/p'});
 runBridge(root,'usage',{session_id:'s1',cwd:'/tmp/p',usage:{total_tokens:100}});
 watcher.poll();
 // Session state comes from real events only; the usage event is ignored by accept.
 assert.equal(store.sessions.get('vibe:s1').state,'thinking');
 assert.equal(usage.vibeSessions.get('s1').value,100);
 // Re-reading the same file is idempotent (absolute value, not a delta).
 watcher.poll();watcher.poll();
 assert.equal(usage.vibeSessions.get('s1').value,100);
 runBridge(root,'usage',{session_id:'s1',cwd:'/tmp/p',usage:{total_tokens:25}});
 watcher.poll();
 assert.equal(usage.vibeSessions.get('s1').value,125);
 assert.equal(store.sessions.get('vibe:s1').state,'thinking');
 runBridge(root,'done',{session_id:'s1',cwd:'/tmp/p'});
 watcher.poll();
 assert.equal(store.sessions.get('vibe:s1').state,'done');
 assert.equal(usage.vibeSessions.get('s1').value,125);
});

test('vibe plan is read from the latest whoami cache entry without identifiers',t=>{
 const root=temp(t),vibeHome=path.join(root,'vibe');fs.mkdirSync(vibeHome,{recursive:true});
 fs.writeFileSync(path.join(vibeHome,'whoami_cache.json'),JSON.stringify({
  'old-key':{format:4,stored_at_timestamp:1000,payload:{plan_name:'OLD',plan_type:'chat',organization_id:'secret-org'}},
  'new-key':{format:4,stored_at_timestamp:2000,payload:{plan_name:'INDIVIDUAL',plan_type:'chat',organization_id:'secret-org',customer_id:'secret-customer'}}
 }));
 const usage=new UsageStore(path.join(root,'no-claude'),vibeHome);
 usage.poll();
 const items=usage.snapshot('vibe','none',Date.now());
 const plan=items.find(i=>i.key==='vibe-plan');
 assert.ok(plan);assert.equal(plan.value,'Vibe · INDIVIDUAL');assert.equal(plan.unit,'text');
 assert.ok(!JSON.stringify(plan).includes('secret-'));
 // Missing or malformed cache never throws and yields no plan.
 fs.writeFileSync(path.join(vibeHome,'whoami_cache.json'),'{broken');
 const usage2=new UsageStore(path.join(root,'no-claude'),vibeHome);
 usage2.poll();
 assert.equal(usage2.snapshot('vibe','none',Date.now()).length,0);
});

test('vibe snapshot combines plan and per-conversation tokens',t=>{
 const root=temp(t),vibeHome=path.join(root,'vibe');fs.mkdirSync(vibeHome,{recursive:true});
 fs.writeFileSync(path.join(vibeHome,'whoami_cache.json'),JSON.stringify({k:{stored_at_timestamp:2000,payload:{plan_name:'PRO',plan_type:'chat'}}}));
 const usage=new UsageStore(path.join(root,'no-claude'),vibeHome);
 const now=Date.now();
 usage.observeVibe({provider:'vibe',session:'a',project:'Proj',tokens:500,at:now-1000},now);
 usage.observeVibe({provider:'vibe',session:'b',project:'Proj',tokens:900,at:now},now);
 usage.poll(now);
 const focused=usage.snapshot('vibe','a',now);
 assert.deepEqual(focused.map(i=>i.key),['vibe-plan','conversation']);
 assert.equal(focused[1].value,500);
 // Without a session, the most recent conversation is shown.
 const recent=usage.snapshot('vibe',undefined,now);
 assert.equal(recent.find(i=>i.key==='conversation').value,900);
 // Older observations never overwrite newer ones.
 usage.observeVibe({provider:'vibe',session:'b',project:'Proj',tokens:100,at:now-5000},now);
 assert.equal(usage.vibeSessions.get('b').value,900);
 // Other providers are unaffected.
 assert.equal(usage.snapshot('copilot',undefined,now).length,0);
 assert.equal(usage.snapshot('visualstudio',undefined,now).length,0);
});

test('vibe hooks include usage capture and main-only completion',t=>{
 const home=temp(t);
 const result=install('vibe',{home,root:path.join(home,'.agentibou'),exe:process.execPath,bridge:BRIDGE});
 const content=fs.readFileSync(result.file,'utf8');
 const postLlm=content.match(/name = "agentibou-post-llm"[\s\S]*?command = ("(?:[^"\\]|\\.)*")/);
 assert.ok(postLlm,'post_llm hook missing');
 assert.ok(JSON.parse(postLlm[1]).includes("'usage'"));
 const postAgent=content.match(/name = "agentibou-post-agent"[\s\S]*?(?=\[\[hooks\]\]|$)/);
 assert.ok(postAgent[0].includes('match = "main"'),'post_agent must match main only');
 assert.ok(postAgent[0].includes('type = "post_agent"'));
});

test('misty companion ships as a valid 1536x1872 PNG with drawn frames',()=>{
 const misty=BUILTINS.find(p=>p.name==='Misty');
 assert.ok(misty,'Misty missing from BUILTINS');
 assert.ok(/^[0-9a-f-]{36}$/.test(misty.id));
 const file=path.resolve('src/assets',misty.file);
 const png=fs.readFileSync(file);
 assert.equal(imageType(png),'png');
 assert.ok(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
 // Parse chunks and verify IHDR dimensions.
 let pos=8,idat=[],width=0,height=0;
 while(pos<png.length){const len=png.readUInt32BE(pos),type=png.toString('ascii',pos+4,pos+8);
  if(type==='IHDR'){width=png.readUInt32BE(pos+8);height=png.readUInt32BE(pos+12);}
  if(type==='IDAT')idat.push(png.subarray(pos+8,pos+8+len));
  pos+=12+len;}
 assert.equal(width,1536);assert.equal(height,1872);
 const raw=zlib.inflateSync(Buffer.concat(idat));
 assert.equal(raw.length,(1536*4+1)*1872);
 const alpha=(x,y)=>raw[y*(1536*4+1)+1+x*4+3];
 // Body pixels exist in every used frame; unused rows stay fully transparent.
 for(const [col,row] of [[0,0],[5,0],[2,4],[4,5],[3,7],[5,8]])assert.ok(alpha(col*192+96,row*208+128)>0,`frame ${col},${row} empty`);
 for(let y=208;y<4*208;y++)for(let x=0;x<1536;x+=7)assert.equal(alpha(x,y),0,`row 1-3 not transparent at ${x},${y}`);
 for(let y=6*208;y<7*208;y++)for(let x=0;x<1536;x+=7)assert.equal(alpha(x,y),0,`row 6 not transparent at ${x},${y}`);
 // The library lists Misty with a loadable image URL.
 const lib=new CompanionLibrary(fs.mkdtempSync(path.join(os.tmpdir(),'agentibou-misty-')),path.resolve('src/assets/vic.webp'));
 const listed=lib.list().find(p=>p.name==='Misty');
 assert.ok(listed&&listed.builtin);
 assert.ok(fs.statSync(fileURLToPath(listed.imageUrl)).size>0);
});
