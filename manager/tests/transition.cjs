const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const ui=fs.readFileSync(path.join(__dirname,'../evidence/ChatView-C7QGXF8Z.mjs'),'utf8')
const code=ui.slice(ui.indexOf('function tS(e,t,n,r,i'),ui.indexOf('function nS(e,t){',ui.indexOf('function tS(e,t,n,r,i')))
const events=[]
function select(deny=false,strip=false){
 const mk=Function('hl','$s','Ni','si','Pa','vd','Z9','Xu','Bu','t_','uo',code+';return tS')
 const noop=()=>{}
 const f=mk(noop,noop,(_id,_s,_n,m)=>m,()=>false,{getState:()=>({getComposerDraft:()=>null})},()=>false,()=>[{id:'reasoningEffort',value:'low'}],o=>strip?{...o,options:[]}:o,(instanceId,model,options)=>({instanceId,model,options}),()=>deny?{title:'blocked'}:null,{add:noop})
 return f({modelSelection:{instanceId:'a',model:'m'}},{},[{instanceId:'b',driver:'codex',models:[{slug:'m'}]}],true,null,noop,null,{},true,noop,{},(_,s)=>events.push(s),()=>events.push('sticky'))
}
const from={model:'m',instanceId:'a',options:[{id:'reasoningEffort',value:'ultra'}]},meta={r8:{from}}
assert.equal(select()('b','m',meta),true)
assert.deepEqual(events,[{...from,instanceId:'b'}])
select(true)('b','m',meta);select(false,true)('b','m',meta)
assert.equal(events.length,1)
select()('b','m')
assert.equal(events[2],'sticky')
assert.equal(events[1].options[0].value,'low')
console.log('PASS native selection, manual preference, incompatible option and no silent effort downgrade')