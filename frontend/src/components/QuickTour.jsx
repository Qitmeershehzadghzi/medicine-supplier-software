import { useState } from 'react';
import { ArrowRight, Boxes, Building2, ReceiptText } from 'lucide-react';
import { Modal, Button } from './ui';

const steps = [
  { icon: Building2, title: 'Add your companies and stores', body: 'Open Parties & Masters. Add the companies you buy from and the medical stores you sell to.' },
  { icon: Boxes, title: 'Add medicines and receive stock', body: 'Open Medicines to add each product. Then open Receive stock and enter the supplier, medicine, batch, expiry and boxes.' },
  { icon: ReceiptText, title: 'Bill a medical store', body: 'Open New invoice. Pick the store, add the boxes it ordered and save. The preview opens with Print and Send PDF.' }
];

export default function QuickTour({ isOpen, onFinish }) {
  const [step, setStep] = useState(0);
  const { icon: Icon, title, body } = steps[step];
  const isLast = step === steps.length - 1;
  return (
    <Modal isOpen={isOpen} onClose={onFinish} title="Getting started" subtitle={'Step ' + (step + 1) + ' of ' + steps.length} size="sm"
      footer={<>
        {step > 0 && <Button variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>}
        <Button icon={isLast ? undefined : ArrowRight} onClick={() => { if (isLast) onFinish(); else setStep(step + 1); }}>
          {isLast ? 'Done' : 'Next'}
        </Button>
      </>}>
      <div className="space-y-3 py-2" aria-live="polite">
        <span className="task-icon task-icon--mint"><Icon size={22} aria-hidden="true" /></span>
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-[var(--text-secondary)]">{body}</p>
      </div>
    </Modal>
  );
}
