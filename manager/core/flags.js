const r12Slot=Symbol.for("t3.local.extensions.r121");
function r12Options(){
 let opts={};
 try{opts=JSON.parse(localStorage.getItem("t3.r12.plugins"))||{}}catch{}
 return Object.fromEntries(__FLAGS__.map(k=>[k,opts[k]!==false]))
}
const r12Runtime=globalThis[r12Slot]??={flags:r12Options(),loaded:new Set()};
const r12Flags=r12Runtime.flags;
r12Runtime.loaded.add("__MODULE__");

