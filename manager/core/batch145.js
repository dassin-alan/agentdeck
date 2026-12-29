// Native actions are single-shot. Only a definitive receipt allows the next write.
function r145Eligible(a,d){
 if(!a?.online||a.state!=="done"||a.unread||a.activeMulti||a.t.pinnedAt||!a.end||a.diag?.ackPending||!d.settle)return false
 const t=a.t,m=d.prefs?.marks?.[a.version],s=t.source??{}
 return !!(s.latestRunId??t.latestRun?.runId)&&!t.group&&!t.settledAt&&t.settledOverride!=="settled"&&!m?.follow&&!m?.star&&
  !r142ChildActive(t)&&!s.pendingRuntimeRequest&&!r14Pending(t).length&&r14Safe(a,"archive",d)&&d.can(t,"settle")
}
function r145Ticket(a){return {version:a.version,key:a.key,pk:a.pk,visit:a.t.lastVisitedAt,stamp:r12Time(a.t.updatedAt)}}
function r145UndoThread(ticket,d,observe=false){
 const t=(d.threads??d.rows).find(t=>LX(t)===ticket.key),s=t?.source??{}
 if(!t||r12Key(t)!==ticket.version||t.environmentId+":"+t.projectId!==ticket.pk||!d.connected.includes(t.environmentId)||
   t.settledOverride!=="settled"||t.pinnedAt||t.group||t.archivedAt||s.archivedAt||s.movedTo||t.deletedAt||s.deletedAt||t.snoozedUntil||
   t.handoff?.state==="departed"||!d.can(t,"settle")||s.pendingRuntimeRequest||r14Pending(t).length||
   r12State(t,d.prefs.marks?.[ticket.version])!=="done"||r142ChildActive({...t,settledOverride:null}))return null
 const revision=JSON.stringify([r12Time(t.settledAt??s.settledAt),r12Time(t.updatedAt),r12Time(t.lastVisitedAt)])
 if(observe&&!ticket.revision)ticket.revision=revision
 return ticket.revision===revision?t:null
}
async function r145Batch(tickets,step){
 const r={ok:[],failed:0,skip:0,unknown:0,left:tickets.length}
 for(const t of tickets){
  let result
  try{result=await step(t)}catch{result=null}
  if(result==="stop")break
  r.left--
  if(result==="skip")r.skip++
  else if(result?._tag==="Success")r.ok.push(t)
  else if(result?._tag==="Failure")r.failed++
  else{r.unknown++;break}
 }
 return r
}
