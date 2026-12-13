import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { backendEnvPath } from '../config/envPath.js';
import Company from '../models/Company.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import PurchaseBill from '../models/PurchaseBill.js';
import SalesBill from '../models/SalesBill.js';
import LedgerEntry from '../models/LedgerEntry.js';
import Expense from '../models/Expense.js';

dotenv.config({ path: backendEnvPath });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medicine_supplier';

async function cleanStressData() {
  console.log('[CleanStress] Connecting to MongoDB:', MONGO_URI);
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  console.log('[CleanStress] Connected to DB:', mongoose.connection.name);

  const targets = [
    ['Company', Company],
    ['Customer', Customer],
    ['Medicine', Medicine],
    ['BatchStock', BatchStock],
    ['PurchaseBill', PurchaseBill],
    ['SalesBill', SalesBill],
    ['LedgerEntry', LedgerEntry],
    ['Expense', Expense],
  ];

  let totalDeleted = 0;
  for (const [name, Model] of targets) {
    const res = await Model.collection.deleteMany({ _stressTest: true });
    totalDeleted += res.deletedCount;
    console.log(`[CleanStress] ${name.padEnd(14)} deleted: ${res.deletedCount.toLocaleString()}`);
  }

  console.log(`\n[CleanStress] ✅ Removed ${totalDeleted.toLocaleString()} stress-test records. Original data is untouched.`);
  await mongoose.disconnect();
}

cleanStressData().catch((err) => {
  console.error('[CleanStress] ❌ Failed:', err);
  process.exit(1);
});
