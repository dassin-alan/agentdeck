const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const u=asset("usagePagePreferences"),main=asset("main")
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)}
const api=()=>Function(part(u,'function r9Summary(','function WorkspaceQuotaCard(')+';return {r144Metrics,r144Move,r144Order,r144Prefs}')()
const row=(id,s,w,more={})=>({key:JSON.stringify(['e',id]),name:id,session:{value:s},weekly:{value:w},...more})
const rows=[row('a',90,0),row('b',10,80),row('c',75,70),row('d',60,50),row('e',0,55),row('f',55,55),row('g',31,90,{gemini:true}),row('h',null,90,{weeklyOnly:true})]
const ctrl={identity:'b',actualId:'b',enabled:true,policy:{readyIds:['c','h'],cooling:['d']},rows:rows.map((r,i)=>({id:r.name,identity:r.name==='f'?'c':r.name,key:r.name,manual:true,eligible:true}))}
test('distinct authorized ready accounts only',()=>{
 const {r144Metrics}=api(),m=r144Metrics(rows,ctrl,true)
 assert.deepEqual([m.ready,m.cooling,m.empty,m.session,m.weekly],[2,1,2,'75%','80%'])
 for(const extra of [{enabled:false},{locked:true},{mismatch:true},{pinned:true}]){
  const v=r144Metrics(rows,{...ctrl,...extra},true)
  assert.equal(v.ready,0);assert.equal(v.session,'—')
 }
 assert.equal(r144Metrics(rows,ctrl,false).ready,0)
 assert.equal(r144Metrics(rows,null,true).ready,0)
 assert.equal(r144Metrics(rows.map(r=>({...r,muted:true})),ctrl,true).ready,0)
})
test('manual order within group, immutable, keyboard or drag',()=>{
 const {r144Order,r144Move}=api(),before=JSON.stringify(rows)
 const order=r144Move(rows,'b','d')
 assert.deepEqual(order.slice(0,4),['a','c','d','b'])
 assert.deepEqual(r144Order(rows,order).map(r=>r.name),['a','c','d','b','e','f','h','g'])
 assert.equal(r144Move(rows,'a','g'),null);assert.equal(r144Move(rows,'missing','a'),null)
 assert.equal(JSON.stringify(rows),before)
 assert.deepEqual(r144Order(rows,['d','d','unknown']).map(r=>r.name),['d','a','b','c','e','f','h','g'])
})
test('preference validation',()=>{
 const {r144Prefs}=api()
 for(const bad of [null,{},[],{sort:'unknown',compact:1,order:{}}]){
  const result=r144Prefs(bad);assert.equal(result.sort,'default');assert.deepEqual(result.order,[]);assert.equal(result.compact,false)
 }
})
test('visible work by environment, account and thread',()=>{
 const counts=Function(part(main,'function r144CountLoad(','function R144Load(')+';return r144CountLoad')()
 const t=(id,status,env='e')=>({id,source:{status,providerInstanceId:'a'},environmentId:env})
 const v=counts([t('1','running'),t('1','running'),t('2','starting'),t('3','completed'),t('4','running','x'),t('5','preparing','z'),{...t('6','running'),deletedAt:1},t('7','queued'),{...t('8','running'),archivedAt:1},{...t('9','running'),settledOverride:'settled'},{...t('10','running'),handoff:{state:'departed'}}],['e','x'])
 assert.equal(v.get('e').get('a'),2);assert.equal(v.get('x').get('a'),1);assert(!v.has('z'))
})
