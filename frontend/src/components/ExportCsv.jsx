import {useEffect,useRef,useState} from 'react';
import api from '../api/client';

export default function ExportCsv({mode,fields,path,params,sources,disabled,className='period-run'}){
  const [exporting,setExporting]=useState(false);
  const [error,setError]=useState('');
  const controller=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const exportCsv = async () => {
    if(exporting)return;
    controller.current=new AbortController();
    setExporting(true);
    const token=localStorage.getItem("pharma_admin_token");
    setError("");
    const keys=fields;
    const escape = value => '"' + String(value ?? '').replace(/^\s*[=+@-]/, "'$&").replaceAll('"', '""') + '"';
    const filename=mode+'-'+new Date().toISOString().slice(0,10)+'.csv';
    let writer;
    try {
      if(window.showSaveFilePicker){
        const handle=await window.showSaveFilePicker({suggestedName:filename});
        writer=await handle.createWritable();
      }
      const parts=[];
      const write=chunk=>writer?writer.write(chunk):parts.push(new Blob([chunk]));
      await write('\ufeff'+keys.map(escape).join(',')+'\r\n');
      for(const source of sources||[{path,params}]){
      let exportAfter='first';
      do {
        let data;
        for(let attempts=0; ; attempts++){
          controller.current.signal.throwIfAborted();
          if(token!==localStorage.getItem("pharma_admin_token"))throw Error('Session changed');
          try{
            const result=await api.get(source.path,{signal:controller.current.signal,params:{...source.params,exportAfter}});
            data=result.data;
            break;
          }catch(error){
            if(error.response?.status!==429 || attempts>=2)throw error;
            const retry=Number(error.response.headers['retry-after'])||60;
            await new Promise(resolve=>setTimeout(resolve,Math.min(retry+1,65)*1000));
          }
        }
        if(!Array.isArray(data.data)||!Object.hasOwn(data,'next')) throw Error('Update the API before exporting.');
        await write(data.data.map(row=>keys.map(key=>escape(typeof row[key]==='object'&&row[key]?row[key].storeName||row[key].brandName||row[key].name||row[key]._id:row[key])).join(',')+'\r\n').join(''));
        exportAfter=data.next;
      }while(exportAfter);
      }
      if(writer) await writer.close();
      else {
        const url=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8;'}));
        const a=document.createElement('a');
        a.href=url; a.download=filename; a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
    }catch(err){
      if(writer)await writer.abort().catch(()=>{});
      if(err.name!=='AbortError')setError(err.response?.data?.message||'Could not export. Please retry.');
    }finally{setExporting(false);}
  };
  return <><button type="button" className={className} disabled={disabled||exporting} onClick={exportCsv}>
    {exporting?'Exporting…':'Export CSV'}
  </button>{error&&<span role="alert">{error}</span>}</>;
}
