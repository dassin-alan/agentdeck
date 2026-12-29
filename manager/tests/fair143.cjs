// R14.3 offline unit & adversarial tests: 18 subagent fair-rotation + 24 task-center consistency tests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test')
const {JSDOM}=require('jsdom')
const dom=new JSDOM('<body><ul id="shelf"></ul><div id="board"></div></body>',{url:'http://localhost/',pretendToBeVisual:true})
for(const k of ['window','document','localStorage','HTMLElement','Event','CustomEvent','KeyboardEvent'])global[k]=dom.window[k]
const R=require('react'),T6=require('react-dom'),{createRoot}=require('react-dom/client'),{flushSync}=T6,h=R.createElement

// Load from evidence/main-*.mjs when run from manager/tests (cwd has evidence/), or fall back to local core files.
const mainFile=fs.existsSync('evidence')&&fs.readdirSync('evidence').find(f=>/^main-.+\.mjs$/.test(f))
function readCore(name){
 for(const dir of [__dirname,path.join(__dirname,'../core'),path.join(__dirname,'../../manager/core')]){
  const p=path.join(dir,name+'.js')
  if(fs.existsSync(p))return fs.readFileSync(p,'utf8')
 }
 throw new Error('Missing core file: '+name+'.js')
}
let code
if(mainFile){
 const main=fs.readFileSync(path.join('evidence',mainFile),'utf8')
 const a=main.indexOf('/* R12 ·'),b=main.indexOf('function J_e(e){',a)
 assert(a>=0&&b>a,'main bundle missing R12..J_e slice')
 code=main.slice(a,b)
}else{
 code=['shelf','tree','view','preview','tasks'].map(readCore).join('\n')+'\nconst t3WorkCSS="",r14CSS="",r14HasTree=true;\n'
}

const LX=t=>t.environmentId+':'+t.id
const ma=(environmentId,threadId)=>({environmentId,threadId})
const atoms=new Map()
let detailMap=new Map(),useDetailReads=0
const Bh={quietThreadAtom:ref=>ref}
const X={get:ref=>atoms.get(ref.environmentId+':'+ref.threadId)}
const w=(ref,pick=x=>x)=>{
 useDetailReads++
 const key=ref.environmentId+':'+ref.threadId
 const val=atoms.has(key)?atoms.get(key):detailMap.get(key)??null
 return pick(val)
}
// Minimal faithful vg() mimicking native shell partition (excludes settled, snoozed, archived, deleted, subagent children).
function vg({threads=[],now,delegatedUnderParent}){
 const nowMs=Date.parse(now)||Date.now(),pinnedThreads=[],activeThreads=[]
 for(const t of threads){
  const s=t.source??{}
  if(t.archivedAt||s.archivedAt||t.deletedAt||s.deletedAt||s.movedTo||t.handoff?.state==='departed')continue
  if(t.settledOverride==='settled'||t.settledAt&&t.settledOverride!=='unsettled')continue
  if(t.snoozedUntil&&Date.parse(t.snoozedUntil)>nowMs||typeof t.snoozedUntil==='number'&&t.snoozedUntil>nowMs)continue
  if(t.lineage?.relationshipToParent==='subagent'||delegatedUnderParent?.has(t.environmentId+'\u0000'+t.id))continue
  if(t.pinnedAt)pinnedThreads.push(t);else activeThreads.push(t)
 }
 return {pinnedThreads,activeThreads,snoozedThreads:[],settledThreads:[]}
}

let dateCalls=0
const r12Flags={work:true,done:true,tasks:true,stats:false}
const api=Function('Z','T6','LX','Cv','r12Flags','ma','Bh','w','X','vg','__countDate',
 code.replace('function r12Date(ms,now){','function r12Date(ms,now){__countDate();')+
 `;return {
  r12State,r12Key,r12Date,t3WorkPartition,useR12UI,T3WorkShelf,
  r14TaskKey,r14Wait,r14Inspect,R14ReceiptProbe,
  r14ProbeResolved:typeof r14ProbeResolved==='function'?r14ProbeResolved:null,
  r14SelectProbes:typeof r14SelectProbes==='function'?r14SelectProbes:null,
  r14Paused:typeof r14Paused==='function'?r14Paused:null,
  r14Source,r14Rows,r14Tab,r14Matches,r14Safe,R14Tasks,r14Tabs,
  r14Current:typeof r14Current==='function'?r14Current:null,
  r14IsNoProject:typeof r14IsNoProject==='function'?r14IsNoProject:null,
  r14Summarize:typeof r14Summarize==='function'?r14Summarize:null,
  r142Parents:typeof r142Parents==='function'?r142Parents:null
 }`
)(R,T6,LX,t=>t.cue??'ready',r12Flags,ma,Bh,w,X,vg,()=>{dateCalls++})

const NOW=Date.UTC(2026,11,26,12,0,0)
function mkStub(id,{env='local',rid='r1',updatedAt=NOW-1000,taskId='tk-'+id,child='ch-'+id,projectId='p1',extra={}}={}){
 const hint={kind:'subagent',runId:rid,taskId,childThreadId:child,awaited:true}
 return {
  environmentId:env,id,title:'Task '+id,projectId,providerInstanceId:'antigravity_2',updatedAt,
  source:{id,status:'completed',latestRunId:rid,latestRunStartedAt:NOW-60000,latestRunCompletedAt:NOW-2000,updatedAt},
  latestRun:{runId:rid,status:'completed',startedAt:NOW-60000,completedAt:NOW-2000},
  pendingBackgroundTasks:[hint],runningSubagentCount:1,...extra
 }
}
function mkAckDetail(t,{env=t.environmentId,rid=t.source.latestRunId,status='completed',delivery={state:'acknowledged',observedByRunId:rid},origin='app_owned',extraSub={},extra={}}={}){
 const hint=t.pendingBackgroundTasks[0]
 return {
  environmentId:env,
  projection:{
   thread:{id:t.id},environmentId:env,
   runs:[{id:rid,threadId:t.id,status:'completed'}],
   subagents:[{
    id:hint.taskId,threadId:t.id,origin,runId:rid,childThreadId:hint.childThreadId,
    startedAt:NOW-20000,completedAt:NOW-3000,updatedAt:NOW-2500,status,
    completionDelivery:delivery,providerInstanceId:'antigravity_2',title:'worker',...extraSub
   }],
   runtimeRequests:[],turnItems:[],...extra
  }
 }
}

