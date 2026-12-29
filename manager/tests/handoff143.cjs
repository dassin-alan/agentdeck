// Extract the same modules shipped in the candidate. No profiles or live operations.
const pre=require('fs').readFileSync('tests/r142.cjs','utf8').split('for(const [label,dt]')[0]
const {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}=Function('require',pre+';return {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}')(require)

for(const offset of [0,511,512,513,4096,60000])for(const diagnostic of ['Request timed out after send','远端结果未知','connection reset','{"outcome":"UNKNOWN"}'])test('tool '+offset+' '+diagnostic,()=>{
 const x=scenario()
 x.w.turnItems.push({runId:x.run.id,type:'command_execution',status:'failed',completedAt:utc(now),exitCode:1,output:'x'.repeat(offset)+'\n'+diagnostic})
 x.tick();assert.equal(x.calls.length,0)
})
for(const [output,status,exitCode,blocked] of [['说明：禁止重放结果未知的操作。','failed',1,false],['{"status":"pending"}','completed',0,false],['ok','failed',2,true]])test('stdout '+output,()=>{
 const x=scenario()
 x.w.turnItems.push({runId:x.run.id,type:'command_execution',status,completedAt:utc(now),exitCode,output,outputOmitted:blocked})
 assert.equal(r11Guard(x.w,x.run),blocked?'tools':'')
})
const cut=take(rt,'if(t.commandId==="r11-cut:"','else if(r11Cut.has(t.runId))')
const resume=take(rt,'if(p.commandId==="r11-resume:"','if(p.dispatchMode.type!==')
const guard=';function* r142Handle(S,t,OrchestratorDispatchError){const p=t;'+cut+resume+';return true}'
const withGuard=fixture.replace("code+';return {r11Worker", "code+guard+';return {r11Worker,handle:r142Handle")
  .replace('const {r11Worker,','const {r11Worker,handle,')
