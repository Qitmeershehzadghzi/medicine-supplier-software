// Run from backend with Node 20+. Use a disposable copy of your database.
// node src/utils/simulateFullMonth.js                         (read-only preview)
// node src/utils/simulateFullMonth.js --apply --confirm-db=pharma_demo
// SIMULATION_MONGO_URI overrides MONGO_URI in backend/.env. Pause other writers.
// Applying replaces ALL transaction history, including audits, in one transaction.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { backendEnvPath } from '../config/envPath.js';
import { purchaseLineAmounts } from './billingValidation.js';
import { financialSummary } from './financialSummary.js';
import User from '../models/User.js';
import Company from '../models/Company.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import PurchaseBill from '../models/PurchaseBill.js';
import SalesBill from '../models/SalesBill.js';
import BatchStock from '../models/BatchStock.js';
import LedgerEntry from '../models/LedgerEntry.js';
import Expense from '../models/Expense.js';
import ReturnClaim from '../models/ReturnClaim.js';
import DeliverySheet from '../models/DeliverySheet.js';
import StockAdjustment from '../models/StockAdjustment.js';
import AuditEvent from '../models/AuditEvent.js';

const models = {
  PurchaseBill,
  SalesBill,
  BatchStock,
  LedgerEntry,
  Expense,
  ReturnClaim,
  DeliverySheet,
  StockAdjustment,
  AuditEvent,
};
const id = () => new mongoose.Types.ObjectId();
const key = (x) => String(x._id ?? x);
const sum = (rows, fn) => rows.reduce((total, row) => total + fn(row), 0);
const money = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');
// Day 31 = Dec 1. All event times are Karachi wall times, independent of host TZ.
const at = (day, hour, minute = 0) => new Date(Date.UTC(2026, 10, day, hour - 5, minute));
const tag = (d) => (d <= 30 ? '2611' + pad(d) : '2612' + pad(d - 30));
const cycles = [1, 10, 17, 24, 31, 38];
const methods = ['cash', 'bank_transfer', 'online', 'cheque'];
const same = (a, b, label) => assert.ok(Math.abs(a - b) < 0.0051, label + ' mismatch: ' + a + ' vs ' + b);

async function masters(session) {
  const read = (model, filter) => model.find(filter).sort({ _id: 1 }).session(session).lean();
  const owner =
    (await User.findOne({ isActive: true, workspaceRole: null }).sort({ _id: 1 }).session(session).lean()) ??
    (await User.findOne({ isActive: true, workspaceRole: 'operator' }).session(session).lean());
  assert(owner, 'An active owner or billing operator is required.');
  const companies = await read(Company, { isActive: { $ne: false } });
  const stores = await read(Customer, { isActive: { $ne: false } });
  const medicines = await read(Medicine, {
    isActive: { $ne: false },
    company: { $in: companies.map((c) => c._id) },
  });
  assert(
    companies.length >= 8 && stores.length >= 10 && medicines.length >= 24,
    'Expected at least 8 active companies, 10 stores and 24 linked active medicines.',
  );
  for (const c of companies)
    assert(
      medicines.some((m) => key(m.company) === key(c)),
      'No active medicine for ' + c.name,
    );
  for (const m of medicines) {
    const p = m.pricing,
      pack = m.packaging?.boxesPerCarton;
    assert(
      Number.isSafeInteger(pack) &&
        pack > 0 &&
        [p?.costPerBox, p?.tpPerBox, p?.mrpPerBox].every((n) => Number.isFinite(n) && n > 0) &&
        p.mrpPerBox >= p.tpPerBox,
      'Check carton size and prices for ' + m.brandName,
    );
  }
  return { actor: owner._id, companies, stores, medicines };
}

