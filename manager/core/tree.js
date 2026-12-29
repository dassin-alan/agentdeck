/* R14.1 · inspect native snapshots. These helpers never sign, schedule or retry. */
function useR14Detail(ref){
 const atom=Z.useMemo(()=>Bh.quietThreadAtom(ref),[ref]);
 const data=w(atom);
 return data?.environmentId===ref.environmentId&&data?.projection?.thread?.id===ref.threadId?data.projection:null
}
// Inspect an already available projection without retaining another observer.
function r14Cached(t,inspectRun=false){
 if(typeof X==="undefined"||typeof Bh==="undefined"||(!inspectRun&&!r14TaskKey(t)))return null
 const ref=ma(t.environmentId,t.id),snapshot=X.get(Bh.quietThreadAtom(ref))
 return snapshot?.environmentId===ref.environmentId&&snapshot.projection?.thread?.id===ref.threadId?snapshot.projection:null
}
function r14Pending(t){return t.pendingBackgroundTasks??t.source?.pendingBackgroundTasks??[]}
function r14Terminal(status){return ["completed","failed","cancelled","interrupted","rolled_back"].includes(status)}
function r14Busy(task){return task.awaited||task.kind==="subagent"||!r14Terminal(task.status)}
function r14TaskKey(t){
 const tasks=r14Pending(t);
 if((t.source?.status??t.latestRun?.status)!=="completed"||!tasks.length||
  !tasks.every(b=>b.kind==="subagent"&&b.taskId&&b.runId&&!b.needsUserAction)||
  t.blockedOnThreadWait||t.source?.blockedOnThreadWait||t.source?.runningSubagentCount>0)return null;
 return JSON.stringify([r12Key(t),r12Time(t.updatedAt??t.source?.updatedAt),tasks.map(b=>[b.taskId,b.runId,b.childThreadId])])
}
// Cache only a receipt sentinel for a resolved shell, never the conversation content.
const r143FinalReceipts=new WeakSet()
function r14ProbeResolved(t,detail){
 if(!detail||!r14TaskKey(t))return false;
 const rid=t.source?.latestRunId??t.latestRun?.runId;
 return r14ProjectionMatches(t,detail,rid)&&!r14Wait(t,detail)
}
function R14ReceiptProbe({t,stamp,update,defer}){
 const ref=Z.useMemo(()=>ma(t.environmentId,t.id),[t.environmentId,t.id]),detail=useR14Detail(ref);
 const threadRef=Z.useRef(t);threadRef.current=t;
 // Yield between large batches of cached completions. Synchronous mount updates
 // would otherwise hit React's nested update limit after 50 groups of four.
 Z.useLayoutEffect(()=>{
  let active=true;
  const sync=()=>{if(active)update(prev=>{
   const cur=prev.get(stamp)??null;
   if(cur===detail)return prev;
   const next=new Map(prev);
   if(detail&&r14ProbeResolved(threadRef.current,detail)){
    const marker={thread:{id:detail.thread.id},runs:[{id:detail.runs.at(-1).id??detail.runs.at(-1).runId}]};
    r143FinalReceipts.add(marker);next.set(stamp,marker)
   }else if(detail)next.set(stamp,detail);else next.delete(stamp);
   return next
  })};
  const timer=defer&&detail&&r14ProbeResolved(threadRef.current,detail)?setTimeout(sync,0):null;
  if(timer===null)sync();
  return ()=>{active=false;if(timer!==null)clearTimeout(timer)}
 },[stamp,detail,update,defer]);
 Z.useLayoutEffect(()=>()=>{
  update(prev=>{
   const cur=prev.get(stamp);
   if(!cur||r14ProbeResolved(threadRef.current,cur))return prev;
   const next=new Map(prev);
   next.delete(stamp);
   return next
  })
 },[stamp,update]);
 return null
}
function r14Wait(t,detail){
 const tasks=r14Pending(t),count=t.runningSubagentCount??0;
 if(t.blockedOnThreadWait||t.source?.blockedOnThreadWait||t.source?.runningSubagentCount>0)return true;
 if(!detail||(t.source?.status??t.latestRun?.status)!=="completed")return count>0||tasks.some(r14Busy);
 if(r143FinalReceipts.has(detail))return false;
 return r14Inspect(t,detail,0).waiting
}
function r14Lineage(detail,rid){
 const runs=new Map(detail.runs.map(r=>[r.id??r.runId,r])),ids=new Set();
 let id=rid;
 while(id&&!ids.has(id)){
  const r=runs.get(id);
  if(!r||r.status==="rolled_back"||r.threadId&&r.threadId!==detail.thread.id)break;
  ids.add(id);
  const parents=[r.manualContinuationOfRunId,r.restartContinuationOfRunId,r.usageLimitContinuationOfRunId].filter(Boolean);
  if(parents.length!==1)break;
  id=parents[0]
 }
 return ids
}
function r14ProjectionMatches(t,d,rid){
 const last=d?.runs?.at(-1);
 return !!(last&&rid&&d.thread?.id===t.id&&(!d.environmentId||d.environmentId===t.environmentId)
  &&(!last.threadId||last.threadId===t.id)&&(last.id??last.runId)===rid&&last.status!=="rolled_back"
  &&(!t.latestRun?.runId||t.latestRun.runId===rid))
}
function r14Nodes(t,detail,rid,hints){
 const lineage=detail?r14Lineage(detail,rid):new Set(),all=new Map(),orphans=[];
 const order=new Map([...lineage].map((id,index)=>[id,index]));
 // The host may create a separate wake-up run for a delivered task.
 const wakes=new Map();
 for(const m of detail?.messages??[]){
  const note=m.delegatedCompletion;
  if(!note||m.threadId!==t.id||!lineage.has(m.runId)||m.createdBy==="user")continue;
  for(const id of note.taskIds??[])wakes.set(id,note.parentRunId)
 }
 const requests=new Map(hints.map(b=>[b.taskId,b]));
 for(const node of detail?.subagents??[]){
  if(!node.id||node.threadId!==t.id||node.environmentId&&node.environmentId!==t.environmentId)continue;
  const related=lineage.has(node.runId)||!!node.runId&&wakes.get(node.id)===node.runId;
  if(!related&&!requests.has(node.id)&&(r14Terminal(node.status)||node.status==="idle"&&!node.parked))continue;
  const previous=all.get(node.id),stop=!!node.cancelledRunId||node.status==="cancelled";
  if(previous?.status==="cancelled")continue;
  const status=stop?"cancelled":node.parked?"waiting":node.status,
   remote=node.remoteChild,env=remote?.environmentId??t.environmentId,
   child=remote?remote.threadId:node.childThreadId,
   d=node.completionDelivery,signer=d?.observedByRunId,
   ack=related&&node.origin==="app_owned"&&r14Terminal(status)&&!stop&&d?.state==="acknowledged"&&
     (order.has(node.runId)?order.get(signer)<=order.get(node.runId):signer===rid),
   pending=r14Terminal(status)&&!stop&&["pending","claimed","delivered"].includes(d?.state);
  const value={id:node.id,parentId:node.parentNodeId,runId:node.runId,status,env,child,remote:!!remote,ack,pending,related,
   receipt:stop?"disposed":d?.state,title:node.title,provider:node.providerInstanceId,selection:node.modelSelection,
   requested:node.modelSelection?.model??node.model,actual:node.executedModel,start:r12Time(node.startedAt),end:r12Time(node.completedAt),
   updated:r12Time(node.updatedAt),result:!!node.result||!!node.resultOmitted,origin:node.origin,remoteRun:node.remoteResultRunId??remote?.runId};
  // A contradictory duplicate can never supply positive proof. Epochs are not inferred from arrival order.
  if(previous&&!stop&&(previous.runId!==value.runId||previous.status!==status||previous.child!==child||previous.env!==env||
    previous.ack!==ack||previous.receipt!==value.receipt||previous.conflict)){
   all.set(node.id,{id:node.id,conflict:true,status:"unknown",ack:false,pending:false});continue
  }
  all.set(node.id,value)
 }
 let resolved=hints.length>0;
 for(const b of hints){
  const v=all.get(b.taskId);
  if(!v){
   if(b.taskId&&requests.get(b.taskId)!==b)continue;
   orphans.push({id:b.taskId||"pending-"+orphans.length,status:"unknown",pending:false,ack:false,env:t.environmentId,child:b.childThreadId,
    title:b.description,provider:b.providerInstanceId,parentId:b.parentTaskId});
   resolved=false;continue
  }
  if(!b.runId||b.runId!==v.runId||!v.ack||v.status!=="completed"||b.needsUserAction||
    b.sourceThreadId&&b.sourceThreadId!==t.id||b.childThreadId&&(v.remote||b.childThreadId!==v.child))resolved=false
 }
 const nodes=[...all.values(),...orphans],ids=new Set(nodes.map(n=>n.id));
 // Follow explicit parent links only. Break malformed cycles and cap visual indentation.
 const parents=new Map((detail?.nodes??[]).map(n=>[n.id,n.parentNodeId]));
 for(const n of nodes)parents.set(n.id,n.parentId);
 const children=new Map(),sorted=[],seen=new Set();
 for(const n of nodes){
  let p=n.parentId;
  for(let i=0;p&&!ids.has(p)&&i<32;i++)p=parents.get(p);
  if(!ids.has(p))p=null;
  if(!children.has(p))children.set(p,[]);
  children.get(p).push(n)
 }
 function append(root){
  const stack=[[root,0]];
  while(stack.length){
   const [n,depth]=stack.pop();
   if(seen.has(n))continue;
   n.depth=depth;seen.add(n);sorted.push(n);
   const list=children.get(n.id);
   for(let i=(list?.length??0)-1;i>=0;i--)stack.push([list[i],depth+1])
  }
 }
 for(const root of children.get(null)??[])append(root);
 for(const n of nodes)if(!seen.has(n))append(n);
 return {nodes:sorted,resolved}
}
function r14Inspect(row,detail,now){
 const t=row.t??row,s=t.source??{},rid=s.latestRunId??t.latestRun?.runId,status=s.status??t.latestRun?.status,
  tasks=r14Pending(t),hints=tasks.filter(b=>b.kind==="subagent"),verified=r14ProjectionMatches(t,detail,rid),data=verified?detail:null,
  {nodes,resolved}=r14Nodes(t,data,rid,hints),last=data?.runs.at(-1),items=(data?.turnItems??[]).filter(i=>i.runId===rid&&(!i.threadId||i.threadId===t.id)),
  active=i=>["pending","waiting","running"].includes(i.status),command=tasks.some(b=>b.kind==="command"&&r14Busy(b))||items.some(i=>i.type==="command_execution"&&active(i)),
  liveTool=items.find(i=>["dynamic_tool","mcp_tool_call","file_change"].includes(i.type)&&active(i)),
  request=s.pendingRuntimeRequest??data?.runtimeRequests?.find(r=>r.status==="pending"),
  user=t.hasPendingApprovals||t.hasPendingUserInput||t.pendingSubagentRequest||t.hasActionableProposedPlan||t.pendingGuestMessageCount>0||tasks.some(b=>b.needsUserAction)||request,
  ackPending=nodes.some(n=>n.pending),unresolved=nodes.some(n=>!r14Terminal(n.status)&&n.status!=="idle"||n.pending||n.origin==="app_owned"&&n.status==="completed"&&!n.ack),
  background=tasks.some(b=>b.kind!=="subagent"&&r14Busy(b)),
  waiting=!!(t.blockedOnThreadWait||s.blockedOnThreadWait||s.runningSubagentCount>0||t.runningSubagentCount>hints.length||items.some(i=>i.type==="subagent"&&active(i))||
    hints.length&&(!resolved||last?.status!=="completed"&&status==="completed")||unresolved||background||command||liveTool||user),
  handoff=t.handoff??s.handoff,limit=t.limitRecovery??s.limitRecovery;
 let lastActivity=Math.max(r12Time(t.updatedAt??s.updatedAt),r12Time(s.latestRunStartedAt??t.latestRun?.startedAt),r12Time(last?.startedAt));
 for(const i of items)lastActivity=Math.max(lastActivity,r12Time(i.updatedAt),r12Time(i.startedAt),r12Time(i.completedAt));
 for(const n of nodes)lastActivity=Math.max(lastActivity,n.updated||0,n.start||0,n.end||0);
 const elapsed=lastActivity>0&&now>=lastActivity?now-lastActivity:null;
 let reason="",quiet=false,stalled=false;
 if(row.online===false)reason="环境离线，等待重新连接";
 else if(user)reason=request?.kind==="auth_refresh"?"等待登录":t.hasPendingApprovals||request?.kind==="approval"||t.pendingSubagentRequest==="approval"?"等待审批":"等待用户处理";
 else if(handoff?.inProgress||["pending","departing","running","switching","resuming","transferring"].includes(handoff?.state??handoff?.status))reason="正在交接，等待目标运行确认";
 else if(limit&&(!limit.runId||limit.runId===rid))reason=limit.autoResume?"额度不足，等待重置":"额度不足，请核对备用账号";
 else if(row.resourceWait||liveTool&&/browser|preview|playwright/i.test(liveTool.toolName??""))reason="正在等待浏览器或其他资源";
 else if(command)reason="命令执行中";
 else if(liveTool)reason="工具执行中";
 else if(ackPending)reason="执行已结束，等待回执签收";
 else if(waiting)reason=nodes.length?(verified?"等待子任务或核对回执":"等待子任务，详情尚未核实"):"等待后台任务";
 else if(status==="failed")reason="执行失败，请查看原对话";
 else if(r14Terminal(status))reason=status==="completed"?"本轮已结束":"本轮已停止";
 else if(status==="queued")reason="排队中";
 else if(status==="running"&&verified&&last.status==="running"&&Array.isArray(data.turnItems)&&row.online===true&&!row.hidden&&!row.sleeping&&elapsed!==null){
  quiet=elapsed>=300000;stalled=elapsed>=900000;
  reason=stalled?"疑似停滞，请核对最近活动":quiet?"暂未见新进度":"等待模型响应"
 }else reason="信息不足，暂不判断停滞";
 return {nodes,waiting,ackPending,stalled,quiet,reason,lastActivity,verified,
  finished:nodes.filter(n=>r14Terminal(n.status)).length,acknowledged:nodes.filter(n=>n.ack).length}
}

