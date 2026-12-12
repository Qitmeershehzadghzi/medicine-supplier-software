import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Company from '../models/Company.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import PurchaseBill from '../models/PurchaseBill.js';
import SalesBill from '../models/SalesBill.js';
import LedgerEntry from '../models/LedgerEntry.js';
import Expense from '../models/Expense.js';
import ReturnClaim from '../models/ReturnClaim.js';
import DeliverySheet from '../models/DeliverySheet.js';
import StockAdjustment from '../models/StockAdjustment.js';
import AuditEvent from '../models/AuditEvent.js';
import { addInwardStock, deductSalesStock } from '../services/stockService.js';
import { allocateBatchesFEFO } from '../services/fefoEngine.js';
import { postCustomerTransaction, postCompanyTransaction } from '../services/ledgerService.js';
import { purchaseLineAmounts } from './billingValidation.js';
const roundCurrency = value => Math.round(value * 100) / 100;
import { PAYMENT_MODES, DELIVERY_STATUSES, TRANSACTION_TYPES, RETURN_TYPES } from '../config/constants.js';

dotenv.config();

// Deterministic PRNG so the simulation is reproducible and realistic
let seed = 20261130;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}
function pkDate(year, month, day, hour = 11, minute = 0) {
  // Pakistan Standard Time is UTC+5
  return new Date(Date.UTC(year, month - 1, day, hour - 5, minute, randInt(0, 59)));
}

