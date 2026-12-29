function r10Refresh(session,levels){
 const variants=session.models?.availableModels,opts=session.configOptions??[];
 const selector=opts.find(v=>v.id==="model"&&v.type==="select");
 if(!selector||!Array.isArray(variants)||!variants.length)return;
 const items=selector.options.flatMap(x=>"value"in x?[x]:x.options);
 const live=opts.find(x=>x.category==="thought_level"&&x.type==="select");
 const choices=live?.options?.flatMap(x=>"value"in x?[x]:x.options)??[];
 const families=new Set(items.map(x=>x.value));
 for(const family of levels.keys())if(!families.has(family))levels.delete(family);
 for(const {value,name} of items){
  if(value===selector.currentValue)continue;
  if(/orchestrator/i.test(value)||/orchestrator/i.test(name)){levels.delete(value);continue;}
  if(!live)continue;
  const variantsForModel=variants.filter(x=>x.modelId.startsWith(value+"-")&&x.name.startsWith(name+" ("));
  const options=choices.filter(x=>variantsForModel.some(y=>y.modelId===value+"-"+x.value));
  if(!options.length){levels.delete(value);continue;}
  const previous=levels.get(value);
  const descriptor={...live,options};
  delete descriptor.currentValue;
  if(previous?.currentValue&&options.some(x=>x.value===previous.currentValue))descriptor.currentValue=previous.currentValue;
  levels.set(value,descriptor);
 }
}