function r14TreeTime(ms){
 if(!Number.isFinite(ms)||ms<0)return "未知";
 const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60);
 return minutes>=60?Math.floor(minutes/60)+" 小时 "+minutes%60+" 分钟":minutes?minutes+" 分 "+seconds%60+" 秒":seconds+" 秒"
}
function r14TreeEffort(selection){
 const opts=selection?.options;
 const v=Array.isArray(opts)?opts.find(o=>/^(reasoningEffort|thought_level|variant)$/.test(o.id))?.value:opts?.reasoningEffort??opts?.thought_level??opts?.variant;
 return typeof v==="string"&&v!=="t3:default"?v:"未知"
}
function R14ChildFacts({node}){
 const h=Z.createElement,ref=Z.useMemo(()=>ma(node.env,node.child),[node.env,node.child]);
 const projection=useR14Detail(ref),run=projection?.runs?.findLast(r=>node.remote?node.remoteRun&&r.id===node.remoteRun:r.delegatedTaskId===node.id);
 if(!run||run.threadId!==node.child||run.status==="rolled_back")return h("p",null,"尚未载入对应子任务记录，请打开原对话核对。");
 const items=(projection.turnItems??[]).filter(i=>i.threadId===node.child&&i.runId===run.id),
  tools=items.filter(i=>["dynamic_tool","command_execution","mcp_tool_call","file_change","file_search","web_search"].includes(i.type)),
  skills=new Set();
 for(const i of tools){
  if(i.status!=="completed"||i.type!=="dynamic_tool")continue;
  const name=i.toolName==="skill"?i.input?.name:/^(read_file|read)$/.test(i.toolName??"")?String(i.input?.path??i.input?.filePath??"").match(/(?:^|[\\/])([\w.-]+)[\\/]SKILL\.md$/i)?.[1]:null;
  if(typeof name==="string"&&/^[\w.:-]{1,80}$/.test(name))skills.add(name)
 }
 const wait=r12Time(run.startedAt)-r12Time(run.requestedAt),failed=tools.filter(i=>i.status==="failed"||i.exitCode>0).length;
 return h("div",{className:"r14-tree-facts"},
  h("p",null,"排队 "+(run.startedAt&&run.requestedAt?r14TreeTime(wait):"未知")+" · 已载入工具调用 "+tools.length+" 次，失败 "+failed+" 次"),
  h("p",null,"技能记录 · "+([...skills].join("、")||"未知")),
  h("p",null,"实际推理档位 · 未知 · "+(node.result?"已返回结果，可打开对话核对":"交付结果待核实")))
}
function R14TreeNode({node,now,open,entries}){
 const h=Z.createElement,[expanded,set]=Z.useState(false);
 const status={pending:"排队中",running:"运行中",waiting:"等待中",completed:"执行结束",failed:"执行失败",cancelled:"已取消",interrupted:"已中断",idle:"空闲"}[node.status]??"待核实";
 const receipt=node.ack?"已签收":node.receipt==="acknowledged"?"签收归属待核实":({pending:"待送达",claimed:"送达中",delivered:"已送达，待签收",disposed:"已失效"})[node.receipt]??"签收未知";
 const actor=r12Account({providerInstanceId:node.provider,environmentId:node.env},entries)||"未知账号",title=node.title||"子任务";
 const elapsed=node.start&&(!r14Terminal(node.status)||node.end)?r14TreeTime((node.end||now)-node.start):"未知";
 const canJump=!!(open&&node.env&&node.child&&!node.conflict);
 return h("li",{className:"r14-tree-node",style:{"--r14-depth":Math.min(3,node.depth)}},
  h("div",{className:"r14-tree-head"},h("strong",null,actor),h("span",null,title),
   h("span",{"data-kind":node.ack?"ok":node.pending?"wait":"rest"},status+" · "+receipt)),
  h("div",{className:"r14-tree-line"},"请求 "+(node.requested||"未知")+" · "+r14TreeEffort(node.selection)+"　实际模型 "+(node.actual||"未知")+" · 耗时 "+elapsed),
  canJump?h("div",{className:"r14-tree-links"},
    h("button",{type:"button","data-r14-open":true,"aria-label":"打开子任务 "+title,onClick:()=>open(node.env,node.child)},"打开对话"),
    h("button",{type:"button","aria-expanded":expanded,onClick:()=>set(x=>!x)},expanded?"收起记录":"执行记录")):
   h("div",{className:"r14-tree-line"},node.result?"已有交付记录，请在原对话查看":"没有可核实的跳转目标"),
  expanded&&canJump?h(R14ChildFacts,{node}):null)
}
function R14Tree({row,detail,now,open,entries}){
 const h=Z.createElement,t=row.t??row,report=r14Inspect(row,detail,now),{nodes,finished,acknowledged,reason}=report;
 const age=report.lastActivity>0&&report.lastActivity<=now?" · 最近活动 "+r14TreeTime(now-report.lastActivity)+"前":"";
 const run=report.verified?detail.runs.at(-1):null;
 const actual=run?.activeAttemptId&&detail.providerTurns?.filter(x=>x.runAttemptId===run.activeAttemptId).reduce((a,b)=>!a||b.ordinal>a.ordinal?b:a,null)?.model;
 const provider=run?.providerInstanceId,owner=provider?r12Account({providerInstanceId:provider,environmentId:t.environmentId},entries):row.account||r12Account(t,entries);
 return h("section",{className:"r14-tree","aria-label":"协作与诊断"},
  h("div",{className:"r14-tree-head"},h("strong",null,"主控 · "+(owner||"账号未知")),nodes.length?h("span",null,"子任务已结束 "+finished+"/"+nodes.length+" · 已签收 "+acknowledged+" 份"):null),
  h("div",{className:"r14-tree-line"},"请求 "+(run?.modelSelection?.model||row.model||t.modelSelection?.model||"未知")+" · "+r14TreeEffort(run?.modelSelection??t.modelSelection)+"　实际模型 "+(actual||"未知")),
  h("div",{className:"r14-tree-reason","data-warn":report.quiet},reason+age),
  nodes.length?h("ol",null,nodes.map(n=>h(R14TreeNode,{key:JSON.stringify([t.environmentId,t.id,n.runId,n.id,n.env,n.child]),node:n,open,now,entries})))
   :!report.verified?h("div",{className:"r14-tree-line"},"当前运行的详情尚未载入。"):null)
}
