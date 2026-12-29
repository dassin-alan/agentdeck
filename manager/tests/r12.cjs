const fs=require('node:fs'),assert=require('node:assert/strict')
const src=stem=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(k=>k.startsWith(stem+'-')),'utf8')
const main=src('main'),panel=src('SettingsPanels')
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)}
const flags=main.slice(0,main.indexOf('r12Runtime.loaded.add('))+'r12Runtime.loaded.add("main");'
const shelf=slice(main,'/* R12 ·','function J_e(e){')
const about=slice(panel,'const r12Inventory=','function us(){')
const LX=t=>t.environmentId+':'+t.id
const cv=t=>t.cue??'ready'
const dom=new (require('jsdom').JSDOM)('<body><ul></ul><section></section></body>',{url:'http://localhost/',pretendToBeVisual:true})
for(const k of ['window','document','localStorage','HTMLElement','Event'])global[k]=dom.window[k]
const R=require('react'),{createRoot}=require('react-dom/client'),{flushSync}=require('react-dom'),h=R.createElement
const {state,group,key,menu,action,read,View,UI,Center,opts,registry,config}=Function('Z','Zn','LX','Cv','fetch',flags+shelf+about+';return {state:r12State,group:t3WorkPartition,key:r12Key,menu:r12Menu,action:r12Action,read:r12Read,View:T3WorkShelf,UI:useR12UI,Center:R12Manager,opts:r12Options,registry:r12Inventory,config:r12Flags}')(R,R,LX,cv,async()=>({ok:true,text:async()=>''}))
const now=Date.now()
const mk=(id,status='completed',t=now,over={})=>({id:String(id),environmentId:'env',title:'合成任务 '+id,projectId:'p',providerInstanceId:'antigravity_2',source:{latestRunId:'r'+id,latestRunCompletedAt:t,status},latestRun:{runId:'r'+id,status,startedAt:t-1000,completedAt:t},...over})
const a=mk(1),b=mk(2,'running'),pending=mk(3,'waiting'),idle=mk(4,'idle'),draft={id:'draft',environmentId:'env'},approval=mk(5,'running',now,{hasPendingApprovals:true})
const cases=[
 [a,'done'],[idle,null],[draft,null],[pending,'waiting'],[b,'running'],[approval,'approval'],
 [mk(1,'completed',null),null],[{...a,source:{status:'completed',latestRunId:'x'}},null],
 [{...a,source:{...a.source,status:'idle'}},null],[{...a,source:{...a.source,latestRunQuiet:true}},null],
 [{...a,source:{...a.source,activeRunId:'new'}},'running'],[{...a,source:{...a.source,latestRunStopRequested:true}},'stopped'],
 [{...a,latestUserMessageAt:now+1000},null],[{...a,blockedOnThreadWait:true},'waiting'],
 [{...a,pendingBackgroundTasks:[{kind:'command'}]},'waiting'],[{...a,pendingBackgroundTasks:[{needsUserAction:true}]},'input'],
 [{...a,pendingSubagentRequest:'approval'},'approval'],[{...a,pendingSubagentRequest:'user_input'},'input'],
 [{...a,runningSubagentCount:2},'waiting'],[{...a,limitRecovery:{runId:'r1'}},'limit'],
 [{...a,handoff:{status:'switching'}},'handoff'],[{...a,source:{...a.source,pendingRuntimeRequest:{kind:'auth_refresh'}}},'login'],
 [{...a,hasActionableProposedPlan:true},'input'],[{...a,hasPendingUserInput:true},'input'],
 [mk(7,'queued'),'queued'],[mk(8,'preparing'),'preparing'],[mk(9,'failed'),'failed'],
 [mk(8,'cancelled'),'stopped'],[mk(11,'rolled_back'),'stopped'],[mk(12,'interrupted'),'stopped'],
 [mk(9,'failed',now,{runtime:{lastErrorClass:'usage_limit'}}),'limit'],
 [{...a,projectId:null},'done'],[{...a,lastVisitedAt:now+5,updatedAt:now+55},'done'],
 [{...a,source:{...a.source,status:'failed'},runningSubagentCount:1},'failed'],
 [{...a,source:{...a.source,status:'interrupted'},pendingBackgroundTasks:[{kind:'subagent'}]},'stopped'],
 [{...a,pendingBackgroundTasks:[{kind:'command',status:'completed'}]},'done'],
 [{...a,pendingBackgroundTasks:[{kind:'subagent',status:'completed',awaited:true}]},'waiting'],
 [{...a,source:{...a.source,latestRunId:'different'}},null],
 [{...a,handoff:{state:'pending'}},'handoff'],[{...a,handoff:{state:'departing'}},'handoff'],
 [{...a,handoff:{state:'failed'}},'failed'],[{...a,source:{...a.source,handoffBlocked:true}},'done'],
 [{...a,source:{...a.source,latestRunCompletedAt:undefined}},null],
 [{...a,source:{...a.source,status:'idle'},latestRun:{...a.latestRun,status:'completed'}},null]]
