function r13Jump(t,id){
 const req={env:t.environmentId,id:t.id,run:t.source?.latestRunId??t.latestRun?.runId,action:id,expires:Date.now()+8000};
 window.__r13Jump=req;
 window.dispatchEvent(new Event("r13:jump"));
 setTimeout(()=>{if(window.__r13Jump===req){delete window.__r13Jump;window.dispatchEvent(new CustomEvent("r13:info",{detail:"当前视图没有可用的操作，请打开对话核对。"}))}},8050)
}
function r13Final(data,run){
 if(!data||!run)return null;
 const last=data.runs?.at(-1);
 if(last&&(last.runId??last.id)!==run)return null;
 return data.messages?.findLast(m=>m.role==="assistant"&&!m.streaming&&(m.runId===run||!m.runId&&!!m.id&&m.id===last?.assistantMessageId)&&typeof m.text==="string")??null
}
function r1441Subs(t,d,rid){
 if(!Array.isArray(d?.subagents)||!r14ProjectionMatches(t,d,rid))return null
 const chain=r14Lineage(d,rid),seen=new Map(),totals=[0,0,0]
 for(const n of d.subagents){
  if(n.threadId!==t.id||n.environmentId&&n.environmentId!==t.environmentId)continue
  if(!n.id||!n.runId||seen.has(n.id)&&seen.get(n.id)!==n.runId)return null
  if(seen.has(n.id))continue
  seen.set(n.id,n.runId)
  totals[n.runId===rid?0:chain.has(n.runId)?1:2]++
 }
 return totals
}
function R13Preview({item,anchor,close,enter,leave,navigate,focused}){
 const h=Z.createElement,t=item.t,ref=Z.useMemo(()=>ma(t.environmentId,t.id),[t.environmentId,t.id]);
 const data=useR14Detail(ref),run=t.source?.latestRunId??t.latestRun?.runId;
 const final=r13Final(data,run),panel=Z.useRef(null),sel=t.latestRun?.modelSelection??t.modelSelection;
 const opts=sel?.options,level=Array.isArray(opts)?opts.find(o=>/effort|thought.level/i.test(o.id))?.value:opts?.reasoningEffort??opts?.thought_level;
 const meta=[item.projectName,item.account,item.model,level].filter(v=>typeof v==="string").join(" · ");
 const duration=item.duration==null?"耗时未知":Math.round(item.duration/1000)+" 秒";
 const sub=typeof r1441Subs==="function"?r1441Subs(t,data,run):null, count=data?.turnItems?.filter?.(x=>x.runId===run&&["command_execution","dynamic_tool","mcp_tool_call","file_change"].includes(x.type)).length;
 const extra=[duration,sub==null?"子任务待核实":"本轮 "+sub[0]+" 个子任务 · 续接 "+sub[1]+" · 历史 "+sub[2],count==null?"工具次数未知":count+" 次工具调用"].join(" · ");
 const summary=[t.title,meta,extra,final?.text?.slice(0,640)].filter(Boolean).join("\n");
 const width=Math.max(100,Math.min(342,window.innerWidth-20)),r=anchor?.getBoundingClientRect();
 const left=Math.max(8,Math.min((r?.right??8)+7,window.innerWidth-width-10));
 Z.useLayoutEffect(()=>{
  const node=panel.current;if(!node)return;
  node.style.top=Math.max(8,Math.min(r?.top??60,innerHeight-node.offsetHeight-10))+"px"
 });
 Z.useLayoutEffect(()=>{if(focused)panel.current?.focus({preventScroll:true})},[focused]);
 const button=(name,fn,disabled=false)=>h("button",{type:"button",onClick:fn,disabled},name);
 return T6.createPortal(h("aside",{ref:panel,tabIndex:-1,role:"dialog","aria-label":"结果预览",className:"r13-preview",style:{left,width},onMouseEnter:enter,onMouseLeave:leave,
  onKeyDown:e=>{e.stopPropagation();if(e.key==="Escape")close(true)}},
  h("strong",null,t.title),h("p",null,meta),h("p",null,t.worktreePath||item.path||"项目路径不可用"),h("p",null,extra),
  h("p",null,final?.text?.slice(0,224)||"当前未载入本轮结果，可打开对话查看。"),
  h("p",null,r12Flags.stats?"可在对话中查看详细统计":"统计已关闭"),
  h("div",{className:"r13-chips"},button("查看结果",()=>{r13Jump(t,"end");navigate(t);close()}),
   button("复制摘要",async()=>{try{await navigator.clipboard.writeText(summary);close(true)}catch{window.alert("剪贴板不可用")}}),
   button("打开附件",()=>{r13Jump(t,"file");navigate(t);close()},!final?.attachments?.length),
   button("关闭",()=>close(true)))),document.body)
}
function useR13Preview(model,navigate,tell){
 const [peek,set]=Z.useState(null);
 const peekRef=Z.useRef(null),pendingRef=Z.useRef(null),openTimerRef=Z.useRef(null),closeTimerRef=Z.useRef(null);
 const pendingCleanupRef=Z.useRef(null),modelRef=Z.useRef(model),seqRef=Z.useRef(0);
 modelRef.current=model;peekRef.current=peek;
 function readMode(){
  try{
   const v=typeof localStorage==="undefined"?null:localStorage.getItem("t3.r1431.preview");
   return v==="off"||v==="keyboard"||v==="400"||v==="700"||v==="1000"?v:"400"
  }catch{return "400"}
 }
 const targetEl=node=>node?.nodeType===1?node:node?.parentElement??null;
 const isDoneOpen=m=>{const s=m?.sections?.find?.(x=>x.id==="done");return !s||!!s.open};
 const getAnchorKey=anchor=>anchor?.querySelector?.("[data-r13-key]")?.dataset?.r13Key;
 function isItemLive(m,key){
  if(!m||m.ui?.multi||!isDoneOpen(m))return null;
  const found=m.byKey?.get?.(key);
  if(!found||!Array.isArray(m.visible)||!m.visible.includes(found.t))return null;
  return found
 }
 function isPendingValid(token){
  if(!token||!token.anchor?.isConnected)return false;
  if(typeof token.anchor.matches==="function"&&!token.anchor.matches("[data-sidebar-row]"))return false;
  if(getAnchorKey(token.anchor)!==token.key)return false;
  const found=isItemLive(modelRef.current,token.key);
  return !!found&&found.version===token.version&&found.t===token.t
 }
 function cancelClose(){
  if(closeTimerRef.current!=null){clearTimeout(closeTimerRef.current);closeTimerRef.current=null}
 }
 function cancelPending(){
  if(openTimerRef.current!=null){clearTimeout(openTimerRef.current);openTimerRef.current=null}
  pendingRef.current=null;
  if(pendingCleanupRef.current){const off=pendingCleanupRef.current;pendingCleanupRef.current=null;off()}
 }
 function scheduleClose(){
  cancelClose();
  closeTimerRef.current=setTimeout(()=>{closeTimerRef.current=null;peekRef.current=null;set(null)},180)
 }
 function close(restore){
  cancelPending();cancelClose();
  const prev=peekRef.current;peekRef.current=null;set(null);
  if(restore===true)prev?.anchor?.focus?.({preventScroll:true})
 }
 function enter(){cancelPending();cancelClose()}
 function leave(){cancelPending();if(peekRef.current)scheduleClose();else cancelClose()}
 function attachPendingListeners(token){
  if(pendingCleanupRef.current){const off=pendingCleanupRef.current;pendingCleanupRef.current=null;off()}
  const onDismiss=e=>{
   if(pendingRef.current!==token)return;
   if(e.type==="keydown"){
    if(e.key==="Alt"||e.key==="Control"||e.key==="Shift"||e.key==="Meta")return;
    cancelPending();return
   }
   if(e.type==="visibilitychange"){if(document.hidden)cancelPending();return}
   if(e.type==="mouseleave"){if(!e.relatedTarget)cancelPending();return}
   if(e.type==="mouseover"){
    const el=targetEl(e.target);
    if(!el||el!==token.anchor&&!token.anchor.contains?.(el))cancelPending();
    return
   }
   cancelPending()
  };
  const winEvents=["keydown","pointerdown","mousedown","click","contextmenu","scroll","wheel","resize","blur","focusout","mouseover"];
  for(const k of winEvents)window.addEventListener(k,onDismiss,true);
  document.addEventListener("visibilitychange",onDismiss);
  document.addEventListener("mouseleave",onDismiss);
  pendingCleanupRef.current=()=>{
   for(const k of winEvents)window.removeEventListener(k,onDismiss,true);
   document.removeEventListener("visibilitychange",onDismiss);
   document.removeEventListener("mouseleave",onDismiss)
  }
 }
 function hover(e){
  const el=targetEl(e?.target);
  const anchor=el?.closest?.("[data-sidebar-row]");
  const key=anchor?getAnchorKey(anchor):undefined;
  const mode=readMode();
  if(modelRef.current?.ui?.multi||e?.buttons||document.hidden){
   cancelPending();if(peekRef.current)scheduleClose();return
  }
  if(mode==="off"){
   cancelPending();if(peekRef.current)close();return
  }
  if(!key){
   cancelPending();if(peekRef.current)scheduleClose();return
  }
  if(mode==="keyboard"){
   cancelPending();if(peekRef.current&&peekRef.current.key!==key)scheduleClose();return
  }
  const rel=e?.relatedTarget?.nodeType?e.relatedTarget:null;
  if(peekRef.current&&peekRef.current.key===key){cancelPending();cancelClose();return}
  if(pendingRef.current&&pendingRef.current.anchor===anchor&&pendingRef.current.key===key)return;
  cancelPending();
  if(anchor.contains?.(rel))return;
  const found=isItemLive(modelRef.current,key);
  if(!found)return;
  const delay=Number(mode);
  const token={id:++seqRef.current,key,version:found.version,t:found.t,anchor};
  pendingRef.current=token;
  attachPendingListeners(token);
  openTimerRef.current=setTimeout(()=>{
   if(pendingRef.current!==token)return;
   cancelPending();
   const liveMode=readMode();
   if(liveMode==="off"||liveMode==="keyboard")return;
   if(!isPendingValid(token))return;
   cancelClose();
   const next={key:token.key,anchor:token.anchor};
   peekRef.current=next;set(next)
  },delay)
 }
 const item=peek&&model.byKey.get(peek.key);
 Z.useLayoutEffect(()=>{
  if(pendingRef.current&&!isPendingValid(pendingRef.current))cancelPending();
  const p=peekRef.current;
  if(p&&!isItemLive(model,p.key))close()
 },[model]);
 Z.useEffect(()=>{
  const request=e=>{
   cancelPending();cancelClose();
   if(readMode()==="off"){close();return}
   if(!isItemLive(modelRef.current,e.detail)){close();return}
   const next={key:e.detail,anchor:document.activeElement,focused:true};
   peekRef.current=next;set(next)
  };
  const info=e=>tell(e.detail);
  window.addEventListener("r13:peek",request);window.addEventListener("r13:info",info);
  return()=>{cancelPending();cancelClose();peekRef.current=null;window.removeEventListener("r13:peek",request);window.removeEventListener("r13:info",info)}
 },[]);
 Z.useEffect(()=>{
  if(!peek)return;
  const dismiss=e=>{
   if(e.type==="keydown"){if(e.key!=="Escape")return;e.preventDefault();e.stopPropagation();close(true);return}
   if(e.type==="visibilitychange"){if(document.hidden)close();return}
   if(e.type==="blur"){if(e.target===window)close();return}
   if(e.type==="focusout"){
    const from=targetEl(e.target),to=e.relatedTarget?.nodeType?targetEl(e.relatedTarget):null;
    if(from?.closest?.(".r13-preview")&&to&&!to.closest?.(".r13-preview"))close();
    return
   }
   const el=targetEl(e.target);
   if(!el?.closest?.(".r13-preview"))close()
  };
  const events=["keydown","pointerdown","mousedown","click","scroll","resize","contextmenu","blur","focusout"];
  for(const k of events)window.addEventListener(k,dismiss,true);
  document.addEventListener("visibilitychange",dismiss);
  return()=>{
   for(const k of events)window.removeEventListener(k,dismiss,true);
   document.removeEventListener("visibilitychange",dismiss)
  }
 },[peek]);
 return {hover,leave,element:item?Z.createElement(R13Preview,{key:item.version,item,anchor:peek.anchor,focused:peek.focused,navigate,close,enter,leave}):null}
}
