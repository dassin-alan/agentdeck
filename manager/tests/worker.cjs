const assert=require('node:assert/strict'),fs=require('node:fs')
const rt=fs.readFileSync('evidence/runtimeLayer-JFlj00pm.mjs','utf8')
const from=rt.lastIndexOf('function r8Router(')
const code="function r111Hydrate(){}function r111Mark(){}"+rt.slice(rt.indexOf('function r8Recovery('),rt.indexOf('function r8RecoveryNote('))+rt.slice(from).replace(/import .*?node:crypto";/,'')
const identity={make:x=>x}
const {r11Worker,r11Router,stops}=Function('G','I','T','r11Digest',code+';return {r11Worker,r11Router,stops:r11Stops}')(x=>x,identity,identity,require('node:crypto').createHash)
const eff=x=>(function*(){return x})()
let seq=0
function scenario(){
 const id='q'+(++seq),modelSelection={instanceId:'codex_a',model:'m',options:[{id:'level',value:'high'}]}
 const providers=['a','b','c'].map((x,i)=>({instanceId:'codex_'+x,driver:'codex',enabled:true,installed:true,status:'ready',auth:{status:'authenticated',workspaceId:x,email:x},models:[{slug:'m',capabilities:{optionDescriptors:[{id:'level',type:'select',options:[{id:'high'}]}]}}],usageLimits:{checkedAt:new Date().toISOString(),windows:['session','weekly'].map((kind,k)=>({kind,usedPercent:k?3:i?1:85,resetsAt:new Date(Date.now()+100000).toISOString()}))}}))
 const rows=r11Router.rows(providers,modelSelection),cfg={enabled:true,allowed:rows.map(x=>x.key),grants:Object.fromEntries(rows.map(x=>[x.key,x.scope]))}
 const run={id,providerInstanceId:'codex_a',status:'running',startedAt:new Date(Date.now()-9000).toISOString(),ordinal:1,modelSelection}
 const s={id:'t',projectId:'p',latestRunId:id,status:'running',modelSelection}
 const w={thread:{modelSelection,providerInstanceId:run.providerInstanceId},runs:[run],turnItems:[],runtimeRequests:[],subagents:[],providerThreads:[]}
 const calls=[],policy={projects:{p:cfg},pins:[]}
 const step=r11Worker({getShellSnapshot:()=>eff({threads:[s]}),getThreadProjection:()=>eff(w)},{dispatch:o=>eff(calls.push(o))},{get getSettings(){return eff({r11Policy:JSON.stringify(policy)})}},{get getProviders(){return eff(providers)},refreshInstance:()=>eff(null)})
 function tick(){assert(step().next().done)}
 function end(){run.status=s.status='interrupted';w.turnItems.push({type:'run_interrupt_request',runId:id,status:'completed',message:'R11 quota handoff'})}
 return {tick,run,w,s,providers,policy,cfg,calls,end}
}
for(const fn of [x=>x.w.runtimeRequests.push({status:'pending'}),x=>x.w.subagents.push({status:'running'}),x=>x.w.turnItems.push({type:'file_change',runId:x.run.id,status:'running'}),x=>x.policy.pins.push('t'),x=>x.cfg.enabled=false,x=>x.cfg.allowed.splice(1),x=>x.providers[0].usageLimits.windows[0].usedPercent=84,x=>x.w.runs.push({status:'queued',ordinal:2}),x=>x.s.status=x.run.status='completed']){
 const x=scenario();fn(x);x.tick();assert.equal(x.calls.length,0)
}
for(const fn of [x=>stops.add(x.run.id),x=>x.cfg.allowed.splice(1),x=>x.w.turnItems[0].message='Stopped by user',x=>x.w.thread.modelSelection={}]){
 const x=scenario();x.tick();x.end();fn(x);x.tick();assert.equal(x.calls.length,1)
}
const x=scenario();x.tick();x.tick();x.end();x.tick();x.tick()
assert.deepEqual(x.calls.map(x=>x.type),['run.interrupt','message.dispatch'])
assert.equal(x.calls[1].modelSelection.instanceId,'codex_b');assert.equal(x.calls[1].manualContinuationOfRunId,x.run.id)
const y=scenario();y.run.status=y.s.status='failed';y.s.lastErrorClass='usage_limit';y.s.latestRunCompletedAt=new Date().toISOString()
for(const p of y.providers)p.usageLimits.windows[0].usedPercent=100
y.tick();assert.equal(y.calls.length,0);y.providers[2].usageLimits.windows[0].usedPercent=0;y.tick();y.tick();assert.equal(y.calls.length,1);assert.equal(y.calls[0].modelSelection.instanceId,'codex_c')
console.log('R11 scheduler PASS threshold, user stop, approval, worker, tools, queue, lock, revoke, cold pool, resume once')
