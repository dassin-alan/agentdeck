import json,re
from release_spec import RELEASE,FLAGS,HAS_TASKS,validate,plugins
from pathlib import Path
here=Path(__file__).resolve().parent
def source(name):return (here/'core'/name).read_text('utf8')
registry=json.loads(source('inventory.json'))
if {p['id']:p['rev'] for p in registry}!=plugins('R13.1') or len(registry)!=len(plugins('R13.1')):raise ValueError('base registry drift')
if HAS_TASKS:
 registry.append(dict(id='tasks',name='任务中心',ui='main',depends='',checks={'main':'function R14Tasks('}))
for plugin in registry:plugin['rev']=plugins(RELEASE)[plugin['id']]
validate(registry)
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('non-unique anchor '+a[:75]+': '+str(s.count(a)))
 return s.replace(a,b)
def patches(c,ver):
 m=c["main"]
 css='const t3WorkCSS='+json.dumps(source("shelf.css")+source("tree.css"),ensure_ascii=False)+';\n'
 m=m[:m.index('function t3WorkState(thread){')]+source('shelf.js')+source('tree.js')+source('view.js')+source('preview.js')+css+m[m.index('function J_e(e){'):]
 for a,b in [
 ('localWorkGrouped=localWorkEnabled&&d!==null,m=localWorkEnabled&&d===null','localWorkGrouped=localWorkEnabled&&(r12Flags.work||r12Flags.done),m=!1'),
 ('j=localWorkGrouped?t3WorkPartition(baseList):baseList','r12ui=useR12UI(n),j=localWorkGrouped?t3WorkPartition(baseList,r12ui,l,e.r12ctx):baseList'),
 ('G=localWorkGrouped?(x?P:[]):baseWorking','G=localWorkGrouped?j.r12.visible:baseWorking'),
 ('let z=Xre(R),B=Km({workingThreads:P,snoozedThreads:F,settledThreads:I,',
  'let z=Xre(O.scopeKey===n&&O.older?{...R,visibleCount:O.older}:R),filed=r1422ProjectLists(d,N,I,localWorkGrouped?g=>!g.archived||f(g):f,localWorkGrouped&&r12Flags.done),B=Km({workingThreads:P,snoozedThreads:F,settledThreads:filed.shelf,'),
 # Page loading must count every loaded settlement, including those now shown inside folders.
 ('s4(z,B.listedSettledThreads)','s4(z,filed.shelf===I?B.listedSettledThreads:I.filter(z.isListed))'),
 # Capture the loaded count only on an explicit click. Live arrivals cannot trigger another page.
 ('showMoreSettled:ae,','showMoreSettled:filed.shelf===I?ae:()=>k(old=>{const next=a1e(old),listed=I.filter(z.isListed).length,local=B.listedSettledThreads.length;return {...next,older:next.count>local?listed+Math.min(25,next.count-local):old.older||old.count}}),'),
 ('ne=d===null?null:Nne(d,N,f).map' ,'ne=d===null?null:filed.folders.map'),
 ('for(let r of e.threads)a.push(t(r,`active`,n))','for(let r of e.threads)a.push(t(r,Ar.has(LX(r))?`settled`:`active`,n))'),
 ('[...G,...M,...ne.flatMap(o1e),...ee,...W]','[...G,...M,...ne===null?N:ne.flatMap(o1e),...ee,...W]'),
 ('J_e({projectScopeKey:mn','J_e({r12ctx:{projects:m,labels:_,entries:p},projectScopeKey:mn'),
 ('localWorkGrouped:t3grouped,pinnedThreads:Zn','localWorkGrouped:t3grouped,r12:r12model,pinnedThreads:Zn'),
 ('T3WorkShelf,{threads:er,open:vr,toggle:yr,renderRow:t,host:yt,selected:an}','T3WorkShelf,{model:r12model,renderRow:t,navigate:item=>Yi(ma(item.environmentId,item.id)),confirmArchive:message=>Di().dialogs.confirm(message),archive:async(item,onArchived)=>{if(!ge(item.environmentId,yn))throw Error();return W(ma(item.environmentId,item.id),{onArchived})}}'),
 ('workTop:t3grouped&&n==="working",sortableId:i,contextDrag:Pa,sortableDisabled:pt===i','workTop:t3grouped&&n==="working",r12item:t3grouped&&n==="working"?r12model.byKey.get(i):null,sortableId:i,contextDrag:Pa,sortableDisabled:t3grouped&&n==="working"||pt===i'),
 ('T3WorkSignal,{thread:S}','T3WorkSignal,{thread:S,item:e.r12item}'),
 ('T3WorkMeta,{name:e.projectDisplayName','T3WorkMeta,{item:e.r12item,env:e.environmentLabel,name:e.projectDisplayName'),
 ('b=await Ps(()=>a.contextMenu.show(pN({canOperate:ge(e.environmentId,yn)','b=await Ps(()=>a.contextMenu.show(r12Menu(l,pN({canOperate:ge(e.environmentId,yn)'),
 ('snoozePresets:v,confirmsDelete:E},i),t,n,{minWidth:176}));if(b._tag','snoozePresets:v,confirmsDelete:E},i),r12model),t,n,{minWidth:176}));if(b._tag!=="Failure"&&typeof b.value==="string"&&b.value.startsWith("r12-")){if(b.value==="r12-open"){Yi(e);return}if(b.value==="r12-peek"){window.dispatchEvent(new CustomEvent("r13:peek",{detail:LX(l)}));return}if(b.value==="r12-subs"){Yi(e);hg.getState().open(e,"subagents");return}if(["r12-end","r12-focus","r12-stats"].includes(b.value)){r13Jump(l,b.value.slice(4));Yi(e);return}if(b.value==="r12-project"){const x=r12model.ui;x.show(true);x.setMulti(false);x.clear();x.choose(l.environmentId+":"+l.projectId);x.patch({done:true});return}r12Action([l],b.value);return}if(b._tag')
 ]:m=once(m,a,b)
 pan=c['SettingsPanels']
 inv=json.dumps([{k:v for k,v in p.items() if k!='checks'} for p in registry],ensure_ascii=False,separators=(',',':'))
 pan=once(pan,'function us(){','const r12Inventory='+inv+',r12Version='+json.dumps(ver)+';\n'+source('settings.js').replace('__RELEASE__',RELEASE)+'function us(){')
 pan=once(pan,'children:[p,S]','children:[Zn.createElement(R12Manager,{key:"extensions"}),p,S]')
 c.update(main=m,SettingsPanels=pan)
 # The R11.4 deltas for ChatView and usagePagePreferences already include these flags.
 for k in ('main','SettingsPanels'):
  c[k]=source('flags.js').replace('__FLAGS__',json.dumps(FLAGS[:6],separators=(',',':'))).replace('__MODULE__',k)+c[k]
 return c
