"""Apply identical eligibility and order rules to both copies of the R11.4 router."""
from patch import once,source

def router(s):
    i=s.index('function r8Router()')
    j=s.index('function r113Config',i)
    body=s[i:j]
    body=once(body,'function r8Router(){','''function r8Router(){
 const fence=new Map();
 function changed(p,identity,now,env){
  const id=JSON.stringify([env,p.instanceId]),old=fence.get(id),stamp=Date.parse(p.usageLimits?.checkedAt);
  const epoch=p.auth?.sessionGeneration??p.auth?.loginGeneration??p.auth?.signedInAt;
  const mismatch=old&&(old.identity!==identity||epoch!==old.epoch);
  const high=Number.isFinite(stamp)&&stamp<=now+30000?stamp:0;
  const until=mismatch?Math.max(now,old.high,high):old?.until||0;
  const check=until&&high<=until;
  fence.set(id,{identity,epoch,high:Math.max(old?.high||0,high),until:check?until:0});
  if(fence.size>256)fence.delete(fence.keys().next().value);
  return !!check
 }''')
    body=once(body,'function rows(providers,selection,now=Date.now(),cfg=null)', 'function rows(providers,selection,now=Date.now(),cfg=null,env=null)')
    body=once(body,'function quota(p,now){','function quota(p,now,threshold=15){')
    body=once(body,'session<=15,error','session<=threshold,error')
    body=once(body,'const q=quota(p,now),selected=', '''const threshold=Number.isInteger(cfg?.threshold)&&cfg.threshold>=15&&cfg.threshold<=40&&cfg.threshold%5===0?cfg.threshold:15
   const verify=changed(p,identity,now,env)
   const q=verify?{error:"身份变化，等待新额度",left:null,session:null,weekly:null}:quota(p,now,threshold)
   const resets=(Array.isArray(p.usageLimits?.windows)?p.usageLimits.windows:[]).filter(w=>w.id!=="individual"&&["weekly","session"].includes(w.kind)).map(w=>Date.parse(w.resetsAt)).filter(x=>Number.isFinite(x)&&x>now)
   const reset=Math.min(...resets)
   const selected=''')
    body=once(body,'list.push({...q,','list.push({...q,reset,threshold,')
    body=once(body,'5小时剩余 ≤15% · Auto 跳过','5小时剩余 ≤"+threshold+"% · Auto 跳过')
    body=once(body,'function pick(rows,cfg,ctx){','''function endurance(row,ctx){
  // Convert observed metrics to the same 0-100 scale. Never impute a missing window.
  const left=row.session,week=row.weekly;
  const load=ctx.observed===false?null:ctx.busy?100/(1+Number(ctx.busy[row.id]||0)):null;
  const stability=ctx.failures?100/(1+Number(ctx.failures[row.id]||0)):null;
  const until=row.reset-(ctx.now??Date.now());
  const reset=Number.isFinite(until)&&until>0?100/(1+until/3600000):null;
  let score=0,total=0;
  for(const [value,weight] of [[left,35],[week,25],[load,20],[stability,15],[reset,5]]){
   if(Number.isFinite(value)){score+=value*weight;total+=weight}
  }
  return total?score/total:0
 }
 function pick(rows,cfg,ctx){''')
    body=once(body,'return {rows,pick,quota,authorized}','return {rows,pick,quota,authorized,endurance}')
    body=once(body,'const error=!ok?(', 'const error=!ok?(a?.status==="unauthenticated"?"登录失效":')
    body=once(body,'const candidates=rows.filter(r=>r.eligible&&!r.low5h&&authorized(r,cfg))','''const pool=rows.filter(r=>r.eligible&&!r.low5h&&!ctx.skipped?.has(r.id)&&authorized(r,cfg))
  const primary=pool.filter(r=>!Array.isArray(cfg.reserve)||!cfg.reserve.includes(r.key))
  const candidates=primary.length||!ctx.recovery?primary:pool
  const order=(a,b)=>cfg.allowed.indexOf(a.key)-cfg.allowed.indexOf(b.key)
  if(cfg.strategy==="fixed")return candidates.sort(order)[0]
  if(cfg.strategy==="reset")return candidates.sort((a,b)=>a.reset-b.reset||order(a,b))[0]
  if(cfg.strategy==="idle"&&ctx.observed===false)return undefined
  if(cfg.strategy==="idle")return candidates.sort((a,b)=>(ctx.busy?.[a.id]||0)-(ctx.busy?.[b.id]||0)||order(a,b))[0]
  if(cfg.strategy==="endurance"){
   const rank={...ctx,now:ctx.now??Date.now()};
   return candidates.sort((a,b)=>endurance(b,rank)-endurance(a,rank)||order(a,b))[0]
  }
  if(cfg.strategy==="long")return candidates.sort((a,b)=>b.left-a.left||b.weekly-a.weekly||order(a,b))[0]''')
    return s[:i]+body+s[j:]
