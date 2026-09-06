import mongoose from 'mongoose';
import dotenv from 'dotenv';

import User from '../models/User.js';
import Company from '../models/Company.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import LedgerEntry from '../models/LedgerEntry.js';
import SalesBill from '../models/SalesBill.js';
import PurchaseBill from '../models/PurchaseBill.js';
import DeliverySheet from '../models/DeliverySheet.js';
import Expense from '../models/Expense.js';
import ReturnClaim from '../models/ReturnClaim.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medicine_supplier';

const cleanAllData = async () => {
  try {
    console.log('[CleanDB] Connecting to MongoDB at', MONGO_URI);
    await mongoose.connect(MONGO_URI);
    console.log('[CleanDB] Connected to MongoDB successfully.');

    console.log('[CleanDB] Purging ALL dummy data across all collections...');
    await Promise.all([
      Company.deleteMany({}),
      Customer.deleteMany({}),
      Medicine.deleteMany({}),
      BatchStock.deleteMany({}),
      LedgerEntry.deleteMany({}),
      SalesBill.deleteMany({}),
      PurchaseBill.deleteMany({}),
      DeliverySheet.deleteMany({}),
      Expense.deleteMany({}),
      ReturnClaim.deleteMany({}),
      User.deleteMany({})
    ]);

    console.log('[CleanDB] All dummy data removed completely.');
    console.log('[CleanDB] Creating 4 fresh system accounts (Admin, Biller, Warehouse, Delivery)...');

    const users = [
      { name: 'Admin / Owner', email: 'admin@pharma.com', username: 'admin', role: 'admin', phone: '0300-0000000', password: 'admin123' },
      { name: 'Counter Biller', email: 'biller@pharma.com', username: 'biller', role: 'biller', phone: '0300-0000001', password: 'biller123' },
      { name: 'Warehouse Keeper', email: 'warehouse@pharma.com', username: 'warehouse', role: 'warehouse', phone: '0300-0000002', password: 'warehouse123' },
      { name: 'Delivery Rider', email: 'delivery@pharma.com', username: 'delivery', role: 'delivery', phone: '0300-0000003', password: 'delivery123' }
    ];

    for (const u of users) {
      await User.create(u);
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('✨ DATABASE PURGE COMPLETE — READY FOR REAL BUSINESS DATA ✨');
    console.log('───────────────────────────────────────────────────────────');
    console.log('All dummy companies, stores, medicines, batches & bills cleared.');
    console.log('System Accounts (username or email both work):');
    console.log('  1. Admin / Owner:      admin@pharma.com / admin123');
    console.log('  2. Biller POS:         biller@pharma.com / biller123');
    console.log('  3. Warehouse Manager:  warehouse@pharma.com / warehouse123');
    console.log('  4. Delivery Rider:     delivery@pharma.com / delivery123');
    console.log('═══════════════════════════════════════════════════════════');

    process.exit(0);
  } catch (error) {
    console.error('[CleanDB] Error during cleanup:', error);
    process.exit(1);
  }
};

cleanAllData();
