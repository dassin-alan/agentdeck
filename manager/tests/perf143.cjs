// Isolated DOM, synthetic values only, no network or provider.
const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),fs=require('node:fs')
const source=fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith('main-')),'utf8')
const start=source.indexOf('/*R143_MOTION_BEGIN*/'),end=source.indexOf('/*R143_MOTION_END*/')
assert(start>0&&end>start)
const w=new JSDOM('<!DOCTYPE html><body></body>',{url:'https://example.invalid/',runScripts:'outside-only',pretendToBeVisual:true}).window
const d=w.document
let requests=0,checked=0,hidden=false
Object.defineProperty(d,'hidden',{get:()=>hidden,configurable:true})
w.fetch=()=>{requests++;throw Error('unexpected call')}
w.XMLHttpRequest=class {constructor(){requests++}}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const verify=(pass,label)=>{assert(pass,label);checked++;console.log('PASS',label)}
const heap=()=>{global.gc();global.gc();return process.memoryUsage().heapUsed}
async function run(){
 await tick()
 const before=heap()
 w.eval(source.slice(start,end));const api=w.__t3R143Motion
 api.flushHydration();await wait(180)
 const initial=api.stats()
 verify(initial.hasMainObserver&&initial.listeners>0,'subscribed')
 verify(initial.activeAnims===0&&initial.scopedObservers===0,'idle')
 for(let i=0;i<100;i++){
  const panel=d.createElement('section')
  panel.className='t3cq-root'
  panel.innerHTML='<span class="t3cq-val"><span class="r143-metric"><span class="r143-roll">86</span>%</span></span>'
  d.body.append(panel);await tick()
  assert.equal(api.stats().scopedObservers,1)
  const digits=panel.querySelector('.r143-roll')
  digits.textContent='72'
  await tick()
  assert.equal(digits.dataset.before,'86')
  assert.equal(digits.nextSibling.data,'%')
  panel.remove();await tick()
  assert.equal(api.stats().scopedObservers,0)
 }
 await wait(650)
 const after=api.stats(),extra=heap()-before
 verify(after.events.M11===100,'one roll per change, no initial roll')
 verify(after.scopedObservers===0,'100 panel mounts and releases')
 verify(after.listeners===initial.listeners,'constant listener count')
 verify(after.timers===0,'timers released')
 verify(after.activeAnims===0,'idle after churn')
 verify(extra<15*1024*1024,'heap under 15 MiB')
 hidden=true;d.dispatchEvent(new w.Event('visibilitychange'))
 api.trigger('settings',d.body)
 verify(api.activeCount()===0&&api.stats().events.M36===after.events.M36,'background suspension')
 hidden=false;d.dispatchEvent(new w.Event('visibilitychange'))
 api.setPrefs({level:'off'});api.trigger('settings',d.body)
 verify(api.stats().events.M36===after.events.M36,'disabled guard')
 verify(requests===0,'no provider or other requests')
 api.dispose()
 verify(!api.stats().hasMainObserver&&api.stats().listeners===0&&api.stats().timers===0&&!w.__t3R143Motion,'full dispose')
 w.close();console.log(JSON.stringify({checks:checked,panels:100,extraHeapBytes:extra,requests}))
}
run().catch(e=>{console.error(e);w.close();process.exitCode=1})
