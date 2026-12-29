// Serialized sweeps cannot overlap. A leftover attempt did not return a confirmed
// result. Never consider it sent, or replay it, merely because dispatch was called.
function r142Reconcile(unsettled,sent,pending,reserves){
 for(const [id,a] of unsettled){
  if(r142Active?.attempt===a)r142Active=null
  r113AuthClaims.delete(id)
  if(!a.resume&&r112Rejected.has(id)){
   // The existing cut rejection path owns this confirmed pre-execution rejection.
   unsettled.delete(id)
   continue
  }
  const receipt=a.refused?"refused":a.resume?r114Receipt(id,a.thread):"unknown"
  const accepted=receipt==="accepted"||receipt==="observed"
  const phase=accepted?"sent":r11Stops.has(id)?"stopped":receipt==="refused"?"refused":"review"
  r111Mark(id,phase)
  if(accepted)sent.add(id)
  else{sent.delete(id);r11Stops.add(id)}
  pending.delete(id)
  for(const [key,value] of reserves)if(value.run===id)reserves.delete(key)
  unsettled.delete(id)
  r113Record(a.thread,id,accepted?"observed":"review",a.target)
 }
}
