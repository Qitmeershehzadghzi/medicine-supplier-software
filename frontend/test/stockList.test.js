import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareStock, stockCsv } from '../src/utils/stockList.js';

const base = {company:{isActive:true,name:'Supplier'},isActive:true, brandName:'Item',
  storageLocation:'Rack F', reorderLevelBoxes:10, onHand:15, sellable:4};

test('replenish using sellable boxes and include the threshold', () => {
  const [a,b,c] = prepareStock([base,{...base,sellable:10},{...base,sellable:11}]);
  assert.equal(a.deficit,6);
  assert.ok(a.held && a.reorder && a.text.includes('rack f'));
  assert.ok(b.reorder && !b.deficit && !c.reorder);
});

test('exclude archived items and inactive suppliers from ordering', () => {
  for (const item of prepareStock([{...base,isActive:false},{...base,company:null}]))
    assert.equal(item.reorder,false);
});

test('export all pages and escape formulas, commas and quotes', () => {
  const csv = stockCsv(prepareStock(Array(95).fill({...base,brandName:'=test,"example"'})));
  assert.equal(csv.split('\r\n').length,96);
  assert.ok(csv.includes(`"'=test,""example"""`));
});
