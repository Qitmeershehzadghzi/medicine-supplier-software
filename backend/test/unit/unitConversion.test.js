import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  quantityToBoxes,
  formatBoxBreakdown,
  calculateLineTotal
} from '../../src/services/unitConversionService.js';

const TABLET_CARTON = { boxesPerCarton: 10 }; // 1 carton = 10 boxes
const BIG_CARTON = { boxesPerCarton: 20 };

describe('unitConversionService (whole-box supplier)', () => {
  describe('quantityToBoxes', () => {
    it('converts cartons + boxes into total whole boxes (1 carton = boxesPerCarton boxes)', () => {
      const total = quantityToBoxes({ cartons: 3, boxes: 4 }, TABLET_CARTON);
      assert.equal(total, 3 * 10 + 4);
    });

    it('respects the medicine-specific carton size (e.g. 20 boxes per carton)', () => {
      const total = quantityToBoxes({ cartons: 2, boxes: 5 }, BIG_CARTON);
      assert.equal(total, 2 * 20 + 5);
    });

    it('handles plain boxes when no cartons are given', () => {
      assert.equal(quantityToBoxes({ boxes: 7 }, TABLET_CARTON), 7);
    });

    it('defaults to 10 boxes per carton when no packaging is provided', () => {
      assert.equal(quantityToBoxes({ cartons: 1 }), 10);
      assert.equal(quantityToBoxes({}), 0);
    });

    it('never returns a negative or fractional total', () => {
      assert.equal(quantityToBoxes({ boxes: -5 }), 0);
      assert.equal(quantityToBoxes({ boxes: 2.9 }), 2);
    });

    it('rounds partial cartons/boxes down - strips/loose pieces are not tradeable', () => {
      const total = quantityToBoxes({ cartons: 1, boxes: 1.9 }, TABLET_CARTON);
      assert.equal(total, 10 + 1);
    });
  });

  describe('formatBoxBreakdown', () => {
    it('breaks a total box quantity into cartons + leftover boxes', () => {
      const result = formatBoxBreakdown(45, TABLET_CARTON);
      assert.equal(result.cartons, 4);
      assert.equal(result.boxes, 5);
      assert.equal(result.displayText, '4 Ctn, 5 Box');
    });

    it('renders a plain box count when smaller than one carton', () => {
      const result = formatBoxBreakdown(7, TABLET_CARTON);
      assert.equal(result.cartons, 0);
      assert.equal(result.boxes, 7);
      assert.equal(result.displayText, '7 Box');
    });

    it('renders zero as 0 Box', () => {
      const result = formatBoxBreakdown(0, TABLET_CARTON);
      assert.equal(result.displayText, '0 Box');
    });
  });

  describe('calculateLineTotal', () => {
    it('combines item discount and trade discount percentages', () => {
      const line = calculateLineTotal({
        totalBoxes: 100,
        unitPriceBox: 110,
        discountPercent: 5,
        tradeDiscountPercent: 5
      });
      // gross 11000, 10% off => net 9900
      assert.equal(line.grossAmount, 11000);
      assert.equal(line.discountAmount, 1100);
      assert.equal(line.netAmount, 9900);
    });

    it('applies no discount when percentages are omitted', () => {
      const line = calculateLineTotal({ totalBoxes: 20, unitPriceBox: 150 });
      assert.equal(line.netAmount, 3000);
      assert.equal(line.discountAmount, 0);
    });

    it('rounds money to 2 decimal places', () => {
      const line = calculateLineTotal({ totalBoxes: 3, unitPriceBox: 100, discountPercent: 33.333 });
      assert.equal(line.grossAmount, 300);
      assert.equal(line.netAmount, Number((300 * (1 - 33.333 / 100)).toFixed(2)));
    });
  });
});
