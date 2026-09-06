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

// ── Helpers ────────────────────────────────────────────────────────────────

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const batchTag = (i, suffix) => `BT${String(i + 1).padStart(2, '0')}-${suffix}`;

// ── Seed Data Definitions ──────────────────────────────────────────────────

const userDefs = [
  { name: 'Muhammad Ali (Super Admin)', email: 'admin@pharma.com', username: 'admin', role: 'admin', password: 'admin123', phone: '0300-1234567' },
  { name: 'Ahmed Khan', email: 'biller@pharma.com', username: 'biller', role: 'biller', password: 'biller123', phone: '0301-2345678' },
  { name: 'Usman Sheikh', email: 'warehouse@pharma.com', username: 'warehouse', role: 'warehouse', password: 'warehouse123', phone: '0302-3456789' },
  { name: 'Bilal Ahmed', email: 'delivery@pharma.com', username: 'delivery', role: 'delivery', password: 'delivery123', phone: '0303-4567890' }
];

const companyDefs = [
  { name: 'GlaxoSmithKline (GSK)', code: 'GSK', contactPerson: 'Mr. Tariq', phone: '021-111-111-111', email: 'orders@gsk.com.pk', address: 'KARACHI - SITE AREA', paymentTermsDays: 30 },
  { name: 'Getz Pharma', code: 'GETZ', contactPerson: 'Mr. Faisal', phone: '021-222-222-222', email: 'supply@getzpharma.com', address: 'KARACHI - LANDHI', paymentTermsDays: 45 },
  { name: 'Abbott Laboratories', code: 'ABB', contactPerson: 'Ms. Sara', phone: '021-333-333-333', email: 'orders@abbott.com.pk', address: 'KARACHI - SITE AREA', paymentTermsDays: 30 },
  { name: 'Searle Pakistan', code: 'SRL', contactPerson: 'Mr. Kamran', phone: '021-444-444-444', email: 'supply@searle.com.pk', address: 'LAHORE - INDUSTRIAL AREA', paymentTermsDays: 30 },
  { name: 'Highnoon Laboratories', code: 'HNL', contactPerson: 'Mr. Imran', phone: '021-555-555-555', email: 'orders@highnoon.com.pk', address: 'ISLAMABAD - INDUSTRIAL AREA', paymentTermsDays: 60 }
];

const customerDefs = [
  { storeName: 'Noor Medical Store', ownerName: 'Muhammad Noor', phone: '0311-1001001', address: 'Saddar, Main Bazaar, Shop #12', routeArea: 'Saddar', creditLimit: 200000, currentBalance: 45000, drugLicenseNo: 'DL-KHI-00123' },
  { storeName: 'Al-Shifa Pharmacy', ownerName: 'Dr. Ahmad Raza', phone: '0311-1001002', address: 'Saddar, Near Civil Hospital, Shop #5', routeArea: 'Saddar', creditLimit: 150000, currentBalance: 12000, drugLicenseNo: 'DL-KHI-00124' },
  { storeName: 'Health Plus Medical', ownerName: 'Ms. Fatima', phone: '0312-2002001', address: 'Gulshan-e-Iqbal, Block 13-D, Shop #3', routeArea: 'Gulshan', creditLimit: 300000, currentBalance: 87500, drugLicenseNo: 'DL-KHI-00125' },
  { storeName: 'Care Pharmacy', ownerName: 'Mr. Hassan', phone: '0312-2002002', address: 'Gulshan-e-Iqbal, Block 7, Main Road', routeArea: 'Gulshan', creditLimit: 100000, currentBalance: 0, drugLicenseNo: 'DL-KHI-00126' },
  { storeName: 'Shaheen Medical Hall', ownerName: 'Mr. Shahid', phone: '0313-3003001', address: 'DHA Phase 5, Commercial Area, Shop #8', routeArea: 'Defence', creditLimit: 500000, currentBalance: 125000, drugLicenseNo: 'DL-KHI-00127' },
  { storeName: 'Medicare Pharmacy', ownerName: 'Ms. Ayesha', phone: '0313-3003002', address: 'DHA Phase 7, Sunset Boulevard', routeArea: 'Defence', creditLimit: 250000, currentBalance: 32000, drugLicenseNo: 'DL-KHI-00128' },
  { storeName: 'Rafiq Medical Store', ownerName: 'Mr. Rafiq', phone: '0314-4004001', address: 'North Nazimabad, Block H, Shop #15', routeArea: 'North Nazimabad', creditLimit: 120000, currentBalance: 65000, drugLicenseNo: 'DL-KHI-00129' },
  { storeName: 'Life Line Pharmacy', ownerName: 'Mr. Tariq', phone: '0314-4004002', address: 'North Nazimabad, Block M, Main Market', routeArea: 'North Nazimabad', creditLimit: 80000, currentBalance: 8000, drugLicenseNo: 'DL-KHI-00130' },
  { storeName: 'Wellness Pharmacy', ownerName: 'Dr. Khalid', phone: '0315-5005001', address: 'Clifton, Boat Basin, Shop #22', routeArea: 'Clifton', creditLimit: 200000, currentBalance: 43000, drugLicenseNo: 'DL-KHI-00131' },
  { storeName: 'Pharma Plus', ownerName: 'Ms. Nadia', phone: '0315-5005002', address: 'Clifton, Sea View Avenue', routeArea: 'Clifton', creditLimit: 180000, currentBalance: 0, drugLicenseNo: 'DL-KHI-00132' }
];