// Effect DateTime.Utc serializes to ISO, but Date.parse sees its diagnostic string.
const utc=epochMilliseconds=>({epochMilliseconds,toString(){return 'DateTime.Utc('+new Date(epochMilliseconds).toISOString()+')'}})
const timed=(end,extra={})=>({...a,source:{...a.source,latestRunCompletedAt:end,...extra}})
cases.push([timed(utc(now)),'done'],[timed(utc(now),{latestRunStartedAt:utc(now+1)}),null],
 [timed(utc(now),{latestRunRequestedAt:utc(now+1)}),null],[timed({epochMilliseconds:NaN}),null],
 [timed({epochMilliseconds:Infinity}),null],[timed(new Date(now).toISOString()),'done'],
 [timed(utc(now),{status:'idle'}),null],[timed(utc(now),{activeRunId:'next'}),'running'])
cases.push([{...a,limitRecovery:{runId:'r1',autoResume:true}},'reset'],[{...a,limitRecovery:{runId:'r1',autoResume:false}},'limit'],
 [{...a,limitRecovery:{runId:'old',autoResume:true}},'done'],[{...a,source:{...a.source,hasPendingUserInput:true},hasPendingApprovals:true},'approval'])
for(const [t,want] of cases)assert.equal(state(t),want,JSON.stringify(t))
const ctx={labels:new Map([['env:p','示例项目']])}
const all=Array.from({length:32},(_,i)=>mk(20+i,'completed',now-i*1000-900))
const list={pinnedThreads:[a],activeThreads:[a,b,pending,idle,draft,approval,...all],snoozedThreads:[mk(53)],settledThreads:[mk(52)]}
const project=(view={},q='',route=null)=>group(list,{prefs:read(),view,query:q,project:null,limit:3},route,ctx)
const mixed=group({...list,pinnedThreads:[],activeThreads:[timed(utc(now)),mk(8,'completed',now+1)]},{prefs:{},view:{},query:'',project:null,limit:3},null,ctx)
assert.deepEqual(mixed.r12.done.map(i=>i.end),[now+1,now])
assert.equal(mixed.activeThreads.length,0)
const batchRows=all.map((x,i)=>({...x,modelSelection:{model:i%2?'m1':'m2'},providerInstanceId:i%2?'antigravity_2':'antigravity_3'}))
const runFilter=extra=>group({...list,pinnedThreads:[],activeThreads:batchRows},{prefs:{},view:{},limit:3,query:'示例',project:null,now,...extra},LX(batchRows.at(-1)),ctx)
const scoped=runFilter({account:'A1',model:'m1',sort:'old'})
assert.equal(scoped.r12.sections.at(-1).rows.length,16);assert.equal(scoped.r12.sections.at(-1).items[0].t,batchRows.at(-1))
assert.equal(runFilter({model:'m1',account:'A2'}).r12.sections.at(-1).rows.length,0)
assert.equal(runFilter({starOnly:true}).activeThreads.length,0)
assert.equal(runFilter({}).r12.sections.at(-1).page.length,3)
assert.equal(runFilter({}).r12.sections.at(-1).items.length,4)
let g=project()
assert.deepEqual(g.activeThreads,[idle,draft]);assert.equal(g.pinnedThreads.length,0)
assert.equal(g.r12.done.length,33);assert.equal(g.r12.done[0].t,a);assert.equal(g.r12.sections[0].rows[0].t,approval)
assert.equal(g.r12.visible.length,6);assert.equal(new Set(g.workingThreads.map(LX)).size,g.workingThreads.length)
assert.equal(project({doneMore:20}).r12.visible.length,26)
assert.equal(project({done:false}).r12.visible.length,3)
assert.equal(project({},'示例项目').r12.sections.at(-1).rows.length,33)
assert.equal(project({},'a1').r12.sections.at(-1).rows.length,33)
assert.equal(group({pinnedThreads:[],activeThreads:[{...a,providerInstanceId:'antigravity_3'}]},{prefs:{},view:{},query:'a2',project:null,limit:3},null,ctx).r12.sections[1].rows.length,1)
assert.equal(project({},'任务 37').r12.sections.at(-1).rows.length,1)
assert(project({},'',LX(all.at(-1))).r12.visible.includes(all.at(-1)))
assert.equal(project().snoozedThreads,list.snoozedThreads);assert.equal(project().settledThreads,list.settledThreads)
const overlap=group({...list,snoozedThreads:[mk(50),mk(50)],settledThreads:[a,mk(50)]},{prefs:{},view:{doneMore:60},query:'',project:null,limit:3},null,ctx)
const keys=[...overlap.r12.visible,...overlap.activeThreads,...overlap.pinnedThreads,...overlap.snoozedThreads,...overlap.settledThreads].map(LX)
assert.equal(new Set(keys).size,keys.length)
assert(!overlap.r12.byKey.has(LX(a))&&!overlap.r12.byKey.has(LX(mk(50))))
for(const m of [project(),project({doneMore:20},'',LX(all.at(-1))),project({},'任务 24')]){
 assert.deepEqual(m.r12.visible,m.r12.sections.flatMap(s=>s.items.map(i=>i.t)))
 assert.equal(new Set(m.r12.visible.map(LX)).size,m.r12.visible.length)
}
assert(menu(a,[],g.r12).some(x=>x.id==='r12-follow'))
action([a],'r12-star');assert.equal(project({},'★').r12.sections.at(-1).rows.length,1)
action([a],'r12-read');assert.equal(project().r12.done[0].unread,false)
action([a],'r12-follow');assert.equal(project().r12.done.length,32)
const next={...a,source:{...a.source,latestRunId:'next'},latestRun:{...a.latestRun,runId:'next'}}
assert.equal(state(next,read().marks?.[key(next)]),'done')
assert(!read().marks?.[key(next)])
action([a],'r12-done');assert.equal(project().r12.done.length,33)
const stopped=mk(77,'cancelled');action([stopped],'r12-manual');assert.equal(state(stopped,read().marks[key(stopped)]),'done')
config.done=false;assert.equal(project().pinnedThreads[0],a);config.done=true
const ul=document.querySelector('ul'),area=document.querySelector('section'),app=createRoot(ul),settings=createRoot(area)
let archiveCalls=0,allowed=true,failAt=-1,afterCommit=false,activeUI,activeModel
const ma=(environmentId,threadId)=>({environmentId,threadId}),Kf=e=>e.environmentId+':'+e.threadId
const nativeArchive=Function('ge','yn','W','ma','Di','return ({'+slice(main,'confirmArchive:message=>Di()', '},"t3ws"')+'})')(
 (env,rule)=>allowed&&env==='env'&&rule==='write','write',async(ref,opts)=>{
  archiveCalls++;assert.equal(ref.environmentId,'env');assert(ref.threadId)
  if(failAt===archiveCalls){if(afterCommit)opts.onArchived();return {_tag:'Failure'}}
  opts.onArchived();return {_tag:'Success'}
 },ma,()=>({dialogs:{confirm:msg=>window.confirm(msg)}}))
