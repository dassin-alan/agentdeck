"""R14.3 safe continuation and native clock bindings for the pinned renderer and service."""
from patch import once,source

def shared(code,server):
    start=code.index('function r8Router(')
    end=len(code) if server else code.index('function LocalQuotaDock(',start)
    # Keep the native application's date parser untouched.
    part=code[start:end].replace('Date.parse(', 'r142Time(')
    part=once(part,'function r113Config',source('handoff143.js')+'\nfunction r113Config')
    part=once(part,'||w.turnItems?.some(i=>i.runId===x.manualContinuationOfRunId',
      '||w.messages?.some(m=>m.runId===x.id&&m.id==="r11-resume:"+x.manualContinuationOfRunId&&m.createdBy==="agent")||w.turnItems?.some(i=>i.runId===x.manualContinuationOfRunId')
    part=once(part,'function r105Pending(',source('idle1421.js')+'\nfunction r105Pending(')
    if server:
        part=once(part,'w.subagents.some(x=>r105Pending(x,r.id))','w.subagents.some(r1421PendingFor(w,r,chain))')
        part=once(part,'child.subagents.some(x=>r105Pending(x,run.id))','child.subagents.some(r1421PendingFor(child,run))')
    else:
        for expr,replacement in [
            ('workers.filter(x=>r105Pending(x,last?.id))','workers.filter(r1421PendingFor(c,last))'),
            ('x.workers.some(w=>r105Pending(w,last.id))','x.workers.some(r1421PendingFor(x,last))'),
            ('c.workers?.some(x=>r105Pending(x,lastRun?.id))','c.workers?.some(r1421PendingFor(c,lastRun))'),
            ('(c.workers||[]).filter(x=>r105Pending(x,lastRun?.id))','(c.workers||[]).filter(r1421PendingFor(c,lastRun))'),
            ('c.workers?.find(x=>r105Pending(x,r.id))','c.workers?.find(r1421PendingFor(c,r))')]:
            part=once(part,expr,replacement)
    return code[:start]+part+code[end:]

