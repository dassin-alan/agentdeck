const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs')
const read=name=>fs.readFileSync(name,'utf8')
const sandbox={Cv:t=>t.status,LX:t=>t.id,qK:()=>null,hc:d=>d.options,D5:{},J:w=>100-w.usedPercent,
 Z:{createElement:(type,p,...children)=>({type,p,children}), useContext:()=>({modelLabel:'Neon'}),useLayoutEffect(){},useState:()=>[null,()=>{}],useRef:()=>({current:null})}}
const {r10Profile,r10Refresh,t3WorkPartition,r6Dispatch,r6Worker,T3PrismEffort,T3PrismRail,workspaceGeminiRows,localQuotaRows}=vm.runInNewContext(
 ['agy_profile','agy_levels','shelf','worker_guard','prism','quota_helpers','v2_ui'].map(x=>read(x+'.js').replace('left:quotaLeft(win)','left:J(win)')).join('\n')+
 '\n;({r10Profile,r10Refresh,t3WorkPartition,r6Dispatch,r6Worker,T3PrismEffort,T3PrismRail,workspaceGeminiRows,localQuotaRows})',sandbox)
const before='{"auth":{"type":"a"},"editor":{"theme":"blue"}}'
assert.equal(r10Profile(before,'{"auth":{"type":"a"}}'),null)
assert.equal(JSON.parse(r10Profile(before,'{"auth":{"type":"b"}}')).editor.theme,'blue')
assert.throws(()=>r10Profile('{','{}'))
const models=new Map([['retired',{}],['gemini',{currentValue:'high'}]])
r10Refresh({models:{availableModels:[{modelId:'gemini-high',name:'Gemini (High)'}]},configOptions:[
 {id:'model',type:'select',currentValue:'other',options:[{value:'other',name:'Other'},{value:'gemini',name:'Gemini'}]},
 {category:'thought_level',type:'select',options:[{value:'high'},{value:'low'}]}]},models)
assert.equal(models.size,1);assert.equal(models.get('gemini').options.length,1);assert.equal(models.get('gemini').currentValue,'high')
assert(r6Worker({lineage:{relationshipToParent:'subagent'}}));assert(!r6Worker({lineage:{relationshipToParent:'root'}}))
assert(r6Dispatch('delegate_task'));assert(!r6Dispatch('t3_thread_read'));assert(!r6Dispatch('t3_thread_transfer',{action:'status'}))
const working={id:1,status:'working'},idle={id:2,status:'done'},waiting={id:3,status:'waiting',runningSubagentCount:1}
const w=t3WorkPartition({pinnedThreads:[working],activeThreads:[working,idle,waiting]})
assert.equal(w.workingThreads.length,2);assert.equal(w.activeThreads[0],idle);assert.equal(w.pinnedThreads.length,0)
const changes=[],traits={selectValue:()=>1,changeSelect:(d,id)=>changes.push(id)}
const options=[{id:1,label:'Low'},{id:2,label:'High'}],descriptor={options},control={kind:'select',descriptor}
assert.equal(T3PrismEffort({control,traits,locked:true}).type,sandbox.qK)
const ui=T3PrismEffort({control,traits});assert.equal(ui.p['data-skin'],'glass')
const input=T3PrismRail(ui.children[1].p).children[1].children.at(-1)
assert.equal(input.p.type,'range');input.p.onKeyDown({key:'End',stopPropagation(){},preventDefault(){}});assert.deepEqual(changes,[2])
const now=Date.now(),providers=['antigravity','antigravity_2','codex'].map((instanceId,i)=>({driver:i===2?'codex':'antigravity',instanceId,enabled:true,installed:true,
 usageLimits:{checkedAt:new Date(now).toISOString(),windows:[{kind:'session',id:'gemini-5h',usedPercent:15+i},{kind:'weekly',id:'gemini-weekly',usedPercent:55}]}}))
const g=workspaceGeminiRows("local",providers,now)
assert.equal(g.length,2);assert.equal(g[0].name,'A1');assert.equal(g[1].name,'A2');assert.equal(g[1].session.left,84)
assert.equal(localQuotaRows(new Map([['local',{serverConfig:{providers}}]]),now)[0].weekly.left,45)
console.log('PASS synthetic profiles, thought levels, R6, shelf, Prism keyboard, A1/A2 and Codex')

