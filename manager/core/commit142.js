// The handoff sweep is serialized. Only its in-flight command may pass the host's
// automatic cut/resume branch, and consent must still match after loading the projection.
let r142Active=null
function r142Refuse(command){
 if(r142Active?.commandId===command.commandId)r142Active.attempt.refused=true
}
function* r142Send(unsettled,service,settings,policy,projectId,command){
 const claim={commandId:command.commandId,threadId:command.threadId,projectId,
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
 const live=(yield*c.settings.getSettings).r11Policy
 return c===r142Active&&live===c.policy&&!!r11Rules(live,t.projectId,t.id)
}