function setHidden(v){
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>v})
 document.dispatchEvent(new Event('visibilitychange'))
}
function setOnline(v){
 Object.defineProperty(window.navigator,'onLine',{configurable:true,get:()=>v})
 window.dispatchEvent(new Event(v?'online':'offline'))
}

function mountShelf(probeMs=30){
 const el=document.querySelector('#shelf')
 const root=createRoot(el)
 let list={pinnedThreads:[],activeThreads:[],snoozedThreads:[],settledThreads:[]}
 const turns=new Map()
 let route=null,scope='s1',ctx={},latestModel=null,latestUI=null,renders=0
 function Harness(){
  renders++
  const ui=api.useR12UI(scope)
  if(probeMs!=null)ui.probeMs=probeMs
  const out=api.t3WorkPartition(list,ui,route,ctx)
  latestUI=ui;latestModel=out.r12
  R.useLayoutEffect(()=>{if(!turns.has(ui.probeState.turn))turns.set(ui.probeState.turn,out.r12.probes.map(p=>p.t.id))})
  return h(api.T3WorkShelf,{model:out.r12,renderRow:t=>h('li',{key:LX(t)},t.title)})
 }
 const render=()=>flushSync(()=>root.render(h(Harness)))
 return {
  set(next){if('list' in next)list=next.list;if('route' in next)route=next.route;if('scope' in next)scope=next.scope;if('ctx' in next)ctx=next.ctx},
  render,
  get model(){return latestModel},
  get ui(){return latestUI},
  turns,
  get renders(){return renders},
  resetRenders(){renders=0},
  unmount(){flushSync(()=>root.unmount())}
 }
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))

// =====================================================================
// GROUP A: 18 SUBAGENT FAIR ROTATION & STATE CONSISTENCY TESTS
// =====================================================================

test('[subagent 01] 7 completed pending-receipt threads do not starve last 3 across bounded fair rotation',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(25)
 try{
  const items=Array.from({length:7},(_,i)=>mkStub('t'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  const seen=new Set()
  m.render()
  assert.equal(m.model.probes.length,4)
  for(const p of m.model.probes)seen.add(p.t.id)
  assert.deepEqual([...seen],['t0','t1','t2','t3'])
  // Sample the actual first committed turn, not a time that can land on a later one.
  for(let n=0;n<40&&!m.turns.has(1);n++)await sleep(10)
  assert.deepEqual(m.turns.get(1),['t4','t5','t6','t0'])
  for(const id of m.turns.get(1))seen.add(id)
  assert.equal(seen.size,7,'all 7 threads must receive probe slots without starving t4..t6')
  assert(seen.has('t4')&&seen.has('t5')&&seen.has('t6'))
  assert(m.model.probes.length<=4)
 }finally{m.unmount()}
})

test('[subagent 02] regular concurrency never exceeds 4 across 12 waiting threads and every thread is visited',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(20)
 try{
  const items=Array.from({length:12},(_,i)=>mkStub('w'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  const seen=new Set()
  m.render()
  for(let step=0;step<5;step++){
   assert(m.model.probes.length<=4,'concurrency must never exceed 4')
   for(const p of m.model.probes)seen.add(p.t.id)
   await sleep(30)
  }
  assert.equal(seen.size,12,'all 12 waiting threads must be probed')
 }finally{m.unmount()}
})

test('[subagent 03] current route thread gets immediate priority even when positioned at index 7',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(500)
 try{
  const items=Array.from({length:8},(_,i)=>mkStub('r'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:LX(items[7])})
  m.render()
  const ids=m.model.probes.map(p=>p.t.id)
  assert(ids.includes('r7'),'current route r7 must be probed immediately on first render')
  assert(m.model.probes.length<=4)
 }finally{m.unmount()}
})

test('[subagent 04] current route priority stays within concurrency bound and remaining threads rotate fairly',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(25)
 try{
  const items=Array.from({length:7},(_,i)=>mkStub('p'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:LX(items[6])})
  const seen=new Set()
  m.render()
  for(let step=0;step<4;step++){
   assert(m.model.probes.length<=4)
   assert(m.model.probes.some(p=>p.t.id==='p6'),'route p6 retains priority')
   for(const p of m.model.probes)seen.add(p.t.id)
   await sleep(35)
  }
  assert.equal(seen.size,7,'all non-route threads p0..p5 must still rotate fairly')
 }finally{m.unmount()}
})

test('[subagent 05] verified receipt stays done after probe release and immediately frees slot for tail threads',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const items=Array.from({length:7},(_,i)=>mkStub('v'+i))
  atoms.set(LX(items[0]),mkAckDetail(items[0]))
  atoms.set(LX(items[1]),mkAckDetail(items[1]))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  // Now evict atoms for v0, v1 to simulate store eviction after probe unmount: verified results must persist!
  atoms.delete(LX(items[0]));atoms.delete(LX(items[1]))
  m.render()
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done','v0 verified receipt must be preserved')
  assert.equal(m.model.byKey.get(LX(items[1])).state,'done','v1 verified receipt must be preserved')
  const activeIds=m.model.probes.map(p=>p.t.id)
  assert(!activeIds.includes('v0')&&!activeIds.includes('v1'),'resolved probes must be released')
  assert.deepEqual(activeIds,['v2','v3','v4','v5'],'freed slots immediately promote v4 and v5')
 }finally{m.unmount()}
})

test('[subagent 06] version change (latestRunId) immediately invalidates retained verified receipt',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const items=[mkStub('a0'),mkStub('a1')]
  atoms.set(LX(items[0]),mkAckDetail(items[0]))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done')
  // New runId arrives on a0 while atom still holds stale r1 projection
  const v2=mkStub('a0',{rid:'r2'})
  m.set({list:{pinnedThreads:[],activeThreads:[v2,items[1]],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(v2)).state,'waiting','new runId must immediately invalidate old receipt')
  assert.equal(m.ui.checks.has(api.r14TaskKey(items[0])),false,'stale stamp must be pruned from checks')
 }finally{m.unmount()}
})

