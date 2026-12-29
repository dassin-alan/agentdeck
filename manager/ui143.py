from patch import once,source
import json

def apply(c):
    u=c['usagePagePreferences']
    u=once(u,'return {left:J(win),reset,expired};','return {left:100-win.usedPercent,reset,expired:expired||!Number.isFinite(reset)};')
    i=u.index('   let sel=null;',u.index('function workspaceGeminiRows('))
    j=u.index('   return sel;',i)+len('   return sel;')
    u=u[:i]+"""   let sel=null,partial=false;
   for(const w of ms){
    const reset=Date.parse(w.resetsAt)
    if(!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100||!(reset>now)){partial=true;continue}
    const left=100-w.usedPercent
    if(!sel||left<sel.left)sel={left,reset,expired:false,multiple:ms.length>1}
   }
   return sel?{...sel,partial}:{left:null,expired:true,reset:NaN};"""+u[j:]
    u=once(u,'w.multiple?"最低剩余":Number.isFinite(w.reset)','w.partial?"部分待刷新":w.multiple?"最低剩余":Number.isFinite(w.reset)')
    u=once(u,'function r13Trend(',source('quota143.js')+'\nfunction r13Trend(')
    pairs=[
     ('Math.round(values.reduce((v,w)=>v+w.left,0)/values.length)+"%"','r143Percent(values.reduce((v,w)=>v+w.left,0)/values.length)'),
     ('Math.round(c)+"%"','r143Percent(c)'),('Math.round(num)+"%"','r143Percent(num)'),
     ('(100-w.usedPercent).toFixed(1)+"%"','r143Percent(100-w.usedPercent)'),
     ('"（原始剩余 "+raw+"%）"','"（原始剩余 "+r143Percent(raw)+"）"'),
     ('"（上次 "+raw+"%）"','"（上次 "+r143Percent(raw)+"）"'),
     ('lbl+" 剩余 "+value+"% · "+(multiple?', 'lbl+" 剩余 "+r143Percent(value)+" · "+(w?.partial?"部分待刷新 · ":"")+(multiple?'),
     ('?w.value+"%":w.caption||"待刷新"','?r143Percent(w.value):w.caption||"待刷新"'),
     ('},r9.name(r),r9.cell(r,r.session,','},r9.isCurrent(r)&&!r.gemini?h("span",{className:"r143-current-mark","aria-hidden":true}):null,r9.name(r),r9.cell(r,r.session,'),
     ('const exact=props.online&&decision?.run','const observed=decision?.observedAt??decision?.at\n const exact=props.online&&decision?.run'),
     ('decision.at<=now+30000&&now-decision.at<120000','observed<=now+30000&&now-observed<120000'),
     ('if(a.running&&a.low||tab==="history"', 'if(a.running&&(a.low||a.parent143)||tab==="history"'),
     ('a?.runId,a?.running,a?.low,open,tab]', 'a?.runId,a?.running,a?.low,a?.parent143,open,tab]'),
     ('selected:"已选定接手账号"', 'cutting:"正在安全暂停当前任务",selected:"已选定接手账号"'),
     ('sent:"续接已提交"','sent:"已提交续接，等待启动"'),
     (' const issue=serverNote||',' const issue=serverNote||'),
     (' function reason(r){',' const transfer143=useR143Transfer(binding,a,result,root,id=>list.findIndex(row=>idOf(row)===id))\n function reason(r){'),
     ('summary:issue||(!changed&&a?.note)','summary:transfer143||issue||(!changed&&a?.note)'),
     ('h("div",{className:"r13-route"}','transfer143&&h("div",{role:"status",className:"r143-ok"},transfer143),\n h("div",{className:"r13-route"}'),
     ('if(!windows.length||windows.some(','''if(p.driver==="antigravity"&&windows.some(w=>Date.parse(w.resetsAt)>now&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100)&&windows.some(w=>!(Date.parse(w.resetsAt)>now)||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100))return "部分待刷新";
  if(!windows.length||windows.some('''),
     ('className:"r9-cell","data-low":','className:"r9-cell","data-q143":!Number.isFinite(w.value)?"unknown":w.value===0?"empty":w.value<=5?"critical":w.value<=(w.kind==="session"&&!r.gemini?a?.policy?.threshold||15:15)?"low":w.value<=(w.kind==="session"&&!r.gemini?a?.policy?.threshold||15:15)+5?"near":"ok","data-low":')
    ]
    for a,b in pairs:u=once(u,a,b)
    for a,b in [('},r143Percent(c)),','},r143Metric(h,r143Percent(c))),'),
                ('"data-summary":"session"},sP)', '"data-summary":"session"},r143Metric(h,sP))'),
                ('"data-summary":"weekly"},wP)', '"data-summary":"weekly"},r143Metric(h,wP))'),
                ('" t3qd-wi":"")},tx)', '" t3qd-wi":"")},r143Metric(h,tx))')]:
        u=once(u,a,b)
    u=once(u,'const url = t3tsEndpoint(threadId)+(decisionOnly?"&r114=1":"");','const url = t3tsEndpoint(threadId)+(decisionOnly==="release143"?"&release143=1":decisionOnly?"&r114=1":"");')
    c['usagePagePreferences']=u+'\nglobalThis[Symbol.for("t3.r143.release")]=()=>t3tsFetchStats("version",AbortSignal.timeout(5000),"release143");\n' 
    c['ChatView']=once(c['ChatView'],'runId:lastRun?.id,low:', 'parent143:lastRun?.manualContinuationOfRunId,runId:lastRun?.id,low:')
    c['ChatView']=once(c['ChatView'],'"剩余 "+origin.left+"% · 额度偏低"', '"剩余 "+(origin.left>0&&origin.left<1?"<1":Number(origin.left.toFixed(1)))+"% · 额度偏低"')
