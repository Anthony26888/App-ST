const db = require("../../database.js");

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function pickKeywordMatch(text, keywords) {
  const haystack = normalizeText(text);
  if (!haystack) return null;
  let best = null;
  for (const item of keywords) {
    const keyword = normalizeText(item.keyword);
    if (!keyword || !haystack.includes(keyword)) continue;
    if (!best || keyword.length > best.length) {
      best = {
        keyword: String(item.keyword || "").trim(),
        percent: Math.max(0, toNumber(item.percent)),
        length: keyword.length,
      };
    }
  }
  return best;
}

function buildLineDescriptionMap(items) {
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const lineNo = Number(item.line_no);
    if (!Number.isFinite(lineNo)) continue;
    const description = String(item.description || "").trim();
    if (!description) continue;
    if (!map.has(lineNo)) map.set(lineNo, []);
    map.get(lineNo).push(description);
  }
  return map;
}

function parseLineNos(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function descriptionsForRow(row, lineMap) {
  const descriptions = [];
  const lineNos = parseLineNos(row?.matched_line_nos);
  for (const raw of lineNos) {
    const list = lineMap.get(Number(raw));
    if (list) descriptions.push(...list);
  }
  if (row?.description) descriptions.push(String(row.description));
  return descriptions;
}

function applyTaxToRows(rows, keywords, items) {
  const list = Array.isArray(rows) ? rows : [];
  const keywordList = (Array.isArray(keywords) ? keywords : []).filter(
    (item) => normalizeText(item?.keyword),
  );
  const lineMap = buildLineDescriptionMap(items);

  return list.map((row) => {
    const base = Math.max(0, toNumber(row?.extended_price_usd));
    let match = null;
    if (keywordList.length) {
      for (const description of descriptionsForRow(row, lineMap)) {
        const found = pickKeywordMatch(description, keywordList);
        if (found && (!match || found.length > match.length)) match = found;
      }
    }
    const percent = match ? Math.max(0, toNumber(match.percent)) : 0;
    const taxAmount = percent > 0 ? round2((base * percent) / 100) : 0;
    return {
      ...row,
      base_extended_price_usd: base,
      tax_keyword: match ? match.keyword : "",
      tax_percent: percent,
      tax_amount_usd: taxAmount,
      extended_price_usd: round2(base + taxAmount),
    };
  });
}

async function getTaxKeywordsForQuote(quoteId) {
  const id = Number(quoteId);
  if (!(id > 0)) return [];
  return all(
    `SELECT k.*
     FROM PriceBookTaxKeywords k
     JOIN Quotations q ON q.price_book_id = k.price_book_id
     WHERE q.id = ?
     ORDER BY LENGTH(k.keyword) DESC, k.id ASC`,
    [id],
  );
}

async function getQuoteItemDescriptions(quoteId) {
  const id = Number(quoteId);
  if (!(id > 0)) return [];
  return all(
    `SELECT line_no, description
     FROM QuotationItems
     WHERE quotation_id = ?
     ORDER BY line_no ASC, id ASC`,
    [id],
  );
}

async function applyQuoteComponentTaxes(quoteId, rows) {
  const [keywords, items] = await Promise.all([
    getTaxKeywordsForQuote(quoteId),
    getQuoteItemDescriptions(quoteId),
  ]);
  return applyTaxToRows(rows, keywords, items);
}

async function applyPreviewComponentTaxes(priceBookId, items, rows) {
  const bookId = Number(priceBookId);
  const keywords = bookId > 0
    ? await all(
        `SELECT * FROM PriceBookTaxKeywords
         WHERE price_book_id = ?
         ORDER BY LENGTH(keyword) DESC, id ASC`,
        [bookId],
      )
    : [];
  return applyTaxToRows(rows, keywords, items || []);
}

module.exports = {
  applyTaxToRows,
  applyQuoteComponentTaxes,
  applyPreviewComponentTaxes,
  getTaxKeywordsForQuote,
};
