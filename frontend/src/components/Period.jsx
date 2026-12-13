import { useState } from 'react';

export const todayPK = () => new Date(Date.now()+18000000).toISOString().slice(0,10);
const formatter = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi'});
export const pakistanDate = value => Number.isFinite(+new Date(value)) ? formatter.format(new Date(value)) : '—';
function week(){
  const endDate=todayPK(), start=new Date(endDate+'T00:00:00Z');
  start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  return {startDate:start.toISOString().slice(0,10),endDate};
}
export const thisMonth = () => ({startDate:todayPK().slice(0,8)+'01',endDate:todayPK()});

export default function Period({value, onApply, allowAll=true, label="Report dates"}) {
  const [from,setFrom] = useState(value.startDate || '');
  const [to,setTo] = useState(value.endDate || '');
  function apply(range) {
    setFrom(range.startDate || '');
    setTo(range.endDate || '');
    onApply(range);
  }
  return <form className="period" aria-label={label} onSubmit={e=>{
    e.preventDefault();
    apply({startDate:from || undefined,endDate:to || undefined});
  }}>
    <label>From<input data-period required={!allowAll} type="date" value={from} onChange={e=>setFrom(e.target.value)} /></label>
    <label>To<input required={!allowAll} type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)} /></label>
    <button className="period-run">Apply</button>
    <button type="button" onClick={()=>apply({startDate:todayPK(),endDate:todayPK()})}>Today</button>
    <button type="button" onClick={()=>apply(week())}>This week</button>
    <button type="button" onClick={()=>apply({startDate:todayPK().slice(0,4)+'-01-01',endDate:todayPK()})}>This year</button>
    <button type="button" onClick={()=>apply(thisMonth())}>This month</button>
    {allowAll && <button type="button" onClick={()=>apply({})}>All dates</button>}
    <small>{value.startDate || value.endDate ? (value.startDate||'Beginning')+' → '+(value.endDate||'Latest') : 'All dates'} · PKT</small>
  </form>;
}