const make=Function('require','guard',withGuard+';return {scenario,eff,r11Worker,handle,r11Router}')
for(const mode of ['cut','resume'])for(const reason of ['approved','policy','project','target','quota','source','source_healthy','generation','disabled','model','expired','remove'])test('commit '+mode+reason,()=>{
 const {scenario,eff,r11Worker,handle,r11Router}=make(require,guard)
 const x=scenario(),accepted=[],entered=[]
 Object.assign(x.w.thread,{id:x.s.id,projectId:x.s.projectId})
 let ps=x.providers,reads=0
 const worker=r11Worker({getShellSnapshot:()=>eff({threads:[x.s]}),getThreadProjection:()=>eff(x.w)},
  {dispatch:function*(command){
     const host={getThreadProjection:()=>{entered.push(command.type)
      if(reason==='policy')x.cfg.enabled=false
      if(reason==='project')x.w.thread.projectId='other'
      ps=structuredClone(ps)
      if(reason==='target'||reason==='source') ps[reason==='source'?0:1].auth={status:'authenticated',workspaceId:'mockNew',email:'mock-placeholder'}
      if(reason==='generation')ps[1].auth.sessionGeneration='2'
      if(reason==='disabled')ps[1].enabled=false
      if(reason==='model')ps[1].models=[]
      if(reason==='expired')ps[1].usageLimits.checkedAt=iso(now-3000000)
      if(reason==='remove')ps.splice(1,1)
      if(reason==='quota') ps[1].usageLimits.windows[0].usedPercent=100
      if(reason==='source_healthy') ps[0].usageLimits.windows[0].usedPercent=10
      return eff(x.w)}}
     const ok=yield*handle(host,command,function Rejection(){return eff(false)})
     if(ok)accepted.push(command.type)
  }},{get getSettings(){return eff({r11Policy:JSON.stringify(x.policy)})}},{get getProviders(){reads++;return eff(ps)}})
 if(mode==='resume')fail(x)
 assert(worker().next().done)

 assert.equal(entered.length,1)
 assert.equal(accepted.length,reason==='approved'||(mode==='resume'&&reason==='source_healthy')?1:0)
})
test('reject before execution, fresh cut after clear',()=>{
const cut=take(rt,'if(t.commandId==="r11-cut:"','else if(r11Cut.has(t.runId))')
const guard=';function* r142Handle(S,t,OrchestratorDispatchError){'+cut+';return true}'
const withGuard=fixture.replace("code+';return {r11Worker", "code+guard+';return {r11Worker,handle:r142Handle").replace('const {r11Worker,','const {r11Worker,handle,').replace('function r111Mark(){}','function r111Mark(id,phase){globalThis.phases.push(phase)}')
globalThis.phases=[]
{const {scenario,eff,r11Worker,handle,stops}=Function('require','guard',withGuard+';return {scenario,eff,r11Worker,handle,stops}')(require,guard)
const x=scenario(), receipts=new Map, attempted=[], applied=[]
Object.assign(x.w.thread,{id:x.s.id,projectId:x.s.projectId})
const worker=r11Worker({getShellSnapshot:()=>eff({threads:[x.s]}),getThreadProjection:()=>eff(x.w)},
{dispatch:function*(command){
 attempted.push(command.commandId);if(receipts.has(command.commandId))throw Error('PreviouslyRejected')
 const host={getThreadProjection:()=>{if(attempted.length===1)x.w.turnItems.push({type:'command_execution',status:'running',runId:x.run.id}); return eff(x.w)}}
 const ok=yield*handle(host,command,function Rejection(){return eff(false)})
 if(!ok){receipts.set(command.commandId,'rejected');throw Error('reject')}
 applied.push(command.type)
}},{get getSettings(){return eff({r11Policy:JSON.stringify(x.policy)})}},{get getProviders(){return eff(x.providers)}})

 assert.throws(()=>worker().next(),/reject/);worker().next()
 Object.assign(x.w.turnItems[0],{status:'completed',exitCode:0,completedAt:utc(now)})
 worker().next();assert.equal(attempted.length,2);assert.notEqual(attempted[0],attempted[1]);assert.deepEqual(applied,['run.interrupt']);assert(!stops.has(x.run.id))}
})
const cp=Function(take(chat,'function r8Router(','function LocalQuotaDock(')+';return {r10Checkpoint,r8API}')()
{
const {scenario,r11Router,r11Guard}=Function("require",fixture+';return {scenario,r11Router,r11Guard}')(require)
for(const kind of ['prior','current','prior interrupted','idle','failed','unrelated','clear'])for(const link of ['restartContinuationOfRunId','usageLimitContinuationOfRunId'])test('checkpoint '+link+kind,()=>{
 const x=scenario();fail(x); x.run.ordinal=2
 const old={...x.run,id:'old',ordinal:1,status:'interrupted',completedAt:utc(now-5000)}
 x.w.runs.unshift(old)
 if(kind!=='unrelated')x.run[link]='old'
 if(kind==='idle'||kind==='failed')x.w.subagents.push({id:'job',runId:x.run.id,status:kind,origin:'app_owned',completedAt:utc(now-1500),completionDelivery:{state:'acknowledged',observedByRunId:x.run.id}})
 else if(kind!=='clear')x.w.turnItems.push({type:'dynamic_tool',runId:kind==='current'?x.run.id:'old',status:kind==='prior interrupted'?'interrupted':'failed',completedAt:utc(now-5000),output:{outcome:'UNKNOWN'}})
 const rows=r11Router.rows(x.providers,x.run.modelSelection)
 const selected={...x.run.modelSelection,instanceId:'codex_b'}
 const c={workers:x.w.subagents,items:x.w.turnItems,runs:x.w.runs,resumeId:x.run.id,canResume:true,failure:'usage_limit'}
 const r=cp.r10Checkpoint(c,selected,rows,x.cfg,false)
 assert.equal(r.ready,kind==='unrelated'||kind==='clear')
})
}

