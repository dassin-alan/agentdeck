const t3PrismCSS=".t3p-shell{--h:266;--pr:hsl(var(--h) 94% 73%);--pr2:hsl(calc(var(--h) + 18) 100% 64%);--ink:color-mix(in srgb,var(--pr) 62%,currentColor);min-width:0;flex:none}\n.t3p-shell[data-skin=glass]{--h:246}\n.t3p-shell[data-skin=matrix]{--h:276}\n.t3p-shell[data-skin=tide]{--h:214}\n.t3p-shell>[role=radiogroup]{gap:1px}\n.t3p-shell [data-effort-level]{height:1.375rem;min-height:1.375rem;border-radius:6px;font-size:.825rem;transition:background-color .14s,color .14s}\n.t3p-shell [data-effort-level][aria-checked=true]{color:var(--ink);background:color-mix(in srgb,var(--pr) 13%,transparent)}\n.t3p-shell [data-effort-level][aria-checked=true]:hover{background:color-mix(in srgb,var(--pr) 21%,transparent)}\n.t3p{position:relative;isolation:isolate;margin:0 0 4px;border-radius:10px;padding:5px 7px 7px;box-shadow:inset 0 0 0 1px hsl(var(--h) 78% 65%/.21);background:linear-gradient(115deg,hsl(var(--h) 100% 64%/.055),hsl(var(--h) 100% 67%/.12));transition:box-shadow .18s}\n.t3p:hover,.t3p:focus-within{box-shadow:inset 0 0 0 1px hsl(var(--h) 91% 71%/.54),0 0 16px hsl(var(--h) 93% 53%/.15)}\n.t3p-head{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:12px;line-height:18px;margin:0 1px 4px;white-space:nowrap;user-select:none}\n.t3p-head strong{overflow:hidden;text-overflow:ellipsis;color:var(--ink);font-weight:600;text-shadow:0 0 9px hsl(var(--h) 97% 72%/.38)}\n.t3p-rail{position:relative;height:26px;--knob:24px;border-radius:18px;box-shadow:inset 0 1px 3px #05051966,0 0 12px hsl(var(--h) 88% 54%/calc(var(--glow)*.4))}\n.t3p-cut{position:absolute;inset:0;overflow:hidden;border-radius:inherit;background:linear-gradient(#232433,#2e2e3e);box-shadow:inset 0 0 0 1px #ffffff14}\n.t3p-fill{position:absolute;inset:0;width:calc(12px + (100% - 24px)*var(--t));background:linear-gradient(105deg,hsl(var(--h) 77% 38%),var(--pr2) 62%,var(--pr));box-shadow:inset 0 1px 1px #ffffff54;overflow:hidden;transition:width .16s cubic-bezier(.18,.74,.25,1)}\n.t3p-fx{position:absolute;inset:-6px -36px;background:radial-gradient(circle at 7px 8px,#fff 0,.7px,transparent 1.6px) 0 0/39px 19px,radial-gradient(circle at 4px 7px,#fffd 0,.6px,transparent 1.3px) 0 0/23px 29px,radial-gradient(circle at 18px 14px,#fff9 0,.7px,transparent 2px) 0 0/31px 23px;animation:t3pDrift 5.7s ease-in-out infinite alternate;pointer-events:none}\n.t3p-fx:before{content:\"\";position:absolute;inset:0;background:linear-gradient(110deg,transparent 28%,#ffffff47 47%,transparent 62%);animation:t3pSweep 3.45s ease-in-out infinite}\n.t3p-marks,.t3p-run{position:absolute;inset:0 12px;display:flex;align-items:center;justify-content:space-between;pointer-events:none}\n.t3p-marks i{width:3px;height:3px;border-radius:50%;background:#ffffff91;box-shadow:0 1px 1px #28203e4d;margin:0 -1.5px}\n.t3p-thumb{width:24px;height:24px;position:absolute;left:var(--p);transform:translateX(-50%);border-radius:50%;background:linear-gradient(155deg,#fff 35%,#eeeaff);box-shadow:0 1px 6px #08032188,0 0 8px #ffffff61,inset 0 0 0 1px #fff9;transition:left .16s cubic-bezier(.18,.74,.25,1),scale .12s}\n.t3p[data-drag=true] :is(.t3p-fill,.t3p-thumb){transition-duration:60ms}\n.t3p-rail:has(:focus-visible){outline:2px solid var(--pr);outline-offset:3px}\n.t3p-rail .t3p-input{position:absolute;inset:0;margin:0;padding:0;border:0;appearance:none;display:block;width:100%;height:100%;min-width:0;background:transparent;opacity:0;cursor:pointer;touch-action:pan-y}\n.t3p-input::-webkit-slider-thumb{appearance:none;height:24px;width:24px}\n.t3p-input::-moz-range-thumb{height:24px;width:24px;border:none}\n.t3p-shell[data-skin=matrix] .t3p-rail{border-radius:7px}\n.t3p-shell[data-skin=matrix] .t3p-fill{background:linear-gradient(90deg,#463353,#ad82e9);box-shadow:none}\n.t3p-shell[data-skin=matrix] .t3p-fx{inset:0;background:repeating-linear-gradient(90deg,#180f3066 0 1px,transparent 1px 5px),repeating-linear-gradient(#180f3066 0 1px,transparent 1px 5px);animation:none}\n.t3p-shell[data-skin=matrix] .t3p-thumb{border-radius:6px;background:linear-gradient(#ab90c5,#ab90c5) center/2px 9px no-repeat,#fff;width:20px}\n.t3p-shell[data-skin=glass] .t3p-fill{background:linear-gradient(173deg,transparent 55%,#30205494 56%,transparent 59%),linear-gradient(108deg,transparent 65%,#ffffffaa 66%,transparent 67%),linear-gradient(#eceaff,#bfc7ff 24%,#7272a3 46%,#49496b 56%,#16152b 97%)}\n.t3p-shell[data-skin=glass] .t3p-fx{background:linear-gradient(132deg,transparent 48%,#ffffff88 50%,transparent 51%) 0 0/45px 100%;opacity:.64}\n.t3p-shell[data-skin=glass] .t3p-thumb{background:radial-gradient(at 38% 28%,#666988,#151627 80%);box-shadow:inset 0 0 0 1.5px #e0e0ff,0 0 8px #d6b8ff}\n@keyframes t3pDrift{0%{transform:translate(-12px,-4px);opacity:.55}100%{transform:translate(20px,5px);opacity:1}}\n@keyframes t3pSweep{0%,10%{transform:translateX(-80%)}76%,100%{transform:translateX(80%)}}\n@media(prefers-reduced-motion:reduce){.t3p-shell *,.t3p-shell *:before{animation:none!important;transition:none!important}}\n@media(forced-colors:active){.t3p{display:none}}\n\n.t3p-shell+div.mt-1{margin-top:0;padding-top:2px}\n";
/* R8. Preserve the picker radio group as keyboard and screen-reader fallback. */
function T3PrismEffort(props){
 const h=Z.createElement, native=h(qK,props), ctx=Z.useContext(D5);
 if(props.locked||props.control.kind!=="select")return native;
 const descriptor=props.control.descriptor, options=hc(descriptor);
 if(!Array.isArray(options)||options.length<2||options.some(x=>x.disabled||!x.label)||new Set(options.map(x=>x.id)).size!==options.length)return native;
 const current=props.traits.selectValue(descriptor), index=options.findIndex(x=>x.id===current);
 if(index<0)return native;
 const model=String(ctx?.modelLabel||"");
 const style=/orchestrator|neon/i.test(model)?"glass":/claude|opus|sonnet|haiku/i.test(model)?"matrix":/deepseek|qwen/i.test(model)?"tide":"stars";
 const key=JSON.stringify([props.scope,model,descriptor.id,options.map(x=>x.id)]);
 return h("div",{className:"t3p-shell","data-skin":style},
    h("style",null,t3PrismCSS),
    h(T3PrismRail,{key,options,index,descriptor,traits:props.traits,model}),
    native);
}
function T3PrismRail({options,index,descriptor,traits,model}){
 const h=Z.createElement, [draft,setDraft]=Z.useState(null), drag=Z.useRef(null);
 const val=draft??index,end=options.length-1,f=val/end;
 const select=i=>{if(Number.isInteger(i)&&i!==index&&options[i])traits.changeSelect(descriptor,options[i].id)};
 const cancel=()=>{drag.current=null;setDraft(null)};
 const title=options[val].label;
 Z.useLayoutEffect(()=>{drag.current=null;setDraft(null)},[index]);
 function input(e){
   const n=Number(e.currentTarget.value);
   if(drag.current){drag.current.value=n;setDraft(n)}else select(n);
 }
 function up(e){
   if(drag.current?.id!==e.pointerId)return;
   const n=drag.current.value;
   cancel();select(n);
 }
 function keydown(e){
   if(e.key==="Escape"&&drag.current){cancel();e.preventDefault();e.stopPropagation();return}
   if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(["ArrowLeft","ArrowRight","ArrowDown","ArrowUp","Home","End","PageDown","PageUp"].includes(e.key)){
     e.stopPropagation();e.preventDefault();
     if(!drag.current)select(e.key==="Home"?0:e.key==="End"?end:Math.max(0,Math.min(end,index+(/Right|Up/.test(e.key)?1:-1))));
   }
 }
 return h("div",{className:"t3p",dir:"ltr","data-drag":draft!==null,style:{"--p":(100*f)+"%","--t":String(f),"--glow":String(.2+.65*f)}},
   h("div",{className:"t3p-head"},h("span",null,"推理等级"),h("strong",{title},title)),
   h("div",{className:"t3p-rail"},
     h("div",{className:"t3p-cut","aria-hidden":true},h("div",{className:"t3p-fill"},h("div",{className:"t3p-fx"})),
       h("div",{className:"t3p-marks"},options.map(x=>h("i",{key:x.id})))),
     h("div",{className:"t3p-run","aria-hidden":true},h("div",{className:"t3p-thumb"})),
     h("input",{className:"t3p-input",type:"range",min:0,max:end,step:1,value:val,
      "aria-label":(model?model+" · ":"")+(descriptor.label||"推理等级"),"aria-valuetext":title,
      title:options[val].description||title,
      onKeyDown:keydown,onPointerDown:e=>{
       if(e.button!==0||e.isPrimary===false||drag.current)return;
       drag.current={id:e.pointerId,value:index};setDraft(index);
       try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
      },onChange:input,onPointerUp:up,onPointerCancel:cancel,onLostPointerCapture:cancel,onBlur:cancel})));
}

