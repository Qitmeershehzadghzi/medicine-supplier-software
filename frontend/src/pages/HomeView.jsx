import { useState } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, Clock, Pill, Receipt, ShoppingBag, Wallet } from 'lucide-react';
import Brand from '../components/Brand';

const tasks = [
  { key: 'billing', label: 'New invoice', detail: 'Bill a medical store', icon: Receipt, shortcut: 'F2' },
  { key: 'master_medicine', label: 'Medicines', detail: 'Add, edit and receive stock', icon: Pill },
  { key: 'purchases', label: 'New purchase', detail: 'Record a supplier bill', icon: ShoppingBag, shortcut: 'F3' },
  { key: 'payments', label: 'Receive payment', detail: 'Record a store payment', icon: Wallet, shortcut: 'F4' }
];

export default function HomeView({ groups, onNavigate, summary }) {
  const [expanded, setExpanded] = useState(null);
  const today = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  return (
    <div className="space-y-7 pb-6 sm:pt-3">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div className="space-y-4">
          <Brand size="lg" showTagline={false} />
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Billing workspace</h1>
        </div>
        <time className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
          <CalendarDays size={16} aria-hidden="true" />{today}
        </time>
      </header>

      <section aria-label="Daily tasks" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tasks.map(({ key, label, detail, icon: Icon, shortcut }) => (
          <button key={key} type="button" onClick={() => onNavigate(key)}
            className={'group flex min-h-36 flex-col items-start justify-between gap-5 rounded-2xl border p-4 text-left transition-colors ' +
              (key === 'billing'
                ? 'border-transparent bg-[var(--primary)] text-[var(--primary-text)] hover:bg-[var(--primary-hover)]'
                : 'border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--primary)] hover:bg-[var(--bg-subtle)]')}>
            <span className="flex w-full items-center justify-between gap-2">
              <span className={key === 'billing' ? 'rounded-lg bg-black/10 p-2' : 'rounded-lg bg-[var(--primary-soft)] p-2 text-[var(--primary)]'}>
                <Icon size={22} aria-hidden="true" />
              </span>
              {shortcut && <kbd className="rounded border border-current/25 px-1.5 py-0.5 text-xs">{shortcut}</kbd>}
            </span>
            <span className="flex w-full items-end justify-between gap-2">
              <span><strong className="block text-base">{label}</strong><span className="mt-1 block text-xs opacity-80">{detail}</span></span>
              <ArrowRight size={17} className="mb-1 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </button>
        ))}
      </section>

      {(summary?.nearExpiryCount > 0 || summary?.expiredCount > 0) && (
        <button type="button" onClick={() => onNavigate('expiry')}
          className="flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 text-left">
          <Clock size={20} className="text-[var(--warning-text)]" aria-hidden="true" />
          <span className="flex-1">
            <strong className="block">Stock expiry alerts</strong>
            <span className="text-sm text-[var(--text-secondary)]">{summary.nearExpiryCount} expiring within 30 days · {summary.expiredCount} expired</span>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      )}

      <section aria-labelledby="all-options-title" className="space-y-3">
        <h2 id="all-options-title" className="text-base font-bold">More options</h2>
        <div className="grid items-start gap-2.5 md:grid-cols-2">
          {groups.map(({ key, label, icon: Icon, items }) => {
            const open = expanded === key;
            return (
              <div key={key} className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                <button type="button" aria-expanded={open} aria-controls={'home-options-' + key} onClick={() => setExpanded(open ? null : key)}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left font-semibold hover:bg-[var(--bg-subtle)]">
                  <Icon size={18} className="text-[var(--primary)]" aria-hidden="true" /><span className="flex-1">{label}</span>
                  <ChevronDown size={15} className={open ? 'rotate-180' : ''} aria-hidden="true" />
                </button>
                <div id={'home-options-' + key} hidden={!open} className="border-t border-[var(--border)] p-2">
                  {items.map(({ key: itemKey, label: itemLabel, icon: ItemIcon }) => (
                    <button key={itemKey} type="button" onClick={() => onNavigate(itemKey)}
                      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-[var(--bg-subtle)]">
                      <ItemIcon size={15} className="text-[var(--text-muted)]" aria-hidden="true" />{itemLabel}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
