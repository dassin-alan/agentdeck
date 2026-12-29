"""Bind the read-only quota and load views to the existing account controller."""
from patch import once,source
import json
def apply(c):
    # Independent of task-center visibility. The shell has already filtered inaccessible environments.
    main=once(c['main'],'function J_e(e){',source('load144.js')+'\nfunction J_e(e){')
    anchor='r12Flags.tasks&&(0,Q.jsx)(R14Tasks,'
    c['main']=once(main,anchor,'r12Flags.quota&&(0,Q.jsx)(R144Load,{threads:rn,connected:at},"r144-load"),'+anchor)
    u=c['usagePagePreferences']
    u=once(u,'function useR9Panel(',source('dock144.js')+'\nfunction useR9Panel(')
    u=once(u,'const [sort,order]=Q.useState("default"),[hide,filter]=Q.useState(false)','''const view=useR144View(props.env)
 const {sort,hide,compact,mini,clock}=view.value
 Q.useEffect(()=>{
  const handle=e=>{
   const mode=e.detail?.mode
   if(mode==="mini"){view.change({mini:!mini,compact:false});setOpen(false);setTab("");return}
   if(!["diagnosis","load","reset"].includes(mode))return
   if(mode==="reset")view.change({sort:"reset"})
   setOpen(true);setTab(mode==="reset"?"":"diagnosis")
  }
  window.addEventListener("r145:quota",handle)
  return ()=>window.removeEventListener("r145:quota",handle)
 },[view,mini,setOpen])
 const load=props.online?window[Symbol.for("t3.r144.load")]?.get(props.env):null
 Q.useEffect(()=>{
  if(tab!=="diagnosis")return
  const draw=()=>refresh()
  window.addEventListener("r144:load",draw)
  draw()
  return ()=>window.removeEventListener("r144:load",draw)
 },[props.env,tab])''')
    mark='const result=info?.binding===binding?info.data:null'
    u=once(u,mark,'const metrics=r144Metrics(props.rows,a,props.online)\n '+mark)
    u=once(u,'const recentTarget=target&&source&&','const recentTarget=target&&source&&metrics.ids.has(target.id)&&')
    u=once(u,' const footer=a?h("div",',''' const proposed=a?.rows.find(x=>x.id===a.backupId)
 const chosen=exact?.reason==="no_candidate"?null:exact?.target?(recentTarget?target:null):proposed&&metrics.ids.has(proposed.id)&&!(a.observed===false&&["idle","endurance"].includes(a.policy?.strategy))?proposed:null
 const arranging=tab==="arrange",diagnosing=tab==="diagnosis"
 const openTab=k=>{setOpen(true);setTab(tab===k?"":k)}
 const toggleDiagnostics=()=>openTab("diagnosis")
 const visual=r144Order(props.rows,view.value.order)
 const tools144=arranging||diagnosing?h("div",{className:"r9-foot r13-expanded r144-tools"},
  h("div",{className:"r144-bar"},h("strong",null,arranging?"显示设置":"额度与交接诊断"),btn("返回",()=>setTab(""))),
  arranging?h(R144Arrange,{rows:visual,view}):h(R144Diagnostics,{a,props,metrics,exact,reasonText,issue,chosen,load})):null
 const footer=a?h("div",''')
    u=once(u,'const list=props.rows.filter(r=>!hide','const list=(sort==="custom"?visual:props.rows).filter(r=>!hide')
    u=once(u,'list.sort((x,y)=>Number(x.gemini)-Number(y.gemini)','if(sort!=="custom")list.sort((x,y)=>Number(!!x.gemini)-Number(!!y.gemini)')
    u=once(u,'const controls=h("div",{className:"r13-options"},','''const controls=h(Q.Fragment,null,
 h("button",{type:"button",className:"r144-summary","aria-label":"额度与交接诊断","aria-expanded":diagnosing,onClick:toggleDiagnostics},
  h("span",null,!props.online?"已断开":!props.hasCodex?"Gemini · 只读":(a?.enabled?"可接手 "+metrics.ready:"手动")+" · 冷却 "+metrics.cooling+" · 耗尽 "+metrics.empty),
  h("b",null,"诊断 ›")),
 h("div",{className:"r13-options"},''')
    u=once(u,'onChange:e=>order(e.target.value)','onChange:e=>view.change({sort:e.target.value})')
    u=once(u,'h("option",{value:"reset"},"按重置"))','h("option",{value:"reset"},"按重置"),h("option",{value:"custom"},"自定义"))')
    u=once(u,'btn(hide?"全部账号":"隐藏不可用",()=>filter(!hide)))','''btn(hide?"全部账号":"隐藏不可用",()=>view.change({hide:!hide})),
 btn("显示",()=>openTab("arrange"),false,"紧凑模式与显示顺序")),
 view.error&&h("div",{role:"status"},view.error))''')
    u=once(u,'return {name,mode,footer,reason,list','return {name,mode,footer,tools144,compact,mini,clock,toggleDiagnostics,diagnosing,reason,list')
    u=once(u,'r9.footer)),','r9.tools144||r9.footer)),')
    u=once(u,'className:"dropdown-glass rounded-2xl t3cq-root"','"data-compact":r9.compact?"yes":"no",className:"dropdown-glass rounded-2xl t3cq-root"')
    u=u.replace('+(a.candidate||"无")','+(chosen?.name||"无")')
    u=once(u,'h("div",{className:"r9-extra",role:"status"},(serverNote||a.explain||"核对交接条件")+" · 工具 "+a.tools+" · 在途 "+a.workCount)', 'h("button",{type:"button",className:"r9-extra r144-wait",onClick:toggleDiagnostics,title:"查看交接阻塞项"},(serverNote||a.explain||"核对交接条件")+" · 查看原因 ›")')
    hint='const hintIsPrev=!!hoveredRow?.hoverHint&&!sync.message,hintShow=hintIsPrev?hoveredRow.hoverHint:hTx;'
    u=once(u,hint,'')
    hook='const r9=useR9Panel(props,isOpen,setOpen,R[0]);'
    u=once(u,hook,hook+hint.replace('&&!sync.message','&&!sync.message&&!r9.summary&&!props.warning'))
    u=once(u,'hintIsPrev?r9.reason(hoveredRow)||hintShow:sync.message||r9.summary||hintShow','''h("button",{type:"button",className:"r144-hint","aria-expanded":r9.diagnosing,onClick:r9.toggleDiagnostics,title:"查看交接原因和账号负载"},hintIsPrev?r9.reason(hoveredRow)||hintShow:sync.message||r9.summary||hintShow)''')
    u=once(u,'rt=w.exhaustReset||""','rt=r.gemini?"":w.exhaustReset||""')
    u=once(u,'k==="session"?h("span",{className:"t3cq-rst"}','k==="session"&&!r.gemini?h("span",{className:"t3cq-rst"}')
    u=once(u,'r9.cell(r,r.weekly,cell(r,r.weekly)))]','''r9.cell(r,r.weekly,cell(r,r.weekly)),
     r.gemini?h("div",{className:"r144-reset"},
      r.uncertain?"待核验 · ":r.partialUse?"部分可用 · ":r.allEmpty?"已耗尽 · ":"",
      ([r.session,r.weekly].filter(w=>w.resetShort).map(w=>(w.kind==="session"?"5h 重置":"周重置")+" "+w.resetShort).join(" · ")||"重置时间待刷新")+(r.session.caption==="部分待刷新"||r.weekly.caption==="部分待刷新"?" · 部分待刷新":"")):null)]''')
    u=once(u,'h("style",null,css+"','h("style",null,'+json.dumps(source('dock144.css'))+'),h("style",null,css+"')
    u=once(u,'const score=r=>sort==="reset"?-(r.nextReset??Infinity)','const sortTime=Date.now();const score=r=>sort==="reset"?-r145ResetAt(r,sortTime)')
    u=once(u,'Number(y===running||y.active)-Number(x===running||x.active)','(sort==="reset"?0:Number(y===running||y.active)-Number(x===running||x.active))')
    u=once(u,'return {kind:k,value,caption:cap,summary:sum,resetShort','return {kind:k,value,caption:cap,summary:sum,reset:on&&!r.stale?w?.reset:null,resetShort')
    u=once(u,'"data-compact":r9.compact','"data-clock":r9.clock,"data-mini":r9.mini&&!isOpen?"yes":"no","data-compact":r9.compact')
    u=once(u,'h("div",{ref:R[1],className:"t3cq-head"},','h("div",{ref:R[1],className:"t3cq-head"},r9.mini&&!isOpen?h(R145Mini,{props,r9,onClick:()=>setOpen(true)}):null,')
    i=u.index('r.gemini?h("div",{className:"r144-reset"}')
    j=u.index(':null)]',i)
    u=u[:i]+'h(R145Resets,{r,clock:r9.clock,online:props.online})'+u[j+5:]
    u=once(u,'  setNote({binding,id:a.runId,label:"已切换至 "+target.name})',"""  let muted=false
  try{muted=["off","badge","issues"].includes(JSON.parse(localStorage.getItem("t3.r12.results.v1")||"{}").r145Notify)}catch{}
  if(!muted)setNote({binding,id:a.runId,label:"已切换至 "+target.name})""")
    c['usagePagePreferences']=u
