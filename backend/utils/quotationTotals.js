const {
  PCB_COST_ALIASES,
  PCBA_COST_ALIASES,
  getCostTotalByAliases,
} = require("./customerQuoteExcel.js");

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const round100 = (value) => Math.round((Number(value) || 0) / 100) * 100;

function computeItemTotal(item, boardQty, perBoard = true) {
  if (Number(item.dnp) === 1) return 0;
  const qty = toNumber(item.quantity_per_board);
  const price = toNumber(item.unit_price);
  const pin = toNumber(item.pin_count);
  const board = perBoard ? 1 : Math.max(1, toNumber(boardQty, 1));
  switch (item.unit) {
    case "pad": {
      const pad = toNumber(item.pad_count);
      return Math.round(qty * pad * board * price);
    }
    case "chan":
    case "moi":
      return Math.round(qty * pin * board * price);
    case "board":
      return Math.round(board * price);
    case "fixed":
      return Math.round(price);
    case "con":
    default:
      return Math.round(qty * board * price);
  }
}

function computeTotals(
  items,
  costLines,
  boardQty,
  discountValue,
  vatPercent,
  nreCostUsd = 0,
  nreExchangeRate = 0,
  extraCostPercent = 0,
  componentTotalVnd = 0,
) {
  const isBoardLayout = toNumber(nreExchangeRate) > 0;
  const boards = Math.max(1, toNumber(boardQty, 1));
  const itemSubtotal = (items || []).reduce(
    (sum, item) => sum + computeItemTotal(item, boardQty, isBoardLayout),
    0,
  );
  const nreVnd =
    Math.max(0, toNumber(nreCostUsd)) *
    Math.max(0, toNumber(nreExchangeRate));
  const extraPercent = Math.max(0, toNumber(extraCostPercent));
  const feeSubtotal = (costLines || []).reduce(
    (sum, fee) => sum + toNumber(fee.amount),
    0,
  );

  if (isBoardLayout) {
    const vtlk = toNumber(componentTotalVnd) > 0 ? toNumber(componentTotalVnd) : itemSubtotal;
    const pcbTotal = feeSubtotal;
    const pcba = (vtlk + nreVnd) / boards;
    const extraFee = vtlk * (extraPercent / 100);
    const unitTotalPerBoard = vtlk + pcbTotal + pcba + extraFee;
    const subtotal = unitTotalPerBoard * boards;
    return {
      subtotal,
      discount: 0,
      vat: 0,
      total: round100(subtotal),
      nre_vnd: nreVnd,
      extra_cost_percent: extraPercent,
      vtlk_per_board: vtlk,
      pcb_per_board: pcbTotal,
      pcba_per_board: pcba,
      extra_fee: extraFee,
      unit_total_per_board: unitTotalPerBoard,
    };
  }

  const pcbTotal = getCostTotalByAliases(costLines, PCB_COST_ALIASES);
  const pcbaTotal = getCostTotalByAliases(costLines, PCBA_COST_ALIASES);
  const otherFees = Math.max(0, feeSubtotal - pcbTotal - pcbaTotal);
  const itemTotal = itemSubtotal;
  const subtotal =
    itemTotal + (pcbTotal + pcbaTotal) * (boards + 1) + otherFees + nreVnd;
  const discount = Math.min(Math.max(0, toNumber(discountValue)), subtotal);
  const taxable = Math.max(0, subtotal - discount);
  const vat = Math.max(0, toNumber(vatPercent));
  const total = round100(taxable * (1 + vat / 100));
  return {
    subtotal,
    discount,
    vat,
    total,
    nre_vnd: nreVnd,
    extra_cost_percent: extraPercent,
  };
}

module.exports = {
  toNumber,
  round100,
  computeItemTotal,
  computeTotals,
};
