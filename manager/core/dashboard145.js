// Derive rankings only from this run's authorized projection.
const r145Sort=[["running","运行最久"],["duration","完成耗时最长"],["waiting","等待回执最久"],["latest","最近完成"],["started","最早开始"],["subs","子任务最多"],["tools","工具记录最多"]]
function r145Instance(t){
 return t.source?.modelSelection?.instanceId??t.source?.providerInstanceId??t.runtime?.providerInstanceId??t.providerInstanceId??t.latestRun?.providerInstanceId
}
function r145Key(t){return JSON.stringify([t.environmentId,r145Instance(t)??null])}
function r145Stats(t,d,rid){
 if(!d)return null
 const list=d.turnItems,tools=Array.isArray(list)?new Map():null
 if(tools)for(const x of list){
  if(x.runId!==rid||x.threadId&&x.threadId!==t.id||!["command_execution","dynamic_tool","mcp_tool_call","file_change"].includes(x.type))continue
  if(!x.id)return {subs:r1441Subs(t,d,rid)?.[0]}
  tools.set(x.id,x)
 }
 return {tools:tools?.size,subs:r1441Subs(t,d,rid)?.[0],timeout:!!tools&&[...tools.values()].some(x=>x.status==="timed_out"||x.status==="failed"&&["timeout","tool_timeout"].includes(x.errorClass))}
}
function r145Issue(a){
 const t=a.t,tr=t.handoff??t.source?.handoff
 if(!a.online)return "环境断开 · 状态待同步"
 if((tr?.state??tr?.status)==="failed"&&(!tr.runId||tr.runId===(t.source?.latestRunId??t.latestRun?.runId)))return "自动交接失败"
 if(a.stats?.timeout||a.state==="failed"&&["timeout","tool_timeout"].includes(t.runtime?.lastErrorClass))return "执行超时 · 核实结果"
 const reason={approval:"等待审批",input:"等待回复",login:"登录失效",limit:"额度暂停",reset:"等待额度重置",failed:"执行失败"}[a.state]
 return reason||(a.diag?.ackPending?"回执待确认":a.diag?.stalled?"疑似停滞":a.diag?.quiet?"暂未见新进度":"")
}
function r145Metric(a,k){
 switch(k){
 case "running":return ["running","waiting","approval","input"].includes(a.state)&&a.start>0&&a.now>=a.start?a.now-a.start:null
 case "duration":return a.state==="done"&&a.start>0&&a.finished>=a.start?a.finished-a.start:null
 case "started":return a.start||null
 case "latest":return a.state==="done"&&a.end||null
 case "waiting":{
  let max=null
  for(const n of a.diag?.nodes??[])if(n.pending&&n.end>0&&n.end<=a.now)max=Math.max(max??0,a.now-n.end)
  return max
 }
 case "tools":case "subs":return a.stats?.[k]??null
 default:return null
 }
}
function r145Display(a,k){
 const x=r145Metric(a,k)
 if(x==null)return "未知"
 if(k==="tools"||k==="subs")return x+" 项"
 if(k==="started"||k==="latest")return new Date(x).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})
 return x<60000?Math.floor(x/1000)+" 秒":r14Age(x)
}
function r145Rank(list,k){
 if(!k)return list
 const score=new Map(list.map(a=>[a,r145Metric(a,k)]))
 return list.sort((x,y)=>{
  const a=score.get(x),b=score.get(y)
  return a==null?Number(b!=null):b==null?-1:k==="started"?a-b:b-a
 })
}
function r145LoadRows(data){
 const rows=[]
 r144CountLoad(data.threads??data.rows,data.connected,t=>rows.push(t))
 return rows
}
function r145Scope(d){return JSON.stringify([d.current,d.scope?[...d.scope].sort():null])}
function r145Request(detail,props){
 const mode=detail?.mode
 if(mode==="load"&&typeof detail.env==="string"&&typeof detail.id==="string")return {role:"load",env:detail.env,account:JSON.stringify([detail.env,detail.id]),sort:"running"}
 if(mode==="clean")return {project:"current"}
 if(mode==="timeline")return {focus:props.route||"unavailable",role:"both"}
 return {}
}
