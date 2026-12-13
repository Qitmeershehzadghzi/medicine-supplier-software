const bad = message => Object.assign(new Error(message), { statusCode: 400 });
const dayMs = 86400000;

function midnight(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw bad('Enter a calendar date in YYYY-MM-DD format.');
  const utc = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0,10) !== value)
    throw bad('Invalid calendar date.');
  return +utc - 5 * 3600000;
}

// Inclusive calendar days in Karachi, independent of the server timezone.
export function toDateFilter(startDate, endDate) {
  const filter = {};
  if (startDate) filter.$gte = new Date(midnight(startDate));
  if (endDate) filter.$lt = new Date(midnight(endDate) + dayMs);
  if (filter.$gte >= filter.$lt) throw bad('From must be on or before To.');
  return filter;
}

export function registerPage(value) {
  const page = Number(value || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw bad('Invalid page.');
  return { skip: (page - 1) * 50, limit: 51 };
}

export function textFilter(value) {
  if (typeof value !== 'string' || value.length > 120) throw bad('Invalid search text.');
  return new RegExp(value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

// Keyset export keeps the original scoped query. Client data never supplies field names.
export async function exportChunk(cursor, token, sort) {
  const fields=Object.keys(sort);
  if(token!=='first'){
    let values;
    try{
      if(typeof token!=='string'||token.length>300)throw bad();
      const decoded=JSON.parse(Buffer.from(token,'base64url').toString());
      if(!Array.isArray(decoded)||decoded.length!==fields.length)throw bad();
      values=fields.map((field,i)=>{
        const value=decoded[i];
        if(field==='_id' && typeof value==='string' && /^[a-f0-9]{24}$/.test(value))return value;
        if(field!=='_id' && typeof value==='string' && Number.isFinite(Date.parse(value)))return new Date(value);
        throw bad();
      });
    }catch{throw bad('Invalid export cursor.')}
    cursor.and([{$or:fields.map((field,i)=>({
      ...Object.fromEntries(fields.slice(0,i).map((key,j)=>[key,values[j]])),
      [field]:{[sort[field]>0?'$gt':'$lt']:values[i]}
    }))}]);
  }
  const rows=await cursor.sort(sort).limit(1001).lean();
  const data=rows.slice(0,1000);
  const next=rows.length>1000?Buffer.from(JSON.stringify(fields.map(key=>data.at(-1)[key]))).toString('base64url'):null;
  return {success:true,data,next};
}
