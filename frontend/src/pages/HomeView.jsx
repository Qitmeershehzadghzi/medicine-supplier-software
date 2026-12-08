import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Boxes,
  Clock,
  CreditCard,
  FileText,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Avatar, Badge, Button, Card, SummaryCard, Table } from '../components/ui';

const money = (v) =>
  `Rs ${Number(v || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

export default function HomeView({
  summary,
  dailySales,
  medicines = [],
  loading,
  onNavigate,
  onOpenPayment,
}) {
  const lowStockCount = useMemo(
    () =>
      medicines.filter(
        (m) => Number(m.totalStockBoxes || 0) <= Number(m.reorderLevelBoxes || 0)
      ).length,
    [medicines]
  );

  // Compute today's collection from today's paid sales bills (without touching backend contracts)
  const todayCollection = useMemo(() => {
    const bills = dailySales?.bills || [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return bills
      .filter((b) => b.invoiceDate && new Date(b.invoiceDate) >= todayStart)
      .reduce((sum, b) => sum + Number(b.paidAmount || 0), 0);
  }, [dailySales]);

  const expiringCount = (summary?.nearExpiryCount || 0) + (summary?.expiredCount || 0);
  const recentBills = (dailySales?.bills || []).slice(0, 8);

  const invoiceColumns = [
    {
      key: 'invoiceNumber',
      label: 'Invoice #',
      render: (b) => (
        <span className="font-semibold text-[var(--primary)] tabular-nums">
          {b.invoiceNumber}
        </span>
      ),
    },
    {
      key: 'store',
      label: 'Medical Store',
      render: (b) => {
        const name = b.customer?.storeName || 'Walk-in Store';
        return (
          <div className="flex items-center gap-2.5">
            <Avatar name={name} size="sm" />
            <div className="min-w-0">
              <span className="block truncate font-semibold text-[var(--text-primary)]">
                {name}
              </span>
              {b.customer?.routeArea && (
                <span className="block text-xs text-[var(--text-muted)]">
                  {b.customer.routeArea}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'date',
      label: 'Date',
      render: (b) => (
        <span className="text-[var(--text-secondary)] tabular-nums">
          {b.invoiceDate ? new Date(b.invoiceDate).toLocaleDateString('en-PK') : '—'}
        </span>
      ),
    },
    {
      key: 'grossAmount',
      label: 'Gross',
      align: 'right',
      optional: true,
      render: (b) => <span className="tabular-nums">{money(b.grossAmount)}</span>,
    },
    {
      key: 'discount',
      label: 'Discount',
      align: 'right',
      optional: true,
      render: (b) => <span className="tabular-nums">{money(b.totalDiscountAmount)}</span>,
    },
    {
      key: 'netAmount',
      label: 'Net Bill',
      align: 'right',
      render: (b) => (
        <span className="font-bold text-[var(--text-primary)] tabular-nums">
          {money(b.netAmount)}
        </span>
      ),
    },
    {
      key: 'paidAmount',
      label: 'Paid',
      align: 'right',
      optional: true,
      render: (b) => (
        <span className="text-[var(--success-text)] font-medium tabular-nums">
          {money(b.paidAmount)}
        </span>
      ),
    },
    {
      key: 'profit',
      label: 'Est. Profit',
      align: 'right',
      optional: true,
      render: (b) => (
        <span className="text-[var(--text-secondary)] tabular-nums">
          {money(b.totalProfit)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      align: 'center',
      render: (b) => {
        const due = Number(b.netAmount || 0) - Number(b.paidAmount || 0);
        if (b.cancelledAt) return <Badge tone="danger">Cancelled</Badge>;
        if (due <= 0) return <Badge tone="ok">Paid</Badge>;
        if (Number(b.paidAmount || 0) > 0) return <Badge tone="warning">Partial</Badge>;
        return <Badge tone="neutral">Credit</Badge>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. 4 Big Action Buttons */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Button
            variant="primary"
            size="lg"
            icon={Receipt}
            shortcut="F2"
            onClick={() => onNavigate('billing')}
            className="justify-between px-5 py-4 text-left"
          >
            New Invoice
          </Button>
          <Button
            variant="secondary"
            size="lg"
            icon={Search}
            shortcut="F5"
            onClick={() => onNavigate('inventory')}
            className="justify-between px-5 py-4 text-left"
          >
            Search Stock
          </Button>
          <Button
            variant="secondary"
            size="lg"
            icon={Wallet}
            shortcut="F4"
            onClick={onOpenPayment}
            className="justify-between px-5 py-4 text-left"
          >
            Receive Payment
          </Button>
          <Button
            variant="secondary"
            size="lg"
            icon={ShoppingBag}
            shortcut="F3"
            onClick={() => onNavigate('purchases')}
            className="justify-between px-5 py-4 text-left"
          >
            New Purchase
          </Button>
        </div>
      </section>

      {/* 2. 5 Summary Cards */}
      <section aria-label="Today at a glance">
        {loading && !summary ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard
              label="Today's Sales"
              value={money(summary?.todaySales)}
              detail={`${summary?.todayInvoicesCount || 0} invoices today`}
              icon={TrendingUp}
              tone="teal"
              onClick={() => onNavigate('sales')}
            />
            <SummaryCard
              label="Today's Collection"
              value={money(todayCollection)}
              detail="View payments"
              icon={Wallet}
              tone="ok"
              onClick={onOpenPayment}
            />
            <SummaryCard
              label="Total Receivable"
              value={money(summary?.totalReceivables)}
              detail="Store balances"
              icon={CreditCard}
              tone={Number(summary?.totalReceivables || 0) > 0 ? 'warning' : 'ok'}
              onClick={() => onNavigate('statements')}
            />
            <SummaryCard
              label="Expiring in 30 Days"
              value={String(expiringCount)}
              detail={
                summary?.expiredCount > 0
                  ? `${summary.expiredCount} already expired`
                  : expiringCount > 0
                    ? 'Check batches now'
                    : 'All batches OK'
              }
              icon={summary?.expiredCount > 0 ? AlertTriangle : Clock}
              tone={
                summary?.expiredCount > 0
                  ? 'danger'
                  : expiringCount > 0
                    ? 'warning'
                    : 'ok'
              }
              onClick={() => onNavigate('expiry')}
            />
            <SummaryCard
              label="Low Stock"
              value={String(lowStockCount)}
              detail={lowStockCount > 0 ? 'Need reorder' : 'Stock levels OK'}
              icon={Boxes}
              tone={lowStockCount > 0 ? 'warning' : 'ok'}
              onClick={() => onNavigate('inventory')}
            />
          </div>
        )}
      </section>

      {/* 3. Recent Invoices */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText size={19} className="text-[var(--primary)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Recent Invoices</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Latest wholesale bills created at the counter
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('sales')}>
            View all invoices →
          </Button>
        </div>

        <Table
          columns={invoiceColumns}
          rows={recentBills}
          rowKey={(b) => b._id || b.invoiceNumber}
          enableColumnToggle
          emptyState={
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-10 px-4 text-center space-y-3">
              <p className="text-base font-semibold text-[var(--text-primary)]">
                No invoices created yet
              </p>
              <p className="text-sm text-[var(--text-muted)]">
                Start your first sale by picking a medical store and adding medicines.
              </p>
              <Button
                variant="primary"
                icon={Plus}
                shortcut="F2"
                onClick={() => onNavigate('billing')}
              >
                Create First Invoice
              </Button>
            </div>
          }
        />
      </Card>
    </div>
  );
}
