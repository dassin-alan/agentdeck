const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const u=asset("usagePagePreferences"),rt=asset("runtimeLayer"),m=asset("main"),v=asset("ChatView")
const take=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)}
const fmt=Function(take(u,'function r9Summary(','function r13Trend(')+';return r143Percent')()
for(const k of [5,15,20,25,30,35,40,45])test("distinguish threshold "+k,()=>{
 assert.equal(fmt(k),k+'%')
 for(const delta of [.4,.04,.001,-.4,-.04,-.001])assert.notEqual(fmt(k+delta),fmt(k))
})
test('no follower code or layout reads',()=>assert(!m.includes('function moveHoverPill(')))
test('hover preview controls',()=>assert(asset("SettingsPanels").includes("t3.r1431.preview")))
test("preview animation exclusive",()=>{
 const {JSDOM}=require('jsdom'),w=new JSDOM('<body></body>',{runScripts:"outside-only",pretendToBeVisual:true}).window
 try{
 w.eval(take(m,'/*R143_MOTION_BEGIN*/','/*R143_MOTION_END*/'));const api=w.__t3R143Motion;api.flushHydration()
 const el=w.document.createElement('aside');el.className='r13-preview';el.setAttribute("role","dialog");w.document.body.appendChild(el)
 return new Promise(resolve=>setImmediate(resolve)).then(()=>{const events=api.stats().events;api.dispose();assert.equal(events.M30,1);assert(!events.M31)}).finally(()=>w.close())
 }catch(e){w.close();throw e}
})
test('running vs uncertain and timed out',()=>{
 const f=Function(take(rt,'function r142Time(','function r113Config(')+';return r1431ToolReason')()
 const item={type:'command_execution',runId:'a',status:'failed',completedAt:Date.now(),exitCode:1}
 const reason=(...list)=>f(list,new Set(['a']))
 assert.equal(reason({...item,status:'running'}),'tools')
 assert.equal(reason({...item,output:'ETIMEDOUT'}),'tool_timeout')
 assert.equal(reason({...item,output:'结果未知'}),'tool_review')
 assert.equal(reason({...item,status:'running'},{...item,output:'connection reset'}),'tool_review')
 assert.equal(reason({...item,runId:"b",output:"ETIMEDOUT"},{...item,status:'running'}),'tools')
 assert(rt.includes('r1431ToolReason(w.turnItems,r113Chain(w,r))'))
 assert(v.includes('r1431ToolReason(c.items')&&u.includes('tool_timeout:')&&u.includes('tool_review:'))
})
test('hide depleted, stale, no permission and cooling but preserve current and valid Gemini',()=>{
 const show=Function(take(u,"function r9Summary(","function r13Trend(")+";return r1431Usable")()
 const row={key:'["e","b"]',session:{value:90},weekly:{value:5}}
 const a={enabled:true,policy:{readyIds:['b']},rows:[{id:'b',manual:true}]}
 assert(show(row,a,true));assert(!show(row,a,false))
 for(const k of ['session','weekly'])for(const value of [0,null])assert(!show({...row,[k]:{value}},a,true))
 assert(!show(row,{...a,policy:{readyIds:[]}},true))
 assert(show({...row,gemini:true,weekly:{value:null}},a,true))
 assert(show({...row,weeklyOnly:true,session:{value:null}},a,true))
 assert(!show({...row,muted:true},a,true))
 assert(u.includes('r===running||r1431Usable('))
})
