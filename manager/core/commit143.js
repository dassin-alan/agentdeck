// The handoff sweep is serialized. Only its in-flight command may pass the host's
// automatic cut/resume branch, and consent must still match after loading the projection.
let r142Active=null
function r142Refuse(command){
 if(r142Active?.commandId===command.commandId)r142Active.attempt.refused=true
}
function* r142Send(unsettled,service,settings,policy,projectId,command,proof){
 const claim={proof,commandId:command.commandId,threadId:command.threadId,projectId,
  target:command.modelSelection?.instanceId,policy,settings}
 const id=command.manualContinuationOfRunId??command.runId
 const attempt={thread:claim.threadId,resume:command.type==="message.dispatch",target:claim.target}
 claim.attempt=attempt
 unsettled.set(id,attempt)
 r142Active=claim
 try{
  yield*service.dispatch(command)
  if(attempt.refused)return false
  unsettled.delete(id)
  return true
 }
 finally{if(r142Active===claim)r142Active=null}
}
function* r142Authorized(command,projection){
 const c=r142Active,t=projection.thread
 if(!c||c.commandId!==command.commandId||c.threadId!==command.threadId||
    c.threadId!==t.id||c.projectId!==t.projectId||c.target!==command.modelSelection?.instanceId)return false
 const a=c.proof
 if(!a)return false
 const run=projection.runs.find(x=>x.id===a.run)
 if(!run||run.status!==a.status||run.providerInstanceId!==a.source.id||
    JSON.stringify(run.modelSelection)!==a.selection||run.ordinal!==a.ordinal)return false
 const providers=yield*a.registry.getProviders
 const live=(yield*c.settings.getSettings).r11Policy
 const cfg=r11Rules(live,t.projectId,t.id)
 if(c!==r142Active||live!==c.policy||!cfg||r11Stops.has(run.id))return false
 const rows=r11Router.rows(providers,run.modelSelection,Date.now(),cfg)
 const source=rows.find(x=>x.id===a.source.id),target=rows.find(x=>x.id===a.target.id)
 const same=(r,prior)=>r&&r.key===prior.key&&r11Router.authorized(r,cfg)
 if(!(same(source,a.source)||(a.revoked&&source&&!source.key&&r11Router.authorized(a.source,cfg))))return false
 if(!same(target,a.target)||!target.eligible||target.low5h||!a.recovered&&target.identity===a.source.identity)return false
 if(!a.revoked&&!source.manual||command.type==="run.interrupt"&&!source.low5h)return false
 if(c.target&&c.target!==target.id)return false
 return a.generations===r143Generations(providers,a.source.id,a.target.id)
}
function r143Generations(providers,...ids){
 return JSON.stringify(ids.map(id=>{
  const a=providers.find(p=>p.instanceId===id)?.auth
  return [a?.sessionGeneration,a?.loginGeneration,a?.signedInAt]
 }))
}
function r143Proof(registry,providers,r,source,target,revoked,recovered=false){
 return {registry,source,target,revoked,recovered,run:r.id,ordinal:r.ordinal,status:r.status,
  selection:JSON.stringify(r.modelSelection),generations:r143Generations(providers,source.id,target.id)}
}
