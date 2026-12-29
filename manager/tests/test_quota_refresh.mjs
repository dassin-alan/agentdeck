import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const source=readFileSync('quota_refresh.js','utf8')
const {createQuotaSync,quotaRunChanges,quotaInfo}=runInNewContext(source+'\n;({createQuotaSync,quotaRunChanges,quotaInfo})')
function setup(count=2) {
 let t=1700000000000, visible=true, calls=[], options={online:true,active:'a0',open:true}
 const all=Array.from({length:count},(_,i)=>({instanceId:'a'+i,installed:true,enabled:true,auth:{status:'authenticated',workspaceId:'synthetic',accountId:'demo'+i},driver:i?'codex':'antigravity',
  usageLimits:{windows:[{id:i?'primary':'gemini-5h',kind:'session',usedPercent:50}],checkedAt:new Date(t).toISOString()}}))
 const sync=createQuotaSync({now:()=>t,visible:()=>visible,request:(id,cb)=>calls.push({id,cb})})
 const update=()=>sync.update(all,options)
 const tick=ms=>{t+=ms;sync.pump()}
 const push=(i,offset=0)=>{all[i].usageLimits.checkedAt=new Date(t+offset).toISOString();update()}
 update()
 return {sync,calls,all,update,tick,push,options,show:v=>{visible=v;sync.pump()},now:()=>t}
}
test('active 60s, passive 180s, fresh push cancels checks',()=>{
 const {tick,calls,push}=setup()
 tick(59000);assert.equal(calls.length,0);tick(1000);assert.equal(calls[0].id,'a0')
 calls[0].cb(true); push(0);tick(59000);push(0);tick(1000);assert.equal(calls.length,1)
 tick(58000);push(0);tick(2000);assert.equal(calls[1].id,'a1')
})
test('manual burst, early ack, identical percent new timestamp, partial batch',()=>{
 const {tick,calls,sync,push}=setup()
 for(let i=0;i<10;i++)sync.manual()
 assert.equal(calls.length,1);calls[0].cb(true);tick(500);assert.equal(calls.length,2)
 assert.ok(sync.status().busy);push(0);assert.ok(sync.status().busy);calls[1].cb(false)
 assert.equal(sync.status().busy,false);assert.match(sync.status().message,/1.*1/)
})
test('run edge, cancellation and coalescing',()=>{
 const {sync,calls,tick,push}=setup()
 sync.ended('a1');tick(2000);sync.ended('a1');tick(4999);assert.equal(calls.length,0);tick(1)
 assert.equal(calls[0].id,'a1');calls[0].cb(true);push(1);sync.ended('a0');tick(1000);push(0);tick(5000);assert.equal(calls.length,1)
})
test('hidden and disconnected stop calls, stale account focus debounced',()=>{
 const {sync,calls,options,show,tick,update}=setup()
 show(false);tick(75000);options.active='a1';update();tick(400);assert.equal(calls.length,0)
 options.online=false;update();show(true);tick(1000);assert.equal(calls.length,0)
 options.online=true;update();tick(500);assert.equal(calls[0].id,'a1')
 options.online=false;update();calls[0].cb(true);assert.ok(!sync.status().busy)
})
test('timeout, rate-limit cooldown, offline and invalid instances',()=>{
 const {all,update,sync,tick,calls}=setup(4)
 all[1].enabled=false;all[2].usageLimits.needsUsageAccess=true;all[3].installed=false;update()
 sync.manual();calls[0].cb(true);tick(14999);assert.ok(sync.status().busy);tick(1);assert.ok(!sync.status().busy)
 tick(59999);assert.equal(calls.length,1);tick(1);assert.equal(calls.length,2)
 calls[1].cb(false,300000);tick(200000);sync.manual();assert.equal(calls.length,2)
})
test('old ack after switch and disabled instance cannot complete new request',()=>{
 const {all,sync,tick,calls,update,push}=setup(1)
 sync.manual();all[0].enabled=false;update();tick(31000);all[0].enabled=true;update();sync.manual()
 calls[0].cb(false);assert.ok(sync.status().busy);push(0,-60000);assert.ok(sync.status().busy)
 calls[1].cb(true);push(0);assert.equal(sync.status().busy,false)
})
test('max concurrency two, manual progress and stagger',()=>{
 const {calls,tick,sync,push}=setup(7);sync.manual();tick(499);assert.equal(calls.length,1)
 tick(1);tick(1000);assert.equal(calls.length,2)
 for(let i=0;i<7;i++){calls[i].cb(true);push(i);tick(500)}
 assert.equal(calls.length,7);assert.match(sync.status().message,/7/)
})
test('auto limit six per rolling minute and no fallback to all',()=>{
 const {calls,tick,push}=setup(11);tick(181000)
 for(let i=0;i<6;i++){calls[i].cb(true);push(i);tick(500)}
 assert.equal(calls.length,6);tick(57000);assert.equal(calls.length,7)
})
test('same reset timestamp has finite retry budget',()=>{
 const {sync,all,tick,calls,now,push,update}=setup(1)
 all[0].usageLimits.windows[0].resetsAt=new Date(now()+1000).toISOString();update()
 tick(3999);assert.equal(calls.length,0);tick(1);calls[0].cb(true);push(0)
 tick(30000);calls[1].cb(true);push(0);tick(30000);assert.equal(calls.length,2)
 tick(59000);push(0);tick(1000);calls[2].cb(true);push(0);tick(31000);assert.equal(calls.length,3)
})
test('terminal runs only, no history replay, use executing instance',()=>{
 const a={id:'r1',providerInstanceId:'a1',status:'running',startedAt:100},state=new Map()
 const scan=list=>Array.from(quotaRunChanges(state,list))
 assert.deepEqual(scan([a,{...a,id:'old',status:'completed'}]),[])
 assert.deepEqual(scan([{...a,status:'waiting'}]),[])
 assert.deepEqual(scan([{...a,status:'completed'}]),['a1'])
 assert.deepEqual(scan([{...a,status:'completed'},{...a,id:'no',startedAt:null,status:'cancelled'}]),[])
})
test('hard timeout, explicit errors, no stale completion on failed snapshot',()=>{
 const {tick,calls,sync,all,push}=setup(1)
 sync.manual();tick(35000);assert.ok(!sync.status().busy);calls[0].cb(true);tick(60000)
 all[0].usageLimits.unavailable={reason:'probeFailed'};push(0);assert.ok(!sync.status().busy);assert.doesNotMatch(sync.status().message,/已更新 1/)
})

