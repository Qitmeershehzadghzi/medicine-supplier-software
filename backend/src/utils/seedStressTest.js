import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { backendEnvPath } from '../config/envPath.js';
import { MEDICINE_CATEGORIES, PAYMENT_MODES, DELIVERY_STATUSES, TRANSACTION_TYPES } from '../config/constants.js';
import User from '../models/User.js';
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

const CONFIG = {
  COMPANIES: 25000,
  CUSTOMERS: 2500,
  MEDICINES: 20000,
  EXTRA_BATCHES: 5000, // 20,000 + 5,000 = 25,000 BatchStock records
  PURCHASE_BILLS: 10000,
  SALES_BILLS: 40000,  // 40,000 sales + 10,000 purchases = 50,000 total invoices
  PAYMENTS: 10000,
  EXPENSES: 1000,
  BATCH_SIZE: 5000,
  DAYS_SPAN: 548,      // ~1.5 years (18 months)
};

// Deterministic fast PRNG
let seed = 20261213;
function rand(max) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * max);
}
const pick = (arr) => arr[rand(arr.length)];
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const pad = (n, len = 5) => String(n).padStart(len, '0');

const COMPANY_PREFIXES = [
  'Abbott', 'GSK', 'Pfizer', 'Sanofi', 'Novartis', 'Getz', 'Sami', 'Hilton',
  'Searle', 'Martin Dow', 'Bosch', 'Highnoon', 'Ferozsons', 'Barrett', 'Tabros',
  'Atco', 'Obsons', 'Continental', 'Zafa', 'Efroze', 'Global', 'Medipak', 'Schazoo',
  'PharmEvo', 'CCL', 'Genix', 'Brookes', 'Macter', 'Scotmann', 'Standpharm'
];

const BRAND_PREFIXES = [
  'Panadol', 'Augmentin', 'Amoxil', 'Brufen', 'Flagyl', 'Disprin', 'Risek',
  'Calpol', 'Ciproxin', 'Zestril', 'Lipitor', 'Glucophage', 'Concor', 'Nexum',
  'Azomax', 'Leflox', 'Nuberol', 'Arinac', 'Ponstan', 'Voltaren', 'Motilium',
  'Imodium', 'Zyrtec', 'Rigix', 'Claritin', 'Ventolin', 'Surbex', 'CaC-1000',
  'Evion', 'Fefol', 'Osnate', 'Flygyl', 'Softin', 'Xavor', 'Exforge', 'Janumet'
];

const GENERICS = [
  'Paracetamol', 'Amoxicillin + Clavulanic Acid', 'Ibuprofen', 'Metronidazole',
  'Omeprazole', 'Ciprofloxacin', 'Atorvastatin', 'Metformin', 'Bisoprolol',
  'Esomeprazole', 'Azithromycin', 'Levofloxacin', 'Mefenamic Acid', 'Diclofenac',
  'Domperidone', 'Cetirizine', 'Salbutamol', 'Multivitamins', 'Valsartan', 'Sitagliptin'
];

const STRENGTHS = ['50mg', '100mg', '250mg', '400mg', '500mg', '625mg', '1000mg', '10mg/5ml', '20mg', '40mg'];

const ROUTES = [
  'Gulshan-e-Iqbal', 'Clifton', 'Saddar', 'North Nazimabad', 'DHA Phase 6',
  'Korangi Industrial', 'PECHS', 'Gulistan-e-Johar', 'Malir Cantt', 'Nazimabad',
  'Bahadurabad', 'Tariq Road', 'Shahrah-e-Faisal', 'FB Area', 'Orangi Town'
];

const STORE_PREFIXES = [
  'Al-Shifa', 'Madina', 'Bismillah', 'Kausar', 'National', 'City', 'Crescent',
  'LifeCare', 'HealthPlus', 'CareWell', 'Pak', 'Karachi', 'Sindh', 'Jinnah',
  'Aga Khan', 'Liaquat', 'Standard', 'Royal', 'Prime', 'Medicos'
];

