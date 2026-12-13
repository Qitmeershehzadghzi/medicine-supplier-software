// All mutations apply to the embedded fixture only. No storage or API calls.
function sale() {
  const options = (rows, label) => rows.map((r,i) =>
    '<option value="'+i+'">'+label(r)+'</option>').join('');
  document.getElementById('view').innerHTML = '<article><h2>Test sale · 30 November</h2>'+
    '<p>One medicine per invoice. The earliest valid batch is used first. Changes disappear on reload.</p>'+
    '<form id="trial"><label>Medical store<select name="customer">'+options(D.Customer,r=>r.storeName)+'</select></label>'+
    '<label>Medicine<select name="product">'+options(D.stock,r=>r.brandName+' '+r.strength+' · '+r.onHand+' boxes')+'</select></label>'+
    '<label>Boxes<input name="qty" type="number" min="1" step="1" required value="1"></label>'+
    '<label>Payment<select name="method"><option value="cash">Cash</option><option value="credit">Credit</option></select></label>'+
    '<p id="preview" aria-live="polite"></p><button class="active">Post demo invoice</button></form></article>';
  const form = document.getElementById('trial');
  function plan() {
    const product = D.stock[form.elements.product.value];
    const qty = Number(form.elements.qty.value);
    let left = qty, cost = 0, total = 0;
    const items = [];
    const batches = D.BatchStock.filter(b=>b.medicine===product._id && b.totalBoxesAvailable>0 && b.expiryDate>'2026-11-30')
      .sort((a,b)=>a.expiryDate.localeCompare(b.expiryDate));
    for (const batch of batches) {
      if (!left) break;
      const boxes = Math.min(left,batch.totalBoxesAvailable);
      const lineTotal = batch.tpPriceBox * boxes;
      items.push({medicine:product._id,medicineName:product.brandName,medicineStrength:product.strength,
        batchNumber:batch.batchNumber,expiryDate:batch.expiryDate,quantityBoxes:boxes,bonusBoxes:0,
        tpPriceBox:batch.tpPriceBox,discountPercent:0,lineTotal});
      cost+=batch.costPriceBox*boxes;
      total+=lineTotal;
      left-=boxes;
    }
    const valid = Number.isSafeInteger(qty) && qty>0 && left===0;
    form.querySelector('button').disabled=!valid;
    document.getElementById('preview').textContent=valid?
      'PKR '+total.toLocaleString('en-US')+' · Remaining stock '+(product.onHand-qty)+' boxes':
      'Enter a whole quantity within available stock.';
    return valid && {product,items,total,cost,qty,batches};
  }
  form.oninput=plan;
  plan();
  form.onsubmit=e=>{
    e.preventDefault();
    const order = plan();
    if (!order) return;
    const {product,items,total,cost,qty,batches}=order;
    const customer=D.Customer[form.elements.customer.value];
    const paymentMode=form.elements.method.value;
    const paid=paymentMode==='cash'?total:0;
    const due=total-paid;
    const invoiceNumber='DEMO-'+(D.bills.length+1);
    const invoiceDate='2026-11-30T13:00:00.000Z';
    items.forEach((line,i)=>batches[i].totalBoxesAvailable-=line.quantityBoxes);
    product.onHand-=qty;
    customer.currentBalance+=due;
    D.bills.unshift({invoiceNumber,invoiceDate,customer,items,netAmount:total,grossAmount:total,totalDiscountAmount:0,
      paidAmount:paid,creditAmount:due,paymentMode});
    D.DeliverySheet.unshift({date:invoiceDate,sheetNumber:'TEST-'+D.bills.length,routeArea:customer.storeName.split(' ')[0],count:1,status:'completed'});
    D.LedgerEntry.push({customer:customer._id,debit:total,credit:paid,transactionType:'sale'});
    D.cash.entries.unshift({date:invoiceDate,kind:'sale',reference:invoiceNumber,party:customer.storeName,moneyIn:paid,moneyOut:0});
    D.cash.totals.moneyIn+=paid;
    D.cash.totals.net+=paid;
    D.summary.totalGross+=total;
    D.summary.financials.netSales+=total;
    D.summary.financials.operatingProfit+=total-cost;
    render();
    showBill(D.bills.length-1);
  };
}
