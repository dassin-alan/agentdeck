/* R14. Authorized shell snapshots only. Never scan storage or poll for thread bodies. */
function r14Source(threads,under,now){
 const native=vg({threads,now:new Date(now).toISOString(),workingShelfEnabled:false,delegatedUnderParent:under})
 const rows=native.pinnedThreads.concat(native.activeThreads)
 const children=threads.filter(t=>t.lineage?.relationshipToParent==="subagent"||under?.has(t.environmentId+"\u0000"+t.id))
 return {rows,children}
}
const r14NeedsUser=new Set(["approval","input","login","limit","failed","follow"])
const r14Tabs={issues:"异常",all:"全部",pending:"待处理",work:"工作中",done:"已完成",waiting:"等回执",handoff:"交接中",stalled:"疑似停滞",unread:"完成未读",today:"今日完成",history:"历史完成",stopped:"已中断",other:"其他"}
function r14IsNoProject(t,projects){
 if(t?.projectId==null||t.projectId==="")return true
 return !!projects?.get?.(t.environmentId+":"+t.projectId)?.isScratch
}
function r14Current(threads,route,projects){
 if(!route||!Array.isArray(threads))return null
 const t=threads.find(x=>LX(x)===route)
 if(!t||t.deletedAt||t.source?.deletedAt||t.source?.movedTo||t.handoff?.state==="departed"||r14IsNoProject(t,projects))return null
 return t.environmentId+":"+t.projectId
}
// Derive collaboration from authorized child summaries even when their receipts have expired.
function r142ChildActive(child){
 const s=child.source??{},r=child.latestRun??{},rt=child.runtime??{}
 if(child.archivedAt||s.archivedAt||child.settledOverride==="settled")return false
 const st=s.status??r.status,act=s.activityRunStatus??rt.status
 return !!(s.activeRunId||rt.activeRunId||child.remoteWorking||child.hasPendingApprovals||child.hasPendingUserInput||
  child.pendingSubagentRequest||child.blockedOnThreadWait||s.blockedOnThreadWait||child.runningSubagentCount>0||s.runningSubagentCount>0||
  ["running","waiting","queued","preparing","starting","pending"].includes(st)||["running","waiting","queued","preparing","starting","pending"].includes(act))
}
function r142ParentStats(children){
 const all=new Set(),active=new Set()
 for(const child of children??[]){
  const s=child.source??{},lineage=child.lineage??s.lineage,remote=child.delegatedFrom??s.delegatedFrom
  if(child.deletedAt||s.deletedAt||s.movedTo||child.handoff?.state==="departed")continue
  const id=remote?remote.threadId:lineage?.relationshipToParent==="subagent"?lineage.parentThreadId:null
  const environmentId=remote?remote.environmentId:child.environmentId
  if(id&&environmentId&&(id!==child.id||environmentId!==child.environmentId)){
   const k=LX({environmentId,id})
   all.add(k)
   if(r142ChildActive(child))active.add(k)
  }
 }
 return {all,active}
}
function r142Parents(children){return r142ParentStats(children).all}
function r142HasAgents(t,detail){
 return !!detail?.subagents?.some(x=>x.threadId===t.id&&(!x.environmentId||x.environmentId===t.environmentId))
}
function r142ActiveAgents(t,detail,rid){
 if(!detail?.subagents?.length)return false
 const lineage=r14Lineage(detail,rid)
 for(const x of detail.subagents){
  if(x.threadId!==t.id||x.environmentId&&x.environmentId!==t.environmentId)continue
  if(x.cancelledRunId||x.status==="cancelled")continue
  if(x.parked||!r14Terminal(x.status)&&x.status!=="idle")return true
  if(lineage.has(x.runId)&&x.origin==="app_owned"&&r14Terminal(x.status)&&["pending","claimed","delivered"].includes(x.completionDelivery?.state))return true
 }
 return false
}
function r14Rows(data,children=false){
 const {all:parents,active:activeParents}=r142ParentStats(data.children)
 const {prefs,now}=data,seen=new Set(),out=[],dayBounds=r12DateBounds(now)
 for(const t of data.loadRows??(children?data.children:data.rows)){
  const key=LX(t),s=t.source??{},r=t.latestRun??{}
  if(seen.has(key)||t.archivedAt||s.archivedAt||t.deletedAt||s.deletedAt||s.movedTo||t.handoff?.state==="departed"||t.settledOverride==="settled"||!data.loadRows&&(children||!data.native)&&r12Time(t.snoozedUntil)>now)continue
  seen.add(key)
  const version=r12Key(t),mark=prefs.marks?.[version]??{},pk=t.environmentId+":"+t.projectId
  const observed=data.details?.get(version),rid=s.latestRunId??r.runId
  const recent=observed?.stamp===r12Time(t.updatedAt)?observed?.value:null
  const running=(s.status??r.status)==="running"
  const cached=r14TaskKey(t)?r14Cached(t):running&&now-r12Time(t.updatedAt)>=300000?r14Cached(t,true):null
  const snapshot=cached??recent
  const detail=r14ProjectionMatches(t,snapshot,rid)?snapshot:null
  const state=r12State(t,mark,detail)||"other"
  const start=r12Time(s.latestRunStartedAt??r.startedAt??s.latestRunRequestedAt??r.requestedAt)
  const finished=r12Time(s.latestRunCompletedAt??r.completedAt),end=r1441End(t,mark,finished)
  const unread=state==="done"&&(mark.unread!==undefined&&mark.visit===(t.lastVisitedAt??null)?mark.unread:r12Time(t.lastVisitedAt)<end)
  const sel=r.modelSelection??s.modelSelection??t.modelSelection
  const id=r.modelId??sel?.model??sel?.modelId
  const model=typeof id==="string"?id:""
  const account=r12Account(t,data.entries)
  const group=r14NeedsUser.has(state)?"pending":state==="stopped"||state==="done"||state==="other"?state:"work"
  const noProject=r14IsNoProject(t,data.projects)
  const projectName=noProject?"无项目":data.labels?.get(pk)||data.projects?.get(pk)?.title||"项目未载入"
  const env=data.envNames?.get(t.environmentId)||t.environmentId
  const stamp=group==="done"?end:r12Time(t.updatedAt)||start
  const tags=prefs.tags?.[key]??[]
  const subPending=r14Pending(t).some(x=>x.kind==="subagent")
  const hasShellSub=!!(t.runningSubagentCount||s.runningSubagentCount||t.pendingSubagentRequest||subPending)
  const detailHasAgents=r142HasAgents(t,detail)
  const detailActiveAgents=detail?r142ActiveAgents(t,detail,rid):false
  const livePendingSub=!!(s.runningSubagentCount>0||t.pendingSubagentRequest||(t.runningSubagentCount>0||subPending)&&(!detail||r14Wait(t,detail)))
  const activeMulti=!!(activeParents.has(key)||livePendingSub||detailActiveAgents)
  const anyMulti=!!(activeMulti||parents.has(key)||hasShellSub||detailHasAgents||data.collaborations?.has(version))
  const collab=activeMulti?"active":anyMulti?"history":"none"
  const endDay=r12DateFrom(end,dayBounds),stampDay=r12DateFrom(stamp,dayBounds)
  const searchText=[t.title,projectName,env,account,model,...tags].join(" ").toLowerCase()
  const item={t,key,version,state,group,start,end,finished,unread,pk,noProject,projectName,account,model,now,stamp,env,tags,
    endDay,stampDay,searchText,
    online:data.connected.includes(t.environmentId),hidden:data.hidden,sleeping:data.sleeping,
    collab,activeMulti,historyMulti:collab==="history",multi:collab!=="none"}
  if(r14HasTree&&(group==="work"||detail?.subagents?.length))item.diag=r14Inspect(item,detail,now)
  if(detail)item.stats=r145Stats(t,detail,rid)
  item.issue=r145Issue(item)
  out.push(item)
 }
 const rank={pending:0,work:1,stopped:2,done:3,other:4}
 return out.sort((a,b)=>rank[a.group]-rank[b.group]||Number(!!b.t.pinnedAt)-Number(!!a.t.pinnedAt)||b.stamp-a.stamp||a.key.localeCompare(b.key))
}
function r14Tab(a,tab){
 const day=a.endDay??r12Date(a.end,a.now)
 switch(tab){
 case "issues":return !!(a.issue??r145Issue(a))
 case "unread":return a.unread
 case "today":return a.state==="done"&&day==="今天"
 case "history":return a.state==="done"&&day!=="今天"
 case "stalled":return !!a.diag?.stalled
 case "waiting":return a.state==="waiting"||a.diag?.ackPending
 default:return !tab||tab==="all"||a.group===tab||a.state===tab
 }
}
function r14CompileFilter(f,data){
 const filter=f??{},raw=(filter.query??"").trim().toLowerCase()
 const hasCurrent=Object.hasOwn(data??{},"current")
 const current=hasCurrent?data.current:Array.isArray(data?.threads)?r14Current(data.threads,data.route,data.projects):undefined
 return {
  f:filter,
  terms:raw?raw.split(/\s+/):null,
  from:filter.from?+new Date(filter.from+"T00:00:00"):NaN,
  to:filter.to?+new Date(filter.to+"T23:59:59.999"):NaN,
  hasCurrent,current
 }
}
function r14Matches(a,f,data,compiled){
 const c=compiled??r14CompileFilter(f,data),fl=c.f
 if(fl.tab&&!r14Tab(a,fl.tab))return false
 const noProject=a.noProject??r14IsNoProject(a.t,data?.projects)
 if(fl.project==="current"){
  if(c.hasCurrent||Array.isArray(data?.threads)){
   if(!c.current||noProject||a.pk!==c.current)return false
  }else if(!data?.scope?.has?.(a.pk))return false
 }else if(fl.project==="scope"){
  if(!data?.scope?.size||!data.scope.has(a.pk))return false
 }else if(fl.project==="none"){
  if(!noProject)return false
 }else if(fl.project){
  if(noProject||fl.project!==a.pk)return false
 }
 if(fl.env&&fl.env!==a.t.environmentId||fl.focus&&a.key!==fl.focus||fl.account&&a.account!==fl.account&&r145Key(a.t)!==fl.account||fl.model&&a.model!==fl.model||fl.tag&&!a.tags.includes(fl.tag))return false
 if(fl.read&&(!a.end||a.state!=="done"||a.unread!==(fl.read==="unread")))return false
 if(fl.role==="multi"&&!a.multi||fl.role==="multi-active"&&!a.activeMulti||fl.role==="multi-history"&&!a.historyMulti||fl.state&&a.state!==fl.state)return false
 if(fl.day){
  const stampDay=a.stampDay??r12Date(a.stamp,a.now)
  if(fl.day==="yesterday"&&stampDay!=="昨天"||fl.day==="today"&&stampDay!=="今天"||fl.day==="week"&&stampDay==="更早")return false
 }
 if(Number.isFinite(c.from)&&a.stamp<c.from||Number.isFinite(c.to)&&a.stamp>c.to)return false
 if(!c.terms)return true
 const text=a.searchText??[a.t.title,a.projectName,a.env,a.account,a.model,...a.tags].join(" ").toLowerCase()
 return c.terms.every(x=>text.includes(x))
}
function r14Summarize(rows,filters,tab,data){
 const counts={issues:0,all:0,pending:0,work:0,done:0,waiting:0,handoff:0,stalled:0,unread:0,today:0,history:0,stopped:0,other:0}
 const list=[],compiled=r14CompileFilter({...filters,tab:undefined},data)
 for(const a of rows){
  if(!r14Matches(a,compiled.f,data,compiled))continue
  counts.all++
  if(a.issue??r145Issue(a))counts.issues++
  if(a.group==="pending")counts.pending++
  else if(a.group==="work")counts.work++
  else if(a.group==="done")counts.done++
  else if(a.group==="stopped")counts.stopped++
  else if(a.group==="other")counts.other++
  if(a.state==="waiting"||a.diag?.ackPending)counts.waiting++
  if(a.state==="handoff")counts.handoff++
  if(a.diag?.stalled)counts.stalled++
  if(a.unread)counts.unread++
  if(a.state==="done"){
   const day=a.endDay??r12Date(a.end,a.now)
   if(day==="今天")counts.today++
   else counts.history++
  }
  if(r14Tab(a,tab))list.push(a)
 }
 return {counts,list:r145Rank(list,filters?.sort)}
}
function r14Safe(a,action,d){
 if(!a||a.version!==r12Key(a.t)||a.pk!==a.t.environmentId+":"+a.t.projectId||
  a.t.archivedAt||a.t.source?.archivedAt||a.t.deletedAt||a.t.source?.deletedAt||a.t.source?.movedTo||a.t.handoff?.state==="departed")return false
 if(action==="label")return true
 if(action==="read")return a.state==="done"
 const online=d.connected?d.connected.includes(a.t.environmentId):a.online
 if(!online||!d.can(a.t,action))return false
 if(action==="archive")return a.state==="done"&&r12State(a.t,d.prefs.marks?.[a.version],r14Cached(a.t))==="done"
 if(action==="snooze")return a.group!=="pending"&&a.group!=="work"&&!a.t.pinnedAt
 if(action==="pin"||action==="unpin")return !a.t.group&&!!a.t.pinnedAt===(action==="unpin")
 return false
}
function r14Age(ms){
 if(!(ms>=0))return "未知"
 const m=Math.floor(ms/60000)
 return m<1?"刚刚":m<60?m+" 分钟":m<1440?Math.floor(m/60)+" 小时 "+m%60+" 分":Math.floor(m/1440)+" 天"
}
function R14Detail({item:a,open,cache,remember,timeline,entries}){
 const h=Z.createElement,t=a.t,ref=Z.useMemo(()=>ma(t.environmentId,t.id),[t.environmentId,t.id])
 const projected=useR14Detail(ref),run=t.source?.latestRunId??t.latestRun?.runId
 const last=projected?.runs?.at(-1),current=last?.runId??last?.id??projected?.thread?.latestRunId
 const data=projected?.thread?.id===t.id&&run&&current===run?projected:null
 Z.useLayoutEffect(()=>{
  cache(a.version,data,r12Time(t.updatedAt))
  if(r14ProjectionMatches(t,data,run)&&Array.isArray(data.subagents))remember(a.version,r142HasAgents(t,data))
 },[a.version,t,run,data,cache,remember])
 const result=r13Final(data,run),sel=last&&data?last.modelSelection:null
 const opts=(sel??t.modelSelection)?.options
 const level=Array.isArray(opts)?opts.find(x=>/effort|thought.level/i.test(x.id))?.value:opts?.reasoningEffort??opts?.thought_level
 const actual=data&&last?.executedModel
 const calls=data?.turnItems?.filter(x=>x.runId===run&&["command_execution","dynamic_tool","mcp_tool_call","file_change"].includes(x.type))
 const risk=t.limitRecovery??t.source?.limitRecovery,transfer=t.handoff??t.source?.handoff
 const go=()=>open(t.environmentId,t.id)
 return h("div",{className:"r14-expansion"},
  h("div",{className:"r14-line"},h("strong",null,a.env+" · "+a.projectName),h("button",{"data-op":"open",onClick:go},a.state==="approval"?"查看审批":a.state==="input"?"前往回复":"打开对话 ↗")),
  h("p",null,[actual&&typeof actual==="string"?"执行模型 "+actual:a.model?"选择模型 "+a.model:"模型未知",typeof level==="string"?"选择档位 "+level:null,a.start?"开始于 "+new Date(a.start).toLocaleString():null,calls?"本轮工具记录 "+calls.length:null].filter(Boolean).join(" · ")),
  risk?h("p",null,risk.autoResume?"额度受限，待续接":"额度暂停，请检查账号状态"):null,
  transfer?h("p",null,"交接记录 · "+(transfer.state||transfer.status||"待核实")):null,
  !data?h("p",null,"本轮详情尚未载入，打开原对话可核对最新记录。"):null,
  r14HasTree?h(R14Tree,{row:a,detail:data,now:a.now,open,entries}):null,
  h(R145Timeline,{row:{...a,entries},detail:data,now:a.now,key:a.version,initial:timeline}),
  result?h("p",{className:"r14-summary"},result.text.slice(0,460)):null,
  result?.attachments?.length?h("button",{onClick:()=>{r13Jump(t,"file");go()}},"查看本轮附件 · "+result.attachments.length):null)
}
const r14Combos=["Alt+Shift+J","Alt+Shift+Y","Alt+Shift+U","Alt+Shift+G"]
function R14Tasks(props){
 const h=Z.createElement,[shown,show]=Z.useState(false),[prefs,sync]=Z.useState(r12Read),[now,tick]=Z.useState(Date.now)
 // Remember only a per-run flag for native agents without child shells. No thread bodies or disk storage.
 const [collaborations,setCollaborations]=Z.useState(()=>new Set())
 const remember=Z.useCallback((version,found)=>setCollaborations(prev=>{
  if(prev.has(version)===found)return prev
  const next=new Set(prev)
  if(found)next.add(version);else next.delete(version)
  if(next.size>512)next.delete(next.values().next().value)
  return next
 }),[])
 const [request,requestView]=Z.useState({}),previous=Z.useRef(null),undoState=Z.useRef(null)
 const slept=Z.useRef(0),last=Z.useRef(now),launch=Z.useRef(null)
 Z.useEffect(()=>{
  function refresh(){const stamp=Date.now();if(stamp-last.current>90000||document.hidden)slept.current=stamp+300000;last.current=stamp;if(!document.hidden)tick(stamp)}
  function update(){sync(r12Read())}
  function open(e){
   if(document.querySelector(".r14-board[open]"))return
   const detail=e?.detail
   requestView(detail&&["load","timeline","issues","settings","clean"].includes(detail.mode)?detail:{})
   refresh();show(true)
  }
  function hotkey(e){
   if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.repeat||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||e.target?.closest?.('input,textarea,[contenteditable]:not([contenteditable="false"]),select,[data-keybinding-capture],dialog')||document.querySelector('dialog[open],[aria-modal="true"]'))return
   const combo="Alt+Shift+"+e.code?.slice(3)
   const key=Object.keys(r145Keys(prefs)).find(k=>r145Keys(prefs)[k]===combo)
   if(key&&r14Combos.includes(combo)){e.preventDefault();if(key==="board")open();else r145Command(key)}
  }
  const timer=setInterval(refresh,30000),bindings=[["r14:open",open],["keydown",hotkey],["storage",update],["r12:results",update]]
  for(const [name,fn] of bindings)window.addEventListener(name,fn)
  document.addEventListener("visibilitychange",refresh)
  return()=>{clearInterval(timer);for(const [name,fn] of bindings)window.removeEventListener(name,fn);document.removeEventListener("visibilitychange",refresh)}
 },[prefs.r14Shortcut,prefs.r145Keys])
 const native=Z.useMemo(()=>props.rows?{rows:props.rows,children:props.children}:r14Source(props.threads,props.under,now),[props.rows,props.children,props.threads,props.under,now])
 const pending=Z.useMemo(()=>native.rows.reduce((n,t)=>n+Number(r14NeedsUser.has(r12State(t,prefs.marks?.[r12Key(t)]))),0),[native.rows,prefs])
 const current=r14Current(props.threads??native.rows,props.route,props.projects)
 const message=r145Notify(native.rows,props.connected,prefs,shown)
 const data={...props,...native,request,previous,undoState,now,prefs,collaborations,remember,native:!props.rows,current,hidden:document.hidden,sleeping:now<slept.current}
 Z.useLayoutEffect(()=>{for(const t of undoState.current?.tickets??[])r145UndoThread(t,data,true)},[data])
 function close(){show(false);launch.current?.focus({preventScroll:true})}
 return h(Z.Fragment,null,h("style",null,r14CSS),
  h("button",{className:"r14-launch",type:"button",title:prefs.r14Shortcut||"打开任务中心",ref:launch,onClick:()=>{requestView({});tick(Date.now());show(true)},"aria-haspopup":"dialog"},
   h("svg",{width:15,height:15,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round","aria-hidden":true},h("path",{d:"M1.5 4l1.2 1.3L5.2 2.5M7.5 4h7M1.5 11l1.2 1.3 2.5-2.8M7.5 11h7"})),
   "任务中心",message?h("span",{role:"status"},message):pending?h("span",null,pending+" 待处理"):h("small",null,"↗")),
  shown?T6.createPortal(h(R14Board,{data,close}),document.body):null)
}
function r1441Tags(tags,mode,text){
 if(!Array.isArray(tags))return null
 if(mode==="clear")return tags.length?[]:null
 if(!text)return null
 if(mode==="remove")return tags.includes(text)?tags.filter(k=>k!==text):null
 return tags.includes(text)||tags.length>=10?null:[text,...tags]
}
function R14Board({data,close}){
 const [revert,offer]=Z.useState(null)
 async function editLabels(mode){
  if(inFlight.current)return
  const text=label.trim(),scope=live.current?.scopeSig
  const changes=mode==="undo"?revert?.changes:targets.map(a=>({version:a.version,key:a.key,from:a.tags,to:r1441Tags(a.tags,mode,text)}))
  if(!changes?.length)return
  inFlight.current=true;lock(true);tell("")
  try{
   if(mode==="clear"&&!await data.confirm("清除选中 "+changes.length+" 条任务的全部标签？可撤销最近一次修改。"))return
   const apply=()=>{
    const current=live.current
    if(!current||scope!==current.scopeSig||mode==="undo"&&scope!==revert.scope){tell("范围已变化，请重新核对");return}
    const rows=new Map(current.visible.map(a=>[a.version,a])),done=[]
    const labels=JSON.parse(localStorage.getItem(r12StoreKey)||"{}")
    if(!labels||typeof labels!=="object"||Array.isArray(labels))throw Error()
    const tags=labels.tags??={}
    if(!tags||typeof tags!=="object"||Array.isArray(tags))throw Error()
    for(const c of changes){
     const item=rows.get(c.version)
     if(!c.to||!r14Safe(item,"label",current.data)||item.key!==c.key||JSON.stringify(tags[c.key]??[])!==JSON.stringify(c.from))continue
     if(c.to.length)tags[c.key]=c.to;else delete tags[c.key]
     done.push({...c,from:c.to,to:c.from})
    }
    if(done.length){
     localStorage.setItem(r12StoreKey,JSON.stringify(labels))
     offer(mode==="undo"?null:{changes:done,scope})
     window.dispatchEvent(new Event("r12:results"))
     pick(new Set())
    }
    tell("标签已更新 "+done.length+" 条，跳过 "+(changes.length-done.length)+" 条"+(changes.length>done.length?"（上限 10 个、重复、无匹配或任务已变化）":""))
   }
   if(window.navigator?.locks?.request)await window.navigator.locks.request(r12StoreKey,apply);else apply()
  }catch{tell("标签修改未确认，请检查可用空间和最新数据")}
  finally{lock(false);inFlight.current=false}
 }
 const h=Z.createElement,dialog=Z.useRef(null),search=Z.useRef(null),live=Z.useRef(null),inFlight=Z.useRef(false)
 const launchMode=data.request.mode,linked=!!launchMode
 const [returnTo,back]=Z.useState(()=>linked?data.previous.current??{filters:{},tab:"all"}:null)
 const [filters,set]=Z.useState(()=>linked?r145Request(data.request,data):{}),[tab,choose]=Z.useState(()=>linked?launchMode==="issues"?"issues":launchMode==="clean"?"done":"all":"all"),[more,expand]=Z.useState(launchMode==="settings"),[limit,page]=Z.useState(50)
 const [details,store]=Z.useState(new Map()),[active,select]=Z.useState(null),[multi,mode]=Z.useState(launchMode==="clean"),[selected,pick]=Z.useState(new Set())
 const [notice,tell]=Z.useState(""),[busy,lock]=Z.useState(false),[label,tag]=Z.useState(""),[saveName,name]=Z.useState("")
 const [shortcut,bind]=Z.useState("issues")
 function assign(k,v){
  if(v&&Object.entries(r145Keys(data.prefs)).some(([name,key])=>name!==k&&key===v)){tell("快捷键冲突，请先解除原绑定");return}
  r12Save(x=>{if(k==="board")x.r14Shortcut=v;else (x.r145Keys??={})[k]=v})
 }
 const saved=data.prefs.r14Saved??[]
 const cache=Z.useCallback((version,detail,stamp)=>store(old=>{
  if((old.get(version)?.value??null)===detail&&(!detail||old.get(version)?.stamp===stamp))return old
  const copy=new Map(old);if(detail)copy.set(version,{stamp,value:detail});else copy.delete(version)
  if(copy.size>24)copy.delete(copy.keys().next().value)
  return copy
 }),[])
 Z.useLayoutEffect(()=>{
  const el=dialog.current
  if(el.showModal)el.showModal();else el.setAttribute("open","")
  search.current.focus()
  return()=>{live.current=null;el.close?.()}
 },[])
 const rows=Z.useMemo(()=>r14Rows({...data,details,loadRows:filters.role==="load"?r145LoadRows(data):filters.role==="both"?[...data.rows,...data.children]:null},filters.role==="child"),[data,details,filters.role])
 Z.useLayoutEffect(()=>{if(!returnTo)data.previous.current={filters,tab}},[filters,tab,returnTo,data.previous])
 const {counts,list}=Z.useMemo(()=>r14Summarize(rows,filters,tab,data),[rows,filters,tab,data])
 const visible=list.slice(0,limit),targets=visible.filter(a=>selected.has(a.version))
 const scopeSig=JSON.stringify([filters.project||"",filters.env||"",filters.project==="current"?data.current||"":null,filters.project==="scope"&&data.scope?[...data.scope].sort():null])
 const prevScope=Z.useRef(scopeSig)
 Z.useLayoutEffect(()=>{
  live.current={data,visible,scopeSig,range:r145Scope(data)}
  if(prevScope.current!==scopeSig){
   prevScope.current=scopeSig
   if(selected.size)pick(new Set())
   if(active!==null)select(null)
   if(limit!==50)page(50)
   return
  }
  if(targets.length!==selected.size)pick(new Set(targets.map(a=>a.version)))
  if(active&&!visible.some(a=>a.version===active))select(null)
 },[data,visible,active,selected,scopeSig,limit])
 const init=Z.useRef(false)
 Z.useLayoutEffect(()=>{
  if(init.current||!visible.length)return
  init.current=true
  if(launchMode==="timeline"&&filters.focus===visible[0].key)select(visible[0].version)
  if(launchMode==="clean")pick(new Set(visible.filter(a=>r145Eligible(a,data)).map(a=>a.version)))
 },[visible])
 function reset(){pick(new Set());page(50);select(null);tell("");dialog.current?.querySelector(".r14-list")?.scrollTo?.(0,0)}
 function update(p){reset();set(f=>({...f,...p}))}
 function toggle(key){const next=new Set(selected);if(next.has(key))next.delete(key);else next.add(key);pick(next)}
 function open(env,id){if(busy)return;close();data.open(env,id)}
 async function batch(action){
  if(inFlight.current||!targets.length)return
  const ids=targets.map(a=>a.version),startScope=live.current?.scopeSig
  inFlight.current=true;lock(true);tell("")
  let ok=0,skipped=0,unknown=false,afterArchive=false,scopeChanged=false
  try{
   if(action==="unpin"&&!await data.confirm("取消所选范围内已置顶对话的置顶状态？"))return
   if(action==="archive"&&!await data.confirm("归档已选的 "+ids.length+" 条对话中符合条件的已完成任务？可在归档区恢复。"))return
   const local=[]
   for(const version of ids){
    const source=live.current
    if(!source)break
    if(source.scopeSig!==startScope){scopeChanged=true;break}
    const a=source.visible.find(x=>x.version===version)
    if(!r14Safe(a,action,source.data)){skipped++;continue}
    if(action==="read"){local.push(a);continue}
    let confirmed=false,result
    // The host calls onArchived after committing, before navigating away.
    try{
     result=await source.data.action(a.t,action,()=>{
      if(action==="archive"&&!confirmed){confirmed=true;ok++}
     })
    }catch{afterArchive=confirmed;unknown=true;break}
    if(result?._tag!=="Success"||action==="archive"&&!confirmed){afterArchive=confirmed;unknown=true;break}
    if(action!=="archive")ok++
   }
   if(local.length&&!scopeChanged){
    const written=r12Action(local.map(a=>a.t),"r12-read")
    if(written)ok+=local.length;else unknown=true
   }
  }catch{unknown=true}
  finally{
   inFlight.current=false;lock(false);pick(new Set())
   tell("已确认 "+ok+" 条，跳过 "+skipped+" 条"+(scopeChanged?"。项目范围已变化，已停止批量处理。":afterArchive?"。归档已生效，后续操作失败，已停止批量处理。":unknown?"。后续已停止，请核对未确认项。":""))
  }
 }
 async function settle(undo,items){
  if(inFlight.current)return
  const initial=live.current,plan=data.undoState.current
  const candidates=undo?plan?.tickets??[]:items.filter(a=>r145Eligible(a,data)).map(r145Ticket)
  const omitted=undo?0:items.length-candidates.length
  if(!candidates.length){tell("没有符合条件的任务，跳过 "+omitted+" 条");return}
  if(undo&&plan.range!==initial.range){tell("项目范围已变化，请返回原项目核对");return}
  inFlight.current=true;lock(true)
  try{
   const why=undo?"":"。跳过 "+omitted+" 条（未读 "+items.filter(a=>a.unread).length+"，待跟进 "+items.filter(a=>a.state==="follow").length+"，其他含收藏、置顶及状态待确认）"
   if(!await data.confirm((undo?"撤销搞定 ":"搞定 ")+candidates.length+" 条"+why+"？仅处理本次核对的任务。"))return
   const report=await r145Batch(candidates,ticket=>{
    const current=live.current
    if(!current||initial.scopeSig!==current.scopeSig||initial.range!==current.range)return "stop"
    const d=current.data
    if(undo){
     const t=r145UndoThread(ticket,d)
     return t?d.settle(t,true):"skip"
    }
    const a=current.visible.find(a=>a.version===ticket.version)
    const fresh=r12Read().marks?.[ticket.version]
    if(fresh?.follow||fresh?.star||fresh?.unread&&fresh.visit===(a?.t.lastVisitedAt??null))return "skip"
    if(!r145Eligible(a,d)||a.pk!==ticket.pk||r12Time(a.t.updatedAt)!==ticket.stamp||r12Time(a.t.lastVisitedAt)!==r12Time(ticket.visit))return "skip"
    return d.settle(a.t,false)
   })
   if(undo)data.undoState.current=null
   else if(report.ok.length)data.undoState.current={range:initial.range,tickets:report.ok}
   pick(new Set())
   tell("已确认 "+report.ok.length+" 条，跳过 "+(omitted+report.skip)+"，失败 "+report.failed+"，未确认 "+report.unknown+"，未执行 "+report.left+(report.unknown?"。已停止，请核对原对话":report.left?"。范围变化，已停止":""))
  }catch{tell("无法确认操作，请核对原对话")}
  finally{inFlight.current=false;lock(false)}
 }
 const button=(title,fn,extra={})=>h("button",{type:"button",onClick:fn,disabled:busy,...extra},title)
 const field=(key,title,values)=>h("select",{value:filters[key]||"",disabled:busy,"aria-label":title,onChange:e=>update({[key]:e.target.value})},
  h("option",{value:""},title),...Array.from(values,([k,v])=>h("option",{key:k,value:k},v)))
 const distinct=values=>[...new Set(values.filter(Boolean))].sort().map(k=>[k,k])
 const op=(id,title)=>button(title,()=>batch(id),{"data-op":id,disabled:busy||!targets.length||!targets.some(a=>r14Safe(a,id,data))})
 const roles=[...(filters.role==="load"?[["load","账号负载"]]:[]),["both","主任务与子任务"],["multi","多 Agent"],["multi-active","当前运行协作"],["multi-history","历史协作"],["child","子任务"]]
 const projects=Z.useMemo(()=>new Map(rows.filter(a=>!a.noProject).map(a=>[a.pk,a.projectName+" · "+a.env])),[rows])
 const badges=["all","pending","work","issues","done"]
 const menus=Object.keys(r14Tabs).filter(k=>!badges.includes(k)&&(r14HasTree||k!=="stalled"))
 function save(){
  const title=saveName.trim()
  if(title&&r12Save(x=>{x.r14Saved=[{title,filters,tab},...saved.filter(y=>y.title!==title)].slice(0,20)})){name("");tell("已保存筛选")}
 }
 function keys(e){
  e.stopPropagation()
  if(e.isComposing)return
  if(e.key==="Escape"){e.preventDefault();if(!busy)close()}
  if(!["ArrowDown","ArrowUp"].includes(e.key)||!e.target.matches(".r14-row,.r14-query"))return
  const els=Array.from(dialog.current.querySelectorAll(".r14-row"))
  e.preventDefault()
  const i=els.indexOf(e.target)+(e.key==="ArrowDown"?1:-1)
  if(i<0)search.current.focus();else els[i]?.focus()
 }
 return h("dialog",{className:"r14-board",ref:dialog,"aria-label":"任务中心",onKeyDown:keys,onCancel:e=>{e.preventDefault();if(!busy)close()},
  onMouseDown:e=>{if(e.target===dialog.current&&!busy&&e.clientX<dialog.current.getBoundingClientRect().left)close()}},
  h("header",null,h("div",{className:"r14-line"},h("div",null,h("strong",null,"任务中心"),h("small",null,"已载入 "+rows.length+" 条"+(filters.role==="child"?"子任务":"对话")+" · "+data.connected.length+" 个环境在线")),
   button("关闭",close,{"aria-label":"关闭任务中心"})),
   h("div",{className:"r14-tools"},
    h("input",{className:"r14-query",type:"search",ref:search,placeholder:"搜索任务、项目、模型或标签","aria-label":"搜索任务",value:filters.query||"",disabled:busy,onChange:e=>update({query:e.target.value})}),
    field("project","全部项目",[["current",data.current?"当前项目":"当前项目不可用"],["scope",data.scope?.size?"侧栏项目范围":"侧栏项目范围不可用"],["none","无项目"],...projects]),
    field("sort","默认排序",r145Sort),
    button("筛选"+(Object.values(filters).some(Boolean)?" ·":""),()=>expand(!more),{"aria-expanded":more}),
    button(multi?"退出多选":"多选",()=>{reset();mode(!multi)},{"data-op":"multi","aria-pressed":multi})),
   returnTo?h("div",{className:"r14-tools"},button("返回原筛选",()=>{reset();set(returnTo.filters);choose(returnTo.tab);back(null);mode(false);expand(false)},{"data-op":"back"}),
    h("small",null,filters.role==="load"?"本窗口 · "+(rows.find(a=>r145Key(a.t)===filters.account)?.account||"所选账号")+" · 运行与启动中":launchMode==="clean"?"当前项目 · 仅预选本页已读完成任务":"快捷查看")):null,
   more?h("div",{className:"r14-more"},
    h("div",{className:"r14-tools"},
     field("env","全部环境",new Map(rows.map(a=>[a.t.environmentId,a.env]))),field("state","全部状态",Object.entries({...r12Names,other:"状态未知"})),
     field("account","全部账号",new Map(rows.map(a=>[r145Key(a.t),a.account+" · "+a.env]))),field("model","全部模型",distinct(rows.map(a=>a.model))),
     field("role","主任务",roles),field("read","阅读状态",[["unread","未读"],["read","已读"]]),field("tag","全部标签",distinct(rows.flatMap(a=>a.tags))),
     field("day","全部时间",[["today","今日"],["yesterday","昨天"],["week","近七天"]]),
     ...["from","to"].map((k,i)=>h("input",{type:"date",key:k,"aria-label":i?"结束日期":"开始日期",disabled:busy,value:filters[k]||"",onChange:e=>update({[k]:e.target.value})})),
     button("清空筛选",()=>{reset();set({});choose("all")})),
    h("div",{className:"r14-tools"},
     h("input",{placeholder:"为筛选命名","aria-label":"保存筛选名称",value:saveName,maxLength:30,onChange:e=>name(e.target.value)}),
     button("保存",save,{disabled:busy||!saveName.trim()}),
     h("label",null,"快捷键 ",h("select",{"aria-label":"任务中心快捷键",value:data.prefs.r14Shortcut||"",onChange:e=>assign("board",e.target.value)},
      h("option",{value:""},"关闭"),...r14Combos.map(k=>h("option",{key:k},k))))),
    h("div",{className:"r14-tools"},
     h("select",{"aria-label":"快捷操作",value:shortcut,onChange:e=>bind(e.target.value)},...Object.entries(r145Actions).map(([k,v])=>h("option",{value:k,key:k},v))),
     h("select",{"aria-label":"操作快捷键",value:r145Keys(data.prefs)[shortcut]||"",onChange:e=>assign(shortcut,e.target.value)},h("option",{value:""},"未绑定"),...r14Combos.map(k=>h("option",{key:k},k))),
     h("select",{"aria-label":"通知模式",value:data.prefs.r145Notify||"native",onChange:e=>r12Save(x=>{x.r145Notify=e.target.value})},
      ...Object.entries({native:"沿用 T3 通知",off:"关闭通知",badge:"仅未读数字",app:"应用内静默",system:"系统通知（遵循权限）",issues:"仅异常通知"}).map(([k,v])=>h("option",{value:k,key:k},v))),
     ...[["r145Children","全部子任务结束提示"],["r145Projects","项目计数"]].map(([k,v])=>h("label",{key:k},h("input",{type:"checkbox",checked:!!data.prefs[k],onChange:e=>r12Save(x=>{x[k]=e.target.checked})}),v))),
    saved.length?h("div",{className:"r14-tools"},...saved.map(x=>h("span",{key:x.title},button(x.title,()=>{reset();set(x.filters);choose(x.tab)}),
     button("×",()=>r12Save(o=>{o.r14Saved=saved.filter(y=>y.title!==x.title)}),{"aria-label":"移除 "+x.title})))):null):null,
   h("nav",{"aria-label":"任务状态"},...badges.map(k=>button(r14Tabs[k]+" "+counts[k],()=>{reset();choose(k)},{key:k,"data-tab":k,"aria-pressed":k===tab})),
    h("select",{"aria-label":"更多状态",disabled:busy,value:badges.includes(tab)?"":tab,onChange:e=>{reset();choose(e.target.value||"all")}},h("option",{value:""},"更多状态"),...menus.map(k=>h("option",{value:k,key:k},r14Tabs[k]+" "+counts[k])))),
   multi?h("div",{className:"r14-tools r14-batch"},button(targets.length===visible.length?"取消选择":"选中本页",()=>pick(new Set(targets.length===visible.length?[]:visible.map(a=>a.version))),{"data-op":"page"}),
    h("small",null,targets.length+" 条"),op("read","结果已读"),op("pin","置顶"),op("unpin","取消置顶"),op("snooze","延后 1 小时"),op("archive","归档…"),
    button("批量搞定…",()=>settle(false,targets),{"data-op":"settle",disabled:busy||!targets.length}),
    button("整理本页已读…",()=>settle(false,visible),{"data-op":"clean"}),
    h("input",{value:label,disabled:busy,maxLength:20,placeholder:"输入标签","aria-label":"标签",onChange:e=>tag(e.target.value)}),...[[ "add","添加标签"],["remove","移除标签"],["clear","清除全部标签…"]].map(([mode,title])=>button(title,()=>editLabels(mode),{key:mode,"data-op":"label-"+mode,disabled:busy||!targets.length||mode!=="clear"&&!label.trim()})),
    revert&&button("撤销标签修改",()=>editLabels("undo"))):null),
  data.undoState.current&&h("div",{className:"r14-tools"},button("撤销上次搞定…",()=>settle(true),{"data-op":"unsettle"})),
  h("div",{className:"r14-list"},...visible.map(a=>{
   const on=a.version===active
   const info=[filters.role==="load"||filters.role==="both"?a.t.lineage?.relationshipToParent==="subagent"||a.t.delegatedFrom?"子任务":"主任务":"",a.projectName,a.env,a.account,a.model,a.activeMulti?"当前协作":a.historyMulti?"历史协作":"",...a.tags.map(t=>"#"+t)].filter(Boolean).join(" · ")
   const status=tab==="issues"?a.issue:(!a.online?"离线 · ":"")+(a.state==="done"&&a.unread?"完成未读":a.diag?.stalled?"疑似停滞":a.diag?.ackPending?"待签收":r12Names[a.state]||"暂无状态")
   const age=a.group==="work"&&a.start?a.now-a.start:a.stamp?a.now-a.stamp:NaN
   return h("section",{key:a.version},
    h("div",{className:"r14-choice"},multi?h("input",{type:"checkbox",checked:selected.has(a.version),disabled:busy,onChange:()=>toggle(a.version),"aria-label":"选择 "+a.t.title}):null,
     button(h(Z.Fragment,null,h("span",{className:"r14-label"},h("b",{title:a.t.title},a.t.pinnedAt?"↑ ":"",a.t.title||"未命名任务"),h("small",{title:info},info)),
      h("span",{"data-group":a.group},status),h("small",{className:"r14-age"},filters.sort?r145Display(a,filters.sort):r14Age(age))),
      ()=>select(on?null:a.version),{className:"r14-row","aria-expanded":on})),
    on?h(R14Detail,{item:a,open,cache,remember:data.remember,timeline:!!filters.focus,entries:data.entries}):null)
  }),!list.length?h("p",{className:"r14-empty"},"当前范围暂无匹配任务",button("查看全部",()=>{reset();choose("all");set({})})):null,
  list.length>limit?button("再显示 "+Math.min(50,list.length-limit)+" 条",()=>page(limit+50),{className:"r14-next"}):null),
  h("footer",null,h("span",{role:"status"},busy?"正在核对所选任务…":notice||(["tools","subs","waiting"].includes(filters.sort)?"仅统计已核实详情，未知排在末尾":"仅统计可见摘要，已归档、延后和已整理的对话除外")),h("span",null,visible.length+" / "+list.length)))
}