const EXPENSE_CATS = [
  'petrol_fuel', 'tea_refreshment', 'office_rent', 'staff_salary',
  'electricity_utility', 'godown_warehouse', 'packaging_cartons',
  'vehicle_maintenance', 'miscellaneous'
];

const PAYMENT_MODES_LIST = Object.values(PAYMENT_MODES);
const DELIVERY_STATUS_LIST = [
  DELIVERY_STATUSES.DELIVERED,
  DELIVERY_STATUSES.DELIVERED,
  DELIVERY_STATUSES.DELIVERED,
  DELIVERY_STATUSES.DISPATCHED,
  DELIVERY_STATUSES.PENDING,
];

async function insertInBatches(Model, docs, label) {
  const total = docs.length;
  for (let i = 0; i < total; i += CONFIG.BATCH_SIZE) {
    const chunk = docs.slice(i, i + CONFIG.BATCH_SIZE);
    await Model.collection.insertMany(chunk, { ordered: false });
    const done = Math.min(i + CONFIG.BATCH_SIZE, total);
    process.stdout.write(`\r[${label}] Inserted ${done.toLocaleString()} / ${total.toLocaleString()}`);
  }
  console.log('');
}

async function run() {
  const startWall = Date.now();
  console.log('[StressSeed] Connecting to MongoDB:', MONGO_URI);
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  console.log('[StressSeed] Connected to DB:', mongoose.connection.name);

  // Check if stress test data already exists
  const existingStress = await Company.collection.countDocuments({ _stressTest: true });
  if (existingStress > 0) {
    console.log(`[StressSeed] Found ${existingStress} existing _stressTest companies. Cleaning old stress test data first...`);
    await Promise.all([
      Company.collection.deleteMany({ _stressTest: true }),
      Customer.collection.deleteMany({ _stressTest: true }),
      Medicine.collection.deleteMany({ _stressTest: true }),
      BatchStock.collection.deleteMany({ _stressTest: true }),
      PurchaseBill.collection.deleteMany({ _stressTest: true }),
      SalesBill.collection.deleteMany({ _stressTest: true }),
      LedgerEntry.collection.deleteMany({ _stressTest: true }),
      Expense.collection.deleteMany({ _stressTest: true }),
    ]);
  }

  const owner = await User.findOne({ isActive: true }).sort({ _id: 1 }).lean();
  if (!owner) {
    throw new Error('No active User found in database. Please start the backend once or run reset-owner first.');
  }
  const actorId = owner._id;

  const endDate = new Date('2026-12-13T10:00:00+05:00');
  const startDate = new Date(endDate.getTime() - CONFIG.DAYS_SPAN * 86400000);
  const randomDateInRange = () => {
    const dayOffset = rand(CONFIG.DAYS_SPAN);
    const msOffset = (9 + rand(10)) * 3600000 + rand(60) * 60000;
    return new Date(startDate.getTime() + dayOffset * 86400000 + msOffset);
  };

  // 1. Generate 25,000 Companies
  console.log(`[StressSeed] Generating ${CONFIG.COMPANIES.toLocaleString()} companies...`);
  const companies = new Array(CONFIG.COMPANIES);
  const companyBalances = new Float64Array(CONFIG.COMPANIES);
  for (let i = 0; i < CONFIG.COMPANIES; i++) {
    const d = randomDateInRange();
    companies[i] = {
      _id: new mongoose.Types.ObjectId(),
      name: `${COMPANY_PREFIXES[i % COMPANY_PREFIXES.length]} Pharma ST-${pad(i + 1)}`,
      code: `ST${pad(i + 1)}`,
      contactPerson: `Manager ${i + 1}`,
      phone: `0300-${pad(1000000 + i, 7)}`,
      email: `sales${i + 1}@stpharma.test`,
      address: `Plot ${i + 1}, Industrial Area`,
      paymentTerms: pick(['cash', 'credit', 'cheque', 'advance']),
      paymentTermsDays: pick([15, 30, 45]),
      currentBalance: 0,
      isActive: true,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };
  }
  await insertInBatches(Company, companies, 'Company');

  // 2. Generate 2,500 Customers
  console.log(`[StressSeed] Generating ${CONFIG.CUSTOMERS.toLocaleString()} customers...`);
  const customers = new Array(CONFIG.CUSTOMERS);
  const customerBalances = new Float64Array(CONFIG.CUSTOMERS);
  for (let i = 0; i < CONFIG.CUSTOMERS; i++) {
    const d = randomDateInRange();
    customers[i] = {
      _id: new mongoose.Types.ObjectId(),
      storeName: `${STORE_PREFIXES[i % STORE_PREFIXES.length]} Medical Store ST-${pad(i + 1, 4)}`,
      ownerName: `Owner ${i + 1}`,
      phone: `0321-${pad(1000000 + i, 7)}`,
      whatsapp: `0321-${pad(1000000 + i, 7)}`,
      address: `Shop ${i + 1}, Main Market`,
      routeArea: ROUTES[i % ROUTES.length],
      creditLimit: 500000,
      creditDays: 30,
      paymentTerms: 'credit',
      currentBalance: 0,
      isActive: true,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };
  }
  await insertInBatches(Customer, customers, 'Customer');

  // 3. Generate 20,000 Medicines
  console.log(`[StressSeed] Generating ${CONFIG.MEDICINES.toLocaleString()} medicines...`);
  const medicines = new Array(CONFIG.MEDICINES);
  for (let i = 0; i < CONFIG.MEDICINES; i++) {
    const d = randomDateInRange();
    const compIdx = i % CONFIG.COMPANIES;
    const cost = 80 + rand(920);
    const tp = round2(cost * (1.08 + rand(10) * 0.01));
    const mrp = round2(tp * 1.15);
    medicines[i] = {
      _id: new mongoose.Types.ObjectId(),
      brandName: `${BRAND_PREFIXES[i % BRAND_PREFIXES.length]} ST-${pad(i + 1)}`,
      genericFormula: GENERICS[i % GENERICS.length],
      strength: STRENGTHS[i % STRENGTHS.length],
      category: MEDICINE_CATEGORIES[i % MEDICINE_CATEGORIES.length],
      company: companies[compIdx]._id,
      _compIdx: compIdx, // temporary in-memory helper, stripped before insert or ignored
      packaging: {
        boxesPerCarton: pick([10, 12, 20, 24]),
        unitLabel: 'Box',
      },
      pricing: {
        costPerBox: cost,
        tpPerBox: tp,
        mrpPerBox: mrp,
        defaultTradeDiscount: rand(5),
      },
      reorderLevelBoxes: 20,
      storageLocation: `Rack ${String.fromCharCode(65 + (i % 10))}-${(i % 50) + 1}`,
      isActive: true,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };
  }
  // Remove _compIdx before inserting into MongoDB, keep a separate array for fast lookup
  const medCompIdx = medicines.map((m) => m._compIdx);
  for (const m of medicines) delete m._compIdx;
  await insertInBatches(Medicine, medicines, 'Medicine');

  // 4. Generate 25,000 BatchStock records
  const totalBatches = CONFIG.MEDICINES + CONFIG.EXTRA_BATCHES;
  console.log(`[StressSeed] Generating ${totalBatches.toLocaleString()} batch stocks...`);
  const batches = new Array(totalBatches);
  for (let i = 0; i < totalBatches; i++) {
    const medIdx = i < CONFIG.MEDICINES ? i : (i - CONFIG.MEDICINES);
    const m = medicines[medIdx];
    const compIdx = medCompIdx[medIdx];
    const d = randomDateInRange();
    // Expiry dates: mix of near-expiry (1-3 months from Dec 2026) and long expiry (6-24 months)
    const expiryMonths = i % 15 === 0 ? 1 + rand(3) : 6 + rand(18);
    const expiryDate = new Date(endDate.getTime() + expiryMonths * 30 * 86400000);
    const inward = 200 + rand(800);
    const avail = 50 + rand(inward - 50);
    batches[i] = {
      _id: new mongoose.Types.ObjectId(),
      medicine: m._id,
      batchNumber: `STB-${pad(i + 1, 6)}`,
      expiryDate,
      costPriceBox: m.pricing.costPerBox,
      tpPriceBox: m.pricing.tpPerBox,
      mrpPriceBox: m.pricing.mrpPerBox,
      totalBoxesAvailable: avail,
      totalBoxesInward: inward,
      supplierCompany: companies[compIdx]._id,
      warehouseRack: m.storageLocation,
      isDamaged: false,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };
  }
  await insertInBatches(BatchStock, batches, 'BatchStock');

  // 5. Generate 10,000 PurchaseBills + LedgerEntries
  console.log(`[StressSeed] Generating ${CONFIG.PURCHASE_BILLS.toLocaleString()} purchase bills...`);
  const purchaseBills = new Array(CONFIG.PURCHASE_BILLS);
  const ledgerDocs = [];

  for (let i = 0; i < CONFIG.PURCHASE_BILLS; i++) {
    const d = randomDateInRange();
    const compIdx = rand(CONFIG.COMPANIES);
    const itemCount = 2 + rand(3); // 2 to 4 items
    const items = [];
    let grossAmount = 0;
    let totalDiscountAmount = 0;
    let netAmount = 0;

    for (let j = 0; j < itemCount; j++) {
      const medIdx = rand(CONFIG.MEDICINES);
      const m = medicines[medIdx];
      const b = batches[medIdx];
      const boxes = 10 + rand(50);
      const discPct = rand(6);
      const lineGross = round2(boxes * m.pricing.costPerBox);
      const lineDisc = round2(lineGross * (discPct / 100));
      const lineTotal = round2(lineGross - lineDisc);
      grossAmount += lineGross;
      totalDiscountAmount += lineDisc;
      netAmount += lineTotal;
      items.push({
        medicine: m._id,
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        packagingBought: { cartons: Math.floor(boxes / 10), boxes: boxes % 10 },
        totalBoxes: boxes,
        bonusBoxes: boxes >= 20 ? 1 : 0,
        costPriceBox: m.pricing.costPerBox,
        tpPriceBox: m.pricing.tpPerBox,
        mrpPriceBox: m.pricing.mrpPerBox,
        tradeDiscountPercent: discPct,
        cashDiscountPercent: 0,
        lineTotal,
      });
    }

    grossAmount = round2(grossAmount);
    totalDiscountAmount = round2(totalDiscountAmount);
    netAmount = round2(netAmount);
    const paymentMode = pick(['cash', 'credit', 'bank_transfer', 'cheque']);
    const paidAmount = paymentMode === 'cash' ? netAmount : (rand(2) === 0 ? round2(netAmount * 0.5) : 0);
    const billNumber = `ST-PB-${pad(i + 1, 6)}`;

    purchaseBills[i] = {
      _id: new mongoose.Types.ObjectId(),
      billNumber,
      company: companies[compIdx]._id,
      billDate: d,
      receivedDate: d,
      items,
      grossAmount,
      totalDiscountAmount,
      netAmount,
      paidAmount,
      paymentMode,
      notes: 'Stress test purchase bill',
      receivedBy: actorId,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };

    const delta = round2(-(netAmount - paidAmount));
    companyBalances[compIdx] = round2(companyBalances[compIdx] + delta);
    ledgerDocs.push({
      _id: new mongoose.Types.ObjectId(),
      partyType: 'company',
      company: companies[compIdx]._id,
      date: d,
      transactionType: TRANSACTION_TYPES.PURCHASE,
      referenceNo: billNumber,
      debit: paidAmount,
      credit: netAmount,
      balanceAfter: companyBalances[compIdx],
      paymentMethod: paymentMode,
      description: `Purchase Bill ${billNumber}`,
      recordedBy: actorId,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    });
  }
  await insertInBatches(PurchaseBill, purchaseBills, 'PurchaseBill');

  // 6. Generate 40,000 SalesBills + LedgerEntries (streamed in chunks to keep memory low)
  console.log(`[StressSeed] Generating & inserting ${CONFIG.SALES_BILLS.toLocaleString()} sales invoices...`);
  let salesChunk = [];
  for (let i = 0; i < CONFIG.SALES_BILLS; i++) {
    const d = randomDateInRange();
    const custIdx = rand(CONFIG.CUSTOMERS);
    const itemCount = 2 + rand(4); // 2 to 5 items
    const items = [];
    let grossAmount = 0;
    let totalDiscountAmount = 0;
    let netAmount = 0;
    let totalCost = 0;

    for (let j = 0; j < itemCount; j++) {
      const medIdx = rand(CONFIG.MEDICINES);
      const m = medicines[medIdx];
      const b = batches[medIdx];
      const qty = 2 + rand(15);
      const bonus = qty >= 12 && rand(3) === 0 ? 1 : 0;
      const discPct = rand(5);
      const lineGross = round2(qty * m.pricing.tpPerBox);
      const lineDisc = round2(lineGross * (discPct / 100));
      const lineTotal = round2(lineGross - lineDisc);
      const lineCost = round2((qty + bonus) * m.pricing.costPerBox);

      grossAmount += lineGross;
      totalDiscountAmount += lineDisc;
      netAmount += lineTotal;
      totalCost += lineCost;

      items.push({
        medicine: m._id,
        batchStock: b._id,
        medicineName: m.brandName,
        medicineStrength: m.strength,
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        quantityBoxes: qty,
        bonusBoxes: bonus,
        unitCostBox: m.pricing.costPerBox,
        tpPriceBox: m.pricing.tpPerBox,
        mrpPriceBox: m.pricing.mrpPerBox,
        discountPercent: discPct,
        lineTotal,
      });
    }

    grossAmount = round2(grossAmount);
    totalDiscountAmount = round2(totalDiscountAmount);
    netAmount = round2(netAmount);
    const totalProfit = round2(netAmount - totalCost);
    const paymentMode = pick(PAYMENT_MODES_LIST);
    const paidAmount = paymentMode === 'cash' ? netAmount : (rand(3) === 0 ? round2(netAmount * 0.4) : 0);
    const creditAmount = round2(netAmount - paidAmount);
    const invoiceNumber = `ST-INV-${pad(i + 1, 6)}`;

    salesChunk.push({
      _id: new mongoose.Types.ObjectId(),
      invoiceNumber,
      customer: customers[custIdx]._id,
      biller: actorId,
      invoiceDate: d,
      items,
      grossAmount,
      totalDiscountAmount,
      netAmount,
      paymentMode,
      paidAmount,
      creditAmount,
      deliveryStatus: pick(DELIVERY_STATUS_LIST),
      totalProfit,
      revision: 0,
      notes: 'Stress test invoice',
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    });

    customerBalances[custIdx] = round2(customerBalances[custIdx] + creditAmount);
    ledgerDocs.push({
      _id: new mongoose.Types.ObjectId(),
      partyType: 'customer',
      customer: customers[custIdx]._id,
      date: d,
      transactionType: TRANSACTION_TYPES.SALE,
      referenceNo: invoiceNumber,
      debit: netAmount,
      credit: paidAmount,
      balanceAfter: customerBalances[custIdx],
      paymentMethod: paymentMode,
      description: `Sales Invoice ${invoiceNumber}`,
      recordedBy: actorId,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    });

    if (salesChunk.length >= CONFIG.BATCH_SIZE) {
      await SalesBill.collection.insertMany(salesChunk, { ordered: false });
      salesChunk = [];
      process.stdout.write(`\r[SalesBill] Inserted ${(i + 1).toLocaleString()} / ${CONFIG.SALES_BILLS.toLocaleString()}`);
    }
  }
  if (salesChunk.length > 0) {
    await SalesBill.collection.insertMany(salesChunk, { ordered: false });
    process.stdout.write(`\r[SalesBill] Inserted ${CONFIG.SALES_BILLS.toLocaleString()} / ${CONFIG.SALES_BILLS.toLocaleString()}`);
  }
  console.log('');

  // 7. Add 10,000 Payment Ledger Entries
  console.log(`[StressSeed] Generating ${CONFIG.PAYMENTS.toLocaleString()} payment ledger entries...`);
  for (let i = 0; i < CONFIG.PAYMENTS; i++) {
    const d = randomDateInRange();
    const custIdx = rand(CONFIG.CUSTOMERS);
    const amount = 1000 + rand(15000);
    customerBalances[custIdx] = round2(customerBalances[custIdx] - amount);
    ledgerDocs.push({
      _id: new mongoose.Types.ObjectId(),
      partyType: 'customer',
      customer: customers[custIdx]._id,
      date: d,
      transactionType: TRANSACTION_TYPES.PAYMENT_IN,
      referenceNo: `ST-RCP-${pad(i + 1, 6)}`,
      debit: 0,
      credit: amount,
      balanceAfter: customerBalances[custIdx],
      paymentMethod: pick(['cash', 'online', 'cheque']),
      description: 'Stress test payment receipt',
      recordedBy: actorId,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    });
  }

  await insertInBatches(LedgerEntry, ledgerDocs, 'LedgerEntry');

  // 8. Update Customer & Company balances in bulk
  console.log('[StressSeed] Updating customer & company balances...');
  const custBulk = customers.map((c, idx) => ({
    updateOne: {
      filter: { _id: c._id },
      update: { $set: { currentBalance: customerBalances[idx] } },
    },
  }));
  for (let i = 0; i < custBulk.length; i += CONFIG.BATCH_SIZE) {
    await Customer.collection.bulkWrite(custBulk.slice(i, i + CONFIG.BATCH_SIZE), { ordered: false });
  }

  const compBulk = [];
  for (let idx = 0; idx < CONFIG.COMPANIES; idx++) {
    if (companyBalances[idx] !== 0) {
      compBulk.push({
        updateOne: {
          filter: { _id: companies[idx]._id },
          update: { $set: { currentBalance: companyBalances[idx] } },
        },
      });
    }
  }
  for (let i = 0; i < compBulk.length; i += CONFIG.BATCH_SIZE) {
    await Company.collection.bulkWrite(compBulk.slice(i, i + CONFIG.BATCH_SIZE), { ordered: false });
  }

  // 9. Generate 1,000 Expenses across 1.5 years
  console.log(`[StressSeed] Generating ${CONFIG.EXPENSES.toLocaleString()} expenses...`);
  const expenses = new Array(CONFIG.EXPENSES);
  for (let i = 0; i < CONFIG.EXPENSES; i++) {
    const d = randomDateInRange();
    const cat = pick(EXPENSE_CATS);
    expenses[i] = {
      _id: new mongoose.Types.ObjectId(),
      title: `Stress Expense ${cat} #${i + 1}`,
      category: cat,
      amount: 500 + rand(25000),
      paymentMode: pick(['cash', 'online', 'bank_transfer']),
      paidTo: `Vendor ${1 + (i % 50)}`,
      date: d,
      notes: 'Stress test 1.5y expense',
      recordedBy: actorId,
      createdAt: d,
      updatedAt: d,
      _stressTest: true,
    };
  }
  await insertInBatches(Expense, expenses, 'Expense');

  const elapsed = ((Date.now() - startWall) / 1000).toFixed(1);
  console.log('\n[StressSeed] ✅ Done in ' + elapsed + 's!');
  console.log('[StressSeed] Summary inserted:');
  console.log(`  Companies:      ${CONFIG.COMPANIES.toLocaleString()}`);
  console.log(`  Customers:      ${CONFIG.CUSTOMERS.toLocaleString()}`);
  console.log(`  Medicines:      ${CONFIG.MEDICINES.toLocaleString()}`);
  console.log(`  BatchStocks:    ${totalBatches.toLocaleString()}`);
  console.log(`  PurchaseBills:  ${CONFIG.PURCHASE_BILLS.toLocaleString()}`);
  console.log(`  SalesBills:     ${CONFIG.SALES_BILLS.toLocaleString()}`);
  console.log(`  LedgerEntries:  ${ledgerDocs.length.toLocaleString()}`);
  console.log(`  Expenses:       ${CONFIG.EXPENSES.toLocaleString()}`);
  console.log(`  Date span:      ${startDate.toISOString().slice(0, 10)} -> ${endDate.toISOString().slice(0, 10)} (~1.5 years)`);
  console.log('  Cleanup cmd:    npm run clean:stress (from backend/)');

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('[StressSeed] ❌ Failed:', err);
  process.exit(1);
});
