import { DemoLink } from '../components/DemoLink';
import { useState } from 'react';
import {
  ArrowRight, CalendarDays, ChevronDown, CircleHelp, Clock3, PackagePlus, Pill, ReceiptText, Wallet
} from 'lucide-react';

const rupees = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 });
const indicators = [
  ['Today’s sales', 'todaySales', 'sales_report'],
  ['Receivables', 'totalReceivables', 'aging'],
  ['Supplier dues', 'totalPayables', 'supplier_payment'],
  ['Stock value', 'totalInventoryValue', 'inventory']
];

const tasks = [
  { key: 'purchases', label: 'Receive stock', detail: 'Add boxes from a supplier delivery', icon: PackagePlus, tone: 'apricot', shortcut: 'F3' },
  { key: 'master_medicine', label: 'Medicines', detail: 'Add or edit medicine records', icon: Pill, tone: 'mint' },
  { key: 'payments', label: 'Receive payment', detail: 'Record a medical store payment', icon: Wallet, tone: 'lavender', shortcut: 'F4' }
];

const dateFormatter = new Intl.DateTimeFormat('en-PK', {
  timeZone: 'Asia/Karachi', weekday: 'long', day: 'numeric', month: 'long'
});

export default function HomeView({ groups, onNavigate, onShowTour, summary }) {
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="home-view">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-art" aria-hidden="true" />
        <div className="home-hero-content">
          <time className="home-date"><CalendarDays size={15} aria-hidden="true" />{dateFormatter.format(new Date())}</time>
          <h1 id="home-title">Billing workspace</h1>
          <p>Manage medicine stock and bill your medical stores.</p>
          <button className="hero-action" type="button" onClick={() => onNavigate('billing')}>
            <ReceiptText size={19} aria-hidden="true" />
            New invoice
            <kbd aria-hidden="true">F2</kbd>
          </button>
        </div>
      </section>

      <DemoLink />
      <section aria-label="Business overview" className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {indicators.map(([label, metric, screen]) => (
          <button key={metric} type="button" onClick={() => onNavigate(screen)}
            className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-left hover:border-[var(--primary)] sm:p-4">
            <span className="flex items-center justify-between gap-1 text-sm font-medium text-[var(--text-secondary)]">
              {label}<ArrowRight size={15} aria-hidden="true" />
            </span>
            <strong className="mt-1 block break-words text-base tabular-nums sm:text-xl">
              {Number.isFinite(summary?.[metric]) ? 'Rs ' + rupees.format(summary[metric]) : '—'}
            </strong>
          </button>
        ))}
      </section>

      <section aria-labelledby="quick-actions-title">
        <h2 className="home-section-title" id="quick-actions-title">Quick actions</h2>
        <div className="home-task-grid">
          {tasks.map(({ key, label, detail, icon: Icon, tone, shortcut }) => (
            <button key={key} type="button" className="home-task" onClick={() => onNavigate(key)}>
              <span className={'task-icon task-icon--' + tone}><Icon size={22} aria-hidden="true" /></span>
              <span className="home-task-copy">
                <strong>{label}</strong>
                <span>{detail}</span>
              </span>
              <span className="home-task-end" aria-hidden="true">
                {shortcut && <kbd>{shortcut}</kbd>}
                <ArrowRight size={16} />
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="home-tools-layout">
        <section aria-labelledby="tools-title">
          <h2 id="tools-title" className="home-section-title">Browse tools</h2>
          <div className="home-tools">
            {groups.map(({ key, label, icon: Icon, items }) => {
              const open = expanded === key;
              return (
                <div className="home-tool-group" key={key}>
                  <button type="button" className="home-tool-toggle" aria-expanded={open} aria-controls={'home-tools-' + key}
                    onClick={() => setExpanded(open ? null : key)}>
                    <Icon size={19} aria-hidden="true" />
                    <span>{label}</span>
                    <ChevronDown size={17} aria-hidden="true" />
                  </button>
                  <div id={'home-tools-' + key} className="home-tool-items" hidden={!open}>
                    {items.map(({ key: itemKey, label: itemLabel, icon: ItemIcon }) => (
                      <button key={itemKey} type="button" onClick={() => onNavigate(itemKey)}>
                        <ItemIcon size={16} aria-hidden="true" />{itemLabel}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <aside className="home-side">
          <section aria-labelledby="stock-watch-title">
            <h2 className="home-section-title" id="stock-watch-title">Stock watch</h2>
            <button type="button" className="home-watch mb-2" onClick={() => onNavigate('inventory')}>
              <span className="task-icon task-icon--mint"><PackagePlus size={22} aria-hidden="true" /></span>
              <span className="home-watch-copy"><strong>Company stock</strong><span>Check boxes by company or add to an existing medicine</span></span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="home-watch" onClick={() => onNavigate('expiry')}>
              <span className="task-icon task-icon--apricot"><Clock3 size={22} aria-hidden="true" /></span>
              <span className="home-watch-copy">
                <strong>Expiry alerts</strong>
                {summary
                  ? <span>{summary.nearExpiryCount} expiring within 30 days · {summary.expiredCount} expired</span>
                  : <span>Review batch expiry dates</span>}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>
          {onShowTour && <button type="button" className="home-guide" onClick={onShowTour}>
            <CircleHelp size={18} aria-hidden="true" />
            Getting started
            <ArrowRight size={16} aria-hidden="true" />
          </button>}
        </aside>
      </div>
    </div>
  );
}
