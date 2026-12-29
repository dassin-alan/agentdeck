const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom')
const dom=new JSDOM('<body><main></main></body>',{url:'http://localhost/',pretendToBeVisual:true})
for(const k of ['window','document','HTMLElement','localStorage','CustomEvent','Event','innerWidth','innerHeight'])global[k]=dom.window[k]
const Z=require('react'),root=require('react-dom/client').createRoot(document.querySelector('main'))
const {flushSync}=require('react-dom'),h=Z.createElement
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const file=asset('ChatView'),dock=asset('usagePagePreferences')
const code=file.slice(file.indexOf('function r8Router('),file.indexOf('function LocalQuotaDock('))
const {Control,bind}=Function('Z',code+'\nreturn {Control:R8Control,bind:r8Context}')(Z)
const {QuotaView,r9Summary}=Function('Q',dock.slice(dock.indexOf('function quotaInfo('),dock.indexOf('const t3QuotaHubs='))+dock.slice(dock.indexOf('function r9Summary'),dock.indexOf('function WorkspaceQuotaCard'))+dock.slice(dock.indexOf('function QuotaDualLine'),dock.indexOf('function LocalQuotaPanel'))+';return {QuotaView,r9Summary}')(Z)
const ps=['a','b','c','antigravity_2','antigravity_3'].map((id,i)=>({driver:i<3?'codex':'antigravity',instanceId:id,displayName:i<3?'T'+(i+1):'A'+(i-2),auth:{status:'authenticated',email:id+'@example.invalid',workspaceId:'synthetic'},status:'ready',installed:true,enabled:true,models:[{slug:'m'}],usageLimits:{checkedAt:new Date().toISOString(),windows:['session','weekly'].map(kind=>({id:i<3?kind:'gemini-'+kind,kind,usedPercent:25,resetsAt:new Date(Date.now()+601000).toISOString()}))}}))
const rows=ps.map((p,i)=>({key:JSON.stringify(['e',p.instanceId]),name:p.displayName,session:{kind:'session',value:75},weekly:{kind:'weekly',value:75},desc:'detail',active:i===0,gemini:i>=3}))
const calls=[],refreshes=[],sync={manual:id=>refreshes.push(id),progress:new Map(ps.map(p=>[p.instanceId,{}])),count:5}
const ctx={key:'k',thread:'t',env:'e',project:'p',ready:true,empty:false,draft:false,providers:ps,actual:'b',sync:async()=>{},currentPolicy:()=>null}
const sel={instanceId:'a',model:'m'}
let expanded=true
function paint(){const cb=bind((...args)=>{calls.push(args);return true},ctx)
 flushSync(()=>root.render(h(Z.Fragment,null,h(Control,{key:ctx.key,pick:cb,selection:sel}),h(QuotaView,{env:'e',r8Thread:'t',providers:ps,rows,synced:sync,active:rows[0],open:expanded,setOpen:v=>{expanded=v;queueMicrotask(paint)},hasCodex:true,hasGemini:true,online:true,summary:{session:"75%",weekly:"75%"}}))))}
