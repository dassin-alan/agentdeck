// Same real React controller and account fixtures as the previous account-center contract.
const fixture=require('node:fs').readFileSync('tests/center.cjs','utf8').split("async function run(){")[0]
async function run(){
 window.confirm=()=>true
 rows[0].hoverHint="T1"
 for(const r of rows.slice(3)){r.session.resetShort="1h35m";r.weekly.resetShort="4d2h"}
 paint();await wait();await wait()
 const all=s=>Array.from(document.querySelectorAll(s)),order=()=>all(".t3cq-row").map(r=>r.textContent.slice(0,2))
 const prefs=()=>JSON.parse(localStorage.getItem('t3.r144.dock."e"'))
 const policy='t3.r8.project.["e","p"]'
 assert.equal(all('.r144-reset').length,2)
 assert.match(find('.r144-reset').textContent,/5h 重置 1h35m · 周重置 4d2h/)
 assert.equal(find(".t3cq-gemini .t3cq-rst"),null)
 flushSync(()=>find('.t3cq-row').dispatchEvent(new window.MouseEvent('mouseover',{bubbles:true})))
 assert(find('.r144-hint'))
 click(label("显示"));await wait()
 click(label("紧凑模式"));click(find('[aria-label="上移T2"]'));await wait()
 assert.equal(find('.t3cq-root').dataset.compact,'yes')
 assert.equal(prefs().compact,true);assert.equal(prefs().sort,'custom')
 assert.deepEqual(order(),['T2','T1','T3','A1','A2'])
 const drag=(i,j)=>{
  const items=all('.r144-drag'),dataTransfer={setData:(k,v)=>assert.equal(v,'T3')}
  for(const [node,kind] of [[items[i],'dragstart'],[items[j],'dragover'],[items[j],'drop'],[items[i],'dragend']]){
   const event=new Event(kind,{bubbles:true,cancelable:true})
   Object.defineProperty(event,'dataTransfer',{value:dataTransfer})
   flushSync(()=>node.dispatchEvent(event))
  }
 }
 drag(3,4);drag(0,3);await wait()
 assert.deepEqual(order(),['T2','T1','T3','A2','A1'])
 assert.deepEqual(prefs().order,['b','a','c','antigravity_3','antigravity_2'])
 assert.equal(localStorage.getItem(policy),null)
 flushSync(()=>root.render(null));paint();await wait();await wait()
 assert.deepEqual(order(),['T2','T1','T3','A2','A1'])
 assert.equal(find('.t3cq-root').dataset.compact,'yes')
 click(label("显示"));click(label("恢复排序"));await wait()
 assert.equal(prefs().sort,'default');assert.deepEqual(prefs().order,[])
 click(label("返回"))
 const registry=()=>[...window.__t3R9.get(JSON.stringify(['e','t'])).values()][0]
 const grants=registry().rows.slice(0,2)
 const saved=JSON.stringify({enabled:true,allowed:grants.map(x=>x.key),grants:Object.fromEntries(grants.map(x=>[x.key,x.scope]))})
 localStorage.setItem(policy,saved)
 ctx.running=true;ctx.busy=true;rows[2].weekly.value=0
 paint();await wait()
 assert.match(find('.r144-summary').textContent,/可接手 1 · 冷却 0 · 耗尽 1/)
 click(find('.r144-summary'));await wait()
 const info=()=>find('.r144-info').textContent
 assert.match(info(),/全部有效窗口均值.*可接手账号均值.*75%/)
 assert.match(info(),/T2 → 预计接手 · T1/)
 assert.match(info(),/T3额度耗尽/)
 assert.equal(all('.r144-line').length,5)
 const src=asset('main')
 const Load=Function('Z',src.slice(src.indexOf('function r144CountLoad('),src.indexOf('function J_e(e){'))+';return R144Load')(Z)
 const loadRoot=require('react-dom/client').createRoot(document.createElement('div'))
 let redraw=0
 window.addEventListener("r144:load",()=>redraw++)
 const show=()=>flushSync(()=>loadRoot.render(h(Load,{connected:['e'],threads:[{id:'q',environmentId:'e',source:{status:'running',providerInstanceId:'antigravity_3'}}]})))
 show();show();await wait()
 assert.equal(redraw,1);assert.match(info(),/A2Gemini 只读1 项/);assert.match(info(),/A1Gemini 只读0 项/)
 flushSync(()=>loadRoot.unmount());await wait()
 assert.match(info(),/A2Gemini 只读—/)
 click(label('返回'));rows[3].weekly={value:null,caption:"待刷新"}
 click(label('隐藏不可用'));await wait()
 assert(!order().includes('A1'));assert(order().includes('A2'))
 assert(!order().includes('T3'));assert(order().includes('T2'))
 ps[1].usageLimits.windows[0].usedPercent=85
 ctx.providers=[...ps];paint();await wait()
 click(find('.r144-wait'));await wait()
 assert.match(info(),/已完成工具 0 · 在途子任务 0/)
 click(find('.r144-hint'));await wait();assert(!find('.r144-info'))
 assert.equal(localStorage.getItem(policy),saved)
 assert.deepEqual(calls,[]);assert.deepEqual(refreshes,[])
 assert(!JSON.stringify(prefs()).includes('example.invalid'))
 flushSync(()=>root.unmount());dom.window.close()
 console.log('PASS React R14.4: grouped drag & keyboard order, persistence, compact, Gemini resets, counts, current vs predicted, reasons, live load cleanup, unchanged grants and zero routing/refresh calls')
}
Function('require',fixture+'\nreturn ('+run.toString()+')()')(require).catch(e=>{console.error(e);process.exit(1)})
