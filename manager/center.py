from patch import once,source

def center(u):
    u=once(u,'function useR9Panel(',source('center.js')+'\nfunction useR9Panel(')
    u=once(u,'const [detail,inspect]=Q.useState("")','''const [detail,inspect]=Q.useState("")
 const trend=useR13History(props.env,props.providers,props.online,Date.now())
 const [sort,order]=Q.useState("default"),[hide,filter]=Q.useState(false)
 const idOf=r=>JSON.parse(r.key)[1]
 Q.useLayoutEffect(()=>{
  const panel=root.current?.querySelector(".t3cq-panel-inner")
  if(panel&&tab)panel.scrollTop=0
 },[tab,detail])''')
    u=once(u,'const running=a?.active&&props.rows.find(r=>!r.gemini&&r.name===a.active)','const running=a?.actualId&&props.rows.find(r=>!r.gemini&&idOf(r)===a.actualId)')
    u=once(u,'const shown=a?.active||active?.name','const shown=running?.name||a?.active||(a?.running?"待核验":active?.name)')
    u=once(u,'const changed=!!a&&!!shown&&shown!==a.name','const changed=!!a&&!!shown&&(running?idOf(running)!==a.identity:shown!==a.name)')
    u=once(u,'count?"Auto · "+count+" 可用"','count?"Auto · "+(a.policy?.backupCount??count)+" 备选"')
    u=once(u,'()=>{setOpen(true);if(a.locked||!a.allowed.length||a.enabled&&!count){setTab("settings");return}a.toggle()}','settings')
    u=once(u,'issue||"5小时剩余 ≤15% 时，等待安全交接，自动续接原任务"','issue||"查看项目自动选号设置"')
    u=once(u,'h("div",{className:"r9-extra",role:"status"},detail.label+" · "+selected.desc)','h(R13Details,{row:selected,props,item:a?.rows.find(x=>x.id===idOf(selected)),why:reason(selected),trend,btn,a})')
    u=once(u,'const footer=a?h("div",{className:"r9-foot"},','''const footer=a?h("div",{className:"r9-foot"+(tab?" r13-expanded":"")},
 h("div",{className:"r13-route"},h("b",null,(changed?"当前 "+shown+" → ":"")+"下次 "+a.name)," · "+(a.locked?"已锁定":!a.enabled?"手动":!props.online?"离线":a.pinned?"当前未授权":exact?.target&&label(exact.target)&&a.running&&a.low?(exact.reason==="sent"?"已提交 ":"后台候选 ")+label(exact.target):"预计候选 "+(a.candidate||"无"))),
 props.online&&a.policy&&a.enabled&&a.rows.some(x=>x.id===(a.actualId||a.identity)&&x.session!=null&&x.session<=a.policy.threshold+5)&&h("div",{className:"r13-low"},a.low?"已到切换线，等待安全条件":"接近切换线 "+a.policy.threshold+"%"),''')
    u=once(u,'changed&&h("div",{className:"r91-next",role:"status"},"当前 "+shown+" → 下次 "+a.name),','')
    u=once(u,'a.preferred&&btn("取消优先"', 'h(R13Strategy,{a,btn}),a.preferred&&btn("取消优先"')
    u=once(u,'Auto 在5小时剩余 ≤15% 或触发限额时等待安全交接。候选按额度和负载排序，以后台复核为准。','Auto 在 5 小时剩余 ≤"+(a.policy?.threshold||15)+"% 或触发限额时等待安全交接。以后台复核为准。')
    first=u.index('result?.history?.map(')
    end=u.index('a.timeline.length?',first)
    u=once(u,u[first:end],'h(R13History,{events:result?.history,a,exact,label}),')
    u=once(u,' const exact=decision?.run&&decision.run===a?.runId&&Date.now()-info.at<20000?decision:null',''' const now=Date.now()
 const exact=props.online&&decision?.run&&decision.run===a?.runId&&now-info.at<20000&&decision.at<=now+30000&&now-decision.at<120000?decision:null
 const health=r=>{
  const id=idOf(r)
  return r132Health(props.providers?.find(p=>p.instanceId===id),a?.rows.find(x=>x.id===id),props.synced?.progress?.get(id),props.online,a,now)
 }''')
    u=once(u,'observed:"已确认原续接"','identity_changed:"身份变化，等待核验",state:"任务状态待核对",delivery:"正在等待交付",newer:"检测到后续运行",user:"用户已停止或预定恢复",auth_handoff:"登录失效，等待安全交接",observed:"已提交，等待核实"')
    u=once(u,'w.value<=15?"yes":"no","aria-label":label','w.value<=(w.kind==="session"&&!r.gemini?a?.policy?.threshold||15:15)?"yes":"no","aria-label":health(r)+" · "+label')
    u=once(u,'title:label+" · "+r.desc','title:health(r)+" · "+label+" · "+r.desc')
    u=once(u,'"data-active":r9.isCurrent(r)?','"data-health":r9.health(r),"data-active":r9.isCurrent(r)?')
    u=once(u,'isCurrent:r=>running?r.key===running.key:r.active','isCurrent:r=>running?r.key===running.key:!a?.running&&r.active')
    u=once(u,'const label=id=>a?.rows.find(r=>r.id===id)?.name','''const label=id=>a?.rows.find(r=>r.id===id)?.name
 const target=a?.rows.find(r=>r.id===exact?.target)
 const source=a?.rows.find(r=>r.id===(a.actualId||a.identity))
 const recentTarget=target&&source&&target.identity!==source.identity&&target.eligible&&!target.low5h&&a.allowed.includes(target.key)?target.name:null''')
    u=once(u,'exact?.target&&label(exact.target)&&a.running&&a.low?(exact.reason==="sent"?"已提交 ":"后台候选 ")+label(exact.target):"预计候选 "+(a.candidate||"无")','''a.mismatch?"执行模型或档位待核对":a.running&&a.low&&exact?.reason==="no_candidate"?"暂无合格备选":a.running&&a.low&&recentTarget?(["sent","observed"].includes(exact.reason)?"已提交 ":"后台候选 ")+recentTarget:"预计候选 "+(a.candidate||"无")''')
    u=once(u,'return {name,mode,footer,reason,current:running||props.active','''const score=r=>sort==="reset"?-(r.nextReset??Infinity):Math.min(r.session.value??100,r.weekly.value??100)
 const list=props.rows.filter(r=>!hide||r.active||r===running||!r.muted)
 list.sort((x,y)=>Number(x.gemini)-Number(y.gemini)||Number(y===running||y.active)-Number(x===running||x.active)||(sort==="default"?0:Number(x.muted)-Number(y.muted)||score(y)-score(x)))
 const controls=h("div",{className:"r13-options"},h("select",{"aria-label":"账号排序",value:sort,onChange:e=>order(e.target.value)},
 h("option",{value:"default"},"当前优先"),h("option",{value:"left"},"按剩余"),h("option",{value:"reset"},"按重置")),
 btn(hide?"全部账号":"隐藏不可用",()=>filter(!hide)))
 return {name,mode,footer,reason,list,controls,health,current:running||(a?.running?null:props.active)''')
    u=once(u,'return {key:r.key,name:r.name,active,muted:','return {key:r.key,name:r.name,nextReset:Math.min(...[r.session?.reset,r.weekly?.reset].filter(v=>v>now)),active,muted:')
    u=once(u,'return h(QuotaView,{env,r8Thread,open,','return h(QuotaView,{env,providers:presentation.serverConfig.providers,r8Thread,open,')
    u=once(u,'list.length?list.flatMap((r,i)=>[r.gemini&&!list[i-1]?.gemini?', 'r9.controls,r9.list.length?r9.list.flatMap((r,i)=>[r.gemini&&!r9.list[i-1]?.gemini?')
    u=once(u,'hasCodex?"平均剩余":title','hasCodex?"额度":title')
    u=once(u,'className:"t3cq-sum-k"},"5h"),h("strong",{className:"t3cq-pct"', 'className:"t3cq-sum-k"},"均 5h"),h("strong",{className:"t3cq-pct"')
    u=once(u,'r9.footer)),','r9.footer)),h("style",null,'+__import__('json').dumps(source('center.css'))+'),')
    return u
