// Synthetic cases, using the JS that is actually packed in both bundles.
const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const chat=asset('ChatView'),usage=asset('usagePagePreferences'),runtime=asset('runtimeLayer')
const minute=60000,now=Date.UTC(2026,2,20,18),reset=now+120*minute
const point=(n,left,at=reset)=>[now-n*minute,left,at]
const trend=Function(usage.slice(usage.indexOf('function r13Trend('),usage.indexOf('function useR13History('))+';return r13Trend')()
const series=[point(45,80),point(30,55),point(15,30),point(0,5)]
test('countdown advances without a new quota sample',()=>{
 assert.match(trend(series,now),/约 3 分钟/)
 assert.match(trend(series,now+minute),/约 2 分钟/)
 assert.match(trend(series,now+14*minute),/待刷新/)
 assert.doesNotMatch(trend(series,now+14*minute),/分钟用尽|已耗尽/)
})
test('each window accumulates observed declines without crossing resets',()=>{
 const rows=[point(70,90,now-41*minute),point(50,10,now-41*minute),point(38,100),point(15,95)]
 const msg=trend(rows,now)
 assert.match(msg,/24 小时 85\.0/)
 assert.match(msg,/7 天 85\.0/)
 assert.match(msg,/本周期 5\.0/)
 assert.match(msg,/覆盖不完整/)
 assert.match(trend([point(30,80),point(20,20),point(10,95),point(0,50)],now),/105\.0/)
})
test('insufficient data, expired windows, rebounds, future samples or gaps suppress estimates',()=>{
 for(const seq of [series.slice(1),[point(60,80),point(20,70),point(10,60),point(0,40)],
  [...series.slice(0,3),point(0,31)],series.map(([t,v])=>[t,v,now]),[...series.slice(0,3),point(-1,5)]])assert.doesNotMatch(trend(seq,now),/预计/)
 assert.doesNotMatch(trend(series,now+16*minute),/预计/)
})
function api(s){const i=s.indexOf('function r8Router(');return Function('r11Digest',s.slice(i,s.indexOf('function r113Config',i))+';return r8Router()')(require('node:crypto').createHash)}
const account=(id,session,week=80)=>({driver:'codex',instanceId:id,status:'ready',enabled:true,installed:true,
 auth:{status:'authenticated',email:id+'@example.invalid',workspaceId:'example'},models:[{slug:'m'}],
 usageLimits:{checkedAt:new Date(now).toISOString(),windows:[{kind:'weekly',usedPercent:100-week},...session!=null?[{kind:'session',usedPercent:100-session}]:[]].map(w=>({...w,resetsAt:new Date(reset).toISOString()}))}})
