import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDb,disconnectTestDb } from '../helpers/db.js';
import {request} from '../helpers/api.js';
import {toDateFilter} from '../../src/utils/reportRange.js';

test('Pakistan calendar includes the complete last day and rejects invalid dates',()=>{
  const f=toDateFilter('2028-02-29','2028-02-29');
  assert.equal(f.$gte.toISOString(),'2028-02-28T19:00:00.000Z');
  assert.equal(f.$lt.toISOString(),'2028-02-29T19:00:00.000Z');
  assert.throws(()=>toDateFilter('2026-02-29'));
  assert.throws(()=>toDateFilter('2026-12-02','2026-12-01'));
});

test('store report, profit, credits, cash pages and dates agree',{skip:!process.env.TEST_MONGO_URI},async()=>{
  await connectTestDb('pharma_test_period');
  after(disconnectTestDb);
  Object.assign(process.env,{OWNER_EMAIL:'period@example.test',OWNER_USERNAME:'period',OWNER_PASSWORD:'period-test-password',JWT_SECRET:'local-test-only-2026-december-report-key'});
  const login=await request('POST','/api/auth/login',{body:{username:'period',password:process.env.OWNER_PASSWORD}});
  const token=login.body.data.token;
  const get=async path=>{
    const res=await request('GET','/api/'+path,{token});
    assert.equal(res.status,200,JSON.stringify(res.body).slice(0,220));
    return res.body;
  };
  const id=()=>new mongoose.Types.ObjectId();
  const customer=id(), date=new Date('2026-12-01T18:59:59.999Z');
  const rows=Array.from({length:55},(_,i)=>({customer,invoiceDate:date,invoiceNumber:'TEST'+i,totalProfit:10,netAmount:100}));
  rows[0].cancelledAt=date;
  rows[1].customer=id();
  rows[2].invoiceDate=new Date(+date+1);
  await mongoose.model('SalesBill').collection.insertMany(rows);
  await mongoose.model('ReturnClaim').collection.insertOne({customer,claimNumber:'SR',claimDate:date,returnType:'sales_return',totalAmount:15,status:'approved',profitImpact:-5});
  const range='startDate=2026-12-01&endDate=2026-12-01';
  const report=await get('sales?view=register&totals=1&page=1&customerId='+customer+'&'+range);
  assert.equal(report.data.length,50);
  assert.equal(report.hasMore,true);
  assert.deepEqual(report.totals,{count:52,billed:5200,returned:15,net:5185});
  await mongoose.model('Expense').create({title:'Transport',amount:12,date});
  await mongoose.model('LedgerEntry').collection.insertMany(rows.map((r,i)=>({customer,date,transactionType:'payment_in',credit:1,referenceNo:String(i)})));
  const money=await get('reports/monthly-activity?page=1&'+range);
  assert.equal(money.data.entries.length,25);
  assert.equal(money.data.count,56);
  assert.deepEqual(money.data.totals,{moneyIn:55,moneyOut:12,net:43});
  const totals=await get('reports/daily-sales?view=summary&'+range);
  assert.equal(totals.data.summary.financials.operatingProfit,513);
  assert.equal(totals.data.bills,undefined);
});
