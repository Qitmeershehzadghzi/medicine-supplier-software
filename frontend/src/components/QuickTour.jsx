import React, { useState } from 'react';
import { ArrowRight, Keyboard, LayoutGrid, Receipt, Sparkles } from 'lucide-react';
import { Modal, Button } from './ui';

const STEPS = [
  {
    icon: Sparkles,
    title: 'Welcome to PharmaDistro',
    body: 'Everything is arranged by how often you use it every day. Your 4 main tasks are right at the top of the Home screen.',
  },
  {
    icon: LayoutGrid,
    title: 'One Menu, Five Sections',
    body: 'The left menu groups every screen into Counter, Stock & Dispatch, Parties & Masters, Accounts & Reports and System. Type in “Find a screen” to jump anywhere instantly.',
  },
  {
    icon: LayoutGrid,
    title: 'Click Any Summary Card',
    body: 'The 5 cards on Home show today’s sales, today’s collection, total receivable, medicines expiring in 30 days, and low stock. Click any card to open its list.',
  },
  {
    icon: Receipt,
    title: 'Bill a 5-Item Invoice in Under 60 Seconds',
    body: 'Press F2 for New Invoice. Pick a store, type the medicine name, press Enter, type quantity, press Enter — repeat for the next line, then press F9 to save.',
  },
  {
    icon: Keyboard,
    title: 'Shortcuts Always Ready',
    body: 'Press ? anytime to see all keyboard shortcuts (F2–F9, Esc, Ctrl+P). You can also switch between Light and Dark mode in the top bar.',
  },
];

export default function QuickTour({ isOpen, onFinish }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onFinish}
      title={`Quick Tour (${step + 1} of ${STEPS.length})`}
      size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={onFinish}>
            Skip tour
          </Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={isLast ? undefined : ArrowRight}
              onClick={() => {
                if (isLast) onFinish();
                else setStep((s) => s + 1);
              }}
            >
              {isLast ? 'Start Billing' : 'Next'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-soft-text)]">
          <Icon size={24} aria-hidden="true" />
        </div>
        <h3 className="text-lg font-bold text-[var(--text-primary)]">{current.title}</h3>
        <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">{current.body}</p>
        <div className="flex gap-1.5 pt-2">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i <= step ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
              }`}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
}
