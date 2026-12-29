function r9Summary(providers,rows,online){
 const latest=new Map()
 for(const r of rows){
  const p=providers.find(p=>JSON.stringify([r.env,p.instanceId])===r.key)
  const a=p?.auth
  if(!online||a?.status!=="authenticated"||!a.workspaceId||!a.email||!Number.isFinite(r.at)||r.at>Date.now()+30000||r.stale)continue
  const id=JSON.stringify([a.workspaceId,a.email.trim().toLowerCase()])
  if(!latest.has(id)||r.at>latest.get(id).at)latest.set(id,r)
 }
 const mean=k=>{
  const values=[...latest.values()].map(r=>r[k]).filter(w=>w&&!w.expired&&w.reset>Date.now()&&Number.isFinite(w.left))
  return {n:values.length,pct:values.length?Math.round(values.reduce((v,w)=>v+w.left,0)/values.length)+"%":"—"}
 }
 return {session:mean("session"),weekly:mean("weekly")}
}
function useR9Panel(props,open,setOpen,root){
 const h=Q.createElement,binding=JSON.stringify([props.env,props.r8Thread??null])
 const [,refresh]=Q.useReducer(x=>x+1,0)
 const [tab,setTab]=Q.useState(""),[all,more]=Q.useState(false)
 const [detail,inspect]=Q.useState("")

 Q.useLayoutEffect(()=>{
  const redraw=()=>refresh()
  const reveal=e=>{
   if(e.detail.binding!==binding||!root.current||e.detail.found)return
   e.detail.found=true;setOpen(true);setTab(prev=>prev==="settings"?"":"settings")
   requestAnimationFrame(()=>{
    const panel=root.current?.querySelector(".r103-settings")||root.current?.querySelector(".r9-mode")
    panel?.focus({preventScroll:true})
    panel?.scrollIntoView?.({block:"nearest",inline:"nearest"})
   })
  }
  const change=e=>{if(e.key==="t3.r9.open")setOpen(e.newValue!=="0")}
  window.addEventListener("t3:r9:update",redraw);window.addEventListener("t3:r9:open",reveal);window.addEventListener("storage",change)
  refresh()
  return()=>{window.removeEventListener("t3:r9:update",redraw);window.removeEventListener("t3:r9:open",reveal);window.removeEventListener("storage",change)}
 },[binding])
 Q.useEffect(()=>{setTab("");inspect("");more(false)},[binding])
 Q.useEffect(()=>{if(!open){setTab("");inspect("");more(false)}},[open])
 const group=window.__t3R9?.get(binding),a=group?.size===1?[...group.values()][0]:null
 const btn=(text,act,off=false,title=text,cls="")=>h("button",{type:"button",disabled:off,title,className:"r9-btn "+cls,onClick:e=>{e.stopPropagation();act()}},text)
 const count=a?.available||0
 const active=props.rows.find(r=>r.active&&!r.gemini)
 const running=a?.active&&props.rows.find(r=>!r.gemini&&r.name===a.active)
 const shown=a?.active||active?.name
 const changed=!!a&&!!shown&&shown!==a.name
 const status=a?.locked?"已锁定":!a?.allowed.length?"配置 Auto":!a.enabled?"手动":a.enabled&&!a.rows.length?"核对中":count?"Auto · "+count+" 可用":a?.r11&&a?.blocked?"核对候选":"暂无可用账号"
 const issue=!props.online?"已断开":a?.locked?"本对话已锁定，解锁后可切换":a?.enabled&&a?.explain?a.explain:a?.blocked?"运行、审批或准备期间暂不可切换":a?.enabled&&!count?"暂无候选 · 请检查额度、工作区和模型":null
 function reason(r){
  if(!a||r.gemini)return r.gemini?"Antigravity · 仅查看额度":""
  const item=a.rows.find(x=>x.id===JSON.parse(r.key)[1])
  if(!item)return "正在核对账号"
  if(item.global)return "全局入口仅可手动选择"
  if(item.reason)return item.reason
  if(a.scope&&a.scope!==item.scope)return a.allowed.includes(item.key)?"已授权其他工作区":"勾选即授权本项目历史和附件交接"
  return ""
 }
 function name(r){
  const id=JSON.parse(r.key)[1],item=!r.gemini&&a?.rows.find(x=>x.id===id)
  if(!item)return h("span",{className:"t3cq-name"},r.name)
  const checked=!!item.key&&a.allowed.includes(item.key)
  const other=a.scope&&a.scope!==item.scope
  const why=reason(r)||"允许本项目自动使用"
  const blocked=a.locked||a.blocked||!item.manual
  return h("div",{className:"r9-id",title:why},
   h("label",{className:"r91-hit",title:why},h("input",{type:"checkbox",checked,disabled:item.global||!item.key||!checked&&!item.authorizable,title:why,"aria-label":"允许 "+r.name+" · "+why,onChange:()=>a.permit(item)})),
   btn(r.name,()=>a.select(item),blocked,a.locked?"请先解锁":a.blocked?"工作中、排队或待处理":!item.manual?why:"下次发送使用 "+r.name,id===a.identity?"r9-selected":""))
 }
 const settings=()=>{setOpen(true);setTab(tab==="settings"?"":"settings")}
 const mode=a?btn(status,()=>{setOpen(true);if(a.locked||!a.allowed.length||a.enabled&&!count){setTab("settings");return}a.toggle()},false,issue||"5小时剩余 ≤15% 时，等待安全交接，自动续接原任务","r9-mode"+(a.enabled?" r9-selected":"")):null
 const selected=props.rows.find(x=>x.key===detail?.key)
 const dataView=tab==="detail"&&selected?h("div",{className:a?"r91-detail":"r9-foot"},h("div",{className:"r9-extra",role:"status"},detail.label+" · "+selected.desc),btn("返回",()=>setTab(""))):null
 const footer=a?h("div",{className:"r9-foot"},
 h("div",{className:"r9-flex"},btn(a.locked?"解锁":"锁定",a.lock,false,"锁定或解锁本对话"),
 btn(tab==="history"?"返回":"恢复记录",()=>setTab(tab==="history"?"":"history")),
 btn(tab==="settings"?"返回":"设置",settings)),
 a.cp?.eligible&&h("div",{className:"r9-extra"},a.routeNote&&h("div",{role:"status"},a.routeNote),h("div",null,a.cp.summary),a.cp.reason?h("div",null,a.cp.reason):btn("确认并续接 · "+a.name,a.doResume,false,"调用 T3 原生恢复","r9-selected")),
 changed&&h("div",{className:"r91-next",role:"status"},"当前 "+shown+" → 下次 "+a.name),
 dataView,tab==="settings"&&h("div",{className:"r9-extra r103-settings",tabIndex:-1,role:"region","aria-label":"账号设置"},h("strong",null,"账号设置"),h("div",null,"下个候选 · "+(a.candidate||"无")),issue&&h("div",null,issue),a.reasons?.length>0&&!a.explain&&h("div",null,a.reasons.join("；")),h("div",null,"已授权 "+a.allowed.length+" 个 · 当前可用 "+count+" 个。Auto 在5小时剩余 ≤15% 或触发限额时为下一轮换号，不自动重发失败任务。勾选即允许该账号接收本项目的对话历史和附件，取消勾选即撤销后续自动交接。"),h("div",null,a.recovery),btn(a.enabled?"关闭 Auto":"开启 Auto",a.toggle,!a.enabled&&!a.allowed.length),btn("清除项目授权",a.clear,!a.allowed.length,"清除本项目授权","r91-clear")),
 tab==="history"&&h("div",{className:"r9-extra"},a.timeline.length?a.timeline.slice(0,all?undefined:5).map((v,i)=>h("div",{key:i},v.time+" · "+v.label+(v.count>1?" ×"+v.count:"")+(v.meta?" · "+v.meta:""))):"暂无运行记录",a.timeline.length>5&&btn(all?"显示最近五条":"查看更多",()=>more(!all)))):dataView
 
 function cell(r,w,el){
  const period=w.kind==="session"?"5小时":"周额度"
  const label=r.name+" · "+period+" · "+(Number.isFinite(w.value)?w.value+"%":w.caption||"待刷新")
  const match=tab==="detail"&&detail?.key===r.key&&detail?.kind===w.kind
  return h("button",{type:"button",className:"r9-cell","data-low":Number.isFinite(w.value)&&w.value<=15?"yes":"no","aria-label":label+" · 额度详情","aria-expanded":match===true,title:label+" · "+r.desc,onClick:()=>{setTab(match?"":"detail");inspect(match?null:{key:r.key,kind:w.kind,label:r.name+" · "+period})}},el)
 }
 return {name,mode,footer,reason,current:running||props.active,isCurrent:r=>running?r.key===running.key:r.active,summary:issue||(!changed&&a?.note),cell}
}