/**
 * Medicine profiles with realistic PKR WHOLESALE PER-BOX rates.
 *
 * This supplier trades ONLY in whole boxes (1 Carton = boxesPerCarton boxes).
 * `stockBoxes` = target sellable boxes to seed across near/mid/long batches,
 * except deliberately engineered scenarios:
 *   - Voltaren Gel  (idx 8) -> LOW stock (below reorder level)
 *   - Panadol Drops (idx 10) -> OUT OF STOCK (only an expired leftover remains)
 *   - Asthalin Inhaler (idx 11) -> LOW stock
 * Expired leftover batches are added to the top movers (idx 0-4) for the
 * expiry-loss radar.
 */
const medicineDefs = [
  { brandName: 'Panadol 500mg', genericFormula: 'Paracetamol 500mg', category: 'Tablets', companyCode: 'GSK', packaging: { boxesPerCarton: 20, unitLabel: 'Tablets' }, pricing: { costPerBox: 88, tpPerBox: 110, mrpPerBox: 150, defaultTradeDiscount: 5 }, reorderLevelBoxes: 60, storageLocation: 'Rack A-1', stockBoxes: 120 },
  { brandName: 'Panadol Extra', genericFormula: 'Paracetamol 500mg + Caffeine 65mg', category: 'Tablets', companyCode: 'GSK', packaging: { boxesPerCarton: 20, unitLabel: 'Tablets' }, pricing: { costPerBox: 135, tpPerBox: 168, mrpPerBox: 225, defaultTradeDiscount: 5 }, reorderLevelBoxes: 40, storageLocation: 'Rack A-1', stockBoxes: 80 },
  { brandName: 'Augmentin 625mg', genericFormula: 'Amoxicillin 500mg + Clavulanate 125mg', category: 'Tablets', companyCode: 'GSK', packaging: { boxesPerCarton: 10, unitLabel: 'Tablets' }, pricing: { costPerBox: 640, tpPerBox: 800, mrpPerBox: 1060, defaultTradeDiscount: 10 }, reorderLevelBoxes: 30, storageLocation: 'Rack A-2', stockBoxes: 60 },
  { brandName: 'Risek 20mg', genericFormula: 'Omeprazole 20mg', category: 'Capsules', companyCode: 'GETZ', packaging: { boxesPerCarton: 10, unitLabel: 'Capsules' }, pricing: { costPerBox: 305, tpPerBox: 385, mrpPerBox: 505, defaultTradeDiscount: 8 }, reorderLevelBoxes: 30, storageLocation: 'Rack B-1', stockBoxes: 55 },
  { brandName: 'Arinac Forte', genericFormula: 'Ibuprofen 400mg + Pseudoephedrine 60mg', category: 'Tablets', companyCode: 'GETZ', packaging: { boxesPerCarton: 20, unitLabel: 'Tablets' }, pricing: { costPerBox: 200, tpPerBox: 250, mrpPerBox: 330, defaultTradeDiscount: 10 }, reorderLevelBoxes: 40, storageLocation: 'Rack B-2', stockBoxes: 90 },
  { brandName: 'Calpol 6 Suspension', genericFormula: 'Paracetamol 120mg/5ml', category: 'Syrups & Suspensions', companyCode: 'GSK', packaging: { boxesPerCarton: 10, unitLabel: 'Bottle 60ml' }, pricing: { costPerBox: 260, tpPerBox: 325, mrpPerBox: 430, defaultTradeDiscount: 10 }, reorderLevelBoxes: 60, storageLocation: 'Rack C-1', stockBoxes: 450 },
  { brandName: 'Flagyl 400mg', genericFormula: 'Metronidazole 400mg', category: 'Tablets', companyCode: 'GETZ', packaging: { boxesPerCarton: 20, unitLabel: 'Tablets' }, pricing: { costPerBox: 62, tpPerBox: 78, mrpPerBox: 105, defaultTradeDiscount: 5 }, reorderLevelBoxes: 60, storageLocation: 'Rack A-3', stockBoxes: 85 },
  { brandName: 'Nexium 40mg', genericFormula: 'Esomeprazole 40mg', category: 'Capsules', companyCode: 'ABB', packaging: { boxesPerCarton: 10, unitLabel: 'Capsules' }, pricing: { costPerBox: 940, tpPerBox: 1175, mrpPerBox: 1500, defaultTradeDiscount: 15 }, reorderLevelBoxes: 25, storageLocation: 'Rack B-3', stockBoxes: 45 },
  { brandName: 'Voltaren Gel 1%', genericFormula: 'Diclofenac Diethylamine 1%', category: 'Ointments & Creams', companyCode: 'ABB', packaging: { boxesPerCarton: 10, unitLabel: 'Tube 50g' }, pricing: { costPerBox: 380, tpPerBox: 475, mrpPerBox: 620, defaultTradeDiscount: 12 }, reorderLevelBoxes: 40, storageLocation: 'Rack D-1', stockBoxes: 30 },
  { brandName: 'Becosules', genericFormula: 'Vitamin B Complex + C', category: 'Capsules', companyCode: 'SRL', packaging: { boxesPerCarton: 20, unitLabel: 'Capsules' }, pricing: { costPerBox: 78, tpPerBox: 98, mrpPerBox: 135, defaultTradeDiscount: 5 }, reorderLevelBoxes: 60, storageLocation: 'Rack A-4', stockBoxes: 90 },
  { brandName: 'Panadol Drops', genericFormula: 'Paracetamol 100mg/ml', category: 'Drops', companyCode: 'GSK', packaging: { boxesPerCarton: 10, unitLabel: 'Bottle 15ml' }, pricing: { costPerBox: 420, tpPerBox: 525, mrpPerBox: 700, defaultTradeDiscount: 10 }, reorderLevelBoxes: 20, storageLocation: 'Rack C-2', stockBoxes: 0 },
  { brandName: 'Asthalin Inhaler', genericFormula: 'Salbutamol 100mcg', category: 'Inhalers & Sprays', companyCode: 'SRL', packaging: { boxesPerCarton: 10, unitLabel: 'Inhaler' }, pricing: { costPerBox: 1200, tpPerBox: 1500, mrpPerBox: 2000, defaultTradeDiscount: 12 }, reorderLevelBoxes: 15, storageLocation: 'Rack E-1', stockBoxes: 8 }
];

