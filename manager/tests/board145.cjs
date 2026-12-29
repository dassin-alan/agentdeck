const fixture=require('fs').readFileSync('tests/tasks.cjs','utf8').split('async function integration()')[0]
async function run(){
 global.Event=dom.window.Event;global.CustomEvent=dom.window.CustomEvent
 let log=[],confirmations=[],ok=false
 const clean=make('local','clear','demo','completed',{lastVisitedAt:now})
 const child=make('local','child','demo','running',{lineage:{relationshipToParent:'subagent',parentThreadId:'three'}})
 data={...data,rows:[a,c,d,clean],children:[child],threads:[a,c,d,clean,child],confirm:async msg=>{confirmations.push(msg);return ok},settle:async(t,undo)=>{log.push([t.id,undo]);return {_tag:'Success'}}}
 const emit=detail=>T6.flushSync(()=>window.dispatchEvent(new window.CustomEvent('r14:open',{detail})))
 render();emit({mode:'issues'});assert.equal(all('.r14-row').length,1);assert.match(q('.r14-row').textContent,/审批/)
 click(q('[data-tab="all"]'));click(q('.r14-row'));assert(q('.r145-tl'))
 click(action('multi'));click(action('page'));click(action('settle'));await tick()
 assert.equal(log.length,0);assert.match(confirmations[0],/搞定 1 条/)
 ok=true;click(action('settle'));await tick()
 assert.deepEqual(log,[['clear',false]])
 const settled={...clean,settledOverride:'settled',settledAt:now+1}
 data={...data,threads:[a,c,d,settled,child],rows:[a,c,d]};render()
 click(action('unsettle'));await tick();assert.deepEqual(log.at(-1),['clear',true])
 click(q('[aria-label="关闭任务中心"]'));emit({mode:'load',env:'local',id:'a'})
 assert.equal(all('.r14-row').length,3);assert.match(q('.r14-list').textContent,/子任务/)
 click(action('back'));assert.equal(all('.r14-row').length,3)
 click(q('[aria-label="关闭任务中心"]'));emit({mode:'clean'});assert.equal(log.length,2)
 assert(q('.r14-batch'))
 click(q('[aria-label="关闭任务中心"]'))
 let old=data
 data={...data,route:LX(clean),rows:[clean],threads:[clean],confirm:async()=>{data={...data,route:LX(c),threads:[clean,c]};render();return true}}
 render();click(q('.r14-launch'));click(action('multi'));click(action('page'));click(action('settle'));await tick()
 assert.equal(log.length,2);assert.match(q('footer').textContent,/已停止/)
 click(q('[aria-label="关闭任务中心"]'))
 data={...old,rows:[clean],threads:[clean]};render();click(q('.r14-launch'));click(action('multi'));click(action('page'))
 const field=q('input[aria-label="标签"]'),input=v=>T6.flushSync(()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(field,v);field.dispatchEvent(new dom.window.Event("input",{bubbles:true}))})
 assert(action("label-add").disabled);input("演示");click(action("label-add"));await tick()
 const stored=()=>JSON.parse(localStorage.getItem("t3.r12.results.v1"))
 assert.deepEqual(stored().tags["local:clear"],["演示"])
 click(all("button").find(x=>x.textContent==="撤销标签修改"));await tick()
 assert.equal(stored().tags["local:clear"],undefined)
 click(action("page"));click(action("label-add"));await tick()
 assert.deepEqual(stored().tags["local:clear"],["演示"]);const next=stored();next.tags["local:clear"].push("别处新增");localStorage.setItem("t3.r12.results.v1",JSON.stringify(next))
 click(all("button").find(x=>x.textContent==="撤销标签修改"));await tick()
 assert.deepEqual(stored().tags["local:clear"],["演示","别处新增"])
 T6.flushSync(()=>app.unmount());dom.window.close()
 console.log('PASS issues, lazy timeline, previews, cancellation, safe settle/undo, account link and return')
}
Function('require','__dirname',fixture+';return ('+run.toString()+')()')(require,__dirname).catch(e=>{console.error(e);process.exit(1)})
