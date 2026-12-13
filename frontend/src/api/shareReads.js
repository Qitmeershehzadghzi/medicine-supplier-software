// Collapse only identical, overlapping catalogue reads. Never retain a completed response.
export function shareReads(adapter, cancel) {
  const pending=new Map();
  return config=>{
    const {method,url,signal}=config;
    if(method!=='get'){
      pending.clear();
      return adapter(config).finally(()=>pending.clear());
    }
    if(!['/customers','/medicines','/companies'].includes(url))return adapter(config);
    const key=JSON.stringify([config.baseURL,url,config.params,config.headers.Authorization]);
    let call=pending.get(key);
    if(!call){
      const controller=new AbortController();
      call={controller,subscribers:0};
      call.result=adapter({...config,signal:controller.signal}).finally(()=>{
        if(pending.get(key)===call) pending.delete(key);
      });
      pending.set(key,call);
    }
    call.subscribers++;
    return new Promise((resolve,reject)=>{
      const abort=()=>{
        if(--call.subscribers===0){
          if(pending.get(key)===call)pending.delete(key);
          call.controller.abort();
        }
        reject(cancel());
      };
      signal?.addEventListener('abort',abort,{once:true});
      call.result.then(result=>resolve({...result,config}),reject)
        .finally(()=>signal?.removeEventListener('abort',abort));
    });
  };
}
