const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict')
const fixture=fs.readFileSync('tests/tasks.cjs','utf8').split('async function integration()')[0]
const env=Function('require','__dirname',fixture+';return {make,now,app,dom,T6,data,render,click,all,q,action,tick,r14Rows,r14Matches,r14Source,set:x=>{data=x},project:d=>{detail=d}}')(require,__dirname)
const {make,now,app,dom,T6,data,render,click,all,q,action,tick,r14Rows,r14Matches,r14Source}=env
const local=make('local','parent','p'),remote=make('remote','parent','p')
const child=make('local','child','p','completed',{lineage:{relationshipToParent:'subagent',parentThreadId:'parent'}})
function matches(children,extra={}){
 const input={...data,rows:[local,remote],children,...extra}
 return r14Rows(input).filter(r=>r14Matches(r,{role:'multi'},input)).map(r=>r.key)
}
test('completed collaboration survives open, close and cold re-open, without mixing environments',()=>{
 const expected=['local:parent']
 const value={thread:{id:'parent'},runs:[{id:'r1',status:'completed'}],subagents:[{id:'a',threadId:'parent',runId:'r1',status:'completed',childThreadId:'child'}]}
 const details=new Map([[JSON.stringify(['local:parent','r1']),{stamp:local.updatedAt,value}]])
 assert.deepEqual(matches([child],{details}),expected)
 assert.deepEqual(matches([child]),expected)
 assert.deepEqual(matches([{...child,environmentId:'remote'}]),['remote:parent'])
 assert.deepEqual(matches([{...child,lineage:{relationshipToParent:'fork',parentThreadId:'parent'}}]),[])
 assert.deepEqual(matches([{...child,deletedAt:now}]),[])
 assert.deepEqual(matches([],{details:new Map([[JSON.stringify(['local:parent','r1']),{stamp:local.updatedAt,value:{...value,environmentId:'remote'}}]])}),[])
})
test('delegatedFrom explicitly identifies a parent in a different environment',()=>{
 const foreign={...child,delegatedFrom:{environmentId:'remote',threadId:'parent'}}
 const source=r14Source([local,remote,foreign],new Set(['local\0child']),now)
 assert.deepEqual(matches(source.children),['remote:parent'])
})
test('stalled filter requires verified current-run activity records',()=>{
 const t=make('local','slow','p','running',{updatedAt:now-2400000})
 t.source.latestRunStartedAt=now-2500000
 const detail={thread:{id:'slow'},runs:[{id:'r1',status:'running'}],turnItems:[],subagents:[]}
 const inspect=value=>r14Rows({...data,rows:[t],details:new Map([[JSON.stringify(['local:slow','r1']),{stamp:t.updatedAt,value}]])})[0].diag
 assert.equal(inspect(detail).stalled,true)
 for(const d of [null,{...detail,turnItems:undefined},{...detail,runs:[{id:'old',status:'running'}]},{...detail,runs:[{id:'r1',status:'completed'}]},{...detail,turnItems:[{type:'command_execution',runId:'r1',status:'running'}]}])assert.equal(inspect(d).stalled,false)
})
test('provider-native collaboration without a child shell survives dialog reopening, expires on new run',()=>{
 const close=()=>click(q('[aria-label="关闭任务中心"]'))
 const filter=()=>{
  click(q('button[aria-expanded]'))
  const role=q('select[aria-label="主任务"]')
  assert(role);role.value='multi'
  T6.flushSync(()=>role.dispatchEvent(new dom.window.Event('change',{bubbles:true})))
  return all('.r14-row').map(e=>e.textContent)
 }
 env.set({...data,rows:[local,remote],children:[]})
 env.project({thread:{id:local.id},environmentId:'local',runs:[{id:'r1',status:'completed'}],
   subagents:[{id:'embedded',threadId:local.id,origin:'provider_native',runId:'r1',status:'completed'}],turnItems:[],messages:[]})
 render();click(q('.r14-launch'));click(all('.r14-row').find(x=>x.textContent.includes('local')))
 assert.equal(filter().length,1)
 close();env.project(null);click(q('.r14-launch'))
 const remembered=filter();close()
 assert.equal(remembered.length,1);assert.match(remembered[0],/local/)
 const other={...local,latestRun:{...local.latestRun,runId:'r2'},source:{...local.source,latestRunId:'r2'}}
 env.set({...data,rows:[other,remote],children:[]})
 render();click(q('.r14-launch'));assert.equal(filter().length,0);close()
})
test('archive acknowledgement wins over navigation failure, no repeats or further mutations',async()=>{
 let calls=0,kind='failure'
 const actionFn=async(t,op,confirm)=>{
  calls++
  if(kind!=='missing'){confirm();confirm()}
  if(kind==='throw')throw Error('navigation')
  return {_tag:kind==='failure'?'Failure':'Success'}
 }
 env.set({...data,rows:[local,remote],action:actionFn})
 render();click(q('.r14-launch'));click(action('multi'))
 for(const mode of ['failure','throw','missing','ok']){
  calls=0;kind=mode;click(action('page'));click(action('archive'));await tick()
  const status=q('.r14-board footer [role=status]').textContent
  assert.equal(calls,mode==='ok'?2:1)
  assert(status.includes('已确认 '+(mode==='ok'?2:mode==='missing'?0:1)+' 条'),status)
  if(mode!=='ok')assert.match(status,/停止/)
  if(mode==='failure'||mode==='throw')assert.match(status,/跳转|后续操作/)
 }
})
test.after(()=>{T6.flushSync(()=>app.unmount());dom.window.close()})