test('[subagent 07] version change (updatedAt or pendingBackgroundTasks change) immediately invalidates retained receipt',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const t0=mkStub('u0')
  atoms.set(LX(t0),mkAckDetail(t0))
  m.set({list:{pinnedThreads:[],activeThreads:[t0],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'done')
  atoms.delete(LX(t0))
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'done','preserved while stamp unchanged')
  const t0ChangedTask=mkStub('u0',{taskId:'tk-new'})
  m.set({list:{pinnedThreads:[],activeThreads:[t0ChangedTask],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(t0ChangedTask)).state,'waiting','changed taskId invalidates immediately')
  // Re-verify, then change updatedAt
  atoms.set(LX(t0ChangedTask),mkAckDetail(t0ChangedTask))
  m.render()
  assert.equal(m.model.byKey.get(LX(t0ChangedTask)).state,'done')
  atoms.delete(LX(t0ChangedTask))
  const t0NewTime=mkStub('u0',{taskId:'tk-new',updatedAt:NOW+5000})
  m.set({list:{pinnedThreads:[],activeThreads:[t0NewTime],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(t0NewTime)).state,'waiting','changed updatedAt invalidates immediately')
 }finally{m.unmount()}
})

test('[subagent 08] hidden document pauses all probes and rotation while keeping verified done results, resumes on visible',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(25)
 try{
  const items=Array.from({length:7},(_,i)=>mkStub('h'+i))
  atoms.set(LX(items[0]),mkAckDetail(items[0]))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  atoms.delete(LX(items[0]))
  m.render()
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done')
  assert.equal(m.model.probes.length,4)
  // Hide document -> all probes must pause immediately, rotation must not advance
  flushSync(()=>setHidden(true))
  assert.equal(m.model.probes.length,0,'probes must pause when document is hidden')
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done','verified result must survive hidden pause')
  const readsBefore=useDetailReads
  await sleep(60)
  assert.equal(useDetailReads,readsBefore,'no probe reads while hidden')
  // Unhide -> probes resume
  flushSync(()=>setHidden(false))
  assert.equal(m.model.probes.length,4,'probes must resume when visible')
 }finally{setHidden(false);m.unmount()}
})

test('[subagent 09] offline navigator pauses all probes and rotation while keeping verified done results, resumes on online',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(25)
 try{
  const items=Array.from({length:7},(_,i)=>mkStub('o'+i))
  atoms.set(LX(items[0]),mkAckDetail(items[0]))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  atoms.delete(LX(items[0]))
  m.render()
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done')
  flushSync(()=>setOnline(false))
  assert.equal(m.model.probes.length,0,'probes must pause when offline')
  assert.equal(m.model.byKey.get(LX(items[0])).state,'done','verified result must survive offline pause')
  const readsBefore=useDetailReads
  await sleep(60)
  assert.equal(useDetailReads,readsBefore,'no probe reads while offline')
  flushSync(()=>setOnline(true))
  assert.equal(m.model.probes.length,4,'probes must resume when back online')
 }finally{setOnline(true);m.unmount()}
})

test('[subagent 10] unverified or mismatched projections never falsely confirm done',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const t0=mkStub('m0'),t1=mkStub('m1'),t2=mkStub('m2'),t3=mkStub('m3')
  atoms.set(LX(t0),mkAckDetail(t0,{env:'wrong-env'}))
  atoms.set(LX(t1),mkAckDetail(t1,{rid:'old-run'}))
  atoms.set(LX(t2),mkAckDetail(t2,{delivery:{state:'delivered',observedByRunId:null}}))
  atoms.set(LX(t3),mkAckDetail(t3,{extra:{runs:[{id:'r1',threadId:'m3',status:'rolled_back'}]}}))
  m.set({list:{pinnedThreads:[],activeThreads:[t0,t1,t2,t3],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  for(const t of [t0,t1,t2,t3]){
   assert.equal(m.model.byKey.get(LX(t)).state,'waiting','must not falsely confirm '+t.id)
  }
 }finally{m.unmount()}
})

test('[subagent 11] conflicting duplicate subagent or provider_native origin never confirms done',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const t0=mkStub('c0'),t1=mkStub('c1')
  const d0=mkAckDetail(t0)
  d0.projection.subagents.push({...d0.projection.subagents[0],completionDelivery:{state:'pending'}})
  atoms.set(LX(t0),d0)
  atoms.set(LX(t1),mkAckDetail(t1,{origin:'provider_native'}))
  m.set({list:{pinnedThreads:[],activeThreads:[t0,t1],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'waiting')
  assert.equal(m.model.byKey.get(LX(t1)).state,'waiting')
 }finally{m.unmount()}
})

test('[subagent 12] timely release: archived, settled, or restarted threads release probes and prune checks',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const t0=mkStub('rel0'),t1=mkStub('rel1'),t2=mkStub('rel2')
  atoms.set(LX(t0),mkAckDetail(t0))
  m.set({list:{pinnedThreads:[],activeThreads:[t0,t1,t2],snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.equal(m.ui.checks.size,1)
  // t0 archived, t1 settled, t2 starts running
  const t0Arch={...t0,archivedAt:NOW}
  const t2Run={...t2,source:{...t2.source,status:'running',activeRunId:'r2',latestRunId:'r2'}}
  m.set({list:{pinnedThreads:[],activeThreads:[t0Arch,t2Run],snoozedThreads:[],settledThreads:[t1]},route:null})
  m.render()
  assert.equal(m.model.probes.length,0)
  assert.equal(m.ui.checks.size,0,'departed stamps must be pruned promptly')
 }finally{m.unmount()}
})

test('[subagent 13] route live detach: clearing atom projection on active route reverts verified done to waiting',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const t0=mkStub('rt0')
  m.set({list:{pinnedThreads:[],activeThreads:[t0],snoozedThreads:[],settledThreads:[]},route:LX(t0)})
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'waiting')
  atoms.set(LX(t0),mkAckDetail(t0))
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'done')
  atoms.delete(LX(t0))
  m.render()
  assert.equal(m.model.byKey.get(LX(t0)).state,'waiting','live route detach must revert to waiting')
 }finally{m.unmount()}
})