const menuClick=Function('b','e','l','Yi','r12model','r12Action',slice(main,'if(b._tag!=="Failure"&&typeof b.value==="string"&&b.value.startsWith("r12-"))','if(b._tag!==`Failure`&&b.value!==null'))
const order=Function('localWorkGrouped','G','M','ne','N','ee','W','o1e','return '+slice(main,'localWorkGrouped?[...G',',ie=new Map'))
assert(main.includes('function LX(e){return Kf(ma(e.environmentId,e.id))}'))
assert(main.includes('let i=Kf(ma(t.environmentId,t.id))')&&main.includes('r12model.byKey.get(i)'))
assert(main.includes('G=localWorkGrouped?j.r12.visible:baseWorking')&&main.includes('orderedThreadKeys:re.map(LX)'))
assert(main.includes('T3WorkShelf,{model:r12model,renderRow:t,')&&main.includes('if(t3grouped)a.unshift('))
assert(main.includes('t3grouped&&(e.section==="working"||e.marker==="working-header")'))
for(const folders of [null,[{threads:g.activeThreads}]]){
 const nav=order(true,g.r12.visible,g.pinnedThreads,folders,g.activeThreads,list.snoozedThreads,list.settledThreads,e=>e.threads)
 assert.deepEqual(nav.map(LX),[...g.r12.visible,idle,draft,mk(53),mk(52)].map(LX))
}
function App(){
 const ui=UI('test'),model=group(list,ui,null,ctx).r12
 activeUI=ui;activeModel=model
 return h(View,{model,renderRow:(t)=>h('li',{key:LX(t),'data-row':t.id},t.title),...nativeArchive})
}
const click=e=>flushSync(()=>e.click())
flushSync(()=>{app.render(h(App));settings.render(h(Center))})
const get=()=>ul.querySelector('[data-testid="sidebar-completed-header"]')
assert.equal(ul.querySelectorAll('.t3ws-shelf').length,3)
assert.equal(ul.firstElementChild.nextElementSibling.querySelector('button').textContent.startsWith('待处理'),true)
assert.equal(get().querySelectorAll('[data-row]').length,3)
click(get().querySelector('.r12-more button'));assert.equal(get().querySelectorAll('[data-row]').length,23)
click(get().querySelector('.t3ws-trigger'));assert.equal(get().querySelectorAll('[data-row]').length,0)
click(get().querySelector('.r12-filter'));assert.equal(get().querySelectorAll('input[type=checkbox]').length,0);click(get().querySelector('.r13-picks button'));assert.equal(get().querySelectorAll('input[type=checkbox]').length,23)
click(get().querySelector('input[type=checkbox]'))
const fav=Array.from(get().querySelectorAll('button')).find(b=>b.textContent==='★ 收藏')
click(fav);assert.equal(get().querySelectorAll('input[type=checkbox]').length,1)
click(fav);assert.equal(get().querySelectorAll('input[type=checkbox]:checked').length,1)
click(get().querySelectorAll('input[type=checkbox]')[1]);click(fav);click(fav)
assert.equal(get().querySelectorAll('input[type=checkbox]:checked').length,1)
window.confirm=()=>false
click(Array.from(get().querySelectorAll('button')).find(b=>b.textContent==='归档…'));assert.equal(archiveCalls,0)
const previewSelect=area.querySelector('select[aria-label="结果预览"]')
assert.equal(previewSelect.value,'400')
for(const value of ['keyboard','off','1000','700','400']){
 previewSelect.value=value
 flushSync(()=>previewSelect.dispatchEvent(new window.Event('change',{bubbles:true})))
 assert.equal(localStorage.getItem("t3.r1431.preview"),value)
}
const build=JSON.parse(fs.readFileSync('build_v2.json'))
const toggleKeys=['work','done','stats','prism','quota','refresh',...(build.plugins.tasks?['tasks']:[])]
assert.equal(area.querySelectorAll('.r143-settings [role=switch]').length,10)
assert.equal(area.querySelectorAll('.r143-settings [role=switch][aria-label="自动交接反馈"]').length,1)
assert.equal(area.querySelectorAll('.r12-center .line [role=switch]').length,toggleKeys.length)
assert.equal(area.querySelectorAll('[role=switch]').length,toggleKeys.length+10)
assert.deepEqual(Object.keys(opts()),toggleKeys)
assert.equal(registry.length,new Set(registry.map(p=>p.id)).size)
assert.deepEqual(Object.fromEntries(registry.map(p=>[p.id,p.rev])),build.plugins)
assert(area.textContent.includes(build.release.split('-')[1]))
click(area.querySelector('[aria-label="推理滑杆"]'));assert.equal(opts().prism,false);assert(config.prism)
assert(area.textContent.includes('等待重启'))
const button=label=>Array.from(get().querySelectorAll('button')).find(b=>b.textContent===label)
const tick=()=>new Promise(resolve=>setImmediate(resolve))
async function integration(){
 await tick()
 let dest=null
 const choose=value=>flushSync(()=>menuClick({_tag:'Success',value},ma('env',a.id),a,ref=>dest=ref,activeModel,action))
 choose('r12-open');assert.equal(Kf(dest),LX(a));assert.equal(activeModel.byKey.get(LX(a)).state,'done')
 choose('r12-project');assert.equal(activeUI.project,'env:p');assert.equal(activeUI.view.done,true)
 click(button('清空'));assert.equal(activeUI.project,null)
 choose('r12-project');const input=get().querySelector('input[type=search]')
 flushSync(()=>input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})))
 assert(!activeUI.multi)
 assert(!activeUI.tools&&!activeUI.query&&activeUI.project==='env:p');click(button('清空'))
 click(get().querySelector('.r12-filter'));assert(!button('归档…'));click(button('多选'))
 let alerts=[];window.alert=msg=>alerts.push(msg);window.confirm=()=>true
 const batch=async()=>{click(button('选中本页'));click(button('归档…'));await tick();await tick()}
 allowed=false;await batch();assert.equal(archiveCalls,0);assert.match(alerts.pop(),/确认归档 0/)
 allowed=true;failAt=2;await batch();assert.equal(archiveCalls,2);assert.match(alerts.pop(),/确认归档 1/)
 failAt=3;afterCommit=true;await batch();assert.equal(archiveCalls,3);assert.match(alerts.pop(),/确认归档 1/)
 failAt=-1;window.confirm=()=>{a.source.latestRunId='r-new';flushSync(()=>app.render(h(App)));return true}
 await batch();assert.equal(archiveCalls,25);assert.match(get().textContent,/确认归档 22 条，跳过 1/)
 a.source.latestRunId='r1';flushSync(()=>app.render(h(App)));window.confirm=()=>true
 await batch();assert.equal(archiveCalls,48);assert.deepEqual(alerts,[])
 click(button('选中本页'));click(button('待跟进'));await tick()
 assert.equal(activeModel.done.length,10)
 const pendingArea=ul.querySelector('.r13-pending')
 click(pendingArea.querySelector('.r13-follow button'))
 const boxes=pendingArea.querySelectorAll('input[type=checkbox]');assert.equal(boxes.length,2)
 for(const box of boxes)click(box)
 click(pendingArea.querySelector('.r13-follow button:last-child'));await tick()
 assert.equal(activeModel.done.length,12)
 click(get().querySelector('.t3ws-trigger'))
 flushSync(()=>app.unmount())
 const fresh=createRoot(ul);flushSync(()=>fresh.render(h(App)))
 assert.equal(activeUI.view.done,false);assert.equal(activeUI.view.doneMore,20)
 for(const sw of area.querySelectorAll('.r12-center .line [role=switch][aria-checked=true]'))click(sw)
 const boot=storage=>Function('Z','LX','Cv','globalThis','localStorage',flags+shelf+';return {group:t3WorkPartition,config:r12Flags}')(R,LX,cv,{},storage)
 const restart=boot(localStorage)
 assert.deepEqual(Object.values(restart.config),Array(toggleKeys.length).fill(false))
 assert.equal(restart.group(list,activeUI,null,ctx).r12.sections.length,0)
 assert(Object.values(boot({getItem(){throw Error()}}).config).every(Boolean))
 assert(src('ChatView').includes('if(!r12Flags.prism)return Z.createElement(qK,props)'))
 assert(src('ChatView').includes('if(!r12Flags.quota&&height!==790)return null;'))
 assert(src('usagePagePreferences').includes('if(!r12Flags.stats)return props.nativeContext'))
 assert(src('usagePagePreferences').includes('r12Flags.refresh?refresh:null'))
 flushSync(()=>{fresh.unmount();settings.unmount()});dom.window.close()
 console.log('PASS '+cases.length+' state cases, projection, navigation, scoped menu, archive success/denial/drift/partial, paging, search, reload, React DOM and registry')
}
integration().catch(e=>{console.error(e);process.exit(1)})
