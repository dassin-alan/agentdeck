function quotaInfo(p){
 const d=p.usageLimits;
 if(!p.enabled||!p.installed||!p.instanceId||!["codex","antigravity"].includes(p.driver)||
    p.auth?.status==="unauthenticated"||d?.needsUsageAccess||d?.unavailable?.reason==="unsupported"||
    (p.driver==="antigravity"&&["agent-platform","gemini-api-key"].includes(p.auth?.type)))return null;
 const windows=(d?.windows||[]).filter(w=>["session","weekly"].includes(w.kind)&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100&&
  (p.driver==="codex"?w.id!=="individual":!/^3p-/i.test(w.id||"")&&(/^gemini-/i.test(w.id||"")||/^(gemini\b|session$|weekly$)/i.test(w.label?.trim()||""))));
 return {id:p.instanceId,driver:p.driver,stamp:Date.parse(d?.checkedAt)||0,valid:!d?.unavailable&&windows.length>0,
  failed:!!d?.unavailable,resets:windows.map(w=>[w.kind,Date.parse(w.resetsAt)]).filter(x=>Number.isFinite(x[1]))};
}
// This key lives only in the environment's coordinator. Never persist it or send it to a peer.
function r13Principal(p){
 const a=p.auth,subject=a?.accountId??a?.userId??a?.email?.trim()?.toLowerCase();
 if(a?.status!=="authenticated"||!subject)return null;
 return JSON.stringify([p.driver,p.instanceId,a.type,a.workspaceId,subject,a.email?.trim()?.toLowerCase(),a.sessionGeneration??a.loginGeneration??a.signedInAt])
}
function quotaRunChanges(state,runs){
 const result=new Set(),first=!state.size;
 for(const r of runs||[]){
  if(!r?.id||r.remoteChild)continue;
  const prior=state.get(r.id);
  if(!first&&prior&&prior!==r.status&&r.startedAt!=null&&r.providerInstanceId&&
   ["completed","failed","cancelled","interrupted"].includes(r.status)&&
   ["running","starting","preparing","waiting","queued","pending"].includes(prior))result.add(r.providerInstanceId);
  state.set(r.id,r.status);
 }
 while(state.size>512)state.delete(state.keys().next().value);
 return result;
}
function createQuotaSync({now=Date.now,visible,request,notify=()=>{}}){
 const fences=new Map(),entries=new Map(),budget=[],limitedUntil=new Map();
 let opts={},batch=null,flash="",until=0,gap=0,settle=0,manualAfter=0;
 const pending=()=>[...entries.values()].filter(x=>x.flight||x.manual);
 function tell(text){flash=text;until=now()+4500}
 function finish(s,ok,delay=0){
  const f=s.flight;
  s.flight=null;s.manual=false;
  if(f)f.cancelled=true;
  f?.release?.();
  if(ok){s.failures=0;s.retry=0;s.error=""}
  else{
   s.retry=now()+Math.max(delay,[60000,180000,600000,900000][Math.min(s.failures++,3)]);
   if(delay>0&&Number.isFinite(delay))limitedUntil.set(s.id,s.retry);
   s.error=delay?"稍后重试":"暂未收到新数据";
  }
  if(batch?.left.delete(s.id)){
   if(ok)batch.ok++;
   if(!batch.left.size){
    tell(batch.ok===batch.total?"已更新 "+batch.ok+" 个账号":"已更新 "+batch.ok+" 个 · "+(batch.total-batch.ok)+" 个待同步");
    batch=null;
   }
  }
 }
 function discard(s){
  if(s.flight||s.manual)finish(s,false);
  fences.set(s.id,{principal:s.principal,stamp:s.stamp,until:s.until});
  if(fences.size>128)fences.delete(fences.keys().next().value);
  entries.delete(s.id);
 }
 function update(list,options){
  if(opts.active!==options.active||!opts.online)settle=now()+500;
  opts={active:options.active,open:options.open,online:options.online};
  const seen=new Set();
  if(opts.online)for(const p of list){
   const info=quotaInfo(p);if(!info)continue;
   const {id}=info,principal=r13Principal(p),stamp=info.stamp<=now()+30000?info.stamp:0;
   seen.add(id);
   let s=entries.get(id);
   if(s&&(s.driver!==info.driver||s.principal!==principal)){discard(s);s=null}
   if(!s){
    const prior=fences.get(id);
    const until=prior&&prior.principal!==principal?Math.max(now(),prior.stamp,stamp):prior?.until||0;
    s={id,principal,until,driver:info.driver,stamp:0,last:0,retry:0,failures:0,reset:new Map(),end:0,error:""};
    entries.set(id,s);
   }
   const valid=info.valid&&stamp>0&&(!s.until||stamp>s.until);
   if(valid)s.until=0;
   if(stamp<s.stamp&&stamp!==0)continue;
   if(valid&&stamp&&stamp===s.stamp&&!s.good)s.good=stamp;
   if(stamp>s.stamp){
    s.stamp=stamp;
    if(valid){s.good=stamp;s.end=0;s.retry=0;s.failures=0;s.error=""}
    if(s.flight&&stamp>s.flight.baseline&&(valid||info.failed))finish(s,valid);
    else if(s.manual&&!s.flight&&valid)finish(s,true);
   }
   if(!valid&&!stamp&&s.stamp){
    // A missing timestamp is not a new identity. Keep the old high-water
    // mark and cooldown even if a probe replaces the entire limits object.
    if(s.flight||s.manual)finish(s,false);
   }
   if(valid&&stamp&&principal)s.snapshot={checkedAt:p.usageLimits.checkedAt,windows:p.usageLimits.windows.map(w=>({...w}))};
   else s.snapshot=null;
   s.valid=valid;
   const resets=new Map();
   for(const [kind,at] of info.resets){
    const k=kind+":"+at;resets.set(k,s.reset.get(k)||{at,next:at+3000,n:0});
   }
   s.reset=resets;
  }
  for(const s of entries.values())if(!seen.has(s.id))discard(s);
  if(!opts.online){batch=null;flash="";until=0}
  pump();
 }
 function reason(s,t){
  if(s.flight||t<s.retry||t<limitedUntil.get(s.id))return 9;
  if(s.manual)return 0;
  if(t<settle||t-s.last<30000)return 9;
  if(s.end&&t>=s.end||[...s.reset.values()].some(r=>t>=r.next))return 1;
  if(s.end)return 9;
  if([...s.reset.values()].some(r=>r.n>0&&r.n<3))return 9;
  const active=s.id===opts.active;
  if(!s.valid||!s.good||t-s.good>=(active?60000:opts.open?180000:360000))return active?2:3;
  return 9;
 }
 function pump(){
  const t=now();
  for(const [id,until] of limitedUntil)if(t>=until)limitedUntil.delete(id);
  for(const s of entries.values())if(s.flight&&t>=s.flight.deadline)finish(s,false);
  if(!visible()){
   if(batch&&t>=batch.expires)for(const s of entries.values())if(s.manual&&!s.flight)finish(s,false);
   return;
  }
  if(!opts.online||t<gap||pending().filter(x=>x.flight).length>=2)return;
  while(budget.length&&budget[0]<=t-60000)budget.shift();
  let s,rank=9;
  for(const item of entries.values()){
   const r=reason(item,t);
   if(r<rank||r===rank&&s&&((item.id===opts.active&&rank===0)||(rank>0&&item.last<s.last))){s=item;rank=r}
  }
  if(!s||rank>0&&budget.length>=6)return;
  gap=t+500;
  if(rank)budget.push(t);
  s.last=t;s.end=0;
  for(const r of s.reset.values())if(t>=r.next){
   r.n++;r.next=r.n===1?t+30000:r.n===2?t+90000:Infinity;
  }
  const f=s.flight={baseline:s.stamp,deadline:t+35000,ack:false};
  const cb=(ok,delay=0)=>{
   if(s.flight!==f)return;
   if(!ok)finish(s,false,delay);
   else {f.ack=true;f.deadline=Math.min(f.deadline,now()+15000)}
   notify();
  };
  try{request(s.id,cb,f,rank===0)}catch{cb(false)}
  notify();
 }
 function manual(only){
  if(!opts.online||batch||!visible()||now()<manualAfter)return;
  const targets=[...entries.values()].filter(s=>(!only||only===s.id)&&now()>=Math.max(s.retry,limitedUntil.get(s.id)||0)&&(!s.last||now()-s.last>=8000||s.flight));
  if(!targets.length){tell("暂无可刷新账号 · 请稍后重试");notify();return}
  batch={expires:now()+35000,total:targets.length,ok:0,left:new Set(targets.map(s=>s.id))};
  for(const s of targets)s.manual=true;
  manualAfter=now()+8000;pump();notify();
 }
 function status(){
  const jobs=pending(),busy=jobs.length>0;
  const message=batch?"正在刷新额度 · "+(batch.total-batch.left.size)+"/"+batch.total:
   now()<until?flash:busy?(jobs.some(s=>s.flight?.ack)?"正在同步":"正在刷新"):"";
  return {busy,message,progress:new Map([...entries].map(([id,s])=>[id,{busy:!!(s.flight||s.manual),retry:Math.max(s.retry,limitedUntil.get(id)||0),verify:!!s.until}])),count:entries.size,manualBusy:!!batch,errors:new Map([...entries].filter(([,s])=>s.error).map(([id,s])=>[id,s.error]))};
 }
 // Render a regressed valid snapshot using the last confirmed quota only, never reuse auth fields.
 function display(list){
  return list.map(p=>{
   if(p.auth?.status==="unauthenticated"&&["codex","antigravity"].includes(p.driver))
    return {...p,usageLimits:{needsUsageAccess:true,windows:[]}};
   const s=entries.get(p.instanceId),info=quotaInfo(p);
   if(s&&(s.principal!==r13Principal(p)||s.until||s.driver!==p.driver)||info?.stamp>now()+30000)
    return {...p,usageLimits:{windows:[],r13Verify:true}};
   if(info?.valid&&info.stamp>0&&s?.snapshot&&s.driver===info.driver&&info.stamp<s.stamp){
    return {...p,usageLimits:s.snapshot};
   }
   return p;
  });
 }
 return {update,pump,manual,status,display,ended(id){const s=entries.get(id);if(s)s.end=now()+5000},
  dispose(){for(const s of entries.values())discard(s);fences.clear();opts={}}};
}
