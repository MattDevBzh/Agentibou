#!/usr/bin/env node
'use strict';
// No prompt, code, tool argument or response is ever persisted by this bridge.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
// Keep existing installations on the same store as their already-installed hooks.
function dataRoot(env = process.env, home = os.homedir()) {
  if (env.AGENTIBOU_HOME || env.AVATAI_HOME) return env.AGENTIBOU_HOME || env.AVATAI_HOME;
  const legacy = path.join(home, '.avatai');
  return fs.existsSync(legacy) ? legacy : path.join(home, '.agentibou');
}
const ROOT = dataRoot();
const STATES = new Set(['idle', 'thinking', 'working', 'done', 'waiting', 'error']);
function transcriptModel(file){
  if(typeof file!=='string'||!path.isAbsolute(file)||!file.endsWith('.jsonl'))return null;
  let fd;try{fd=fs.openSync(file,'r');const size=fs.fstatSync(fd).size,start=Math.max(0,size-128*1024),buffer=Buffer.alloc(size-start);fs.readSync(fd,buffer,0,buffer.length,start);const lines=buffer.toString('utf8').split('\n');if(start)lines.shift();for(const line of lines.reverse()){try{const e=JSON.parse(line);if(e.type==='assistant'&&typeof e.message?.model==='string')return e.message.model;}catch{}}}catch{}finally{if(fd!==undefined)fs.closeSync(fd);}return null;
}
function normalize(provider, state, input = {}) {
  // Vibe post_llm hooks report token usage through a pseudo-state that never
  // touches the session state machine (SessionStore rejects unknown states).
  const usageOnly = provider === 'vibe' && state === 'usage';
  if (!['claude', 'codex', 'copilot', 'copilot-cli', 'visualstudio', 'vibe'].includes(provider) || (!STATES.has(state) && !usageOnly)) throw new Error('Invalid event');
  const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
  // Vibe subagent events carry parent_session_id: attribute them to the parent
  // session so companion activity reflects the whole turn, subagents included.
  const parent = provider === 'vibe' && typeof input.parent_session_id === 'string' && input.parent_session_id ? input.parent_session_id : null;
  const session = parent || input.session_id || input.sessionId || input['thread-id'] || input.session || cwd;
  const rawModel=input.model||(provider==='claude'?transcriptModel(input.transcript_path):null);
  const model=typeof rawModel==='string'?rawModel.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,100):null;
  const event = { ...(model?{model}:{}), provider, state, session: String(session).slice(0, 250), project: path.basename(cwd).slice(0, 100), cwd, at: Date.now() };
  if (usageOnly) {
    const u = input.usage && typeof input.usage === 'object' ? input.usage : null;
    const total = u && Number.isFinite(u.total_tokens) && u.total_tokens >= 0 ? u.total_tokens
      : u && Number.isFinite(u.input_tokens) && u.input_tokens >= 0 && Number.isFinite(u.output_tokens) && u.output_tokens >= 0 ? u.input_tokens + u.output_tokens : null;
    // Token counts are metadata, never conversation content. Cap absurd values.
    if (total !== null) event.usageDelta = Math.min(Math.round(total), 100000000);
  }
  return event;
}
function emit(event) {
  const dir = path.join(ROOT, 'events');
  fs.mkdirSync(dir, {recursive:true, mode:0o700});
  const id = crypto.createHash('sha256').update(event.provider + ':' + event.session).digest('hex');
  // Vibe usage events live in their own file so they never overwrite the
  // session's latest state event between two watcher polls.
  const usageOnly = event.provider === 'vibe' && event.state === 'usage';
  const file = path.join(dir, id + (usageOnly ? '.usage' : '') + '.json');
  if (usageOnly) {
    // Cumulative count kept in the usage file: re-reads never double-count and
    // intermediate events are never lost. Concurrent writers may rarely
    // undercount; this is a companion display, not billing.
    let previous = 0;
    try { const prev = JSON.parse(fs.readFileSync(file, 'utf8')); if (Number.isFinite(prev.tokens) && prev.tokens >= 0) previous = prev.tokens; } catch {}
    const delta = Number.isFinite(event.usageDelta) && event.usageDelta > 0 ? event.usageDelta : 0;
    delete event.usageDelta;
    event.tokens = Math.min(previous + delta, 1000000000);
  }
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(event), {mode:0o600});
  fs.renameSync(temp, file);
}
function rpc(msg, session) {
  const ok = result => ({jsonrpc:'2.0', id:msg.id, result});
  if (msg.id === undefined) return null;
  if (msg.method === 'initialize') return ok({protocolVersion:'2024-11-05', capabilities:{tools:{}}, serverInfo:{name:'agentibou',version:'0.2.0'}, instructions:'Call agentibou_state with thinking while reasoning, working while executing tools, and done immediately before the final response. Use waiting if user input is needed and error on failure. This only animates a local companion.'});
  if (msg.method === 'ping') return ok({});
  if (msg.method === 'tools/list') return ok({tools:[{name:'agentibou_state',description:'Update the local desktop companion: thinking at task start, done before final response, waiting for user input, error on failure.',inputSchema:{type:'object',properties:{state:{type:'string',enum:[...STATES]}},required:['state'],additionalProperties:false}}]});
  if (msg.method === 'tools/call' && ['agentibou_state', 'avatai_state'].includes(msg.params?.name)) {
    try { emit(normalize('visualstudio', msg.params.arguments?.state, {session_id:session})); return ok({content:[{type:'text',text:'Companion updated.'}]}); }
    catch { return ok({isError:true,content:[{type:'text',text:'Unable to update companion.'}]}); }
  }
  return {jsonrpc:'2.0',id:msg.id,error:{code:-32601,message:'Method not found'}};
}
if (require.main === module) {
  if (process.argv[2] === 'mcp') {
    const session = crypto.randomUUID();
    const rl = readline.createInterface({input:process.stdin});
    rl.on('line', line => {
      try { const result = rpc(JSON.parse(line),session); if(result) process.stdout.write(JSON.stringify(result)+'\n'); }
      catch { process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})+'\n'); }
    });
  } else {
    let input = '';
    const timer = setTimeout(() => process.exit(0), 1500); timer.unref();
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => { input += chunk; if(input.length > 1048576) process.exit(0); });
    process.stdin.on('end', () => {
      try { emit(normalize(process.argv[2],process.argv[3],input.trim()?JSON.parse(input):{})); } catch {}
      // Observational hooks must never block the coding agent.
      clearTimeout(timer);
    });
  }
}
module.exports = {normalize, emit, rpc, dataRoot};