const wait=()=>new Promise(r=>setTimeout(r,140))
const find=x=>document.querySelector(x)
const click=x=>{assert(x,'missing control');flushSync(()=>x.click())}
const label=l=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent===l)
async function run(){
 window.confirm=()=>true
 const rr=ps.slice(0,3).map((p,i)=>({key:rows[i].key,env:'e',at:Date.now()+i,session:{left:i*20,reset:Date.now()+50000},weekly:{left:80,reset:Date.now()+50000}}))
 assert.deepEqual(r9Summary([ps[0],{...ps[1],auth:ps[0].auth},ps[2]],rr,true).session,{n:2,pct:'30%'})
 paint();await wait();await wait()
 assert.equal(document.querySelectorAll('.t3cq-gemini input').length,0)
 assert.equal(document.querySelectorAll('.r9-id input').length,3)
 assert(find('.t3cq-current').textContent.includes('T2'));assert(find('.r13-route').textContent.includes('下次 T1'))
 click(find('.t3cq-gemini .r9-cell'));await wait()
 assert(find('.r13-detail').textContent.includes('gemini-session'))
 assert.equal(find('.t3cq-gemini').getAttribute('data-health'),'正常')
 assert.match(find('.r13-detail').textContent,/更新于/)
 assert.equal(document.querySelectorAll('.r132-choice button').length,8)
 click(find('.r132-choice button'))
 assert.equal(find('.r132-choice button').getAttribute('aria-pressed'),'true')
 click(label('只刷新 A1'));assert.deepEqual(refreshes,['antigravity_2'])
 click(find('.r9-mode'));await wait()
 assert(find('.r13-policy'));assert.equal(localStorage.getItem('t3.r8.project.["e","p"]'),null)
 click(find('.r9-id input'));await wait()
 const cfg=()=>JSON.parse(localStorage.getItem('t3.r8.project.["e","p"]')),old=cfg()
 const choice=find('[aria-label="选号策略"]')
 choice.value='long';flushSync(()=>choice.dispatchEvent(new Event("change",{bubbles:true})));await wait()
 assert.equal(cfg().strategy,'long');assert.deepEqual(cfg().allowed,old.allowed);assert.deepEqual(cfg().grants,old.grants);assert(!cfg().enabled)
 click(label('保留'));await wait();assert.deepEqual(cfg().reserve,old.allowed)
 assert.equal(calls.length,0)
 assert(!JSON.stringify(localStorage).includes('example.invalid'))
 assert(localStorage.getItem('t3.r13.quota.samples'))
 // Enable routing for two synthetic identities, selecting A for the next task while B actually runs.
 const registry=()=>[...window.__t3R9.get(JSON.stringify(['e','t'])).values()][0]
 const grants=registry().rows.slice(0,2)
 localStorage.setItem('t3.r8.project.["e","p"]',JSON.stringify({enabled:true,allowed:grants.map(x=>x.key),grants:Object.fromEntries(grants.map(x=>[x.key,x.scope]))}))
 ctx.running=true;ctx.busy=true
 paint();await wait()
 assert.equal(registry().backupId,'a')
 assert.equal(registry().policy.backupCount,1)
 ctx.runs=[{id:'running-id',providerInstanceId:'b',ordinal:1,status:'running',modelSelection:{model:'other'}}]
 paint();await wait()
 assert.equal(registry().backupId,undefined)
 assert.equal(registry().policy.backupCount,0)
 ctx.runs=[];paint();await wait()
 assert.match(find('.r13-route').textContent,/当前 T2 → 下次 T1 · 预计候选 T1/)
 assert.equal(calls.length,0)
 ctx.actual='missing'
 paint();await wait()
 assert.equal(registry().backupId,undefined);assert.equal(registry().policy.backupCount,0)
 ctx.actual='b';ps[1].usageLimits.windows[0].usedPercent=85
 ctx.providers=[...ps];paint();await wait()
 assert.equal(registry().low,true)
 assert.equal(find('.t3cq-row[data-active=yes]').getAttribute('data-health'),'低额度')
 click(label('恢复记录'));await wait()
 assert.match(find('.r9-foot').textContent,/核对在途操作/)
 assert.doesNotMatch(find('.r9-foot').textContent,/已接手/)
 assert.match(find('.r13-low').textContent,/已到切换线/)
 assert.equal(calls.length,0)
 const main=asset('main')
 const preview=main.slice(main.indexOf('function r13Jump('),main.indexOf('function R13Preview('))
 const fn=file.slice(file.indexOf('function useR13Jump('))
 const jump=Function("Z",preview+fn+";return {send:r13Jump,hook:useR13Jump}")(Z)
 let scrolled=0,focused=0,opened=null
 const data={runs:[{id:'demo'}],messages:[{role:'assistant',runId:'demo',text:'C:/fake/ignore',attachments:[{id:'synthetic-file',name:'sample.txt'}]}]}
 function Mounted({id}){jump.hook('e',id,data,()=>scrolled++,()=>focused++,f=>opened=f.id);return null}
 flushSync(()=>root.render(h(Mounted,{id:'a'})))
 const test={environmentId:'e',id:'b',source:{latestRunId:'demo'}}
 const schedule=global.setTimeout
 try{
  global.setTimeout=(f,n,...rest)=>n===8050?null:schedule(f,n,...rest)
  jump.send(test,'focus');assert.equal(focused,0)
  flushSync(()=>root.render(h(Mounted,{id:'b'})))
  assert.equal(focused,1);assert.equal(scrolled,0)
  jump.send(test,'end');assert.equal(scrolled,1)
  jump.send(test,'file');assert.equal(opened,'synthetic-file')
  jump.send({...test,source:{latestRunId:'other'}},'focus');assert.equal(focused,1)
 }finally{global.setTimeout=schedule}
 flushSync(()=>root.unmount());dom.window.close()
 console.log('PASS React account center: distinct current vs next, view-only A1/A2, per-account refresh, unchanged grants, explicit strategy/reserve, local numeric history')
}
run().catch(e=>{console.error(e);process.exit(1)})