// ── Seed Runners ───────────────────────────────────────────────────────────

const seedUsers = async () => {
  const created = [];
  for (const def of userDefs) {
    // plain-text password -> User pre('save') hook hashes it (bcrypt, 12 rounds)
    created.push(await User.create(def));
  }
  console.log(`[Seed] ${created.length} role users created (admin, biller, warehouse, delivery)`);
  return created;
};

const seedCompanies = async () => {
  const created = await Company.insertMany(companyDefs);
  console.log(`[Seed] ${created.length} pharma companies created`);
  return created;
};

const seedCustomers = async () => {
  const created = await Customer.insertMany(customerDefs);
  console.log(`[Seed] ${created.length} medical stores created across routes`);
  return created;
};

const seedMedicines = async (companies) => {
  const compMap = {};
  companies.forEach(c => { compMap[c.code] = c._id; });

  const medicineDocs = medicineDefs.map(def => ({
    brandName: def.brandName,
    genericFormula: def.genericFormula,
    category: def.category,
    company: compMap[def.companyCode],
    packaging: def.packaging,
    pricing: def.pricing,
    reorderLevelBoxes: def.reorderLevelBoxes,
    storageLocation: def.storageLocation
  }));

  const created = await Medicine.insertMany(medicineDocs);
  console.log(`[Seed] ${created.length} medicines created (whole-box packaging: 1 carton = boxes per carton)`);
  return created;
};

