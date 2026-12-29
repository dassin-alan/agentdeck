function t3WorkState(thread){
 const status=Cv(thread);
 if(status==="approval")return "approval";
 if(status==="input"||status==="action"||status==="request")return "input";
 if(status==="working"||status==="preparing")return thread.runtime?.status==='waiting'||thread.blockedOnThreadWait?"waiting":status;
 if(status==="waiting"&&((thread.pendingBackgroundTasks??[]).some(t=>t.awaited||t.kind==="subagent")||thread.runtime?.status==="waiting"||thread.blockedOnThreadWait||thread.remoteWorking||thread.runtime?.activeRunId||thread.runningSubagentCount>0||["waiting","running","starting","queued"].includes(thread.latestRun?.status)))return "waiting";
 return null;
}
function t3WorkPartition(list){
 const working=[],ids=new Set();
 const keep=thread=>{
  if(!t3WorkState(thread))return true;
  const key=LX(thread); if(!ids.has(key)){ids.add(key);working.push(thread)}
  return false;
 };
 const pinnedThreads=list.pinnedThreads.filter(keep),activeThreads=list.activeThreads.filter(keep);
 if(!working.length)return list;
 return {...list,pinnedThreads,activeThreads,workingThreads:working};
}
function T3WorkSignal({thread}){
 const state=t3WorkState(thread);
 if(!state)return null;
 const title={working:"工作中",preparing:"准备中",waiting:"等待中",approval:"待审批",input:"待回复"}[state];
 const animated=state!=="approval"&&state!=="input";
 const h=Z.createElement;
 return h("span",{className:"t3ws-signal","data-state":state},
   animated?h("i",{"aria-hidden":true}):h(zJ,{icon:state}),
   h("span",{className:animated?"t3ws-scan":undefined},title));
}
function T3WorkMeta({name,icon,agents}){
 return Z.createElement("div",{className:"t3ws-meta"},icon,
  Z.createElement("span",{title:name||"无项目"},name||"无项目"),agents);
}
function T3WorkShelf({threads,open,toggle,renderRow,host,selected}){
 const h=Z.createElement,contentsId=Z.useId(),last=Z.useRef(null),body=Z.useRef(null);
 const signature=JSON.stringify(threads.map(LX));
 Z.useLayoutEffect(()=>{
  const prev=last.current,keys=new Set(JSON.parse(signature));last.current=keys;
  if(!prev||!host.current||host.current.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return;
  const returned=new Set([...prev].filter(key=>!keys.has(key)));
  if(!returned.size)return;
  for(const el of host.current.querySelectorAll(":scope > li[data-thread-item]")){
    if(returned.has(el.dataset.threadItem)){
     el.querySelector("[data-sidebar-row]")?.animate?.([{opacity:.35,translate:"0 -4px"},{opacity:1,translate:"0 0"}],{duration:200,easing:"ease-out"});
    }
  }
 },[signature,host]);
 Z.useLayoutEffect(()=>{
   const node=body.current;
   if(!node)return;
   node.inert=!open;
   if(open){
     const target=node.querySelector('[aria-current="page"],[aria-current="true"]');
     if(target) {
      const a=target.getBoundingClientRect(),b=node.getBoundingClientRect();
      if(a.top<b.top)node.scrollTop+=a.top-b.top;
      else if(a.bottom>b.bottom)node.scrollTop+=a.bottom-b.bottom;
     }
   }
 },[open,signature,selected]);
 if(!threads.length)return null;
 return h("li",{className:"t3ws-shelf","data-open":open?"yes":"no","data-testid":"sidebar-working-header"},
  h("style",null,t3WorkCSS),
  h("button",{className:"t3ws-trigger",type:"button","aria-expanded":open,"aria-controls":contentsId,"data-sidebar-row":"shelf:working","data-testid":"sidebar-working-shelf-toggle",onClick:toggle},
    "工作中",h("span",{className:"t3ws-count"},threads.length),h("i",{"aria-hidden":true})),
  h("div",{className:"t3ws-fold","aria-hidden":!open},h("div",{className:"t3ws-clip"},
    h("ul",{id:contentsId,className:"t3ws-items",ref:body,"aria-label":"工作中的对话"},threads.map(thread=>renderRow(thread,"working","shelf:working"))))));
}

