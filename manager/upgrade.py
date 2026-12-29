from patch import once,source
def upgrade(c):
    from release_spec import HAS_TASKS,FLAGS
    if HAS_TASKS:
        import json
        before=json.dumps(FLAGS[:6],separators=(',',':'))
        after=json.dumps(FLAGS,separators=(',',':'))
        for key in ('main','ChatView','usagePagePreferences','SettingsPanels'):
            c[key]=once(c[key],before+'.map(k=>[k,opts[k]!==false])',after+'.map(k=>[k,opts[k]!==false])')
    if HAS_TASKS:
        from tasks import integrate
        c['main']=integrate(c['main'])
    a=c['ChatView']
    p=source('preview.js')
    a+= '\n'+p[p.index('function r13Final'):p.index('function R13Preview')]+source('chatjump.js')
    a=once(a,';u9(Ji,Un,!m,Dr.terminalOpen,Vn?mte:$d);',';useR13Jump(a,Ri,q,Fp,ef,Dl);u9(Ji,Un,!m,Dr.terminalOpen,Vn?mte:$d);')
    u=c['usagePagePreferences']
    key='const prevThreadRef = Q.useRef(threadId);'
    u=once(u,key,key+'''
  Q.useEffect(()=>{
   const openRequested=()=>{
    const r=window.__r13Jump;
    if(r?.action==="stats"&&r.id===threadId&&r.env===props.environmentId&&r.expires>Date.now()){
     delete window.__r13Jump;setOpen(true)
    }
   };
   const id=setTimeout(openRequested,0);
   window.addEventListener("r13:jump",openRequested);
   return()=>{clearTimeout(id);window.removeEventListener("r13:jump",openRequested)}
  },[threadId,props.environmentId]);
''')
    u=u[:u.index('function quotaInfo(')]+source('sync13.js')+'\n'+u[u.index('const t3QuotaHubs='):]
    u=once(u,'if(synced.display)presentation={...presentation,serverConfig:{...presentation.serverConfig,providers:synced.display(presentation.serverConfig.providers)}};', '''const checked=synced.display?synced.display(presentation.serverConfig.providers):presentation.serverConfig.providers.map(p=>
  p.auth?.status==="unauthenticated"?{...p,usageLimits:{windows:[],needsUsageAccess:true}}:p);
 presentation={...presentation,serverConfig:{...presentation.serverConfig,providers:checked}};''')
    u=once(u,'manual:()=>sync?.manual()','manual:id=>sync?.manual(typeof id==="string"?id:undefined)')
    u=once(u,'name.toLowerCase()==="pro"&&!!weekly','(id==="codex_pro"||name.toLowerCase()==="pro")&&!!weekly')
    u=once(u,'data?.needsUsageAccess?"未授权"','data?.r13Verify?"身份待核验":data?.needsUsageAccess?"未授权"')
    u=once(u,'d?.needsUsageAccess?"未授权"','d?.r13Verify?"身份待核验":d?.needsUsageAccess?"未授权"')
    u=once(u,'const stale=!Number.isFinite(at)||now-at>15*60000','const stale=!Number.isFinite(at)||at>now+30000||now-at>15*60000')
    u=once(u,'stale=!Number.isFinite(at)||now-at>9e5','stale=!Number.isFinite(at)||at>now+30000||now-at>9e5')
    c.update(ChatView=a,usagePagePreferences=u)
    from strategy import strategy
    strategy(c)
    from handoff143 import apply
    apply(c)
    from center import center
    c["usagePagePreferences"]=center(c["usagePagePreferences"])

    import ui143
    ui143.apply(c)
    import fix1431
    fix1431.apply(c)
    import dock144
    dock144.apply(c)
    import motion143
    motion143.apply(c)
    import reliability1441
    reliability1441.apply(c)
