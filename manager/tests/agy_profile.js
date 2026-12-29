function r10Profile(prev, next){
 if(prev===null)return next;
 const existing=JSON.parse(prev.replace(/^\uFEFF/,"")),owned=JSON.parse(next);
 if(!existing||typeof existing!=="object"||Array.isArray(existing))throw Error("invalid profile");
 const result={...existing};
 // Only the sign-in method and managed GCP location belong to T3.
 if(existing.auth?.type!==owned.auth.type)result.auth=owned.auth;
 if(owned.gcp)result.gcp={...existing.gcp,...owned.gcp};
 else if(existing.gcp && existing.auth?.type!==owned.auth.type)delete result.gcp;
 if(JSON.stringify(existing)===JSON.stringify(result))return null;
 return JSON.stringify(result,null,2)+"\n";
}
