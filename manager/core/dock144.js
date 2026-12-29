// These helpers have no access to the routing policy writer.
function r144Id(row){return JSON.parse(row.key)[1]}
function r144Metrics(rows,a,online){
 const active=online&&a?.enabled&&!a.locked&&!a.pinned&&!a.mismatch
 const ready=new Set(active?a.policy?.readyIds:[]),cooling=new Set(a?.policy?.cooling)
 const index=new Map((a?.rows||[]).map(x=>[x.id,x]))
 const pool=new Map(),empty=new Set(),cold=new Set()
 for(const r of rows){
  if(!online||r.gemini||r.muted)continue
  const id=r144Id(r),route=index.get(id),key=route?.identity||id
  if(r.weekly.value===0||r.session.value===0){empty.add(key);continue}
  if(cooling.has(id)){cold.add(key);continue}
  if(!route?.identity||!ready.has(id)||!r1431Usable(r,a,true))continue
  pool.set(key,r)
 }
 const avg=k=>{
  const v=[...pool.values()].map(r=>r[k].value).filter(Number.isFinite)
  return v.length?r143Percent(v.reduce((x,y)=>x+y,0)/v.length):"—"
 }
 return {ready:pool.size,cooling:cold.size,empty:empty.size,session:avg("session"),weekly:avg("weekly"),ids:new Set([...pool.values()].map(r144Id))}
}
function r144Prefs(raw){
 const valid=["left","reset","default","custom"]
 const order=Array.isArray(raw?.order)?[...new Set(raw.order.filter(x=>typeof x==="string"&&x.length<160&&!x.includes("@")))].slice(0,256):[]
 return {order,sort:valid.includes(raw?.sort)?raw.sort:"default",mini:raw?.mini===true,clock:["absolute","both"].includes(raw?.clock)?raw.clock:"relative",compact:raw?.compact===true&&!raw?.mini,hide:raw?.hide===true}
}
function r144Order(rows,order){
 const weights=new Map([...new Set(order)].map((key,i)=>[key,i]))
 const rank=r=>weights.get(r144Id(r))??Infinity
 return rows.slice().sort((x,y)=>Number(!!x.gemini)-Number(!!y.gemini)||rank(x)-rank(y))
}
function r144Move(rows,from,to){
 const i=rows.findIndex(r=>r144Id(r)===from),j=rows.findIndex(r=>r144Id(r)===to)
 if(i<0||j<0||i===j||!!rows[i].gemini!==!!rows[j].gemini)return null
 const ids=rows.map(r144Id)
 ids.splice(i,1);ids.splice(j,0,from)
 return ids
}
function useR144View(env){
 const key="t3.r144.dock."+JSON.stringify(env)
 const read=()=>{try{return r144Prefs(JSON.parse(localStorage.getItem(key)))}catch{return r144Prefs()}}
 const [saved,set]=Q.useState(()=>({key,value:read()})),[error,show]=Q.useState("")
 const value=saved.key===key?saved.value:read()
 Q.useEffect(()=>{
  function sync(e){if(e.key===key||e.key===null){set({key,value:read()});show("")}}
  window.addEventListener("storage",sync)
  return ()=>window.removeEventListener("storage",sync)
 },[key])
 function change(patch){
  const next=r144Prefs({...value,...patch})
  set({key,value:next})
  try{localStorage.setItem(key,JSON.stringify(next));show("")}
  catch{show("未能保存，当前窗口临时生效")}
 }
 return {value,change,error}
}
function R144Arrange({rows,view}){
 const h=Q.createElement,drag=Q.useRef(null)
 const [note,tell]=Q.useState("")
 function move(from,to){
  const order=r144Move(rows,from,to)
  drag.current=null
  if(order){view.change({order,sort:"custom"});tell("已调整显示顺序")}
 }
 return h("section",{className:"r144-arrange","aria-label":"额度栏显示设置"},
  h("div",{className:"r144-bar"},
   h("button",{type:"button","aria-pressed":view.value.compact,onClick:()=>view.change({compact:!view.value.compact,mini:false})},"紧凑模式"),
   h("button",{type:"button","aria-pressed":view.value.mini,onClick:()=>view.change({mini:!view.value.mini,compact:false})},"极简模式"),
   h("select",{"aria-label":"重置时间",value:view.value.clock,onChange:e=>view.change({clock:e.target.value})},
     h("option",{value:"relative"},"相对时间"),h("option",{value:"absolute"},"绝对时间"),h("option",{value:"both"},"组合显示")),
   h("button",{type:"button",onClick:()=>{view.change({sort:"default",order:[]});tell("已恢复当前优先")}},"恢复排序")),
  h("p",null,"拖动或用箭头调整同组顺序。只改变显示，保留自动选号策略。"),
  rows.map((r,i)=>{
   const id=r144Id(r)
   const arrow=(delta,label)=>h("button",{type:"button",disabled:!rows[i+delta]||!!rows[i+delta].gemini!==!!r.gemini,
     "aria-label":label+r.name,onClick:()=>move(id,r144Id(rows[i+delta]))},delta<0?"↑":"↓")
   return h("div",{className:"r144-drag",key:r.key,draggable:true,
    onDragStart:e=>{drag.current=id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain","T3")},
    onDragEnd:()=>{drag.current=null},onDragOver:e=>{if(drag.current)e.preventDefault()},
    onDrop:e=>{if(drag.current){e.preventDefault();move(drag.current,id)}}},
    h("span",{"aria-hidden":true},"⠿"),h("b",null,(r.gemini?"Gemini · ":"")+r.name),arrow(-1,"上移"),arrow(1,"下移"))
  }),h("div",{role:"status"},note))
}
function R144Diagnostics({a,props,metrics,exact,reasonText,issue,chosen,load}){
 const h=Q.createElement,policy=a?.policy
 const rules={balanced:"综合两档额度、负载和近期失败",fixed:"按授权列表的固定顺序",idle:"优先负载较低的账号",long:"优先两档额度中较低值更高的账号",reset:"优先即将重置的账号",endurance:"按长任务综合评分排序"}
 const decision=props.online&&a?.enabled&&!a.locked&&!a.pinned&&!a.mismatch
 const hint=decision&&chosen&&metrics.ids.has(chosen.id)?chosen:null
 const pending=!!a?.enabled&&a?.low&&(exact?.reason==="tool_review"||exact?.reason==="tool_timeout"||exact?.reason==="review"||issue?.includes("待核实"))
 const titles=a?.rows||[]
 return h("section",{className:"r144-info","aria-label":"额度与交接诊断"},
  props.hasCodex&&h(Q.Fragment,null,h("strong",null,"Codex · 当前项目"),
  h("p",null,"全部有效窗口均值　5h "+props.summary?.session+"　周 "+props.summary?.weekly),
  h("p",null,"可接手账号均值　5h "+metrics.session+"　周 "+metrics.weekly),
  h("p",null,"同一身份只计一次，缺失的窗口不参与平均。"),
  h("strong",null,"自动交接"),
  h("p",{role:"status"},!props.online?"已断开，等待重连":!a?"当前无可核对的对话":a.locked?"对话已锁定":!a.enabled?"手动模式":a.pinned?"当前账号未授权交接":a.mismatch?"模型或档位待核验":a.running&&a.low?reasonText||issue||"正在核对安全条件":!metrics.ready?"无可接手的备选账号":a.low?"已到切换线":"尚未到切换线"),
  a?.running&&a?.enabled&&a?.low&&h("p",null,"已完成工具 "+(a.tools??0)+" · 在途子任务 "+(a.workCount??0)),
  pending&&h("p",null,"请打开本轮执行记录核实结果。自动交接保持暂停。"),
  decision&&h("p",null,"5 小时切换线 "+(policy?.threshold||15)+"% · "+(rules[policy?.strategy]||rules.balanced)),
  decision&&a.observed===false&&h("p",null,"负载待核实，后台将重新校验"),
  hint&&h("p",null,(titles.find(x=>x.id===(a.actualId||a.identity))?.name||"当前账号")+" → "+(exact?.target===hint.id?"后台记录":"预计接手")+" · "+hint.name+" · "+(policy?.reserve?.includes(hint.key)?"保留账号":"通过项目、模型和额度检查")+(exact?.target===hint.id?"":" · 本窗口估算"))),
  h("strong",null,"账号负载"),
  h("p",null,"仅统计本窗口当前环境可见的运行中和启动中任务。"),
  [...props.rows,...[...new Set([...(load?.keys()??[]),...(props.providers??[]).filter(p=>p.enabled!==false&&p.driver==="opencode").map(p=>p.instanceId).filter(Boolean)])].filter(id=>!props.rows.some(r=>r144Id(r)===id)).map(id=>{
   const entry=props.providers?.find?.(p=>p.instanceId===id)
   const label=typeof entry?.displayName==="string"?entry.displayName.trim():""
   return {key:JSON.stringify([props.env,id]),extra:true,name:label&&!label.includes("@")?label:/opencode/i.test(id)?"Go":"其他账号"}
  })].map(r=>{
   const id=r144Id(r),entry=titles.find(x=>x.id===id)
   const count=load?.get(id)??(load?0:null)
   const why=!props.online?"离线":r.extra?"本窗口":r.gemini?"Gemini 只读":r.muted?"等待刷新":r.session.value===0||r.weekly.value===0?"额度耗尽":
     !entry?"状态待核对":policy?.cooling?.includes(id)?"交接冷却":entry.reason||(!a?.enabled?"手动模式":metrics.ids.has(id)?"可接手":policy?.notes?.[id]?.split(" · 本窗口观测负载")[0]||"暂不可接手")
   return h("button",{key:r.key,className:"r144-line",type:"button",disabled:count==null||!props.online||globalThis[Symbol.for("t3.local.extensions.r121")]?.flags?.tasks===false,
    onClick:()=>window.dispatchEvent(new window.CustomEvent("r14:open",{detail:{mode:"load",env:props.env,id}}))},h("b",null,r.name),h("span",null,why),h("span",null,count==null?"—":count+" 项"))
  }))
}

function r145ResetAt(row,now){
 const valid=[row.nextReset,row.session?.reset,row.weekly?.reset,...(row.pools??[]).filter(x=>x.left!=null).map(x=>x.reset)].filter(v=>Number.isFinite(v)&&v>now)
 return row.muted?Infinity:Math.min(...valid)
}
function r145ResetText(at,short,style,now){
 if(!Number.isFinite(at))return short||"待核验"
 if(at<=now)return "待刷新"
 const date=new Date(at),clock=date.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false})
 const absolute=(date.toDateString()===new Date(now).toDateString()?"今天":(date.getMonth()+1)+"/"+date.getDate())+" "+clock
 const min=Math.ceil((at-now)/60000),rel=short||(min<60?min+"m":Math.floor(min/60)+"h"+(min%60?min%60+"m":""))
 return style==="absolute"?absolute:style==="both"?rel+" · "+absolute:rel
}
function R145Resets({r,clock,online}){
 const h=Q.createElement,now=Date.now()
 const windows=[r.session,r.weekly].filter(w=>w.resetShort||Number.isFinite(w.reset))
 const pools=r.gemini?r.pools??[]:[]
 const line=style=>windows.map(w=>(w.kind==="session"?"5h 重置":"周重置")+" "+r145ResetText(w.reset,w.resetShort,style,now)).join(" · ")
 if(!r.gemini&&clock==="relative")return null
 return h(Q.Fragment,null,
  h("div",{className:"r144-reset",title:line("absolute")},
   r.unavailable?"不可用 · ":r.uncertain?pools.some(x=>x.left!=null)?"部分待刷新 · ":"待核验 · ":r.partialUse?"部分可用 · ":r.allEmpty?"已耗尽 · ":"",
   (!online?"已断开":line(clock)||"重置时间待刷新")+(r.session.caption==="部分待刷新"||r.weekly.caption==="部分待刷新"?" · 部分待刷新":"")),
  pools.length>0&&h("details",{className:"r145-pools"},
   h("summary",null,"额度窗口 · "+pools.length),
   pools.map(({win:w,left,reset},i)=>{
    const title=[w.modelName,w.modelId,w.model,w.label,w.name].find(x=>typeof x==="string"&&x.length<=52&&!x.includes("@"))||"窗口 "+(i+1)
    const valid=online&&left!=null&&reset>now
    return h("div",{key:i,title:valid?r145ResetText(reset,null,"absolute",now):""},
      h("b",null,title),h("span",null,(w.kind==="session"?"5h ":"周 ")+(valid?r143Percent(left):"—")),
      h("span",null,valid?r145ResetText(reset,null,clock,now):"待刷新"))
   })))
}
function R145Mini({props,r9,onClick}){
 const h=Q.createElement,rows=props.rows,active=rows.find(x=>!x.gemini&&r9.isCurrent(x))||rows.find(x=>!x.gemini&&x.active)
 const parts=[active,...rows.filter(x=>x.gemini)].filter(Boolean)
 return h("button",{type:"button",className:"r145-mini","aria-label":"展开额度栏",onClick},
  ...parts.map(r=>{
   const left=Math.min(...[r.session.value,r.weekly.value].filter(Number.isFinite))
   const bad=!props.online||r.unavailable||r.uncertain||r.muted||!Number.isFinite(left)
   const pct=bad?"—":r.partialUse?"部分":r143Percent(left)
   return h("span",{key:r.key,title:r.desc,"data-low":bad||left<=15||r.partialUse?"yes":"no"},r.name+" "+pct)
  }),(!active&&props.hasCodex||props.warning||!parts.length)&&h("span",{"data-low":"yes"},"待核验"),h("span",{"aria-hidden":true},"⌃"))
}