export function simulate({ actor, companies, stores, medicines }) {
  const data = Object.fromEntries(Object.keys(models).map((k) => [k, []]));
  const balances = new Map([...stores, ...companies].map((p) => [key(p), 0]));
  const stock = new Map(medicines.map((m) => [key(m), []]));
  const receipts = new Map(
    companies.map((c, i) => [key(c), [i < 3 ? 1 : 2 + ((i - 3) % 4), ...cycles.slice(1)]]),
  );
  const demand = new Map();
  const orders = [];
  let seed = 20261101;
  function rand(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  function add(type, date, row) {
    const doc = { _id: id(), createdAt: date, updatedAt: date, ...row };
    data[type].push(doc);
    return doc;
  }
  function audit(doc, entity, date, action = 'created') {
    add('AuditEvent', date, {
      actor,
      action,
      entity,
      entityId: key(doc),
      after: {
        simulation: 'NOV26',
        ref:
          doc.invoiceNumber ||
          doc.billNumber ||
          doc.sheetNumber ||
          doc.claimNumber ||
          doc.referenceNo ||
          doc.title ||
          doc.reason,
      },
    });
  }

  // Plan demand first so purchases cover each delivery cycle, including free boxes.
  // Size baskets using actual trade prices, never by changing catalog prices.
  for (let day = 1; day <= 42; day++) {
    const eligible = medicines.filter((m) => receipts.get(key(m.company))[0] <= day);
    const count = day <= 30 ? 8 + (day % 3) : 5 + (day % 3);
    for (let j = 0; j < count; j++) {
      let budget = 21000 + rand(9801);
      const pool = [...eligible],
        items = [];
      const size = Math.min(pool.length, 3 + rand(4));
      for (let i = 0; i < size; i++) {
        const [m] = pool.splice(rand(pool.length), 1);
        const rate = m.pricing.tpPerBox;
        const discountPercent = rand(4);
        const price = rate * (1 - discountPercent / 100);
        const boxes = Math.max(1, Math.round(budget / (size - i) / price));
        const bonus = boxes >= 12 && rand(4) === 0 ? Math.floor(boxes / 12) : 0;
        budget -= boxes * price;
        const k =
          key(m) +
          '/' +
          receipts
            .get(key(m.company))
            .filter((d) => d <= day)
            .at(-1);
        demand.set(k, (demand.get(k) || 0) + boxes + bonus);
        items.push({ m, boxes, bonus, discountPercent });
        if (budget <= 0) break;
      }
      orders.push({ day, j, items, store: stores[(day * 3 + j) % stores.length] });
    }
  }

  function post(date, party, transactionType, referenceNo, debit, credit, paymentMethod) {
    const customer = stores.includes(party);
    const partyType = customer ? 'customer' : 'company';
    const balanceAfter = money(balances.get(key(party)) + (customer ? 1 : -1) * (debit - credit));
    assert(balanceAfter >= 0, 'Overpayment for ' + referenceNo);
    balances.set(key(party), balanceAfter);
    const entry = add('LedgerEntry', date, {
      partyType,
      [partyType]: party._id,
      date,
      transactionType,
      referenceNo,
      debit,
      credit,
      balanceAfter,
      paymentMethod,
      recordedBy: actor,
      description: 'Demo ' + transactionType.replaceAll('_', ' ') + ' ' + referenceNo,
      ...(paymentMethod === 'cheque'
        ? { chequeNumber: 'CH-' + data.LedgerEntry.length, chequeDate: date }
        : {}),
    });
    if (customer && ['payment_in', 'sales_return'].includes(transactionType)) {
      let left = credit;
      for (const b of data.SalesBill) {
        if (key(b.customer) !== key(party) || !b.creditAmount) continue;
        const applied = Math.min(left, b.creditAmount);
        b.creditAmount = money(b.creditAmount - applied);
        b.updatedAt = date;
        left = money(left - applied);
        if (!left) break;
      }
      same(left, 0, 'FIFO settlement');
    }
    if (transactionType.startsWith('payment_')) audit(entry, 'payment', date);
  }

  function buy(day, c, index) {
    const date = at(day, 7, index),
      billNumber = 'PO-' + tag(day) + '-' + pad(index + 1);
    const purchaseBillId = id(),
      items = [];
    let gross = 0;
    for (const m of medicines.filter((m) => key(m.company) === key(c))) {
      const i = medicines.indexOf(m),
        p = m.pricing,
        pack = m.packaging.boxesPerCarton;
      const need = demand.get(key(m) + '/' + day) || 0;
      const near = day === 38 && i < 2;
      const totalBoxes = Math.max(pack, need + 5 + rand(6));
      const bonusBoxes = Math.floor(totalBoxes / (rand(2) ? 15 : 20));
      const tradeDiscountPercent = Math.min(25, Math.max(3, p.defaultTradeDiscount || 5));
      const cashDiscountPercent = index % 2 ? 0 : 1.5;
      const value = purchaseLineAmounts(
        totalBoxes,
        bonusBoxes,
        p.costPerBox,
        tradeDiscountPercent,
        cashDiscountPercent,
      );
      const batchNumber = 'BX' + tag(day) + '-' + pad(i + 1);
      const expiryDate = near ? at(42 + 36 + 16 * i, 23, 59) : at(220 + rand(540), 23, 59);
      const common = {
        medicine: m._id,
        batchNumber,
        expiryDate,
        tpPriceBox: p.tpPerBox,
        mrpPriceBox: p.mrpPerBox,
      };
      items.push({
        ...common,
        packagingBought: { cartons: Math.floor(totalBoxes / pack), boxes: totalBoxes % pack },
        totalBoxes,
        bonusBoxes,
        costPriceBox: p.costPerBox,
        tradeDiscountPercent,
        cashDiscountPercent,
        lineTotal: value.net,
      });
      gross += value.gross;
      const qty = totalBoxes + bonusBoxes;
      const b = add('BatchStock', date, {
        ...common,
        costPriceBox: value.effectiveCost,
        totalBoxesAvailable: qty,
        totalBoxesInward: qty,
        isDamaged: false,
        warehouseRack: m.storageLocation || 'A-1',
        supplierCompany: c._id,
        purchaseBillId,
      });
      stock.get(key(m)).push(b);
    }
    const grossAmount = money(gross),
      netAmount = money(sum(items, (r) => r.lineTotal));
    const paidAmount = index % 2 ? 0 : money(netAmount * 0.35);
    const paymentMode = paidAmount ? 'bank_transfer' : 'credit';
    const bill = add('PurchaseBill', date, {
      _id: purchaseBillId,
      billNumber,
      company: c._id,
      billDate: date,
      receivedDate: date,
      items,
      grossAmount,
      totalDiscountAmount: money(grossAmount - netAmount),
      netAmount,
      paidAmount,
      paymentMode,
      receivedBy: actor,
    });
    post(date, c, 'purchase', billNumber, paidAmount, netAmount, paymentMode);
    audit(bill, 'purchase', date);
  }

  function sell({ day, j, store, items: request }) {
    const date = at(day, 9, j * 37),
      invoiceNumber = 'INV-' + tag(day) + '-' + pad(j + 1);
    const items = [];
    let gross = 0,
      cost = 0;
    for (const { m, boxes, bonus, discountPercent } of request) {
      let paidLeft = boxes,
        freeLeft = bonus;
      const lots = stock
        .get(key(m))
        .filter((b) => !b.isDamaged && b.expiryDate > date && b.totalBoxesAvailable > 0)
        .sort((a, b) => a.expiryDate - b.expiryDate || a.createdAt - b.createdAt);
      for (const b of lots) {
        const quantityBoxes = Math.min(paidLeft, b.totalBoxesAvailable);
        const bonusBoxes = Math.min(freeLeft, b.totalBoxesAvailable - quantityBoxes);
        const qty = quantityBoxes + bonusBoxes;
        b.totalBoxesAvailable -= qty;
        b.updatedAt = date;
        paidLeft -= quantityBoxes;
        freeLeft -= bonusBoxes;
        gross += quantityBoxes * b.tpPriceBox;
        cost += qty * b.costPriceBox;
        items.push({
          medicine: m._id,
          medicineName: m.brandName,
          medicineStrength: m.strength,
          batchStock: b._id,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate,
          quantityBoxes,
          bonusBoxes,
          unitCostBox: b.costPriceBox,
          tpPriceBox: b.tpPriceBox,
          mrpPriceBox: b.mrpPriceBox,
          discountPercent,
          lineTotal: money(quantityBoxes * b.tpPriceBox * (1 - discountPercent / 100)),
        });
        if (!paidLeft && !freeLeft) break;
      }
      assert(!paidLeft && !freeLeft, 'Insufficient FEFO stock for ' + m.brandName);
    }
    const grossAmount = money(gross),
      netAmount = money(sum(items, (l) => l.lineTotal));
    const paymentMode = [
      'credit',
      'cash',
      'online',
      'credit',
      'cheque',
      'cash',
      'credit',
      'credit',
      'cash',
      'credit',
    ][j];
    const paidAmount = paymentMode === 'credit' ? (j === 3 ? money(netAmount * 0.25) : 0) : netAmount;
    const bill = add('SalesBill', date, {
      invoiceNumber,
      invoiceDate: date,
      customer: store._id,
      biller: actor,
      items,
      grossAmount,
      totalDiscountAmount: money(grossAmount - netAmount),
      netAmount,
      paidAmount,
      paymentMode,
      creditAmount: money(netAmount - paidAmount),
      totalProfit: money(netAmount - cost),
      deliveryBoy: actor,
      deliveryStatus: day === 42 ? 'dispatched' : 'delivered',
    });
    post(date, store, 'sale', invoiceNumber, netAmount, paidAmount, paymentMode);
    audit(bill, 'sale', date);
    return bill;
  }

  function dispatch(day, bills) {
    const date = at(day, 15),
      active = day === 42;
    const invoices = bills.map((b, i) => {
      const s = stores.find((s) => key(s) === key(b.customer));
      return {
        salesBill: b._id,
        invoiceNumber: b.invoiceNumber,
        customer: s._id,
        storeName: s.storeName,
        address: s.address,
        phone: s.phone,
        billAmount: b.netAmount,
        cashToCollect: b.creditAmount,
        cashCollected: 0,
        status: active ? 'pending' : 'delivered',
        deliveryTime: active ? undefined : at(day, 15, 10 + i * 12),
      };
    });
    const sheet = add('DeliverySheet', date, {
      sheetNumber: 'DS-' + tag(day),
      date,
      deliveryBoy: actor,
      routeArea: 'Karachi mixed route',
      invoices,
      totalInvoicesCount: invoices.length,
      totalAmountToCollect: money(sum(invoices, (r) => r.cashToCollect)),
      totalAmountCollected: 0,
      status: active ? 'active' : 'completed',
      handedOverToAdmin: !active,
      updatedAt: active ? date : at(day, 17, 15),
    });
    audit(sheet, 'dispatch', date);
  }

  function claim(day, bill) {
    const date = at(day, 17, 30);
    const sales = !!bill;
    const line = sales ? bill.items.find((i) => i.quantityBoxes > 0) : null;
    const b = sales ? data.BatchStock.find((x) => key(x) === key(line.batchStock)) : largest();
    const party = sales
      ? stores.find((s) => key(s) === key(bill.customer))
      : companies.find((c) => key(c) === key(b.supplierCompany));
    const quantityBoxes = sales ? Math.min(2, line.quantityBoxes) : 3;
    const ratePerBox = sales
      ? money(line.tpPriceBox * (1 - line.discountPercent / 100))
      : money(b.costPriceBox);
    const totalAmount = money(ratePerBox * quantityBoxes);
    b.totalBoxesAvailable += sales ? quantityBoxes : -quantityBoxes;
    b.updatedAt = date;
    const returnType = sales ? 'sales_return' : 'purchase_return';
    const note = (sales ? 'CN-' : 'DN-') + tag(day);
    const doc = add('ReturnClaim', date, {
      returnType,
      claimDate: date,
      claimNumber: (sales ? 'SR-' : 'PR-') + tag(day),
      [sales ? 'customer' : 'company']: party._id,
      creditDebitNoteNo: note,
      status: 'approved',
      processedBy: actor,
      totalAmount,
      profitImpact: money((sales ? 1 : -1) * (quantityBoxes * b.costPriceBox - totalAmount)),
      items: [
        {
          medicine: b.medicine,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate,
          quantityBoxes,
          ratePerBox,
          lineTotal: totalAmount,
          unitCostBox: b.costPriceBox,
          reason: sales ? 'excess_stock' : 'wrong_supply',
        },
      ],
    });
    post(
      date,
      party,
      returnType,
      note,
      sales ? 0 : totalAmount,
      sales ? totalAmount : 0,
      sales ? 'credit_note' : 'debit_note',
    );
    audit(doc, 'return', date);
  }
  function largest() {
    return data.BatchStock.filter((b) => b.totalBoxesAvailable >= 4).sort(
      (a, b) => b.totalBoxesAvailable - a.totalBoxesAvailable,
    )[0];
  }
  function damage(day) {
    const b = largest(),
      date = at(day, 17, 45),
      boxes = day === 13 ? 1 : 2;
    b.totalBoxesAvailable -= boxes;
    b.updatedAt = date;
    audit(
      add('StockAdjustment', date, {
        medicine: b.medicine,
        batchStock: b._id,
        boxes,
        lossAmount: money(boxes * b.costPriceBox),
        reason: day === 13 ? 'Leakage in transit' : 'Crushed boxes',
        recordedBy: actor,
      }),
      'stock_adjustment',
      date,
    );
  }
  function expense(day, category, title, amount) {
    const date = at(day, 18, 30 + (data.Expense.length % 25));
    audit(
      add('Expense', date, {
        date,
        title,
        category,
        amount,
        recordedBy: actor,
        paymentMode: amount > 15000 ? 'bank_transfer' : 'cash',
      }),
      'expense',
      date,
    );
  }
  function payments(day, parties, incoming) {
    parties.forEach((party, i) => {
      const amount = money(
        balances.get(key(party)) * (incoming ? 0.75 + rand(21) / 100 : 0.55 + rand(26) / 100),
      );
      if (amount <= 0) return;
      const method = methods[(day + i) % 4];
      post(
        at(day, incoming ? 18 : 19, i),
        party,
        incoming ? 'payment_in' : 'payment_out',
        (incoming ? 'REC-' : 'PAY-') + tag(day) + '-' + pad(i + 1),
        incoming ? 0 : amount,
        incoming ? amount : 0,
        method,
      );
    });
  }

  // Capture balances and available stock before the next period mutates them.
  const reports = [];
  function close(day) {
    const opening = reports.at(-1);
    const from = at(opening ? 31 : 1, 0);
    const period = (rows) => rows.filter((r) => r.createdAt >= from);
    const bills = period(data.SalesBill),
      buys = period(data.PurchaseBill);
    const returns = period(data.ReturnClaim),
      losses = period(data.StockAdjustment);
    const fin = financialSummary(bills, returns, period(data.Expense), losses);
    const returned = (type) => returns.filter((r) => r.returnType === type);
    const inLines = buys.flatMap((r) => r.items),
      outLines = bills.flatMap((r) => r.items);
    const ledger = period(data.LedgerEntry);
    const paid = money(
      sum(
        ledger.filter((r) => ['payment_out', 'purchase'].includes(r.transactionType)),
        (r) => r.debit,
      ),
    );
    const moneyIn = money(
      sum(
        ledger.filter((r) => ['payment_in', 'sale'].includes(r.transactionType)),
        (r) => r.credit,
      ),
    );
    const moneyOut = money(paid + fin.operatingExpenses);
    const stats = {
      purchaseBills: buys.length,
      inwardBoxes: sum(inLines, (r) => r.totalBoxes + r.bonusBoxes),
      purchaseBonusBoxes: sum(inLines, (r) => r.bonusBoxes),
      purchaseValue: money(sum(buys, (b) => b.netAmount)),
      supplierReturnBoxes: sum(
        returned('purchase_return').flatMap((r) => r.items),
        (r) => r.quantityBoxes,
      ),
      supplierReturnValue: money(sum(returned('purchase_return'), (r) => r.totalAmount)),
      invoices: bills.length,
      billedBoxes: sum(outLines, (r) => r.quantityBoxes),
      freeBoxes: sum(outLines, (r) => r.bonusBoxes),
      outwardBoxes: sum(outLines, (r) => r.quantityBoxes + r.bonusBoxes),
      customerReturnBoxes: sum(
        returned('sales_return').flatMap((r) => r.items),
        (r) => r.quantityBoxes,
      ),
      damagedBoxes: sum(losses, (r) => r.boxes),
      openingBoxes: opening?.closingBoxes ?? 0,
      closingBoxes: sum(data.BatchStock, (b) => b.totalBoxesAvailable),
      openingInventory: opening?.inventoryValue ?? 0,
      inventoryValue: money(sum(data.BatchStock, (b) => b.totalBoxesAvailable * b.costPriceBox)),
      ...fin,
      grossProfitAfterReturns: money(fin.invoiceProfit + fin.returnProfitImpact),
      receivedAtSale: money(
        sum(
          ledger.filter((r) => r.transactionType === 'sale'),
          (r) => r.credit,
        ),
      ),
      storeRecoveries: money(
        sum(
          ledger.filter((r) => r.transactionType === 'payment_in'),
          (r) => r.credit,
        ),
      ),
      supplierDisbursements: paid,
      moneyIn,
      moneyOut,
      netCashMovement: money(moneyIn - moneyOut),
      openingReceivables: opening?.receivables ?? 0,
      receivables: money(sum(stores, (s) => balances.get(key(s)))),
      openingPayables: opening?.payables ?? 0,
      payables: money(sum(companies, (c) => balances.get(key(c)))),
    };
    const issued = new Map();
    for (const b of data.SalesBill)
      for (const i of b.items) {
        issued.set(i.batchNumber, (issued.get(i.batchNumber) || 0) + i.quantityBoxes + i.bonusBoxes);
      }
    for (const b of data.BatchStock) {
      const out = issued.get(b.batchNumber) || 0;
      const back = sum(
        data.ReturnClaim,
        (r) =>
          sum(
            r.items.filter((i) => i.batchNumber === b.batchNumber),
            (i) => i.quantityBoxes,
          ) * (r.returnType === 'sales_return' ? 1 : -1),
      );
      const broken = sum(
        data.StockAdjustment.filter((a) => key(a.batchStock) === key(b)),
        (a) => a.boxes,
      );
      same(b.totalBoxesInward - out + back - broken, b.totalBoxesAvailable, 'Batch ' + b.batchNumber);
    }
    same(
      stats.openingBoxes +
        stats.inwardBoxes -
        stats.outwardBoxes +
        stats.customerReturnBoxes -
        stats.supplierReturnBoxes -
        stats.damagedBoxes,
      stats.closingBoxes,
      'Physical inventory',
    );
    same(stats.openingReceivables + fin.netSales - moneyIn, stats.receivables, 'Store ledger');
    same(
      stats.openingPayables + stats.purchaseValue - stats.supplierReturnValue - paid,
      stats.payables,
      'Supplier ledger',
    );
    for (const s of stores)
      same(
        sum(
          data.SalesBill.filter((b) => key(b.customer) === key(s)),
          (b) => b.creditAmount,
        ),
        balances.get(key(s)),
        'Open invoices for ' + s.storeName,
      );
    // Effective costs can be fractional paisas. Each invoice profit is rounded once.
    const impliedProfit =
      fin.netSales -
      stats.openingInventory -
      stats.purchaseValue +
      stats.supplierReturnValue +
      stats.inventoryValue -
      fin.operatingExpenses;
    stats.roundingDifference = money(fin.operatingProfit - impliedProfit);
    assert(
      Math.abs(stats.roundingDifference) <= (bills.length + returns.length + losses.length + 4) * 0.005,
      'Profit does not reconcile to inventory movement',
    );
    assert(
      data.BatchStock.every((b) => Number.isSafeInteger(b.totalBoxesAvailable) && b.totalBoxesAvailable >= 0),
    );
    if (day === 30) {
      assert(
        fin.netSales >= 6000000 && fin.netSales <= 8000000,
        'November net sales outside target: ' + fin.netSales + '. Check high unit prices.',
      );
      assert(
        fin.operatingProfit > 0,
        'November profit is ' + fin.operatingProfit + '. Check catalog margins before applying.',
      );
    }
    reports.push(stats);
  }
  for (let day = 1; day <= 42; day++) {
    companies.forEach((c, i) => {
      if (receipts.get(key(c)).includes(day)) buy(day, c, i);
    });
    const bills = orders.filter((o) => o.day === day).map(sell);
    dispatch(day, bills);
    if ([6, 14, 21, 28].includes(day)) claim(day, bills[0]);
    if ([11, 25].includes(day)) claim(day);
    if ([13, 26].includes(day)) damage(day);
    if (day % 4 === 0 || day === 30) payments(day, stores, true);
    if ([7, 14, 21, 30, 37, 41].includes(day)) payments(day, companies, false);
    if ([2, 32].includes(day)) expense(day, 'godown_warehouse', 'Warehouse rent', 42000);
    if (day % 7 === 0) expense(day, 'petrol_fuel', 'Weekly delivery fuel', 6200 + rand(1400));
    if (day === 20) expense(day, 'electricity_utility', 'Power and cold storage', 24900);
    if (day % 9 === 0) expense(day, 'packaging_cartons', 'Packing cartons and tape', 3500 + rand(1500));
    if (day === 16) expense(day, 'vehicle_maintenance', 'Van servicing', 12900);
    if (day % 3 === 0) expense(day, 'tea_refreshment', 'Staff refreshments', 450 + rand(250));
    if (day === 30) expense(day, 'staff_salary', 'November staff salaries', 175000);
    if (day === 30 || day === 42) close(day);
  }
  const alerts = data.BatchStock.filter(
    (b) => b.totalBoxesAvailable > 0 && b.expiryDate >= at(72, 0) && b.expiryDate <= at(102, 23),
  );
  assert.equal(alerts.length, 2, 'Expected two available near-expiry lots');
  return { data, reports, balances };
}

async function execute(session, apply) {
  const source = await masters(session);
  const { data, reports, balances } = simulate(source);
  // Validate even on preview. Set timestamps explicitly for historical reporting.
  const documents = {};
  for (const [name, Model] of Object.entries(models)) {
    documents[name] = data[name].map((row) => new Model(row));
    // These are schema checks only. All session-bound DB operations stay serial.
    for (let i = 0; i < documents[name].length; i += 100) {
      await Promise.all(documents[name].slice(i, i + 100).map((doc) => doc.validate()));
    }
  }
  if (apply) {
    for (const Model of Object.values(models)) await Model.deleteMany({}, { session });
    for (const [Model, parties] of [
      [Customer, source.stores],
      [Company, source.companies],
    ]) {
      await Model.updateMany({}, { $set: { currentBalance: 0 } }, { session, timestamps: false });
      await Model.bulkWrite(
        parties.map((p) => ({
          updateOne: {
            filter: { _id: p._id },
            update: { $set: { currentBalance: balances.get(key(p)) } },
            timestamps: false,
          },
        })),
        { session, timestamps: false },
      );
    }
    for (const [name, Model] of Object.entries(models)) {
      await Model.insertMany(documents[name], { session, ordered: true, timestamps: false });
      assert.equal(await Model.countDocuments({}).session(session), data[name].length, name + ' write count');
    }
  }
  return { reports, counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])) };
}

