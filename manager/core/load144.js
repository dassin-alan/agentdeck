// Only aggregate the visible, connected shell. No thread metadata leaves this function.
function r144CountLoad(threads,connected,visit){
 const out=new Map(Array.from(connected||[],id=>[id,new Map()])),seen=new Set()
 for(const t of threads){
  const counts=out.get(t.environmentId),s=t.source??{}
  if(!counts||!t.id||t.archivedAt||s.archivedAt||t.settledOverride==='settled'||t.deletedAt||s.deletedAt||s.movedTo||t.handoff?.state==="departed")continue
  const phase=s.status??t.latestRun?.status??s.activityRunStatus??t.runtime?.status
  if(!["running","starting","preparing"].includes(phase))continue
  const id=s.modelSelection?.instanceId??s.providerInstanceId??t.runtime?.providerInstanceId??t.providerInstanceId??t.latestRun?.providerInstanceId
  const key=JSON.stringify([t.environmentId,t.id])
  if(!id||seen.has(key))continue
  seen.add(key);visit?.(t)
  counts.set(id,(counts.get(id)||0)+1)
 }
 return out
}
function R144Load({threads,connected}){
 const channel=Symbol.for("t3.r144.load"),last=Z.useRef(null)
 const emit=()=>window.dispatchEvent(new window.Event("r144:load"))
 Z.useEffect(()=>{
  const counts=r144CountLoad(threads,connected),previous=last.current
  if(previous?.size===counts.size&&[...counts].every(([env,v])=>{
   const prior=previous.get(env)
   return prior?.size===v.size&&[...v].every(([id,n])=>prior.get(id)===n)
  }))return
  window[channel]=last.current=counts
  emit()
 },[threads,connected])
 Z.useEffect(()=>()=>{if(window[channel]===last.current){delete window[channel];last.current=null;emit()}},[])
 return null
}
