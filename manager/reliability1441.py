from patch import once,source

def apply(c):
    a=c["ChatView"]
    i=a.index('function r104Busy(env)')
    j=a.index('function r132Confirmed(',i)
    a=a[:i]+"""function r104Busy(env){
 const observed=typeof window!=="undefined"&&window[Symbol.for("t3.r144.load")]?.get(env)
 return Object.fromEntries(observed||[])
}
"""+a[j:]
    a=once(a,',r8Active=new Map()','')
    a=once(a,'    for(const [k,v] of r8Active)if(v.end<Date.now())r8Active.delete(k)','')
    i=a.index(' R.useEffect(()=>{\n  if(!c.key)return\n  if(c.running)r8Active.set(')
    j=a.index(' const binding=',i)
    a=a[:i]+""" R.useLayoutEffect(()=>{
  window.addEventListener("r144:load",bump)
  return ()=>window.removeEventListener("r144:load",bump)
 },[bump])
"""+a[j:]
    c["ChatView"]=a
    u=c["usagePagePreferences"]
    i=u.index('  const raw=',u.index('function workspaceGeminiRows('))
    j=u.index('  const d=p.usageLimits',i)
    u=u[:i]+"""   const name=r12Account({providerInstanceId:id,environmentId:env},new Map([[env,new Map([[id,p]])]]))
"""+u[j:]
    shelf=source('shelf.js')
    label=shelf[shelf.index('function r12Account('):shelf.index('function t3WorkPartition(')]
    u=once(u,'function workspaceGeminiCaption(',label+'function workspaceGeminiCaption(')
    u=once(u,'const name=label&&!label.includes("@")?label:id;', 'const name=r12Account({providerInstanceId:id,environmentId:env},new Map([[env,new Map([[id,provider]])]]));')
    u=once(u,'  const read=k=>{',"""   const groups=new Map()
   let uncertain=stale||!!st||!ws.length
   for(const [i,w] of ws.entries()){
    const reset=Date.parse(w.resetsAt),valid=!stale&&reset>now&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100
    const key=JSON.stringify([w.kind,w.poolId??w.quotaPoolId??w.id??i])
    const old=groups.get(key),left=valid?100-w.usedPercent:null
    if(!valid||old&&(old.left!==left||old.reset!==reset))uncertain=true
    if(!old||valid&&(old.left==null||left<old.left))groups.set(key,{left,reset,win:w})
   }
   const pools=[...groups.values()],positive=pools.some(x=>x.left>0)
   const allEmpty=!uncertain&&(!positive||["session","weekly"].some(k=>{
    const group=pools.filter(x=>x.win.kind===k)
    return group.length>0&&group.every(x=>x.left===0)
   }))
   const partialUse=!allEmpty&&positive&&pools.some(x=>x.left===0)
   const unavailable=!p.installed||p.auth?.status==="unauthenticated"
   const read=k=>{""")
    u=once(u,'   const ms=ws.filter(w=>w.kind===k);','   const ms=pools.map(x=>x.win).filter(w=>w.kind===k);')
    u=once(u,'name,gemini:true,at,stale,session,weekly,blocked:weekly?.left===0','name,gemini:true,pools,partialUse,uncertain,unavailable,allEmpty,at,stale,session,weekly,blocked:!partialUse&&weekly?.left===0')
    u=once(u,'return {key:r.key,name:r.name,nextReset:', 'return {key:r.key,name:r.name,pools:r.pools,partialUse:r.partialUse,uncertain:r.uncertain,unavailable:r.unavailable,allEmpty:r.allEmpty,nextReset:')
    u=once(u,'const hoverHint=r.name+" · "+rowAge(r)', 'const hoverHint=r.name+(r.partialUse?" · 部分可用":"")+" · "+rowAge(r)')
    u=once(u,'w.value===0?lb+" 已用尽":','w.value===0?lb+(w.multiple?" 最低剩余 0%":" 已用尽"):')
    c['usagePagePreferences']=u
