import React from 'react';
import { Keyboard } from 'lucide-react';
import { Modal, Button } from './ui';

const SHORTCUTS = [
  ['Alt + M', 'Find a screen'],
  ['↑ ↓ ← →', 'Move through menus and actions'],
  ['Tab / Shift + Tab', 'Next or previous field'],
  ['Enter', 'Select the highlighted option'],
  ['F6', 'Store purchases and invoices (owner)'],
  ['F7', 'Open store or supplier registration'],
  ['Alt + D', 'From date'],
  ['Alt + S', 'Search records'],
  ['Alt + R', 'First report result'],
  ['F2', 'New Invoice (Sale)'],
  ['F3', 'New Purchase'],
  ['F4', 'Receive Payment'],
  ['F5', 'Medicine / Stock Search'],
  ['F9', 'Save current invoice'],
  ['Ctrl + P', 'Print current Invoice'],
  ['Esc', 'Close popup or go back to Home'],
  ['?', 'Show this shortcuts guide'],
];

export default function ShortcutsModal({ isOpen, onClose }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Keyboard Shortcuts"
      subtitle="Work faster at the counter without using the mouse."
      size="sm"
      footer={
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <div className="divide-y divide-[var(--border)]">
        {SHORTCUTS.map(([keys, desc]) => (
          <div key={keys} className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm font-medium text-[var(--text-primary)]">{desc}</span>
            <kbd className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]">
              <Keyboard size={13} className="text-[var(--primary)]" aria-hidden="true" />
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}