for(const [name,s] of [['chat',chat],['runtime',runtime]])test(name+' picks stable idle candidate, protects original quota and fixed policy, honors source and alias',async()=>{
 const router=api(s),ps=[account('a',80),account('b',78),account('c',90,90),account('codex_pro',null,70)]
 const rows=await router.rows(ps,{model:'m'},now)
 const cfg={enabled:true,allowed:rows.map(x=>x.key),grants:Object.fromEntries(rows.map(x=>[x.key,x.scope]))}
 const ctx={draft:true,empty:true,rank:true,now,busy:{a:4,b:1,c:3,codex_pro:0},failures:{a:5,c:5}}
 const pick=strategy=>router.pick(rows,{...cfg,strategy},ctx)?.id
 assert.equal(pick('fixed'),'a');assert.equal(pick('long'),'c')
 assert.equal(pick('idle'),'codex_pro')
 assert.equal(pick('endurance'),'codex_pro')
 const differ={...ctx,busy:{a:1,b:0,c:0,codex_pro:0},failures:{b:0,c:2,codex_pro:1}}
 assert.equal(router.pick(rows,{...cfg,strategy:'idle'},differ)?.id,'b')
 assert.equal(router.pick(rows,{...cfg,strategy:'endurance'},differ)?.id,'b')
 cfg.reserve=[rows[3].key];assert.equal(pick('endurance'),'b')
 cfg.grants[rows[1].key]='changed';assert.notEqual(pick('endurance'),'b')
 assert.equal(router.quota(account('a',15),now).low5h,true)
 assert.equal(router.quota(account('a',15.1),now).low5h,false)
 assert.equal(router.quota(account('a',20),now,20).low5h,true)
 assert.equal(router.quota(account('a',20.1),now,20).low5h,false)
})
test('handoff confirmation requires a single attributable target run with matching model, options and start',()=>{
 const check=Function(chat.slice(chat.indexOf('function r8Router('),chat.indexOf('function LocalQuotaDock('))+';return r132Confirmed')()
 const src={id:'r',ordinal:1,status:'interrupted',providerInstanceId:'a',modelSelection:{model:'m',options:[{id:'effort',value:'high'}]}}
 const target={...src,id:'c',status:'running',ordinal:2,providerInstanceId:'b',manualContinuationOfRunId:'r',startedAt:new Date(now).toISOString()}
 const e={id:'r',source:'a',target:'b',phase:'sent'}
 assert.ok(check(e,[src,target]))
 for(const patch of [{providerInstanceId:'c'},{manualContinuationOfRunId:'z'},{startedAt:null},{status:'queued'},{status:'cancelled'},{modelSelection:{model:'m',options:[]}}])assert.equal(!!check(e,[src,{...target,...patch}]),false)
 assert.equal(!!check({...e,phase:'requested'},[src,target]),false)
 assert.equal(!!check(e,[src,target,{...target,id:'dup'}]),false)
})
test('worker does not cut the current task while an older run has an unverified child result',()=>{
 const fixture=fs.readFileSync("tests/worker.cjs","utf8").split("for(const fn of")[0]
 const {scenario}=Function('require',fixture+';return {scenario}')(require)
 for(const delivery of [null,{state:'acknowledged',observedByRunId:'other'}]){
  const x=scenario()
  x.run.manualContinuationOfRunId='prev'
  x.w.runs.unshift({id:'prev',status:'interrupted',ordinal:0})
  x.w.turnItems.push({type:'run_interrupt_request',runId:'prev',status:'completed',message:'R11 quota handoff'})
  x.w.subagents.push({id:'worker',runId:'prev',status:'completed',completedAt:new Date().toISOString(),completionDelivery:delivery})
  x.tick();assert.equal(x.calls.length,0)
 }
})

test("Gemini history separates models, and never uses the raw identity for local storage",async()=>{
 const src=usage.slice(usage.indexOf("function quotaInfo("),usage.indexOf("const t3QuotaHubs="))+usage.slice(usage.indexOf("function r13Trend("),usage.indexOf("function useR9Panel("))
 let state={},content
 const Q={useState:()=>[state,x=>{state=x}],useEffect:f=>f()}
 const storage={getItem:()=>content,setItem:(_,x)=>{content=x}}
 const history=Function("Q","localStorage",src+";return useR13History")(Q,storage)
 const gemini={...account('a',80),driver:'antigravity'}
 const win={kind:'session',id:'gemini-session',resetsAt:new Date(reset).toISOString()}
 gemini.usageLimits.windows=[{...win,label:'Gemini Neon',usedPercent:20},{...win,label:'Gemini Helium',usedPercent:65}]
 history("e",[gemini],true,now)
 for(let i=0;i<100&&!content;i++)await new Promise(r=>setTimeout(r,5))
 assert.equal(Object.keys(JSON.parse(content)).length,2)
 assert.doesNotMatch(content,/example|Gemini|Neon|Helium/)
 const lookup=history("e",[],false,now)
 assert.deepEqual(gemini.usageLimits.windows.map(w=>lookup(gemini,w).at(-1)[1]),[80,35])
 assert.equal(history("f",[],false,now)(gemini,gemini.usageLimits.windows[0]),null)
 gemini.auth.sessionGeneration=2
 assert.equal(lookup(gemini,gemini.usageLimits.windows[0]),null)
})
test("source alias cannot become the target when explicit authorization order differs",async()=>{
 const router=api(chat),ps=[account('alias',80),account('b',80),account('c',80)]
 ps[0].auth=ps[1].auth
 const rows=await router.rows(ps,{model:'m'},now)
 const cfg={enabled:true,allowed:rows.map(x=>x.key),grants:Object.fromEntries(rows.map(x=>[x.key,x.scope])),strategy:'fixed'}
 const choose=Function(chat.slice(chat.indexOf('function r8Router('),chat.indexOf('function LocalQuotaDock('))+';return r104Next')()
 assert.equal(choose(rows,rows[1],cfg,false,{}).id,'c')
 assert.equal(choose(rows,rows[1],cfg,false,{},{skipped:new Set(['c'])}),undefined)
})

