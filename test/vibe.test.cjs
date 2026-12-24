const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {install,removeTomlHookBlocks}=require('../src/integrations.cjs');
const {SessionStore}=require('../src/state.cjs');
const {Watcher}=require('../src/watcher.cjs');
const {normalize}=require('../scripts/bridge.cjs');
const {cleanSelection,visibleProviders,PROVIDERS}=require('../src/companions.cjs');
const {PET_PROVIDERS}=require('../src/pet-layout.cjs');
const {destination}=require('../src/navigation.cjs');

function options(t){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'agentibou-vibe-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 return {home,root:path.join(home,"Matt's $data `literal`"),exe:process.execPath,bridge:path.resolve('scripts/bridge.cjs')};
}

test('vibe is registered as a provider everywhere',()=>{
 assert.ok(PROVIDERS.includes('vibe'));
 assert.ok(PET_PROVIDERS.includes('vibe'));
 const e=normalize('vibe','thinking',{session_id:'vibe-session',cwd:'/tmp/project',model:'mistral-medium-3.5'});
 assert.equal(e.provider,'vibe');
 assert.equal(e.session,'vibe-session');
 assert.equal(e.model,'mistral-medium-3.5');
 assert.equal(e.project,'project');
});

test('Vibe installer writes valid hooks.toml and is idempotent',t=>{
 const opts=options(t);
 const first=install('vibe',opts),before=fs.readFileSync(first.file,'utf8');
 install('vibe',opts);
 assert.equal(fs.readFileSync(first.file,'utf8'),before);
 assert.equal(first.file,path.join(opts.home,'.vibe','hooks.toml'));
 // All 9 expected hooks are present.
 for(const name of ['agentibou-pre-agent','agentibou-pre-tool','agentibou-post-tool','agentibou-post-agent','agentibou-post-llm','agentibou-waiting','agentibou-error','agentibou-session-start','agentibou-session-end']){
  assert.ok(before.includes(`name = "${name}"`),`missing hook ${name}`);
 }
 // Backup was created on second install.
 assert.ok(fs.readdirSync(path.dirname(first.file)).some(n=>n.startsWith('hooks.toml.agentibou-backup-')));
});

test('Vibe installer preserves unrelated hooks and content',t=>{
 const opts=options(t),file=path.join(opts.home,'.vibe','hooks.toml');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const existing='# My personal Vibe hooks\n\n[[hooks]]\nname = "my-lint"\ntype = "post_agent"\ncommand = "eslint --quiet ."\ntimeout = 60.0\n\n[other_section]\nkey = "value"\n';
 fs.writeFileSync(file,existing);
 install('vibe',opts);
 const result=fs.readFileSync(file,'utf8');
 assert.ok(result.includes('name = "my-lint"'));
 assert.ok(result.includes('command = "eslint --quiet ."'));
 assert.ok(result.includes('[other_section]'));
 assert.ok(result.includes('key = "value"'));
 assert.ok(result.includes('# My personal Vibe hooks'));
 assert.ok(result.includes('name = "agentibou-pre-agent"'));
});

test('Vibe installer replaces only its own hooks on reinstall',t=>{
 const opts=options(t),file=path.join(opts.home,'.vibe','hooks.toml');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const existing='[[hooks]]\nname = "my-hook"\ntype = "pre_agent"\ncommand = "echo hello"\n';
 fs.writeFileSync(file,existing);
 install('vibe',opts);
 const afterFirst=fs.readFileSync(file,'utf8');
 // Simulate an older version of our hooks with a different command.
 const older=afterFirst.replace(/agentibou-pre-agent/g,'agentibou-old-hook');
 fs.writeFileSync(file,older);
 install('vibe',opts);
 const afterSecond=fs.readFileSync(file,'utf8');
 assert.ok(afterSecond.includes('name = "my-hook"'));
 assert.ok(afterSecond.includes('name = "agentibou-pre-agent"'));
 assert.ok(!afterSecond.includes('agentibou-old-hook'));
});

test('Vibe installer refuses hooks.toml with unowned agentibou references',t=>{
 const opts=options(t),file=path.join(opts.home,'.vibe','hooks.toml');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 // A hook named agentibou-* but without our marker comment.
 fs.writeFileSync(file,'[[hooks]]\nname = "agentibou-custom"\ntype = "pre_agent"\ncommand = "echo manual"\n');
 assert.throws(()=>install('vibe',opts),/ne porte pas le marqueur/);
 // The file must be untouched.
 assert.ok(fs.readFileSync(file,'utf8').includes('agentibou-custom'));
});