test('projected children respect actual provider and ignore remote child',()=>{
 const state=new Map()
 const child={id:'job',threadId:'here',childThreadId:'x',status:'pending',providerInstanceId:'a1',startedAt:1}
 const remote={...child,id:'other',providerInstanceId:'a2',remoteChild:{environmentId:'elsewhere'},status:'running'}
 quotaRunChanges(state,[child,remote])
 assert.deepEqual(Array.from(quotaRunChanges(state,[child,remote].map(x=>({...x,status:'completed'})))),['a1'])
})
test('hidden queue terminates, no new calls from stale manual action',()=>{
 const {tick,sync,calls,show}=setup(3)
 sync.manual();show(false);tick(40000)
 assert.equal(calls.length,1);assert.ok(!sync.status().busy)
 show(true);tick(500);assert.equal(calls.length,1)
})
test('invalid or regressed data is not a success, 15 minute change is explicit',()=>{
 const {tick,sync,calls,push,all,update}=setup(1)
 sync.manual();calls[0].cb(true);tick(3500);push(0,-7000);assert.ok(sync.status().busy)
 all[0].usageLimits.windows=[];push(0);assert.ok(sync.status().busy)
 tick(12000);assert.ok(!sync.status().busy)
})
test('15 minute simulation with 11 accounts has bounded work',()=>{
 const {tick,sync,calls,push}=setup(11);let cursor=0
 for(let i=0;i<1800;i++){
  tick(500)
  if(i%80===0)sync.ended('a1')
  while(cursor<calls.length){const {id,cb}=calls[cursor++];cb(true);push(Number(id.slice(1)))}
 }
 assert.ok(cursor<=90&&cursor>=50)
 assert.ok(new Set(calls.map(x=>x.id)).size===11)
})

