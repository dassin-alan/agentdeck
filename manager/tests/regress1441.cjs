const fs=require('fs'),assert=require('assert/strict'),test=require('node:test')
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const u=asset('usagePagePreferences'),m=asset('main'),v=asset('ChatView')
function take(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)}
const now=Date.now(),past=now-86400000,t={id:'t',environmentId:'e',source:{status:'interrupted',latestRunId:'r',latestRunStartedAt:past-60000,latestRunCompletedAt:past},lastVisitedAt:past-1000}
let state='{}'
const helpers=Function('LX','Cv','window','localStorage','r12Flags',take(m,'/* R12 ·','function J_e(e){')+';return {r12Action,r12Read,r14Rows,r12Account,t3WorkPartition,getTags:typeof r1441Tags==="function"&&r1441Tags,sub:typeof r1441Subs==="function"&&r1441Subs}')(t=>t.environmentId+':'+t.id,()=>null,{dispatchEvent(){}},{getItem:()=>state,setItem:(k,v)=>state=v},{done:true,work:true})
const gem=Function(take(u,'function workspaceGeminiRows(','function compactQuotaReset(')+';return workspaceGeminiRows')()
function provider(id,left,name){return {driver:'antigravity',instanceId:id,displayName:name,enabled:true,installed:true,usageLimits:{checkedAt:new Date(now).toISOString(),windows:left.map((x,i)=>({kind:'session',id:'gemini-'+i,usedPercent:100-x,resetsAt:new Date(now+60000).toISOString()}))}}}
const visible=Function(take(u,'function r9Summary(','function r13Trend(')+';return r1431Usable')()
for(const vals of [[0,80],[80,0],[0,0],[80,80]])test('pools '+vals,()=>{
 const r=gem('e',[provider('antigravity_2',vals)],now)[0]
 assert.equal(visible({...r,session:{value:r.session.left},weekly:{}},null,true),vals.some(x=>x>0))
 assert.equal(r.pools.length,2)
 assert.equal(r.partialUse,vals.includes(0)&&vals.includes(80))
})
test('shared pool, stale, invalid',()=>{
 const p=provider('antigravity_2',[45,45]);p.usageLimits.windows[1].id='gemini-0'
 assert.equal(gem('e',[p],now)[0].pools.length,1)
 p.usageLimits.windows[1].resetsAt='?'
 assert.equal(gem('e',[p],now)[0].uncertain,true)
 p.usageLimits.checkedAt=new Date(past).toISOString()
 assert.equal(gem('e',[p],now)[0].uncertain,true)
})
for(const n of [undefined,'Gemini','hidden@example.invalid',''])test('consistent label '+n,()=>{
 const ps=[2,3].map(i=>provider('antigravity_'+i,[19],n))
 const entries=new Map([['e',new Map(ps.map(p=>[p.instanceId,p]))]])
 assert.deepEqual(gem('e',ps,now).map(r=>r.name),['A1','A2'])
 assert.deepEqual(ps.map(p=>helpers.r12Account({environmentId:'e',providerInstanceId:p.instanceId},entries)),['A1','A2'])
})
for(const status of ['cancelled','interrupted'])for(const end of [null,past])test(status+' '+end,()=>{
 const item={...t,source:{...t.source,status,latestRunCompletedAt:end}}
 helpers.r12Action([item],'r12-manual')
 const prefs=helpers.r12Read()
 const row=helpers.r14Rows({now,prefs,rows:[item],connected:['e']})[0]
 const shelf=helpers.t3WorkPartition({activeThreads:[item],pinnedThreads:[],snoozedThreads:[],settledThreads:[]},{prefs,now,view:{},limit:10,query:''},null,{}).r12.done[0]
 assert.deepEqual([row.endDay,row.unread,shelf.unread,shelf.duration],['今天',false,false,end?60000:null])
 assert.equal(row.end,shelf.end)
 helpers.r12Action([item],'r12-unread')
 assert.equal(helpers.r14Rows({now,prefs:helpers.r12Read(),rows:[item],connected:['e']})[0].unread,true)
})
test('tag cap, removal, explicit clear',()=>{
 const tags=Array.from({length:10},(_,i)=>'t'+i),f=helpers.getTags
 assert.equal(f(tags,'add','next'),null);assert.deepEqual(f(tags,'remove','t9'),tags.slice(0,-1))
 assert.deepEqual(f(tags,'clear',''),[]);assert.equal(f(tags,'add','  '),null);assert.equal(f(tags,'add','t0'),null)
})
test('preview has explicit lineage and separates unrelated history',()=>{
 const d={thread:{id:'t'},runs:[{id:'old'},{id:'before'},{id:'r',manualContinuationOfRunId:'before'}],subagents:['old','before','r','r'].map(runId=>({id:runId,runId,threadId:'t'}))}
 assert.deepEqual(helpers.sub(t,d,'r'),[1,1,1]);assert.equal(helpers.sub(t,d,'another'),null)
})
for(const dt of [300,301,600,3600])test('live rank '+dt,()=>{
 const loads=new Map([['e',new Map([['b',3],['alias',1]])],['x',new Map([['c',20]])]])
 const f=Function('window','Date',take(v,'function r8Router(','function LocalQuotaDock(')+';return r132Rank')({[Symbol.for("t3.r144.load")]:loads},{now:()=>now+dt*1000})
 const rank=f({env:'e',runs:[]},['b','alias','c'].map(id=>({id,identity:id==='c'?id:'b'})))
 assert.deepEqual([rank.busy.b,rank.busy.c],[4,0])
 loads.get('e').delete('b');loads.get('e').delete('alias')
 assert.equal(f({env:'e'},[{id:'b',identity:'b'}]).busy.b,0)
 assert.equal(f({env:'unknown'},[]).observed,false)
})
