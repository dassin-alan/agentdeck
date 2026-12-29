function localQuotaRows(envs,now){
 const result=[];
 for(const [env,pres] of envs){
  for(const provider of pres.serverConfig?.providers??[]){
   if(provider.driver!=="codex"||!provider.enabled)continue;
   const id=provider.instanceId;
   const key=JSON.stringify([env,id]);
   const label=provider.displayName?.trim();
   const name=label&&!label.includes("@")?label:id;
   const data=provider.usageLimits;
   const at=Date.parse(data?.checkedAt);
   const failure=!provider.installed?"未安装":data?.needsUsageAccess?"未授权":data?.unavailable?"读取失败":!data?.windows?.length?"暂无数据":null;
   const stale=!Number.isFinite(at)||now-at>15*60000;
   function get(kind){
    const options=(data?.windows??[]).filter(win=>win.kind===kind&&win.id!=="individual");
    const win=options.length===1?options[0]:options.find(x=>x.windowDurationMins===(kind==="weekly"?10080:300));
    if(failure||!win||!Number.isFinite(win.usedPercent)||win.usedPercent<0||win.usedPercent>100)return null;
    const reset=Date.parse(win.resetsAt);
    const expired=Number.isFinite(reset)&&reset<=now;
    return {left:quotaLeft(win),reset,expired};
   }
   const session=get("session"),weekly=get("weekly");
   const weeklyOnly=name.toLowerCase()==="pro"&&!!weekly&&!session&&!data.windows.some(w=>w.kind==="session"&&w.id!=="individual");
   const blocked=weekly?.left===0&&!weekly.expired;
   const state=failure||(session?.expired||weekly?.expired||stale?"待刷新":blocked?"周额度用尽":session?.left===0?"短期用尽":weeklyOnly?"仅周额度":!weekly||!session?"数据不全":"");
   const active=globalThis.__t3LocalQuotaLast===key;
   result.push({name,key,env,active,at,session,weekly,state,blocked,stale,weeklyOnly});
  }
 }
 return result;
}
function localQuotaClock(at){
 return Number.isFinite(at)?new Date(at).toLocaleTimeString("zh-CN",{hour12:false,hour:"2-digit",minute:"2-digit",second:"2-digit"}):"—";
}
function localQuotaReset(win,now){
 if(!win||!Number.isFinite(win.reset))return "—";
 if(win.expired)return "待刷新";
 const n=Math.ceil((win.reset-now)/60000),d=Math.floor(n/1440),h=Math.floor(n%1440/60),m=n%60;
 return (d?d+"天 ":"")+(h?h+"小时 ":"")+(m&&!d?m+"分":!d&&!h?"<1分":"");
}
function localQuotaOrder(rows,sort){
 const score=(r,k)=>r.stale||!r[k]||r[k].expired?-1:k==="session"&&r.blocked?0:r[k].left;
 return rows.slice().sort((a,b)=> (sort==="current"?Number(b.active)-Number(a.active):sort==="name"?0:score(b,sort)-score(a,sort))||a.name.localeCompare(b.name,"zh-CN",{numeric:true}));
}
function LocalQuotaPanel({envs,now}){
 const h=Q.createElement,[sort,setSort]=Q.useState("current"),[tick,setTick]=Q.useState(()=>Date.now());
 Q.useEffect(()=>{const id=setInterval(()=>setTick(Date.now()),30000);return ()=>clearInterval(id)},[]);
 const instant=Math.max(tick,Number(now)||0);
 const rows=localQuotaOrder(localQuotaRows(envs,instant),sort);
 if(!rows.length)return null;
 const text="var(--muted-foreground)",line="1px solid var(--border)";
 const meter=(v,kind,row)=>{
  if(!v||v.expired)return h("span",{style:{color:text}},v?.expired?"待刷新":"—");
  const pct=v.left;
  const bg=row.stale?"var(--muted-foreground)":pct<=10?"#e55555":pct<=25?"#ef923f":pct<=50?"#d6af38":"#24b383";
  return h("div",{style:{display:"flex",alignItems:"center",gap:9},title:kind+" 剩余 "+pct+"%"},
   h("span",{style:{fontWeight:550,width:"4ch",textAlign:"right"}},pct+"%"),
   h("div",{role:"meter","aria-label":row.name+" "+kind+" 剩余","aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":pct,style:{flex:1,height:5,minWidth:32,maxWidth:116,borderRadius:5,background:"color-mix(in srgb,currentColor 13%,transparent)"}},
    h("div",{style:{width:pct+"%",height:5,borderRadius:5,background:bg}})));
 };
 const reset=v=>h("time",{title:Number.isFinite(v?.reset)?new Date(v.reset).toLocaleString("zh-CN"):undefined,style:{color:text}},localQuotaReset(v,instant));
 const cell={padding:"10px 12px",textAlign:"left",verticalAlign:"middle",whiteSpace:"nowrap",borderTop:line};
 const td=(item,style={})=>h("td",{style:{...cell,...style}},item);
 return h("section",{"data-local-quotas":"v1","aria-label":"Codex 账号额度明细",className:"rounded-xl border",style:{minWidth:0,maxWidth:"100%",overflow:"hidden",fontVariantNumeric:"tabular-nums",fontSize:12}},
 h("div",{style:{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",padding:"13px 15px"}},
 h("h3",{className:"text-sm font-medium"},"账号额度明细"),
 h("span",{style:{color:text}},rows.length+" 个入口"),
 h("select",{"aria-label":"额度明细排序",value:sort,onChange:e=>setSort(e.target.value),style:{marginLeft:"auto",fontSize:12,padding:"4px 8px",border:line,borderRadius:6,color:"inherit",background:"var(--background)"}},
 ...[["current","最近会话优先"],["session","短期剩余最多"],["weekly","周剩余最多"],["name","按名称"]].map(([id,label])=>h("option",{key:id,value:id},label)))),
 h("div",{style:{overflowX:"auto"}},h("table",{style:{borderCollapse:"collapse",minWidth:690,width:"100%"}},
 h("thead",null,h("tr",null,...["账号","Session 剩余","短期重置","Weekly 剩余","每周重置","上次检查"].map((label,i)=>h("th",{key:label,scope:"col",style:{...cell,color:text,fontWeight:500,background:"color-mix(in srgb,currentColor 4%,transparent)",width:i===1||i===3?"19%":undefined}},label)))),
 h("tbody",null,...rows.map(row=>h("tr",{key:row.key,style:{background:row.active?"color-mix(in srgb,#329af5 10%,transparent)":undefined}},
 h("th",{scope:"row",style:{...cell,fontWeight:550}},row.name,
 row.active?h("span",{style:{fontSize:11,marginLeft:6,color:"var(--muted-foreground)"}},"最近会话"):null,
 row.state?h("div",{style:{color:text,fontSize:11,fontWeight:400}},row.state):null),
 td(row.weeklyOnly?"无小时限额":meter(row.session,"Session",row)),td(reset(row.session)),td(meter(row.weekly,"Weekly",row)),td(reset(row.weekly)),
 td(h("time",{title:Number.isFinite(row.at)?new Date(row.at).toLocaleString("zh-CN"):undefined},localQuotaClock(row.at)),{color:text})))))),
 h("div",{style:{padding:"9px 12px",borderTop:line,fontSize:11,color:text}},"按入口显示原始剩余量，同一账号不重复相加。周额度用尽时，短期余额暂不可用。用页面顶部的刷新按钮更新读数。"));
}

