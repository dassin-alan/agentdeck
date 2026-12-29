// Only a finished native node on an independent, completed turn may be idle
// without an app-owned receipt. Keep the original predicate for everything else.
function r1421PendingFor(view,current,chain){
 let index
 return function pending(task){
  if(!r105Pending(task,current?.id))return false
  if(task.origin!=="provider_native"||task.status!=="idle"||task.parked||task.remoteChild||
     task.completionDelivery!=null||task.cancelledRunId||!task.id||!task.runId||
     !current?.id||task.runId===current.id||!Array.isArray(view.runs))return true
  const thread=view.thread?.id??view.thread??current.threadId
  if(!task.threadId||thread&&task.threadId!==thread)return true
  if(!index){
   index=new Map()
   for(const run of view.runs)index.set(run.id,index.has(run.id)?null:run)
   chain??=r113Chain({runs:view.runs,subagents:view.subagents??view.workers??[],
    turnItems:view.turnItems??view.items,messages:view.messages},current)
  }
  const old=index.get(task.runId)
  if(!old||old.status!=="completed"||old.threadId&&old.threadId!==task.threadId||
     index.get(current.id)!==current||!(old.ordinal<current.ordinal)||chain.has(old.id))return true
  const start=r142Time(task.startedAt),end=r142Time(task.completedAt),
   updated=task.updatedAt==null?end:r142Time(task.updatedAt),next=r142Time(current.startedAt)
  return !(start>0&&r142Time(old.startedAt)<=start&&start<=end&&end<=updated&&updated<next&&
           end<=r142Time(old.completedAt)&&r142Time(old.completedAt)<next)
 }
}
