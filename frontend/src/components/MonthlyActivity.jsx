import ExportCsv from '../components/ExportCsv';
import Period, {thisMonth} from './Period';
import { useEffect, useState } from 'react';
import api from '../api/client';
import { Button, Card } from './ui';

const monthFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' });
const dateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: '2-digit', year: 'numeric' });
const money = amount => 'Rs ' + amount.toLocaleString('en-PK', { maximumFractionDigits: 2 });
const names = {
  sale: 'Sale', purchase: 'Purchase', payment_in: 'Store receipt', payment_out: 'Supplier payment',
  sales_return: 'Sales return', purchase_return: 'Supplier return', adjustment: 'Ledger adjustment',
  invoice_revision: 'Invoice correction', expense: 'Expense'
};
const pageSize = 25;

export default function MonthlyActivity() {
  const [kind,setKind]=useState('');
  const [month, setMonth] = useState(() => monthFormatter.format(new Date()));
  const [range,setRange]=useState(thisMonth);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!month&&!range.startDate) return;
    setReport(null); setError('');
    const controller = new AbortController();
    api.get('/reports/monthly-activity', { params: { ...range, kind:kind||undefined, page:page+1 }, signal: controller.signal })
      .then(response => !controller.signal.aborted && setReport(response.data.data))
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || 'Could not load this month’s entries.');
      });
    return () => controller.abort();
  }, [range,page,kind]);

  const count=report?.count??0;
  const entries = report?.entries ?? [];
  return (
    <section className="space-y-4" aria-labelledby="monthly-title">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="monthly-title" className="text-2xl font-bold">Monthly money report</h1>
        <label className="grid gap-1 text-sm font-semibold">
          Month
          <input type="month" value={month} min="2000-01"
            onChange={event => { setReport(null); setError(''); setPage(0); const m=event.target.value; setMonth(m);
              if(m) setRange({startDate:m+'-01',endDate:new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5)),0)).toISOString().slice(0,10)});
              else setRange({}); }}
            className="min-h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3" />
        </label>
      </header>
      <label>Activity <select value={kind} onChange={e=>{setKind(e.target.value);setPage(0)}}>
        <option value="">All movements</option>
        <option value="payment_in">Store receipts</option>
        <option value="payment_out">Supplier payments</option>
      </select></label>
      <Period key={month} value={range} allowAll={false} onApply={dates=>{setMonth('');setRange(dates);setPage(0)}}/>
      <ExportCsv mode="cash-book" disabled={!range.startDate||!range.endDate}
        sources={[{path:'/reports/monthly-activity',params:{...range,kind:kind||undefined}},...(!kind?[{path:'/expenses',params:range}]:[])]}
        fields={['date','referenceNo','transactionType','customer','company','paymentMethod','debit','credit','invoicePaidChange','description','title','category','paidTo','amount','paymentMode']}/>
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {!report && !error && <p role="status">{range.startDate ? 'Loading monthly entries.' : 'Select a month to see its entries.'}</p>}
      {report && <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Money in', report.totals.moneyIn], ['Money out', report.totals.moneyOut], ['Net movement', report.totals.net]].map(([label, value]) => (
            <Card key={label} padding="p-4" className="space-y-1">
              <p className="text-sm text-[var(--text-secondary)]">{label}</p>
              <p className="text-xl font-bold tabular-nums">{money(value)}</p>
            </Card>
          ))}
        </div>
        {!kind && <p className="text-sm text-[var(--text-secondary)]">Totals include recorded payments and expenses. Returns and adjustments appear in the entries. Reconcile cheque clearance and refunds with your bank records.</p>}
        {entries.length === 0 ? <p>No entries recorded for this period.</p> : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead className="bg-[var(--bg-subtle)]">
                <tr>{['Date', 'Entry', 'Party / details', 'Method', 'In', 'Out'].map((label, index) =>
                  <th scope="col" key={label} className={'px-3 py-3 ' + (index > 3 ? 'text-right' : '')}>{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {entries.map(row => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-3 py-2">{dateFormatter.format(new Date(row.date)).replaceAll('/', '-')}</td>
                    <td className="px-3 py-2"><strong>{names[row.kind] ?? row.kind}</strong><span className="block">{row.reference}</span></td>
                    <td className="px-3 py-2">
                      {row.party}{row.description && <span className="block text-[var(--text-secondary)]">{row.description}</span>}
                      {(row.debit > 0 || row.credit > 0) &&
                        <span className="block text-[var(--text-secondary)]">Ledger debit {money(row.debit || 0)} · credit {money(row.credit || 0)}</span>}
                    </td>
                    <td className="px-3 py-2 capitalize">{row.method?.replaceAll('_', ' ') || '–'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{row.moneyIn ? money(row.moneyIn) : '–'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{row.moneyOut ? money(row.moneyOut) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {count > pageSize && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] p-3">
                <span className="text-sm">{page * pageSize + 1}–{Math.min((page + 1) * pageSize, count)} of {count}</span>
                <Button variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button variant="secondary" disabled={(page + 1) * pageSize >= count} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </Card>
        )}
      </>}
    </section>
  );
}