test('[subagent 14] no update loop: unresolved null and waiting projections stabilize with bounded render count',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const items=Array.from({length:6},(_,i)=>mkStub('lp'+i))
  atoms.set(LX(items[0]),mkAckDetail(items[0],{delivery:{state:'delivered',observedByRunId:null}}))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.resetRenders()
  m.render()
  assert(m.renders<=4,'initial mount must stabilize without update loop, got '+m.renders)
  m.resetRenders()
  m.render()
  assert.equal(m.renders,1,'subsequent identical render must produce zero extra commits')
 }finally{m.unmount()}
})

test('[subagent 15] no rotation timer churn when unresolved candidates fit within regular concurrency (<= 4)',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(20)
 try{
  const items=Array.from({length:4},(_,i)=>mkStub('fit'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  m.resetRenders()
  await sleep(75)
  assert.equal(m.renders,0,'<=4 unresolved candidates must not trigger timer re-renders')
 }finally{m.unmount()}
})

test('[subagent 16] insertion/removal stability: removing an early thread mid-cycle never skips newly promoted tail thread',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(25)
 try{
  const items=Array.from({length:8},(_,i)=>mkStub('st'+i))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  assert.deepEqual(m.model.probes.map(p=>p.t.id),['st0','st1','st2','st3'])
  // Remove st0 before first rotation completes: st4 enters immediately and all remaining st1..st7 get served without skipping
  const seenAfterRemoval=new Set()
  m.set({list:{pinnedThreads:[],activeThreads:items.slice(1),snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  for(const p of m.model.probes)seenAfterRemoval.add(p.t.id)
  assert(seenAfterRemoval.has('st4'),'st4 must immediately fill vacated slot after st0 removal')
  // As in subagent 01, check the first committed rotation, independent of host timer jitter.
  assert.deepEqual(m.model.probes.map(p=>p.t.id),['st1','st2','st3','st4'])
  for(let n=0;n<40&&!m.turns.has(1);n++)await sleep(10)
  assert.deepEqual(m.turns.get(1),['st5','st6','st7','st1'])
  for(const id of m.turns.get(1))seenAfterRemoval.add(id)
  assert.equal(seenAfterRemoval.size,7,'all remaining st1..st7 must be probed without skipping')
 }finally{m.unmount()}
})

test('[subagent 17] scope switch resets checks, fairness cursor, and detaches previous scope probes',()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const items=[mkStub('sc0'),mkStub('sc1')]
  atoms.set(LX(items[0]),mkAckDetail(items[0]))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null,scope:'scopeA'})
  m.render()
  assert.equal(m.ui.checks.size,1)
  atoms.delete(LX(items[0]))
  m.set({scope:'scopeB'})
  m.render()
  assert.equal(m.ui.checks.size,0,'scope change must clear retained checks')
  assert.equal(m.model.byKey.get(LX(items[0])).state,'waiting')
 }finally{m.unmount()}
})

test('[subagent 18] r14TaskKey contract preserved: only completed subagent-only non-blocked non-running shells produce stamps',()=>{
 const base=mkStub('k0')
 assert.equal(typeof api.r14TaskKey(base),'string')
 assert.equal(api.r14TaskKey({...base,source:{...base.source,status:'running'}}),null)
 assert.equal(api.r14TaskKey({...base,pendingBackgroundTasks:[]}),null)
 assert.equal(api.r14TaskKey({...base,pendingBackgroundTasks:[{kind:'command',taskId:'x',runId:'r1'}]}),null)
 assert.equal(api.r14TaskKey({...base,pendingBackgroundTasks:[{...base.pendingBackgroundTasks[0],needsUserAction:true}]}),null)
 assert.equal(api.r14TaskKey({...base,blockedOnThreadWait:true}),null)
 assert.equal(api.r14TaskKey({...base,source:{...base.source,runningSubagentCount:1}}),null)
})

// =====================================================================
// GROUP B: 24 TASK CENTER CONSISTENCY, COLLABORATION & PERF TESTS
// =====================================================================

function mkTask(env,id,projectId,status='completed',ext={}){
 return {
  environmentId:env,id,projectId,title:env+'-'+id,providerInstanceId:'antigravity_2',
  latestRun:{runId:'r1',status,startedAt:NOW-600000,completedAt:status==='completed'?NOW-2000:null},
  source:{latestRunId:'r1',status,latestRunStartedAt:NOW-600000,latestRunCompletedAt:status==='completed'?NOW-2000:null},
  updatedAt:NOW-3000,...ext
 }
}
function mkProjects(entries){
 return new Map(entries.map(p=>[p.environmentId+':'+p.id,p]))
}
function baseData(over={}){
 return {
  threads:[],rows:[],children:[],
  projects:new Map(),labels:new Map(),entries:new Map(),envNames:new Map([['local','本机'],['remote','远端']]),
  connected:['local','remote'],route:null,scope:null,now:NOW,prefs:{},
  open:()=>{},can:()=>true,confirm:async()=>true,action:async()=>({_tag:'Success'}),
  ...over
 }
}
function mountBoard(initialProps){
 const el=document.querySelector('#board')
 const root=createRoot(el)
 let props=initialProps
 const render=()=>flushSync(()=>root.render(h(api.R14Tasks,props)))
 return {
  set(next){props=next},
  render,
  unmount(){flushSync(()=>root.unmount())}
 }
}
const q=s=>document.querySelector(s)
const qAll=s=>Array.from(document.querySelectorAll(s))
const click=el=>{assert(el,'missing element');flushSync(()=>el.click())}
const setSelect=(el,val)=>{assert(el,'missing select');el.value=val;flushSync(()=>el.dispatchEvent(new Event('change',{bubbles:true})))}

test('[tasks 01] current locates project from unpartitioned props.threads + route even when route thread is settled',()=>{
 const settledRoute=mkTask('local','s0','p1','completed',{settledOverride:'settled',settledAt:NOW-1000})
 const sibling=mkTask('local','a1','p1','completed')
 const other=mkTask('local','b1','p2','completed')
 const projects=mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'local',id:'p2',title:'P2'}])
 const threads=[settledRoute,sibling,other]
 const b=mountBoard(baseData({threads,rows:undefined,route:LX(settledRoute),scope:new Set(['local:p2']),projects,labels:new Map([['local:p1','P1'],['local:p2','P2']])}))
 try{
  b.render()
  click(q('.r14-launch'))
  const projSel=q('select[aria-label="全部项目"]')
  assert(Array.from(projSel.options).some(o=>o.value==='current'&&o.textContent==='当前项目'),'current project must stay available after settle')
  setSelect(projSel,'current')
  const texts=qAll('.r14-row').map(e=>e.textContent)
  assert.equal(texts.length,1)
  assert(texts[0].includes('local-a1'),'settled route must keep project p1 and not fall back to scope p2')
 }finally{b.unmount()}
})

