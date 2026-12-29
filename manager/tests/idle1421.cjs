// Replay only synthetic state. The fixture loads the actual packed router and worker.
const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const fixture=fs.readFileSync('tests/worker.cjs','utf8').split('for(const fn of')[0]
 .replace('stops}=', 'r11Guard,stops}=').replace('stops:r11Stops','r11Guard,stops:r11Stops')
const {scenario,r11Guard}=Function('require',fixture+';return {scenario,r11Guard}')(require)
const ui=fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith('ChatView-')),'utf8')
const {r112Explain,r10Checkpoint}=Function(ui.slice(ui.indexOf('function r8Router('),ui.indexOf('function LocalQuotaDock('))+';return {r112Explain,r10Checkpoint}')()
const then=ms=>({epochMilliseconds:Date.now()-ms})
function history(n=1){
 const x=scenario(),{run,w}=x
 x.providers[0].usageLimits.windows[0].usedPercent=99
 run.ordinal=31
 run.delegatedCompletion={disposition:'open',delivery:null}
 w.thread.id='t'
 w.runs.unshift({id:'old',ordinal:2,status:'completed',startedAt:then(180000),completedAt:then(60000),threadId:'t'})
 for(let i=0;i<n;i++)w.subagents.push({id:'idle'+i,runId:'old',threadId:'t',origin:'provider_native',status:'idle',startedAt:then(140000),completedAt:then(100000),updatedAt:then(98000)})
 w.subagents.push({id:'signed',runId:run.id,status:'completed',completedAt:then(5000),origin:'app_owned',completionDelivery:{state:'acknowledged',observedByRunId:run.id}})
 return x
}
function panel(x){
 const {run,w}=x
 return {sync:true,running:true,runs:w.runs,workers:w.subagents,items:w.turnItems,providers:[],resumeId:run.id,canResume:true,failure:'usage_limit'}
}
const explain=x=>r112Explain(panel(x),x.run,{low5h:true,session:1},{name:'B'},false,false,x.cfg)
const command=(x,output)=>({runId:x.run.id,type:'command_execution',status:'failed',completedAt:then(3000),exitCode:1,output})
const doc='# Operations\n\n## Recovery\n- Do not retry an unknown outcome.\n- 禁止重放结果未知的操作。'
test('historical finished idle native entries clear on both sides',()=>{
 const x=history(10)
 assert.equal(r11Guard(x.w,x.run),'')
 assert.match(explain(x),/等待安全交接/)
})
test('renderer and quota checkpoint do not count completed historical idle workers',()=>{
 const x=history(10)
 assert.match(explain(x),/等待安全交接/)
 x.run.status='failed'
 const model=x.run.modelSelection
 const note=r10Checkpoint(panel(x),model,[{id:model.instanceId,name:'A'}],x.cfg,false)
 assert.match(note.summary,/待核对 0/)
})
test('a finished command printing a markdown guide is not an unknown operation',()=>{
 const x=history(0)
 x.w.turnItems.push(command(x,doc))
 assert.equal(r11Guard(x.w,x.run),'')
 assert.match(explain(x),/等待安全交接/)
})
test('1% with old native idles and a signed current delegate interrupts and resumes once',()=>{
 const x=history(10)
 x.w.turnItems.push(command(x,doc),command(x,'bad arguments'),command(x,'no matches'))
 x.tick();x.tick()
 assert.deepEqual(x.calls.map(c=>c.type),['run.interrupt'])
 x.end();x.tick();x.tick()
 assert.deepEqual(x.calls.map(c=>c.type),['run.interrupt','message.dispatch'])
 const next=x.calls[1]
 assert.equal(next.manualContinuationOfRunId,x.run.id)
 assert.equal(next.modelSelection.instanceId,'codex_b')
 assert(next.text.includes('signed')&&!next.text.includes('idle0'))
})
test('quota exhaustion without an interrupt can also resume exactly once',()=>{
 const x=history(10)
 x.s.status=x.run.status='failed';x.s.lastErrorClass='usage_limit'
 x.s.latestRunCompletedAt=x.run.completedAt=new Date(Date.now()+1).toISOString()
 x.tick();x.tick()
 assert.deepEqual(x.calls.map(c=>c.type),['message.dispatch'])
})
test('current, related, parked, remote, unsigned and contradictory history still blocks',()=>{
 for(const edit of [
  (t,x)=>t.runId=x.run.id, t=>t.runId='missing', t=>t.id=null, t=>t.origin='app_owned', t=>t.origin=undefined,
  t=>t.parked=true,t=>t.status='running',t=>t.status='waiting',t=>t.remoteChild={threadId:'remote'},
  t=>t.completedAt=null,t=>t.completedAt=true,t=>t.completedAt='invalid',t=>t.completedAt=then(100),
  t=>t.startedAt=then(20000),t=>t.updatedAt=then(500),t=>t.completionDelivery={state:'pending'},
  t=>t.completionDelivery={state:'acknowledged',status:'sending'},t=>t.threadId='other',
  (t,x)=>x.w.runs[0].completedAt=null,(t,x)=>x.w.runs[0].status='failed',
  (t,x)=>x.run.restartContinuationOfRunId='old',(t,x)=>x.run.usageLimitContinuationOfRunId='old',
  (t,x)=>x.w.runs.splice(0,1),(t,x)=>x.w.runs[0].ordinal=x.run.ordinal
 ]){
  const x=history();edit(x.w.subagents[0],x)
  x.tick();assert.equal(x.calls.length,0,edit.toString())
  assert.doesNotMatch(explain(x),/等待安全交接/,edit.toString())
 }
})
test('live commands, background work, user locks and missing receipts cannot ride the exception',()=>{
 for(const change of [
  x=>x.w.providerThreads.push({pendingBackgroundTasks:[{kind:'subagent',taskId:'idle0'}]}),
  x=>x.s.pendingBackgroundTasks=[{taskId:'idle0'}],x=>x.policy.pins.push('t'),
  x=>x.w.runtimeRequests.push({status:'pending'}),x=>x.w.subagents.at(-1).completionDelivery=null,
  x=>x.w.turnItems.push({type:'file_change',runId:x.run.id,status:'running'})
 ]){
  const x=history();change(x);x.tick();assert.equal(x.calls.length,0,change.toString())
 }
})
test('an idle node reactivating after the cut prevents resume',()=>{
 const x=history()
 x.tick();assert.equal(x.calls.length,1)
 x.end();x.w.subagents[0].status='running';x.tick();assert.equal(x.calls.length,1)
})
test('transport errors and true ambiguous command outcomes take priority over an exit code',()=>{
 for(const fields of [{output:'Request timed out after send'},{output:'Error: operation outcome unknown'},
  {output:'操作结果未知'},{output:'{"outcome":"UNKNOWN"}'},{output:{errorCode:'ETIMEDOUT'}},
  {output:doc,errorCode:'ECONNRESET'},{output:doc,timedOut:true},{output:doc,exitCode:null},
  {output:doc+'\nERROR: request timed out after send'},{output:doc+'\n操作结果未知，请核实。'},
  {output:'service returned an unknown outcome after sending'},{output:doc+'\n{"outcome":"UNKNOWN"}'}]){
  const x=history(0)
  x.w.turnItems.push({...command(x,''),...fields})
  assert.equal(r11Guard(x.w,x.run),'tools',JSON.stringify(fields))
  assert.match(explain(x),/操作结果待核实/)
  x.tick();assert.equal(x.calls.length,0)
 }
})

