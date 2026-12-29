function r105Pending(w,run){
 const d=w.completionDelivery
 if(d?.state!=null&&d.state!=="acknowledged")return true
 if(["pending","queued","sending"].includes(d?.status))return true
 if(w.runId===run&&w.status==="completed"&&(!d||d.state!=="acknowledged"||d.observedByRunId!==run))return true
 if(w.status==="interrupted"&&w.completedAt&&w.runId&&w.runId!==run)return false
 return !["completed","failed","cancelled","stopped"].includes(w.status)
}
function r105Limited(x,last,id){
 return !!last?.id&&last.status==="failed"&&last.providerInstanceId===id&&x.failure==="usage_limit"&&(!x.resumeId||x.resumeId===last.id)
}
function r10Checkpoint(c,sel,rows,cfg,blocked){
 const runs=c.runs||[],last=runs.reduce((a,b)=>!a||b.ordinal>a.ordinal?b:a,null)
 const target=rows.find(r=>r.id===sel?.instanceId)
 const from=last?.providerInstanceId,source=rows.find(r=>r.id===from)?.name
 const limited=c.failure==="usage_limit"&&last?.status==="failed"
 const eligible=limited||last?.status==="interrupted"
 const workers=c.workers||[],active=workers.filter(x=>r105Pending(x,last?.id))
 const relevant=(c.items||[]).filter(x=>x.runId===last?.id)
 const effects=relevant.filter(x=>["command_execution","dynamic_tool","file_change","mcp_tool_call"].includes(x.type))
 const tools=effects.filter(x=>x.status!=="completed")
 const done=effects.length-tools.length
 const pendingReply=workers.some(x=>x.runId===last?.id&&x.completionDelivery&&x.completionDelivery.state!=="acknowledged")
 const checkpoint=last?.checkpointId||relevant.some(x=>x.type==="checkpoint"&&x.status==="completed")
 const same=m=>JSON.stringify((m?.options||[]).map(v=>[v.id,v.value]).sort())
 const conflict=runs.some(x=>["running","queued","preparing","starting"].includes(x.status)||last?.id&&[x.manualContinuationOfRunId,x.usageLimitContinuationOfRunId,x.restartContinuationOfRunId].includes(last.id))
 const reason=!eligible?"":blocked||conflict?"请先处理队列、锁定或审批":!c.canResume||!last.id||last.id!==c.resumeId||!source?"等待原生恢复条件":c.armed?"已预约原账号恢复，请先取消预约":!Array.isArray(c.workers)||!Array.isArray(c.items)?"任务明细未加载，暂不续接":c.background?"仍有后台任务，暂不续接":active.length||tools.length||pendingReply?"先核对在途工具与子任务":!target?.eligible||!r8API.authorized(target,cfg)?"请手动选择有权限且可用的账号":last.modelSelection?.model!==sel.model||same(last.modelSelection)!==same(sel)?"模型或档位不同，请恢复原选择":""
 const at=typeof c.resetAt==="number"?c.resetAt:Date.parse(c.resetAt)
 return {eligible,source,reason,ready:!!eligible&&!reason,summary:(limited?"额度已用尽":"任务中断")+(limited&&Number.isFinite(at)?" · "+new Date(at).toLocaleString()+" 重置":"")+(checkpoint?" · 已有关联检查点":" · 按原任务记录恢复")+" · 已完成工具 "+(Array.isArray(c.items)?done:"未加载")+" · 子任务 "+workers.length+" · 待核对 "+(Array.isArray(c.items)&&Array.isArray(c.workers)?active.length+tools.length+Number(!!c.background):"未知")}
}
const r8API=r8Router(),r8Seen=new Map(),r8Active=new Map()
function r8Remember(key,value){
 if(!key)return
 r8Seen.set(key,value)
 if(r8Seen.size>512)r8Seen.delete(r8Seen.keys().next().value)
}
function r8Context(fn,ctx){
 return Object.assign((...args)=>{r8Remember(ctx.key,"manual");return fn(...args)},{r8:ctx})
}
function r104Busy(env){
 const busy={}
 for(const v of r8Active.values())if(v.env===env&&v.end>=Date.now())busy[v.id]=(busy[v.id]||0)+1
 return busy
}
function r104Next(items,source,cfg,fresh,busy){
 if(!source||source.global||!source.manual||!r8API.authorized(source,cfg))return
 const pool=items.filter(r=>r.id!==source.id&&r.identity!==source.identity&&r8API.authorized(r,cfg))
 return r8API.pick(pool,cfg,{draft:true,empty:true,busy})
}
function R8Control({pick,selection,multi,disabled}){
 const R=Z,h=R.createElement,c=pick.r8
 const [snapshot,update]=R.useState({}),[note,tell]=R.useState(""),show=false
 const [,bump]=R.useReducer(x=>x+1,0)
 
 const key="t3.r8.project."+JSON.stringify([c.env,c.project])
 const lockedKey="t3.r8.pin."+JSON.stringify([c.env,c.key])
 const read=(name,fb)=>{try{return JSON.parse(localStorage.getItem(name))??fb}catch{return fb}}
 const write=(name,obj)=>{try{localStorage.setItem(name,JSON.stringify(obj));bump();return true}catch{tell("本机偏好无法保存");return false}}
 const profile=read(key,{enabled:false,allowed:[],scope:null})
 const cfg=Array.isArray(profile?.allowed)?profile:{enabled:false,allowed:[]}
 const locked=read(lockedKey,false)===true
 const rows=snapshot.providers===c.providers&&snapshot.sig===JSON.stringify([c.env,c.project,c.key,selection?.instanceId,selection?.model,selection?.options])?snapshot.items:[]
 const current=rows.find(r=>r.id===selection?.instanceId)
 const blocked=disabled||multi||c.busy||c.pending||!c.project||!c.key||!c.ready
 const label=locked?"锁定":c.draft&&cfg.enabled&&r8Seen.get(c.key)!=="manual"?"Auto":"账号"
 const id=selection?.instanceId
 const isCodex=c.providers?.some(p=>p.instanceId===id&&p.driver==="codex")
 const sig=JSON.stringify([c.env,c.project,c.key,id,selection?.model,selection?.options])
 const manualPick=r8Seen.get(c.key)==="manual"
 const stamp=R.useRef(0)
 const choose=(r,auto=false)=>{
  if(snapshot.providers!==c.providers||snapshot.sig!==sig||!isCodex||blocked||locked||!r?.manual||!current)return
  if(!auto&&(read(lockedKey,false)||JSON.stringify(read(key,profile))!==JSON.stringify(profile))){tell("其他窗口已更新，请重新核对");bump();return}
  if(!auto&&r.id!==id&&(!c.empty||!c.draft)&&(r.scope!==current.scope||c.actual&&c.actual!==id||!current.scope)&&!r8API.authorized(r,cfg)&&!window.confirm("切换至 "+r.name+" 可能传递整段历史和附件。确认目标有权读取后再继续。"))return
  const ok=r.id===id||pick(r.id,selection.model,{focusComposer:false,r8:{from:selection,auto}})
  if(ok!==true){tell("未切换，请核对模型档位及原生兼容性");return}
  r8Remember(c.key,auto?"auto":"manual")
  tell((auto?"已自动选用 ":"已选择 ")+r.name+" · 下次发送生效")
 }
 const next=R.useRef(null),switched=R.useRef("")
 next.current={choose,blocked,locked,cfg,c,sig,show}
 R.useEffect(()=>{
  if(!isCodex)return
  const ver=++stamp.current
  const refresh=async()=>{
   try{
    const items=await r8API.rows(c.providers,selection,Date.now(),cfg)
    const n=next.current
    if(ver!==stamp.current||n.sig!==sig)return
    update({items,providers:c.providers,sig})
    if(!n.cfg.enabled||n.show||n.blocked||n.locked||r8Seen.get(c.key)==="manual")return
    for(const [k,v] of r8Active)if(v.end<Date.now())r8Active.delete(k)
    const busy=r104Busy(c.env)
    if(JSON.stringify(read(key,profile))!==JSON.stringify(n.cfg)||read(lockedKey,false))return
    const x=n.c,source=items.find(r=>r.id===id)
    const fresh=x.draft&&x.empty
    if(!fresh||r8Seen.has(c.key)){
     const last=x.runs?.reduce((a,b)=>!a||a.ordinal<b.ordinal?b:a,null)
     const limited=r105Limited(x,last,id)
     if(!source?.manual||(!source.low5h&&!limited)||!r8API.authorized(source,n.cfg)||source.global||x.running||x.background||x.armed)return
     if(!fresh){
      if(!x.thread||!last?.id||(!limited&&last.status!=="completed")||last.providerInstanceId!==id||x.actual&&x.actual!==id)return
      if(!Array.isArray(x.workers)||x.workers.some(w=>r105Pending(w,last.id)))return
      if(x.items?.some(i=>i.runId===last.id&&["command_execution","dynamic_tool","file_change","mcp_tool_call"].includes(i.type)&&i.status!=="completed"&&!(i.status==="failed"&&i.completedAt)))return
      if(x.runs.some(r=>["running","queued","preparing","starting"].includes(r.status)))return
     }
     const target=r104Next(items,source,n.cfg,fresh,busy)
     if(!target){tell("请核对备用账号与历史授权");return}
     const token=JSON.stringify([sig,last?.id,target.key])
     if(switched.current===token)return
     if(x.valid&&!x.valid(selection)){tell("输入框选择已变化，未自动切换");return}
     switched.current=token
     const ok=pick(target.id,selection.model,{focusComposer:false,r8:{from:selection,auto:true}})
     if(ok===true)r8Remember(c.key,"auto")
     tell(ok===true?(limited?"已限额 · 下次使用 ":"5小时剩余 ≤15% · 下次使用 ")+target.name:"未切换，请核对模型档位")
     return
    }
    if(x.explicit)return
    const cand=r8API.pick(items,n.cfg,{draft:true,empty:true,busy})
    if(!cand){tell("无符合项目授权的账号，保留原选择");return}
    if(!items.some(r=>r.id===id)){return}
    // Initial draft selection only.
    if(!current||snapshot.providers!==c.providers||snapshot.sig!==sig){
     const source=items.find(r=>r.id===id)
     if(!source||r8Seen.has(c.key))return
     r8Remember(c.key,"checked")
     const ok=cand.id===id||pick(cand.id,selection.model,{focusComposer:false,r8:{from:selection,auto:true}})
     if(ok===true){r8Remember(c.key,"auto");tell("已自动选用 "+cand.name+" · 下次发送生效")}
     else tell("请核对模型和档位")
     return
    }
    r8Remember(c.key,"checked")
    n.choose(cand,true)
   }catch{if(ver===stamp.current)tell("账号状态暂不可用")}
  }
  refresh()
  return()=>{stamp.current++}
 },[sig,c.providers,blocked,locked,manualPick,cfg.enabled,show,!!current,!!c.explicit,!!c.empty,!!c.draft,isCodex,JSON.stringify(cfg),c.running,c.runs,c.workers,c.items,c.background,c.armed,c.actual,c.failure,c.resumeId])
 R.useEffect(()=>{
  if(!c.key)return
  if(c.running)r8Active.set(c.key,{id:c.actual||id,env:c.env,end:Date.now()+300000})
  else r8Active.delete(c.key)
 },[id,c.key,c.running,c.env,c.actual])

 const binding=JSON.stringify([c.env,c.thread??null])
 const api=R.useRef(null)
 const [fallback,setFallback]=R.useState(false)
 const allowed=cfg.allowed
 const identity=selection?.instanceId
 const eligible=r=>r.eligible&&!r.low5h&&r8API.authorized(r,cfg)

 const timeline=[]
 for(const run of (c.runs||[]).slice(-100).reverse()){
  const p=c.providers.find(x=>x.instanceId===(run.providerInstanceId??run.modelSelection?.instanceId))
  if(p?.driver!=="codex")continue
  const why=run.usageLimitContinuationOfRunId?"额度恢复":run.restartContinuationOfRunId?"重启恢复":run.manualContinuationOfRunId?"手动续接":""
  const previous=c.runs.find(x=>x.ordinal===run.ordinal-1)
  const prev=c.providers.find(x=>x.instanceId===previous?.providerInstanceId&&x.driver==="codex")
  const change=prev&&prev!==p&&prev.displayName&&!prev.displayName.includes("@")?prev.displayName+" → ":""
  const label=change+(p.displayName&&!p.displayName.includes("@")?p.displayName:p.instanceId)+" "+why+" "+({completed:"完成",failed:"失败",running:"运行中",cancelled:"已停止",interrupted:"中断",queued:"排队"})[run.status]
  if(label.endsWith("undefined"))continue
  const effort=run.modelSelection?.options?.find(x=>x.id==="reasoningEffort")?.value
  const meta=[run.modelSelection?.model,effort,run.checkpointId?"检查点":null].filter(Boolean).join(" · ")
  const t=Date.parse(run.completedAt||run.startedAt||run.createdAt)
  if(why&&timeline.at(-1)?.label===label&&timeline.at(-1)?.meta===meta)timeline.at(-1).count++
  else timeline.push({label,meta,count:1,time:Number.isFinite(t)?new Date(t).toLocaleString([], {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):"—"})
 }
 const target=c.providers.find(p=>p.instanceId===identity)
 const runningName=c.providers.find(p=>p.instanceId===c.actual)?.displayName
 const name=target?.displayName&&!target.displayName.includes("@")?target.displayName:identity
 const lock=()=>write(lockedKey,!locked)
 const mood=locked?"锁定":cfg.enabled?"Auto · "+rows.filter(eligible).length:"手动"
 const cp=r10Checkpoint(c,selection,rows,cfg,locked||blocked)
 if(cp.ready&&read("t3.r10.resume."+JSON.stringify([c.env,c.thread,c.resumeId]),false)){cp.ready=false;cp.reason="已申请续接，请核对运行记录"}
 const doResume=async()=>{
  if(!cp.ready||!c.resume||!window.confirm("从原任务检查点继续 · "+cp.source+" → "+name+"\n目标可读取完整历史、附件和项目资料。请确认已获授权、没有未核实的命令或外部写入，且不重复派工。"))return
  const lockId="t3.r10.resume."+JSON.stringify([c.env,c.thread,c.resumeId])
  if(!globalThis.navigator?.locks?.request){tell("当前环境无法防止重复续接，请用原生恢复");return}
  try{await navigator.locks.request(lockId,{ifAvailable:true},async lease=>{
   if(!lease||localStorage.getItem(lockId)){tell("此检查点已申请续接，请核对运行记录");return}
   if(next.current?.sig!==sig||next.current?.c!==c||read(lockedKey,false)||JSON.stringify(read(key,profile))!==JSON.stringify(cfg)||!c.valid(selection)||!r8API.quota(target,Date.now()).left){tell("对话或选择已改变，请重新核对");return}
   localStorage.setItem(lockId,JSON.stringify("requested"))
   tell("已申请原生续接，请核对运行记录")
   await c.resume()
  })}catch{tell("续接结果待核实，不自动重试")}
 }
 const backup=r104Next(rows,current,cfg,c.draft&&c.empty,c.running?{}:r104Busy(c.env))
 const hasGrant=current&&r8API.authorized(current,cfg)&&!current.global
 const pinned=manualPick||current&&!hasGrant&&!(c.draft&&c.empty)
 const lastRun=c.runs?.reduce((a,b)=>!a||a.ordinal<b.ordinal?b:a,null)
 const hitLimit=r105Limited(c,lastRun,id)
 const unavailable=current&&(!eligible(current)||hitLimit)&&!backup
 const mode=locked?"锁定":!cfg.enabled||pinned?"手动":unavailable?"无可用":(hitLimit||current?.low5h)&&backup?"待切换":"Auto"
 const reasons=rows.filter(r=>r.id!==id&&cfg.allowed.includes(r.key)&&!eligible(r)).map(r=>r.name+" · "+(r.reason||"项目授权需更新"))
 const explain=backup&&c.running&&current?.low5h?(c.sync?(c.pending?"等待审批或答复 · ":c.workers?.some(x=>x.status==="running")?"等待子任务 · ":c.workers?.some(x=>r105Pending(x,lastRun?.id))?"等待回执 · ":"等待安全交接至 "):"本轮结束后切至 ")+backup.name:unavailable&&reasons.length?reasons.join("；"):null
 const state={r11:!!c.sync,cp,doResume,explain,reasons,routeNote:note,candidate:backup?.name,available:rows.filter(eligible).length,binding,identity,name,mood,locked,lock,enabled:!!cfg.enabled,timeline,rows,allowed,blocked,scope:cfg.scope,
  note:note||(current?.left!=null&&current.left<=15?"剩余 "+current.left+"% · 额度偏低":""),
  active:c.actual&&runningName&&!runningName.includes("@")?runningName:null,
  recovery:c.autoResume?"重置后自动继续已开启":"重置后按原生设置或本次选择",
  toggle:()=>{if(!allowed.length&&!cfg.enabled)return;write(key,{...cfg,enabled:!cfg.enabled});tell("")},
  clear:()=>{if(window.confirm("清除本项目的自动选号授权？不影响登录和对话。")){write(key,{enabled:false,allowed:[],scope:null});tell("")}},
  permit:r=>{if(!c.project||!r?.key||r.global)return
   const has=allowed.includes(r.key)
   if(!has&&!r.authorizable)return
   if(JSON.stringify(read(key,profile))!==JSON.stringify(profile)){tell("授权已在其他窗口变更，请重新核对");bump();return}
   const grants={...cfg.grants}
   if(has)delete grants[r.key];else grants[r.key]=r.scope
   const a=has?allowed.filter(k=>k!==r.key):allowed.concat(r.key)
   write(key,{enabled:!!a.length&&cfg.enabled,allowed:a,grants,scope:a.length?(cfg.scope||r.scope):null});tell("")},
  select:r=>choose(r)}
 R.useLayoutEffect(()=>{
  if(!isCodex)return
  const registry=window.__t3R9??=new Map()
  if(!registry.has(binding))registry.set(binding,new Map())
  const group=registry.get(binding)
  group.set(api,state)
  const emit=()=>window.dispatchEvent(new CustomEvent('t3:r9:update'))
  emit()
  return()=>{group.delete(api);if(!group.size)registry.delete(binding);emit()}
 })
 R.useEffect(()=>{
  const sync=e=>{if(e.key===key||e.key===lockedKey)bump()}
  window.addEventListener("storage",sync)
  return()=>window.removeEventListener("storage",sync)
 },[key,lockedKey])
 if(!isCodex)return null
 const open=()=>{
  const detail={binding,found:false,settings:true}
  window.dispatchEvent(new CustomEvent("t3:r9:open",{detail}))
  if(!detail.found)setFallback(true)
 }
 const info=c.running&&c.actual?rows.find(r=>r.id===c.actual):current
 const pct=v=>Number.isFinite(v)?Number(v.toFixed(2))+"%":"—"
 const needsSettings=!allowed.length||pinned&&!hasGrant
 const action=locked?"解锁本对话":mode==="Auto"?"锁定本对话":mode==="待切换"?"查看下个候选":mode==="无可用"||needsSettings?"打开账号设置":cfg.enabled?"恢复本对话 Auto":"开启项目 Auto"
 const title=["当前账号  "+(info?.name||name),"5小时剩余  "+(info?.session===null?"仅周额度":pct(info?.session)),"周额度剩余  "+pct(info?.weekly),"下个候选  "+(backup?.name||"无"),"切换阈值  ≤15%","点击"+action].join("\n")
 const press=e=>{
  e.stopPropagation()
  if(read(lockedKey,false)!==locked||JSON.stringify(read(key,profile))!==JSON.stringify(profile)){bump();return}
  if(locked||mode==="Auto"){lock();return}
  if(mode!=="手动"||needsSettings){open();return}
  if(manualPick){r8Seen.delete(c.key);bump()}
  if(!cfg.enabled)state.toggle()
 }
 const color=({"Auto":"#39c98a","锁定":"#b0b3bd","手动":"#93969f","待切换":"#f1a84e","无可用":"#ef676c"})[mode]
 return h(R.Fragment,null,h("button",{type:"button","data-r104":mode,title,"aria-label":mode+" · "+action,onClick:press,style:{display:"inline-flex",alignItems:"center",gap:5,borderRadius:6,fontSize:12,fontWeight:500,padding:"3px 7px",background:color+"17",whiteSpace:"nowrap",cursor:"pointer"}},
 locked?h("svg",{width:12,height:12,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:1.6,"aria-hidden":true},h("rect",{x:3,y:7,width:10,height:8,rx:2}),h("path",{d:"M5 7V5a3 3 0 0 1 6 0v2"})):h("span",{"aria-hidden":true,style:{width:6,height:6,borderRadius:"50%",background:color}}),mode),
 fallback&&h("dialog",{ref:d=>{if(d&&!d.open)d.showModal?.()},onCancel:()=>setFallback(false),style:{background:"transparent",border:0,width:350,maxWidth:"95vw",padding:0,margin:"auto"}},
 h("button",{type:"button",onClick:()=>setFallback(false),style:{color:"white",background:"#171717",padding:5}},"关闭"),
 h(LocalQuotaDock,{env:c.env,activeId:identity,height:790,r8Thread:c.thread})))
}
