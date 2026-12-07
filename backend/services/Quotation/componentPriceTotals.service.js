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

function computeComponentTotal(prices, importRow) {
  const exchangeRate = Math.max(0, toNumber(importRow?.exchange_rate));
  const totalUsd = (prices || []).reduce(
    (sum, row) => sum + Math.max(0, toNumber(row?.extended_price_usd)),
    0,
  );
  return {
    total_usd: Math.round(totalUsd * 100) / 100,
    exchange_rate: exchangeRate,
    total_vnd: exchangeRate > 0 ? Math.round(totalUsd * exchangeRate) : 0,
  };
}

async function getComponentPriceTotal(quoteId) {
  const id = Number(quoteId);
  if (!(id > 0)) {
    return { total_usd: 0, exchange_rate: 0, total_vnd: 0 };
  }
  const [importRow, prices] = await Promise.all([
    get(`SELECT * FROM QuotationComponentImports WHERE quotation_id = ?`, [id]),
    all(`SELECT * FROM QuotationComponentPrices WHERE quotation_id = ?`, [id]),
  ]);
  const taxedPrices = await applyQuoteComponentTaxes(id, prices);
  return computeComponentTotal(taxedPrices, importRow);
}

module.exports = {
  computeComponentTotal,
  getComponentPriceTotal,
};
