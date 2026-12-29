function r6Worker(x){
 return !!x&&(x.lineage?.relationshipToParent==="subagent"||x.delegatedFrom!=null||String(x.id).startsWith("thread:delegated-task:"))
}
function r6Dispatch(k,p){
 return ["delegate_task","create_threads","t3_thread_launch","t3_thread_send","t3_thread_send_attachments","t3_thread_handoff","schedule_task","run_scheduled_task_now"].includes(k)||(k==="t3_thread_transfer"&&p?.action!=="status")||(k==="t3_queue"&&["edit","promote_to_steer"].includes(p?.action))
}
function r6Wrap(k,call){
 return p=>!r6Dispatch(k,p)?call(p):F(function*(){
  const {caller:x}=yield*JB();
  if(r6Worker(x)||x&&!x.lineage)return yield*new $({code:"capability_denied",message:"R6 Worker cannot dispatch another task. Return findings to the parent."});
  return yield*call(p)
 })
}