test('a confirmed command failure does not inflate the pending count in the recovery panel',()=>{
 const x=history()
 x.run.status='failed'
 const model=x.run.modelSelection
 const note=()=>r10Checkpoint(panel(x),model,[{id:model.instanceId,name:'A'}],x.cfg,false)
 x.w.turnItems=[command(x,doc)]
 assert.match(note().summary,/待核对 0/)
 x.w.turnItems=[command(x,'Request timed out after send')]
 assert.match(note().summary,/待核对 1/)
})
test('mixed output must retain non-instructional unknown outcomes and transport failures',()=>{
 for(const note of ['The payment has an unknown outcome','远端结果未知，请勿重复执行','Connection timed out','{"reason":"Request timed out after send"}']){
  const x=history(0)
  x.w.turnItems=[command(x,'# Status\n'+note)]
  assert.equal(r11Guard(x.w,x.run),'tools',note)
 }
})
test('earlier native entries cannot clear with missing scope, duplicate parents or reversed lifetime',()=>{
 for(const change of [
  x=>x.w.runs.push({...x.w.runs[0]}),x=>x.w.runs[0].startedAt=then(70000),
  x=>x.w.subagents[0].startedAt=null,x=>x.w.subagents[0].updatedAt=then(140000),
  x=>x.w.runs[0].threadId='other',x=>x.w.subagents[0].threadId=undefined
 ]){
  const x=history();change(x);x.tick();assert.equal(x.calls.length,0,change.toString())
 }
})
