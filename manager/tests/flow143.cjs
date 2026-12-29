// Extract the same modules shipped in the candidate. No profiles or live operations.
const pre=require('fs').readFileSync('tests/r142.cjs','utf8').split('for(const [label,dt]')[0]
const {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}=Function('require',pre+';return {fs,assert,test,asset,rt,chat,owner,take,utc,fixture,scenario,eff,r11Worker,r11Guard,r113Chain,front,now,iso,fail}')(require)

const u=asset('usagePagePreferences')
const confirmed=Function(take(u,'function r143ConfirmedTransfer(','function useR143Transfer(')+';return r143ConfirmedTransfer')()
for(const line of [15,20,25,30,35,40])for(const extra of [-.1,0,.1,5])test('handoff threshold '+line+' delta '+extra,()=>{
 const x=scenario()
 x.cfg.threshold=line;x.providers[0].usageLimits.windows[0].usedPercent=100-(line+extra)
 x.tick();x.tick()
 if(extra>0){assert.equal(x.calls.length,0);return}
 assert.equal(x.calls.length,1);assert.match(x.calls[0].commandId,/^r143-cut:/)
 x.end();x.tick();x.tick()
 assert.deepEqual(x.calls.map(v=>v.type),['run.interrupt','message.dispatch'])
 const cmd=x.calls.at(-1)
 assert.equal(cmd.manualContinuationOfRunId,x.run.id)
 assert.deepEqual(cmd.modelSelection,{...x.run.modelSelection,instanceId:'codex_b'})
 assert.equal(cmd.messageId,'r11-resume:'+x.run.id)
})
for(const state of ['ok','queued','waiting','completed','failed','missing','old','wrong','noStart','noAck','otherThread','sameAccount','model','options','duplicate'])test('transfer display '+state,()=>{
 const old={id:'x',ordinal:1,status:'interrupted',providerInstanceId:'a',modelSelection:{model:'m',options:[{id:'level',value:'high'}]}}
 const event={phase:'sent',id:old.id,source:'a',target:'b',at:now}
 const y={...old,id:'y',ordinal:2,manualContinuationOfRunId:old.id,providerInstanceId:'b',status:'running',startedAt:iso(now)}
 const a={parent143:'x',actualId:'b',running:true,confirmed:e=>front.r132Confirmed(e,state==='duplicate'?[old,y,{...y,id:'z'}]:[old,y])}
 if(['failed','queued','waiting','completed'].includes(state))y.status=state
 if(state==='noStart')delete y.startedAt
 if(state==='old')event.at=now-60000
 if(state==='wrong')a.actualId='c'
 if(state==='noAck')event.phase='requested'
 if(state==='otherThread')a.parent143='z'
 if(state==='sameAccount')event.source=event.target
 if(state==='model')y.modelSelection={...old.modelSelection,model:'other'}
 if(state==='options')y.modelSelection={model:'m',options:[]}
 assert.equal(!!confirmed(a,state==='missing'?[]:[event],now),['ok','waiting','completed'].includes(state))
})
const server=fs.readFileSync('evidence/server.mjs','utf8')
const status=server.slice(server.lastIndexOf("function r143ReleaseStatus()"))
for(const mode of ['fresh','older','unverified','malformed','pending','unknown','missing','empty','drift','broken','unexpected','wrong-format','invalid-id'])test('release '+mode,()=>{
 const svc=JSON.parse(fs.readFileSync('build_v2.json')).release
 const data={verified:true,release:svc,format:'agentdeck/1',original:'base-3697f07bf1ca'}
 if(mode==='older'){data.release='0.1.18-R14.3-a2eab913f5f5';data.original='different'}
 if(mode==='unverified')data.verified=false
 if(mode==='malformed')data.release='../other'
 if(mode==='unknown')data.original='na'
 if(mode==='empty')data.release=''
 if(mode==='drift')data.verified='true'
 if(mode==='unexpected')delete data.verified
 if(mode==='wrong-format')data.format='foreign'
 if(mode==='invalid-id')data.release='0.1.18-R14.3-abc'
 const storage={existsSync:()=>mode==='pending',readFileSync:()=>{if(mode==='missing')throw Error('absent');return mode==='broken'?'?':JSON.stringify(data)}}
 const result=Function('process',status+';return r143ReleaseStatus()')({env:{AGENTDECK_BUNDLE:'fake'},getBuiltinModule:k=>k==='node:path'?require(k):storage})
 assert.equal(result.service,svc);assert.equal(result.pending,mode==='pending')
 const known=['fresh','pending','older','unknown'].includes(mode)
 assert.equal(result.disk,known?data.release:null)
 assert.equal(result.rollback,known&&!['unknown','older'].includes(mode)?'stock 0.1.18':null)
 assert.deepEqual(Object.keys(result).sort(),['disk','pending','rollback','service'])
})

test('no default lookup in the desktop profile',()=>{
 const result=Function('process',status+';return r143ReleaseStatus()')({env:{},getBuiltinModule:k=>k==='node:path'?require(k):{readFileSync(){throw Error('unexpected read')}}})
 assert.equal(result.disk,null)
 assert.equal(result.rollback,null)
})