test('[tasks 02] current retains project when route thread is snoozed or a subagent child excluded from native rows',()=>{
 const snoozed=mkTask('local','sn1','p1','completed',{snoozedUntil:NOW+3600000})
 const childRoute=mkTask('remote','ch1','p2','running',{lineage:{relationshipToParent:'subagent',parentThreadId:'par'}})
 const t1=mkTask('local','t1','p1','completed'),t2=mkTask('remote','t2','p2','completed')
 assert.equal(api.r14Current([snoozed,t1,t2],LX(snoozed),new Map()),'local:p1')
 assert.equal(api.r14Current([childRoute,t1,t2],LX(childRoute),new Map()),'remote:p2')
})

test('[tasks 03] current unavailable (missing, null, deleted, departed route) matches 0 rows and never expands to scope or all',()=>{
 const t1=mkTask('local','t1','p1'),t2=mkTask('local','t2','p2')
 const del=mkTask('local','del','p1','completed',{deletedAt:NOW})
 const dep=mkTask('local','dep','p1','completed',{handoff:{state:'departed'}})
 const scope=new Set(['local:p1','local:p2'])
 for(const [threads,route] of [
  [[t1,t2],null],
  [[t1,t2],'local:missing'],
  [[t1,t2,del],LX(del)],
  [[t1,t2,dep],LX(dep)]
 ]){
  const src=api.r14Source(threads,new Set(),NOW)
  const d=baseData({threads,...src,route,scope,current:api.r14Current(threads,route,new Map())})
  assert.equal(d.current,null)
  const rows=api.r14Rows(d)
  assert.equal(rows.filter(a=>api.r14Matches(a,{project:'current'},d)).length,0,'must not expand to scope or all')
 }
})

test('[tasks 04] current unavailable when route thread belongs to scratch project (isScratch) and never expands',()=>{
 const projects=mkProjects([{environmentId:'local',id:'sc',title:'Scratch',isScratch:true},{environmentId:'local',id:'p1',title:'Real',isScratch:false}])
 const scratchRoute=mkTask('local','sr','sc'),real=mkTask('local','r1','p1')
 const threads=[scratchRoute,real]
 assert.equal(api.r14Current(threads,LX(scratchRoute),projects),null)
 const src=api.r14Source(threads,new Set(),NOW)
 const d=baseData({threads,...src,projects,route:LX(scratchRoute),scope:new Set(['local:p1']),current:null})
 const rows=api.r14Rows(d)
 assert.equal(rows.filter(a=>api.r14Matches(a,{project:'current'},d)).length,0)
})

test('[tasks 05] sidebar project scope is an independent option selectable alongside an active current project',()=>{
 const a=mkTask('local','a','p1'),b=mkTask('local','b','p2'),c=mkTask('remote','c','p3')
 const projects=mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'local',id:'p2',title:'P2'},{environmentId:'remote',id:'p3',title:'P3'}])
 const board=mountBoard(baseData({threads:[a,b,c],rows:undefined,route:LX(a),scope:new Set(['local:p2','remote:p3']),projects}))
 try{
  board.render()
  click(q('.r14-launch'))
  const projSel=q('select[aria-label="全部项目"]')
  const vals=Array.from(projSel.options).map(o=>o.value)
  assert(vals.includes('current')&&vals.includes('scope'),'both current and scope must exist as separate options')
  setSelect(projSel,'current')
  assert.equal(qAll('.r14-row').length,1)
  assert(qAll('.r14-row')[0].textContent.includes('local-a'))
  setSelect(projSel,'scope')
  assert.equal(qAll('.r14-row').length,2)
  assert(!qAll('.r14-row').some(e=>e.textContent.includes('local-a')))
 }finally{board.unmount()}
})

test('[tasks 06] sidebar project scope empty or null matches 0 rows and never expands to all projects',()=>{
 const a=mkTask('local','a','p1'),b=mkTask('local','b','p2')
 for(const scope of [null,new Set()]){
  const d=baseData({rows:[a,b],scope,current:'local:p1'})
  const rows=api.r14Rows(d)
  assert.equal(rows.filter(x=>api.r14Matches(x,{project:'scope'},d)).length,0)
 }
})

test('[tasks 07] environment qualification preserved: local:demo and remote:demo never collide',()=>{
 const loc=mkTask('local','x','demo'),rem=mkTask('remote','x','demo')
 const d=baseData({threads:[loc,rem],rows:[loc,rem],route:LX(loc),current:'local:demo',scope:new Set(['remote:demo'])})
 const rows=api.r14Rows(d)
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'current'},d)).map(x=>x.key),['local:x'])
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'scope'},d)).map(x=>x.key),['remote:x'])
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'remote:demo'},d)).map(x=>x.key),['remote:x'])
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'local:demo'},d)).map(x=>x.key),['local:x'])
})

test('[tasks 08] no-project filter (none) recognizes both projectId==null and isScratch===true',()=>{
 const projects=mkProjects([{environmentId:'local',id:'scratch-1',title:'Scratch',isScratch:true},{environmentId:'local',id:'p1',title:'Real',isScratch:false}])
 const tNull=mkTask('local','n1',null),tScratch=mkTask('local','n2','scratch-1'),tReal=mkTask('local','r1','p1')
 const d=baseData({rows:[tNull,tScratch,tReal],projects})
 const rows=api.r14Rows(d)
 const none=rows.filter(x=>api.r14Matches(x,{project:'none'},d))
 assert.deepEqual(none.map(x=>x.t.id).sort(),['n1','n2'])
 assert(none.every(x=>x.projectName==='无项目'))
})

