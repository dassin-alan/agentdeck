const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {JSDOM}=require('jsdom'),dom=new JSDOM('<body><div id="root"></div></body>',{url:'http://localhost/',pretendToBeVisual:true})
for(const k of ['window','document','navigator','localStorage','CustomEvent','Event','HTMLElement'])if(!global[k])global[k]=dom.window[k]
const Z=require('react'),T6=require('react-dom'),app=require('react-dom/client').createRoot(document.querySelector('#root')),h=Z.createElement
const dev=!fs.existsSync('build_v2.json')
const mod=name=>fs.readFileSync(path.join(__dirname,'../core/'+name+'.js'),'utf8')
const home=dev?'':fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith('main-')),'utf8')
const code=dev?['shelf','tree','preview','tasks'].map(mod).join('\n')+'\nconst r14CSS="",r14HasTree=true;':home.slice(home.indexOf('/* R12 ·'),home.indexOf('function J_e(e){'))
const LX=t=>t.environmentId+':'+t.id,ma=(environmentId,threadId)=>({environmentId,threadId})
let reads=[],archived=0,allow=true,opened=[],detail=null
const ctx={Z,T6,LX,vg:()=>({activeThreads:[],pinnedThreads:[]}),Cv:()=>null,ma,r12Flags:{tasks:true,work:false,done:false},Bh:{quietThreadAtom:r=>r},w:(r,f=x=>x)=>{reads.push(r);return f(detail?{environmentId:r.environmentId,projection:detail}:null)}}
const {r14Source,r14Rows,r14Matches,R14Tasks,r14Safe}=Function(...Object.keys(ctx),code+';return {r14Source,r14Rows,r14Matches,R14Tasks,r14Safe}')(...Object.values(ctx))
const now=Date.now(),make=(env,id,projectId,status='completed',ext={})=>({environmentId:env,id,projectId,title:env+' 测试 '+id,providerInstanceId:'a',latestRun:{runId:'r1',status},source:{latestRunId:'r1',status,latestRunStartedAt:now-600000,latestRunCompletedAt:status==='completed'?now-2000:null},updatedAt:now-3000,...ext})
const a=make('local','same','demo'),b=make('remote','same','demo'),c=make('local','three',null,'running'),d=make('local','four','other','running',{hasPendingApprovals:true})
let data={rows:[a,b,a,c,d,make('local','old','x','completed',{archivedAt:now}),make('local','moved','x','completed',{source:{movedTo:{}}}),make('local','later','x','completed',{snoozedUntil:now+60000}),make('local','settled','x','completed',{settledOverride:'settled'})],children:[],projects:new Map(),labels:new Map([['remote:demo','远端'],['local:demo','本地']]),entries:new Map(),envNames:new Map(),connected:['local','remote'],route:LX(a),scope:new Set(['local:demo']),now,prefs:{},open:(e,i)=>opened.push([e,i]),can:()=>allow,confirm:async()=>true,action:async(t,kind,callback)=>{if(kind==='archive'){archived++;callback()}return {_tag:'Success'}}}
const remoteChild=make('remote','worker','demo','running',{lineage:{relationshipToParent:'root'}})
const sleeping=make('local','later','demo','running',{lineage:{relationshipToParent:'subagent'},snoozedUntil:now+90000})
const sources=r14Source([remoteChild,sleeping],new Set(['remote\0worker']),now)
assert.deepEqual(r14Rows({...data,...sources,native:true},true).map(x=>x.key),['remote:worker'])
const list=r14Rows(data)
assert.equal(list.length,4);assert.equal(new Set(list.map(i=>i.key)).size,4)
const match=f=>list.filter(x=>r14Matches(x,f,data))
assert.equal(match({tab:'done'}).length,2)
assert.equal(match({project:'current'}).length,1)
assert.equal(list.filter(x=>r14Matches(x,{project:'current'},{...data,scope:null})).length,0,'saved scope must not expand to all projects')
assert.deepEqual(list.filter(x=>r14Matches(x,{project:'current'},{...data,scope:null,current:'remote:demo'})).map(x=>x.t),[b])
assert.equal(match({project:'none'})[0].t,c)
assert.equal(match({query:'远端',env:'remote',tab:'unread'})[0].t,b)
assert.equal(match({tab:'pending'})[0].t,d)
assert.equal(match({tab:'work'})[0].t,c)
assert.equal(match({tab:'today'}).length,2)
assert.equal(match({from:'2099-03-01'}).length,0)
assert(!r14Safe(match({tab:'work'})[0],'archive',data))
const render=()=>T6.flushSync(()=>app.render(h(R14Tasks,data)))
const click=x=>{assert(x);T6.flushSync(()=>x.click())}
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const action=k=>q('[data-op="'+k+'"]')
const tick=()=>new Promise(r=>setTimeout(r,80))
async function integration(){
 render()
 assert.equal(reads.length,0);click(q('.r14-launch'));assert(q('dialog[open]'))
 assert.equal(all('.r14-row').length,4);assert.equal(reads.length,0)
 click(q('[data-tab="done"]'));assert.equal(all('.r14-row').length,2)
 click(all('.r14-row').find(x=>x.textContent.includes('远端')))
 assert.equal(reads.at(-1).environmentId,'remote')
 detail={thread:{id:'same'},runs:[{runId:'old'}],messages:[{role:'assistant',runId:'old',text:'stale-result'}]}
 render();assert(!document.body.textContent.includes('stale-result'))
 click(action('open'));assert.deepEqual(opened,[['remote','same']]);assert(!q('dialog[open]'))
 click(q('.r14-launch'));click(q('[data-tab="done"]'));click(action('multi'));click(action('page'))
 assert.equal(all('.r14-list input:checked').length,2)
 click(q('[data-tab="pending"]'));assert.equal(all('.r14-list input:checked').length,0)
 click(q('[data-tab="done"]'));click(action('page'));allow=false;click(action('archive'));await tick();assert.equal(archived,0)
 allow=true
 data={...data,confirm:async()=>{a.source.latestRunId='changed';render();return true}}
 render();if(!all('.r14-list input:checked').length)click(action('page'))
 click(action('archive'));await tick();assert.equal(archived,1)
 let prompts=0,unpins=0
 b.pinnedAt=now;data={...data,confirm:async()=>{prompts++;return false},action:async()=>{unpins++;return {_tag:'Success'}}}
 render();click(action('page'));click(action('unpin'));await tick()
 assert.equal(prompts,1);assert.equal(unpins,0)
 T6.flushSync(()=>app.unmount());dom.window.close()
 if(!dev){
  assert(home.includes('action:r14-tasks')&&home.includes('r12Flags.tasks&&')&&home.includes('r14Source('))
  assert(home.includes('const data=useR14Detail(ref)'))
 }
 console.log('PASS tasks cross-environment/project, same IDs, no project, states, guards, lazy details, stale result, jump, filter exclusion, drift and permission')
}
integration().catch(e=>{console.error(e);process.exit(1)})