export async function runSimulation({ uri, apply = false, confirmDb } = {}) {
  assert(uri, 'Set SIMULATION_MONGO_URI or MONGO_URI with an explicit database name.');
  assert(mongoose.connection.readyState === 0, 'Run as a standalone process with no existing connection');
  try {
    await mongoose.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.name;
    assert(!['admin', 'config', 'local'].includes(db), 'Cannot use a system database');
    if (apply) {
      assert(
        confirmDb === db && (db !== 'test' || /\/test(?:\?|$)/.test(uri)),
        'Reset refused. Pass --confirm-db=' + db + ' only for a disposable database copy.',
      );
      const result = await mongoose.connection.transaction((session) => execute(session, true), {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      });
      return { db, ...result };
    }
    return { db, ...(await execute(null, false)) };
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  dotenv.config({ path: backendEnvPath, quiet: true });
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  try {
    assert(
      args.every((a) => a === '--apply' || a.startsWith('--confirm-db=')),
      'Use --apply --confirm-db=NAME or no flags for preview.',
    );
    const {
      db,
      counts,
      reports: [nov, dec],
    } = await runSimulation({
      uri: process.env.SIMULATION_MONGO_URI || process.env.MONGO_URI,
      apply,
      confirmDb: args.find((a) => a.startsWith('--confirm-db='))?.slice(13),
    });
    console.log(apply ? 'COMMITTED — simulation database' : 'PREVIEW ONLY — no writes', db);
    console.table(counts);
    console.log('PKR / whole boxes • Pakistan time • Dec opens with Nov closing balances');
    console.table(
      Object.fromEntries(
        Object.keys(nov).map((k) => [
          k,
          {
            'Nov 1–30': nov[k].toLocaleString('en-US', { maximumFractionDigits: 2 }),
            'Dec 1–12': dec[k].toLocaleString('en-US', { maximumFractionDigits: 2 }),
          },
        ]),
      ),
    );
    if (apply) console.log('Refresh any application caches before viewing the simulated records.');
  } catch (error) {
    console.error('Simulation failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted]'));
    process.exitCode = 1;
  }
}