test('[tasks 09] isScratch recognition is environment-qualified and excludes scratch from real project dropdown',()=>{
 const projects=mkProjects([
  {environmentId:'local',id:'scratch',title:'Local Scratch',isScratch:true},
  {environmentId:'remote',id:'scratch',title:'Remote Real',isScratch:false}
 ])
 const locS=mkTask('local','a','scratch'),remReal=mkTask('remote','b','scratch')
 const board=mountBoard(baseData({threads:[locS,remReal],rows:undefined,projects,labels:new Map([['remote:scratch','Remote Real']])}))
 try{
  board.render()
  click(q('.r14-launch'))
  const opts=Array.from(q('select[aria-label="全部项目"]').options).map(o=>o.value)
  assert(!opts.includes('local:scratch'),'local scratch must not appear as a real project option')
  assert(opts.includes('remote:scratch'),'remote non-scratch with same id must remain selectable')
  setSelect(q('select[aria-label="全部项目"]'),'none')
  assert.equal(qAll('.r14-row').length,1)
  assert(qAll('.r14-row')[0].textContent.includes('local-a'))
 }finally{board.unmount()}
})

test('[tasks 10] no-project filter composes with env filter without leaking cross-environment scratch threads',()=>{
 const projects=mkProjects([
  {environmentId:'local',id:'sc',title:'S1',isScratch:true},
  {environmentId:'remote',id:'sc',title:'S2',isScratch:true}
 ])
 const a=mkTask('local','a','sc'),b=mkTask('remote','b','sc'),c=mkTask('remote','c',null)
 const d=baseData({rows:[a,b,c],projects})
 const rows=api.r14Rows(d)
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'none',env:'remote'},d)).map(x=>x.t.id).sort(),['b','c'])
 assert.deepEqual(rows.filter(x=>api.r14Matches(x,{project:'none',env:'local'},d)).map(x=>x.t.id),['a'])
})

test('[tasks 11] cross-project narrowing and env switch immediately reset multi-select checkboxes and expanded detail',()=>{
 const a=mkTask('local','a','p1'),b=mkTask('remote','b','p2')
 const projects=mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'remote',id:'p2',title:'P2'}])
 const board=mountBoard(baseData({threads:[a,b],rows:undefined,projects}))
 try{
  board.render()
  click(q('.r14-launch'))
  click(q('.r14-row'))
  assert(q('.r14-expansion'),'detail expanded')
  click(q('[data-op="multi"]'));click(q('[data-op="page"]'))
  assert.equal(qAll('.r14-list input:checked').length,2)
  setSelect(q('select[aria-label="全部项目"]'),'local:p1')
  assert.equal(qAll('.r14-list input:checked').length,0,'project narrowing must clear selection')
  assert(!q('.r14-expansion'),'project narrowing must close expanded detail')
  click(q('[data-op="page"]'))
  assert.equal(qAll('.r14-list input:checked').length,1)
  click(q('button[aria-expanded]'))
  setSelect(q('select[aria-label="全部环境"]'),'remote')
  assert.equal(qAll('.r14-list input:checked').length,0,'env change must clear selection')
 }finally{board.unmount()}
})

test('[tasks 12] external current/scope change while board is open resets selection under current/scope project filter',()=>{
 const a=mkTask('local','a','p1'),b=mkTask('local','b','p2')
 const projects=mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'local',id:'p2',title:'P2'}])
 const p1=baseData({threads:[a,b],rows:undefined,route:LX(a),scope:new Set(['local:p1']),projects})
 const board=mountBoard(p1)
 try{
  board.render()
  click(q('.r14-launch'))
  setSelect(q('select[aria-label="全部项目"]'),'current')
  click(q('[data-op="multi"]'));click(q('[data-op="page"]'))
  assert.equal(qAll('.r14-list input:checked').length,1)
  // External route switch changes current from p1 to p2
  board.set({...p1,route:LX(b)})
  board.render()
  assert.equal(qAll('.r14-list input:checked').length,0,'external current shift must reset selection')
 }finally{board.unmount()}
})

test('[tasks 13] batch safety: thread projectId/environmentId drift during confirm is skipped and never mutated',async()=>{
 const a=mkTask('local','a','p1'),b=mkTask('local','b','p1')
 const mutated=[]
 const props=baseData({
  threads:[a,b],rows:undefined,
  projects:mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'local',id:'p2',title:'P2'}]),
  confirm:async()=>{a.projectId='p2';return true},
  action:async(t,kind,cb)=>{mutated.push(t.id);if(kind==='archive')cb();return {_tag:'Success'}}
 })
 const board=mountBoard(props)
 try{
  board.render();click(q('.r14-launch'));click(q('[data-op="multi"]'));click(q('[data-op="page"]'))
  click(q('[data-op="archive"]'))
  await sleep(30)
  assert.deepEqual(mutated,['b'],'drifted thread a must be skipped while untouched b proceeds')
 }finally{board.unmount()}
})

test('[tasks 14] batch safety: scope/current shift during confirm aborts batch without cross-project mutation',async()=>{
 const a=mkTask('local','a','p1'),b=mkTask('local','b','p2')
 const mutated=[]
 const projects=mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'local',id:'p2',title:'P2'}])
 let props
 const board=mountBoard(baseData())
 props=baseData({
  threads:[a,b],rows:undefined,route:LX(a),projects,
  confirm:async()=>{
   board.set({...props,route:LX(b)})
   board.render()
   return true
  },
  action:async(t,kind,cb)=>{mutated.push(t.id);if(kind==='archive')cb();return {_tag:'Success'}}
 })
 board.set(props)
 try{
  board.render();click(q('.r14-launch'))
  setSelect(q('select[aria-label="全部项目"]'),'current')
  click(q('[data-op="multi"]'));click(q('[data-op="page"]'))
  click(q('[data-op="archive"]'))
  await sleep(30)
  assert.deepEqual(mutated,[],'batch must abort when current project shifts during confirm')
 }finally{board.unmount()}
})

test('[tasks 15] batch safety: offline disconnect, runId drift, archived/departed state block unsafe batch actions',()=>{
 const a=mkTask('local','a','p1'),d=baseData({rows:[a],connected:['local']})
 const row=api.r14Rows(d)[0]
 assert.equal(api.r14Safe(row,'archive',d),true)
 assert.equal(api.r14Safe(row,'archive',{...d,connected:[]}),false,'disconnect blocks archive')
 a.source.latestRunId='r-drifted'
 assert.equal(api.r14Safe(row,'archive',d),false,'runId drift blocks archive')
 a.source.latestRunId='r1';a.source.archivedAt=NOW
 assert.equal(api.r14Safe(row,'pin',d),false,'source.archivedAt blocks pin')
 a.source.archivedAt=null;a.handoff={state:'departed'}
 assert.equal(api.r14Safe(row,'snooze',d),false,'departed blocks snooze')
})

