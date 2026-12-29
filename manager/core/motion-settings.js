function R143MotionSettings(){
 const h=Zn.createElement;
 const SLOT=Symbol.for("t3.r143.motion.v1");
 const STORE="t3.r143.motion.v1";
 const LEVELS=[["off","关闭"],["minimal","极简"],["standard","标准"],["enhanced","增强"]];
 const SPEEDS=[0.75,1,1.25,1.5];
 const CATS=[
  ["sidebar","侧栏动效","选中、文件夹展开折叠、新增、完成与撤销"],
  ["quota","额度动效","数字滚动、进度条、低额度警示与刷新（M11–M18）"],
  ["handoff","自动交接反馈","目标账号确认启动后移动当前标记"],
  ["tasks","任务中心","打开动画、分类指示、计数、搜索、子树与批量（M19–M26）"],
  ["controls","控件与浮层","按钮按压、开关、菜单、气泡与对话框（M27–M31）"],
  ["status","状态与告警","子代理运行呼吸、完成收尾与错误提示（M32–M34）"],
  ["feedback","反馈与设置","复制成功反馈与设置切换（M35–M36）"]
 ];
 const DEFAULTS=()=>({
  enabled:true,
  level:"standard",
  speed:1,
  categories:{sidebar:true,quota:true,handoff:true,tasks:true,controls:true,status:true,feedback:true},
  respectReducedMotion:true,
  pauseWhenHidden:true
 });
 function normalize(raw){
  const out=DEFAULTS();
  if(!raw||typeof raw!=="object")return out;
  if(typeof raw.enabled==="boolean")out.enabled=raw.enabled;
  if(LEVELS.some(([k])=>k===raw.level))out.level=raw.level;
  const sp=Number(raw.speed);
  if(SPEEDS.includes(sp))out.speed=sp;
  if(raw.categories&&typeof raw.categories==="object"){
   for(const [k] of CATS)if(typeof raw.categories[k]==="boolean")out.categories[k]=raw.categories[k];
  }
  if(typeof raw.respectReducedMotion==="boolean")out.respectReducedMotion=raw.respectReducedMotion;
  if(typeof raw.pauseWhenHidden==="boolean")out.pauseWhenHidden=raw.pauseWhenHidden;
  return out;
 }
 function read(){
  const engine=globalThis[SLOT];
  if(engine&&typeof engine.getPrefs==="function")return normalize(engine.getPrefs());
  try{return normalize(JSON.parse(localStorage.getItem(STORE)))}catch{return DEFAULTS()}
 }
 const previewKey="t3.r1431.preview";
 const readPreview=()=>{try{return localStorage.getItem(previewKey)||"400"}catch{return "400"}};
 const [preview,showPreview]=Zn.useState(readPreview);
 const [prefs,setPrefs]=Zn.useState(read);
 const [status,setStatus]=Zn.useState("改动立即生效，自动保存至当前客户端");
 Zn.useEffect(()=>{
  function sync(){setPrefs(read());showPreview(readPreview())}
  window.addEventListener("r143:motion:prefs",sync);
  window.addEventListener("storage",sync);
  return()=>{
   window.removeEventListener("r143:motion:prefs",sync);
   window.removeEventListener("storage",sync);
  }
 },[]);
 function commit(next,label){
  const clean=normalize(next);
  const engine=globalThis[SLOT];
  if(engine&&typeof engine.setPrefs==="function"){
   engine.setPrefs(clean);
  }else{
   try{localStorage.setItem(STORE,JSON.stringify(clean))}catch{
    setStatus("无法保存设置，请检查本机存储空间");
    return;
   }
  }
  setPrefs(clean);
  try{window.dispatchEvent(new CustomEvent("r143:motion:prefs",{detail:clean}))}catch{}
  setStatus(label||"已实时应用并保存");
 }
 function reset(){
  const engine=globalThis[SLOT];
  const next=engine&&typeof engine.resetPrefs==="function"?normalize(engine.resetPrefs()):DEFAULTS();
  if(!engine){
   try{localStorage.setItem(STORE,JSON.stringify(next))}catch{
    setStatus("无法恢复默认，请检查本机存储空间");
    return;
   }
  }
  setPrefs(next);
  try{window.dispatchEvent(new CustomEvent("r143:motion:prefs",{detail:next}))}catch{}
  setStatus("已恢复默认动效设置");
 }
 const disabled=!prefs.enabled||prefs.level==="off";
 const sw=(label,checked,onToggle,desc)=>h("div",{className:"r143-row"},
  h("div",null,h("span",{className:"r143-label"},label),desc?h("small",null,desc):null),
  h("button",{type:"button",role:"switch","aria-label":label,"aria-checked":checked,onClick:onToggle,className:"r143-sw"},
   h("span",{"data-slot":"switch-thumb",className:"r143-sw-thumb","aria-hidden":true}),
   h("span",{className:"sr-only"},checked?"开启":"关闭")));
 return h("section",{id:"r143-motion-settings",className:"r143-settings","aria-label":"界面动效设置"},
  h("style",null,
   ".r143-settings{color:var(--foreground);font-size:13px;margin:12px 0 24px}"+
   ".r143-settings summary{cursor:pointer;font-weight:600;padding-block:10px;display:flex;align-items:center;gap:8px}"+
   ".r143-settings .r143-status-badge{font-size:11px;font-weight:500;padding:1px 7px;border-radius:99px;border:1px solid var(--border);color:var(--muted-foreground)}"+
   ".r143-settings .r143-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--border)}"+
   ".r143-settings .r143-label{font-weight:500}"+
   ".r143-settings small{font-size:12px;display:block;line-height:1.5;color:var(--muted-foreground)}"+
   ".r143-settings .r143-seg{display:flex;flex-wrap:wrap;gap:4px}"+
   ".r143-settings button{font:inherit;cursor:pointer;color:inherit;padding:4px 9px;border:1px solid var(--border);border-radius:7px;background:transparent;white-space:nowrap}"+
   ".r143-settings button:focus-visible{outline:2px solid var(--ring);outline-offset:1px}"+
   ".r143-settings button[aria-pressed=true]{color:var(--foreground);background:var(--accent);font-weight:600}"+
   ".r143-settings button.r143-sw{position:relative;width:38px;height:22px;padding:2px;border-radius:99px;display:inline-flex;align-items:center;justify-content:flex-start;flex:none}"+
   ".r143-settings button.r143-sw[aria-checked=true]{background:var(--foreground);border-color:var(--foreground);justify-content:flex-end}"+
   ".r143-settings .r143-sw-thumb{width:16px;height:16px;border-radius:50%;background:var(--background);display:block}"+
   ".r143-settings button.r143-sw:not([aria-checked=true]) .r143-sw-thumb{background:var(--muted-foreground)}"+
   ".r143-settings fieldset{border:0;padding:0;margin:8px 0 0;min-width:0}"+
   ".r143-settings fieldset:disabled{opacity:.5}"+
   ".r143-settings legend{font-size:12px;font-weight:600;color:var(--muted-foreground);padding:8px 0 2px}"+
   ".r143-settings .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}"+
   ".r143-settings .r143-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:10px}"),
  h("details",{open:true},
   h("summary",null,"界面动效 · R14.4",
    h("span",{className:"r143-status-badge"},prefs.enabled?LEVELS.find(([k])=>k===prefs.level)?.[1]+" · "+prefs.speed+"×":"已停用")),
   h("label",{className:"r143-row"},h("span",null,"已完成列表的结果预览",h("small",null,"键盘快捷键为 Alt + Enter")),
    h("select",{"aria-label":"结果预览",value:preview,style:{color:"inherit",background:"var(--background)",padding:"4px",border:"1px solid var(--border)",borderRadius:6},onChange:e=>{
     const value=e.target.value;
     try{localStorage.setItem(previewKey,value);showPreview(value);setStatus("预览方式已保存");window.dispatchEvent(new Event("r1431:preview"))}
     catch{setStatus("预览方式未能保存")}
    }},...[["400","停留 0.4 秒"],["700","停留 0.7 秒"],["1000","停留 1 秒"],["keyboard","仅快捷键"],["off","关闭预览"]].map(([k,v])=>h("option",{key:k,value:k},v)))),
   sw("启用界面动效",prefs.enabled,()=>commit({...prefs,enabled:!prefs.enabled},!prefs.enabled?"已启用界面动效":"已停用界面动效"),"仅作用于界面交互与真实状态变化，不干扰输入、拖拽与流式输出"),
   h("div",{className:"r143-row"},
    h("div",null,h("span",{className:"r143-label"},"动效档位"),h("small",null,"关闭立即停止，极简仅保留柔和过渡，增强提高位移与强调层次")),
    h("div",{className:"r143-seg",role:"group","aria-label":"动效档位"},
     ...LEVELS.map(([k,n])=>h("button",{key:k,type:"button","aria-pressed":prefs.level===k,onClick:()=>commit({...prefs,level:k},"档位已切换为"+n)},n)))),
   h("div",{className:"r143-row"},
    h("div",null,h("span",{className:"r143-label"},"动效速度"),h("small",null,"倍速越高，过渡时间越短")),
    h("div",{className:"r143-seg",role:"group","aria-label":"动效速度"},
     ...SPEEDS.map(sp=>h("button",{key:sp,type:"button","aria-pressed":prefs.speed===sp,onClick:()=>commit({...prefs,speed:sp},"速度已切换为 "+sp+"×")},sp+"×")))),
   sw("遵循系统减少动态效果",prefs.respectReducedMotion,()=>commit({...prefs,respectReducedMotion:!prefs.respectReducedMotion},"已更新系统减少动态效果策略"),"检测到 prefers-reduced-motion: reduce 时自动停止动效"),
   sw("后台窗口暂停动效",prefs.pauseWhenHidden,()=>commit({...prefs,pauseWhenHidden:!prefs.pauseWhenHidden},"已更新后台暂停策略"),"标签页或窗口不可见时取消在途动画与呼吸提示"),
   h("fieldset",{disabled},
    h("legend",null,"分类独立开关（7 类）"),
    ...CATS.map(([k,title,desc])=>h("div",{key:k},sw(title,prefs.categories[k],()=>commit({...prefs,categories:{...prefs.categories,[k]:!prefs.categories[k]}},(prefs.categories[k]?"已关闭":"已开启")+title),desc)))),
   h("div",{className:"r143-foot"},
    h("small",{role:"status"},status),
    h("button",{type:"button",onClick:reset},"恢复默认"))))
}