def apply(c):
    rt=shared(c['runtimeLayer'],True)
    rt=once(rt,'w.thread.snoozedUntil&&r142Time(w.thread.snoozedUntil)>Date.now()',
        'w.thread.snoozedUntil!=null&&!(r142Time(w.thread.snoozedUntil)<=Date.now())')
    rt=once(rt,'!r.startedAt||now-r142Time(r.startedAt)<3000','!(now-r142Time(r.startedAt)>=3000)')
    rt=once(rt,'["command_execution","dynamic_tool","mcp_tool_call","file_change","subagent","web_search","image_generation"].includes(x.type)&&!(x.status==="completed"||x.status==="failed"&&x.completedAt)','r142BlockedTool(x)')
    rt=once(rt,'child.turnItems.some(x=>x.runId===run.id&&["running","queued","pending","starting","waiting"].includes(x.status))',
        'child.turnItems.some(x=>x.runId===run.id&&(r142BlockedTool(x)||["running","queued","pending","starting","waiting"].includes(x.status)))')
    # Check the same policy snapshot after the last async provider read, before recording the candidate or changing the handoff checkpoint.
    rt=once(rt,'   if(r.status==="running"){\n    if(r11Stops.has(r.id)||!target',
        '''   if((target||r.status!=="running")&&(yield*p.getSettings).r11Policy!==policy)return
   if(r.status==="running"){
    if(r11Stops.has(r.id)||!target''')
    guard=source('commit143.js')+'\n'+source('reconcile142.js')
    rt=once(rt,'function r11Worker(',guard+'\nfunction r11Worker(')
    rt=once(rt,'||r11Guard(w11,run11)){r112Rejected.add(',
        '||r11Guard(w11,run11)||!(yield*r142Authorized(t,w11))){if(r142Active?.commandId===t.commandId&&r142Active.threadId===t.threadId)r112Rejected.add(')
    rt=once(rt,'why=r11Guard(full,old)||(!r11Cut.has(old.id)?',
        'why=r11Guard(full,old)||(!(yield*r142Authorized(p,full))?"policy":!r11Cut.has(old.id)?')
    rt=once(rt,'const sources=new Map(),invalid=new Map()', 'const sources=new Map(),invalid=new Map(),unsettled=new Map()')
    rt=once(rt,'  const policy=(yield*p.getSettings).r11Policy',
       '  r142Reconcile(unsettled,sent,pending,reserves)\n  const policy=(yield*p.getSettings).r11Policy')
    rt=once(rt,'else if(row.phase==="stopped")r11Stops.add(row.id)',
               'else if(["stopped","refused","review"].includes(row.phase))r11Stops.add(row.id)')
    rt=once(rt,'    if(!d?.thread)continue\n    const outcome=r114Receipt(row.id,d.thread)',
        """    const outcome=d?.thread?r114Receipt(row.id,d.thread):"unknown"
    if(!["accepted","observed","absent"].includes(outcome)){
     r111Mark(row.id,outcome==="refused"?"refused":"review")
     sent.delete(row.id)
     r11Stops.add(row.id)
     continue
    }""")
    rt=once(rt,'if(why)return yield*new OrchestratorDispatchError({commandId:p.commandId,commandType:p.type,cause:"R11 unsafe continuation ',
        'if(why)r142Refuse(p);if(why)return yield*new OrchestratorDispatchError({commandId:p.commandId,commandType:p.type,cause:"R11 unsafe continuation ')
    rt=once(rt,'    sent.add(r.id)\n    r11Cut.set(r.id,now)', '    r11Cut.set(r.id,now)')
    rt=once(rt,'    r111Mark(r.id,"sent")','    sent.add(r.id)\n    r111Mark(r.id,"sent")')
    for kind in ('run.interrupt','message.dispatch'):
        start=rt.index('yield*u.dispatch({type:"'+kind+'",commandId:I.make("r11-')
        command=rt[start:rt.index('\n',start)]
        rt=once(rt,command,'if(!('+command.replace('u.dispatch(','r142Send(unsettled,u,p,policy,s.projectId,')+'))continue')
    selection='   report(target?(failedAuth?"auth_handoff":"selected"):"no_candidate",target?.id)\n'
    rt=once(rt,selection,'')
    rt=once(rt,'   if(r.status==="running"){\n    if(r11Stops.has(r.id)||!target',
        selection+'   if(r.status==="running"){\n    if(r11Stops.has(r.id)||!target')
    # Check all proven ancestors, even on a restart before the journal cache is hydrated.
    rt=once(rt,'m.manualContinuationOfRunId&&r11Cut.has(m.manualContinuationOfRunId)&&r112Duplicate(yield*S.getThreadProjection(t.parentThreadId),m,t)',
            'r112Duplicate(yield*S.getThreadProjection(t.parentThreadId),m,t)')
    rt=once(rt,'if(!r.manualContinuationOfRunId&&!w.subagents.some(x=>x.completionDelivery?.observedByRunId===r.id))return false',
            'if(!r.manualContinuationOfRunId&&!r.restartContinuationOfRunId&&!r.usageLimitContinuationOfRunId&&!w.subagents.some(x=>x.completionDelivery?.observedByRunId===r.id))return false')
    ui=shared(c['ChatView'],False)
    ui=once(ui,'const tools=effects.filter(x=>x.status!=="completed")','const tools=effects.filter(x=>x.status!=="completed"&&x.type!=="command_execution"||r142BlockedTool(x))')
    ui=once(ui,'if(x.items?.some(i=>i.runId===last.id&&["command_execution","dynamic_tool","file_change","mcp_tool_call"].includes(i.type)&&i.status!=="completed"&&!(i.status==="failed"&&i.completedAt)))return',
       '''if(!Array.isArray(x.items))return
      const chain=r113Chain({runs:x.runs,subagents:x.workers,turnItems:x.items},last)
      if(x.items.some(i=>chain.has(i.runId)&&r142BlockedTool(i)))return''')
    ui=once(ui,'const item=c.items?.find(x=>x.runId===r.id&&["command_execution","dynamic_tool","file_change","mcp_tool_call","web_search","image_generation","subagent"].includes(x.type)&&x.status!=="completed"&&!(x.status==="failed"&&x.completedAt))',
       '''const chain=r113Chain({runs:c.runs||[],subagents:c.workers||[],turnItems:c.items},r)
 const item=c.items?.find(x=>chain.has(x.runId)&&r142BlockedTool(x))
 if(item&&["failed","completed"].includes(item.status))return "操作结果待核实，已暂停自动交接"+suffix''')
    # A new attempt is legal only after the previous pre-execution guard rejection.
    # Never change the message ID used for resume or replay an unknown submission.
    rt=once(rt,'if(t.commandId==="r11-cut:"+t.runId){',
        'if(t.commandId==="r11-cut:"+t.runId||t.commandId.startsWith("r143-cut:")){')
    rt=once(rt,'commandId:I.make("r11-cut:"+r.id)',
        'commandId:I.make("r143-cut:"+r.id+":"+process.getBuiltinModule("node:crypto").randomUUID())')
    for kind,proof in [('run.interrupt','target,failedAuth'),('message.dispatch','target||recovered,failedAuth,!!recovered')]:
        i=rt.index('r142Send(unsettled,u,p,policy,s.projectId,{type:"'+kind+'"')
        j=rt.index('})))continue',i)+1
        rt=rt[:j]+',r143Proof(registry,ps,r,origin,'+proof+')'+rt[j:]
    rt=once(rt,' r11Stops.add(id)\n if(r11Cut.has(id))r111Mark(id,"stopped")',
        """ const row=r111Journal().prepare("SELECT phase FROM handoff WHERE id=?").get(id)
 if(row&&!["cut","requested"].includes(row.phase))return
 r11Stops.add(id)
 if(r11Cut.has(id))r111Mark(id,"stopped")""")
    rt=once(rt,'for(const r of w11.runs)if(r11Cut.has(r.id))r111Stop(r.id);',
        'for(const r of w11.runs)if(r11Cut.has(r.id))if(r===w11.runs.at(-1))r111Stop(r.id);')
    rt=once(rt,'select command_type,status from orchestration_command_receipts where command_id=?',
        'select command_type,status,aggregate_kind,aggregate_id from orchestration_command_receipts where command_id=?')
    # Missing/rejected receipts after a restart must not result in a duplicate request.
    a=rt.index('    const d=waiting.details')
    b=rt.index('   }\n   if(s.status==="failed"',a)
    rt=rt[:a]+"""    const d=waiting.details
    const stopped=s.latestRunStopRequested||r11Stops.has(s.latestRunId)
    const unsafe=stopped||d.thread!==s.id||d.project!==s.projectId||now-waiting.at>86400000
    if(!unsafe&&(now-r11Started<10000||now-(waiting.last||0)<30000))continue
    waiting.last=now
    const result=unsafe?"unknown":r114Receipt(s.latestRunId,s.id)
    if(result==="absent"&&now-r11Started<40000)continue
    const accepted=result==="accepted"||result==="observed"
    const phase=accepted?"sent":stopped?"stopped":result==="refused"?"refused":"review"
    r111Mark(s.latestRunId,phase)
    r114Waiting.delete(s.latestRunId);pending.delete(s.latestRunId)
    if(!accepted){sent.delete(s.latestRunId);r11Stops.add(s.latestRunId)}
    report(accepted?"observed":stopped?"user":"review",waiting.target)
    continue
"""+rt[b:]
    rt=once(rt,"""if(receipt)return receipt.command_type==='message.dispatch'&&receipt.status==='accepted'?'accepted':'refused'""",
        'if(receipt)return receipt.command_type!=="message.dispatch"?"unknown":receipt.status==="accepted"?"accepted":receipt.status==="rejected"?"refused":"unknown"')
    # Freshness is process-local. Do not append a new journal record on each unchanged sweep.
    rt=once(rt,'const r113Last=new Map()','const r113Last=new Map(),r143Observed=new Map()')
    rt=once(rt,' if(r113Last.get(run)===key)return',""" const at=Date.now()
 if(r113Last.get(run)===key){r143Observed.set(run,at);return}""")
    rt=once(rt,' r113Last.set(run,key)',' r113Last.set(run,key);r143Observed.set(run,at);if(r143Observed.size>512)r143Observed.delete(r143Observed.keys().next().value)')
    rt=once(rt,'  return {latest,history}','  return {latest:latest?{...latest,observedAt:r143Observed.get(latest.run)??latest.at}:null,history}')
    rt=once(rt,'    r111Mark(r.id,"cut",','    report("cutting",target.id)\n    r111Mark(r.id,"cut",')
    ui=once(ui,' const relevant=(c.items||[]).filter(x=>x.runId===last?.id)',""" const chain=last?r113Chain({runs,subagents:workers,turnItems:c.items,messages:c.messages},last):new Set()
 const relevant=(c.items||[]).filter(x=>chain.has(x.runId))""")
    ui=once(ui,'const effects=relevant.filter(x=>["command_execution","dynamic_tool","file_change","mcp_tool_call"]',
        'const effects=relevant.filter(x=>["command_execution","dynamic_tool","file_change","mcp_tool_call","web_search","image_generation","subagent"]')
    ui=once(ui,'const tools=effects.filter(x=>x.status!=="completed"&&x.type!=="command_execution"||r142BlockedTool(x))','const tools=effects.filter(r142BlockedTool)')
    ui=once(ui,'const pendingReply=workers.some(x=>x.runId===last?.id&&x.completionDelivery&&x.completionDelivery.state!=="acknowledged")',
        """const pendingReply=workers.some(x=>chain.has(x.runId)&&(x.status!=="completed"||!x.completedAt||
   x.completionDelivery&&x.completionDelivery.state!=="acknowledged"||
   x.runId!==last?.id&&(!chain.has(x.completionDelivery?.observedByRunId)||x.completionDelivery?.state!=="acknowledged")))""")
    rt=once(rt,'if(receipt)return receipt.command_type!=="message.dispatch"?',
        'if(receipt)return receipt.aggregate_kind!=="thread"||receipt.aggregate_id!==thread||receipt.command_type!=="message.dispatch"?')
    rt=once(rt,'   if(s.status==="failed"&&!["usage_limit","provider_error"]',
        '   if(r11Stops.has(s.latestRunId))continue\n   if(s.status==="failed"&&!["usage_limit","provider_error"]')
    c.update(runtimeLayer=rt,ChatView=ui)
