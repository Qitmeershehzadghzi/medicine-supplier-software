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
import { ROLES } from '../config/constants.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medicine_supplier';

const cleanAndInit = async () => {
  try {
    console.log('[CleanDB] Connecting to MongoDB at:', MONGO_URI);
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('[CleanDB] Connected to database: medicine_supplier');

    console.log('\n[CleanDB] ─── Purging all dummy & sample records from ALL collections ───');
    await Promise.all([
      User.deleteMany({}),
      Company.deleteMany({}),
      Customer.deleteMany({}),
      Medicine.deleteMany({}),
      BatchStock.deleteMany({}),
      LedgerEntry.deleteMany({}),
      SalesBill.deleteMany({}),
      PurchaseBill.deleteMany({}),
      DeliverySheet.deleteMany({}),
      Expense.deleteMany({}),
      ReturnClaim.deleteMany({})
    ]);

    console.log('[CleanDB] ✅ Successfully deleted all dummy data across all 11 collections.');

    // Seed ONLY the Super Admin / Owner account from .env
    const ownerEmail = (process.env.OWNER_EMAIL || 'qetmeer.dev@gmail.com').trim().toLowerCase();
    const ownerPassword = process.env.OWNER_PASSWORD || 'Sh@hz@dGh@zi1981';
    const ownerName = process.env.OWNER_NAME || 'Qetmeer Owner';
    const ownerUsername = (process.env.OWNER_USERNAME || 'qetmeer').trim().toLowerCase();

    const owner = await User.create({
      name: ownerName,
      email: ownerEmail,
      username: ownerUsername,
      password: ownerPassword, // Hashed automatically by pre('save') hook (bcrypt 12 rounds)
      role: ROLES.ADMIN,
      isActive: true,
      phone: '0300-0000000'
    });

    console.log('\n[CleanDB] ═════════════════════════════════════════════════════');
    console.log('[CleanDB] 👑 Clean Database Ready! Only Owner account created:');
    console.log(`[CleanDB]   Name:     ${owner.name}`);
    console.log(`[CleanDB]   Email:    ${owner.email}`);
    console.log(`[CleanDB]   Username: ${owner.username}`);
    console.log(`[CleanDB]   Role:     ${owner.role}`);
    console.log('[CleanDB]   Status:   100% Pure Dynamic Database (Zero Dummy Data)');
    console.log('[CleanDB] ═════════════════════════════════════════════════════\n');

    process.exit(0);
  } catch (error) {
    console.error('[CleanDB] ❌ Error cleaning database:', error);
    process.exit(1);
  }
};

cleanAndInit();
