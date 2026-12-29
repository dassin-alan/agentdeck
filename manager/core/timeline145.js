/* R14.5 · read-only, collapsible execution timeline.
 * Injected into main alongside R14 helpers (Z is React).
 * Never fetches, persists, schedules timers, infers receipt times, or reads message/tool bodies.
 */
function r145PosTime(x){
 const ms=typeof r12Time==="function"?r12Time(x):NaN;
 return Number.isFinite(ms)&&ms>0?ms:null;
}
function r145CleanStr(x){
 return typeof x==="string"&&x.trim()?x.trim():null;
}
function r145Pad2(n){return n<10?"0"+n:String(n);}
function r145ClockLabel(ms){
 const d=new Date(ms);
 return r145Pad2(d.getHours())+":"+r145Pad2(d.getMinutes())+":"+r145Pad2(d.getSeconds());
}
function r145OffsetLabel(ms,origin){
 if(ms===null)return "时间未记录";
 if(origin===null||ms<origin)return r145ClockLabel(ms);
 const diff=ms-origin;
 return diff===0?"+0 秒":"+"+r14TreeTime(diff);
}
function r145AccountLabel(arg,entries){
 if(typeof r12Account!=="function")return {label:"未知账号",verified:false};
 const out=r12Account(arg,entries);
 if(typeof out==="string"&&out.trim()&&out!=="未知账号"&&!out.includes("@"))return {label:out.trim(),verified:true};
 return {label:"未知账号",verified:false};
}
function r145RunAccount(t,runProvider,isCurrent,isVerified,isConflict,entries){
 if(isConflict)return {label:"待核实",verified:false};
 const shellProvider=t.source?.modelSelection?.instanceId??t.source?.providerInstanceId??t.runtime?.providerInstanceId??t.providerInstanceId??t.latestRun?.providerInstanceId;
 if(typeof runProvider==="string"&&runProvider){
  const arg=isCurrent&&runProvider===shellProvider?t:{environmentId:t.environmentId,providerInstanceId:runProvider};
  const res=r145AccountLabel(arg,entries);
  return isVerified?res:{label:res.label,verified:false};
 }
 if(!isCurrent)return {label:"未知账号",verified:false};
 const res=r145AccountLabel(t,entries);
 if(!res.verified)return res;
 return isVerified?res:{label:res.label,verified:false};
}
const r145RunStatusLabels={
 pending:"排队中",queued:"排队中",preparing:"准备中",starting:"启动中",
 running:"运行中",waiting:"等待中",completed:"已结束",failed:"已失败",
 cancelled:"已取消",interrupted:"已中断",rolled_back:"已回滚"
};
const r145ToolTypeLabels={
 command_execution:"命令执行",dynamic_tool:"动态工具",mcp_tool_call:"MCP 工具",
 file_change:"文件变更",file_search:"文件搜索",web_search:"网页搜索",subagent:"子任务调用"
};
const r145ToolStatusLabels={
 pending:"排队中",waiting:"等待中",running:"执行中",
 completed:"已完成",failed:"失败",cancelled:"已取消",interrupted:"已中断"
};
const r145HandoffLabels={
 pending:"交接中",departing:"交接中",running:"交接中",switching:"交接中",
 resuming:"交接中",transferring:"交接中",departed:"已转出",
 completed:"交接完成",succeeded:"交接完成",done:"交接完成",
 failed:"交接失败",cancelled:"交接已取消"
};
const r145SubStatusLabels={
 pending:"排队中",running:"运行中",waiting:"等待中",completed:"执行结束",
 failed:"执行失败",cancelled:"已取消",interrupted:"已中断",idle:"空闲"
};
const r145ReceiptLabels={
 pending:"待送达",claimed:"送达中",delivered:"已送达，待签收",disposed:"已失效"
};
function r145ComputeCoverage(rawIntervals){
 const valid=rawIntervals.filter(x=>x&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.start>0&&x.end>=x.start);
 if(!valid.length)return {spanMs:null,coverageMs:null,sumMs:null,overlapMs:null,peakConcurrency:0};
 let minS=valid[0].start,maxE=valid[0].end,sumMs=0;
 for(const v of valid){
  if(v.start<minS)minS=v.start;
  if(v.end>maxE)maxE=v.end;
  sumMs+=v.end-v.start;
 }
 const sorted=valid.slice().sort((a,b)=>a.start-b.start||a.end-b.end);
 let curS=sorted[0].start,curE=sorted[0].end,coverageMs=0;
 for(let i=1;i<sorted.length;i++){
  const v=sorted[i];
  if(v.start<=curE){if(v.end>curE)curE=v.end;}
  else{coverageMs+=curE-curS;curS=v.start;curE=v.end;}
 }
 coverageMs+=curE-curS;
 // Sweep-line over positive-length intervals only; end (-1) precedes start (+1) at equal timestamps.
 const pts=[];
 for(const v of valid){
  if(v.end>v.start){pts.push([v.start,1]);pts.push([v.end,-1]);}
 }
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 let active=0,peak=0,overlapMs=0,prevT=null;
 for(const [pt,delta] of pts){
  if(prevT!==null&&pt>prevT&&active>=2)overlapMs+=pt-prevT;
  active+=delta;
  if(active>peak)peak=active;
  prevT=pt;
 }
 return {spanMs:maxE-minS,coverageMs,sumMs,overlapMs,peakConcurrency:Math.max(1,peak)};
}
function r145RunSig(r){
 return JSON.stringify([
  r.threadId??"",r.status??"",
  r.manualContinuationOfRunId??"",r.restartContinuationOfRunId??"",r.usageLimitContinuationOfRunId??"",
  r.providerInstanceId??"",
  r.modelSelection?.model??r.modelSelection?.modelId??"",
  r145PosTime(r.requestedAt)??0,r145PosTime(r.startedAt)??0,r145PosTime(r.completedAt)??0,
  typeof r.executedModel==="string"?r.executedModel:"",
  typeof r.activeAttemptId==="string"?r.activeAttemptId:""
 ]);
}
function r145RunParents(r){
 return [
  r.manualContinuationOfRunId?["manual",r.manualContinuationOfRunId]:null,
  r.restartContinuationOfRunId?["restart",r.restartContinuationOfRunId]:null,
  r.usageLimitContinuationOfRunId?["limit",r.usageLimitContinuationOfRunId]:null
 ].filter(Boolean);
}
function r145InspectRuns(t,data,rid,entries){
 const runs=Array.isArray(data?.runs)?data.runs:[];
 const byId=new Map(),conflicts=new Set(),sigs=new Map();
 for(const r of runs){
  const id=r?.id??r?.runId;
  if(!id)continue;
  const sig=r145RunSig(r);
  if(sigs.has(id)&&sigs.get(id)!==sig)conflicts.add(id);
  else sigs.set(id,sig);
  byId.set(id,r);
 }
 const lineage=r14Lineage(data,rid);
 const reversedIds=[...lineage].reverse();
 let lineageWarning=null;
 if(reversedIds.length){
  const root=byId.get(reversedIds[0]);
  if(root){
   const parents=r145RunParents(root);
   if(parents.length>1){
    lineageWarning="上游续接存在分叉（多个父运行），链条已截断，待核实。";
   }else if(parents.length===1){
    const pid=parents[0][1],pRun=byId.get(pid);
    if(lineage.has(pid))lineageWarning="上游续接存在环路，链条已截断，待核实。";
    else if(!pRun)lineageWarning="上游续接记录缺失，链条已截断，待核实。";
    else if(pRun.status==="rolled_back")lineageWarning="上游续接记录已回滚，链条已截断，待核实。";
    else if(pRun.threadId&&pRun.threadId!==t.id)lineageWarning="上游续接归属不匹配，链条已截断，待核实。";
   }
  }
 }
 const turns=Array.isArray(data?.providerTurns)?data.providerTurns:[];
 const chain=reversedIds.map((id,index)=>{
  const r=byId.get(id)||{},current=id===rid,conflict=conflicts.has(id);
  const parents=r145RunParents(r);
  let kind="root",kindLabel="起始轮";
  if(conflict){kind="conflict";kindLabel="待核实";}
  else if(parents.length>1){kind="conflict";kindLabel="分叉待核实";}
  else if(parents.length===1){
   kind=parents[0][0];
   kindLabel=kind==="manual"?"手动续接":kind==="restart"?"重启续接":"额度续接";
  }
  const acct=r145RunAccount(t,r.providerInstanceId,current,true,conflict,entries);
  const sel=r.modelSelection??(current?t.modelSelection:null);
  const reqModel=r145CleanStr(sel?.model??sel?.modelId??r.model??(current?t.latestRun?.modelId:null))||"未知";
  const reqEffort=typeof r14TreeEffort==="function"?r14TreeEffort(sel):"未知";
  let turnModel=null;
  if(r.activeAttemptId){
   let best=null;
   for(const x of turns){
    if(x&&x.runAttemptId===r.activeAttemptId&&(!best||x.ordinal>best.ordinal))best=x;
   }
   turnModel=r145CleanStr(best?.model);
  }
  const actualModel=conflict?"待核实":(turnModel||r145CleanStr(r.executedModel)||"未知");
  const requested=conflict?null:r145PosTime(r.requestedAt);
  const start=conflict?null:r145PosTime(r.startedAt);
  const end=conflict?null:r145PosTime(r.completedAt);
  const skewed=start!==null&&end!==null&&end<start;
  const durationMs=!conflict&&start!==null&&end!==null&&!skewed?end-start:null;
  const status=conflict?"unknown":(r.status||"unknown");
  const statusLabel=conflict?"待核实":(r145RunStatusLabels[status]||"状态待核实");
  return {
   id,index,current,kind,kindLabel,status,statusLabel,
   account:acct.label,accountVerified:acct.verified,
   requestedModel:reqModel,requestedEffort:reqEffort,actualModel,actualEffort:"未知",
   requested,start,end,durationMs,skewed,conflict,raw:r
  };
 });
 return {lineage,chain,lineageWarning,byId};
}
function r145SubagentRequestedMap(data,t,hints){
 const map=new Map();
 for(const s of data?.subagents??[]){
  if(!s||!s.id||s.threadId!==t.id||(s.environmentId&&s.environmentId!==t.environmentId)||s.cancelledRunId||s.status==="cancelled")continue;
  const key=s.id+"\u0000"+(s.runId??"");
  const ts=r145PosTime(s.requestedAt);
  if(ts===null)continue;
  const prev=map.get(key);
  if(!prev)map.set(key,{value:ts,conflict:false});
  else if(prev.value!==ts)map.set(key,{value:null,conflict:true});
 }
 const orphanReq=new Map();
 for(const b of hints){
  if(!b||!b.taskId)continue;
  const ts=r145PosTime(b.requestedAt);
  if(ts===null)continue;
  const prev=orphanReq.get(b.taskId);
  if(!prev)orphanReq.set(b.taskId,{value:ts,conflict:false});
  else if(prev.value!==ts)orphanReq.set(b.taskId,{value:null,conflict:true});
 }
 return {map,orphanReq};
}
function r145HandoffState(h){
 if(!h||typeof h!=="object")return null;
 const raw=r145CleanStr(h.state??h.status);
 if(h.inProgress&&(!raw||raw==="pending"||raw==="running"||raw==="switching"||raw==="departing"||raw==="resuming"||raw==="transferring"))return {code:"in_progress",label:"交接中"};
 if(!raw)return h.inProgress?{code:"in_progress",label:"交接中"}:{code:"unknown",label:"待核实"};
 return {code:raw,label:r145HandoffLabels[raw]||"待核实"};
}
function r145CollectHandoffs(t,chain,lineage,rid,addReason,entries){
 const records=[];
 const pushCandidate=(h,runId,runOrder)=>{
  const st=r145HandoffState(h);
  if(!st)return;
  const start=r145PosTime(h.startedAt??h.requestedAt);
  const end=r145PosTime(h.completedAt);
  const fromId=r145CleanStr(h.fromProviderInstanceId),toId=r145CleanStr(h.toProviderInstanceId);
  records.push({runId:runId??null,runOrder,state:st.code,label:st.label,start,end,fromId,toId});
 };
 for(const r of chain){
  if(r.raw?.handoff)pushCandidate(r.raw.handoff,r.id,r.index);
 }
 const shellH=t.handoff??t.source?.handoff;
 if(shellH){
  const hRun=r145CleanStr(shellH.runId);
  if(!hRun||lineage.has(hRun)){
   const targetRun=hRun||rid;
   const target=chain.find(c=>c.id===targetRun);
   pushCandidate(shellH,targetRun,target?target.index:chain.length);
  }
 }
 // Deduplicate exact records and flag conflicting states for the same run.
 const byKey=new Map(),byRun=new Map();
 for(const rec of records){
  const key=JSON.stringify([rec.runId??"",rec.state,rec.start??0,rec.end??0,rec.fromId??"",rec.toId??""]);
  if(byKey.has(key))continue;
  byKey.set(key,rec);
  const list=byRun.get(rec.runId??"")||[];
  list.push(rec);
  byRun.set(rec.runId??"",list);
 }
 const events=[];
 for(const [runKey,list] of byRun){
  const states=new Set(list.map(x=>x.state));
  const conflict=states.size>1;
  if(conflict)addReason("存在冲突的交接状态，已降级为待核实");
  for(const rec of list){
   const skewed=rec.start!==null&&rec.end!==null&&rec.end<rec.start;
   if(skewed)addReason("交接时间顺序异常，已降级");
   const time=rec.start??rec.end??null;
   const durationMs=!conflict&&!skewed&&rec.start!==null&&rec.end!==null?rec.end-rec.start:null;
   const acct=rec.toId?r145AccountLabel({environmentId:t.environmentId,providerInstanceId:rec.toId},entries):(rec.fromId?r145AccountLabel({environmentId:t.environmentId,providerInstanceId:rec.fromId},entries):{label:"未知账号",verified:false});
   const degraded=conflict||skewed||rec.label==="待核实";
   events.push({
    id:"handoff:"+runKey+":"+rec.state+":"+(rec.start??0)+":"+(rec.end??0),
    category:"handoff",kindLabel:"交接",
    actionLabel:conflict?"交接冲突":rec.label,
    title:"任务交接",
    status:conflict?"unknown":rec.state,
    statusLabel:conflict?"交接状态冲突，待核实":rec.label,
    time:conflict?null:time,
    end:conflict||skewed?null:rec.end,
    durationMs,
    durationNote:skewed?"时间异常":null,
    elapsedMs:null,
    account:conflict?"待核实":acct.label,
    accountVerified:!conflict&&acct.verified,
    requestedModel:null,requestedEffort:null,actualModel:null,actualEffort:null,
    runId:rec.runId,
    degraded,conflict,
    _spanStart:!conflict&&!skewed&&rec.start!==null&&rec.end!==null?rec.start:null,
    _spanEnd:!conflict&&!skewed&&rec.start!==null&&rec.end!==null?rec.end:null,
    _sort:{key:(!conflict&&time!==null)?time:Infinity,slot:conflict?2:0,phase:5,runOrder:rec.runOrder,tie:rec.state}
   });
  }
 }
 return events;
}
function r145CollectTools(t,data,lineage,orderMap,nodeById,clock,addReason){
 const items=Array.isArray(data?.turnItems)?data.turnItems:[];
 const keyed=new Map(),anon=new Set(),out=[];
 for(let idx=0;idx<items.length;idx++){
  const i=items[idx];
  if(!i||!lineage.has(i.runId)||(i.threadId&&i.threadId!==t.id))continue;
  const catLabel=r145ToolTypeLabels[i.type];
  if(!catLabel)continue;
  if(i.type==="subagent"){
   const sid=r145CleanStr(i.subagentId);
   const matched=sid?nodeById.get(sid):null;
   if(matched&&!matched.conflict){
    const active=["pending","waiting","running"].includes(i.status);
    if(active&&r14Terminal(matched.status)){
     addReason("工具记录显示子任务仍在执行，但节点状态已结束，待核实");
     out.push({
      id:"tool-sub-mismatch:"+i.runId+":"+sid,
      category:"tool",kindLabel:"工具",actionLabel:catLabel,title:matched.title||"子任务调用",
      status:"unknown",statusLabel:"与子任务状态不一致，待核实",
      time:null,end:null,durationMs:null,durationNote:null,elapsedMs:null,
      account:"未知账号",accountVerified:false,
      requestedModel:null,requestedEffort:null,actualModel:null,actualEffort:null,
      runId:i.runId,degraded:true,conflict:true,
      _spanStart:null,_spanEnd:null,
      _sort:{key:Infinity,slot:2,phase:80,runOrder:orderMap.get(i.runId)??99,tie:"sm:"+sid}
     });
    }
    continue;
   }
  }
  const rawStatus=i.status;
  const exitBad=typeof i.exitCode==="number"&&Number.isFinite(i.exitCode)&&i.exitCode>0;
  const normStatus=rawStatus==="completed"&&exitBad?"failed":rawStatus;
  const start=r145PosTime(i.startedAt),end=r145PosTime(i.completedAt),updated=r145PosTime(i.updatedAt);
  const stableId=r145CleanStr(i.id??i.itemId??i.callId);
  const sig=JSON.stringify([normStatus??"",start??0,end??0,exitBad?1:0]);
  if(stableId){
   const k=i.runId+"\u0000"+i.type+"\u0000"+stableId;
   const prev=keyed.get(k);
   if(!prev)keyed.set(k,{id:k,runId:i.runId,type:i.type,catLabel,status:normStatus,start,end,exitBad,sig,conflict:false});
   else if(prev.sig!==sig)prev.conflict=true;
  }else{
   const ak=JSON.stringify([i.runId,i.type,normStatus??"",start??0,end??0,updated??0,i.exitCode??""]);
   if(anon.has(ak))continue;
   anon.add(ak);
   keyed.set("anon:"+idx,{id:"anon:"+idx,runId:i.runId,type:i.type,catLabel,status:normStatus,start,end,exitBad,sig,conflict:false});
  }
 }
 let failedCount=0;
 for(const rec of keyed.values()){
  if(rec.conflict)addReason("存在冲突的工具记录，已降级为待核实");
  const statusLabel=rec.conflict?"状态待核实":(r145ToolStatusLabels[rec.status]||"状态待核实");
  const unknownStatus=statusLabel==="状态待核实";
  const skewed=!rec.conflict&&rec.start!==null&&rec.end!==null&&rec.end<rec.start;
  if(skewed)addReason("工具时间顺序异常，已降级");
  const closed=!rec.conflict&&!skewed&&rec.start!==null&&rec.end!==null;
  const durationMs=closed?rec.end-rec.start:null;
  const active=!rec.conflict&&["pending","waiting","running"].includes(rec.status);
  const elapsedMs=active&&rec.start!==null&&clock!==null&&clock>=rec.start?clock-rec.start:null;
  if(rec.status==="failed"&&!rec.conflict)failedCount++;
  const time=rec.conflict?null:(rec.start??rec.end??null);
  const degraded=rec.conflict||unknownStatus||skewed;
  out.push({
   id:"tool:"+rec.id,
   category:"tool",kindLabel:"工具",actionLabel:rec.catLabel,title:rec.catLabel,
   status:rec.conflict?"unknown":(rec.status||"unknown"),statusLabel,
   time,end:rec.conflict||skewed?null:rec.end,
   durationMs,
   durationNote:skewed?"时间异常":(active&&elapsedMs!==null?"进行中":(!closed&&!rec.conflict?"时间不完整":null)),
   elapsedMs,
   account:"",accountVerified:false,
   requestedModel:null,requestedEffort:null,actualModel:null,actualEffort:null,
   runId:rec.runId,degraded,conflict:rec.conflict,
   _spanStart:closed?rec.start:null,_spanEnd:closed?rec.end:null,
   _sort:{key:time!==null?time:Infinity,slot:rec.conflict?2:0,phase:35,runOrder:orderMap.get(rec.runId)??99,tie:rec.id}
  });
 }
 return {events:out,toolCount:keyed.size,toolFailedCount:failedCount};
}
function r145BuildTimeline(row,detail,now){
 const t=row&&row.t?row.t:(row||{});
 const s=t.source??{};
 const rid=s.latestRunId??t.latestRun?.runId??null;
 const clock=typeof now==="number"&&Number.isFinite(now)&&now>0?now:(typeof row?.now==="number"&&Number.isFinite(row.now)&&row.now>0?row.now:null);
 const verified=!!(detail&&rid&&typeof r14ProjectionMatches==="function"&&r14ProjectionMatches(t,detail,rid));
 const data=verified?detail:null;
 const tasks=typeof r14Pending==="function"?r14Pending(t):(t.pendingBackgroundTasks??s.pendingBackgroundTasks??[]);
 const hints=tasks.filter(b=>b&&b.kind==="subagent");
 const degradedReasons=[];
 const addReason=msg=>{if(msg&&!degradedReasons.includes(msg))degradedReasons.push(msg);};
 if(!detail)addReason("本轮详情尚未载入，仅显示摘要");
 else if(!verified)addReason("详情与当前运行不匹配，已降级为摘要");
 const shellAcct=r145RunAccount(t,null,true,false,false,row?.entries);
 if(!verified){
  return {
   verified:false,degraded:true,degradedReasons,rid,
   account:shellAcct,
   chain:[],lineageWarning:null,events:[],
   metrics:{
    eventCount:0,timedCount:0,untimedCount:0,degradedCount:0,
    currentRunElapsedMs:null,chainSpanMs:null,chainCoverageMs:null,
    subagentCount:0,subagentFinished:0,subagentAcked:0,subagentAckPending:0,
    subagentCoverageMs:null,subagentSumMs:null,subagentOverlapMs:null,
    subagentPeakConcurrency:0,subagentExcludedCount:0,
    domainStart:null,domainEnd:null,toolCount:0,toolFailedCount:0
   },
   counts:{all:0,main:0,subagent:0,tool:0,handoff:0,degraded:0}
  };
 }
 const {lineage,chain,lineageWarning}=r145InspectRuns(t,data,rid,row?.entries);
 if(lineageWarning)addReason(lineageWarning);
 const orderMap=new Map(chain.map(c=>[c.id,c.index]));
 const currentRun=chain.find(c=>c.current)||null;
 const mainAcct=currentRun?{label:currentRun.account,verified:currentRun.accountVerified}:r145RunAccount(t,null,true,true,false,row?.entries);
 const events=[];
 const runIntervals=[];
 for(const r of chain){
  if(r.conflict)addReason("存在冲突的运行记录，已降级为待核实");
  if(r.skewed)addReason("主任务时间顺序异常，已降级");
  if(r.durationMs!==null)runIntervals.push({start:r.start,end:r.end});
  const labelPrefix=r.current?"本轮":r.kindLabel;
  if(r.requested!==null&&r.requested!==r.start){
   events.push({
    id:"run-req:"+r.id,category:"main",kindLabel:"主任务",actionLabel:"请求",
    title:labelPrefix+" · 排队请求",status:"queued",statusLabel:"已请求",
    time:r.requested,end:null,durationMs:null,durationNote:null,elapsedMs:null,
    account:r.account,accountVerified:r.accountVerified,
    requestedModel:r.requestedModel,requestedEffort:r.requestedEffort,
    actualModel:r.actualModel,actualEffort:r.actualEffort,
    runId:r.id,degraded:r.conflict,conflict:r.conflict,
    _spanStart:null,_spanEnd:null,
    _sort:{key:r.requested,slot:0,phase:1,runOrder:r.index,tie:"req:"+r.id}
   });
  }
  const startMissing=!r.conflict&&r.start===null;
  if(startMissing)addReason("主任务缺少开始时间，待核实");
  const activeRun=!r.conflict&&["pending","queued","preparing","starting","running","waiting"].includes(r.status);
  const runElapsed=activeRun&&r.start!==null&&clock!==null&&clock>=r.start?clock-r.start:null;
  events.push({
   id:"run-start:"+r.id,category:"main",kindLabel:"主任务",
   actionLabel:r.conflict?"待核实":(r.index===0?"开始":"续接开始"),
   title:r.conflict?"运行记录冲突":(r.current?"本轮（"+r.kindLabel+"）":r.kindLabel),
   status:r.status,statusLabel:r.statusLabel,
   time:r.start,end:r.conflict||r.skewed?null:r.end,
   durationMs:r.durationMs,
   durationNote:r.skewed?"时间异常":(activeRun&&runElapsed!==null?"进行中":null),
   elapsedMs:runElapsed,
   account:r.account,accountVerified:r.accountVerified,
   requestedModel:r.requestedModel,requestedEffort:r.requestedEffort,
   actualModel:r.actualModel,actualEffort:r.actualEffort,
   runId:r.id,degraded:r.conflict||startMissing||r.skewed,conflict:r.conflict,
   _spanStart:r.durationMs!==null?r.start:null,_spanEnd:r.durationMs!==null?r.end:null,
   _sort:{key:r.start!==null?r.start:Infinity,slot:r.conflict?2:0,phase:2,runOrder:r.index,tie:"start:"+r.id}
  });
  if(!r.conflict&&r14Terminal(r.status)){
   const endMissing=r.end===null;
   if(endMissing)addReason("主任务缺少结束时间，待核实");
   const endAction=r.status==="completed"?"结束":r.status==="failed"?"失败":r.status==="cancelled"?"取消":"中断";
   events.push({
    id:"run-end:"+r.id,category:"main",kindLabel:"主任务",actionLabel:endAction,
    title:r.current?"本轮"+endAction:r.kindLabel+endAction,
    status:r.status,statusLabel:r.statusLabel,
    time:r.end,end:null,durationMs:r.durationMs,
    durationNote:r.skewed?"时间异常":(endMissing?"时间不完整":null),
    elapsedMs:null,
    account:r.account,accountVerified:r.accountVerified,
    requestedModel:r.requestedModel,requestedEffort:r.requestedEffort,
    actualModel:r.actualModel,actualEffort:r.actualEffort,
    runId:r.id,degraded:endMissing||r.skewed,conflict:false,
    _spanStart:null,_spanEnd:null,
    _sort:{key:r.end!==null?r.end:(r.start!==null?r.start:Infinity),slot:r.end!==null?0:1,phase:50,runOrder:r.index,tie:"end:"+r.id}
   });
  }
 }
 // Handoff events
 for(const ev of r145CollectHandoffs(t,chain,lineage,rid,addReason,row?.entries))events.push(ev);
 // Subagent lifecycle via r14Nodes
 const {nodes,resolved}=r14Nodes(t,data,rid,hints);
 if(hints.length&&!resolved)addReason("部分子任务回执尚未全部核实");
 const nodeById=new Map(nodes.map(n=>[n.id,n]));
 const {map:reqMap,orphanReq}=r145SubagentRequestedMap(data,t,hints);
 const subIntervals=[];
 let subFinished=0,subAcked=0,subAckPending=0,subExcluded=0;
 for(const n of nodes){
  const runOrder=orderMap.get(n.runId)??chain.length;
  const subTitle=r145CleanStr(n.title)||"子任务";
  if(n.conflict){
   subExcluded++;
   addReason("存在冲突的子任务记录，已降级为待核实");
   events.push({
    id:"sub-conflict:"+n.id,category:"subagent",kindLabel:"子任务",
    actionLabel:"冲突",title:subTitle,
    status:"unknown",statusLabel:"子任务记录冲突，待核实",
    time:null,end:null,durationMs:null,durationNote:null,elapsedMs:null,
    account:"待核实",accountVerified:false,
    requestedModel:null,requestedEffort:null,actualModel:null,actualEffort:null,
    runId:n.runId??null,subagentId:n.id,remote:!!n.remote,
    degraded:true,conflict:true,
    _spanStart:null,_spanEnd:null,
    _sort:{key:Infinity,slot:2,phase:90,runOrder,tie:"sc:"+n.id}
   });
   continue;
  }
  const term=r14Terminal(n.status);
  if(term)subFinished++;
  if(n.ack)subAcked++;
  else if(n.pending)subAckPending++;
  const acct=n.provider?r145AccountLabel({environmentId:n.env,providerInstanceId:n.provider},row?.entries):{label:"未知账号",verified:false};
  const reqModel=r145CleanStr(n.requested)||"未知";
  const reqEffort=typeof r14TreeEffort==="function"?r14TreeEffort(n.selection):"未知";
  const actModel=r145CleanStr(n.actual)||"未知";
  const reqEntry=reqMap.get(n.id+"\u0000"+(n.runId??""))||orphanReq.get(n.id)||null;
  if(reqEntry?.conflict)addReason("子任务发出时间存在冲突，已降级为未记录");
  const requested=reqEntry&&!reqEntry.conflict?reqEntry.value:null;
  const start=r145PosTime(n.start);
  const end=r145PosTime(n.end);
  const skewed=start!==null&&end!==null&&end<start;
  const closed=start!==null&&end!==null&&!skewed;
  if(skewed)addReason("子任务时间顺序异常，已降级");
  if(closed)subIntervals.push({start,end});
  else subExcluded++;
  const anchorFirst=start??end??null;
  const anchorLast=end??start??null;
  const unknownOrOrphan=n.status==="unknown";
  // 1. Dispatch (发出) — never infer from startedAt.
  events.push({
   id:"sub-dispatch:"+n.id,category:"subagent",kindLabel:"子任务",
   actionLabel:"发出",title:subTitle,
   status:unknownOrOrphan?"unknown":"dispatched",
   statusLabel:unknownOrOrphan?"回执缺失，待核实":"已发出",
   time:requested,end:null,durationMs:null,durationNote:null,elapsedMs:null,
   account:acct.label,accountVerified:acct.verified,
   requestedModel:reqModel,requestedEffort:reqEffort,actualModel:actModel,actualEffort:"未知",
   runId:n.runId??null,subagentId:n.id,remote:!!n.remote,
   degraded:unknownOrOrphan||!!reqEntry?.conflict,conflict:false,
   _spanStart:null,_spanEnd:null,
   _sort:{key:requested!==null?requested:(anchorFirst!==null?anchorFirst:Infinity),slot:requested!==null?0:(anchorFirst!==null?-1:2),phase:10,runOrder,tie:"d:"+n.id}
  });
  // 2. Start (开始)
  const shouldEmitStart=start!==null||["running","waiting","completed","failed","cancelled","interrupted"].includes(n.status);
  if(shouldEmitStart){
   const startMissing=start===null;
   if(startMissing)addReason("子任务缺少开始时间，待核实");
   const activeSub=["pending","running","waiting"].includes(n.status);
   const subElapsed=activeSub&&start!==null&&clock!==null&&clock>=start?clock-start:null;
   events.push({
    id:"sub-start:"+n.id,category:"subagent",kindLabel:"子任务",
    actionLabel:"开始",title:subTitle,
    status:n.status,statusLabel:r145SubStatusLabels[n.status]||"待核实",
    time:start,end:skewed?null:end,
    durationMs:closed?end-start:null,
    durationNote:skewed?"时间异常":(activeSub&&subElapsed!==null?"进行中":(!closed?"时间不完整":null)),
    elapsedMs:subElapsed,
    account:acct.label,accountVerified:acct.verified,
    requestedModel:reqModel,requestedEffort:reqEffort,actualModel:actModel,actualEffort:"未知",
    runId:n.runId??null,subagentId:n.id,remote:!!n.remote,
    degraded:startMissing||skewed,conflict:false,
    _spanStart:closed?start:null,_spanEnd:closed?end:null,
    _sort:{key:start!==null?start:(anchorLast!==null?anchorLast:Infinity),slot:start!==null?0:(anchorLast!==null?-1:2),phase:20,runOrder,tie:"s:"+n.id}
   });
  }
  // 3. Complete/stop (完成/失败/取消/中断)
  if(term){
   const endMissing=end===null;
   if(endMissing)addReason("子任务缺少结束时间，待核实");
   const endAct=n.status==="completed"?"完成":n.status==="failed"?"失败":n.status==="cancelled"?"取消":"中断";
   events.push({
    id:"sub-end:"+n.id,category:"subagent",kindLabel:"子任务",
    actionLabel:endAct,title:subTitle,
    status:n.status,statusLabel:r145SubStatusLabels[n.status]||"待核实",
    time:end,end:null,
    durationMs:closed?end-start:null,
    durationNote:skewed?"时间异常":(endMissing?"时间不完整":null),
    elapsedMs:null,
    account:acct.label,accountVerified:acct.verified,
    requestedModel:reqModel,requestedEffort:reqEffort,actualModel:actModel,actualEffort:"未知",
    runId:n.runId??null,subagentId:n.id,remote:!!n.remote,
    degraded:endMissing||skewed,conflict:false,
    _spanStart:null,_spanEnd:null,
    _sort:{key:end!==null?end:(start!==null?start:Infinity),slot:end!==null?0:(start!==null?1:2),phase:30,runOrder,tie:"e:"+n.id}
   });
  }
  // 4. Receipt / acknowledgement (签收) — NEVER infer timestamp from any field.
  const shouldEmitAck=n.ack||n.pending||n.receipt==="acknowledged"||n.receipt==="disposed"||(n.origin==="app_owned"&&term);
  if(shouldEmitAck){
   let receiptLabel="签收待核实",receiptDegraded=true,receiptStatus="unverified";
   if(n.ack){receiptLabel="已签收";receiptDegraded=false;receiptStatus="acknowledged";}
   else if(n.receipt==="acknowledged"){receiptLabel="签收归属待核实";receiptDegraded=true;receiptStatus="unverified";}
   else if(n.pending){receiptLabel=r145ReceiptLabels[n.receipt]||"待签收";receiptDegraded=true;receiptStatus=n.receipt||"pending";}
   else if(n.receipt==="disposed"){receiptLabel="已失效";receiptDegraded=false;receiptStatus="disposed";}
   if(receiptDegraded)addReason("存在待签收或归属待核实的子任务回执");
   events.push({
    id:"sub-ack:"+n.id,category:"subagent",kindLabel:"子任务",
    actionLabel:"签收",title:subTitle,
    status:receiptStatus,statusLabel:receiptLabel,receiptLabel,
    time:null,end:null,durationMs:null,durationNote:null,elapsedMs:null,
    account:acct.label,accountVerified:acct.verified,
    requestedModel:null,requestedEffort:null,actualModel:null,actualEffort:null,
    runId:n.runId??null,subagentId:n.id,remote:!!n.remote,
    degraded:receiptDegraded,conflict:false,
    _spanStart:null,_spanEnd:null,
    _sort:{key:anchorLast!==null?anchorLast:Infinity,slot:anchorLast!==null?1:2,phase:40,runOrder,tie:"a:"+n.id}
   });
  }
 }
 // Tool events
 const {events:toolEvents,toolCount,toolFailedCount}=r145CollectTools(t,data,lineage,orderMap,nodeById,clock,addReason);
 for(const ev of toolEvents)events.push(ev);
 // Determine time domain strictly from verified positive timestamps.
 let domainStart=null,domainEnd=null;
 for(const ev of events){
  if(ev.time!==null){
   if(domainStart===null||ev.time<domainStart)domainStart=ev.time;
   if(domainEnd===null||ev.time>domainEnd)domainEnd=ev.time;
  }
  if(ev._spanEnd!==null){
   if(domainEnd===null||ev._spanEnd>domainEnd)domainEnd=ev._spanEnd;
  }
 }
 const domainSpan=domainStart!==null&&domainEnd!==null&&domainEnd>domainStart?domainEnd-domainStart:0;
 // Sort: timed events remain monotonically non-decreasing; untimed sibling events stay logically adjacent.
 events.sort((a,b)=>{
  const ka=a._sort.key,kb=b._sort.key;
  if(ka!==kb)return ka-kb;
  if(a._sort.slot!==b._sort.slot)return a._sort.slot-b._sort.slot;
  if(a._sort.phase!==b._sort.phase)return a._sort.phase-b._sort.phase;
  if(a._sort.runOrder!==b._sort.runOrder)return a._sort.runOrder-b._sort.runOrder;
  return a._sort.tie<b._sort.tie?-1:a._sort.tie>b._sort.tie?1:0;
 });
 const counts={all:0,main:0,subagent:0,tool:0,handoff:0,degraded:0};
 let timedCount=0,untimedCount=0;
 const finalized=events.map(ev=>{
  counts.all++;
  counts[ev.category]++;
  if(ev.degraded)counts.degraded++;
  if(ev.time!==null)timedCount++;else untimedCount++;
  let bar=null;
  if(domainSpan>0&&ev._spanStart!==null&&ev._spanEnd!==null&&ev._spanEnd>=ev._spanStart){
   const leftPct=((ev._spanStart-domainStart)/domainSpan)*100;
   const widthPct=Math.max(1.2,((ev._spanEnd-ev._spanStart)/domainSpan)*100);
   bar={leftPct:Math.max(0,Math.min(100,leftPct)),widthPct:Math.max(0,Math.min(100-Math.max(0,leftPct),widthPct))};
  }
  const {_sort,_spanStart,_spanEnd,...pub}=ev;
  pub.bar=bar;
  pub.timeLabel=r145OffsetLabel(pub.time,domainStart);
  return pub;
 });
 const runCov=r145ComputeCoverage(runIntervals);
 const subCov=r145ComputeCoverage(subIntervals);
 return {
  verified:true,
  degraded:degradedReasons.length>0||counts.degraded>0,
  degradedReasons,
  rid,
  account:mainAcct,
  chain,
  lineageWarning,
  events:finalized,
  metrics:{
   eventCount:finalized.length,timedCount,untimedCount,degradedCount:counts.degraded,
   currentRunElapsedMs:currentRun?currentRun.durationMs:null,
   chainSpanMs:runCov.spanMs,chainCoverageMs:runCov.coverageMs,
   subagentCount:nodes.length,subagentFinished:subFinished,
   subagentAcked:subAcked,subagentAckPending:subAckPending,
   subagentCoverageMs:subCov.coverageMs,subagentSumMs:subCov.sumMs,
   subagentOverlapMs:subCov.overlapMs,subagentPeakConcurrency:subCov.peakConcurrency,
   subagentExcludedCount:subExcluded,
   domainStart,domainEnd,toolCount,toolFailedCount
  },
  counts
 };
}
function R145Timeline({row,detail,now,initial=false}){
 const h=Z.createElement;
 const [open,setOpen]=Z.useState(initial);
 const [filter,setFilter]=Z.useState("all");
 const [activeIdx,setActiveIdx]=Z.useState(0);
 const toggleRef=Z.useRef(null);
 const filterRefs=Z.useRef({});
 const itemRefs=Z.useRef([]);
 const rawId=typeof Z.useId==="function"?Z.useId():"r145-tl";
 const panelId=rawId+"-panel";
 const vm=Z.useMemo(()=>r145BuildTimeline(row,detail,now),[row,detail,now]);
 const filterDefs=Z.useMemo(()=>{
  const defs=[["all","全部",vm.counts.all]];
  if(vm.counts.main)defs.push(["main","主任务",vm.counts.main]);
  if(vm.counts.subagent)defs.push(["subagent","子任务",vm.counts.subagent]);
  if(vm.counts.tool)defs.push(["tool","工具",vm.counts.tool]);
  if(vm.counts.handoff)defs.push(["handoff","交接",vm.counts.handoff]);
  if(vm.counts.degraded)defs.push(["degraded","待核实",vm.counts.degraded]);
  return defs;
 },[vm.counts]);
 const activeFilter=filterDefs.some(d=>d[0]===filter)?filter:"all";
 const visible=Z.useMemo(()=>vm.events.filter(ev=>{
  if(activeFilter==="all")return true;
  if(activeFilter==="degraded")return ev.degraded;
  return ev.category===activeFilter;
 }),[vm.events,activeFilter]);
 const clampedIdx=visible.length?Math.min(activeIdx,visible.length-1):0;
 const m=vm.metrics;
 const summaryParts=[];
 if(!vm.verified){
  summaryParts.push(detail?"详情未核实":"详情未载入");
 }else{
  if(vm.chain.length>1)summaryParts.push("续接 "+vm.chain.length+" 轮");
  summaryParts.push(m.eventCount+" 条事件");
  if(m.currentRunElapsedMs!==null)summaryParts.push("历时 "+r14TreeTime(m.currentRunElapsedMs));
  if(m.subagentCoverageMs!==null)summaryParts.push("并发覆盖 "+r14TreeTime(m.subagentCoverageMs));
 }
 if(vm.account.label)summaryParts.push(vm.account.verified?vm.account.label:vm.account.label+"（待核实）");
 const collapse=()=>{
  setOpen(false);
  toggleRef.current?.focus?.({preventScroll:true});
 };
 const onPanelKeyDown=e=>{
  if(e.isComposing)return;
  if(e.key==="Escape"){
   e.preventDefault();
   e.stopPropagation();
   collapse();
  }
 };
 const onFilterKeyDown=e=>{
  if(e.isComposing||!filterDefs.length)return;
  const keys=filterDefs.map(d=>d[0]);
  const curIdx=Math.max(0,keys.indexOf(activeFilter));
  let nextIdx=-1;
  if(e.key==="ArrowRight")nextIdx=(curIdx+1)%keys.length;
  else if(e.key==="ArrowLeft")nextIdx=(curIdx-1+keys.length)%keys.length;
  else if(e.key==="Home")nextIdx=0;
  else if(e.key==="End")nextIdx=keys.length-1;
  if(nextIdx<0)return;
  e.preventDefault();
  const nextKey=keys[nextIdx];
  setFilter(nextKey);
  setActiveIdx(0);
  filterRefs.current[nextKey]?.focus?.({preventScroll:true});
 };
 const onListKeyDown=e=>{
  if(e.isComposing||!visible.length)return;
  let nextIdx=-1;
  if(e.key==="ArrowDown")nextIdx=Math.min(visible.length-1,clampedIdx+1);
  else if(e.key==="ArrowUp")nextIdx=Math.max(0,clampedIdx-1);
  else if(e.key==="Home")nextIdx=0;
  else if(e.key==="End")nextIdx=visible.length-1;
  if(nextIdx<0)return;
  e.preventDefault();
  setActiveIdx(nextIdx);
  itemRefs.current[nextIdx]?.focus?.({preventScroll:true});
 };
 const toneFor=ev=>{
  if(ev.conflict||ev.status==="failed")return "err";
  if(ev.degraded||ev.status==="interrupted")return "warn";
  if(ev.status==="acknowledged"||ev.status==="completed")return "ok";
  if(ev.status==="running"||ev.status==="in_progress"||ev.status==="waiting"||ev.status==="queued"||ev.status==="pending")return "live";
  return "muted";
 };
 return h("section",{className:"r145-tl","aria-label":"执行时间线"},
  h("button",{
   type:"button",
   ref:toggleRef,
   className:"r145-tl-toggle",
   "aria-expanded":open,
   "aria-controls":panelId,
   onClick:()=>setOpen(x=>!x)
  },
   h("span",{className:"r145-tl-title"},
    h("span",{className:"r145-tl-chevron","aria-hidden":true},open?"▾":"▸"),
    h("strong",null,"执行时间线"),
    vm.degraded?h("span",{className:"r145-tl-badge","data-tone":"warn"},vm.counts.degraded?"待核实 "+vm.counts.degraded:"待核实"):null
   ),
   h("span",{className:"r145-tl-summary"},summaryParts.join(" · "))
  ),
  open?h("div",{id:panelId,className:"r145-tl-panel",onKeyDown:onPanelKeyDown},
   !vm.verified?h("div",{role:"status",className:"r145-tl-empty"},
    vm.degradedReasons.join("；")||"本轮详情尚未载入，打开原对话可核对完整时间线。",
    h("div",{className:"r145-tl-meta"},"摘要账号："+vm.account.label+"（"+(vm.account.verified?"已核实":"待核实")+"）")
   ):h(Z.Fragment,null,
    vm.chain.length?h("div",{className:"r145-tl-chain","aria-label":"本轮及续接链"},
     h("div",{className:"r145-tl-subhead"},"本轮及续接链"),
     h("ol",{className:"r145-tl-chain-list"},
      ...vm.chain.map(r=>h("li",{key:r.id,className:"r145-tl-chain-node","data-current":r.current?"true":"false","data-warn":r.conflict?"true":"false"},
       h("span",{className:"r145-tl-chain-kind"},r.kindLabel+(r.current?" · 当前":"")),
       h("span",{className:"r145-tl-chain-stat"},r.statusLabel),
       h("span",{className:"r145-tl-chain-meta"},[
        r.accountVerified?r.account:(r.account==="待核实"?"账号待核实":"未知账号"),
        "请求 "+r.requestedModel+" / "+r.requestedEffort,
        "实际 "+r.actualModel+" / 实际档位 未知",
        r.durationMs!==null?"历时 "+r14TreeTime(r.durationMs):null
       ].filter(Boolean).join(" · "))
      ))
     ),
     vm.lineageWarning?h("p",{role:"status",className:"r145-tl-warn"},vm.lineageWarning):null
    ):null,
    h("dl",{className:"r145-tl-metrics","aria-label":"历时与并发覆盖"},
     h("div",null,h("dt",null,"本轮历时"),h("dd",null,m.currentRunElapsedMs!==null?r14TreeTime(m.currentRunElapsedMs):"未知")),
     vm.chain.length>1?h("div",null,h("dt",null,"续接链跨度 / 运行覆盖"),h("dd",null,(m.chainSpanMs!==null?r14TreeTime(m.chainSpanMs):"未知")+" / "+(m.chainCoverageMs!==null?r14TreeTime(m.chainCoverageMs):"未知"))):null,
     m.subagentCount?h("div",null,h("dt",null,"子任务并发覆盖"),h("dd",null,m.subagentCoverageMs!==null?r14TreeTime(m.subagentCoverageMs):"未知")):null,
     m.subagentSumMs!==null?h("div",null,h("dt",null,"子任务累计执行"),h("dd",null,r14TreeTime(m.subagentSumMs))):null,
     m.subagentOverlapMs?h("div",null,h("dt",null,"重叠并发 / 峰值"),h("dd",null,r14TreeTime(m.subagentOverlapMs)+" / "+m.subagentPeakConcurrency+" 路")):null,
     m.subagentCount?h("div",null,h("dt",null,"子任务回执"),h("dd",null,"结束 "+m.subagentFinished+"/"+m.subagentCount+" · 已签收 "+m.subagentAcked+(m.subagentAckPending?" · 待签收 "+m.subagentAckPending:""))):null,
     m.toolCount?h("div",null,h("dt",null,"工具调用"),h("dd",null,m.toolCount+" 次"+(m.toolFailedCount?" · 失败 "+m.toolFailedCount:""))):null
    ),
    m.subagentExcludedCount?h("p",{className:"r145-tl-note"},m.subagentExcludedCount+" 个子任务进行中、冲突或缺少起止时间，未计入并发覆盖时长；签收时间不作推断。"):h("p",{className:"r145-tl-note"},"仅依据已核实元数据生成，不读取正文，不推断签收或发出时间。"),
    vm.degradedReasons.length?h("div",{role:"status",className:"r145-tl-warn"},vm.degradedReasons.join("；")):null,
    filterDefs.length>1?h("div",{role:"toolbar","aria-label":"筛选时间线事件",className:"r145-tl-filters",onKeyDown:onFilterKeyDown},
     ...filterDefs.map(([k,label,cnt])=>h("button",{
      key:k,
      type:"button",
      ref:el=>{filterRefs.current[k]=el;},
      "data-r145-filter":k,
      "aria-pressed":activeFilter===k,
      className:"r145-tl-chip",
      onClick:()=>{setFilter(k);setActiveIdx(0);}
     },label+" "+cnt))
    ):null,
    visible.length?h("ol",{className:"r145-tl-list",role:"list",onKeyDown:onListKeyDown},
     ...visible.map((ev,idx)=>{
      const tone=toneFor(ev);
      const metaParts=[];
      if(ev.account){
       metaParts.push(ev.accountVerified?ev.account:(ev.account==="待核实"?"账号待核实":ev.account));
      }
      if(ev.remote)metaParts.push("远端");
      if(ev.requestedModel)metaParts.push("请求 "+ev.requestedModel+(ev.requestedEffort?" / "+ev.requestedEffort:""));
      if(ev.actualModel)metaParts.push("实际 "+ev.actualModel+" / 实际档位 "+(ev.actualEffort||"未知"));
      if(ev.durationMs!==null)metaParts.push("历时 "+r14TreeTime(ev.durationMs));
      else if(ev.elapsedMs!==null)metaParts.push("已历时 "+r14TreeTime(ev.elapsedMs));
      else if(ev.durationNote)metaParts.push(ev.durationNote);
      return h("li",{
       key:ev.id,
       ref:el=>{itemRefs.current[idx]=el;},
       tabIndex:idx===clampedIdx?0:-1,
       className:"r145-tl-item",
       "data-tone":tone,
       "data-untimed":ev.time===null?"true":"false",
       "data-category":ev.category
      },
       h("span",{className:"r145-tl-time",title:ev.time!==null?r145ClockLabel(ev.time):"时间未记录"},ev.timeLabel),
       h("span",{className:"r145-tl-rail","aria-hidden":true},h("span",{className:"r145-tl-dot"})),
       h("div",{className:"r145-tl-body"},
        h("div",{className:"r145-tl-row"},
         h("span",{className:"r145-tl-kind"},ev.kindLabel+" · "+ev.actionLabel),
         ev.title&&ev.title!==ev.actionLabel?h("span",{className:"r145-tl-item-title"},ev.title):null,
         h("span",{className:"r145-tl-badge","data-tone":tone},ev.statusLabel)
        ),
        ev.bar?h("div",{className:"r145-tl-track","aria-hidden":true},
         h("span",{className:"r145-tl-bar","data-category":ev.category,style:{left:ev.bar.leftPct.toFixed(2)+"%",width:ev.bar.widthPct.toFixed(2)+"%"}})
        ):null,
        metaParts.length?h("div",{className:"r145-tl-meta"},metaParts.join(" · ")):null
       )
      );
     })
    ):h("p",{role:"status",className:"r145-tl-empty"},"当前筛选下暂无可核实的时间线事件。")
   )
  ):null
 );
}
