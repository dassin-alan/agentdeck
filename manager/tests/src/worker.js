import {createHash as r11Digest} from "node:crypto";
const r11Router=r8Router(), r11Started=Date.now(),r11Stops=new Set(),r11Cut=new Map()
function r11Guard(w,r){
 if(!r||w.thread.snoozedUntil&&Date.parse(w.thread.snoozedUntil)>Date.now()||r8Recovery(w,r)||w.thread.delegatedFrom||w.thread.workflowRun||w.thread.guestShare||r.delegatedTaskId)return "state"
 const dc=r.delegatedCompletion,own=w.subagents.filter(x=>x.runId===r.id)
 if(dc&&(!own.length||dc.delivery!=null||dc.disposition!=="open"&&!(dc.disposition==="stopped"&&r.status==="interrupted"&&r11SafeRequest(w,r))))return "delivery"
 if(own.some(x=>x.status!=="completed"||!x.completedAt||r105Pending(x,r.id)))return "receipt"
 if(w.runs.some(x=>x.ordinal>r.ordinal||x.id!==r.id&&x.status==="waiting"))return "newer"
 if(w.providerThreads.some(x=>x.pendingBackgroundTasks?.length)||w.subagents.some(x=>r105Pending(x,r.id)))return "children"
 if(w.turnItems.some(x=>x.runId===r.id&&["command_execution","dynamic_tool","mcp_tool_call","file_change","subagent","web_search","image_generation"].includes(x.type)&&!(x.status==="completed"||x.status==="failed"&&x.completedAt)))return "tools"
 if(w.thread.limitRecovery?.runId===r.id&&w.thread.limitRecovery.autoResume||r11Stops.has(r.id))return "user"
 return ""
}
function r11Rules(raw,project,id){
 try{
  const all=JSON.parse(raw),cfg=all.projects[project]
  return cfg?.enabled===true&&Array.isArray(cfg.allowed)&&!all.pins.includes(id)?cfg:null
 }catch{return null}
}
function r11Choice(ps,cfg,r,limited,seen){
 const rows=r11Router.rows(ps,r.modelSelection,Date.now(),cfg)
 const source=rows.find(x=>x.id===r.providerInstanceId)
 if(!source?.manual||!r11Router.authorized(source,cfg)||!limited&&!source.low5h)return
 const pool=rows.filter(x=>x.identity!==source.identity&&!seen.has(x.id)&&!x.global)
 return r11Router.pick(pool,cfg,{draft:true,empty:true})
}
function r11SafeRequest(w,r){
 const requests=w.turnItems.filter(x=>x.runId===r.id&&x.type==="run_interrupt_request")
 return requests.length===1&&requests[0].message==="R11 quota handoff"&&requests[0].status==="completed"
}
function r11Worker(f,u,p,registry){
 const pending=new Map(),sent=new Set(),cool=new Map(),checks=new Map()
 let hydrated=false
 const step=G(function*(){
  const policy=(yield*p.getSettings).r11Policy
  if(!policy)return
  if(!hydrated){r111Hydrate(pending,sent);hydrated=true}
  const now=Date.now()
  for(const [id,ts] of r11Cut)if(now-ts>86400000){pending.delete(id);sent.delete(id);cool.delete(id);r11Cut.delete(id);r11Stops.delete(id)}
  const shell=yield*f.getShellSnapshot({location:"active"})
  let ps
  for(const s of shell.threads){
   if(s.delegatedFrom||s.workflowRun||s.pendingGuestMessageCount||s.pendingBackgroundTasks?.length||s.status==="running"&&s.latestRunStopRequested)continue
   const cfg=r11Rules(policy,s.projectId,s.id)
   if(!cfg||!s.latestRunId||s.archivedAt||s.settledOverride==="settled"||s.pendingRuntimeRequest||!["running","failed","interrupted"].includes(s.status))continue
   if(s.status==="failed"&&s.lastErrorClass!=="usage_limit"||s.status==="interrupted"&&!pending.has(s.latestRunId)||sent.has(s.latestRunId))continue
   if(s.status==="failed"&&!r11Cut.has(s.latestRunId)&&!(Date.parse(s.latestRunCompletedAt)>=r11Started))continue
   ps??=yield*registry.getProviders
   if(!s.modelSelection?.instanceId?.startsWith("codex_"))continue
   const preview=r11Router.rows(ps,s.modelSelection,now,cfg)
   const origin=preview.find(x=>x.id===s.modelSelection.instanceId)
   if(!origin||!r11Router.authorized(origin,cfg))continue
   const check=preview.find(x=>{
    if(!r11Router.authorized(x,cfg)||now-(checks.get(x.id)||0)<60000)return false
    if(x.id!==origin.id&&s.status==="running"&&!origin.low5h)return false
    const limits=ps.find(y=>y.instanceId===x.id)?.usageLimits
    return !limits||!(Date.parse(limits.checkedAt)>now-(x.id===origin.id?90000:300000))||limits.windows?.some(z=>Date.parse(z.resetsAt)<=now)
   })
   if(check){checks.set(check.id,now);yield*registry.refreshInstance(check.id);ps=yield*registry.getProviders}
   if(s.status==="running"&&!check&&!origin.low5h)continue
   const w=yield*f.getThreadProjection(s.id)
   const r=w.runs.find(x=>x.id===s.latestRunId)
   if(!r||r.status!==s.status||r11Guard(w,r)||!r.providerInstanceId.startsWith("codex_"))continue
   const cut=pending.get(r.id),limited=r.status==="failed"
   if(r.status==="interrupted"&&(!cut||!r11SafeRequest(w,r)||cut.refs?.some(id=>!w.subagents.some(x=>x.id===id&&x.runId===r.id))))continue
   const seen=new Set()
   for(let x=r;x?.manualContinuationOfRunId;){
    const prev=w.runs.find(y=>y.id===x.manualContinuationOfRunId)
    if(!prev||seen.has(prev.providerInstanceId)||!sent.has(prev.id)||Date.parse(prev.completedAt)<now-1800000)break
    seen.add(prev.providerInstanceId);x=prev
   }
   if(limited&&!cool.has(r.id))cool.set(r.id,now)
   const target=r11Choice(ps,cfg,r,limited||!!cut,seen)
   if(limited&&s.latestRunStopRequested&&!cut)continue
   if((yield*p.getSettings).r11Policy!==policy)return
   if(r.status==="running"){
    if(!target||cut||!r.startedAt||now-Date.parse(r.startedAt)<3000)continue
    r111Mark(r.id,"cut",target.id,w.subagents)
    pending.set(r.id,{at:now,refs:w.subagents.filter(x=>x.runId===r.id).map(x=>x.id)})
    r11Cut.set(r.id,now)
    yield*u.dispatch({type:"run.interrupt",commandId:I.make("r11-cut:"+r.id),threadId:s.id,runId:r.id,reason:"R11 quota handoff"})
   }else{
    const recovered=!target&&r11Router.rows(ps,r.modelSelection,now,cfg).find(x=>x.id===r.providerInstanceId&&x.eligible&&!x.low5h&&r11Router.authorized(x,cfg)&&Date.parse(ps.find(y=>y.instanceId===x.id)?.usageLimits?.checkedAt)>(cut?.at??cool.get(r.id))&&Date.parse(s.usageLimitResetAt)<=now)
    if(!target&&!recovered)continue
    const selection={...r.modelSelection,instanceId:(target||recovered).id}
    r111Mark(r.id,"requested",selection.instanceId,w.subagents)
    sent.add(r.id)
    r11Cut.set(r.id,now)
    yield*u.dispatch({type:"message.dispatch",commandId:I.make("r11-resume:"+r.id),messageId:T.make("r11-resume:"+r.id),threadId:s.id,manualContinuationOfRunId:r.id,modelSelection:selection,text:"Continue where you left off. Check original user requirements and prior receipts first. Reuse completed work, never redispatch these acknowledged worker IDs: "+w.subagents.filter(x=>x.runId===r.id).map(x=>x.id).join(", ")+". Do not repeat operations of unknown outcome. If already done, summarize and stop.",attachments:[],dispatchMode:{type:"start_immediately"},createdBy:"agent",creationSource:"server"})
    r111Mark(r.id,"sent")
    pending.delete(r.id)
   }
  }
 })
 return step
}
