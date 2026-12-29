/* R12 · projections over the native, scoped inbox. Never mutate a thread. */
const r12StoreKey="t3.r12.results.v1";
function r12Read(){
 try{const x=JSON.parse(localStorage.getItem(r12StoreKey));if(x&&typeof x==="object"&&!Array.isArray(x))return x}catch{}
 return {}
}
function r12Save(change){
 const x=r12Read();change(x);
 try{localStorage.setItem(r12StoreKey,JSON.stringify(x));window.dispatchEvent(new Event("r12:results"));return true}
 catch{window.alert("本机无法保存侧栏偏好，请检查可用空间。")}
}
function r12Time(x){
 // Native source timestamps are Effect DateTime objects. Projected rows use ISO strings.
 const ms=typeof x==="string"?Date.parse(x):x instanceof Date?x.getTime():x?.epochMilliseconds??x;
 return Number.isFinite(ms)&&Math.abs(ms)<=8640000000000000?ms:0
}
function r12Key(t){return JSON.stringify([LX(t),t.source?.latestRunId??t.latestRun?.runId??null])}
function r12State(t,mark={},detail){
 const s=t.source??{},r=t.latestRun??{},rt=t.runtime??{},q=s.pendingRuntimeRequest?.kind,
 status=s.status??r.status, activity=s.activityRunStatus??rt.status, cue=Cv(t),
 tasks=t.pendingBackgroundTasks??s.pendingBackgroundTasks??[],rid=s.latestRunId??r.runId,
 rec=t.limitRecovery??s.limitRecovery,handoff=t.handoff??s.handoff,
 waiting=r14Wait(t,detail);
 if(t.hasPendingApprovals||t.pendingSubagentRequest==="approval"||cue==="approval"||q&&q!=="user_input"&&q!=="auth_refresh")return "approval";
 if(t.hasPendingUserInput||t.pendingGuestMessageCount>0||t.hasActionableProposedPlan||t.pendingSubagentRequest||q==="user_input"||["action","input","request"].includes(cue)||tasks.some(b=>b.needsUserAction))return "input";
 if(q==="auth_refresh"||rt.lastErrorClass==="authentication"&&status==="failed")return "login";
 if(["pending","departing","running","switching","resuming","transferring"].includes(handoff?.state??handoff?.status)||handoff?.inProgress)return "handoff";
 if(rec&&(!rec.runId||rec.runId===rid))return rec.autoResume===true?"reset":"limit";
 if(handoff?.state==="failed"||status==="failed"||activity==="failed"||cue==="failed"||cue==="limited")return rt.lastErrorClass==="usage_limit"||cue==="limited"?"limit":"failed";
 if(["cancelled","interrupted","rolled_back"].includes(status)||s.latestRunStopRequested)return !waiting&&!s.activeRunId&&!rt.activeRunId&&mark.manual&&["cancelled","interrupted"].includes(status)?(mark.follow?"follow":"done"):"stopped";
 if(waiting||status==="waiting"||activity==="waiting")return "waiting";
 if([activity,status].includes("queued"))return "queued";
 if([activity,status].some(x=>["preparing","starting","pending"].includes(x))||cue==="preparing")return "preparing";
 if(s.activeRunId||rt.activeRunId||status==="running"||activity==="running"||t.remoteWorking||cue==="working")return "running";
 const end=r12Time(t.source?s.latestRunCompletedAt:r.completedAt);
 if(!rid||r.runId&&r.runId!==rid||status!=="completed"||!end||r.status&&r.status!=="completed"||s.latestRunQuiet||end<Math.max(r12Time(s.latestRunStartedAt),r12Time(s.latestRunRequestedAt),r12Time(t.latestUserMessageAt)))return null;
 return mark.follow?"follow":"done"
}
const r12Names={approval:"待审批",input:"待回复",login:"待登录",limit:"额度暂停",failed:"需处理",stopped:"已中断",follow:"待跟进",handoff:"交接中",running:"运行中",preparing:"准备中",waiting:"等回执",queued:"排队中",reset:"等重置",done:"已完成"};
function r12Action(items,id){
 return r12Save(x=>{const marks=x.marks??={};for(const t of items){
 const k=r12Key(t),a=marks[k]??={};
 if(id==="r12-manual"){a.manual=Date.now();a.unread=false;a.visit=t.lastVisitedAt??null}
 if(id==="r12-follow")a.follow=true;
 if(id==="r12-done")a.follow=false;
 if(id==="r12-star")a.star=true;
 if(id==="r12-unstar")a.star=false;
 if(id==="r12-read"||id==="r12-unread"){a.unread=id==="r12-unread";a.visit=t.lastVisitedAt??null}
 }})
}
function r12Menu(t,menu,model){
 const item=model?.byKey.get(LX(t));if(!item)return menu;
 const extra=[],add=(id,label)=>extra.push({id:"r12-"+id,label});
 if(item.state==="stopped"&&["cancelled","interrupted"].includes(t.source?.status??t.latestRun?.status))add("manual","标记完成");
 if(item.state==="follow")add("done","移回已完成");
 if(item.state==="done"){
  add("open","打开对话");add("peek","预览、复制摘要或打开附件");add("end","跳到最后结果");add("focus","继续任务");if(r12Flags.stats)add("stats","查看统计");add("subs","查看子任务");add("follow","标记为待跟进");
  add(item.unread?"read":"unread",item.unread?"标记结果已读":"标记结果未读");
  add(item.star?"unstar":"star",item.star?"取消收藏":"收藏结果");
  add("project","查看该项目的已完成任务")
 }
 return extra.length?[...extra,...menu]:menu
}
const r14ProbeMax=4,r14ProbeCap=64,r14ProbeMsDefault=3000;
function r14Paused(){
 if(typeof document!=="undefined"&&document.hidden)return true;
 const nav=typeof window!=="undefined"&&window.navigator||typeof navigator!=="undefined"&&navigator;
 return nav?.onLine===false
}
function r14SelectProbes(candidates,route,ui){
 if(ui.paused??r14Paused())return {probes:[],regularStamps:[],rotate:false,paused:true};
 const probes=[],regularStamps=[],served=ui.probeState?.served;
 const routeCand=route!=null?candidates.find(c=>c.key===route)??null:null;
 if(routeCand)probes.push({t:routeCand.t,stamp:routeCand.stamp});
 const budget=routeCand?r14ProbeMax-1:r14ProbeMax;
 const pool=candidates.filter(c=>c!==routeCand&&!c.resolved);
 const ordered=served?.size?pool.slice().sort((a,b)=>(served.get(a.stamp)??0)-(served.get(b.stamp)??0)):pool;
 for(const c of ordered.slice(0,budget)){
  probes.push({t:c.t,stamp:c.stamp});
  regularStamps.push(c.stamp)
 }
 return {probes,regularStamps,rotate:pool.length>budget,paused:false}
}
function useR12UI(scope){
 const [filters,change]=Z.useState({}),[multi,setMulti]=Z.useState(false),[checks,setChecks]=Z.useState(()=>new Map());
 const [probeState,setProbeState]=Z.useState(()=>({turn:0,served:new Map()}));
 const [paused,setPaused]=Z.useState(r14Paused);
 const update=d=>change(v=>({...v,...d}));
 const [prefs,set]=Z.useState(r12Read),[query,filter]=Z.useState(""),[project,choose]=Z.useState(null),[tools,show]=Z.useState(false),
 [height,resize]=Z.useState(()=>window.innerHeight),[now,tick]=Z.useState(Date.now);
 Z.useEffect(()=>{
  const sync=e=>{if(!e.key||e.key===r12StoreKey)set(r12Read())},size=()=>resize(window.innerHeight),syncPause=()=>setPaused(r14Paused());
  window.addEventListener("storage",sync);window.addEventListener("r12:results",sync);window.addEventListener("resize",size);
  window.addEventListener("online",syncPause);window.addEventListener("offline",syncPause);document.addEventListener("visibilitychange",syncPause);
  const id=setInterval(()=>{if(!document.hidden)tick(Date.now())},30000);
  return()=>{clearInterval(id);window.removeEventListener("storage",sync);window.removeEventListener("r12:results",sync);window.removeEventListener("resize",size);
   window.removeEventListener("online",syncPause);window.removeEventListener("offline",syncPause);document.removeEventListener("visibilitychange",syncPause)}
 },[]);
 const clear=()=>{filter("");choose(null);change({})};
 const prevScope=Z.useRef(scope);
 Z.useLayoutEffect(()=>{
  clear();setMulti(false);show(false);
  if(prevScope.current!==scope){
   prevScope.current=scope;
   setChecks(prev=>prev.size?new Map():prev);
   setProbeState(prev=>prev.turn||prev.served.size?{turn:0,served:new Map()}:prev)
  }
 },[scope]);
 const rotateProbes=Z.useCallback((activeStamps,keepStamps)=>{
  setProbeState(prev=>{
   const turn=prev.turn+1,served=new Map();
   for(const [k,v] of prev.served)if(keepStamps.has(k))served.set(k,v);
   for(const s of activeStamps)if(keepStamps.has(s))served.set(s,turn);
   // Keep one turn number per live stamp. Evicting older live entries starves the tail.
   return {turn,served}
  })
 },[]);
 const pruneProbes=Z.useCallback(keepStamps=>{
  setChecks(prev=>{
   let dirty=false;
   if(!dirty)for(const k of prev.keys())if(!keepStamps.has(k)){dirty=true;break}
   if(!dirty)return prev;
   const next=new Map();
   for(const [k,v] of prev)if(keepStamps.has(k)){next.set(k,v)}
   return next
  });
  setProbeState(prev=>{
   let dirty=false;
   for(const k of prev.served.keys())if(!keepStamps.has(k)){dirty=true;break}
   if(!dirty)return prev;
   const served=new Map();
   for(const [k,v] of prev.served)if(keepStamps.has(k))served.set(k,v);
   return {turn:prev.turn,served}
  })
 },[]);
 const scopeKey="scope:"+String(scope),view=prefs[scopeKey]??{};
 const patch=diff=>r12Save(x=>{x[scopeKey]={...x[scopeKey],...diff}});
 return {scope,clear,multi,setMulti,...filters,update,prefs,view,patch,query,filter,project,choose,tools,show,now,checks,setChecks,probeState,paused,rotateProbes,pruneProbes,probeMs:r14ProbeMsDefault,limit:height<800?3:height<1100?4:5}
}
function r1441End(t,mark,finished){
 return ["interrupted","cancelled"].includes(t.source?.status??t.latestRun?.status)&&r12Time(mark.manual)||finished||0
}
function r12Account(t,providers){
 const id=t.source?.modelSelection?.instanceId??t.source?.providerInstanceId??t.runtime?.providerInstanceId??t.providerInstanceId??t.latestRun?.providerInstanceId;
 const entry=providers?.get(t.environmentId)?.get?.(id);
 const name=entry?.displayName??entry?.label??entry?.name;
 if(typeof name==="string"&&name.trim()&&name.length<64&&!name.includes("@")&&!/^gemini$/i.test(name.trim()))return name.trim();
 if(id==="antigravity_2"||id==="antigravity_3")return id==="antigravity_2"?"A1":"A2";
 if(id==="opencode")return "Go";
 const m=/^(?:codex_)?(team|pro|plus)(?:_(\d+))?$/.exec(id||"");
 return m?m[1][0].toUpperCase()+(m[2]||1):typeof id==="string"&&/^[\w-]{1,16}$/.test(id)?id:"未知账号"
}
function t3WorkPartition(list,ui,route,ctx){
 const {prefs,view,query,project,limit}=ui,pending=[],work=[],done=[],byKey=new Map(),seen=new Set(),candidates=[];
 // Respect native parking before considering projections of the same thread.
 function parked(rows=[]){
  const unique=rows.filter(t=>{const k=LX(t);if(seen.has(k))return false;seen.add(k);return true});
  return unique.length===rows.length?rows:unique
 }
 const snoozedThreads=parked(list.snoozedThreads),settledThreads=parked(list.settledThreads),pins=new Set(list.pinnedThreads.map(LX));
 function keep(t){
  const key=LX(t);if(seen.has(key))return false;seen.add(key);
  if(t.archivedAt||t.deletedAt||t.source?.archivedAt||t.source?.deletedAt||t.source?.movedTo||t.handoff?.state==="departed"||t.snoozedUntil&&r12Time(t.snoozedUntil)>(ui.now??Date.now()))return false;
  const stamp=ui.setChecks?r14TaskKey(t):null;
  const rid=t.source?.latestRunId??t.latestRun?.runId;
  const rawStored=stamp?ui.checks?.get(stamp)??null:null;
  const stored=rawStored&&r14ProjectionMatches(t,rawStored,rid)?rawStored:null;
  const detail=stored??(stamp?r14Cached(t):null);
  if(stamp)candidates.push({t,key,stamp,resolved:!!(stored&&r14ProbeResolved(t,stored))});
  const mark=prefs.marks?.[r12Key(t)]??{},state=r12State(t,mark,detail);
  if(!state||!(state==="done"?r12Flags.done:r12Flags.work))return true;
  const pk=t.environmentId+":"+t.projectId,projectName=ctx.labels?.get(pk)||ctx.projects?.get(pk)?.title||"无项目";
  const finished=r12Time(t.source?.latestRunCompletedAt??t.latestRun?.completedAt);
   const end=r1441End(t,mark,finished);
  const unread=mark.unread!==undefined&&mark.visit===(t.lastVisitedAt??null)?mark.unread:r12Time(t.lastVisitedAt)<end;
  const sel=t.latestRun?.modelSelection??t.source?.modelSelection??t.modelSelection;
  const modelId=t.latestRun?.modelId??sel?.model??sel?.modelId;
  const start=r12Time(t.source?.latestRunStartedAt??t.latestRun?.startedAt??t.source?.latestRunRequestedAt??t.latestRun?.requestedAt);
  const it={t,key,state,version:r12Key(t),now:ui.now,path:ctx.projects?.get(pk)?.cwd,model:typeof modelId==="string"?modelId:"",start,duration:start&&start<=finished?finished-start:null,projectName,pk,account:r12Account(t,ctx.entries),end,unread,star:!!mark.star,pin:!!t.pinnedAt||pins.has(key)};
  if(detail)it.checked=detail;
  byKey.set(key,it);(state==="done"?done:["approval","input","login","limit","failed","stopped","follow"].includes(state)?pending:work).push(it);return false
 }
 const pinnedThreads=list.pinnedThreads.filter(keep),activeThreads=list.activeThreads.filter(keep);
 if(prefs.r145Projects){
  const totals=new Map()
  for(const item of byKey.values()){
   if(!totals.has(item.pk))totals.set(item.pk,[0,0,0])
   const n=totals.get(item.pk)
   if(item.state==="done")n[2]+=Number(item.unread)
   else if(["approval","input","login","limit","failed","stopped","follow"].includes(item.state))n[1]++
   else n[0]++
   item.totals=n
  }
 }
 const probeStamps=new Set(candidates.map(c=>c.stamp));
 const plan=ui.setChecks?r14SelectProbes(candidates,route,ui):{probes:[],regularStamps:[],rotate:false,paused:false};
 const order=Object.keys(r12Names),tie=(a,b)=>a.key.localeCompare(b.key);
 pending.sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||b.pin-a.pin||a.start-b.start||tie(a,b));
 work.sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||b.pin-a.pin||a.start-b.start||tie(a,b));
 done.sort((a,b)=>b.pin-a.pin||b.end-a.end||tie(a,b));
 const q=query.toLowerCase().trim(),bounds=ui.day?r12DateBounds(ui.now??Date.now()):null,filtered=done.filter(a=>{
  const day=bounds?r12DateFrom(a.end,bounds):null;
  return (project==null||a.pk===project)&&(!ui.starOnly||a.star)&&(!ui.unreadOnly||a.unread)&&
    (!ui.day||(ui.day==="近七天"?day!=="更早":day===ui.day))&&(!ui.account||a.account===ui.account)&&(!ui.model||a.model===ui.model)&&
    (!q||(q==="★"?a.star:[a.t.title,a.projectName,a.account,a.model].join(" ").toLowerCase().includes(q)))
 });
 const by={old:(a,b)=>a.end-b.end,unread:(a,b)=>b.unread-a.unread,star:(a,b)=>b.star-a.star,duration:(a,b)=>(b.duration??-1)-(a.duration??-1),project:(a,b)=>a.projectName.localeCompare(b.projectName,"zh")};
 if(Object.hasOwn(by,ui.sort))filtered.sort((a,b)=>by[ui.sort](a,b)||b.end-a.end||tie(a,b));
 const sections=[],visible=[];
 function add(id,title,rows){
  const open=view[id]!==false,n=limit+(Number(view[id+"More"])||0),page=open?rows.slice(0,n):[],items=page.slice();
  if(open&&rows.slice(n).some(x=>x.key===route))items.push(byKey.get(route));
  visible.push(...items.map(i=>i.t));sections.push({id,title,rows,page,items,open,extra:rows.length-items.length})
 }
 if(r12Flags.work&&pending.length)add("pending","待处理",pending);
 if(r12Flags.work)add("work","工作中",work);
 if(r12Flags.done)add("done","已完成",filtered);
 return {...list,snoozedThreads,settledThreads,pinnedThreads,activeThreads,workingThreads:[...pending,...work,...done].map(i=>i.t),r12:{ui,route,byKey,sections,visible,done,probes:plan.probes,probeStamps,probeRotate:plan.rotate,probePaused:plan.paused,regularProbeStamps:plan.regularStamps}}
}
// Only the presentation changes. Keep native settlement for undo, search, selection and drag.
function r1422ProjectLists(groups,active,settled,keep,enabled){
 if(groups===null)return {folders:null,shelf:settled};
 if(!enabled||!settled.length)return {folders:Nne(groups,active,keep),shelf:settled};
 // Let the host resolve merged folders, scratch projects and remote environments.
 const folders=Nne(groups,[...active,...settled],keep),remaining=new Set(settled);
 for(const folder of folders){
  const current=[],returned=[];
  for(const t of folder.threads)(remaining.delete(t)?returned:current).push(t);
  if(!returned.length||!current.length)continue;
  // Preserve the native order within each list, including manual active-thread ordering.
  const rows=[];let i=0;
  for(const t of current){
   const at=r12Time(t.updatedAt);
   while(i<returned.length&&r12Time(returned[i].settledAt)>at)rows.push(returned[i++]);
   rows.push(t)
  }
  folder.threads=rows.concat(returned.slice(i))
 }
 return {folders,shelf:[...remaining]}
}
function r12DateBounds(now){
 const d=new Date(now);d.setHours(0,0,0,0);
 const today=+d;d.setDate(d.getDate()-1);const yesterday=+d;d.setDate(d.getDate()-5);return {today,yesterday,week:+d}
}
function r12DateFrom(ms,b){
 return ms>=b.today?"今天":ms>=b.yesterday?"昨天":ms>=b.week?"近七天":"更早"
}
function r12Date(ms,now){
 return r12DateFrom(ms,r12DateBounds(now))
}
function T3WorkSignal({item}){
 if(!item)return null;
 const {state,end,unread}=item,h=Z.createElement,done=state==="done",mins=Math.max(0,Math.floor(((item.now??Date.now())-end)/60000)),day=r12Date(end,item.now??Date.now());
 const label=done?day==="今天"?(mins<1?"刚刚":mins<60?mins+" 分钟":Math.floor(mins/60)+" 小时"):day==="昨天"?day:new Date(end).toLocaleDateString("zh-CN",{month:"numeric",day:"numeric"}):r12Names[state];
 const tip=done?(unread?"未读 · ":"")+new Date(end).toLocaleString():label;
 return h("span",{className:"t3ws-signal","data-r13-key":item.key,"data-state":state,title:tip,"aria-label":tip},state==="running"?h("i",{"aria-hidden":true}):done&&unread?h("b",{"aria-hidden":true}):null,state==="running"?(item.start&&item.start<=item.now?Math.floor((item.now-item.start)/60000)+"m":""):state==="failed"?"! "+label:label)
}
function T3WorkMeta({item,name,icon,agents,env}){
 const h=Z.createElement,title=name||item?.projectName||"无项目";
 return h("div",{className:"t3ws-meta"},icon,h("span",{title},title),item?.totals?h("small",{title:"工作中 / 待处理 / 完成未读"},item.totals.join("/")):null,item?.star?h("span",{title:"已收藏"},"★"):null,item?.pin?h("span",{title:"置顶"},"↑"):null,
 env&&!/^(localhost|local|本机|本地|laptop-|desktop-)/i.test(env)?h("small",{title:env},env):null,item?.account?h("strong",null,item.account):agents)
}