def strategy(c):
    r=router(c["runtimeLayer"])
    r=once(r,"rank:true,...ranking","rank:true,...ranking,recovery:true")
    r=once(r,"origin.session>15&&origin.session<=20","origin.session>origin.threshold&&origin.session<=origin.threshold+5")
    r=once(r,'const pool=rows.filter(x=>x.identity!==source.identity&&!seen.has(x.id)','''const excluded=new Set(rows.filter(x=>seen.has(x.id)).map(x=>x.identity))
 const pool=rows.filter(x=>x.identity!==source.identity&&!excluded.has(x.identity)''')
    r=once(r,'if(own.some(x=>x.status!=="completed"','''const chain=r113Chain(w,r);
 const order=new Map(w.runs.map(x=>[x.id,x.ordinal]))
 if(w.subagents.some(x=>{
  if(x.runId===r.id||!chain.has(x.runId)||x.status!=="completed")return false
  const delivery=x.completionDelivery,signer=delivery?.observedByRunId
  return !x.completedAt||delivery?.state!=="acknowledged"||!chain.has(signer)||
   !(order.get(signer)>=order.get(x.runId)&&order.get(signer)<=r.ordinal)
 }))return "receipt"
 if(own.some(x=>x.status!=="completed"''')
    begin=r.index('function r11Guard(')
    end=r.index('function r11Rules(',begin)
    r=r[:begin]+once(r[begin:end],'w.turnItems.some(x=>x.runId===r.id&&','w.turnItems.some(x=>chain.has(x.runId)&&')+r[end:]
    # Bind once per observed run. A second, independently approved login is still a different origin.
    r=once(r,'if(s.status==="running"&&snapshot?.manual&&r11Router.authorized(snapshot,cfg)){','''const bound=sources.get(s.latestRunId)
   if(bound&&snapshot?.key&&bound.key!==snapshot.key){report("identity_changed");continue}
   if(!bound&&s.status==="running"&&snapshot?.manual&&r11Router.authorized(snapshot,cfg)){''')
    r=once(r,'if(sources.size>512)sources.delete(sources.keys().next().value)','if(sources.size>512){const active=new Set(shell.threads.map(t=>t.latestRunId));for(const id of sources.keys())if(!active.has(id))sources.delete(id)}')
    r=once(r,'function r111Mark(id,phase,target=null,workers=[],w,r){',
           'function r111Mark(id,phase,target=null,workers=[],w,r,sourceKey=null){')
    r=once(r,'const details={thread:w.thread.id,','const details={sourceKey,thread:w.thread.id,')
    r=once(r,'if(row.phase==="cut")pending.set(row.id,{at:row.at,refs:JSON.parse(row.workers)})','''if(row.phase==="cut"){
   let sourceKey=null
   try{sourceKey=JSON.parse(r111Journal().prepare("select details from r112_checkpoint where id=?").get(row.id)?.details||"null")?.sourceKey??null}catch{}
   pending.set(row.id,{at:row.at,refs:JSON.parse(row.workers),sourceKey})
  }''')
    r=once(r,'pending.set(old.id,{at:waiting.at,refs:JSON.parse(waiting.workers)})',
           'pending.set(old.id,{at:waiting.at,refs:JSON.parse(waiting.workers),sourceKey:d.sourceKey})')
    r=once(r,'pending.set(r.id,{at:now,refs})','pending.set(r.id,{at:now,refs,sourceKey:origin.key})')
    r=once(r,'r111Mark(r.id,"cut",target.id,w.subagents,w,r)','r111Mark(r.id,"cut",target.id,w.subagents,w,r,origin.key)')
    r=once(r,'r111Mark(r.id,"requested",selection.instanceId,w.subagents,w,r)','r111Mark(r.id,"requested",selection.instanceId,w.subagents,w,r,origin.key)')
    r=once(r,'if(!r11Router.authorized(origin,cfg)){report("source_not_authorized");continue}', '''if(!r11Router.authorized(origin,cfg)){report("source_not_authorized");continue}
   if(pending.has(s.latestRunId)&&pending.get(s.latestRunId).sourceKey!==origin.key){report("identity_changed");continue}''')
    r=once(r,'if((yield*p.getSettings).r11Policy!==policy)return\n   if(r.status==="running"){','''if((yield*p.getSettings).r11Policy!==policy)return
   // Discard the batch snapshot after async work. Do not retarget a pending action in place.
   if(target||r.status!=="running"){
    ps=yield*registry.getProviders
    const fresh=r11Router.rows(ps,r.modelSelection,Date.now(),cfg)
    const source=fresh.find(x=>x.id===origin.id)
    if(!source||source.key!==origin.key&&!(failedAuth&&!source.key&&sources.get(r.id)?.key===origin.key)||
       r.status==="running"&&!source.low5h){report("identity_changed");continue}
    if(target){
     const checked=r11Choice(ps,cfg,r,limited||!!cut,seen,{...rank,busy,reserved,reentry,verifiedSource:failedAuth?origin:null})
     if(!checked||checked.key!==target.key||checked.id!==target.id){report("review");continue}
    }
   }
   if(r.status==="running"){''')
    r=once(r,'json_array_length(h.workers) as workers from handoff',"""json_extract(c.details,'$.model') as model,json_extract(c.details,'$.level') as level,json_array_length(h.workers) as workers from handoff""")
    a=router(c["ChatView"])
    a=once(a,'r8API.rows(c.providers,selection,Date.now(),cfg)','r8API.rows(c.providers,selection,Date.now(),cfg,c.env)')
    a=once(a,"function r104Next(items,source,cfg,fresh,busy){",'''function r132Confirmed(event,runs){
 if(event?.phase!=="sent"||!event.id||!event.source||!event.target||!Array.isArray(runs))return false;
 const old=runs.find(x=>x.id===event.id),matches=runs.filter(x=>x.manualContinuationOfRunId===event.id);
 if(!old||old.providerInstanceId!==event.source||!["failed","interrupted"].includes(old.status)||matches.length!==1)return false;
 const x=matches[0],same=s=>JSON.stringify((s?.options||[]).map(o=>[o.id,o.value]).sort());
 return !!(x.id&&x.ordinal>old.ordinal&&x.providerInstanceId===event.target&&Number.isFinite(Date.parse(x.startedAt))&&
  ["running","waiting","completed"].includes(x.status)&&old.modelSelection?.model&&x.modelSelection?.model===old.modelSelection.model&&
  (!x.modelSelection.instanceId||x.modelSelection.instanceId===event.target)&&same(x.modelSelection)===same(old.modelSelection))
}
function r132Rank(c,items){
 const now=Date.now(),local=r104Busy(c.env),busy={},failures={},skipped=new Set();
 const observed=typeof window!=="undefined"&&window[Symbol.for("t3.r144.load")]?.has(c.env)===true;
 if(c.running&&c.actual&&!local[c.actual])local[c.actual]=1;
 const cooling=new Set(),handoffs=new Set((c.items||[]).filter(x=>x.type==="run_interrupt_request"&&x.message==="R11 quota handoff").map(x=>x.runId));
 for(const r of c.runs||[]){
  const t=Date.parse(r.completedAt),id=r.providerInstanceId;
  if(!id||!(t>=now-1800000&&t<=now))continue;
  if(r.status==="failed")failures[id]=(failures[id]||0)+1;
  if(t>=now-600000&&(r.manualContinuationOfRunId&&r.status==="failed"||
    handoffs.has(r.id)))cooling.add(id)
 }
 for(const row of items){
  const aliases=items.filter(x=>x.identity&&x.identity===row.identity);
  busy[row.id]=aliases.reduce((sum,x)=>sum+(local[x.id]||0),0);
  if(aliases.some(x=>cooling.has(x.id)))skipped.add(row.id)
 }
 return {now,busy,observed,failures:Array.isArray(c.runs)?failures:undefined,skipped}
}
function r104Next(items,source,cfg,fresh,busy,rank={}){''')
    a=once(a,"return r8API.pick(pool,cfg,{draft:true,empty:true,busy,rank:true})","return r8API.pick(pool,cfg,{draft:true,empty:true,busy,...rank,rank:true,recovery:true})")
    a=once(a,"r104Next(items,source,n.cfg,fresh,busy)","r104Next(items,source,n.cfg,fresh,busy,r132Rank(x,items))")
    a=once(a,"r8API.pick(items,n.cfg,{draft:true,empty:true,busy,rank:true})","r8API.pick(items,n.cfg,{draft:true,empty:true,...r132Rank(x,items),rank:true})")
    a=once(a,'const backup=r104Next(rows,current,cfg,c.draft&&c.empty,r104Busy(c.env))','''const liveRun=c.running?c.runs?.find(x=>x.status==="running"):null
 const actualId=c.actual||liveRun?.providerInstanceId
 const optionsMatch=s=>JSON.stringify((s?.options||[]).map(o=>[o.id,o.value]).sort())
 const mismatch=liveRun&&(liveRun.providerInstanceId!==actualId||liveRun.modelSelection&&
  (liveRun.modelSelection.model!==selection?.model||optionsMatch(liveRun.modelSelection)!==optionsMatch(selection)))
 const origin=actualId?rows.find(r=>r.id===actualId):c.running?null:current
 const ranking=r132Rank(c,rows)
 const backup=!locked&&!mismatch&&(ranking.observed||!["idle","endurance"].includes(cfg.strategy))&&r104Next(rows,origin,cfg,c.draft&&c.empty,ranking.busy,ranking)
 const allowedSource=origin?.manual&&r8API.authorized(origin,cfg)&&!origin.global
 const backupPool=rows.filter(r=>!locked&&!mismatch&&allowedSource&&r.identity!==origin.identity&&eligible(r)&&!ranking.skipped.has(r.id))
 const notes=Object.fromEntries(rows.map(r=>{
  const why=locked?"对话已锁定":mismatch?"执行模型或档位已变化，等待后台核验":r.reason||(!r8API.authorized(r,cfg)?"未获项目授权":r.identity===origin?.identity?"当前身份":ranking.skipped.has(r.id)?"交接冷却":!allowedSource?"原账号待核验":!cfg.enabled?"手动模式":r===backup?"推荐接手":cfg.reserve?.includes(r.key)?"保留账号":"备选")
  const load=ranking.observed?ranking.busy[r.id]:"待核实"
  const score=cfg.strategy==="endurance"&&r.eligible?" · 长任务 "+r8API.endurance(r,ranking).toFixed(1)+" 分":""
  const recent=ranking.failures?" · 本对话近期失败 "+(ranking.failures[r.id]||0):""
  return [r.id,why+" · 本窗口观测负载 "+load+recent+score]
 }))''')
    a=once(a,"const pinned=current&&!hasGrant&&!(c.draft&&c.empty)","const pinned=!allowedSource&&!(c.draft&&c.empty)")
    a=once(a,"const hitLimit=r105Limited(c,lastRun,id)","const hitLimit=r105Limited(c,lastRun,origin?.id)")
    a=once(a,"const unavailable=current&&(!eligible(current)","const unavailable=origin&&(!eligible(origin)")
    a=once(a,"(hitLimit||current?.low5h)&&backup","(hitLimit||origin?.low5h)&&backup")
    a=once(a,"r=>r.id!==id&&cfg.allowed.includes(r.key)","r=>r.id!==origin?.id&&cfg.allowed.includes(r.key)")
    a=once(a,"r112Explain(c,lastRun,current,backup,locked,pinned,cfg)|| (backup&&c.running&&current?.low5h","r112Explain(c,lastRun,origin,backup,locked,pinned,cfg)|| (backup&&c.running&&origin?.low5h")
    a=once(a,"current.session<=20?", "current.session<=(current.threshold||15)+5?")
    a=once(a,"low:!!(current?.low5h||hitLimit)","low:!!(origin?.low5h||hitLimit)")
    a=once(a,'"切换阈值  ≤15%"','"切换阈值  ≤"+(cfg.threshold||15)+"%"')
    a=once(a,'"5小时剩余 ≤15% · 下次使用 "','"5小时剩余 ≤"+(source.threshold||15)+"% · 下次使用 "')
    a=once(a,'scope:cfg.scope,grants:cfg.grants}', '''scope:cfg.scope,grants:cfg.grants,...(cfg.strategy?{strategy:cfg.strategy}:{}),...(cfg.threshold?{threshold:cfg.threshold}:{}),...(Array.isArray(cfg.reserve)?{reserve:cfg.reserve.filter(k=>cfg.allowed.includes(k))}:{})}''')
    a=once(a,'write(key,{enabled:!!a.length&&cfg.enabled,allowed:a,grants,scope:', 'write(key,{...cfg,...(Array.isArray(cfg.reserve)?{reserve:cfg.reserve.filter(k=>a.includes(k))}:{}),enabled:!!a.length&&cfg.enabled,allowed:a,grants,scope:')
    a=once(a,' const state={pinned,legacy,',''' const state={pinned,legacy,
  actualId,observed:ranking.observed,mismatch:!!mismatch,backupId:backup?.id,confirmed:event=>r132Confirmed(event,c.runs),policy:{notes,readyIds:backupPool.map(x=>x.id),cooling:[...ranking.skipped],
   strategy:cfg.strategy||"balanced",threshold:cfg.threshold||15,reserve:Array.isArray(cfg.reserve)?cfg.reserve:[],
   backupCount:cfg.enabled?new Set(backupPool.map(r=>r.identity)).size:0,
   adjust:(op,value)=>{
    if(!c.project||blocked||locked||!c.sync)return;
    if(JSON.stringify(read(key,profile))!==JSON.stringify(profile)){tell("其他窗口已更新授权，请重新核对");bump();return}
    const next={...cfg};
    if(op==="strategy"&&["balanced","reset","long","fixed","idle","endurance"].includes(value))next.strategy=value;
    else if(op==="threshold"&&[15,20,25,30,35,40].includes(value))next.threshold=value;
    else if(op==="first"&&allowed.includes(value))next.allowed=[value,...allowed.filter(k=>k!==value)];
    else if(op==="reserve"&&allowed.includes(value)){
     const old=new Set(Array.isArray(cfg.reserve)?cfg.reserve:[]);
     if(!old.delete(value))old.add(value);next.reserve=allowed.filter(k=>old.has(k))
    }else return;
    if(!window.confirm("只调整本项目的自动选号策略，沿用现有账号授权。确认保存？"))return;
    if(JSON.stringify(read(key,profile))!==JSON.stringify(profile)){bump();return}
    if(write(key,next))tell("已保存本机策略，等待后台同步")
   }
  },''')
    a=once(a,'current?.left!=null&&current.left<=15?', 'origin?.left!=null&&origin.left<=(origin.threshold||15)+5?')
    a=once(a,'?"剩余 "+current.left+"%','?"剩余 "+origin.left+"%')
    c.update(ChatView=a,runtimeLayer=r)
