// Generate fictional records at build time. No production or exported data is read.
export function exampleMonth() {
  const list=(size,fn)=>Array.from({length:size},(_,i)=>fn(i));
  const date=d=>'2026-11-'+String(d).padStart(2,'0');
  const Company=list(3,i=>({_id:'V'+i,name:'Example supplier '+(i+1),currentBalance:0}));
  const Customer=list(16,i=>({_id:'C'+i,storeName:'Example pharmacy '+(i+1),currentBalance:0}));
  const stock=list(18,i=>({_id:'M'+i,brandName:'Sample medicine '+(i+1),strength:'',company:Company[i%3],onHand:0}));
  const BatchStock=[],bills=[],purchases=[],LedgerEntry=[],ReturnClaim=[],DeliverySheet=[],entries=[];
  let moneyIn=0,moneyOut=0,totalGross=0,totalDiscount=0,returnCredits=0,cogs=0,operatingExpenses=0;
  function post(d,party,kind,reference,debit,credit){
    const customer=!!party.storeName;
    const incoming=customer && kind==='sale'?credit:0;
    const outgoing=customer?0:debit;
    moneyIn+=incoming;moneyOut+=outgoing;
    party.currentBalance+=customer?debit-credit:credit-debit;
    LedgerEntry.push({[customer?'customer':'company']:party._id,transactionType:kind,debit,credit});
    entries.unshift({date:date(d),kind,reference,party:party.storeName||party.name,moneyIn:incoming,moneyOut:outgoing});
  }
  for(let d=1;d<=30;d++){
    if([1,11,21].includes(d)) for(const company of Company){
      let netAmount=0;
      const items=[];
      stock.forEach((m,i)=>{
        if(m.company!==company)return;
        const totalBoxes=d===1?180:100;
        const costPriceBox=150+i*20;
        netAmount+=costPriceBox*totalBoxes;
        m.onHand+=totalBoxes;
        items.push({medicine:{_id:m._id},totalBoxes});
        BatchStock.push({medicine:m._id,batchNumber:'EX-'+d+'-'+i,expiryDate:'2028-12-31',
          totalBoxesAvailable:totalBoxes,costPriceBox,tpPriceBox:costPriceBox+110});
      });
      const billNumber='P-'+(1+purchases.length);
      purchases.push({billNumber,company,billDate:date(d),items,netAmount});
      post(d,company,'purchase',billNumber,Math.round(netAmount*.75),netAmount);
    }
    DeliverySheet.push({date:date(d),sheetNumber:'ROUTE-'+d,routeArea:'Demo route',count:5,status:'completed'});
    for(let j=0;j<5;j++){
      const n=bills.length, customer=Customer[n%16],invoiceNumber='EX-'+(1001+n),items=[];
      let grossAmount=0,netAmount=0;
      for(let k=0;k<4;k++){
        const m=stock[(n*5+k*3)%18];
        let left=5+(d+j+k)%6;
        for(const b of BatchStock.filter(b=>b.medicine===m._id && b.totalBoxesAvailable)){
          const quantityBoxes=Math.min(left,b.totalBoxesAvailable);
          const bonusBoxes=quantityBoxes>=8 && k===2 && b.totalBoxesAvailable>quantityBoxes?1:0;
          const discountPercent=k%2?2:0;
          const gross=b.tpPriceBox*quantityBoxes, lineTotal=gross*(100-discountPercent)/100;
          items.push({...b,medicineName:m.brandName,medicineStrength:'',quantityBoxes,bonusBoxes,discountPercent,lineTotal});
          m.onHand-=quantityBoxes+bonusBoxes;b.totalBoxesAvailable-=quantityBoxes+bonusBoxes;
          cogs+=(quantityBoxes+bonusBoxes)*b.costPriceBox;
          grossAmount+=gross;netAmount+=lineTotal;left-=quantityBoxes;
          if(!left) break;
        }
        if(left) throw Error('Sample demand exceeds available boxes');
      }
      const paidAmount=j===0?0:netAmount;
      const bill={customer,invoiceNumber,invoiceDate:date(d),items,netAmount,paidAmount,creditAmount:netAmount-paidAmount,
        grossAmount,totalDiscountAmount:grossAmount-netAmount,paymentMode:j===0?'credit':'cash'};
      bills.unshift(bill);totalGross+=grossAmount;totalDiscount+=bill.totalDiscountAmount;
      post(d,customer,'sale',invoiceNumber,netAmount,paidAmount);
      if(j===0 && d%5===0){
        const item=items[0],value=item.tpPriceBox*2;
        const batch=BatchStock.find(b=>b.batchNumber===item.batchNumber);
        batch.totalBoxesAvailable+=2;stock.find(m=>m._id===item.medicine).onHand+=2;
        cogs-=2*item.costPriceBox;returnCredits+=value;bill.creditAmount-=value;
        ReturnClaim.push({claimDate:date(d),claimNumber:'CN-'+d,customer:customer._id,items:[{medicine:item.medicine,quantityBoxes:2}],totalAmount:value});
        post(d,customer,'sales_return','CN-'+d,0,value);
      }
    }
    const expense=d===30?95000:1200;
    operatingExpenses+=expense;moneyOut+=expense;
    entries.unshift({date:date(d),kind:'expense',description:d===30?'Payroll':'Route costs',moneyIn:0,moneyOut:expense});
  }
  const netSales=totalGross-totalDiscount-returnCredits;
  return {Company,Customer,stock,BatchStock,bills,purchases,LedgerEntry,ReturnClaim,DeliverySheet,
    cash:{entries,totals:{moneyIn,moneyOut,net:moneyIn-moneyOut}},
    summary:{totalGross,totalDiscount,financials:{netSales,returnCredits,operatingExpenses,operatingProfit:netSales-cogs-operatingExpenses}}};
}