let docSeq = 1000;
function nextDoc(prefix) {
  docSeq += 1;
  return `${prefix}-26-${String(docSeq).padStart(4, '0')}`;
}

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not configured in backend/.env');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB:', mongoose.connection.name);

  const owner = await User.findOne({ isActive: true }).sort({ createdAt: 1 });
  if (!owner) throw new Error('No active user found. Sign in once first.');

  const companies = await Company.find({ isActive: true }).sort({ name: 1 });
  const customers = await Customer.find({ isActive: true }).sort({ storeName: 1 });
  const medicines = await Medicine.find({ isActive: true }).sort({ brandName: 1 });

  if (!companies.length || !customers.length || !medicines.length) {
    throw new Error('Master data (companies, customers, medicines) is missing.');
  }

  console.log(`Loaded ${companies.length} companies, ${customers.length} stores, ${medicines.length} medicines.`);

  // 1. Reset transactional collections & party balances while preserving master data & settings
  await Promise.all([
    PurchaseBill.deleteMany({}),
    SalesBill.deleteMany({}),
    BatchStock.deleteMany({}),
    LedgerEntry.deleteMany({}),
    Expense.deleteMany({}),
    ReturnClaim.deleteMany({}),
    DeliverySheet.deleteMany({}),
    StockAdjustment.deleteMany({}),
    AuditEvent.deleteMany({}),
    Customer.updateMany({}, { $set: { currentBalance: 0 } }),
    Company.updateMany({}, { $set: { currentBalance: 0 } })
  ]);
  console.log('Cleared previous test transactions & reset party balances.');

  const medsByCompany = new Map();
  for (const med of medicines) {
    const key = String(med.company);
    if (!medsByCompany.has(key)) medsByCompany.set(key, []);
    medsByCompany.get(key).push(med);
  }

  // Helper: Create a PurchaseBill + inward BatchStock + Company LedgerEntry
  async function createPurchase({ company, date, itemsSpec, paymentMode = 'credit', paidRatio = 0, notes = '' }) {
    const billNumber = nextDoc('PUR');
    const items = [];
    let grossAmount = 0;
    let totalDiscountAmount = 0;
    let netAmount = 0;

    for (const spec of itemsSpec) {
      const med = spec.medicine;
      const boxesPerCarton = med.packaging?.boxesPerCarton || 10;
      const totalBoxes = spec.cartons * boxesPerCarton;
      const bonusBoxes = spec.bonusBoxes || 0;
      const costPriceBox = med.pricing?.costPerBox || 100;
      const tpPriceBox = med.pricing?.tpPerBox || Math.round(costPriceBox * 1.12);
      const mrpPriceBox = med.pricing?.mrpPerBox || Math.round(tpPriceBox * 1.15);
      const tradeDisc = spec.tradeDiscountPercent ?? (med.pricing?.defaultTradeDiscount || 2);
      const cashDisc = spec.cashDiscountPercent ?? 0;

      const calc = purchaseLineAmounts(
        totalBoxes,
        bonusBoxes,
        costPriceBox,
        tradeDisc,
        cashDisc
      );

      grossAmount += calc.gross;
      totalDiscountAmount += calc.discount;
      netAmount += calc.net;

      items.push({
        medicine: med._id,
        batchNumber: spec.batchNumber,
        expiryDate: spec.expiryDate,
        packagingBought: { cartons: spec.cartons, boxes: 0 },
        totalBoxes,
        bonusBoxes,
        costPriceBox: calc.effectiveCost,
        tpPriceBox,
        mrpPriceBox,
        tradeDiscountPercent: tradeDisc,
        cashDiscountPercent: cashDisc,
        lineTotal: calc.net
      });
    }

    grossAmount = roundCurrency(grossAmount);
    totalDiscountAmount = roundCurrency(totalDiscountAmount);
    netAmount = roundCurrency(netAmount);
    const paidAmount = paymentMode === 'cash'
      ? netAmount
      : roundCurrency(netAmount * paidRatio);

    const [bill] = await PurchaseBill.create([{
      billNumber,
      company: company._id,
      billDate: date,
      receivedDate: date,
      items,
      grossAmount,
      totalDiscountAmount,
      netAmount,
      paidAmount,
      paymentMode,
      notes,
      receivedBy: owner._id,
      createdAt: date,
      updatedAt: date
    }]);

    for (const item of items) {
      await addInwardStock({
        medicineId: item.medicine,
        batchNumber: item.batchNumber,
        expiryDate: item.expiryDate,
        costPriceBox: item.costPriceBox,
        tpPriceBox: item.tpPriceBox,
        mrpPriceBox: item.mrpPriceBox,
        totalBoxes: item.totalBoxes + item.bonusBoxes,
        supplierCompanyId: company._id,
        purchaseBillId: bill._id,
        warehouseRack: 'A-1'
      });
    }

    await postCompanyTransaction({
      companyId: company._id,
      transactionType: TRANSACTION_TYPES.PURCHASE,
      referenceNo: billNumber,
      debit: paymentMode === 'cash' ? netAmount : paidAmount,
      credit: netAmount,
      paymentMethod: paymentMode,
      description: `Inward Purchase Bill #${billNumber} (${items.length} items)`,
      recordedBy: owner._id,
      date
    });

    return bill;
  }

  // Helper: Create a SalesBill + FEFO deduct + Customer LedgerEntry
  async function createSale({ customer, date, medSelections, paymentMode, paidRatio = 0, deliveryStatus = DELIVERY_STATUSES.DELIVERED }) {
    const invoiceNumber = nextDoc('INV');
    const processedItems = [];
    let grossAmount = 0;
    let totalDiscountAmount = 0;
    let netAmount = 0;
    let totalProfit = 0;

    for (const sel of medSelections) {
      const med = sel.medicine;
      const qty = sel.quantityBoxes;
      const bonus = sel.bonusBoxes || 0;
      const totalOut = qty + bonus;

      let allocations;
      try {
        allocations = await allocateBatchesFEFO(med._id, totalOut);
      } catch {
        continue; // Skip medicine if stock is exhausted for this random pick
      }

      let remPaid = qty;
      let remBonus = bonus;

      for (const alloc of allocations) {
        const takePaid = Math.min(remPaid, alloc.allocatedBoxes);
        remPaid -= takePaid;
        const takeBonus = Math.min(remBonus, alloc.allocatedBoxes - takePaid);
        remBonus -= takeBonus;

        await deductSalesStock(alloc.batchStockId, takePaid + takeBonus);

        const tp = med.pricing?.tpPerBox || alloc.tpPriceBox;
        const mrp = med.pricing?.mrpPerBox || alloc.mrpPriceBox;
        const discPct = sel.discountPercent ?? (med.pricing?.defaultTradeDiscount || 0);
        const lineGross = roundCurrency(takePaid * tp);
        const lineDisc = roundCurrency((lineGross * discPct) / 100);
        const lineNet = roundCurrency(lineGross - lineDisc);
        const lineCost = roundCurrency((takePaid + takeBonus) * alloc.costPriceBox);
        const lineProfit = roundCurrency(lineNet - lineCost);

        grossAmount += lineGross;
        totalDiscountAmount += lineDisc;
        netAmount += lineNet;
        totalProfit += lineProfit;

        processedItems.push({
          medicine: med._id,
          batchStock: alloc.batchStockId,
          medicineName: med.brandName,
          medicineStrength: med.strength || '',
          batchNumber: alloc.batchNumber,
          expiryDate: alloc.expiryDate,
          quantityBoxes: takePaid,
          bonusBoxes: takeBonus,
          unitCostBox: alloc.costPriceBox,
          tpPriceBox: tp,
          mrpPriceBox: mrp,
          discountPercent: discPct,
          lineTotal: lineNet
        });
      }
    }

    if (!processedItems.length || netAmount <= 0) return null;

    grossAmount = roundCurrency(grossAmount);
    totalDiscountAmount = roundCurrency(totalDiscountAmount);
    netAmount = roundCurrency(netAmount);
    totalProfit = roundCurrency(totalProfit);

    const paidAmount = paymentMode === PAYMENT_MODES.CASH || paymentMode === PAYMENT_MODES.ONLINE
      ? netAmount
      : roundCurrency(netAmount * paidRatio);
    const creditAmount = roundCurrency(netAmount - paidAmount);

    const [salesBill] = await SalesBill.create([{
      invoiceNumber,
      customer: customer._id,
      biller: owner._id,
      invoiceDate: date,
      items: processedItems,
      grossAmount,
      totalDiscountAmount,
      netAmount,
      paymentMode,
      paidAmount,
      creditAmount,
      deliveryStatus,
      totalProfit,
      createdAt: date,
      updatedAt: date
    }]);

    await postCustomerTransaction({
      customerId: customer._id,
      transactionType: TRANSACTION_TYPES.SALE,
      referenceNo: invoiceNumber,
      debit: netAmount,
      credit: paidAmount,
      paymentMethod: paymentMode,
      description: `Wholesale Sales Bill #${invoiceNumber} (${processedItems.length} items)`,
      recordedBy: owner._id,
      date
    });

    return salesBill;
  }

  // =========================================================================
  // PHASE 1: NOVEMBER 2026 (FULL 30-DAY CLOSED MONTH: 2026-11-01 to 2026-11-30)
  // =========================================================================
  console.log('\n--- Simulating November 2026 (Full 30-Day Month) ---');

  // 1A. Opening Stock Purchases (Nov 1 - Nov 3) from all 8 companies
  let batchCounter = 10;
  for (let i = 0; i < companies.length; i += 1) {
    const company = companies[i];
    const companyMeds = medsByCompany.get(String(company._id)) || [];
    if (!companyMeds.length) continue;

    const day = (i % 3) + 1; // Nov 1, 2, or 3
    const itemsSpec = companyMeds.map((med, idx) => {
      batchCounter += 1;
      // Make one batch near-expiry (Jan 2027) and one 31-90 days (Feb 2027) for realistic alerts
      let expiryDate = new Date(Date.UTC(2028, (i + idx) % 12, 28));
      if (i === 0 && idx === 2) expiryDate = new Date(Date.UTC(2027, 0, 5)); // ~24 days from Dec 12
      if (i === 1 && idx === 1) expiryDate = new Date(Date.UTC(2027, 1, 15)); // ~65 days from Dec 12

      return {
        medicine: med,
        cartons: randInt(25, 45),
        bonusBoxes: rand() > 0.5 ? 5 : 0,
        batchNumber: `${company.name.slice(0, 3).toUpperCase()}-N${batchCounter}`,
        expiryDate,
        tradeDiscountPercent: 3,
        cashDiscountPercent: i % 2 === 0 ? 1 : 0
      };
    });

    await createPurchase({
      company,
      date: pkDate(2026, 11, day, 10 + (i % 4), 15),
      itemsSpec,
      paymentMode: i % 3 === 0 ? 'bank_transfer' : 'credit',
      paidRatio: i % 3 === 0 ? 0.5 : 0,
      notes: 'November opening stock inward'
    });
  }

  // 1B. Daily Sales Invoices across all 30 days of November 2026
  const novBills = [];
  for (let day = 1; day <= 30; day += 1) {
    const invoicesToday = day % 7 === 0 ? 2 : randInt(3, 4); // ~95 invoices in Nov
    for (let k = 0; k < invoicesToday; k += 1) {
      const customer = customers[(day * 3 + k) % customers.length];
      const itemCount = randInt(2, 4);
      const chosenMeds = [];
      const usedIds = new Set();
      for (let m = 0; m < itemCount; m += 1) {
        const med = pick(medicines);
        if (usedIds.has(String(med._id))) continue;
        usedIds.add(String(med._id));
        chosenMeds.push({
          medicine: med,
          quantityBoxes: randInt(15, 38),
          bonusBoxes: rand() > 0.7 ? 1 : 0,
          discountPercent: pick([0, 2, 3, 5])
        });
      }

      const modeRoll = rand();
      const paymentMode = modeRoll < 0.35
        ? PAYMENT_MODES.CASH
        : modeRoll < 0.5
          ? PAYMENT_MODES.ONLINE
          : modeRoll < 0.6
            ? PAYMENT_MODES.CHEQUE
            : PAYMENT_MODES.CREDIT;
      const paidRatio = paymentMode === PAYMENT_MODES.CREDIT
        ? (rand() > 0.65 ? 0.3 : 0)
        : paymentMode === PAYMENT_MODES.CHEQUE
          ? 1
          : 1;

      const bill = await createSale({
        customer,
        date: pkDate(2026, 11, day, 10 + k * 2, randInt(5, 50)),
        medSelections: chosenMeds,
        paymentMode,
        paidRatio,
        deliveryStatus: DELIVERY_STATUSES.DELIVERED
      });
      if (bill) novBills.push(bill);
    }

    // Mid-month replenishment purchases (Nov 15 - Nov 17)
    if (day >= 15 && day <= 17) {
      const compSubset = companies.slice((day - 15) * 2, (day - 15) * 2 + 2);
      for (const company of compSubset) {
        const companyMeds = medsByCompany.get(String(company._id)) || [];
        if (!companyMeds.length) continue;
        const itemsSpec = companyMeds.slice(0, 2).map((med) => {
          batchCounter += 1;
          return {
            medicine: med,
            cartons: randInt(15, 25),
            bonusBoxes: 4,
            batchNumber: `${company.name.slice(0, 3).toUpperCase()}-M${batchCounter}`,
            expiryDate: new Date(Date.UTC(2028, 8, 30)),
            tradeDiscountPercent: 3,
            cashDiscountPercent: 1
          };
        });
        await createPurchase({
          company,
          date: pkDate(2026, 11, day, 14, 30),
          itemsSpec,
          paymentMode: 'credit',
          paidRatio: 0,
          notes: 'Mid-November replenishment'
        });
      }
    }

    // Weekly customer collections (Nov 8, 15, 22, 29, 30)
    if ([8, 15, 22, 29, 30].includes(day)) {
      const activeCustomers = await Customer.find({ currentBalance: { $gt: 5000 } });
      for (const cust of activeCustomers) {
        if (day !== 30 && rand() < 0.35) continue;
        const collectPct = day === 30 ? randInt(55, 80) / 100 : randInt(35, 65) / 100;
        const amount = roundCurrency(cust.currentBalance * collectPct);
        if (amount <= 0) continue;
        const method = pick(['cash', 'bank_transfer', 'online', 'cheque']);
        await postCustomerTransaction({
          customerId: cust._id,
          transactionType: TRANSACTION_TYPES.PAYMENT_IN,
          referenceNo: nextDoc('RCP'),
          debit: 0,
          credit: amount,
          paymentMethod: method,
          description: `Store recovery (${method.replace('_', ' ')}) - ${cust.storeName}`,
          recordedBy: owner._id,
          date: pkDate(2026, 11, day, 17, randInt(10, 50))
        });
      }
    }

    // Supplier payments (Nov 12, 22, 30)
    if ([12, 22, 30].includes(day)) {
      const activeCompanies = await Company.find({ currentBalance: { $gt: 10000 } });
      for (const comp of activeCompanies) {
        if (day !== 30 && rand() < 0.4) continue;
        const payPct = day === 30 ? randInt(50, 75) / 100 : randInt(30, 50) / 100;
        const amount = roundCurrency(comp.currentBalance * payPct);
        if (amount <= 0) continue;
        const method = pick(['bank_transfer', 'cheque']);
        await postCompanyTransaction({
          companyId: comp._id,
          transactionType: TRANSACTION_TYPES.PAYMENT_OUT,
          referenceNo: nextDoc('PAY'),
          debit: amount,
          credit: 0,
          paymentMethod: method,
          description: `Supplier settlement to ${comp.name}`,
          recordedBy: owner._id,
          date: pkDate(2026, 11, day, 16, randInt(10, 50))
        });
      }
    }
  }

  // 1C. November Operating Expenses
  const novExpenses = [
    { day: 4, title: 'Delivery Van Petrol & Fuel (Week 1)', category: 'petrol_fuel', amount: 9400, paymentMode: 'cash', paidTo: 'PSO Fuel Station' },
    { day: 5, title: 'Warehouse & Office Rent (November)', category: 'office_rent', amount: 65000, paymentMode: 'bank_transfer', paidTo: 'Al-Rehman Estate' },
    { day: 7, title: 'Staff Tea & Refreshments', category: 'tea_refreshment', amount: 3600, paymentMode: 'cash', paidTo: 'Office Petty Cash' },
    { day: 9, title: 'Packing Cartons, Tape & Strapping', category: 'packaging_cartons', amount: 7800, paymentMode: 'cash', paidTo: 'Lahore Packaging Mart' },
    { day: 11, title: 'Delivery Van Petrol & Fuel (Week 2)', category: 'petrol_fuel', amount: 10200, paymentMode: 'cash', paidTo: 'Shell Station' },
    { day: 14, title: 'Staff Tea & Refreshments', category: 'tea_refreshment', amount: 4100, paymentMode: 'cash', paidTo: 'Office Petty Cash' },
    { day: 16, title: 'LESCO Electricity & Cold-Chain Utility Bill', category: 'electricity_utility', amount: 18400, paymentMode: 'online', paidTo: 'LESCO' },
    { day: 18, title: 'Delivery Van Petrol & Fuel (Week 3)', category: 'petrol_fuel', amount: 9800, paymentMode: 'cash', paidTo: 'PSO Fuel Station' },
    { day: 20, title: 'Delivery Van Oil Change & Brake Service', category: 'vehicle_maintenance', amount: 12500, paymentMode: 'cash', paidTo: 'Auto Care Workshop' },
    { day: 21, title: 'Staff Tea & Refreshments', category: 'tea_refreshment', amount: 3850, paymentMode: 'cash', paidTo: 'Office Petty Cash' },
    { day: 25, title: 'Delivery Van Petrol & Fuel (Week 4)', category: 'petrol_fuel', amount: 10600, paymentMode: 'cash', paidTo: 'Total Parco' },
    { day: 28, title: 'Godown Fumigation & Cold Storage Check', category: 'godown_warehouse', amount: 6500, paymentMode: 'cash', paidTo: 'CleanSafe Services' },
    { day: 30, title: 'November Month-End Staff Salaries (4 Staff)', category: 'staff_salary', amount: 145000, paymentMode: 'bank_transfer', paidTo: 'Distribution Staff' }
  ];

  for (const exp of novExpenses) {
    const d = pkDate(2026, 11, exp.day, 15, 0);
    await Expense.create({
      title: exp.title,
      category: exp.category,
      amount: exp.amount,
      paymentMode: exp.paymentMode,
      paidTo: exp.paidTo,
      date: d,
      recordedBy: owner._id,
      createdAt: d,
      updatedAt: d
    });
  }

  // 1D. November Return Claims (1 Sales Return + 1 Purchase Return)
  const sampleNovBill = novBills[Math.floor(novBills.length / 2)];
  if (sampleNovBill && sampleNovBill.items.length > 0) {
    const retItem = sampleNovBill.items[0];
    const retQty = Math.min(2, retItem.quantityBoxes || 1);
    const rate = roundCurrency(retItem.lineTotal / Math.max(1, retItem.quantityBoxes));
    const retAmount = roundCurrency(rate * retQty);
    const costImpact = roundCurrency(retQty * (retItem.unitCostBox || 0));
    const profitImpact = roundCurrency(-(retAmount - costImpact));
    const retDate = pkDate(2026, 11, 24, 13, 30);
    const claimNumber = nextDoc('RET');

    await ReturnClaim.create({
      claimNumber,
      returnType: RETURN_TYPES.SALES_RETURN,
      customer: sampleNovBill.customer,
      claimDate: retDate,
      items: [{
        medicine: retItem.medicine,
        batchNumber: retItem.batchNumber,
        expiryDate: retItem.expiryDate,
        quantityBoxes: retQty,
        ratePerBox: rate,
        lineTotal: retAmount,
        unitCostBox: retItem.unitCostBox || 0,
        reason: 'damaged'
      }],
      totalAmount: retAmount,
      profitImpact,
      creditDebitNoteNo: `CN-${claimNumber}`,
      status: 'approved',
      remarks: 'Damaged transit boxes credit note',
      processedBy: owner._id,
      createdAt: retDate,
      updatedAt: retDate
    });

    await postCustomerTransaction({
      customerId: sampleNovBill.customer,
      transactionType: TRANSACTION_TYPES.SALES_RETURN,
      referenceNo: claimNumber,
      debit: 0,
      credit: retAmount,
      paymentMethod: 'credit_note',
      description: `Customer Credit Note #${claimNumber}`,
      recordedBy: owner._id,
      date: retDate
    });
  }

  // 1E. Weekly Delivery Sheets for November
  for (let w = 0; w < 4; w += 1) {
    const slice = novBills.slice(w * 6, w * 6 + 6);
    if (!slice.length) continue;
    const sheetDate = pkDate(2026, 11, 6 + w * 7, 9, 30);
    const custMap = new Map(customers.map(c => [String(c._id), c]));
    const sheetInvoices = slice.map(b => {
      const c = custMap.get(String(b.customer));
      return {
        salesBill: b._id,
        invoiceNumber: b.invoiceNumber,
        customer: b.customer,
        storeName: c?.storeName || 'Medical Store',
        address: c?.address || 'Main Market',
        phone: c?.phone || '',
        billAmount: b.netAmount,
        cashToCollect: b.paymentMode === 'cash' ? b.netAmount : b.creditAmount,
        cashCollected: b.paymentMode === 'cash' ? b.netAmount : 0,
        status: DELIVERY_STATUSES.DELIVERED,
        deliveryTime: sheetDate
      };
    });
    const totalToCollect = roundCurrency(sheetInvoices.reduce((s, i) => s + i.cashToCollect, 0));
    const totalCollected = roundCurrency(sheetInvoices.reduce((s, i) => s + i.cashCollected, 0));

    await DeliverySheet.create({
      sheetNumber: nextDoc('DS'),
      date: sheetDate,
      deliveryBoy: owner._id,
      routeArea: 'Main City & Hospital Road',
      invoices: sheetInvoices,
      totalInvoicesCount: sheetInvoices.length,
      totalAmountToCollect: totalToCollect,
      totalAmountCollected: totalCollected,
      status: 'completed',
      handedOverToAdmin: true,
      notes: `November Week ${w + 1} completed route`
    });
  }

  console.log(`November 2026 complete: ${novBills.length} sales invoices generated.`);

  // =========================================================================
  // PHASE 2: DECEMBER 2026 (2026-12-01 to 2026-12-12 - UP TO TODAY)
  // =========================================================================
  console.log('\n--- Simulating December 2026 (Dec 1 to Dec 12) ---');

  // Early Dec replenishment from first 4 companies
  for (let i = 0; i < 4; i += 1) {
    const company = companies[i];
    const companyMeds = medsByCompany.get(String(company._id)) || [];
    if (!companyMeds.length) continue;
    const itemsSpec = companyMeds.map(med => {
      batchCounter += 1;
      return {
        medicine: med,
        cartons: randInt(15, 25),
        bonusBoxes: 3,
        batchNumber: `${company.name.slice(0, 3).toUpperCase()}-D${batchCounter}`,
        expiryDate: new Date(Date.UTC(2028, 10, 30)),
        tradeDiscountPercent: 3,
        cashDiscountPercent: 1
      };
    });
    await createPurchase({
      company,
      date: pkDate(2026, 12, 2 + i, 11, 0),
      itemsSpec,
      paymentMode: 'credit',
      paidRatio: 0,
      notes: 'December stock inward'
    });
  }

  const decBills = [];
  for (let day = 1; day <= 12; day += 1) {
    const invoicesToday = day === 12 ? 3 : randInt(2, 3);
    for (let k = 0; k < invoicesToday; k += 1) {
      const customer = customers[(day * 2 + k) % customers.length];
      const itemCount = randInt(2, 4);
      const chosenMeds = [];
      const usedIds = new Set();
      for (let m = 0; m < itemCount; m += 1) {
        const med = pick(medicines);
        if (usedIds.has(String(med._id))) continue;
        usedIds.add(String(med._id));
        chosenMeds.push({
          medicine: med,
          quantityBoxes: randInt(12, 30),
          bonusBoxes: rand() > 0.75 ? 1 : 0,
          discountPercent: pick([0, 2, 3])
        });
      }
      const paymentMode = k === 0 ? PAYMENT_MODES.CASH : k === 1 ? PAYMENT_MODES.CREDIT : PAYMENT_MODES.ONLINE;
      const bill = await createSale({
        customer,
        date: pkDate(2026, 12, day, 10 + k * 2, randInt(5, 40)),
        medSelections: chosenMeds,
        paymentMode,
        paidRatio: paymentMode === PAYMENT_MODES.CREDIT ? 0 : 1,
        deliveryStatus: day === 12 ? DELIVERY_STATUSES.DISPATCHED : DELIVERY_STATUSES.DELIVERED
      });
      if (bill) decBills.push(bill);
    }
  }

  // December collections & supplier payments
  const decCusts = await Customer.find({ currentBalance: { $gt: 5000 } }).limit(5);
  for (const cust of decCusts) {
    const amount = roundCurrency(cust.currentBalance * 0.4);
    await postCustomerTransaction({
      customerId: cust._id,
      transactionType: TRANSACTION_TYPES.PAYMENT_IN,
      referenceNo: nextDoc('RCP'),
      debit: 0,
      credit: amount,
      paymentMethod: 'cash',
      description: `December store collection - ${cust.storeName}`,
      recordedBy: owner._id,
      date: pkDate(2026, 12, 10, 16, 20)
    });
  }

  const decComps = await Company.find({ currentBalance: { $gt: 10000 } }).limit(3);
  for (const comp of decComps) {
    const amount = roundCurrency(comp.currentBalance * 0.35);
    await postCompanyTransaction({
      companyId: comp._id,
      transactionType: TRANSACTION_TYPES.PAYMENT_OUT,
      referenceNo: nextDoc('PAY'),
      debit: amount,
      credit: 0,
      paymentMethod: 'bank_transfer',
      description: `December supplier payment to ${comp.name}`,
      recordedBy: owner._id,
      date: pkDate(2026, 12, 11, 15, 0)
    });
  }

  // December expenses (including today Dec 12)
  const decExpenses = [
    { day: 5, title: 'Godown & Office Rent (December)', category: 'office_rent', amount: 65000, paymentMode: 'bank_transfer', paidTo: 'Al-Rehman Estate' },
    { day: 7, title: 'Delivery Van Petrol (Week 1)', category: 'petrol_fuel', amount: 9500, paymentMode: 'cash', paidTo: 'PSO Fuel Station' },
    { day: 12, title: 'Daily Van Fuel & Dispatch Tea', category: 'petrol_fuel', amount: 4200, paymentMode: 'cash', paidTo: 'Shell Station' }
  ];
  for (const exp of decExpenses) {
    const d = pkDate(2026, 12, exp.day, 12, 30);
    await Expense.create({
      title: exp.title,
      category: exp.category,
      amount: exp.amount,
      paymentMode: exp.paymentMode,
      paidTo: exp.paidTo,
      date: d,
      recordedBy: owner._id,
      createdAt: d,
      updatedAt: d
    });
  }

  // Print final reconciliation summary
  const [novSalesCount, decSalesCount, purchaseCount, ledgerCount, expenseCount] = await Promise.all([
    SalesBill.countDocuments({ invoiceDate: { $gte: pkDate(2026, 11, 1, 0, 0), $lt: pkDate(2026, 12, 1, 0, 0) } }),
    SalesBill.countDocuments({ invoiceDate: { $gte: pkDate(2026, 12, 1, 0, 0) } }),
    PurchaseBill.countDocuments(),
    LedgerEntry.countDocuments(),
    Expense.countDocuments()
  ]);

  console.log('\n=== SIMULATION SUMMARY ===');
  console.log(`November 2026 Invoices : ${novSalesCount}`);
  console.log(`December 2026 Invoices : ${decSalesCount}`);
  console.log(`Total Purchase Bills   : ${purchaseCount}`);
  console.log(`Total Ledger Entries   : ${ledgerCount}`);
  console.log(`Total Expenses         : ${expenseCount}`);
  console.log('Done!');

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Simulation failed:', err);
  process.exit(1);
});