const seedBatches = async (medicines) => {
  const batches = [];

  medicineDefs.forEach((def, i) => {
    const med = medicines[i];
    if (!med) return;

    const stockBoxes = def.stockBoxes;

    const makeBatch = (boxCount, expiryOffsetDays, suffix) => {
      if (!boxCount || boxCount <= 0) return;
      batches.push({
        medicine: med._id,
        batchNumber: batchTag(i, suffix),
        expiryDate: daysFromNow(expiryOffsetDays),
        costPriceBox: def.pricing.costPerBox,
        tpPriceBox: def.pricing.tpPerBox,
        mrpPriceBox: def.pricing.mrpPerBox,
        totalBoxesAvailable: boxCount,
        totalBoxesInward: boxCount,
        supplierCompany: med.company,
        warehouseRack: def.storageLocation
      });
    };

    if (i === 10) {
      // Panadol Drops - OUT OF STOCK: only an expired leftover batch remains
      makeBatch(60, -35, 'EXP');
      return;
    }

    if (stockBoxes > 0) {
      // Near-expiry batch (16-70 days) - FEFO & Expiry Radar testing
      const nearOffset = [21, 27, 33, 45, 58, 70, 26, 40, 16, 60, 0, 24][i];
      makeBatch(Math.max(1, Math.round(stockBoxes * 0.2)), nearOffset, 'A');

      // Mid-term batch (5-10 months)
      makeBatch(Math.max(1, Math.round(stockBoxes * 0.35)), 150 + ((i * 37) % 150), 'B');

      // Long-dated batch (13-18 months)
      const longBoxes = Math.max(1, stockBoxes - Math.round(stockBoxes * 0.2) - Math.round(stockBoxes * 0.35));
      makeBatch(longBoxes, 400 + ((i * 53) % 150), 'C');

      // Small EXPIRED leftover on the top movers (expiry-loss radar testing)
      if (i <= 4) {
        makeBatch(3, -20 - (i % 3) * 10, 'EXP');
      }
    } else {
      // Voltaren Gel (8) / Asthalin Inhaler (11) - deliberately below reorder
      makeBatch(def.stockBoxes > 0 ? Math.round(def.stockBoxes * 0.5) : 0, 24, 'A');
    }
  });

  const created = await BatchStock.insertMany(batches);
  console.log(`[Seed] ${created.length} batch stock entries created (whole-box stock, incl. near-expiry / expired / low-stock scenarios)`);
  return created;
};

const seedOpeningLedger = async (customers, adminUser) => {
  const entries = [];
  for (const customer of customers) {
    if ((customer.currentBalance || 0) > 0) {
      entries.push({
        partyType: 'customer',
        customer: customer._id,
        date: new Date(),
        transactionType: 'adjustment',
        referenceNo: `OPEN-${customer.drugLicenseNo || customer.storeName.substring(0, 8)}`,
        debit: customer.currentBalance,
        credit: 0,
        balanceAfter: customer.currentBalance,
        paymentMethod: 'adjustment',
        description: `Opening udhaar balance for ${customer.storeName} (${customer.routeArea} route)`,
        recordedBy: adminUser?._id
      });
    }
  }
  if (entries.length > 0) {
    await LedgerEntry.insertMany(entries);
  }
  console.log(`[Seed] ${entries.length} customer opening-balance ledger entries created`);
};

// ── Main Runner ────────────────────────────────────────────────────────────

const runSeeder = async () => {
  try {
    console.log('[Seed] Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('[Seed] Connected to MongoDB successfully');

    console.log('\n[Seed] ─── Clearing existing data (incl. all dummy transactions) ───');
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

    console.log('\n[Seed] ─── Seeding Role Users ───');
    const users = await seedUsers();

    console.log('\n[Seed] ─── Seeding Pharma Companies ───');
    const companies = await seedCompanies();

    console.log('\n[Seed] ─── Seeding Medical Stores by Route ───');
    const customers = await seedCustomers();

    console.log('\n[Seed] ─── Seeding Medicines ───');
    const medicines = await seedMedicines(companies);

    console.log('\n[Seed] ─── Seeding Multi-Batch Stock (whole boxes, FEFO / expiry scenarios) ───');
    await seedBatches(medicines);

    console.log('\n[Seed] ─── Seeding Opening Ledger Balances ───');
    await seedOpeningLedger(customers, users[0]);

    console.log('\n[Seed] ════════════════════════════════════════════');
    console.log('[Seed] ✅ Seeding completed successfully!');
    console.log('[Seed]   (No sample sales/purchases seeded - sales history starts empty)');
    console.log('[Seed] ─────────────────────────────────────────');
    console.log('[Seed] Login credentials (username or email both work):');
    console.log('[Seed]   Admin:      admin@pharma.com / admin123');
    console.log('[Seed]   Biller:     biller@pharma.com / biller123');
    console.log('[Seed]   Warehouse:  warehouse@pharma.com / warehouse123');
    console.log('[Seed]   Delivery:   delivery@pharma.com / delivery123');
    console.log('[Seed] ════════════════════════════════════════════\n');

    process.exit(0);
  } catch (error) {
    console.error('[Seed] Error during seeding:', error);
    process.exit(1);
  }
};

runSeeder();
