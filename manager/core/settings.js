function R12Manager(){
 const h=Zn.createElement,[pending,put]=Zn.useState(r12Options),[status,note]=Zn.useState("正在核对当前服务…"),[time,stamp]=Zn.useState(null);
 const [versions,showVersions]=Zn.useState(null)
 const different=Object.keys(pending).some(k=>pending[k]!==r12Flags[k]);
 async function check(){
  try{
   const res=await fetch("/index.html",{cache:"no-store",credentials:"same-origin"});
   if(!res.ok)throw Error();
   const source=await res.text(),tag=document.querySelector('meta[name="t3-local-release"]')?.content;
   const current=source.match(/name="t3-local-release" content="([^"]+)"/)?.[1]
   const query=globalThis[Symbol.for("t3.r143.release")]
   const data=await (query?query():fetch("/api/workspace-thread-stats?release143=1",{cache:"no-store",credentials:"same-origin"}).then(r=>r.ok?r.json():null)).catch(()=>null)
   const service=data?.service||current,disk=data?.disk
   showVersions({page:tag,service,disk,rollback:data?.rollback})
   note(data?.pending?"安装事务进行中，请稍后核对":!disk||!data?.service?"磁盘或服务版本待核验":tag===service&&current===tag&&disk===tag?"安装回执、服务与页面版本一致":"新版尚未完全生效，请在任务结束后完全退出并重开")
  }catch{note("暂时无法核对服务版本")}
  stamp(new Date().toLocaleString())
 }
 Zn.useEffect(()=>{check()},[]);
 function toggle(id){
  const next={...pending,[id]:!pending[id]};
  try{localStorage.setItem("t3.r12.plugins",JSON.stringify(next));put(next)}catch{note("无法保存开关，请检查本机存储空间")}
 }
 return h("section",{"aria-label":"本地扩展",className:"r12-center"},
 h("style",null,".r12-center{color:var(--foreground);font-size:13px;margin:12px 0 24px}.r12-center summary{cursor:pointer;font-weight:600;padding-block:10px}.r12-center .line{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)}.r12-center small{font-size:12px;display:block;line-height:1.6;color:var(--muted-foreground)}.r12-center button{font:inherit;cursor:pointer;color:inherit;padding:4px 9px;border:1px solid var(--border);border-radius:7px;white-space:nowrap}.r12-center button[aria-checked=true]{color:var(--foreground);background:var(--accent)}"),
 h("details",{open:true},h("summary",null,"本地扩展 · __RELEASE__"),h("div",{className:"line"},h("div",null,"T3 Code "+r12Version+" · "+r12Inventory.length+" 项已安装",h("small",null,status),h("small",null,time?"上次核对 "+time:"",different?" · 已保存，重启生效":"")),h("button",{type:"button",onClick:check},"重新核对")),
 versions&&h("div",{style:{overflowWrap:"anywhere"}},...[[ "磁盘安装回执",versions.disk],["运行服务",versions.service],["当前页面",versions.page],["回退目标",versions.rollback]].map(([label,v])=>h("div",{key:label,className:"line"},h("span",null,label),h("small",null,v||"待核验")))),
 ...r12Inventory.map(({id,name,rev,depends,ui,policy})=>{
 const loaded=ui&&r12Runtime.loaded.has(ui),can=id in pending;
 const state=can?(r12Flags[id]?(loaded?"模块已加载":"按需加载"):"已关闭"):(policy||"随服务运行");
 return h("div",{className:"line",key:id},h("div",null,name," · ",rev,h("small",null,state,depends?" · 依赖 "+depends:"",can&&pending[id]!==r12Flags[id]?" · 等待重启":"")),
 can?h("button",{"aria-label":name,role:"switch","aria-checked":pending[id],type:"button",onClick:()=>toggle(id)},pending[id]?"开启":"关闭"):null)
 }),h("small",{style:{marginTop:10}},"界面开关仅作用于当前客户端。自动选号和续接沿用原授权，保护规则始终有效。分组需打开原生工作中开关。AgentDeck 非官方扩展。安装清单位于独立目录中的 agentdeck.json。")))
}
