const db = require("../../database.js");
const {
  applyQuoteComponentTaxes,
} = require("./componentTax.service.js");

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

const get = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))),
  );

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function applyPriceAdjustToRows(rows, priceAdjustPercent) {
  const percent = toNumber(priceAdjustPercent);
  return (rows || []).map((row) => {
    const qty = Math.max(
      0,
      toNumber(row?.quantity_purchased) || toNumber(row?.quantity_requested),
    );
    const taxPercent = Math.max(0, toNumber(row?.tax_percent));
    const taxFactor = 1 + taxPercent / 100;
    const baseForUnit =
      row?.base_extended_price_usd != null
        ? Math.max(0, toNumber(row?.base_extended_price_usd))
        : Math.max(0, toNumber(row?.extended_price_usd)) / taxFactor;
    const unitBase =
      toNumber(row?.unit_price_usd) || (qty > 0 ? baseForUnit / qty : 0);
    const factor = Math.max(0, 1 + percent / 100 + taxPercent / 100);
    const unit = round2(unitBase * factor);
    return {
      ...row,
      unit_price_usd: unit,
      price_adjust_percent: percent,
      extended_price_usd: round2(unit * qty),
    };
  });
}

function computeComponentTotal(prices, importRow, priceAdjustPercent = 0) {
  const exchangeRate = Math.max(0, toNumber(importRow?.exchange_rate));
  const adjusted = applyPriceAdjustToRows(prices, priceAdjustPercent);
  const totalUsd = adjusted.reduce(
    (sum, row) => sum + Math.max(0, toNumber(row?.extended_price_usd)),
    0,
  );
  return {
    total_usd: round2(totalUsd),
    exchange_rate: exchangeRate,
    total_vnd: exchangeRate > 0 ? round2(totalUsd * exchangeRate) : 0,
  };
}

async function getComponentPriceTotal(quoteId) {
  const id = Number(quoteId);
  if (!(id > 0)) {
    return { total_usd: 0, exchange_rate: 0, total_vnd: 0 };
  }
  const [importRow, prices, quote] = await Promise.all([
    get(`SELECT * FROM QuotationComponentImports WHERE quotation_id = ?`, [id]),
    all(`SELECT * FROM QuotationComponentPrices WHERE quotation_id = ?`, [id]),
    get(`SELECT price_adjust_percent FROM Quotations WHERE id = ?`, [id]),
  ]);
  const taxedPrices = await applyQuoteComponentTaxes(id, prices);
  return computeComponentTotal(
    taxedPrices,
    importRow,
    quote?.price_adjust_percent,
  );
}

module.exports = {
  applyPriceAdjustToRows,
  computeComponentTotal,
  getComponentPriceTotal,
};
