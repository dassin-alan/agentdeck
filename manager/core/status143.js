// Authenticated, fixed-purpose metadata query. No account, thread or file paths in response.
function r143ReleaseStatus(){
 const service="__R143_SERVICE__"
 let disk=null,pending=false,rollback=null
 try{
  const path=process.getBuiltinModule("node:path"),fs=process.getBuiltinModule("node:fs")
  const root=process.env.AGENTDECK_BUNDLE
  const receipt=JSON.parse(fs.readFileSync(path.join(root,"agentdeck.json"),"utf8"))
  pending=fs.existsSync(path.join(root,"transaction.json"))
  if(receipt.format==="agentdeck/1"&&receipt.verified===true&&/^0\.1\.\d+-R[\d.]+-[a-f0-9]{12}$/.test(receipt.release)){
   disk=receipt.release
    if(receipt.original==="base-3697f07bf1ca")rollback="stock 0.1.18"
   if(receipt.original==="83be2a87e007701f3b0c088e30f4a7ad9242cf3f16aeef95d7e8ed2329afc835")rollback="R14.4"
   if(receipt.original==="1c3d09cb7d64009499ff3fdc721861ba2d93f9aac965b79468c8dbbd6dade80b")rollback="R14.2.2"
   if(receipt.original==="57ffc0a2ad1e93df154f30555d6aca492ed45cc6906657681c8fae6e6ca98cca")rollback="R14.3"
  }
 }catch{}
 return {service,disk,rollback,pending}
}