test('[tasks 16] collaboration distinction: completed child thread classifies parent as historyMulti, not activeMulti',()=>{
 const parent=mkTask('local','par','p1','completed')
 const child=mkTask('local','ch','p1','completed',{lineage:{relationshipToParent:'subagent',parentThreadId:'par'}})
 const d=baseData({rows:[parent],children:[child]})
 const [row]=api.r14Rows(d)
 assert.equal(row.multi,true)
 assert.equal(row.historyMulti,true)
 assert.equal(row.activeMulti,false)
 assert.equal(row.collab,'history')
})

test('[tasks 17] collaboration distinction: running/waiting/approval child thread classifies parent as activeMulti, not historyMulti',()=>{
 const parent=mkTask('local','par','p1','running')
 for(const childOver of [
  {status:'running'},
  {status:'waiting'},
  {status:'completed',extra:{hasPendingApprovals:true}}
 ]){
  const child=mkTask('local','ch','p1',childOver.status,{lineage:{relationshipToParent:'subagent',parentThreadId:'par'},...childOver.extra})
  const [row]=api.r14Rows(baseData({rows:[parent],children:[child]}))
  assert.equal(row.multi,true)
  assert.equal(row.activeMulti,true,'expected activeMulti for '+JSON.stringify(childOver))
  assert.equal(row.historyMulti,false)
  assert.equal(row.collab,'active')
 }
})

test('[tasks 18] collaboration distinction: verified acknowledged receipt transitions stale pending parent from activeMulti to historyMulti',()=>{
 const parent=mkStub('par')
 const [before]=api.r14Rows(baseData({rows:[parent]}))
 assert.equal(before.activeMulti,true)
 assert.equal(before.historyMulti,false)
 const ack=mkAckDetail(parent).projection
 const details=new Map([[api.r12Key(parent),{stamp:parent.updatedAt,value:ack}]])
 const [after]=api.r14Rows(baseData({rows:[parent],details}))
 assert.equal(after.state,'done')
 assert.equal(after.activeMulti,false,'acknowledged receipt must move collaboration to history')
 assert.equal(after.historyMulti,true)
 assert.equal(after.multi,true)
})

test('[tasks 19] collaboration distinction: provider_native completed subagent remembered across reopen stays historyMulti and expires on new run',()=>{
 atoms.clear();detailMap.clear()
 const parent=mkTask('local','par','p1','completed')
 detailMap.set(LX(parent),{
  environmentId:'local',
  projection:{
   thread:{id:'par'},environmentId:'local',
   runs:[{id:'r1',threadId:'par',status:'completed'}],
   subagents:[{id:'emb',threadId:'par',origin:'provider_native',runId:'r1',status:'completed'}],
   turnItems:[],messages:[]
  }
 })
 const props=baseData({threads:[parent],rows:undefined})
 const board=mountBoard(props)
 try{
  board.render();click(q('.r14-launch'))
  click(q('.r14-row')) // opens detail and remembers collaboration
  click(q('[aria-label="关闭任务中心"]'))
  detailMap.clear()
  click(q('.r14-launch'))
  click(q('button[aria-expanded]'))
  setSelect(q('select[aria-label="主任务"]'),'multi-history')
  assert.equal(qAll('.r14-row').length,1,'remembered completed native agent must appear under multi-history')
  setSelect(q('select[aria-label="主任务"]'),'multi-active')
  assert.equal(qAll('.r14-row').length,0,'remembered completed native agent must NOT appear under multi-active')
  // New run r2 clears collaboration
  const nextRun=mkTask('local','par','p1','completed',{latestRun:{runId:'r2',status:'completed',completedAt:NOW},source:{latestRunId:'r2',status:'completed',latestRunCompletedAt:NOW}})
  board.set({...props,threads:[nextRun]})
  board.render()
  setSelect(q('select[aria-label="主任务"]'),'multi')
  assert.equal(qAll('.r14-row').length,0,'new run must not inherit old collaboration')
 }finally{detailMap.clear();board.unmount()}
})

test('[tasks 20] collaboration distinction: delegatedFrom cross-environment child attributes active vs historical strictly to parent env',()=>{
 const loc=mkTask('local','par','p1','completed'),rem=mkTask('remote','par','p1','completed')
 const runningRemoteChild=mkTask('local','w1','p1','running',{delegatedFrom:{environmentId:'remote',threadId:'par'}})
 const doneLocalChild=mkTask('remote','w2','p1','completed',{delegatedFrom:{environmentId:'local',threadId:'par'}})
 const rows=api.r14Rows(baseData({rows:[loc,rem],children:[runningRemoteChild,doneLocalChild]}))
 const byKey=new Map(rows.map(r=>[r.key,r]))
 assert.equal(byKey.get('remote:par').activeMulti,true)
 assert.equal(byKey.get('remote:par').historyMulti,false)
 assert.equal(byKey.get('local:par').activeMulti,false)
 assert.equal(byKey.get('local:par').historyMulti,true)
})

test('[tasks 21] collaboration role filters: multi matches both, multi-active only running, multi-history only historical, fork/deleted ignored',()=>{
 const pActive=mkTask('local','pa','p1','running'),pHist=mkTask('local','ph','p1','completed'),pSolo=mkTask('local','ps','p1','completed')
 const cRun=mkTask('local','cr','p1','running',{lineage:{relationshipToParent:'subagent',parentThreadId:'pa'}})
 const cDone=mkTask('local','cd','p1','completed',{lineage:{relationshipToParent:'subagent',parentThreadId:'ph'}})
 const cFork=mkTask('local','cf','p1','running',{lineage:{relationshipToParent:'fork',parentThreadId:'ps'}})
 const cDel=mkTask('local','cx','p1','running',{deletedAt:NOW,lineage:{relationshipToParent:'subagent',parentThreadId:'ps'}})
 const d=baseData({rows:[pActive,pHist,pSolo],children:[cRun,cDone,cFork,cDel]})
 const rows=api.r14Rows(d)
 const ids=role=>rows.filter(r=>api.r14Matches(r,{role},d)).map(r=>r.t.id).sort()
 assert.deepEqual(ids('multi'),['pa','ph'])
 assert.deepEqual(ids('multi-active'),['pa'])
 assert.deepEqual(ids('multi-history'),['ph'])
})