test('two windows share an instance lock and release on snapshot, not RPC ack',async()=>{
 const held=new Set(),log=[],events=new EventTarget()
 const locks={request:async(name,options,act)=>{
  if(held.has(name))return act(null)
  held.add(name)
  try{return await act({name})}finally{held.delete(name)}
 }}
 const tasks=new Map();let timer=0
 const ctx={window:events,document:Object.assign(new EventTarget(),{visibilityState:'visible',hasFocus:()=>true}),navigator:{locks,onLine:true},
  setTimeout:(fn,delay)=>{tasks.set(++timer,{fn,delay});return timer},clearTimeout:id=>tasks.delete(id)}
 const make=()=>runInNewContext(source+'\n;makeQuotaHub("home")',{...ctx})
 const hubs=[make(),make()]
 const opts={active:'t',online:true,open:true,update:()=>{},refresh:async q=>{log.push(q);return {_tag:'Success'}}}
 const p={instanceId:'t',driver:'antigravity',enabled:true,installed:true,usageLimits:{checkedAt:new Date(Date.now()-1000).toISOString(),windows:[{kind:'session',id:'gemini-pro',usedPercent:1}]}}
 const clean=hubs.map(h=>h.attach('x'))
 for(const h of hubs){h.set('x',{...opts,providers:[p]});h.sync.manual()}
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(log.length,1);assert.equal(held.size,1)
 for(const h of hubs){
  assert.equal(h.sync.status().busy,true)
  h.set('x',{...opts,providers:[{...p,usageLimits:{...p.usageLimits,checkedAt:new Date().toISOString()}}]})
  assert.equal(h.sync.status().busy,false)
 }
 await new Promise(resolve=>setImmediate(resolve));assert.equal(held.size,0)
 clean.forEach(f=>f())
 for(const task of tasks.values()){assert.equal(task.delay,36000);task.fn()}
 events.dispatchEvent(new Event('focus'));assert.equal(log.length,1)
})
test('rapid switch targets only the last stale instance',()=>{
 const {tick,options,update,calls,show}=setup(3)
 show(false);tick(80000);options.active='a1';update();show(true);tick(300)
 options.active='a2';update();tick(499);assert.equal(calls.length,0)
 tick(1);assert.deepEqual(calls.map(x=>x.id),['a2'])
})
test('same timestamp cannot resolve a new manual request; older snapshot cannot replace last valid value',()=>{
 const {sync,all,tick,push,calls}=setup(1)
 sync.manual();calls[0].cb(true);push(0);assert.ok(sync.status().busy)
 tick(500);push(0);assert.ok(!sync.status().busy)
 all[0].usageLimits.windows[0].usedPercent=94;push(0,-7000)
 assert.equal(sync.display(all)[0].usageLimits.windows[0].usedPercent,50)
})
test('an unsolicited new snapshot resolves a queued manual target without a second request',()=>{
 const {sync,tick,calls,push}=setup()
 sync.manual();tick(100);push(1);push(0);tick(500)
 assert.deepEqual(calls.map(c=>c.id),['a0'])
 assert.match(sync.status().message,/已更新 2/)
})
test('reconnect cannot erase explicit retry-after, including a manual click',()=>{
 const {sync,tick,calls,update,options}=setup(1)
 sync.manual();calls[0].cb(false,300000)
 options.online=false;update();tick(80000)
 options.online=true;update();tick(500);sync.manual()
 assert.equal(calls.length,1)
 tick(219500);assert.equal(calls.length,2)
})
test('a failed probe with no timestamp cannot break cooldown or leave a spinner',()=>{
 const {sync,tick,calls,all,update}=setup(1)
 sync.manual();tick(500)
 all[0].usageLimits={unavailable:{reason:'probeFailed'}};update()
 assert.equal(calls.length,1)
 assert.equal(sync.status().busy,false)
 tick(59000);assert.equal(calls.length,1)
})
test('automatic cycle does not jump ahead of the end-of-run grace period',()=>{
 const {sync,calls,tick,push}=setup(1)
 tick(59500);sync.ended('a0');tick(500)
 assert.equal(calls.length,0)
 push(0);tick(5000);assert.equal(calls.length,0)
})
test('an unauthenticated provider cannot display cached percentages or trigger requests',()=>{
 const {sync,calls,all,update}=setup(2)
 for(const p of all)p.auth={status:'unauthenticated'}
 update();sync.manual()
 assert.equal(calls.length,0)
 assert.ok(sync.display(all).every(p=>p.usageLimits.needsUsageAccess&&!p.usageLimits.windows?.length))
})
test('a new push does not cancel an explicit provider cooldown',()=>{
 const {sync,tick,calls,push}=setup(1)
 sync.manual();calls[0].cb(false,300000)
 tick(10000);push(0);tick(61000);sync.manual()
 assert.equal(calls.length,1)
})

test('single-target refresh, changed identity, late ack, reuse same instance with old snapshot',()=>{
 for(const i of [0,1]){
  const {sync,all,update,tick,calls,push}=setup()
  sync.manual('a'+i);assert.equal(calls.length,1);assert.equal(calls[0].id,'a'+i)
  all[i].auth.accountId='new'
  assert.equal(sync.display(all)[i].usageLimits.windows.length,0)
  update();calls[0].cb(true);assert.equal(sync.status().busy,false)
  assert.equal(sync.display(all)[i].usageLimits.windows.length,0)
  tick(1000);all[i].usageLimits.windows[0].usedPercent=92;push(i)
  assert.equal(sync.display(all)[i].usageLimits.windows[0].usedPercent,92)
  all[i].auth.sessionGeneration=42;update()
  assert.equal(sync.display(all)[i].usageLimits.windows.length,0)
 }
})
test('unknown principal cannot replay earlier percentages, future dates require verification',()=>{
 const {all,update,tick,sync,push}=setup(1)
 delete all[0].auth;update();tick(1000);push(0)
 all[0].usageLimits.windows[0].usedPercent=65;push(0,-900)
 assert.notEqual(sync.display(all)[0].usageLimits.windows[0]?.usedPercent,50)
 push(0,90000)
 assert.equal(sync.display(all)[0].usageLimits.windows.length,0)
})
