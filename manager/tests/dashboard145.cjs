const fs=require('fs'),assert=require('assert/strict'),test=require('node:test')
const main=fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith('main-')),'utf8')
const {r145Metric:metric,r145Issue:issue,r145Diff:diff,r145Batch:batch,r145Eligible:eligible,r145Key:key,r14Summarize:summary}=Function('LX','Cv','r12Flags',main.slice(main.indexOf('/* R12 ·'),main.indexOf('function J_e(e){'))+';return {r145Metric,r145Issue,r145Diff,r145Batch,r145Eligible,r145Key,r14Summarize}')(t=>t.environmentId+':'+t.id,()=>null,{})
const t={id:'x',environmentId:'e',providerInstanceId:'a',source:{latestRunId:'r',status:'completed'}}
const base={t,state:'done',group:'done',online:true,now:2000,start:100,finished:500,end:1900,stampDay:'昨天',account:'A1',endDay:'今天'}
test('ranking uses execution, excludes unknowns from the top, checks seven keys',()=>{
 assert.equal(metric(base,'duration'),400);assert.equal(metric({...base,finished:0},'duration'),null)
 assert.equal(metric({...base,state:'running'},'running'),1900);assert.equal(metric(base,'started'),100)
 assert.equal(metric(base,'latest'),1900);assert.equal(metric(base,'waiting'),null)
 assert.equal(metric({...base,stats:{subs:0}},'subs'),0);assert.equal(metric(base,'tools'),null)
 assert.deepEqual(summary([{...base,finished:0},base],{sort:'duration'},'all',{}).list[0],base)
})
test('same name distinct IDs, yesterday, disconnected',()=>{
 const other={...base,t:{...t,environmentId:'remote'},online:false}
 assert.deepEqual(summary([base,other],{account:key(t),day:'yesterday'},'all',{}).list,[base])
 assert.deepEqual(summary([base,other],{},'issues',{}).list,[other])
})
test('issues show no false alarms for ordinary waits',()=>{
 for(const state of ['approval','input','login','limit','reset','failed'])assert(issue({...base,state}))
 assert(!issue({...base,state:'waiting',diag:{waiting:true}}))
 assert.match(issue({...base,diag:{ackPending:true}}),/回执/)
 assert.match(issue({...base,diag:{stalled:true}}),/停滞/)
 assert.match(issue({...base,t:{...t,handoff:{state:'failed'}}}),/交接/)
})
test('first snapshot, reconnect, repeated event and separate runs',()=>{
 const box={},row=(version,type)=>({version,type})
 assert.deepEqual(diff(box,[row('e:r','done')]),[])
 assert.deepEqual(diff(box,[]),[]);assert.deepEqual(diff(box,[row('e:r','done')]),[])
 diff(box,[row('e:r2','running')]);assert.equal(diff(box,[row('e:r2','done')]).length,1)
 diff(box,[row('e:r2','running')]);assert.deepEqual(diff(box,[row('e:r2','done')]),[])
})
test('stop on missing receipt, partial failure, scope barrier',async()=>{
 const called=[],job=async i=>{called.push(i);return [{_tag:'Success'},{_tag:'Failure'},null][i]}
 const result=await batch([0,1,2,3],job);assert.deepEqual(called,[0,1,2]);assert.deepEqual(result.ok,[0]);assert.equal(result.failed,1);assert.equal(result.unknown,1);assert.equal(result.left,1)
 const b=await batch([0,1,2],i=>i?'stop':'skip');assert.equal(b.skip,1);assert.equal(b.left,2)
})
test('preflight protects new work, unread, pinned, offline and follow-up',()=>{
 const d={connected:['e'],can:()=>true,prefs:{}}
 for(const a of [{unread:true},{state:'running'},{activeMulti:true},{online:false},{t:{...t,pinnedAt:1}},{state:'follow'}])assert.equal(eligible({...base,...a},d),false)
})
test('palette actions and native settle adapter present',()=>{
 assert(main.includes('action:r145-timeline'));assert(main.includes('undo?M(ref):j(ref)'))
})
