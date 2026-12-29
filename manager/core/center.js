function r13Trend(all,now){
 const last=all.at(-1);
 if(!last||last[2]<=now||last[0]>now+30000||now-last[0]>900000)return "等待新样本";
 const data=r132Stats(all,now);
 return data.summary+" · "+data.forecast
}
function r132Stats(all,now){
 // Count only observed changes bracketed by usable samples of the same reset window.
 const day=86400000,cut=new Date(now).setHours(0,0,0,0);
 const good=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite)&&x[1]>=0&&x[1]<=100&&x[2]>x[0]&&x[0]<=now+30000&&x[0]>now-7*day;
 const rows=all.filter(good).slice(-672),last=rows.at(-1);
 const connected=(a,b)=>b[2]===a[2]&&b[0]>a[0]&&b[0]-a[0]<=1800000&&b[1]<=a[1];
 const part=(name,points,start)=>{
  let used=0,pairs=0,path="",broken=!points.length||points[0][0]>start+900000;
  const first=points[0]?.[0],span=Math.max(1,points.at(-1)?.[0]-first);
  points.forEach((x,i)=>{
   const prev=points[i-1],join=i>0&&connected(prev,x);
   if(join){used+=prev[1]-x[1];pairs++}
   else if(i)broken=true;
   path+=(join?"L":"M")+(1+198*(x[0]-first)/span).toFixed(1)+" "+(41-.4*x[1]).toFixed(1);
  });
  return {name,path,first,pairs,broken,value:pairs?used.toFixed(1)+" 点":"样本不足"}
 };
 const cycle=rows.filter(x=>x[2]===last?.[2]);
 const ranges=[part("今日",rows.filter(x=>x[0]>=cut),cut),part("24 小时",rows.filter(x=>x[0]>=now-day),now-day),part("7 天",rows,now-7*day),part("本周期",cycle,-Infinity)];
 const summary="已观测消耗（百分点） · "+ranges.map(x=>x.name+" "+x.value).join(" · ")+(ranges.some((x,i)=>i<3&&x.broken)?" · 覆盖不完整":"");
 const recent=cycle.filter(x=>x[0]>=now-7200000),first=recent[0];
 let forecast="暂不估算";
 if(!last||last[2]<=now||now-last[0]>900000||last[0]>now||all.at(-1)!==last)forecast="待刷新";
 else if(recent.length>=4&&last[0]-first[0]>=900000&&first[1]-last[1]>=3&&last[1]>0&&
    recent.every((x,i)=>!i||connected(recent[i-1],x))){
  const speed=(first[1]-last[1])/(last[0]-first[0]);
  const end=last[0]+last[1]/speed;
  forecast=end<=now?"预测已过期 · 待刷新":(speed*3600000).toFixed(1)+" 点/时 · 按近期速度预计"+
   (end<last[2]?"约 "+Math.max(1,Math.ceil((end-now)/60000))+" 分钟用尽":"可用至重置")
 }
 return {summary,ranges,forecast}
}
function R132Chart({points,now}){
 const h=Q.createElement,[which,choose]=Q.useState(1);
 if(!points?.length)return h("div",null,"等待连续样本");
 const {ranges,forecast,summary}=r132Stats(points,now),slot=ranges[which];
 return h("div",{className:"r132-chart",title:summary},
  h("div",{className:"r132-choice"},ranges.map((x,i)=>h("button",{key:x.name,type:"button","aria-pressed":i===which,onClick:()=>choose(i)},x.name))),
  slot.pairs>0?h("svg",{viewBox:"0 0 200 42",role:"img","aria-label":slot.name+"剩余额度曲线，断开处为重置、回升或采样缺口"},
   h("path",{d:"M1 1H199M1 21H199M1 41H199",stroke:"currentColor",opacity:.16}),
   h("path",{d:slot.path,stroke:"currentColor",strokeWidth:1.65,fill:"none"})):null,
  h("div",null,slot.pairs?"观测消耗 "+slot.value+"（百分点）"+(slot.broken?" · 仅计已观测区间":""):slot.value),
  h("div",null,forecast))
}
function r132Window(w,p){
 const fields=[w.kind,w.id,w.windowDurationMins];
 if(p.driver==="antigravity"&&(w.modelId||w.model||w.label))fields.push(w.modelId||w.model||w.label);
 return fields
}
function useR13History(env,providers,online,now){
 // Keep only numeric samples indexed by an opaque local identity, never account labels.
 const [history,set]=Q.useState({});
 Q.useEffect(()=>{
  if(!online||!providers?.length||!globalThis.crypto?.subtle)return;
  let disposed=false;
  const store="t3.r13.quota.samples";
  (async()=>{
   const incoming=[];
   for(const p of providers){
    const key=r13Principal(p),info=quotaInfo(p);
    if(!key||!info?.valid||now-info.stamp>900000||info.stamp>now+30000)continue;
    for(const w of p.usageLimits.windows){
     const reset=Date.parse(w.resetsAt);
     if(!["weekly","session"].includes(w.kind)||w.id==="individual"||!Number.isFinite(reset)||reset<=now||
        !Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100||p.driver==="antigravity"&&!r132Gemini(w))continue;
     const windowKey=r132Window(w,p);
     const token=JSON.stringify([env,key,...windowKey]);
     const bytes=await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
     const id=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
     incoming.push([id,JSON.stringify([p.instanceId,...windowKey]),[info.stamp,100-w.usedPercent,reset],key])
    }
   }
   if(disposed)return;
   let cache={};try{cache=JSON.parse(localStorage.getItem(store))??{}}catch{}
   const next={},out={};let changed=false;
   for(const [k,points] of Object.entries(cache)){
    if(!/^[0-9a-f]{64}$/.test(k)||!Array.isArray(points))continue;
    const fresh=points.filter(x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite)&&x[0]>now-604800000&&x[0]<=now+30000&&x[1]>=0&&x[1]<=100&&x[2]>x[0]);
    if(fresh.length)next[k]=fresh.slice(-672);
    if(fresh.length!==points.length)changed=true
   }
   for(const [id,label,sample,principal] of incoming){
    const points=next[id]??=[],last=points.at(-1);
    if(!last||sample[0]>last[0]){
     if(last&&last[2]===sample[2]&&Math.floor(last[0]/900000)===Math.floor(sample[0]/900000))points.pop();
     points.push(sample);if(points.length>672)points.shift();changed=true
    }
    out[label]={points,principal};
   }
   if(changed){
    const top=Object.entries(next).sort((a,b)=>b[1].at(-1)[0]-a[1].at(-1)[0]).slice(0,64);
    try{localStorage.setItem(store,JSON.stringify(Object.fromEntries(top)))}catch{}
   }
   set({env,out})
  })().catch(()=>{});
  return()=>{disposed=true}
 },[env,online,providers]);
 return (p,w)=>{
  const record=history.env===env&&history.out?.[JSON.stringify([p.instanceId,...r132Window(w,p)])];
  const x=record?.points?.at(-1);
  return x&&record.principal===r13Principal(p)&&x[2]===Date.parse(w.resetsAt)&&x[0]===Date.parse(p.usageLimits?.checkedAt)&&x[1]===100-w.usedPercent?record.points:null
 }
}
function r132Gemini(w){
 return !/^3p-/i.test(w.id||"")&&(/^gemini-/i.test(w.id||"")||/^(gemini\b|session$|weekly$)/i.test(w.label?.trim()||""))
}
function r132Health(p,item,progress,online,a,now){
 const id=p?.instanceId,d=p?.usageLimits;
 if(!online)return "离线";
 if(p?.auth?.status==="unauthenticated"||item?.reason==="登录失效")return "登录失效";
 if(!p||!p.installed||progress?.verify||d?.r13Verify||p.auth?.status!=="authenticated")return "待核验";
 if(progress?.retry>now)return "刷新冷却";
 if(!d||d.unavailable||d.needsUsageAccess)return "额度不可用";
 const stamp=Date.parse(d.checkedAt);
 if(!Number.isFinite(stamp)||stamp>now+30000||stamp<now-900000)return "数据过期";
 const windows=(d.windows||[]).filter(w=>w.id!=="individual"&&["session","weekly"].includes(w.kind)&&(p.driver!=="antigravity"||r132Gemini(w)));
 if(!windows.length||windows.some(w=>!(Date.parse(w.resetsAt)>now)||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100))return "待核验";
 if(windows.some(w=>w.usedPercent===100))return "额度不足";
 if(a?.locked&&id===(a.actualId||a.identity))return "已锁定";
 if(a?.policy?.cooling?.includes(id))return "交接冷却";
 if(windows.some(w=>100-w.usedPercent<=(w.kind==="session"&&p.driver==="codex"?a?.policy?.threshold||15:15)+5))return "低额度";
 if(a?.running&&id===a.actualId)return "使用中";
 return "正常"
}
function R13Details({row,props,item,why,trend,btn,a}){
 const h=Q.createElement,id=JSON.parse(row.key)[1],p=props.providers?.find(x=>x.instanceId===id);
 const now=Date.now(),sync=props.synced,progress=sync?.progress?.get(id);
 const status=progress?.verify?"身份待核验":progress?.busy?"刷新中":progress?.retry>now?"冷却 "+Math.ceil((progress.retry-now)/1000)+" 秒":sync?.errors?.get(id);
 const windows=props.online&&p&&!p.usageLimits?.unavailable&&!p.usageLimits?.needsUsageAccess?
  (p.usageLimits?.windows??[]).filter(w=>["session","weekly"].includes(w.kind)&&w.id!=="individual"&&(!row.gemini||!/^3p-/i.test(w.id||"")&&(/^gemini-/i.test(w.id||"")||/^(gemini\b|session$|weekly$)/i.test(w.label?.trim()||"")))):[];
 return h("div",{className:"r13-detail",role:"region","aria-label":row.name+" 额度详情"},
  h("div",null,h("strong",null,row.uncertain?"部分待核验":row.partialUse?"部分可用":r132Health(p,item,progress,props.online,a,now)),
   Number.isFinite(Date.parse(p?.usageLimits?.checkedAt))?" · 更新于 "+new Date(p.usageLimits.checkedAt).toLocaleTimeString():" · 更新时间未知"),
  h("div",null,row.desc),
  !row.gemini&&a?.policy&&h("div",null,a.policy.notes?.[id]),
  h("div",null,why||(!item?"仅查看额度":item.reason||"身份与模型已核对")),
  (row.pools?.map(x=>x.win)??windows).map((w,i)=>{
   const reset=Date.parse(w.resetsAt),stamp=Date.parse(p.usageLimits.checkedAt);
   const ok=reset>now&&stamp<=now+30000&&stamp>=now-900000&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100;
   return h("div",{className:"r13-window",key:i},h("b",null,(row.gemini?(w.label||w.id||"Gemini")+" · ":"")+(w.kind==="session"?"5 小时":"周额度")+" · "+(ok?(100-w.usedPercent).toFixed(1)+"%":"待核验")),
    h("div",null,reset>now?"重置于 "+new Date(reset).toLocaleString():Number.isFinite(reset)?"已到重置时间":"未提供重置时间"),
    ok?h(R132Chart,{points:trend(p,w),now,key:JSON.stringify([id,w.kind,w.id])}):null)
  }),
  h("div",{role:"status"},status||""),
  btn("只刷新 "+row.name,()=>sync?.manual(id),!props.online||!progress||!!sync.manualBusy||progress.busy||progress.retry>now))
}
function R13Strategy({a,btn}){
 const h=Q.createElement,cfg=a.policy;
 if(!cfg)return null;
 const disabled=a.locked||a.blocked||!a.r11;
 const select=(op,title,opts)=>h("label",null,title,h("select",{"aria-label":title,value:cfg[op],disabled,onChange:e=>cfg.adjust(op,op==="threshold"?+e.target.value:e.target.value)},opts.map(([v,n])=>h("option",{value:v,key:v},n))));
 return h("div",{className:"r13-policy"},
  select("strategy","选号策略",[["balanced","均衡"],["reset","优先即将重置"],["long","优先剩余额度"],["idle","空闲优先"],["endurance","长任务"],["fixed","固定顺序"]]),
  select("threshold","5 小时切换线",[15,20,25,30,35,40].map(n=>[n,n+"%"])),
  cfg.strategy==="endurance"&&h("div",null,"短周期 35% · 周额度 25% · 空闲 20% · 稳定 15% · 重置 5%。缺项按有效指标折算。"),
  h("div",null,"提前 5 个百分点预警。保留账号只在无其他候选时接手，默认不接新任务。"),
  a.allowed.map((k,i)=>{
   const row=a.rows.find(x=>x.key===k);
   return row?h("div",{className:"r9-flex",key:k},h("b",null,(i+1)+" · "+row.name),
    btn("优先",()=>cfg.adjust("first",k),disabled||i===0,"移到固定顺序第一位"),
    btn(cfg.reserve.includes(k)?"取消保留":"保留",()=>cfg.adjust("reserve",k),disabled),
    h("small",{className:"r132-score"},cfg.notes?.[row.id])):null
  }))
}
function R13History({events,a,exact,label}){
 const h=Q.createElement,rows=events||[],stages=["检测额度风险","核对在途操作","选择备用账号","确认原运行结束或中断","核对交接摘要","提交续接请求","核实目标账号启动"];
 const phase={cut:"已请求中断",requested:"已记录续接请求 · 待对账",sent:"已提交 · 等待核实",stopped:"已停止",rejected:"已拒绝",refused:"宿主已拒绝，请手动核对",review:"提交结果未知，已暂停自动重发"};
 const current=rows.find(x=>x.id===a.runId);
 const summary=a.locked?"已锁定":!a.enabled?"手动模式":
   current?phase[current.phase]:
   a.low?(exact?.reason==="no_candidate"?"没有合格备选，保留当前任务":exact?.reason==="selected"?"已选定备用账号":"检测到额度风险，核对在途操作"):"";
 const count=phase=>rows.filter(x=>x.phase===phase).length;
 return h("div",{className:"r132-history"},
  summary&&h("div",{role:"status"},summary),
  h("details",null,h("summary",null,"交接流程"),h("ol",null,stages.map(x=>h("li",{key:x},x)))),
  !rows.length?h("div",null,"暂无后台交接记录"):h("div",null,
   "最近 "+rows.length+" 次 · 已提交 "+count("sent")+" · 已接手 "+rows.filter(x=>a.confirmed?.(x)).length+" · 待对账 "+(count("requested")+count("review"))+" · 已拒绝 "+(count("rejected")+count("refused")),
   rows.map(v=>h("div",{key:v.id,className:"r132-event"},
    h("strong",null,(label(v.source)||"原账号")+" → "+(label(v.target)||"待核验")+" · "+(a.confirmed?.(v)?"已接手":phase[v.phase]||"待核对")),
    h("div",null,[new Date(v.at).toLocaleString(),v.model,v.level,"子任务 "+v.workers].filter(Boolean).join(" · "))))))
}