test('same running instance cannot adopt quota of a replacement identity',()=>{
 const fixture=fs.readFileSync("tests/worker.cjs","utf8").split("for(const fn of")[0]
 const {scenario,r11Router}=Function("require",fixture+";return {scenario,r11Router}")(require)
 const x=scenario(),p=x.providers[0],clock=Date.now
 let t=Date.now()
 try{
  Date.now=()=>t
  p.usageLimits.windows[0].usedPercent=10
  x.tick();assert.equal(x.calls.length,0)
  p.auth={...p.auth,workspaceId:'alternate',email:'another@example.invalid'}
  p.usageLimits.windows[0].usedPercent=94
  const row=r11Router.rows(x.providers,x.run.modelSelection)[0]
  x.cfg.allowed.push(row.key);x.cfg.grants[row.key]=row.scope
  x.tick();assert.equal(x.calls.length,0)
  t+=2400;p.usageLimits.checkedAt=new Date(t).toISOString()
  x.tick();assert.equal(x.calls.length,0,'original run bound to first principal')
 }finally{Date.now=clock}
})
test('worker rejects earlier observers and unresolved tools across restarts',()=>{
 const fixture=fs.readFileSync('tests/worker.cjs','utf8').split('for(const fn of')[0]
 const {scenario}=Function('require',fixture+';return {scenario}')(require)
 for(const [signer,tool,allowed] of [['r0',false,0],['r1',true,0],['r1',false,1],['latest',false,1]]){
  const x=scenario()
  x.run.ordinal=2;x.run.restartContinuationOfRunId='r1'
  x.w.runs.unshift({id:'r0',ordinal:0,status:'interrupted'},{id:'r1',ordinal:1,status:'interrupted',restartContinuationOfRunId:'r0'})
  x.w.subagents.push({origin:'app_owned',id:'worker',runId:'r1',status:'completed',completedAt:new Date().toISOString(),
    completionDelivery:{state:'acknowledged',observedByRunId:signer==='latest'?x.run.id:signer}})
  if(tool)x.w.turnItems.push({type:'command_execution',runId:'r1',status:'running'})
  x.tick();assert.equal(x.calls.length,allowed,signer+' tool='+tool)
 }
})

test('dispatch re-checks live origin and target after fetching projection',()=>{
 const fixture=fs.readFileSync('tests/worker.cjs','utf8').split('for(const fn of')[0]
 for(const who of ['source','target','quota','model'])for(const step of [1,2]){
  const {scenario,r11Worker,eff}=Function('require',fixture+';return {scenario,r11Worker,eff}')(require)
  const a=scenario()
  let providers=a.providers
  const next=structuredClone(providers)
  if(who==='quota')next[1].usageLimits.windows[0].usedPercent=100
  else if(who==='model')next[1].models=[]
  else next[who==='source'?0:1].auth={workspaceId:'outsider',email:'other@example.invalid',status:'authenticated'}
  let tick=0
  const worker=r11Worker({getShellSnapshot:()=>eff({threads:[a.s]}),getThreadProjection:()=>{if(tick===step)providers=next;return eff(a.w)}},
   {dispatch:item=>eff(a.calls.push(item))},{get getSettings(){return eff({r11Policy:JSON.stringify(a.policy)})}},{get getProviders(){return eff(providers)}})
  tick++;worker().next()
  if(step===2){assert.equal(a.calls[0].type,'run.interrupt');a.end();tick++;worker().next()}
  assert.equal(a.calls.length,step-1,who+' drift at step '+step)
 }
})
test('restart retains the originating principal or holds old unbound cuts',()=>{
 const slice=runtime.slice(runtime.indexOf('function r111Mark('),runtime.indexOf('function r114Receipt('))
 const handoff=[],details=new Map(),db={exec(){},prepare(sql){return {
   get:id=>({details:details.get(id)}),all:()=>handoff,
   run(id,phase,at,target,workers){if(sql.includes('r112_checkpoint'))details.set(id,at);else handoff.push({id,phase,at,target,workers})}
 }}}
 const {r111Mark,r111Hydrate}=Function('r111Journal','r11Cut','r113Chain',slice+';return {r111Mark,r111Hydrate}')(()=>db,new Map,()=>new Set(['run']))
 r111Mark('run','cut','b',[],{thread:{id:'t'},turnItems:[]},{ordinal:1,modelSelection:{model:'m'},providerInstanceId:'a'},'source-digest')
 handoff.push({id:'legacy',phase:'cut',at:Date.now(),workers:'[]'})
 const pending=new Map
 r111Hydrate(pending,new Set)
 assert.equal(pending.get('run').sourceKey,'source-digest')
 assert.equal(pending.get('legacy').sourceKey,null)
})
