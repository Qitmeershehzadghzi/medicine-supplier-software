import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDb,disconnectTestDb } from '../helpers/db.js';
import { request } from '../helpers/api.js';
import { spawnSync } from 'node:child_process';

test('isolated performance and safety checks',{skip:!process.env.TEST_MONGO_URI},async t=>{
  await connectTestDb('pharma_test_optimization');
  after(disconnectTestDb);
  await Promise.all(Object.values(mongoose.models).map(model=>model.init()));
  Object.assign(process.env,{OWNER_EMAIL:'perf@example.test',OWNER_USERNAME:'test',OWNER_PASSWORD:'temporary performance test',JWT_SECRET:'performance-integration-check-private-test'});
  const login=await request('POST','/api/auth/login',{body:{username:'test',password:process.env.OWNER_PASSWORD}});
  const token=login.body.data.token;
  const get=async path=>{
    const r=await request('GET','/api/'+path,{token});
    assert.equal(r.status,200,JSON.stringify(r.body).slice(0,150));
    return r.body;
  };
  const id=()=>new mongoose.Types.ObjectId();
  const db=name=>mongoose.model(name).collection;
  const customer=id(),medicine=id(),company=id();
  const date=new Date('2028-02-29T18:59:59.999Z');
  const range='startDate=2028-02-29&endDate=2028-02-29';
  await db('Company').insertOne({_id:company,name:'Company',code:'T',currentBalance:0});
  await db('Customer').insertOne({_id:customer,storeName:'Shop',currentBalance:0,isActive:true,phone:'009',address:'Road',routeArea:'A'});
  await db('Medicine').insertOne({_id:medicine,brandName:'Special',company,isActive:true,pricing:{tpPerBox:100,mrpPerBox:120,costPerBox:80}});
  await db('BatchStock').insertMany([0,1,2].map(i=>({medicine,batchNumber:'PERF'+i,expiryDate:new Date(+date+i+10*365*86400000),
    isDamaged:i===0,totalBoxesAvailable:5,totalBoxesInward:5,tpPriceBox:100,mrpPriceBox:120,costPriceBox:80})));
  await t.test('duplicate lines consume FEFO once and concurrent oversell rolls back',async()=>{
    const sell=boxes=>request('POST','/api/sales',{token,body:{customerId:String(customer),items:boxes.map(n=>({medicineId:String(medicine),boxes:n}))}});
    const r=await sell([3,3]);
    assert.equal(r.status,201,JSON.stringify(r.body));
    assert.deepEqual(r.body.data.items.map(x=>x.quantityBoxes),[3,2,1]);
    const results=await Promise.all([sell([1,2]),sell([1,2])]);
    assert.equal(results.filter(x=>x.status===201).length,1);
    assert.equal(await db('SalesBill').countDocuments(),2);
    assert.equal(await db('LedgerEntry').countDocuments(),2);
    assert.equal((await db('Customer').findOne({_id:customer})).currentBalance,900);
    assert.deepEqual((await db('BatchStock').find().sort({batchNumber:1}).toArray()).map(x=>x.totalBoxesAvailable),[5,0,1]);
    const page=await get('inventory/batches?page=1&search=Special&status=valid');
    assert.deepEqual(page.data.map(x=>x.batchNumber),['PERF2']);
    const summary=(await get('reports/dashboard-summary')).data;
    assert.equal((await get('dashboard')).data.summary.todaySales,900);
    assert.equal(summary.totalInventoryBoxes,1);
    assert.equal(summary.totalInventoryValue,80);
    const movement=(await get('reports/fast-slow-moving?medicine=Special')).data;
    assert.equal(movement.fastMoving[0].totalBoxesSold,9);
  });
  await t.test('stable export ties and party/date scope',async()=>{
    const rows=Array.from({length:1002},(_,i)=>({invoiceDate:date,invoiceNumber:'EX'+i,customer:i===0?id():customer,netAmount:5}));
    await db('SalesBill').insertMany(rows);
    const path='sales?view=register&customerId='+customer+'&'+range+'&exportAfter=';
    const a=await get(path+'first'),b=await get(path+a.next);
    assert.equal(a.data.length,1000);
    assert.equal(b.next,null);
    assert.equal(new Set([...a.data,...b.data].map(x=>x._id)).size,1001);
    assert.equal((await request('GET','/api/'+path+'broken',{token})).status,400);
    assert.equal((await request('GET','/api/'+path+'first')).status,401);
    assert.equal((await get('sales?view=register&page=1&search=%3DEX2')).data.length,1);
  });
  await t.test('date-limited expenses, returns, stock, payments and isolated ledger totals',async()=>{
    await db('Expense').insertOne({date,amount:45});
    await db('ReturnClaim').insertOne({claimDate:date,claimNumber:'SR1',totalAmount:10,customer});
    await db('BatchStock').insertMany([0,1].map(i=>({medicine,batchNumber:'LEAP'+i,expiryDate:new Date(+date+i),totalBoxesAvailable:1})));
    await db('LedgerEntry').insertMany([{date,partyType:'customer',customer,createdAt:date,credit:110,debit:0,transactionType:'payment_in'},
      {date,partyType:'company',company,createdAt:date,credit:0,debit:65,transactionType:'payment_out'}]);
    assert.equal((await get('expenses?page=1&'+range)).data.totalExpense,45);
    assert.equal((await get('returns?page=1&'+range)).data.length,1);
    for(const path of ['expenses','returns','inventory/expiry-alerts','inventory/batches','reports/monthly-activity','ledgers/customer/'+customer+'?view=register','ledgers/company/'+company+'?view=register','purchases?view=register']){
      const chunk=await get(path+(path.includes('?')?'&':'?')+range+'&exportAfter=first');
      assert.equal(chunk.next,null,path);
      assert.equal(chunk.data.length,path.startsWith('purchases')?0:path==='reports/monthly-activity'?2:1,path);
    }
    const expiry=(await get('inventory/expiry-alerts?page=1&'+range)).data;
    assert.deepEqual(Object.values(expiry).filter(Array.isArray).flat().map(x=>x.batchNumber),['LEAP0']);
    for(const [kind,moneyIn,moneyOut] of [['payment_in',110,0],['payment_out',0,65]]){
      const data=(await get('reports/monthly-activity?page=1&kind='+kind+'&'+range)).data;
      assert.deepEqual(data.totals,{moneyIn,moneyOut,net:moneyIn-moneyOut});
      assert.equal(data.entries.length,1);
    }
    for(const [party,key,field,value] of [['customer',customer,'credit',110],['company',company,'debit',65]]){
      const data=(await get('ledgers/'+party+'/'+key+'?page=1&summary=1&'+range)).data;
      assert.equal(data.summary[field],value);
    }
  });
  await t.test('migration rollback is name-limited and reapply is idempotent',async()=>{
    const name=mongoose.connection.name;
    const uri=new URL(process.env.TEST_MONGO_URI);
    uri.pathname='/'+name;
    for(const mode of ['plan','rollback','apply','apply']){
      const result=spawnSync(process.execPath,['migratePerformance.mjs',mode,'perf_claim_page'],{env:{...process.env,MONGO_URI:uri.href,CONFIRM_DB:name},encoding:'utf8'});
      assert.equal(result.status,0,result.stderr);
      assert.equal((await db('ReturnClaim').indexes()).some(i=>i.name==='perf_claim_page'),mode!=='rollback');
      assert.ok((await db('SalesBill').indexes()).some(i=>i.name==='perf_active_sales'));
    }
  });
});