test('[tasks 22] 13-tab single-pass summary matches r14Tab exactly across all 13 tabs simultaneously',()=>{
 const yesterday=NOW-86400000*2
 const stalledRow=mkTask('local','stalled','p1','running',{updatedAt:NOW-1200000})
 stalledRow.source.latestRunStartedAt=NOW-1500000
 const rowsInput=[
  mkTask('local','done-today-unread','p1','completed',{lastVisitedAt:NOW-9000}),
  mkTask('local','done-today-read','p1','completed',{lastVisitedAt:NOW}),
  mkTask('local','done-history','p1','completed',{source:{latestRunId:'r1',status:'completed',latestRunCompletedAt:yesterday},latestRun:{runId:'r1',status:'completed',completedAt:yesterday},lastVisitedAt:NOW}),
  mkTask('local','pending-appr','p1','running',{hasPendingApprovals:true}),
  mkTask('local','waiting-sub','p1','waiting'),
  mkTask('local','handoff-row','p1','running',{handoff:{state:'switching'}}),
  mkTask('local','stopped-row','p1','cancelled'),
  mkTask('local','other-draft','p1','idle',{source:{status:'idle'},latestRun:{}}),
  stalledRow
 ]
 const details=new Map([[api.r12Key(stalledRow),{stamp:stalledRow.updatedAt,value:{thread:{id:'stalled'},environmentId:'local',runs:[{id:'r1',threadId:'stalled',status:'running'}],turnItems:[],subagents:[]}}]])
 const d=baseData({rows:rowsInput,details})
 const rows=api.r14Rows(d)
 assert.equal(typeof api.r14Summarize,'function','r14Summarize must exist for single-pass 13-tab counting')
 const {counts,list}=api.r14Summarize(rows,{},'waiting',d)
 assert.equal(Object.keys(counts).length,13)
 assert.deepEqual(Object.keys(counts).sort(),["all","pending","work","done","waiting","handoff","stalled","unread","today","history","stopped","other","issues"].sort())
 assert.equal(counts.issues,2)
 for(const tab of Object.keys(api.r14Tabs)){
  const expected=rows.filter(a=>api.r14Tab(a,tab)).length
  assert.equal(counts[tab],expected,'tab '+tab+' mismatch')
 }
 assert.deepEqual(list,rows.filter(a=>api.r14Tab(a,'waiting')))
})

test('[tasks 23] 13-tab summary composes with filters (project, env, role, query, date range) and updates UI badges',()=>{
 const yesterday=NOW-86400000*2
 const t1=mkTask('local','alpha','p1','completed',{title:'Alpha Build'})
 const t2=mkTask('remote','beta','p2','completed',{title:'Beta Old',source:{latestRunId:'r1',status:'completed',latestRunCompletedAt:yesterday},latestRun:{runId:'r1',status:'completed',completedAt:yesterday}})
 const t3=mkTask('local','gamma','p1','running',{title:'Alpha Pending',hasPendingApprovals:true})
 const d=baseData({threads:[t1,t2,t3],rows:undefined,projects:mkProjects([{environmentId:'local',id:'p1',title:'P1'},{environmentId:'remote',id:'p2',title:'P2'}])})
 const board=mountBoard(d)
 try{
  board.render();click(q('.r14-launch'))
  const input=q('.r14-query')
  const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set
  setter.call(input,'alpha')
  flushSync(()=>input.dispatchEvent(new Event('input',{bubbles:true})))
  assert.equal(q('[data-tab="all"]').textContent,'全部 2')
  assert.equal(q('[data-tab="pending"]').textContent,'待处理 1')
  assert.equal(q('[data-tab="done"]').textContent,'已完成 1')
  assert.equal(q('[data-tab="work"]').textContent,'工作中 0')
 }finally{board.unmount()}
})

test('[tasks 24] performance: precomputed date bounds & search text avoid per-row Date recomputation across 13-tab summary and queries',()=>{
 const N=200
 const rowsInput=Array.from({length:N},(_,i)=>mkTask(i%2?'local':'remote','perf-'+i,'p1',i%3?'completed':'running',{title:'Perf Item '+i}))
 const d=baseData({rows:rowsInput})
 dateCalls=0
 const rows=api.r14Rows(d)
 assert(dateCalls<=2,'r14Rows must precompute day boundaries instead of calling r12Date per row, got '+dateCalls)
 assert(rows.every(r=>typeof r.searchText==='string'&&typeof r.endDay==='string'&&typeof r.stampDay==='string'),'rows must cache searchText/endDay/stampDay')
 dateCalls=0
 const res1=api.r14Summarize(rows,{query:'perf item 142',day:'today',from:'2026-12-01',to:'2026-12-31'},'all',d)
 assert.equal(res1.counts.all,1)
 assert.equal(dateCalls,0,'r14Summarize + date/query filter must not invoke r12Date per row, got '+dateCalls)
 const res2=api.r14Summarize(rows,{},'today',d)
 assert.equal(res2.counts.all,N)
 assert.equal(dateCalls,0,'13-tab summary across 200 rows must do zero r12Date calls, got '+dateCalls)
})

test.after(()=>{dom.window.close()})

test('large receipt batches yield to React and retain every final version',async()=>{
 atoms.clear();setHidden(false);setOnline(true)
 const m=mountShelf(5000)
 try{
  const items=Array.from({length:256},(_,i)=>mkStub('cached-'+i))
  for(const item of items)atoms.set(LX(item),mkAckDetail(item))
  m.set({list:{pinnedThreads:[],activeThreads:items,snoozedThreads:[],settledThreads:[]},route:null})
  m.render()
  for(let i=0;i<150&&m.ui.checks.size!==items.length;i++)await sleep(25)
  assert.equal(m.ui.checks.size,items.length)
  atoms.clear();m.render()
  assert.equal(m.model.probes.length,0)
  for(const item of items)assert.equal(m.model.byKey.get(LX(item)).state,'done')
 }finally{m.unmount()}
})
