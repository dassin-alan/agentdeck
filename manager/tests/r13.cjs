const fs=require('node:fs'),assert=require('node:assert/strict')
const asset=k=>fs.readFileSync('evidence/'+fs.readdirSync('evidence').find(x=>x.startsWith(k+'-')),'utf8')
const chat=asset('ChatView'),usage=asset('usagePagePreferences'),runtime=asset('runtimeLayer')
function api(s){const a=s.indexOf('function r8Router(');return Function('r11Digest',s.slice(a,s.indexOf('function r113Config',a))+';return r8Router()')(require('node:crypto').createHash)}
const now=Date.now(),iso=t=>new Date(t).toISOString()
const account=(id,n,minutes)=>({instanceId:id,driver:'codex',installed:true,enabled:true,status:'ready',auth:{status:'authenticated',workspaceId:'example',email:id+'@example.invalid'},models:[{slug:'m'}],usageLimits:{checkedAt:iso(now),windows:['session','weekly'].map(kind=>({kind,usedPercent:100-n,resetsAt:iso(now+minutes*60000)}))}})
async function check(){
 for(const s of [chat,runtime]){
  const router=api(s),ps=[account('a',18,22),account('b',77,50),account('c',65,9)]
  const get=cfg=>router.rows(ps,{model:'m'},now,cfg)
  const raw=await get(null)
  const cfg={enabled:true,allowed:raw.map(x=>x.key),grants:Object.fromEntries(raw.map(x=>[x.key,x.scope])),threshold:20,strategy:'reset'}
  const rows=await get(cfg),ctx={draft:true,empty:true,rank:true}
  assert(rows[0].low5h)
  const pick=()=>router.pick(rows,cfg,ctx)?.id
  assert.equal(pick(),'c');cfg.strategy='long';assert.equal(pick(),'b')
  cfg.strategy='fixed';cfg.allowed.reverse();assert.equal(pick(),'c')
  cfg.reserve=[rows[2].key];assert.equal(pick(),'b')
  cfg.grants[rows[1].key]='other';assert.equal(pick(),undefined)
  ctx.recovery=true;assert.equal(pick(),'c')
  for(const k of ['manual','locked','blocked','pending']){ctx[k]=true;assert.equal(pick(),undefined);ctx[k]=false}
  ps[2].auth.email='other@example.invalid'
  const changed=await get(cfg)
  assert.equal(changed[2].eligible,false);assert.equal(changed[2].left,null)
  assert.equal(router.authorized(changed[2],cfg),false)
  const bad=account('d',92,9);bad.usageLimits.windows[0].resetsAt=iso(now-1)
  assert(router.quota(bad,now).error)
  const wo=account('codex_pro',81,55);wo.usageLimits.windows.shift();assert.equal(router.quota(wo,now).left,81)
  const tricky=account('e',15,23);assert.equal((await router.rows([tricky],{model:'m'},now,{...cfg,threshold:-7}))[0].low5h,true)
 }
 const f=usage.indexOf('function r13Trend(')
 const trend=Function(usage.slice(f,usage.indexOf('function useR13History(',f))+';return r13Trend')()
 const series=Array.from({length:6},(_,i)=>[now-(5-i)*300000,80-i*4,now+3600000])
 assert(trend(series,now).includes('预计'));assert(!trend(series.slice(0,2),now).includes('预计'))
 assert(!trend([...series,[now+1,98,now+7200000]],now+1).includes('预计'))
 assert(!trend(series,now+3900000).includes('预计'))
 const main=asset('main'),part=main.slice(main.indexOf('function r13Final('),main.indexOf('function R13Preview('))
 const final=Function(part+';return r13Final')()
 const data={runs:[{id:'b'}],messages:[{role:'assistant',text:'old',runId:'a'}]}
 assert.equal(final(data,'a'),null);assert.equal(final(data,'b'),null)
 data.messages.push({role:'assistant',runId:'b',text:'demo'});assert.equal(final(data,'b').text,'demo')
 console.log('PASS R13 dual routers, policy, principal, quota windows, trends, final-run preview')
}
check().catch(e=>{console.error(e);process.exit(1)})
