const fs=require('node:fs'),assert=require('node:assert/strict')
const more="r112Ready,r112Reconcile,r112Policy,r112Duplicate,r112Rejected,r11Cut"
const fixture=fs.readFileSync("tests/worker.cjs","utf8").split("for(const fn of")[0].replace("stops}=",more+",stops}=").replace("stops:r11Stops",more+",stops:r11Stops")
const {scenario,eff,r112Ready,r112Reconcile,r112Policy,r112Duplicate,r112Rejected,r11Cut}=Function("require",fixture+";return {scenario,eff,"+more+"}")(require)
const now=Date.now(),ago=ms=>new Date(now-ms).toISOString()
const a=scenario()
a.providers[1].usageLimits.windows[0].usedPercent=73
a.providers[2].usageLimits.windows[0].usedPercent=1
a.providers[0].usageLimits.windows[0].usedPercent=89
a.tick();assert.equal(a.calls.length,1)
r112Rejected.add(a.run.id)
a.w.runtimeRequests.push({status:"pending"});a.tick();assert(!r11Cut.has(a.run.id))
a.w.runtimeRequests=[];a.tick();a.end();a.tick();a.tick()
assert.deepEqual(a.calls.map(x=>x.type),["run.interrupt","run.interrupt","message.dispatch"])
assert.equal(a.calls.at(-1).modelSelection.instanceId,"codex_c")
const parent=scenario(),w=parent.w,r=parent.run
w.thread.id="p"
const task={origin:"app_owned",id:"a",runId:r.id,status:"running",startedAt:ago(12000),childThreadId:"c",providerInstanceId:"agy",prompt:"audit",model:"neon"}
w.subagents=[task]
const child={thread:{id:"c",lineage:{parentThreadId:"p",relationshipToParent:"subagent"},forkedFrom:{type:"node",nodeId:"a"}},runs:[{ordinal:1,status:"completed",id:"cr",completedAt:ago(3000),providerInstanceId:"agy"}],runtimeRequests:[],providerThreads:[],subagents:[],turnItems:[],messages:[{runId:"cr",role:"assistant",streaming:false,text:"OK"}]}
assert.equal(r112Ready(child,w,task),"cr")
for(const change of [x=>x.messages=[],x=>x.messages[0].streaming=true,x=>x.thread.lineage.parentThreadId="other",x=>x.thread.forkedFrom.nodeId="b",x=>x.runtimeRequests.push({status:"pending"}),x=>x.runs[0].providerInstanceId="other",x=>x.turnItems.push({runId:"cr",status:"running"})]){
 const bad=structuredClone(child);change(bad);assert(!r112Ready(bad,w,task))
}
const probes=new Map(),calls=[],host={getThreadProjection:()=>eff(child),r112Finalize:(...args)=>eff(calls.push(args))}
const check=(t,policy="ok")=>r112Reconcile(host,w,r,t,probes,()=>eff({r11Policy:policy}),"ok").next().value
check(now-5000);assert.equal(calls.length,0)
check(now,"revoked");assert.equal(calls.length,0)
check(now+11000);check(now+12000);check(now+22000);check(now+33000)
assert.deepEqual(calls,[["c","cr"],["c","cr"]]);parent.tick();assert.equal(parent.calls.length,0)
task.status="completed";task.completedAt=ago(100);task.completionDelivery={state:"acknowledged",observedByRunId:r.id}
parent.tick();assert.equal(parent.calls.length,1)
const next={manualContinuationOfRunId:r.id},cmd={modelSelection:{instanceId:"agy",model:"neon"},task:"audit"}
assert(r112Duplicate(w,next,cmd));assert(!r112Duplicate(w,next,{...cmd,task:"new"}))
assert(!r112Duplicate(w,{},cmd))
const runs=[1,2,3].map(id=>({id,providerInstanceId:"p"+id,completedAt:ago(id*300000)}))
const rank=r112Policy({runs},r,now,new Set([1,2,3]))
assert(rank.limit&&rank.skipped.has("p1")&&!rank.skipped.has("p3"))
assert(!r112Policy({runs},r,now+1800001,new Set([1,2,3])).limit)
console.log("PASS R11.2 rejected cut, 11/27/99 ranking, lineage, native reconciliation, receipt gate, dedup, cooldown and cap")
const {scenario:make,eff:fx,r11Worker:worker,stops}=Function("require",fixture+";return {scenario,eff,r11Worker,stops}")(require)
for(const stop of [false,true]){
 const pair=[make(),make()],sent=[]
 pair.forEach((x,i)=>x.s.id="sim"+i)
 const tick=worker({getShellSnapshot:()=>fx({threads:pair.map(x=>x.s)}),getThreadProjection:id=>fx(pair.find(x=>x.s.id===id).w)},
 {dispatch:x=>fx(sent.push(x))},{get getSettings(){return fx({r11Policy:JSON.stringify(pair[0].policy)})}},{get getProviders(){return fx(pair[0].providers)}})
 tick().next();tick().next();assert.deepEqual(sent.map(x=>x.type),["run.interrupt","run.interrupt"])
 pair.forEach(x=>x.end())
 if(stop)stops.add(pair[0].run.id)
 tick().next();tick().next()
 const resumes=sent.filter(x=>x.type==="message.dispatch")
 assert.equal(resumes.length,stop?1:2)
 assert.equal(new Set(resumes.map(x=>x.modelSelection.instanceId)).size,resumes.length)
 if(stop)assert.equal(resumes[0].threadId,"sim1")
}
console.log("PASS parallel threads, target reservations, stop during cut, no repeated resumes")
