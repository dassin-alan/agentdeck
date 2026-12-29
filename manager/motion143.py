from patch import once,source
import json
def apply(c):
    main=c['main']
    # Keep the React compiler cache size and native action ordering intact.
    main=once(main,'let ae;t[11]===Symbol.for(`react.memo_cache_sentinel`)?(ae=e1e(k)',
     'if(typeof useR143Sidebar==="function")useR143Sidebar(filed,I,localWorkGrouped);let ae;t[11]===Symbol.for(`react.memo_cache_sentinel`)?(ae=e1e(k)')
    main=once(main,'(r!==null&&ne(Kf(e),r),Zj({action:`Settled`',
     '(r143Queue(e,"settle"),r!==null&&ne(Kf(e),r),Zj({action:`Settled`')
    main=once(main,'s=t._tag===`Success`&&Mj(t.value),t}case`unsnooze`','s=t._tag===`Success`&&Mj(t.value),s&&r143Queue(a,"undo"),t}case`unsnooze`')
    main=once(main,'function $1e(e,t,n){return r=>{(async()=>{let i=await e(r);','function $1e(e,t,n){return r=>{(async()=>{let i=await e(r);if(i._tag===`Success`)r143Queue(r,"undo");')
    js=source('motion.js')
    css=json.dumps(source("motion.css"),ensure_ascii=False)
    start=';if(typeof document!=="undefined"){const el=document.createElement("style");el.id="r143-style";el.textContent='+css+';if(!document.getElementById(el.id))document.head.append(el)};'
    c['main']=main+'\n'+source('motion-bind.js')+'\n'+start+'\n'+js+'\n'
    p=once(c['SettingsPanels'],'function R12Manager(){',source('motion-settings.js')+'\nfunction R12Manager(){')
    c['SettingsPanels']=once(p,'...r12Inventory.map(', 'h(R143MotionSettings),...r12Inventory.map(')
