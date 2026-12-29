// Exercise the shipped scheduler and the *outer* dispatch predicate, without real providers or a journal.
const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const asset=name=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(name+'-')),'utf8')
const rt=asset('runtimeLayer'),chat=asset('ChatView'),owner=asset('ownerWindow')
const take=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j)}
const utc=Function('Yl','mc','Nc','const '+take(owner,'q_='+String.fromCharCode(96)+'~effect/DateTime',',Xse=')+','+
 take(owner,'t1=e=>new Date(e.epochMilliseconds)',',n1=')+','+take(owner,'$_=e=>{let t=Object.create(Yse)',',e1=')+';return $_')(Symbol(),Symbol(),Symbol())
const more='r112Policy,r112Duplicate,r11Cut,r11Guard,r113Chain'
const fixture=fs.readFileSync('tests/worker.cjs','utf8').split('for(const fn of')[0]
 .replace('stops}=',more+',stops}=').replace('stops:r11Stops',more+',stops:r11Stops')
const {scenario,eff,r11Worker,r112Policy,r112Duplicate,r11Cut,r11Guard,r113Chain}=Function('require',fixture+';return {scenario,eff,r11Worker,'+more+'}')(require)
const front=Function(take(chat,'function r8Router(','function LocalQuotaDock(')+';return {r132Confirmed,r132Rank,r112Explain}')()
const now=Date.now(),iso=t=>new Date(t).toISOString()
function fail(x){
 x.run.status=x.s.status='failed'
 x.s.lastErrorClass='usage_limit'
 x.s.latestRunCompletedAt=x.run.completedAt=utc(Date.now())
}
for(const [label,dt] of [['Effect UTC',utc],['ISO',iso],['epoch',Number],['Date',t=>new Date(t)]]){
 test(label+' quota failure resumes once',()=>{
  const x=scenario();fail(x);x.s.latestRunCompletedAt=x.run.completedAt=dt(now)
  x.tick();x.tick();assert.deepEqual(x.calls.map(o=>o.type),['message.dispatch'])
 })
 test(label+' startup and snooze',()=>{
  for(const [age,snoozed,want] of [[500,false,0],[9000,true,0],[9000,false,1]]){
   const x=scenario();x.run.startedAt=dt(now-age);if(snoozed)x.w.thread.snoozedUntil=dt(now+120000)
   x.tick();assert.equal(x.calls.length,want,'age '+age+' snoozed '+snoozed)
  }
 })
 test(label+' cap, cooldown, front confirmation and rank',()=>{
  const runs=[1,2,3].map(i=>({id:'r'+i,providerInstanceId:'p'+i,status:'failed',manualContinuationOfRunId:'p',completedAt:dt(now-i*60000)}))
  const rank=r112Policy({runs},{id:'new'},now,new Set(runs.map(x=>x.id)))
  assert(rank.limit);assert.deepEqual([...rank.skipped],['p1','p2','p3'])
  assert.deepEqual([...front.r132Rank({runs},runs.map(x=>({id:x.providerInstanceId,identity:x.id}))).skipped],['p1','p2','p3'])
  const old={id:'r',ordinal:1,status:'interrupted',providerInstanceId:'a',modelSelection:{model:'m'}}
  const next={...old,id:'n',ordinal:2,manualContinuationOfRunId:'r',status:'running',providerInstanceId:'b',startedAt:dt(now)}
  assert(front.r132Confirmed({phase:'sent',id:'r',source:'a',target:'b'},[old,next]))
 })
}
test('unreadable time never authorizes interruption',()=>{
 for(const bad of [true,{},'invalid',{epochMilliseconds:Infinity},{epochMilliseconds:9e15}]){
  for(const target of ['start','snooze']){
   const x=scenario()
   if(target==='start')x.run.startedAt=bad;else x.w.thread.snoozedUntil=bad
   x.tick();assert.equal(x.calls.length,0,target)
  }
 }
})
test('native quota timestamps work in both router copies',async()=>{
 for(const src of [chat,rt]){
  const router=Function('r11Digest',take(src,'function r8Router(','function r113Config')+';return r8Router()')(require('node:crypto').createHash)
  const x=scenario()
  for(const p of x.providers){
   p.usageLimits.checkedAt=utc(now)
   for(const w of p.usageLimits.windows)w.resetsAt=utc(now+90000)
  }
  const rows=await router.rows(x.providers,x.run.modelSelection,now)
  assert(rows[0].low5h&&rows[1].eligible)
 }
})
test('unknown tool outcome blocks cut, failure recovery and resume after cut',()=>{
 for(const phase of ['running','failed','interrupted'])for(const status of ['completed','failed']){
  for(const output of [{outcome:'UNKNOWN',message:'request timed out after send'},'{"outcome":"unknown"}',{result:{outcome:'UNKNOWN'}},{code:'ETIMEDOUT'},'Request timed out after send']){
   const x=scenario()
   if(phase==='interrupted'){x.tick();x.end()}
   if(phase==='failed')fail(x)
   x.w.turnItems.push({type:'dynamic_tool',runId:x.run.id,status,completedAt:utc(now-6000),output})
   assert.equal(r11Guard(x.w,x.run),'tools')
   x.tick();assert.equal(x.calls.length,phase==='interrupted'?1:0)
  }
 }
})
test('uncertain outcomes on earlier linked runs stay blocked, explicit rejection is terminal',()=>{
 const x=scenario()
 x.run.restartContinuationOfRunId='a';x.w.runs.unshift({id:'a',ordinal:0,status:'interrupted'})
 const item={type:'mcp_tool_call',runId:'a',status:'failed',completedAt:utc(now-5000),output:{outcome:'UNKNOWN'}}
 x.w.turnItems.push(item);x.tick();assert.equal(x.calls.length,0)
 item.output={outcome:'REJECTED',message:'rejected before execution'};x.tick();assert.equal(x.calls.length,1)
})
test('structured transport errors take precedence over generic failure labels',()=>{
 for(const extra of [{errorCode:'ETIMEDOUT'},{reason:'Request timed out after send'},
   {details:{outcome:'UNKNOWN'}},{error:{code:'ECONNRESET'}},{cause:{errorCode:'DEADLINE_EXCEEDED'}}]){
  const x=scenario();x.w.turnItems.push({type:'dynamic_tool',runId:x.run.id,status:'failed',completedAt:utc(now),output:{outcome:'failed',...extra}})
  x.tick();assert.equal(x.calls.length,0,JSON.stringify(extra))
 }
})
test('failure with a timestamp but no execution receipt holds risky operations',()=>{
 const x=scenario(),failed={runId:x.run.id,status:'failed',completedAt:utc(now)}
 for(const type of ['command_execution','file_change','dynamic_tool','mcp_tool_call']){
  x.w.turnItems=[{...failed,type,outputOmitted:true}]
  assert.equal(r11Guard(x.w,x.run),'tools',type)
  x.w.turnItems=[{...failed,type,toolNonExecutionKind:'declined'}]
  assert.equal(r11Guard(x.w,x.run),'',type)
 }
 x.w.turnItems=[{...failed,type:'command_execution',exitCode:2,output:'bad input'}]
 assert.equal(r11Guard(x.w,x.run),'')
})
test('successful tool payloads discussing timeouts do not falsely suppress handoff',()=>{
 const x=scenario()
 x.w.turnItems=[{type:'dynamic_tool',runId:x.run.id,status:'completed',output:{content:[{text:'Tests passed: handles timeout and unknown outcome correctly'}]}}]
 assert.equal(r11Guard(x.w,x.run),'')
})
test('front holds an uncertain operation even if the host supplied a finish time',()=>{
 const x=scenario(),c={sync:true,running:true,workers:[],runs:[x.run],items:[{type:'dynamic_tool',runId:x.run.id,status:'failed',completedAt:utc(now),output:{outcome:'UNKNOWN'}}]}
 assert.match(front.r112Explain(c,x.run,{low5h:true},{name:'B'},false,false,x.cfg),/结果待核实|结果未知/)
})
for(const phase of ['running','failed','interrupted'])test('last provider read revokes approval before '+phase+' action',()=>{
 const x=scenario();let reads=0,revoke=false
 const worker=r11Worker({getShellSnapshot:()=>eff({threads:[x.s]}),getThreadProjection:()=>eff(x.w)},
  {dispatch:item=>eff(x.calls.push(item))},{get getSettings(){return eff({r11Policy:JSON.stringify(x.policy)})}},
  {get getProviders(){if(++reads===2&&revoke)x.policy.pins.push('t');return eff(x.providers)}})
 if(phase==='interrupted'){worker().next();assert.equal(x.calls.length,1);x.end()}
 if(phase==='failed')fail(x)
 reads=0;revoke=true;worker().next()
 assert.equal(reads,2);assert.equal(x.calls.length,phase==='interrupted'?1:0)
})
test('native command handler rechecks consent after async projection and rejects project drift',()=>{
 const cut=take(rt,'if(t.commandId==="r11-cut:"','else if(r11Cut.has(t.runId))')
 const resume=take(rt,'if(p.commandId==="r11-resume:"','if(p.dispatchMode.type!==')
 const guard=';return function*(S,t,OrchestratorDispatchError){const p=t;'+cut+resume+';return true}'
 const withGuard=fixture.replace("code+';return {r11Worker", "code+guard+';return {r11Worker,handle:r142Handle")
  .replace('const {r11Worker,','const {r11Worker,handle,')
 const make=Function('require','guard',withGuard+';return {scenario,eff,r11Worker,handle}')
 for(const mode of ['cut','resume'])for(const reason of ['approved','revoked','project']){
  const {scenario,eff,r11Worker,handle}=make(require,guard.replace(';return function*(', ';function* r142Handle('))
  const x=scenario(),accepted=[],entered=[]
  Object.assign(x.w.thread,{id:x.s.id,projectId:x.s.projectId})
  const worker=r11Worker({getShellSnapshot:()=>eff({threads:[x.s]}),getThreadProjection:()=>eff(x.w)},
   {dispatch:function*(command){
     const host={getThreadProjection:()=>{
      entered.push(command.type)
      if(reason==='revoked')x.cfg.enabled=false
      if(reason==='project')x.w.thread.projectId='other'
      return eff(x.w)
     }}
     const ok=yield*handle(host,command,function Rejection(){return eff(false)})
     if(ok)accepted.push(command.type)
   }},{get getSettings(){return eff({r11Policy:JSON.stringify(x.policy)})}},{get getProviders(){return eff(x.providers)}})
  if(mode==='resume')fail(x)
  assert(worker().next().done)
  assert.deepEqual(entered,[mode==='cut'?'run.interrupt':'message.dispatch'])
  assert.deepEqual(accepted,reason==='approved'?[mode==='cut'?'run.interrupt':'message.dispatch']:[],mode+' '+reason)
 }
})
test('uncertain submission is held for review without replay, while a verified receipt is accepted',()=>{
 for(const mode of ['cut','resume','accepted','refused']){
  const log=[]
  const local=fixture.replace('function r111Mark(){}','function r111Mark(id,phase){globalThis.history142.push(phase)} function r114Receipt(){return globalThis.receipt142}')
  const {scenario,eff,r11Worker,stops}=Function('require',local+';return {scenario,eff,r11Worker,stops}')(require)
  const x=scenario(),attempts=[]
  globalThis.history142=log
  globalThis.receipt142=mode==='accepted'||mode==='refused'?mode:'unknown'
  try{
   if(mode!=='cut')fail(x)
   const worker=r11Worker({getShellSnapshot:()=>eff({threads:[x.s]}),getThreadProjection:()=>eff(x.w)},
    {dispatch:function*(command){attempts.push(command.type);throw Error('lost confirmation')}},
    {get getSettings(){return eff({r11Policy:JSON.stringify(x.policy)})}},{get getProviders(){return eff(x.providers)}})
   assert.throws(()=>worker().next(),/lost confirmation/)
   worker().next();worker().next()
   assert.equal(attempts.length,1,mode)
   assert.equal(log.at(-1),mode==='accepted'?'sent':mode==='refused'?'refused':'review',mode)
   assert.equal(stops.has(x.run.id),mode!=='accepted')
  }finally{delete globalThis.history142;delete globalThis.receipt142}
 }
})
test('restart of a rejected or uncertain command requires review, never a second submission',()=>{
 const slice=take(rt,'function r111Hydrate(','function r114Receipt(')
 const cuts=new Map(),holds=new Set(),pending=new Map(),sent=new Set()
 const rows=['review','refused'].map(id=>({id,phase:id,at:now,workers:'[]'}))
 const db={prepare:()=>({all:()=>rows})}
 Function('r111Journal','r11Cut','r11Stops',slice+';return r111Hydrate')(()=>db,cuts,holds)(pending,sent)
 assert.deepEqual([...holds],['review','refused'])
 assert(!pending.size&&!sent.size)
})
test('restart between dispatch and reconciliation classifies missing, rejected and accepted proof',()=>{
 const slice=take(rt,'function r111Hydrate(','function r114Receipt(')
 const cuts=new Map(),holds=new Set(),pending=new Map(),sent=new Set(),waiting=new Map(),log={}
 const rows=['unknown','refused','accepted','observed','corrupt','absent'].map(id=>({id,phase:'requested',at:now,workers:'[]'}))
 const db={prepare:()=>({all:()=>rows,get:id=>({details:id==='corrupt'?'??':'{"thread":"t"}'})})}
 Function('r111Journal','r11Cut','r11Stops','r114Waiting','r114Receipt','r111Mark',slice+';return r111Hydrate')(
  ()=>db,cuts,holds,waiting,id=>id,(id,phase)=>log[id]=phase)(pending,sent)
 assert.deepEqual([...holds],['unknown','refused','corrupt'])
 assert.deepEqual([...waiting.keys()],['absent'])
 assert.deepEqual(log,{unknown:'review',refused:'refused',accepted:'sent',observed:'sent',corrupt:'review'})
 assert(!pending.size&&sent.has('accepted')&&sent.has('observed')&&!sent.has('unknown')&&!sent.has('refused'))
})
test('native delegate entry guards handoff, restart and usage recovery, permits independent tasks',()=>{
 const prefix='cause:"Reconcile original delegated task before redispatch"'
 const end=rt.indexOf(')return yield*new OrchestratorDispatchError',rt.lastIndexOf('if(',rt.indexOf(prefix)))
 const cond=rt.slice(rt.lastIndexOf('if(',rt.indexOf(prefix))+3,end)
 assert(cond.includes('r112Duplicate'))
 const stop=Function('r11Cut','r112Duplicate','w','m','t','return !!('+cond.replace('yield*S.getThreadProjection(t.parentThreadId)','w')+')')
 const a={id:'a',ordinal:1,status:'interrupted'},b={id:'b',ordinal:2,manualContinuationOfRunId:'a'},
  c={id:'c',ordinal:3,restartContinuationOfRunId:'b'},d={id:'d',ordinal:4,usageLimitContinuationOfRunId:'c'},e={id:'e',ordinal:5}
 const token='t3r2-'+'a'.repeat(32)
 const task={id:'job%3A'+token,runId:a.id,origin:'app_owned',providerInstanceId:'p',model:'m',prompt:'verify item',status:'completed',completionDelivery:{state:'acknowledged',observedByRunId:'a'}}
 const w={runs:[a,b,c,d,e],messages:[],turnItems:[{runId:'a',type:'run_interrupt_request',message:'R11 quota handoff'}],subagents:[task]}
 const cmd={commandId:'new',modelSelection:{instanceId:'p',model:'m'},task:task.prompt}
 for(const warm of [true,false]){
  if(warm)r11Cut.set('a',now);else r11Cut.delete('a')
  for(const run of [b,c,d]){
   assert(r113Chain(w,run).has('a'));assert(stop(r11Cut,r112Duplicate,w,run,cmd),run.id)
   assert(stop(r11Cut,r112Duplicate,w,run,{...cmd,task:'other',commandId:'x:delegate-task:'+token}))
   assert(!stop(r11Cut,r112Duplicate,w,run,{...cmd,task:'other'}))
  }
  assert(!stop(r11Cut,r112Duplicate,w,e,cmd))
 }
 const cold={...w,turnItems:[],messages:[{runId:'b',id:'r11-resume:a',createdBy:'agent'}]}
 assert(stop(r11Cut,r112Duplicate,cold,d,cmd))
 assert(!stop(r11Cut,r112Duplicate,{...cold,messages:[]},d,cmd))
 assert(!stop(r11Cut,r112Duplicate,{...cold,messages:[{...cold.messages[0],createdBy:'user'}]},d,cmd))
})
