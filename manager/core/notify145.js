// Per-window transition history, bounded and never persisted. Native desktop handles its own events.
function r145Diff(box,items){
 const prior=box.prev,next=new Map(),events=[],sent=box.sent??=new Set()
 for(const {version,type} of items){
  if(!version||next.has(version))continue
  next.set(version,type)
  const event=JSON.stringify([version,type])
  if(prior?.has(version)&&prior.get(version)!==type&&!sent.has(event)&&type!=="running"&&(type!=="joined"||prior.get(version)==="running")){
   sent.add(event);events.push({version,type})
  }
 }
 box.prev=next
 if(sent.size>2048)box.sent=new Set([...sent].slice(-1024))
 return events
}
const r145Actions={issues:"查看异常任务",load:"查看当前账号负载",timeline:"查看多智能体执行时间线",diagnosis:"查看切号诊断",reset:"查看即将恢复的账号",clean:"整理已读完成任务",mini:"切换额度栏极简模式",settings:"打开扩展设置"}
function r145Command(mode){
 if(!Object.hasOwn(r145Actions,mode))return
 const channel=["load","diagnosis","reset","mini"].includes(mode)?"r145:quota":"r14:open"
 window.dispatchEvent(new window.CustomEvent(channel,{detail:{mode}}))
}
function r145Keys(p){return {board:p.r14Shortcut,...p.r145Keys}}
function r145Notify(rows,connected,prefs,shown){
 const ref=Z.useRef({}),[message,set]=Z.useState(""),mode=prefs.r145Notify||"native"
 Z.useEffect(()=>{
  const list=[]
  let unread=0
  for(const t of rows){
   if(!connected.includes(t.environmentId)||!(t.source?.latestRunId??t.latestRun?.runId)||t.lineage?.relationshipToParent==="subagent")continue
   const version=r12Key(t),mark=prefs.marks?.[version],state=r12State(t,mark),transfer=t.handoff??t.source?.handoff
   if(mode==="badge"&&state==="done"){
    const at=r1441End(t,mark??{},r12Time(t.source?.latestRunCompletedAt??t.latestRun?.completedAt))
    if(mark?.unread!=null&&mark.visit===(t.lastVisitedAt??null)?mark.unread:r12Time(t.lastVisitedAt)<at)unread++
   }
   const type=state==="failed"&&transfer?.state==="failed"?"transferFail":state==="running"&&["confirmed","completed","succeeded"].includes(transfer?.state)&&transfer.runId===(t.source?.latestRunId??t.latestRun?.runId)?"transferOK":state
   list.push({version,type})
   if(prefs.r145Children)list.push({version:version+"-agents",type:(t.runningSubagentCount??t.source?.runningSubagentCount)>0?"running":(t.runningSubagentCount??t.source?.runningSubagentCount)===0?"joined":"unknown"})
  }
  const messages={done:"主任务完成",approval:"有审批待处理",input:"等待回复",login:"需要登录",failed:"任务执行失败",limit:"额度暂停",reset:"等待额度重置",transferFail:"自动交接失败",transferOK:"交接已确认",joined:"子任务已结束"}
  const events=r145Diff(ref.current,list).filter(e=>messages[e.type]&&(mode!=="issues"||!["done","joined","transferOK"].includes(e.type)))
  if(mode==="badge"){set(unread?unread+" 未读":"");return}
  if(shown||mode==="off"){ref.current.mode=mode;set("");return}
  if(ref.current.mode!==mode){ref.current.mode=mode;set("");return}
  if(!document.hidden&&events.length){
   const last=events.at(-1)
   if(mode==="app"||mode==="issues"||["transferFail","transferOK","joined"].includes(last.type))set(messages[last.type]+(events.length>1?" 等 "+events.length+" 项":""))
  }
 },[rows,connected,shown,prefs,mode])
 return message
}
