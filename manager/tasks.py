"""Bindings validated against the pinned native sidebar and command action factory."""
from patch import once,source
from release_spec import RELEASE,TASK_TREE
import json

def integrate(main):
    css=json.dumps(source('tasks.css')+source('tree.css')+source('timeline145.css'),ensure_ascii=False)
    code='const r14CSS='+css+',r14HasTree='+json.dumps(TASK_TREE)+';\n'+'\n'.join(source(name+'.js') for name in ['timeline145','dashboard145','batch145','notify145','tasks'])+'\n'
    main=once(main,'function J_e(e){',code+'function J_e(e){')
    # Bind after hidden environments are excluded, before the project filter and pagination.
    entry="""r12Flags.tasks&&(0,Q.jsx)(R14Tasks,{
        threads:rn,under:y,route:an,scope:pn,connected:at,envNames:f,entries:p,labels:_,projects:m,
        open:(env,id)=>Yi(ma(env,id)),confirm:message=>Di().dialogs.confirm(message),
        can:(t,k)=>at.includes(t.environmentId)&&u.has(t.environmentId)&&zX([t],k==="snooze"),
        settle:async(t,undo)=>{
          const ref=ma(t.environmentId,t.id);
          if(!at.includes(t.environmentId)||!u.has(t.environmentId)||!zX([t],false))throw Error("Unavailable");
          return undo?M(ref):j(ref)
        },
        action:async(t,k,onArchived)=>{
          const ref=ma(t.environmentId,t.id);
          if(!at.includes(t.environmentId)||!u.has(t.environmentId)||!zX([t],k==="snooze"))throw Error("Unavailable");
          if(k==="archive")return W(ref,{onArchived});
          if(k==="pin")return F(ref,{});
          if(k==="unpin")return I(ref);
          if(k==="snooze")return N(ref,new Date(Date.now()+3600000).toISOString());
          throw Error("Unknown task action")
        }
    },"r14-center")"""
    main=once(main,'onClearSearch:ra}),ks]}),children:Ls}', 'onClearSearch:ra}),ks,'+entry+']}),children:Ls}')
    anchor='gr.push({kind:`action`,value:`action:usage`'
    main=once(main,anchor,','.join('r12Flags.'+('quota' if k in ['load','diagnosis','reset','mini'] else 'tasks')+'&&gr.push({kind:"action",value:"action:r145-'+k+'",searchTerms:["'+k+'",r145Actions.'+k+'],title:r145Actions.'+k+',icon:(0,Q.jsx)(mre,{className:n1}),run:async()=>{requestAnimationFrame(()=>r145Command("'+k+'"))}})' for k in ['issues','load','timeline','diagnosis','reset','clean','mini','settings'])+','+anchor)
    gate='eq(y)&&dq(a,()=>eq(cl().notificationMode))'
    main=once(main,gate,'if(r12Flags.tasks&&["app","badge","off","issues"].includes(r12Read().r145Notify))return;'+gate)
    return once(main,anchor,'''r12Flags.tasks&&gr.push({kind:"action",value:"action:r14-tasks",searchTerms:["tasks","任务中心","renwu","协作","agents"],title:"打开任务中心",icon:(0,Q.jsx)(mre,{className:n1}),run:async()=>{requestAnimationFrame(()=>window.dispatchEvent(new Event("r14:open")))}}),'''+anchor)
