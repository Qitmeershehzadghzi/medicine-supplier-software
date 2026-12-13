import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import {request} from './test/helpers/api.js';
import {spawn} from 'node:child_process';
const {MongoMemoryReplSet}=await import(process.env.PERF_CORE || 'mongodb-memory-server-core');
const rs=await MongoMemoryReplSet.create({binary:{version:'7.0.24'},replSet:{count:1,args:['--nounixsocket']}});
const uri=rs.getUri('isolated_perf_test');
try {
 if(process.argv.includes('--tests')){
   const child=spawn(process.execPath,['--test','--test-concurrency=1','test/**/*.test.js'],{env:{...process.env,MONGO_URI:uri,TEST_MONGO_URI:uri},stdio:'inherit'});
   process.exitCode=await new Promise(resolve=>child.once('exit',resolve));
 } else await run();
} finally {await mongoose.disconnect();await rs.stop()}

async function run(){
 await mongoose.connect(uri,{monitorCommands:true});
 await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
 const db=name=>mongoose.model(name).collection;
 const id=()=>new mongoose.Types.ObjectId();
 const rows=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 Object.assign(process.env,{OWNER_EMAIL:'bench@example.test',OWNER_USERNAME:'bench',OWNER_PASSWORD:'temporary test login',JWT_SECRET:'local_benchmark_only_123456789_123456'});
 const auth=await request('POST','/api/auth/login',{body:{username:'bench',password:process.env.OWNER_PASSWORD}});
 const token=auth.body.data.token;
 const firms=rows(20,i=>({_id:id(),name:'Supplier '+i,code:'C'+i,isActive:true}));
 const stores=rows(500,i=>({_id:id(),storeName:'Pharmacy '+i,address:'Road',routeArea:'Central',phone:'000'+i,isActive:true,currentBalance:0}));
 const meds=rows(2000,i=>({_id:id(),brandName:'Brand '+i,company:firms[i%20]._id,isActive:true,pricing:{tpPerBox:100,costPerBox:80,mrpPerBox:120}}));
 const batches=rows(10000,i=>({_id:id(),medicine:meds[i%2000]._id,batchNumber:'BT'+i,expiryDate:new Date(Date.UTC(2032,i%12,1)),isDamaged:false,totalBoxesAvailable:1000,totalBoxesInward:1200,costPriceBox:80,tpPriceBox:100,mrpPriceBox:120}));
 for(const [name,list] of Object.entries({Company:firms,Customer:stores,Medicine:meds,BatchStock:batches}))await db(name).insertMany(list);
 const lines=meds.map((m,i)=>({medicine:m._id,medicineName:m.brandName,batchNumber:batches[i].batchNumber,quantityBoxes:3,bonusBoxes:0,unitCostBox:80,tpPriceBox:100,lineTotal:300}));
 const range='startDate=2026-12-01&endDate=2030-12-01';
 let dbms=0,commands=0;
 const monitor=()=>mongoose.connection.getClient().on('commandSucceeded',e=>{dbms+=e.duration;commands++});
 monitor();
 const metrics=a=>{a.sort((x,y)=>x-y);return [.5,.95,1].map(q=>+a[Math.ceil(q*a.length)-1].toFixed(2))};
 const log=o=>console.log(JSON.stringify(o));
 const filters={invoiceDate:{$gte:new Date('2026-11-30T19:00Z'),$lt:new Date('2030-12-01T19:00Z')}};
 let previous=0;
 for(const n of [10000,100000,500000,1000000]){
   for(let i=previous;i<n;i+=5000){
     const bulk={SalesBill:[],PurchaseBill:[],ReturnClaim:[],LedgerEntry:[]};
     for(let j=i;j<i+5000;j+=100){
       for(let k=0;k<59;k++){
         const a=j/100*59+k, date=new Date(Date.UTC(2026,11,1,7)+86400000*((a*37)%1461));
         const customer=stores[a%500]._id,company=firms[a%20]._id;
         const items=rows(4,r=>lines[(a+r*20)%2000]);
         const sale=k<35,buy=k>=35&&k<40,store=sale||k>=40&&k<56;
         const ref='B-'+a;
         if(sale)bulk.SalesBill.push({invoiceNumber:ref,invoiceDate:date,customer,items,netAmount:1200,totalProfit:240,paidAmount:800,creditAmount:400,paymentMode:'credit'});
         if(buy)bulk.PurchaseBill.push({billNumber:ref,billDate:date,company,items,netAmount:960,paidAmount:500});
         if(k===40)bulk.ReturnClaim.push({claimNumber:ref,claimDate:date,customer,returnType:'sales_return',status:'approved',totalAmount:100,profitImpact:-20});
         bulk.LedgerEntry.push({date,createdAt:date,referenceNo:ref,...(store?{customer,partyType:'customer'}:{company,partyType:'company'}),transactionType:sale?'sale':buy?'purchase':store?'payment_in':'payment_out',credit:sale?800:buy?960:store?400:0,debit:sale?1200:buy?500:store?0:460});
       }
     }
     await Promise.all(Object.entries(bulk).map(([name,list])=>db(name).insertMany(list)));
   }
   previous=n;
   if(process.argv.includes('--cold')){
     await mongoose.disconnect();
     await rs.stop({doCleanup:false});
     await rs.start();
     await mongoose.connect(rs.getUri('isolated_perf_test'),{monitorCommands:true,autoIndex:false,autoCreate:false});
     monitor();
   }
   const paths={profit:'reports/daily-sales?view=summary&'+range,register:'sales?view=register&page=1&totals=1&'+range,detail:'sales?view=register&page=1&'+range,store:'sales?view=register&page=1&totals=1&customerId='+stores[0]._id+'&'+range,purchase:'purchases?view=register&page=1&totals=1&'+range,ledger:'ledgers/customer/'+stores[0]._id+'?page=1&summary=1&'+range,dashboard:'reports/dashboard-summary',medicine:'medicines?search=Brand%201999',customer:'customers?search=Pharmacy%20499',stock:'inventory/batches?search=BT9999',cash:'reports/monthly-activity?page=1&'+range,invoice:'sales'};
   if(process.argv.includes('--extended')){
     paths.batchPage='inventory/batches?page=1&search=BT9999';
     paths.movement='reports/fast-slow-moving?medicine=Brand%201999&'+range;
     paths.receipts='reports/monthly-activity?page=1&kind=payment_in&'+range;
   }
   for(const [name,path] of Object.entries(paths)){
    const times=[],dbTimes=[];
    for(let i=0;i<(n===1000000 && process.argv.includes('--extended')?21:6);i++){
     dbms=commands=0;
     const start=performance.now();
     const response=await request(name==='invoice'?'POST':'GET','/api/'+path,{token,body:name==='invoice'?{customerId:String(stores[0]._id),paymentMode:'credit',items:rows(4,r=>({medicineId:String(meds[r]._id),boxes:2,bonusBoxes:0}))}:undefined});
     times.push(performance.now()-start);dbTimes.push(dbms);
     assert.ok(response.status<300,name+JSON.stringify(response.body).slice(0,200));
     if(name==='stock'||name==='batchPage')assert.equal(response.body.data.length,1);
     if(name==='profit')assert.equal(response.body.data.summary.financials.returnCredits,n);
     if(name==='register')assert.equal(response.body.totals.count,n*.35+(filters.invoiceDate.$gte<=new Date()&&new Date()<filters.invoiceDate.$lt?6*[10000,100000,500000,1000000].indexOf(n):0));
    }
    log({n,name,first:+times.shift().toFixed(2),ms:metrics(times),db:metrics(dbTimes.slice(1)),commands,rss:Math.round(process.memoryUsage().rss/1048576)});
   }
   const concurrent=await Promise.all(rows(4,async()=>{const start=performance.now();assert.equal((await request('GET','/api/'+paths.profit,{token})).status,200);return performance.now()-start}));
   log({n,name:'parallel4',ms:metrics(concurrent)});
   const S=db('SalesBill');
   for(const [name,cursor] of Object.entries({page:S.find(filters).sort({invoiceDate:-1,_id:-1}).limit(51),profit:S.aggregate([{$match:{...filters,cancelledAt:null}},{$group:{_id:null,total:{$sum:'$netAmount'},profit:{$sum:'$totalProfit'}}}]),fefo:db('BatchStock').find({medicine:meds[0]._id,totalBoxesAvailable:{$gt:0},isDamaged:false,expiryDate:{$gt:new Date()}}).sort({expiryDate:1})})){
    const plan=await cursor.explain('executionStats'),stats=plan.executionStats||plan.stages[0].$cursor.executionStats;
    log({n,plan:name,docs:stats.totalDocsExamined,keys:stats.totalKeysExamined,ms:stats.executionTimeMillis,index:[...new Set(JSON.stringify(stats).match(/"indexName":"[^"]+"/g))]});
   }
 }
}