test('Vibe installer refuses when agentibou appears outside hook blocks',t=>{
 const opts=options(t),file=path.join(opts.home,'.vibe','hooks.toml');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,'# agentibou is great\n[section]\nkey = "agentibou"\n');
 assert.throws(()=>install('vibe',opts),/hors de ses blocs gérés/);
});

test('removeTomlHookBlocks correctly identifies and removes owned blocks',()=>{
 const content=[
  '# comment',
  '[[hooks]]',
  '# agentibou-managed',
  'name = "agentibou-pre-agent"',
  'type = "pre_agent"',
  'command = "ELECTRON_RUN_AS_NODE=1 \'/root/bridge.cjs\' vibe thinking"',
  '',
  '[[hooks]]',
  'name = "other"',
  'type = "post_agent"',
  'command = "echo hi"',
  '',
  '[section]',
  'key = "value"'
 ].join('\n');
 const result=removeTomlHookBlocks(content,'agentibou-');
 assert.ok(!result.includes('agentibou-pre-agent'));
 assert.ok(result.includes('name = "other"'));
 assert.ok(result.includes('[section]'));
 assert.ok(result.includes('# comment'));
});

test('removeTomlHookBlocks throws on agentibou block without marker',()=>{
 const content='[[hooks]]\nname = "agentibou-manual"\ntype = "pre_agent"\ncommand = "echo manual"\n';
 assert.throws(()=>removeTomlHookBlocks(content,'agentibou-'),/ne porte pas le marqueur/);
});

test('generated Vibe hooks reach watcher with metadata only',{skip:process.platform==='win32'},t=>{
 const opts=options(t);
 const result=install('vibe',opts);
 const content=fs.readFileSync(result.file,'utf8');
 const store=new SessionStore(),watcher=new Watcher(store,opts.root,path.join(opts.home,'no-codex'));
 // Extract the pre_agent command (a TOML basic string) and decode it.
 const match=content.match(/name = "agentibou-pre-agent"[\s\S]*?command = ("(?:[^"\\]|\\.)*")/);
 assert.ok(match,'pre_agent command not found');
 const cmd=JSON.parse(match[1]);
 const payload=JSON.stringify({
  hook_event_name:'pre_agent',
  session_id:'vibe-test-session',
  cwd:opts.home,
  prompt:'PRIVATE_PROMPT',
  agent_name:'default',
  turn_id:'turn-1'
 });
 const r=spawnSync('/bin/sh',['-c',cmd],{
  input:payload,
  env:{...process.env},
  timeout:5000
 });
 assert.equal(r.status,0,r.stderr.toString());
 watcher.poll();
 const session=store.sessions.get('vibe:vibe-test-session');
 assert.ok(session,'session not found');
 assert.equal(session.state,'thinking');
 assert.equal(session.provider,'vibe');
 // No private data persisted.
 for(const file of fs.readdirSync(path.join(opts.root,'events'))){
  const text=fs.readFileSync(path.join(opts.root,'events',file),'utf8');
  assert.ok(!text.includes('PRIVATE_'));
 }
});

test('Vibe companion assignments and navigation work independently',()=>{
 const catalog=[{id:'vic'},{id:'toktokette'}];
 const selection=cleanSelection({mode:'per-tool',assignments:{vibe:'toktokette',claude:'vic'}},catalog);
 assert.equal(selection.assignments.vibe,'toktokette');
 assert.ok(visibleProviders([],selection).includes('vibe'));
 assert.ok(PET_PROVIDERS.includes('vibe'));
 const event=normalize('vibe','done',{session_id:'vibe-session',cwd:'/tmp/project'});
 assert.equal(event.session,'vibe-session');
 assert.equal(destination(event).kind,'folder');
});

test('Vibe notification hooks map approval_requested and turn_failed',t=>{
 const opts=options(t);
 const result=install('vibe',opts);
 const content=fs.readFileSync(result.file,'utf8');
 assert.ok(content.includes('name = "agentibou-waiting"'));
 assert.ok(content.includes('match = "approval_requested"'));
 assert.ok(content.includes('name = "agentibou-error"'));
 assert.ok(content.includes('match = "turn_failed"'));
 // Verify the waiting hook command contains 'waiting' state.
 const waitingMatch=content.match(/name = "agentibou-waiting"[\s\S]*?command = ("(?:[^"\\]|\\.)*")/);
 assert.ok(waitingMatch);
 const waitingCmd=JSON.parse(waitingMatch[1]);
 assert.ok(waitingCmd.includes('waiting'));
 const errorMatch=content.match(/name = "agentibou-error"[\s\S]*?command = ("(?:[^"\\]|\\.)*")/);
 assert.ok(errorMatch);
 const errorCmd=JSON.parse(errorMatch[1]);
 assert.ok(errorCmd.includes('error'));
});
