// Verify the bundled closures when run by checks.py and source directly during development.
const fs=require('node:fs'),assert=require('node:assert/strict')
const R=require('react'),{JSDOM}=require('jsdom')
const dom=new JSDOM('<body><ul id="s"></ul><aside id="t"></aside></body>',{url:'http://localhost',pretendToBeVisual:true})
for(const k of ['window','document','localStorage','HTMLElement','Event'])global[k]=dom.window[k]
const {createRoot}=require('react-dom/client'),{flushSync}=require('react-dom'),h=R.createElement
const main=fs.existsSync('evidence')&&fs.readdirSync('evidence').find(f=>/^main-.+\.mjs$/.test(f))
const code=main?fs.readFileSync('evidence/'+main,'utf8'):['shelf','tree','view','preview'].map(n=>fs.existsSync('core/'+n+'.js')?fs.readFileSync('core/'+n+'.js','utf8'):'').join('\n')+';const t3WorkCSS="";'
const source=main?code.slice(code.indexOf('/* R12 ·'),code.indexOf('function J_e(e){')):code
const LX=t=>t.environmentId+':'+t.id,ma=(environmentId,threadId)=>({environmentId,threadId}),atoms=new Map()
const {state,inspect,Shelf,Tree,UI,group}=Function('Z','LX','Cv','r12Flags','ma','Bh','w','X',source+
 ';return {state:r12State,inspect:typeof r14Inspect==="function"?r14Inspect:null,Shelf:T3WorkShelf,Tree:typeof R14Tree==="function"?R14Tree:null,UI:useR12UI,group:t3WorkPartition}')(
 R,LX,t=>t.cue??'ready',{done:true,work:true},ma,{quietThreadAtom:ref=>ref},(ref,pick=x=>x)=>pick(atoms.get(ref.environmentId+':'+ref.threadId)??null),{get:ref=>atoms.get(ref.environmentId+':'+ref.threadId)})
