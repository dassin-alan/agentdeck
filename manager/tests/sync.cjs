const fs=require('fs'),assert=require('node:assert/strict')
let state={projects:{other:{enabled:true}},pins:['other']}
const run=Function("navigator","localStorage","r8Seen",fs.readFileSync('src/sync.js','utf8')+';return c=>{r11Sync(c,e=>{throw Error(e)});return r11SyncQueue}')({}, {getItem:k=>k.includes('pin')?'true':'{"enabled":true,"allowed":["b"]}'},new Map())
run({env:"local",key:"k",thread:"test",project:"p",currentPolicy:()=>JSON.stringify(state),sync:async a=>{state=JSON.parse(a.input.patch.r11Policy);return {_tag:"Success"}}}).then(()=>{assert(state.projects.other.enabled&&state.projects.p.enabled);assert.deepEqual(state.pins,['other','test']);console.log('PASS scoped project and thread sync')})
