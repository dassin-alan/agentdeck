// Queue only confirmed native actions. Resolve their destinations after the new
// projection is committed. An absent or collapsed row never forces navigation.
const r143Changes=new Map()
let r143Layout=null,r143Frame=0
function r143Signal(kind,element){
 if(element)window.dispatchEvent(new CustomEvent("r143:motion",{detail:{kind,element}}))
}
function r143Queue(ref,kind){
 const key=Kf(ref)
 r143Changes.set(key,{kind,at:performance.now()})
 if(r143Changes.size>64)r143Changes.delete(r143Changes.keys().next().value)
 r143Drain()
}
function r143Drain(){
 if(!r143Changes.size||r143Frame)return
 r143Frame=requestAnimationFrame(()=>{
  r143Frame=0
  const state=r143Layout
  for(const [key,action] of r143Changes){
   if(performance.now()-action.at>1800){r143Changes.delete(key);continue}
   if(!state)continue
   const q=document.querySelector('[data-thread-item="'+CSS.escape(key)+'"]')
   const folder=state.groups?.find(g=>g.threads.some(t=>LX(t)===key))
   const settled=state.settled.has(key)
   if(settled!==(action.kind==="settle"))continue
   const header=folder&&document.querySelector('[data-project-folder="'+CSS.escape(folder.group.projectKey)+'"]')
   const target=settled?(q||header):q
   if(!target)continue
   r143Changes.delete(key)
   r143Signal(action.kind,target)
  }
 })
}
function useR143Sidebar(filed,I,grouped){
 Z.useLayoutEffect(()=>{
  if(!grouped||!r12Flags.done){r143Layout=null;return}
  r143Layout={groups:filed.folders,settled:new Set(I.map(LX))}
  r143Drain()
  return ()=>{r143Layout=null}
 },[filed,I,grouped])
}
