function r8Router(){
 const hash=async s=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(s)))),n=>n.toString(16).padStart(2,"0")).join("")
 function quota(p,now){
  const d=p.usageLimits,age=now-Date.parse(d?.checkedAt)
  if(!d||d.needsUsageAccess||d.unavailable||!Array.isArray(d.windows))return {error:"额度不可用"}
  if(!Number.isFinite(age)||age< -30000||age>900000)return {error:"待刷新"}
  function read(k){
   const a=d.windows.filter(x=>x.kind===k&&x.id!=="individual")
   if(!a.length)return null
   const w=a.length===1?a[0]:a.find(x=>x.windowDurationMins===(k==="weekly"?10080:300))
   if(!w||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100||!(Date.parse(w.resetsAt)>now))return NaN
   return Math.max(0,100-w.usedPercent)
  }
  const weekly=read("weekly"),session=read("session"),weeklyOnly=p.instanceId==="codex_pro"||p.displayName==="pro"
  const valid=Number.isFinite(weekly)&&(Number.isFinite(session)||weeklyOnly&&session===null)
  const left=valid?Math.min(session??100,weekly):null
  return {session,weekly,left,low5h:valid&&session!==null&&session<=15,error:!valid?"待核验":left===0?"额度不足":""}
 }
 async function rows(providers,selection,now=Date.now(),cfg=null){
  const seen=new Set(),list=[]
  for(const p of providers){
   if(p.driver!=="codex"||!p.enabled)continue
   const id=p.instanceId,a=p.auth,ws=a?.workspaceId,user=a?.email?.trim().toLowerCase(),name=p.displayName&&!p.displayName.includes("@")?p.displayName:id
   const ok=p.installed&&p.status==="ready"&&a?.status==="authenticated"&&ws&&user
   const scope=ok?await hash(["ws",ws]):null,identity=ok?await hash([ws,user]):null,key=ok?await hash([id,identity]):null
   const model=p.models?.find(x=>x.slug===selection?.model),opts=model?.capabilities?.optionDescriptors||[]
   const capable=model&&(selection.options||[]).every(x=>opts.some(y=>y.id===x.id&&(y.type!=="select"||y.options?.some(v=>v.id===x.value))))
   const q=quota(p,now),selected=!cfg||authorized({key,global:id==="codex",scope},cfg),dup=!!identity&&seen.has(identity)
   const error=!ok?"身份待核验":!model?"模型未加载":!capable?"档位或选项不兼容":q.error
   const global=id==="codex"
   if(ok&&!global&&!error&&!q.low5h&&selected)seen.add(identity)
   list.push({...q,id,name,scope,key,identity,global,authorizable:!!key&&!global&&!dup,eligible:!!key&&!error&&!global&&!dup,reason:error||(global?"仅手动":dup?"同一身份":q.low5h?"5小时剩余 ≤15% · Auto 跳过":""),manual:!!ok&&!!capable})
  }
  return list
 }
 function pick(rows,cfg,ctx){
  if(!ctx.draft||!ctx.empty||ctx.manual||ctx.locked||ctx.blocked||ctx.pending||!cfg?.enabled||(!cfg.scope&&!cfg.grants))return
  // Explicit project order, never a chain of failovers for a failed run.
  const candidates=rows.filter(r=>r.eligible&&!r.low5h&&authorized(r,cfg))
  const weight=r=>Number(ctx.busy?.[r.id]||0)
  return candidates.sort((a,b)=>weight(a)-weight(b)||cfg.allowed.indexOf(a.key)-cfg.allowed.indexOf(b.key))[0]
 }
 function authorized(r,cfg){
  return !!r?.key&&!r.global&&!!r.scope&&cfg.allowed?.includes(r.key)&&
   (cfg.grants?.[r.key]??cfg.scope)===r.scope
 }
 return {rows,pick,quota,authorized}
}