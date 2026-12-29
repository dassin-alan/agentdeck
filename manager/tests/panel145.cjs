const fixture=require('fs').readFileSync('tests/center.cjs','utf8').split("async function run(){")[0]
async function run(){
 window[Symbol.for('t3.r144.load')]=new Map([['e',new Map([['a',2],['opencode',1]])]])
 const time=Date.now()+3600000
 rows[3].pools=[{left:0,reset:time,win:{kind:'session',label:'Neon'}},{left:80,reset:time,win:{kind:'session',label:'Helium'}}];rows[3].partialUse=true
 rows[0].nextReset=time;rows[1].nextReset=time-300000
 paint();await wait();await wait()
 assert.match(find('.r145-pools').textContent,/Helium.*80%/)
 click(label('显示'));await wait();click(label('极简模式'));await wait()
 expanded=false;paint();await wait()
 assert.match(find('.r145-mini').textContent,/A1.*A2/);click(find('.r145-mini'));await wait()
 let event;window.addEventListener('r14:open',e=>event=e.detail)
 click(find('.r144-summary'));await wait();click(find('.r144-line'));assert.deepEqual(event,{mode:'load',env:'e',id:'a'})
 assert.match(find('.r144-info').textContent,/Go/)
 window.dispatchEvent(new window.CustomEvent('r145:quota',{detail:{mode:'reset'}}));await wait()
 assert.match(find('.t3cq-row').textContent,/T2/);assert.deepEqual(refreshes,[]);assert.deepEqual(calls,[])
 flushSync(()=>root.unmount());dom.window.close();console.log('PASS Gemini pools, compact disclosure, active override, load navigation and no refresh')
}
Function('require',fixture+';return ('+run.toString()+')()')(require).catch(e=>{console.error(e);process.exit(1)})
