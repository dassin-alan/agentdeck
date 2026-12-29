from patch import once,source

def apply(c):
    rt=c['runtimeLayer']
    # Use the same chain as the guard, including attached receipts.
    rt=once(rt,'report(why,previewTarget?.id)','report(why==="tools"?r1431ToolReason(w.turnItems,r113Chain(w,r)):why,previewTarget?.id)')
    chat=c['ChatView']
    chat=once(chat,'const chain=r113Chain({runs:c.runs||[],subagents:c.workers||[],turnItems:c.items},r)','const chain=r113Chain({runs:c.runs||[],subagents:c.workers||[],turnItems:c.items,messages:c.messages},r)')
    chat=once(chat,'if(item&&["failed","completed"].includes(item.status))return "操作结果待核实，已暂停自动交接"+suffix','''if(item){
  const reason=r1431ToolReason(c.items,chain)
  if(reason==="tool_timeout")return "请求超时，操作结果待核实，已暂停自动交接"+suffix
  if(reason==="tool_review")return "操作结果待核实，已暂停自动交接"+suffix
 }''')
    fmt=source('quota143.js').split('// React owns')[0]
    chat=once(chat,'function r112Explain(',fmt+'\nfunction r112Explain(')
    chat=once(chat,'(origin.left>0&&origin.left<1?"<1":Number(origin.left.toFixed(1)))+"% · 额度偏低"', 'r143Percent(origin.left)+" · 额度偏低"')
    u=c['usagePagePreferences']
    for a,b in [
      ('tools:"等待工具结束"', 'tools:"等待工具结束",tool_timeout:"请求超时，操作结果待核实，已暂停交接",tool_review:"操作结果待核实，已暂停交接"'),
      ('||r===running||!r.muted','||r===running||r1431Usable(r,a,props.online)'),
      ('const blocked=weekly?.left===0&&!weekly.expired;', 'const blocked=!stale&&weekly?.left===0&&!weekly.expired;'),
      ('w.caption==="最低剩余"?lb','w.caption==="最低剩余"||w.caption==="部分待刷新"?lb'),
      ('if(!a||r.gemini)return r.gemini?"Antigravity · 仅查看额度":""','if(!a||r.gemini)return ""'),
      ('w.kind==="session"&&w.value===0?lb','w.value===0?lb'),
      ('(label(exact.target)?" → "+label(exact.target):"")','(recentTarget?" → "+recentTarget:"")')
    ]:
        if a.startswith('(label('):
            u=u.replace(a,b)
        else:u=once(u,a,b)
    c.update(runtimeLayer=rt,ChatView=chat,usagePagePreferences=u)
