// All enabled Antigravity instances, scoped to this workspace's provider snapshot.
function workspaceGeminiRows(env,providers,now){
 const out=[];
 for(const p of providers){
  if(p.driver!=="antigravity"||!p.enabled)continue;
  const id=p.instanceId;
  const raw=(p.displayName||"").trim();
  const clean=raw&&!raw.includes("@")?raw.replace(/\bgemini\b/ig,"").replace(/\s+/g," ").trim():"";
  const name=clean||(id==="antigravity"?"A1":/^antigravity_(\d+)$/.test(id)?"A"+id.slice(12):id);
  const d=p.usageLimits,at=Date.parse(d?.checkedAt),stale=!Number.isFinite(at)||now-at>9e5;
  const st=!p.installed?"未安装":d?.needsUsageAccess?"未授权":d?.unavailable?"读取失败":!d?.windows?.length?"待同步":null;
  const ws=st?[]:d.windows.filter(w=>!/^3p-/i.test(w.id||"")&&(/^gemini-/i.test(w.id||"")||/^(gemini\b|session$|weekly$)/i.test(w.label?.trim()||"")));
  const read=k=>{
   const ms=ws.filter(w=>w.kind===k);if(!ms.length)return null;
   let sel=null;
   for(const w of ms){
    if(!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100)return null;
    const reset=Date.parse(w.resetsAt),expired=Number.isFinite(reset)&&reset<=now;
    const v={left:J(w),reset,expired,multiple:ms.length>1};
    if(expired)return v;
    if(!sel||w.usedPercent>sel.used)sel={...v,used:w.usedPercent};
   }
   return sel;
  };
  const session=read("session"),weekly=read("weekly");
  out.push({key:JSON.stringify([env,id]),name,gemini:true,at,stale,session,weekly,blocked:weekly?.left===0&&!weekly.expired&&!stale,state:st||"未提供"});
 }
 out.sort((a,b)=>a.name.localeCompare(b.name,"zh-CN",{numeric:true})||a.key.localeCompare(b.key));
 return out;
}
function workspaceGeminiCaption(row,kind,online,now){
 const w=row[kind];
 return !online?"已断开":!w?row.state:row.stale||w.expired?"待刷新":kind==="session"&&row.blocked?"周已用尽":w.multiple?"最低剩余":Number.isFinite(w.reset)?localQuotaReset(w,now):"重置未知";
}
function compactQuotaReset(w,now){
 if(!w||!Number.isFinite(w.reset)||w.expired)return "";
 const n=Math.max(1,Math.ceil((w.reset-now)/6e4)),d=Math.floor(n/1440),h=Math.floor(n%1440/60),m=n%60;
 return d?(h?d+"d"+h+"h":d+"d"):h?(m?h+"h"+m+"m":h+"h"):m?m+"m":"<1m";
}
function WorkspaceQuotaCard({env,presentation,activeId,height,refresh}){
 const h=Q.createElement,[open,setOpen]=Q.useState(true),[tick,update]=Q.useState(Date.now);
 const synced=useQuotaSync(env,presentation?.serverConfig?.providers,presentation?.connection?.phase==="connected",activeId,open,refresh,update);
 Q.useEffect(()=>{
  const tick=()=>{if(!document.hidden)update(Date.now())};
  const id=setInterval(tick,15000);
  document.addEventListener("visibilitychange",tick);
  return()=>{clearInterval(id);document.removeEventListener("visibilitychange",tick)};
 },[]);
 const wait=t=>h("section",{"data-workspace-quota":"pending",className:"dropdown-glass rounded-2xl",style:{marginTop:"auto",padding:"10px 14px",fontSize:12,pointerEvents:"auto",flexShrink:0}},h("strong",null,"额度"),h("span",{style:{marginLeft:10,color:"var(--muted-foreground)"}},t));
 if(!presentation?.serverConfig?.providers)return wait("等待工作区连接");
 if(synced.display)presentation={...presentation,serverConfig:{...presentation.serverConfig,providers:synced.display(presentation.serverConfig.providers)}};
 const now=Math.max(tick,Date.now()),envs=new Map([[env,presentation]]),rows=localQuotaRows(envs,now);
 const agy=workspaceGeminiRows(env,presentation.serverConfig.providers,now);
 if(!rows.length&&!agy.length)return wait("没有可用的额度入口");
 const on=presentation.connection?.phase==="connected",pool=on?ie(P(envs),now).find(x=>x.driver==="codex"):null;
 const rp=k=>{const w=pool?.windows?.find(x=>x.kind===k);return{pct:Number.isFinite(w?.remainingPercent)?w.remainingPercent+"%":"—",next:w?.resets?.find(x=>x.at>now&&x.restoresPercent>0)}};
 const sP=rp("session"),wP=rp("weekly"),nx=sP.next||wP.next,src=rows.concat(agy);
 const key=JSON.stringify([env,activeId]),current=src.find(r=>r.key===key);
 const rowAge=r=>synced.errors?.get(JSON.parse(r.key)[1])||(!r.session&&!r.weekly?r.state:r.stale?"待刷新":quotaAge(r.at,now));
 const latest=current?.at;
 const hint=!on?"连接已断开":synced.message||(current?current.name+" · "+rowAge(current):"已同步 "+src.filter(r=>!r.stale&&(r.session||r.weekly)).length+"/"+src.length+" 个账号");
 const hintTitle=(rows.length?"Codex 5h "+sP.pct+" / 周 "+wP.pct+" · ":"")+hint+(latest?" · 检查 "+localQuotaClock(latest):"");
 const nextReset=nx?" · Codex +"+nx.restoresPercent+"% · "+localQuotaReset({reset:nx.at},now):"";
 const bw=(r,k)=>{
  const w=r[k],wo=k==="session"&&!!r.weeklyOnly,exp=!!w?.expired,blk=k==="session"&&!!r.blocked&&!wo;
  const cap=r.gemini?workspaceGeminiCaption(r,k,on,now):!on?"已断开":wo?"仅周额度":!w?(r.state==="数据不全"?"未提供":r.state||"未提供"):exp||r.stale?"待刷新":blk?"周已用尽":Number.isFinite(w.reset)?localQuotaReset(w,now):"重置未知";
  const value=on&&w&&!exp&&!r.stale&&!wo&&!blk?w.left:null,raw=w&&Number.isFinite(w.left)?w.left:null,multiple=!!w?.multiple&&value!==null;
  const lbl=k==="session"?"5小时":"周额度",rst=Number.isFinite(w?.reset)?(exp?"待刷新":localQuotaReset(w,now)):"重置未知";
  const resetShort=on&&w&&!exp&&!r.stale?compactQuotaReset(w,now):"";
  const sum=!on?lbl+" — · 已断开":wo?lbl+" 仅周额度（无小时限额）":blk?lbl+" 周已用尽"+(raw!==null?"（原始剩余 "+raw+"%）":""):value===null?lbl+" — · "+cap+(raw!==null&&(r.stale||exp)?"（上次 "+raw+"%）":""):lbl+" 剩余 "+value+"% · "+(multiple?"最低剩余 · ":"")+"重置 "+rst;
  return {kind:k,value,caption:cap,summary:sum,resetShort,weeklyOnly:wo,blocked:blk,multiple,muted:!on||r.stale||exp||blk||(!wo&&value===null),tone:r.weeklyOnly&&k==="weekly"?"weekly":r.gemini?"gemini":"gpt"};
 };
 const sr=(w,lb)=>!on?lb+" 已断开":w.weeklyOnly?lb+" 仅周额度":w.blocked?lb+" 周已用尽":!Number.isFinite(w.value)?lb+" "+w.caption:w.kind==="session"&&w.value===0?lb+" 已用尽":w.caption==="重置未知"||w.caption==="最低剩余"?lb+" "+w.caption:lb+"重置 "+w.caption;
 const viewRows=rows.concat(agy).map(r=>{
  const active=r.key===key,session=bw(r,"session"),weekly=bw(r,"weekly");
  session.exhaustReset=session.blocked?weekly.resetShort:session.value===0?session.resetShort:"";
  const desc=r.name+(r.gemini?" Gemini":"")+(active?" · 当前入口":"")+" · "+session.summary+" · "+weekly.summary+" · 上次检查 "+localQuotaClock(r.at)+" · "+rowAge(r);
  const hoverHint=r.name+" · "+rowAge(r)+" · "+sr(session,"5h")+" · "+sr(weekly,"周");
  session.desc=weekly.desc=desc;
  return {key:r.key,name:r.name,active,muted:session.muted&&weekly.muted,weeklyOnly:!!r.weeklyOnly,gemini:!!r.gemini,family:r.gemini?"gemini":r.weeklyOnly?"weekly":"gpt",desc,hoverHint,session,weekly};
 });
 const cur=viewRows.find(r=>r.active);
 return h(QuotaView,{open,setOpen,summary:{session:sP.pct,weekly:wP.pct},hint,hintTitle:hintTitle+nextReset,synced,online:on,warning:on&&!!current&&(current.stale||now-current.at>180000||synced.errors?.has(activeId)),rows:viewRows,height,active:cur?{name:cur.name,gemini:cur.gemini,weeklyOnly:cur.weeklyOnly,session:cur.session,weekly:cur.weekly}:null,hasGemini:agy.length>0,hasCodex:rows.length>0});
}
function QuotaDualLine({active,isOpen}){
 if(!active)return null;
 const h=Q.createElement;
 const M=(c,p)=>`color-mix(in srgb,${c} ${p}%,transparent)`;
 const css=`.t3qd-row{--f:var(--foreground,#e5e7eb);--m:var(--muted-foreground,#9ca3af);--g:#fff;--p:#a855f7;--w:color-mix(in srgb,#5b6ef5 76%,var(--f));--wi:color-mix(in srgb,#5b6ef5 66%,var(--f));display:grid;grid-template-columns:minmax(0,.52fr) repeat(2,minmax(0,1fr));align-items:center;gap:0 10px;width:100%;min-width:0;box-sizing:border-box;padding:6px 1px 1px;color:var(--f);font-size:10.5px;line-height:1.15;white-space:nowrap;overflow:hidden}:root:not(.dark) .t3qd-row{--g:#18181b;--p:#9333ea}.t3qd-name{min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:600;line-height:13px}.t3qd-prefix{color:var(--m);font-weight:400;margin-right:3px}.t3qd-win{display:flex;flex-direction:column;gap:4px;min-width:0}.t3qd-head{display:flex;justify-content:space-between;align-items:baseline;gap:3px;min-width:0}.t3qd-label,.t3qd-val{font-size:10px}.t3qd-label{color:var(--m);font-weight:500}.t3qd-rst{font-size:8.5px;font-weight:450;color:var(--m);opacity:.85;margin-left:3px;font-variant-numeric:tabular-nums}.t3qd-val{font-weight:600;font-variant-numeric:tabular-nums}.t3qd-wo,.t3qd-ex{display:inline-flex;align-items:center;justify-content:center;text-align:center;gap:2.5px;margin:auto;height:15px;padding:1px 5px 0;border-radius:4px;font-size:9px;font-weight:600;line-height:1}.t3qd-ex-d{opacity:.65}.t3qd-ex-t{font-weight:500;opacity:.9;font-variant-numeric:tabular-nums}.t3qd-wo{color:var(--wi);background:${M("var(--w)",13)};box-shadow:inset 0 0 0 1px ${M("var(--w)",34)}}.t3qd-ex{color:color-mix(in srgb,#c084fc 84%,var(--f));background:${M("var(--p)",14)};box-shadow:inset 0 0 0 1px ${M("var(--p)",36)}}:root:not(.dark) .t3qd-ex{color:#7e22ce;background:${M("var(--p)",10)};box-shadow:inset 0 0 0 1px ${M("var(--p)",30)}}.t3qd-head:has(.t3qd-wo,.t3qd-ex) .t3qd-label,.t3qd-s{display:none}.t3qd-na{font-weight:500;color:var(--m)}.t3qd-wi{color:var(--wi)}.t3qd-track{height:4px;border-radius:999px;overflow:hidden;background:${M("var(--f)",14)}}.t3qd-off{background:${M("var(--f)",8)};box-shadow:inset 0 0 0 1px ${M("var(--m)",24)}}.t3qd-zero{background:${M("var(--p)",9)};box-shadow:inset 0 0 0 1px ${M("var(--p)",32)}}.t3qd-tone-weekly.t3qd-track{height:5px;background:${M("var(--w)",10)};border:1px dashed ${M("var(--w)",44)}}.t3qd-tone-gemini.t3qd-track{background:${M("var(--p)",16)}}.t3qd-fill{height:100%;border-radius:inherit;transition:width .22s ease}.t3qd-tone-gpt .t3qd-fill{background:var(--g)}.t3qd-tone-gemini .t3qd-fill{background:var(--p)}.t3qd-tone-weekly .t3qd-fill{background:repeating-linear-gradient(-45deg,var(--w) 0 3px,${M("var(--w)",38)} 3px 5.5px)}.t3qd-muted .t3qd-track{opacity:.45}.t3qd-muted .t3qd-val{opacity:.68}.t3cq-current-clip{container-type:inline-size}@container (max-width:263px){.t3qd-prefix,.t3qd-l,.t3qd-rst{display:none}.t3qd-s{display:inline}.t3qd-row{gap:0 7px;grid-template-columns:minmax(34px,.42fr) repeat(2,minmax(0,1fr))}.t3qd-val,.t3qd-label{font-size:9.5px}.t3qd-ex{font-size:8.5px;padding:1px 3.5px 0}}@media (prefers-reduced-motion:reduce){.t3qd-fill{transition:none}}`;
 const nm=String(active.name??"—").trim()||"—";
 const rw=(k,ll,sl,d={})=>{
  const wo=k==="session"&&!!d.weeklyOnly,ex=k==="session"&&!wo&&d.caption!=="已断开"&&(!!d.blocked||(Number.isFinite(d.value)&&d.value===0));
  const num=!wo&&!ex&&Number.isFinite(d.value)?Math.min(100,Math.max(0,d.value)):null;
  const tx=wo?(d.caption==="已断开"?"已断开":"仅周额度"):ex?[d.blocked?h("span",{key:"a"},h("span",{className:"t3qd-l"},"周已用尽"),h("span",{className:"t3qd-s"},"周尽")):"已用尽",d.exhaustReset?h("span",{key:"d",className:"t3qd-ex-d"},"·"):null,d.exhaustReset?h("span",{key:"t",className:"t3qd-ex-t"},d.exhaustReset):null]:num===null?(d.caption&&d.caption!=="重置未知"?d.caption:"—"):Math.round(num)+"%";
  const tone=d.tone||(active.weeklyOnly&&k==="weekly"?"weekly":active.gemini?"gemini":"gpt"),ti=d.desc||d.caption||ll+" "+tx;
  return h("div",{className:"t3qd-win"+(d.muted&&!ex?" t3qd-muted":""),role:"group","aria-label":ti,"data-window":k,"data-tone":ex?"exhaust":tone,title:ti},
   h("div",{className:"t3qd-head"},h("span",{className:"t3qd-label"},h("span",{className:"t3qd-l"},ll),h("span",{className:"t3qd-s"},sl),k==="session"&&!wo&&!ex&&d.resetShort?h("span",{className:"t3qd-rst"},d.resetShort):null),h("span",{className:"t3qd-val"+(wo?" t3qd-wo":ex?" t3qd-ex":num===null?" t3qd-na":tone==="weekly"?" t3qd-wi":"")},tx)),
   wo||ex?null:h("div",{className:"t3qd-track"+(num===null?" t3qd-off":" t3qd-tone-"+tone+(num===0&&tone!=="weekly"?(k==="weekly"?" t3qd-zero":" t3qd-off"):"")),"aria-hidden":true},num===null?null:h("div",{className:"t3qd-fill",style:{width:num+"%"}})));
 };
 return h("div",{className:"t3cq-current","data-current-quota":"yes","aria-hidden":!!isOpen},
  h("div",{className:"t3cq-current-clip"},h("style",null,css),
   h("div",{className:"t3qd-row"},h("span",{className:"t3qd-name",title:"当前 "+nm+(active.gemini?" Gemini":"")},h("span",{className:"t3qd-prefix"},"当前"),nm),rw("session","5小时","5h",active.session),rw("weekly","周额度","周",active.weekly))));
}
function QuotaView(props){
 const h=Q.createElement,{open,setOpen,summary,hint,hintTitle,rows,height,hasCodex,hasGemini}=props||{};
 const isOpen=!!open,list=Array.isArray(rows)?rows:[],pH=Number.isFinite(height)?height:null;
 const [hoverKey,setHoverKey]=Q.useState(null);
 Q.useEffect(()=>{if(!isOpen)setHoverKey(null)},[isOpen]);
 const maxH=pH===null?(hasGemini?348:310):Math.max(108,Math.min(380,pH*.48));
 const rowH=Math.max(19,Math.min(26,Math.floor((maxH-76)/Math.max(1,list.length))-2));
 const sP=summary?.session||"—",wP=summary?.weekly||"—",hTx=String(hint||"等待更新").trim();
 const hoveredRow=isOpen&&hoverKey!=null?list.find(x=>x.key===hoverKey):null;
 const sync=props.synced||{},disabled=!props.online||!sync.count||!!sync.manualBusy;
 const hintIsPrev=!!hoveredRow?.hoverHint&&!sync.message,hintShow=hintIsPrev?hoveredRow.hoverHint:hTx;
 const dotColor=hoveredRow?(hoveredRow.gemini?"var(--p)":hoveredRow.weeklyOnly?"var(--t3cq-weekly)":"var(--g)"):null;
 const title=hasCodex&&hasGemini?"额度":hasGemini?"Gemini":"Codex",full=hasCodex&&hasGemini?"Codex 和 Gemini 额度":title+" 额度";
 const useIso=Q.useLayoutEffect||Q.useEffect,uRef=Q.useRef(null);
 const idB="t3cq-"+String(Q.useId?Q.useId():(uRef.current||(uRef.current="fb"+Math.random().toString(36).slice(2,8)))).replace(/[^\w-]/g,"");
 const tId=idB+"-t",pId=idB+"-p",R=[0,1,2,3,4,5,6,7].map(()=>Q.useRef(null));
 const st=Q.useRef({m:0,po:isOpen,a:0,aid:0,t:0,mh:maxH});st.current.mh=maxH;
 useIso(()=>{
  const [root,head,panel,inner,div,cols,lst]=R.map(x=>x.current);if(!root||!panel||!inner)return;
  const s=st.current,set=ex=>{
   panel.style.transition=inner.style.transition="";if(lst)lst.style.overflowY="";
   panel.style.height=ex?"":"0px";panel.style.visibility=ex?"visible":"hidden";panel.style.pointerEvents=ex?"auto":"none";
   inner.style.opacity=ex?"1":"0";inner.style.transform=ex?"translateY(0)":"translateY(-4px)";
  };
  if(!s.m){s.m=1;s.po=isOpen;return set(isOpen)}if(s.po===isOpen)return;s.po=isOpen;clearTimeout(s.t);
  const my=++s.aid;if(window.matchMedia?.("(prefers-reduced-motion:reduce)").matches){s.a=0;return set(isOpen)}
  const gcs=typeof getComputedStyle==="function"?getComputedStyle:null,cs=gcs?.(root);
  const bv=cs?(parseFloat(cs.borderTopWidth)||0)+(parseFloat(cs.borderBottomWidth)||0):2;
  const nat=(div?.getBoundingClientRect().height||1)+(cols?.getBoundingClientRect().height||0)+(lst?.scrollHeight||0);
  const ins=root.querySelector(".t3cq-current")?.getBoundingClientRect().height||0;
  const tgt=isOpen?Math.min(nat,Math.max(0,s.mh-((head?.getBoundingClientRect().height||0)-ins)-bv)):0,cur=panel.getBoundingClientRect().height;
  if(Math.abs(tgt-cur)<.5){s.a=0;return set(isOpen)}
  const ics=s.a&&gcs?gcs(inner):null,sOp=ics?ics.opacity:isOpen?"0":"1",sTf=ics&&ics.transform!=="none"?ics.transform:isOpen?"translateY(-4px)":"translateY(0)";
  panel.style.transition=inner.style.transition="none";if(lst)lst.style.overflowY="hidden";
  panel.style.visibility="visible";panel.style.pointerEvents=isOpen?"auto":"none";panel.style.height=cur+"px";inner.style.opacity=sOp;inner.style.transform=sTf;void panel.offsetHeight;
  const d=Math.round((isOpen?250:200)*Math.min(1,Math.max(.5,Math.abs(tgt-cur)/Math.max(1,isOpen?tgt:Math.max(nat,cur))))),e=isOpen?"cubic-bezier(.22,1,.36,1)":"cubic-bezier(.32,.08,.24,1)";
  s.a=1;panel.style.transition=`height ${d}ms ${e}`;inner.style.transition=`opacity ${Math.round(d*(isOpen?.9:.7))}ms ease,transform ${d}ms ${e}`;
  panel.style.height=tgt+"px";inner.style.opacity=isOpen?"1":"0";inner.style.transform=isOpen?"translateY(0)":"translateY(-4px)";
  const end=()=>{if(s.aid!==my)return;s.a=0;clearTimeout(s.t);panel.removeEventListener("transitionend",onE);set(isOpen)};
  const onE=ev=>{if(ev.target===panel&&ev.propertyName==="height")end()};
  panel.addEventListener("transitionend",onE);s.t=setTimeout(end,d+80);
  return()=>{clearTimeout(s.t);panel.removeEventListener("transitionend",onE)};
 },[isOpen]);
 const M=(c,p)=>`color-mix(in srgb,${c} ${p}%,transparent)`,W="var(--t3cq-weekly)",WI="var(--t3cq-weekly-ink)",F="var(--f)",MB="var(--m)",PV="var(--p)";
 const css=`:where(.t3cq-root){border-radius:16px;background:${M("var(--background,#12141a)",78)};-webkit-backdrop-filter:blur(18px) saturate(140%);backdrop-filter:blur(18px) saturate(140%);border:1px solid ${M("var(--border,gray)",85)};box-shadow:0 10px 30px #0003,inset 0 1px 0 ${M("#fff",9)}}.t3cq-root{--f:var(--foreground,#e5e7eb);--m:var(--muted-foreground,#9ca3af);--b:var(--border,gray);--g:#fff;--p:#a855f7;--t3cq-weekly:color-mix(in srgb,#5b6ef5 76%,${F});--t3cq-weekly-ink:color-mix(in srgb,#5b6ef5 66%,${F});--f1:${M(F,6)};--f2:${M(F,11)};display:flex;flex-direction:column;width:100%;min-width:0;margin-left:auto;overflow:hidden;container-type:inline-size;color:${F};font-size:12px;line-height:1.25}:root:not(.dark) .t3cq-root{--g:#18181b;--p:#9333ea}.t3cq-root *{box-sizing:border-box}.t3cq-head{padding:6px 10px 4px}.t3cq-bar-row{display:flex;align-items:center;justify-content:space-between;gap:6px;height:22px}.t3cq-title,.t3cq-hint,.t3cq-col-name,.t3cq-col-win,.t3cq-name,.t3cq-cap{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.t3cq-title{font-size:11.5px;font-weight:600}.t3cq-toggle{appearance:none;border:0;font:inherit;color:inherit;cursor:pointer;white-space:nowrap;user-select:none;display:inline-flex;align-items:center;gap:4px;flex:none;height:22px;padding:0 6px 0 7px;border-radius:8px;background:var(--f1);box-shadow:inset 0 0 0 1px ${M("var(--b)",68)};transition:background .16s}.t3cq-toggle:hover{background:var(--f2)}.t3cq-sum{display:inline-flex;align-items:baseline;gap:2.5px}.t3cq-sum-k,.t3cq-sum-sep{font-size:9.5px;color:${MB}}.t3cq-pct{font-size:10.5px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}.t3cq-chevron{width:11px;height:11px;color:${MB};transition:transform .23s cubic-bezier(.22,1,.36,1)}.t3cq-toggle[aria-expanded=true] .t3cq-chevron{transform:rotate(180deg);color:${F}}.t3cq-toggle:focus-visible,.t3cq-list:focus-visible{outline:1.5px solid ${M(F,52)};outline-offset:1px}.t3cq-hint{display:flex;align-items:center;gap:5px;height:12px;margin-top:2px;padding:0 1px;font-size:10px;line-height:12px;color:${MB};font-variant-numeric:tabular-nums;transition:color .14s}.t3cq-hint::before{content:"";flex:0 0 4px;height:4px;border-radius:999px;background:${M(MB,72)};transition:background .14s}.t3cq-hint[data-preview=yes]{color:${M(F,84)}}.t3cq-hint[data-preview=yes]::before{background:var(--hd,${F})}.t3cq-panel,.t3cq-panel-inner{display:flex;flex-direction:column;min-height:0;overflow:hidden}.t3cq-panel-inner{will-change:opacity,transform}.t3cq-divider{flex:0 0 1px;margin:0 9px;background:${M("var(--b)",70)}}.t3cq-cols,.t3cq-row{display:grid;grid-template-columns:minmax(42px,.36fr) minmax(0,1.34fr) minmax(0,.94fr);align-items:center;gap:0 7px;min-width:0}.t3cq-cols{height:16px;padding:3px 11px 1px;font-size:9.5px;letter-spacing:.02em;color:${M(MB,88)}}.t3cq-col-name{padding-left:9px}.t3cq-col-win{text-align:center}.t3cq-col-win:last-child{padding-left:8px}.t3cq-col-short{display:none}.t3cq-list{display:flex;flex-direction:column;flex:1;min-height:0;gap:2px;padding:2px 5px 5px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.t3cq-row{flex:none;height:var(--quota-row);padding:0 6px;border-radius:7px;transition:background .14s}.t3cq-row:not(.t3cq-gemini)+.t3cq-gemini{position:relative;margin-top:6px}.t3cq-row:not(.t3cq-gemini)+.t3cq-gemini::before{content:"";position:absolute;inset:-3.5px 6px auto;height:1px;background:${M("var(--b)",85)}}.t3cq-row:hover{background:var(--f1)}.t3cq-row[data-active=yes]{background:${M(F,8.5)}}.t3cq-gemini[data-active=yes]{background:${M(PV,11)};box-shadow:inset 2px 0 0 ${PV}}.t3cq-row-weekly-only{background:${M(W,4.5)}}.t3cq-row-weekly-only[data-active=yes]{box-shadow:inset 2px 0 0 ${W},inset 0 0 0 1px ${M(W,24)}}.t3cq-row-muted{opacity:.85}.t3cq-name{position:relative;padding-left:9px;font-size:11px;font-weight:500;line-height:14px;color:${M(F,90)}}.t3cq-name::before{content:"";position:absolute;left:1px;top:50%;width:4px;height:4px;margin-top:-2px;border-radius:999px}.t3cq-row[data-active=yes] .t3cq-name{font-weight:600;color:${F}}.t3cq-row[data-active=yes] .t3cq-name::before{background:var(--g)}.t3cq-gemini[data-active=yes] .t3cq-name::before{background:${PV};box-shadow:0 0 0 2px ${M(PV,26)}}.t3cq-row-weekly-only[data-active=yes] .t3cq-name::before{background:${W};box-shadow:0 0 0 2px ${M(W,24)}}.t3cq-cell{display:grid;grid-template-columns:minmax(0,1fr) 29px;align-items:center;gap:0 4px;min-width:0;overflow:hidden}.t3cq-cell[data-window=weekly]{position:relative;padding-left:8px}.t3cq-cell[data-window=weekly]::before{content:"";position:absolute;left:0;top:50%;height:10px;width:1px;margin-top:-5px;background:${M("var(--b)",75)};pointer-events:none}.t3cq-cell[data-window=session]:not(.t3cq-cw):not(.t3cq-cs){grid-template-columns:minmax(0,1fr) 28px 36px}.t3cq-rst{text-align:right;font-size:9px;font-weight:450;line-height:13px;font-variant-numeric:tabular-nums;color:${M(MB,82)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t3cq-ex-s{display:none}.t3cq-ex-d{opacity:.65}.t3cq-ex-t{font-weight:500;opacity:.9;font-variant-numeric:tabular-nums}.t3cq-cs,.t3cq-cw{display:flex;align-items:center;justify-content:center}.t3cq-track{position:relative;height:5px;overflow:hidden;border-radius:999px;background:var(--f2)}.t3cq-tone-gemini.t3cq-track{background:${M(PV,16)}}.t3cq-tone-empty.t3cq-track{background:${M(F,7)};box-shadow:inset 0 0 0 1px ${M(MB,24)}}.t3cq-tone-empty.t3cq-track-zero{background:${M(PV,9)};box-shadow:inset 0 0 0 1px ${M(PV,32)}}.t3cq-track-crit{box-shadow:inset 0 0 0 1px ${M("#d94f4f",44)}}.t3cq-tone-weekly.t3cq-track{height:6px;background:${M(W,10)};border:1px dashed ${M(W,44)}}.t3cq-track[data-multi=yes]::after{content:"";position:absolute;inset:0 0 0 auto;width:3px;background:${M("#fff",60)}}.t3cq-fill{display:block;height:100%;border-radius:inherit;transition:width .24s cubic-bezier(.22,1,.36,1)}.t3cq-tone-gpt .t3cq-fill{background:var(--g)}.t3cq-tone-gemini .t3cq-fill{background:${PV}}.t3cq-tone-empty .t3cq-fill{background:none}.t3cq-tone-weekly .t3cq-fill{background:repeating-linear-gradient(-45deg,${W} 0 3px,${M(W,38)} 3px 5.5px)}.t3cq-cell[data-muted=yes] .t3cq-track{opacity:.45}.t3cq-cell[data-muted=yes] .t3cq-val{opacity:.68}.t3cq-val{text-align:right;font-size:9.5px;font-weight:500;line-height:13px;font-variant-numeric:tabular-nums}.t3cq-row[data-active=yes] .t3cq-val{font-weight:600}.t3cq-row-weekly-only .t3cq-vw{color:${WI}}.t3cq-cap{max-width:100%;font-size:9.5px;line-height:13px;color:${MB}}.t3cq-st{display:inline-flex;align-items:center;justify-content:center;flex:none;text-align:center;line-height:1}.t3cq-cap-weekly,.t3cq-cap-exhaust{display:inline-flex;align-items:center;justify-content:center;text-align:center;gap:3px;height:16px;padding:1px 6.5px 0;border-radius:6px;font-size:9.5px;font-weight:600;line-height:1}.t3cq-cap-weekly{color:${WI};background:${M(W,13)};box-shadow:inset 0 0 0 1px ${M(W,34)}}.t3cq-cap-exhaust{color:color-mix(in srgb,#c084fc 84%,${F});background:${M(PV,14)};box-shadow:inset 0 0 0 1px ${M(PV,36)}}:root:not(.dark) .t3cq-cap-exhaust{color:#7e22ce;background:${M(PV,10)};box-shadow:inset 0 0 0 1px ${M(PV,30)}}.t3cq-empty{padding:10px 8px;text-align:center;font-size:11px;color:${MB}}.t3cq-current{display:grid;grid-template-rows:0fr;opacity:0;pointer-events:none;transition:grid-template-rows .2s cubic-bezier(.22,1,.36,1),opacity .1s}.t3cq-root[data-open=no] .t3cq-current{grid-template-rows:1fr;opacity:1;pointer-events:auto;transition:grid-template-rows .21s cubic-bezier(.32,.08,.24,1),opacity .13s .07s}.t3cq-current-clip{min-height:0;overflow:hidden}@container (max-width:283px){.t3cq-cols,.t3cq-row{grid-template-columns:minmax(38px,.34fr) minmax(0,1.34fr) minmax(0,.94fr);gap:0 6px}.t3cq-cell[data-window=weekly],.t3cq-col-win:last-child{padding-left:7px}.t3cq-cell[data-window=session]:not(.t3cq-cw):not(.t3cq-cs){grid-template-columns:minmax(0,1fr) 28px 35px}.t3cq-cols{padding-inline:10px}.t3cq-row{padding-inline:5px}}@container (max-width:255px){.t3cq-col-long,.t3cq-ex-l{display:none}.t3cq-col-short,.t3cq-ex-s{display:inline}.t3cq-cols,.t3cq-row{grid-template-columns:38px minmax(0,1.32fr) minmax(0,.96fr);gap:0 5px}.t3cq-cell[data-window=weekly],.t3cq-col-win:last-child{padding-left:6px}.t3cq-list,.t3cq-row{padding-inline:4px}.t3cq-cols{padding-inline:8px}.t3cq-cell{grid-template-columns:minmax(0,1fr) 27px;gap:0 3px}.t3cq-cell[data-window=session]:not(.t3cq-cw):not(.t3cq-cs){grid-template-columns:minmax(0,1fr) 27px 32px}.t3cq-val{font-size:9px}.t3cq-rst{font-size:8.5px}}@container (max-width:232px){.t3cq-cols,.t3cq-row{grid-template-columns:35px minmax(0,1.36fr) minmax(0,.94fr);gap:0 3px}.t3cq-cell[data-window=weekly],.t3cq-col-win:last-child{padding-left:5px}.t3cq-list,.t3cq-row{padding-inline:3px}.t3cq-cols{padding-inline:6px}.t3cq-cell{grid-template-columns:minmax(0,1fr) 26px;gap:0 2px}.t3cq-cell[data-window=session]:not(.t3cq-cw):not(.t3cq-cs){grid-template-columns:minmax(0,1fr) 26px 30px}.t3cq-rst{font-size:8px}.t3cq-cap-weekly,.t3cq-cap-exhaust{padding:1px 4px 0;font-size:8.5px}.t3cq-name{font-size:10.5px}}.t3cq-refresh{display:grid;place-items:center;flex:0 0 22px;margin-left:auto;width:22px;height:22px;padding:0;background:transparent;color:var(--m);border:0;border-radius:7px;cursor:pointer}.t3cq-refresh:hover,.t3cq-refresh:focus-visible{color:var(--f);background:var(--f2)}.t3cq-refresh:focus-visible{outline:1px solid currentColor}.t3cq-refresh[aria-disabled=true]{cursor:default;opacity:.7}.t3cq-refresh[aria-busy=true] svg{animation:t3cqspin 1s linear infinite;color:var(--p)}@keyframes t3cqspin{to{transform:rotate(360deg)}}.t3cq-hint[data-warning=yes]::before{background:#e49b33}.t3cq-hint[data-warning=yes]{color:color-mix(in srgb,#d6932b 64%,var(--f))}@container (max-width:248px){.t3cq-bar-row{gap:2px}.t3cq-toggle{padding:0 3px;gap:2px}.t3cq-sum{gap:1px}.t3cq-sum-sep{display:none}}@media (prefers-reduced-motion:reduce){.t3cq-root,.t3cq-root *{transition:none!important;animation:none!important}}`;
 const cell=(r,w)=>{
  const k=w.kind,aria=r.name+(r.gemini?" Gemini":"")+" "+(k==="session"?"5小时":"周额度")+" · "+w.desc;
  if(k==="session"&&w.weeklyOnly&&w.caption!=="已断开")return h("div",{className:"t3cq-cell t3cq-cw","data-window":k,"data-tone":"weekly","data-caption":"仅周额度","data-muted":w.muted?"yes":"no",title:w.desc,"aria-label":aria},h("span",{className:"t3cq-cap t3cq-cap-weekly"},"仅周额度"));
  if(k==="session"&&w.caption!=="已断开"&&(w.blocked||(Number.isFinite(w.value)&&w.value===0))){const el=w.blocked?"周已用尽":"已用尽",rt=w.exhaustReset||"";return h("div",{className:"t3cq-cell t3cq-cw","data-window":k,"data-tone":"exhaust","data-caption":el,"data-reset":rt,"data-muted":"no",title:w.desc,"aria-label":aria},h("span",{className:"t3cq-cap t3cq-cap-exhaust"},w.blocked?h("span",null,h("span",{className:"t3cq-ex-l"},"周已用尽"),h("span",{className:"t3cq-ex-s"},"周尽")):"已用尽",rt?h("span",{className:"t3cq-ex-d"},"·"):null,rt?h("span",{className:"t3cq-ex-t"},rt):null))}
  if(!Number.isFinite(w.value)){const st=w.caption&&w.caption!=="重置未知"?w.caption:"—";return h("div",{className:"t3cq-cell t3cq-cs","data-window":k,"data-tone":"empty","data-caption":st,"data-muted":"yes",title:w.desc,"aria-label":aria},h("span",{className:"t3cq-cap t3cq-st"},st))}
  const c=Math.max(0,Math.min(100,w.value)),z=c===0&&w.tone!=="weekly",t=w.tone==="weekly"?"weekly":c===0?"empty":w.tone==="gemini"?"gemini":"gpt";
  return h("div",{className:"t3cq-cell","data-window":k,"data-tone":t,"data-zero":c===0?"yes":"no","data-caption":w.caption,"data-multi":w.multiple?"yes":"no","data-muted":w.muted?"yes":"no",title:w.desc,"aria-label":aria},
   h("span",{className:"t3cq-track t3cq-tone-"+t+(c>0&&c<=5?" t3cq-track-crit":"")+(z&&k==="weekly"?" t3cq-track-zero":""),"data-multi":w.multiple?"yes":"no","aria-hidden":true},h("span",{className:"t3cq-fill",style:{width:c+"%"}})),
   h("span",{className:"t3cq-val"+(w.tone==="weekly"?" t3cq-vw":"")},Math.round(c)+"%"),
   k==="session"?h("span",{className:"t3cq-rst"},w.resetShort||"—"):null);
 };
 return h("section",{ref:R[0],"data-workspace-quota":"v2","data-ui-rev":"2.9","data-open":isOpen?"yes":"no","data-gemini":hasGemini?"yes":"no",className:"dropdown-glass rounded-2xl t3cq-root","aria-label":full,style:{pointerEvents:"auto",marginTop:"auto",flex:"0 0 auto",maxHeight:maxH+"px","--quota-row":rowH+"px"},onKeyDown:e=>{if(e.key==="Escape"&&isOpen){e.preventDefault();e.stopPropagation();setOpen?.(false);R[7].current?.focus()}}},
  h("div",{ref:R[1],className:"t3cq-head"},
   h("div",{className:"t3cq-bar-row"},h("span",{id:tId,className:"t3cq-title"},title),
    h("button",{type:"button",className:"t3cq-refresh","aria-label":"刷新额度","aria-disabled":disabled,"aria-busy":!!sync.busy,title:!props.online?"已断开":sync.message||"刷新所有可用账号",onClick:e=>{e.stopPropagation();if(!disabled)sync.manual()}},
     h("svg",{width:14,height:14,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},
      h("path",{d:"M20 11a8 8 0 1 0-2 6M20 5v6h-6"}))),
    h("button",{ref:R[7],type:"button",className:"t3cq-toggle","aria-expanded":isOpen,"aria-controls":pId,"aria-label":(isOpen?"收起":"展开")+" "+full+(hasCodex?"，Codex 5小时 "+sP+"，周额度 "+wP:""),onClick:()=>setOpen?.(!isOpen)},
     hasCodex?[h("span",{key:"s",className:"t3cq-sum"},h("span",{className:"t3cq-sum-k"},"5h"),h("strong",{className:"t3cq-pct","data-summary":"session"},sP)),h("span",{key:"d",className:"t3cq-sum-sep","aria-hidden":true},"·"),h("span",{key:"w",className:"t3cq-sum"},h("span",{className:"t3cq-sum-k"},"周"),h("strong",{className:"t3cq-pct","data-summary":"weekly"},wP))]:h("span",{className:"t3cq-sum-k"},isOpen?"收起":"展开"),
     h("svg",{className:"t3cq-chevron",viewBox:"0 0 12 12",width:11,height:11,fill:"none","aria-hidden":true},h("path",{d:"M2.5 7.5L6 4L9.5 7.5",stroke:"currentColor",strokeWidth:1.5,strokeLinecap:"round",strokeLinejoin:"round"})))),
   hintShow?h("div",{className:"t3cq-hint",role:"status","aria-live":"polite","data-warning":props.warning&&!hintIsPrev?"yes":"no","data-preview":hintIsPrev?"yes":"no",style:hintIsPrev?{"--hd":dotColor}:undefined,title:hintIsPrev?hoveredRow.desc:(hintTitle||hTx)},hintShow):null,
   props.active?h(QuotaDualLine,{active:props.active,isOpen}):null),
  h("div",{ref:R[2],id:pId,role:"region","aria-labelledby":tId,"aria-hidden":!isOpen,className:"t3cq-panel","data-open":isOpen?"yes":"no"},
   h("div",{ref:R[3],className:"t3cq-panel-inner"},
    h("div",{ref:R[4],className:"t3cq-divider","aria-hidden":true}),
    h("div",{ref:R[5],className:"t3cq-cols","aria-hidden":true},h("span",{className:"t3cq-col-name"},"账号"),h("span",{className:"t3cq-col-win"},h("span",{className:"t3cq-col-long"},"5小时"),h("span",{className:"t3cq-col-short"},"5h")),h("span",{className:"t3cq-col-win"},h("span",{className:"t3cq-col-long"},"周额度"),h("span",{className:"t3cq-col-short"},"周"))),
    h("div",{ref:R[6],className:"t3cq-list",role:"list","aria-label":"账号 5小时与周额度",tabIndex:isOpen?0:-1},
     list.length?list.map((r,i)=>h("div",{key:r.key??i,role:"listitem","aria-label":r.desc,className:"t3cq-row"+(r.gemini?" t3cq-gemini":"")+(r.weeklyOnly?" t3cq-row-weekly-only":"")+(r.muted&&!r.active?" t3cq-row-muted":""),"data-active":r.active?"yes":"no","data-muted":r.muted?"yes":"no","data-weekly-only":r.weeklyOnly?"yes":"no","data-family":r.family,title:r.desc,onMouseEnter:()=>setHoverKey(r.key),onMouseLeave:()=>setHoverKey(k=>k===r.key?null:k),onFocus:()=>setHoverKey(r.key),onBlur:()=>setHoverKey(k=>k===r.key?null:k)},h("span",{className:"t3cq-name"},r.name),cell(r,r.session),cell(r,r.weekly))):h("div",{className:"t3cq-empty",role:"listitem"},"暂无额度数据")))),
  h("style",null,css));
}
