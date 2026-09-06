/**
 * Unit & Packaging Conversion Service for Medicine Supplier
 *
 * THIS SUPPLIER WORKS ONLY IN WHOLE BOXES:
 *   - 1 Carton = boxesPerCarton * Boxes   (cartons only appear when RECEIVING
 *     inward stock from a pharma company - they auto-convert into boxes)
 *   - Selling unit is always 1 BOX (strips / loose tablets are NOT traded)
 *
 * Stock is stored in the database in BOXES.
 */

/**
 * Convert a received quantity (cartons + boxes) into total whole boxes.
 * 1 Carton = packaging.boxesPerCarton boxes.
 */
export const quantityToBoxes = ({
  cartons = 0,
  boxes = 0
}, packaging = { boxesPerCarton: 10 }) => {
  const boxesPerCarton = Number(packaging?.boxesPerCarton) || 1;

  const total =
    (Number(cartons) || 0) * boxesPerCarton +
    (Number(boxes) || 0);

  return Math.max(0, Math.floor(total));
};

/**
 * Human-readable breakdown of a total box quantity (e.g. 5 Ctn, 20 Box).
 * Only used for display — selling is always per whole box.
 */
export const formatBoxBreakdown = (
  totalBoxes = 0,
  packaging = { boxesPerCarton: 10 }
) => {
  const boxesPerCarton = Number(packaging?.boxesPerCarton) || 1;
  const total = Math.max(0, Math.floor(Number(totalBoxes) || 0));

  const cartons = Math.floor(total / boxesPerCarton);
  const boxes = total % boxesPerCarton;

  const parts = [];
  if (cartons > 0) parts.push(`${cartons} Ctn`);
  if (boxes > 0 || parts.length === 0) parts.push(`${boxes} Box`);

  return {
    cartons,
    boxes,
    displayText: parts.join(', ')
  };
};

export const calculateLineTotal = ({
  totalBoxes,
  unitPriceBox,
  discountPercent = 0,
  tradeDiscountPercent = 0
}) => {
  const gross = totalBoxes * unitPriceBox;
  const totalDiscountPercent = (Number(discountPercent) || 0) + (Number(tradeDiscountPercent) || 0);
  const discountAmount = (gross * totalDiscountPercent) / 100;
  const netAmount = gross - discountAmount;

  return {
    grossAmount: Number(gross.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    netAmount: Number(netAmount.toFixed(2))
  };
};