const now=Date.UTC(2026,11,26),env='local',rid='r1'
const row=(id='p',status='completed')=>({environmentId:env,id,title:id,source:{id,status,latestRunId:rid,latestRunStartedAt:now-1800000,latestRunCompletedAt:status==='completed'?now:null},latestRun:{runId:rid,status}})
const ack={state:'acknowledged',observedByRunId:rid}
const hint={kind:'subagent',runId:rid,taskId:'n',childThreadId:'c',awaited:true}
const stub={...row(),pendingBackgroundTasks:[hint],runningSubagentCount:1}
const agent={id:'n',threadId:'p',origin:'app_owned',runId:rid,childThreadId:'c',startedAt:now-23000,completedAt:now-2000,updatedAt:now-1000,status:'completed',completionDelivery:ack,modelSelection:{model:'asked',options:[{id:'reasoningEffort',value:'high'}]},executedModel:'real',providerInstanceId:'antigravity_2',title:'独立核查'}
const detail=(x={},other={})=>({thread:{id:'p'},environmentId:env,runs:[{id:rid,threadId:'p',status:'completed'}],subagents:[{...agent,...x}],runtimeRequests:[],turnItems:[],...other})
const check=(x={},extra={},t=stub)=>inspect(t,detail(x,extra),now)
for(const runId of [rid,'previous']){
 const inactive=detail({runId,status:'idle',origin:'provider_native',parked:false,completionDelivery:null})
 assert.equal(state(row(),{},inactive),'done','idle provider is not waiting')
 assert.equal(inspect(row(),inactive,now).finished,0)
 assert.equal(state(row(),{},detail({runId,status:'idle',origin:'provider_native',parked:true,completionDelivery:null})),'waiting')
}
let passed=0
function test(name,fn){
 try{fn();passed++}catch(e){console.error('FAIL',name,e.message);process.exitCode=1}
}
const shelfEl=document.querySelector('#s'),app=createRoot(shelfEl)
let tasks=[],route,scope='all',selected,model
function TestApp(){
 const ui=UI(scope)
 model=group({pinnedThreads:[],activeThreads:tasks},ui,route,{}).r12
 return h(Shelf,{model,renderRow:t=>h('li',{key:LX(t)},t.title),navigate:t=>{selected=t.id}})
}
const render=()=>flushSync(()=>app.render(h(TestApp)))
const clickNext=()=>flushSync(()=>shelfEl.querySelector('[title="逐个处理"]').click())
test('B leaves the inbox; continue at C, wrap once, respect scope',()=>{
 const [a,b,c]=['a','b','c'].map(k=>row(k,'failed'))
 tasks=[a,b,c];route=LX(b);render();tasks=[a,c];render();clickNext();assert.equal(selected,'c')
 route=LX(c);render();tasks=[a];render();clickNext();assert.equal(selected,'a')
 route=LX(b);tasks=[a,b,c];render();scope='other';tasks=[a,c];render();clickNext();assert.equal(selected,'a')
 tasks=[];render();assert(!shelfEl.querySelector('[title="逐个处理"]'))
})
test('stale projected hint clears only with matching acknowledgement',()=>{
 assert.equal(state(stub),'waiting')
 assert.equal(state(stub,{},detail()),'done')
 assert.equal(state({...stub,blockedOnThreadWait:true},{},detail()),'waiting')
 assert.equal(state({...stub,runningSubagentCount:2},{},detail()),'waiting')
 assert.equal(state({...stub,source:{...stub.source,runningSubagentCount:1}},{},detail()),'waiting')
 assert.equal(state({...stub,hasPendingApprovals:true},{},detail()),'approval')
 assert.equal(state({...stub,pendingBackgroundTasks:[hint,{kind:'command'}]},{},detail()),'waiting')
})
if(!inspect){flushSync(()=>app.unmount());dom.window.close();process.exit(1)}
test('load only conflicting completed shell, detach stale projection on refresh',()=>{
 tasks=[stub];route=LX(stub);render();assert.equal(model.byKey.get(route).state,'waiting')
 atoms.set('local:p',{environmentId:'elsewhere',projection:detail()});render();assert.equal(model.byKey.get(route).state,'waiting')
 atoms.set('local:p',{environmentId:env,projection:detail()});render();assert.equal(model.byKey.get(route).state,'done')
 atoms.delete('local:p');render();assert.equal(model.byKey.get(route).state,'waiting')
})
test('later rows use cached exact receipts without extra subscriptions',()=>{
 const items=Array.from({length:7},(_,i)=>({...stub,id:'task'+i}))
 tasks=items;route=null
 const last=items.at(-1),id=last.id,ref=LX(last)
 atoms.set(ref,{environmentId:env,projection:detail({threadId:id},{thread:{id},runs:[{id:rid,threadId:id,status:'completed'}]})})
 render()
 assert.equal(model.probes.length,4)
 assert.equal(model.byKey.get(ref).state,'done')
 atoms.delete(ref);render()
 assert.equal(model.byKey.get(ref).state,'waiting')
})
test('task, parent, environment and run all bind receipt',()=>{
 for(const x of [{id:'other'},{threadId:'other'},{runId:'old'},{childThreadId:'elsewhere'},{completionDelivery:{...ack,observedByRunId:'old'}},{completionDelivery:null},{completionDelivery:{state:'disposed'}},{status:'running'}])assert.equal(state(stub,{},detail(x)),'waiting',JSON.stringify(x))
 for(const x of [{environmentId:'other'},{thread:{id:'elsewhere'}},{runs:[{id:'other'}]},{runs:[]},{runs:[{id:rid,status:'running'}]},{runtimeRequests:[{status:'pending'}]},{turnItems:[{runId:rid,type:'command_execution',status:'running'}]}])assert.equal(state(stub,{},detail({},x)),'waiting',JSON.stringify(x))
 assert.equal(inspect(stub,detail({},{environmentId:'other'}),now).verified,false)
 assert.equal(state({...stub,pendingBackgroundTasks:[{...hint,taskId:null}]},{},detail()),'waiting')
 assert.equal(state({...stub,pendingBackgroundTasks:[{...hint,runId:null}]},{},detail()),'waiting')
})
test('delivery is independent of execution',()=>{
 for(const stage of ['pending','claimed','delivered']){
  const x=check({completionDelivery:{state:stage}})
  assert.equal(x.finished,1);assert.equal(x.acknowledged,0);assert.equal(x.waiting,true);assert.equal(x.ackPending,true)
 }
 const x=check();assert.equal(x.waiting,false);assert.equal(x.ackPending,false);assert.equal(x.acknowledged,1);assert.equal(x.verified,true)
})
test('cancellation wins over late duplicate completion',()=>{
 const stop={...agent,cancelledRunId:'c1',status:'cancelled',completionDelivery:{state:'disposed'}}
 for(const agents of [[stop,agent],[agent,stop],[{...agent,cancelledRunId:'c1'}]]){
  const out=check({},{subagents:agents})
  assert.equal(out.acknowledged,0);assert.equal(out.nodes.length,1);assert.equal(out.nodes[0].status,'cancelled')
 }
 assert.equal(check({},{subagents:[agent,{...agent}]}).acknowledged,1)
})
test('explicit restart lineage permits receipt, account identity alone cannot',()=>{
 const t={...stub,pendingBackgroundTasks:[{...hint,runId:'r0'}]}
 const d=detail({runId:'r0'},{runs:[{id:'r0',threadId:'p',status:'interrupted'},{id:rid,threadId:'p',status:'completed'}]})
 assert.equal(state(t,{},d),'waiting')
 d.runs[1].restartContinuationOfRunId='r0';assert.equal(state(t,{},d),'done')
 d.runs[1].restartContinuationOfRunId='other';assert.equal(state(t,{},d),'waiting')
})
test('prior run cannot sign for a future dispatch; explicit non-human wake binds original node',()=>{
 const runs=[{id:'r0',threadId:'p',status:'completed'},{id:rid,threadId:'p',status:'completed',manualContinuationOfRunId:'r0'}]
 const invalid=detail({completionDelivery:{...ack,observedByRunId:'r0'}},{runs})
 assert.equal(state(stub,{},invalid),'waiting')
 const t={...stub,pendingBackgroundTasks:[{...hint,runId:'r0'}]}
 const note={runId:rid,threadId:'p',delegatedCompletion:{parentRunId:'r0',taskIds:['n']}}
 const wake=detail({runId:'r0'},{messages:[note]})
 assert.equal(state(t,{},wake),'done')
 note.createdBy='user';assert.equal(state(t,{},wake),'waiting')
})
test('unknown and contradictory receipts never disappear into completed',()=>{
 assert.equal(check({},{subagents:[agent,{...agent,completionDelivery:{state:'pending'}}]}).waiting,true)
 assert.equal(state(stub,{},detail({origin:'provider_native'})),'waiting')
 assert.equal(state(stub,{},detail({},{turnItems:[{type:'subagent',status:'running',subagentId:'n',runId:rid}]})),'waiting')
})
test('branch order follows explicit native hierarchy despite chronological interleaving',()=>{
 const second={...agent,id:'n2',parentNodeId:'parent-tool'},third={...agent,id:'n3'}
 const batch=check({},{nodes:[{id:'parent-tool',parentNodeId:'n'}],subagents:[second,agent,third]})
 assert.deepEqual(batch.nodes.map(x=>[x.id,x.depth]),[['n',0],['n2',1],['n3',0]])
})
test('opening a running command does not move it to waiting for agent receipts',()=>{
 const t=row('p','running')
 const d=detail({},{subagents:[],runs:[{id:rid,status:'running'}],turnItems:[{type:'command_execution',runId:rid,status:'running'}]})
 assert.equal(state(t,{},d),'running')
})
test('online silence thresholds and normal blocking operations',()=>{
 const base={...row('p','running'),online:true},q=now-900000
 const full=detail({},{subagents:[],runs:[{id:rid,status:'running'}]})
 const diag=(t={},d=full)=>inspect({...base,...t},d,now)
 assert.equal(diag({updatedAt:q}).stalled,true);assert.equal(diag({updatedAt:q+1}).stalled,false)
 assert.equal(diag({updatedAt:now-300000}).quiet,true);assert.equal(diag({updatedAt:now-299999}).quiet,false)
 for(const extra of [{online:false},{hidden:true},{sleeping:true},{resourceWait:true},{hasPendingApprovals:true},{blockedOnThreadWait:true},{handoff:{state:'switching'}},{limitRecovery:{runId:rid}},{pendingBackgroundTasks:[{kind:'command'}]}])assert.equal(diag({updatedAt:q,...extra}).stalled,false,JSON.stringify(extra))
 assert.equal(diag({updatedAt:q},{...full,turnItems:[{type:'command_execution',runId:rid,status:'running'}]}).stalled,false)
 assert.equal(diag({updatedAt:q},{...full,turnItems:[{type:'assistant_message',runId:rid,updatedAt:now-100}]}).stalled,false)
 assert.equal(diag({updatedAt:q},{...full,turnItems:[{type:'assistant_message',runId:'old',updatedAt:now-100}]}).stalled,true)
})
const panel=document.querySelector('#t'),tree=createRoot(panel)
test('render hierarchy, exact remote jump, no old result text',()=>{
 let jump
 const d=detail({childThreadId:null,remoteChild:{environmentId:'remote',threadId:'c'},result:'never-render-raw-result'},{subagents:[{...agent,childThreadId:null,remoteChild:{environmentId:'remote',threadId:'c'},result:'never-render-raw-result'},{...agent,id:'n2',parentNodeId:'n',childThreadId:'c2',title:'下级'}]})
 const draw=()=>flushSync(()=>tree.render(h(Tree,{row:row(),detail:d,now,open:(...x)=>{jump=x}})))
 draw();assert.match(panel.textContent,/独立核查/);assert.match(panel.textContent,/下级/);assert.match(panel.textContent,/real/);assert.match(panel.textContent,/asked/);assert.doesNotMatch(panel.textContent,/never-render/)
 const b=panel.querySelector('button[data-r14-open]');assert(b);flushSync(()=>b.click());assert.deepEqual(jump,['remote','c'])
 d.thread.id='other';draw();assert.doesNotMatch(panel.textContent,/独立核查/)
})
test('explicit child drill-down shows run-scoped metadata and confirmed skill events',()=>{
 const ref='local:c',child={thread:{id:'c'},runs:[{id:'cr',threadId:'c',delegatedTaskId:'n',startedAt:now,requestedAt:now-2500}],
  turnItems:[{type:'dynamic_tool',threadId:'c',runId:'cr',status:'completed',toolName:'skill',input:{name:'test-driven-development'}},
   {type:'dynamic_tool',threadId:'c',runId:'other',status:'completed',toolName:'skill',input:{name:'irrelevant'}},
   {type:'dynamic_tool',threadId:'c',runId:'cr',status:'failed',toolName:'skill',input:{name:'never-used'}}]}
 atoms.set(ref,{environmentId:env,projection:child})
 const draw=()=>flushSync(()=>tree.render(h(Tree,{row:row(),detail:detail(),now,open:()=>{}})))
 draw();assert.doesNotMatch(panel.textContent,/test-driven-development/)
 flushSync(()=>panel.querySelector('button[aria-expanded=false]').click());assert.match(panel.textContent,/test-driven-development/)
 assert.doesNotMatch(panel.textContent,/irrelevant|never-used/);assert.match(panel.textContent,/2 次，失败 1 次/)
 child.runs[0].delegatedTaskId='other';draw();assert.doesNotMatch(panel.textContent,/test-driven-development/)
})
flushSync(()=>{app.unmount();tree.unmount()});dom.window.close()
if(!process.exitCode)console.log('PASS R14.1 tree '+passed+' groups, exact receipts, stale shell, continuation, cancellation, remote jump, diagnostics and stable next')
