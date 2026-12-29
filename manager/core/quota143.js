// Never round a quota before checking for exhaustion or candidate eligibility.
function r143Percent(value){
 if(!Number.isFinite(value))return "—"
 if(value>0&&value<1)return "<1%"
 // Preserve both sides of every supported threshold and early warning.
 const edge=Math.round(value/5)*5
 if((edge===5||edge>=15&&edge<=45)&&Math.abs(value-edge)<0.5){
  const shown=Number(value.toFixed(2))
  return (shown===edge&&value!==edge?(value>edge?">":"<"):"")+shown+"%"
 }
 return (value<=20?Number(value.toFixed(1)):Math.round(value))+"%"
}
// React owns all children. Only the numeric span moves and the suffix stays in place.
function r143Metric(h,label){
 if(typeof label!=="string"||!/^[<>]?\d+(?:\.\d+)?%$/.test(label))return label
 return h("span",{className:"r143-metric"},h("span",{className:"r143-roll"},label.slice(0,-1)),"%")
}
function r143ConfirmedTransfer(a,history,now){
 if(!a?.running||!a?.actualId||!a.parent143||!Array.isArray(history))return null
 return history.find(v=>v.id===a.parent143&&v.target===a.actualId&&v.source!==v.target&&
  v.at<=now+30000&&now-v.at<60000&&a.confirmed?.(v))??null
}
function useR143Transfer(binding,a,result,root,sourceIndex){
 const prior=Q.useRef(null),[note,setNote]=Q.useState(null)
 const event=r143ConfirmedTransfer(a,result?.history,Date.now())
 Q.useEffect(()=>{
  const last=prior.current
  prior.current={binding,id:a?.runId,origin:last?.binding===binding&&last.id===a?.runId?last.origin:last?.binding===binding?last.id:null}
  if(!event||event.id!==prior.current.origin)return
  prior.current.origin=null
  const target=a.rows.find(row=>row.id===event.target)
  if(!target)return
  setNote({binding,id:a.runId,label:"已切换至 "+target.name})
  const el=root.current?.querySelector('.t3cq-row[data-active="yes"]')
  const source=root.current?.querySelectorAll(".t3cq-row")[sourceIndex(event.source)]
  if(el)window.dispatchEvent(new CustomEvent("r143:motion",{detail:{kind:"transfer",element:el,source}}))
  const timer=setTimeout(()=>setNote(null),3500)
  return ()=>clearTimeout(timer)
 },[binding,a?.runId,event?.id])
 return note?.binding===binding&&note.id===a?.runId&&event?note.label:null
}

function r1431Usable(r,a,online){
 if(!online)return false
 if(r.gemini&&r.pools){
  if(r.unavailable)return false
  if(r.uncertain)return true
  return !r.allEmpty
 }
 if(r.muted)return false
 if(r.gemini)return r.session.caption!=="待刷新"&&r.weekly.caption!=="待刷新"&&!r.session.blocked&&r.weekly.value!==0&&(r.session.value>0||r.session.value==null&&r.weekly.value>0)
 if(!(r.weekly.value>0)||!r.weeklyOnly&&!(r.session.value>0))return false
 if(!a)return true
 const id=JSON.parse(r.key)[1]
 return a.enabled?a.policy?.readyIds?.includes(id)===true:!!a.rows?.find(x=>x.id===id)?.manual
}
