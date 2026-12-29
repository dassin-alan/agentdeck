function useR13Jump(env,id,data,scroll,focus,open){
 Z.useEffect(()=>{
  function run(){
   const req=window.__r13Jump;
   if(!req||req.expires<Date.now()||req.id!==id||req.env!==env||!data||req.action==="stats")return;
   const last=data.runs?.at(-1);
   if(!last||(last.runId??last.id)!==req.run)return;
   delete window.__r13Jump;
   if(req.action==="focus")focus();
   if(req.action==="end")scroll();
   if(req.action==="file"){
    const file=r13Final(data,req.run)?.attachments?.find(f=>f.id&&f.name);
    if(file)open(file);else window.alert("此轮没有可打开的原生附件。")
   }
  }
  run();window.addEventListener("r13:jump",run);return()=>window.removeEventListener("r13:jump",run)
 },[env,id,data,scroll,focus,open])
}