for(const status of ['refused','unknown','failed','accepted','observed'])for(const end of [42000,73000,120000,300000])test('late receipt '+status+end,()=>{
 const orig=Date.now
 try{
globalThis.waiting=new Map;globalThis.reads=0;globalThis.phases=[]
const dyn=fixture.replace('function r111Hydrate(){}','function r111Hydrate(pending,sent){sent.add(globalThis.aid);globalThis.sent=sent;r114Waiting.set(globalThis.aid,{details:{thread:\'t\',project:\'p\'},outcome:\'absent\',at:Date.now()})};const r114Waiting=globalThis.waiting;function r114Receipt(){globalThis.reads++;return globalThis.result143}').replace('function r111Mark(){}','function r111Mark(id,phase){globalThis.phases.push(phase)}')
const d=Function('require',dyn+';return {scenario,eff,r11Worker,stops}')(require)
const x=d.scenario();globalThis.aid=x.run.id;x.end()

 globalThis.result143=status
 for(const t of [0,11000,end]){Date.now=()=>now+t;x.tick()}
 assert.equal(reads,1);assert.equal(waiting.size,0)
 const ok=['accepted','observed'].includes(status)
 assert.equal(sent.has(aid),ok);assert.deepEqual(phases,[ok?'sent':status==='refused'?'refused':'review'])
 assert.equal(x.calls.length,0)
 }finally{Date.now=orig}
})
test('thread.stop preserves previous delivered transfers',()=>{
const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(':memory:');db.exec("PRAGMA temp_store=MEMORY; CREATE TABLE handoff(id TEXT PRIMARY KEY,phase TEXT,at INTEGER,target TEXT,workers TEXT)")
const stop=take(rt,'for(const r of w11.runs)if(r11Cut.has(r.id))','v=yield*Jr(t,p,m)')
const mk=()=>Function('r111Journal','r113Chain', 'const r11Stops=new Set(),r11Cut=new Map();'+take(rt,'function r111Mark(','function r114Receipt(')+';return {r111Hydrate,r111Mark,r11Cut,stop(w11){'+stop+'}}')(()=>db,r113Chain)
const a=mk()
a.r111Mark('a','sent','codex_b')
a.r111Mark('b','sent','codex_c')
a.r111Mark('c','cut','codex_b')
const sent=new Set(),b=mk()
b.r111Hydrate(new Map(),sent)
const rows=()=>db.prepare("SELECT id,phase FROM handoff").all().map(x=>x.id+'='+x.phase)
console.log('before stop',rows(),[...sent])
b.stop({runs:[{id:'a',status:'interrupted'},{id:'b',status:'interrupted'},{id:'c',status:'running'}]})
const other=new Set();mk().r111Hydrate(new Map(),other)
console.log('after stop, hydrate',rows(),[...other]);assert.deepEqual([...other],['a','b']);assert(rows().includes('c=stopped'));db.close()
})

// Exercise the exact read-only SQL using in-memory SQLite. Never open a user DB.
for(const [state,expected] of Object.entries({
 accepted:"accepted",rejected:"refused",pending:"unknown",wrongType:"unknown",
 foreign:"unknown",wrongKind:"unknown",badSchema:"unknown",absent:"absent",message:"observed",
 run:"observed",wrongMessage:"absent",wrongRun:"absent",other:"absent",foreignRejected:"unknown"
}))test('journal receipt '+state,()=>{
 const {DatabaseSync}=require('node:sqlite')
 let closed=false
 class DB extends DatabaseSync {
  constructor(file,options){
   assert.equal(options.readOnly,true)
   super(':memory:')
   if(state==='badSchema')return
   this.exec('CREATE TABLE orchestration_command_receipts(command_id TEXT,command_type TEXT,aggregate_kind TEXT,aggregate_id TEXT,status TEXT);'+
   'CREATE TABLE orchestration_v2_projection_messages(message_id TEXT,thread_id TEXT);CREATE TABLE orchestration_v2_projection_runs(thread_id TEXT,payload_json TEXT)')
   if(['message','wrongMessage'].includes(state))this.prepare('INSERT INTO orchestration_v2_projection_messages VALUES(?,?)').run('r11-resume:r',state==='message'?'t':'u')
   else if(['run','wrongRun'].includes(state))this.prepare('INSERT INTO orchestration_v2_projection_runs VALUES(?,?)').run(state==='run'?'t':'u',JSON.stringify({manualContinuationOfRunId:'r'}))
   else if(state!=='absent')this.prepare('INSERT INTO orchestration_command_receipts VALUES(?,?,?,?,?)').run(state==='other'?'r11-resume:s':'r11-resume:r',state==='wrongType'?'run.interrupt':'message.dispatch',state==='wrongKind'?'project':'thread',state.startsWith('foreign')?'u':'t',state==='foreignRejected'?'rejected':['pending','rejected'].includes(state)?state:'accepted')
  }
  close(){closed=true;super.close()}
 }
 const read=Function('process',take(rt,'function r114Receipt(','const r114Waiting=')+';return r114Receipt')({argv:['--base-dir','_synthetic_'],getBuiltinModule:k=>k==='node:sqlite'?{DatabaseSync:DB}:require(k)})
 assert.equal(read('r','t'),expected)
 assert(closed)
})
