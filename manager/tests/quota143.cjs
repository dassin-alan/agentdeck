// Extract the same modules shipped in the candidate. No profiles or live operations.
const pre=require('fs').readFileSync('tests/r142.cjs','utf8').split('for(const [label,dt]')[0]
const {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}=Function('require',pre+';return {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}')(require)

const u=asset("usagePagePreferences")
const helpers=Function("J",take(u,"function localQuotaRows(","function localQuotaClock(")+take(u,"function workspaceGeminiRows(","function compactQuotaReset(")+take(u,"function r9Summary(","function r13Trend(")+";return {localQuotaRows,workspaceGeminiRows,r9Summary,format:typeof r143Percent==='function'?r143Percent:Math.round}")(w=>Math.round(100-w.usedPercent))
const win=(k,v,dt=600000)=>({kind:k,id:'gemini-'+k,usedPercent:100-v,resetsAt:iso(now+dt)})
const prov=(id,windows,driver='antigravity')=>({driver,instanceId:id,installed:true,enabled:true,auth:{status:'authenticated',workspaceId:'synthetic',email:id},usageLimits:{checkedAt:iso(now),windows}})
for(const k of ['weekly','session'])for(const [v,caption] of [[100,'100%'],[76.4,'76%'],[20,'20%'],[15.4,'15.4%'],[15,'15%'],[1.2,'1.2%'],[0.4,'<1%'],[0.01,'<1%'],[0,'0%']])test(k+' precision '+v,()=>{
 const p=prov("codex_b",[win(k,v),win(k==='session'?'weekly':'session',90)],'codex')
 const [r]=helpers.localQuotaRows(new Map([['local',{serverConfig:{providers:[p]}}]]),now)
 assert(Math.abs(r[k].left-v)<1e-6)
 assert.equal(r.blocked,k==='weekly'&&v===0)
 assert.equal(helpers.format(r[k].left),caption)
 assert.equal(helpers.r9Summary([p],[r],true)[k].pct,caption)
})
for(const k of ['weekly','session'])for(const bad of ['expired','missing','range','null'])for(const order of [0,1])test('Gemini '+k+bad+order,()=>{
 const other=win(k,2);other.id='gemini-alt'
 if(bad==='expired')other.resetsAt=iso(now-5000)
 if(bad==='missing')delete other.resetsAt
 if(bad==='range')other.usedPercent=140
 if(bad==='null')other.usedPercent=null
 const valid=win(k,90)
 const ps=[prov('antigravity_2',order?[valid,other]:[other,valid]),prov('antigravity_3',[win(k,0.4)]),prov('codex_b',[valid],'codex')]
 const rows=helpers.workspaceGeminiRows('local',ps,now)
 assert.equal(rows.length,2)
 const w=rows.find(x=>JSON.parse(x.key)[1]==='antigravity_2')[k]
 assert.equal(w.left,90);assert.equal(w.partial,true)
 assert.equal(helpers.format(rows.find(x=>JSON.parse(x.key)[1]==='antigravity_3')[k].left),'<1%')
})
test('unchanged reason stays visible while observed and expires on disconnect',()=>{
const records=[],db={exec(){},prepare:()=>({run:(thread,run,at,reason,target)=>records.push({thread,run,at,reason,target})})}
const clock={now:()=>clock.t}
const record=Function('r111Journal','Date',take(rt,'function r113Record(','// The handoff sweep')+';return (thread,run,reason)=>{r113Record(thread,run,reason);return typeof r143Observed==="undefined"?null:r143Observed.get(run)}')(()=>db,clock)
const x=scenario()
const props={online:true,rows:[]},binding='test',a={r11:true,enabled:true,rows:[],low:true,running:true,runId:x.run.id,allowed:['a','b'],available:1,explain:front.r112Explain({sync:true,running:true,workers:[],runs:[x.run],items:undefined},x.run,{low5h:true,session:1},{name:'B'},false,false,x.cfg)}
const read=Function('props','binding','a','info','Date',take(u,'const result=info?.binding===binding?info.data:null',' const transfer143=useR143Transfer(')+';return {exact:!!exact,issue}')

 for(const sec of [0,119,120,300]){
 clock.t=now+sec*1000
 const observedAt=record('test',x.run.id,'rate_limit')
 const info={binding,data:{latest:{...records.at(-1),observedAt}},at:clock.t}
 assert.equal(read(props,binding,a,info,clock).issue,'已达到连续切换上限')
 assert(!read({...props,online:false},binding,a,info,clock).exact)
 clock.t+=121000;assert(!read(props,binding,a,{...info,at:clock.t},clock).exact)
 }
 assert.equal(records.length,1)
})
