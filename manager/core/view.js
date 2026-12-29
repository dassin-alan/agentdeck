function T3WorkShelf({model,renderRow,navigate,archive,confirmArchive=message=>window.confirm(message)}){
 const h=Z.createElement,{ui,sections,done}=model,{tools,query,project,filter,choose,view,show,patch,multi,setMulti,clear,update}=ui;
 const [busy,setBusy]=Z.useState(false),[selected,pick]=Z.useState(new Set()),rootId=Z.useId(),current=Z.useRef(model),inFlight=Z.useRef(false);
 const [notice,tell]=Z.useState(""),toggle=Z.useRef(null),search=Z.useRef(null);
 const [following,selectFollow]=Z.useState(null);
 const cursor=Z.useRef(null),inbox=sections.find(x=>x.id==="pending")?.rows??[];
 Z.useLayoutEffect(()=>{
  const i=inbox.findIndex(a=>a.key===model.route);
  if(i>=0)cursor.current={scope:ui.scope,route:model.route,order:inbox.slice(i+1).concat(inbox.slice(0,i+1)).map(a=>a.version)};
  else if(!inbox.length||cursor.current?.scope!==ui.scope||cursor.current?.route!==model.route)cursor.current=null
 },[model]);
 function advance(){
  const live=new Map(inbox.map(a=>[a.version,a]));
  const next=live.get(cursor.current?.order.find(k=>live.has(k)))??inbox[0];
  if(!next)return;
  patch({pending:true});navigate?.(next.t)
 }
 const followPage=sections.find(x=>x.id==="pending")?.items.filter(x=>x.state==="follow")??[];
 const chosen=followPage.filter(x=>following?.has(x.version));
 Z.useLayoutEffect(()=>{
  if(following&&(!followPage.length||multi))selectFollow(null);
  else if(following&&following.size!==chosen.length)selectFollow(new Set(chosen.map(x=>x.version)))
 },[model,following,multi]);
 function moveBack(){
  const valid=chosen.filter(x=>r12Key(x.t)===x.version&&r12State(x.t,ui.prefs.marks?.[x.version],x.checked)==="follow");
  if(valid.length&&r12Action(valid.map(x=>x.t),"r12-done")){selectFollow(null);tell("已移回 "+valid.length+" 条")}
 }
 const preview=useR13Preview(model,navigate,tell);
 const resultsOf=m=>m?.sections.find(s=>s.id==="done");
 const available=m=>m?.ui.multi&&m.ui.tools?resultsOf(m)?.items??[]:[];
 const targets=available(model).filter(a=>selected.has(a.version));
 Z.useLayoutEffect(()=>{current.current=model;
  if(targets.length!==selected.size)pick(new Set(targets.map(a=>a.version)));
  if(!resultsOf(model)?.open&&multi)setMulti(false)
 },[model,multi,selected]);
 Z.useLayoutEffect(()=>()=>{current.current=null},[]);
 Z.useLayoutEffect(()=>{tell("");pick(new Set())},[ui.scope]);
 Z.useLayoutEffect(()=>{if(tools)search.current?.focus()},[tools]);
 const probeRef=Z.useRef(null);
 probeRef.current={regular:model.regularProbeStamps??[],stamps:model.probeStamps};
 Z.useLayoutEffect(()=>{
  if(model.probeStamps&&ui.pruneProbes)ui.pruneProbes(model.probeStamps)
 },[model.probeStamps,ui.pruneProbes]);
 Z.useEffect(()=>{
  if(model.probePaused||!model.probeRotate||!ui.rotateProbes)return;
  const id=setTimeout(()=>{
   const cur=probeRef.current;
   if(cur?.stamps)ui.rotateProbes(cur.regular,cur.stamps)
  },Math.max(15,Number(ui.probeMs)||3000));
  return()=>clearTimeout(id)
 },[model.probePaused,model.probeRotate,ui.probeState?.turn,ui.rotateProbes,ui.probeMs]);
 const button=(label,fn,attrs={})=>h("button",{type:"button",disabled:busy,onClick:fn,...attrs},label);
 const summary=[query,project&&(done.find(a=>a.pk===project)?.projectName||"项目"),ui.starOnly&&"收藏",ui.unreadOnly&&"未读",ui.account,ui.day,ui.model,ui.sort&&"已排序"].filter(Boolean).join(" · ");
 const close=()=>{setMulti(false);show(false);toggle.current?.focus()};
 const escape=e=>{
  if(e.key!=="Escape"||busy||e.isComposing)return;
  e.preventDefault();e.stopPropagation();
  if(multi){setMulti(false);search.current?.focus()}else if(tools)close();else if(summary)clear()
 };
 async function batch(id){
  if(inFlight.current||!targets.length)return;
  inFlight.current=true;setBusy(true);let n=0,skipped=0,failed=0,unknown=false;
  const label=id==="archive"?"归档":"更新",keys=targets.map(a=>a.version);
  try{
   if(id==="archive"&&!await confirmArchive("将选中的 "+keys.length+" 条已完成对话归档？可从归档区恢复。"))return;
   const marks=[];
   for(const k of keys){
    const live=current.current;
    if(!live||ui.scope!==live.ui.scope)break;
    const a=available(live).find(x=>x.version===k);
    if(!a||a.state!=="done"||r12Key(a.t)!==k||r12State(a.t,live.ui.prefs.marks?.[k],a.checked)!=="done"){skipped++;continue}
    if(id!=="archive"){marks.push(a.t);continue}
    let confirmed=false,result;
    try{result=await archive(a.t,()=>{if(!confirmed)n++;confirmed=true})}
    catch{unknown=true}
    if(result?._tag!=="Success"||!confirmed){if(!confirmed)failed++;unknown=true;break}
   }
   if(marks.length){if(r12Action(marks,"r12-"+id))n=marks.length;else failed=marks.length}
   const msg="已确认"+label+" "+n+" 条，跳过 "+skipped+"，失败或未确认 "+failed+"，未执行 "+(keys.length-n-skipped-failed)+(unknown?"。操作已停止，请核对列表。":"");
   if(unknown)window.alert(msg);
   tell(msg);pick(new Set())
  }catch{window.alert("操作未确认，请核对列表。");pick(new Set())}
  finally{inFlight.current=false;setBusy(false)}
 }
 function controls(page){
  const select=(name,value,opts,fn)=>h("select",{"aria-label":name,disabled:busy,value:value||"",onChange:e=>fn(e.target.value)},
   h("option",{value:""},name),...Array.from(opts,([v,n])=>h("option",{key:v,value:v},n)));
  const list=k=>new Map(done.filter(a=>a[k]).map(a=>[a[k],a[k]]));
  const chip=(key,title)=>button(title,()=>update({[key]:!ui[key]}),{"aria-pressed":!!ui[key]});
  const selectedAll=page.length&&page.every(a=>selected.has(a.version));
  return h("div",{className:"r12-tools",onKeyDown:e=>{escape(e);e.stopPropagation()}},
   h("input",{type:"search",ref:search,disabled:busy,value:query,placeholder:"标题、项目、账号或模型","aria-label":"筛选已完成任务",onChange:e=>filter(e.target.value)}),
   h("div",{className:"r13-chips"},chip("starOnly","★ 收藏"),chip("unreadOnly","未读"),button("清空",clear),button(view.compact?"标准":"紧凑",()=>patch({compact:!view.compact}))),
   h("div",{className:"r13-picks"},
    select("全部时间",ui.day,["今天","昨天","近七天"].map(v=>[v,v]),day=>update({day})),
    select("全部项目",project,new Map(done.map(a=>[a.pk,a.projectName])),v=>choose(v||null)),
    select("全部账号",ui.account,list("account"),account=>update({account})),select("全部模型",ui.model,list("model"),model=>update({model})),
    select("最近完成",ui.sort,[["old","最早完成"],["unread","未读优先"],["star","收藏优先"],["duration","耗时最长"],["project","按项目"]],sort=>update({sort})),
    button(multi?"退出多选":"多选",()=>setMulti(!multi),{"aria-pressed":multi})),
   multi?h("div",null,button("选中本页",()=>pick(new Set(page.map(a=>a.version))),{disabled:busy||!!selectedAll||!page.length}),button("取消 "+targets.length,()=>pick(new Set()),{disabled:busy||!targets.length})):null,
   targets.length?h("div",null,button("标已读",()=>batch("read")),button("标未读",()=>batch("unread")),button("收藏",()=>batch("star")),button("取消收藏",()=>batch("unstar")),button("待跟进",()=>batch("follow")),button(busy?"操作中…":"归档…",()=>batch("archive"))):null)
 }
 return h(Z.Fragment,null,h("style",null,t3WorkCSS),preview.element,
 (model.probes??[]).map(p=>h(R14ReceiptProbe,{key:p.stamp,...p,update:ui.setChecks,defer:model.probeStamps?.size>96})),
 sections.map(({id,title,rows,page,items,open,extra})=>{
  const results=id==="done",pending=id==="pending",unread=results?rows.filter(i=>i.unread).length:0,entries=[],domId=rootId+"-"+id;
  let last=null;
  for(const item of items){
   const key=item.version,date=results&&(!ui.sort||ui.sort==="old")&&(item.pin&&!ui.sort?"置顶":r12Date(item.end,ui.now));
   if(date&&date!==last){last=date;entries.push(h("li",{key:"d"+item.key,className:"r12-date"},date))}
   const row=renderRow(item.t,"working","shelf:"+id);
   const follow=pending&&item.state==="follow"&&following;
   entries.push((follow||results&&tools&&multi)?h("li",{key:item.key,className:"r12-choice"},h("input",{type:"checkbox",disabled:busy,"aria-label":"选择 "+item.t.title,checked:(follow?following:selected).has(key),onKeyDown:e=>{e.stopPropagation();if(e.key==="Enter")e.currentTarget.click();if(follow&&e.key==="Escape")selectFollow(null);else escape(e)},onChange:()=>(follow?selectFollow:pick)(prev=>{const next=new Set(prev);if(!next.delete(key))next.add(key);return next})}),h("ul",null,row)):row)
  }
  return h("li",{key:id,className:"t3ws-shelf r13-"+id+(view.compact?" r13-compact":""),"data-testid":"sidebar-"+(results?"completed":pending?"pending":"working")+"-header",onKeyDown:results?escape:undefined},
   h("div",{className:"r12-head"},button(h(Z.Fragment,null,title,h("span",{className:"t3ws-count"},results&&rows.length!==done.length?rows.length+"/"+done.length:rows.length),unread?h("small",null,unread+" 未读"):null,h("i",{"aria-hidden":true})),()=>patch({[id]:!open}),{className:"t3ws-trigger","aria-expanded":open,"aria-controls":domId,"data-sidebar-row":"shelf:"+id}),
   results?button(tools&&open?"×":"···",()=>{if(tools&&open)close();else{patch({done:true});show(true)}},{ref:toggle,className:"r12-filter","aria-pressed":tools&&open,title:"筛选、收藏与批量操作","aria-label":"筛选、收藏与批量操作"}):pending?button("下一条",advance,{title:"逐个处理",className:"r12-date"}):null),
   h("div",{id:domId,hidden:!open},results&&tools&&open?controls(page):null,
   pending&&open&&followPage.length?h("div",{className:"r13-follow",onKeyDown:e=>{if(e.key==="Escape"){e.stopPropagation();selectFollow(null)}}},
    button(following?"取消":"多选跟进",()=>{setMulti(false);selectFollow(following?null:new Set())}),
    following?button("移回已完成 · "+chosen.length,moveBack,{disabled:busy||!chosen.length}):null):null,
   results&&summary&&!tools?h("div",{className:"r13-notice"},summary,button("清空",clear)):null,
   results&&notice?h("div",{className:"r13-notice",role:"status"},notice,button("关闭",()=>tell(""))):null,
   open?h("ul",{className:"t3ws-items",onMouseOver:results?preview.hover:undefined,onMouseLeave:results?preview.leave:undefined,onKeyDown:results?e=>{if(e.altKey&&e.key==="Enter"){const key=e.target.closest?.("[data-sidebar-row]")?.querySelector("[data-r13-key]")?.dataset.r13Key;if(key){e.preventDefault();window.dispatchEvent(new CustomEvent("r13:peek",{detail:key}))}}}:undefined,"aria-label":title},entries.length?entries:h("li",{className:"r12-date"},results?summary?"没有匹配的结果":"暂无已完成任务":"暂无进行中的任务")):null,
   open&&(extra>0||view[id+"More"]>0)?h("div",{className:"r12-more"},extra>0?button(results?"查看更多 · 余 "+extra:"展开其余 "+extra+" 条",()=>patch({[id+"More"]:(view[id+"More"]||0)+(results?20:extra)})):null,view[id+"More"]>0?button("收起",()=>patch({[id+"More"]:0})):null):null))
 }))
}
