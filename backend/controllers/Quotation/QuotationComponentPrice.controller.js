const db = require("../../database.js");
const { getCaller } = require("../../middleware/auth.js");
const oauth = require("../../services/digikeyOAuth.service.js");
const myLists = require("../../services/digikeyMyLists.service.js");
const productInfo = require("../../services/digikeyProductInfo.service.js");
const mouser = require("../../services/mouser.service.js");
const quota = require("../../services/digikeyQuota.service.js");
const {
  buildBomLines,
  buildAutoRows,
  buildManualRows,
  summarizeRows,
  computeBomHash,
  parseJson,
  toNumber,
  normalizeMpn,
  isMyListsPriceRow,
  hasProductInfoWarning,
} = require("../../utils/digikeyComponentPricing.js");
const { buildComponentPriceWorkbook } = require("../../utils/componentPriceExcel.js");
const {
  computeItemTotal,
  computeTotals,
} = require("../../utils/quotationTotals.js");
const {
  applyPriceAdjustToRows,
  getComponentPriceTotal,
} = require("../../services/Quotation/componentPriceTotals.service.js");
const {
  applyQuoteComponentTaxes,
  applyPreviewComponentTaxes,
} = require("../../services/Quotation/componentTax.service.js");

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

const get = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))),
  );

const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    }),
  );

const nowIso = () => new Date().toISOString();

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function errorMessage(error) {
  return (
    error?.response?.data?.ErrorMessage ||
    error?.response?.data?.error_description ||
    error?.response?.data?.error ||
    error?.message ||
    "Lỗi không xác định"
  );
}

async function writeAudit(entity, entityId, action, before, after, username) {
  try {
    await run(
      `INSERT INTO AuditLogs
       (entity, entity_id, action, before_json, after_json, username, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        entity,
        entityId,
        action,
        before ? JSON.stringify(before) : null,
        after ? JSON.stringify(after) : null,
        username || "",
        nowIso(),
      ],
    );
  } catch (error) {
    console.error("Ghi audit linh kiện lỗi:", error.message);
  }
}

async function getQuote(quoteId) {
  return get(
    `SELECT id, quote_no, project_name, customer_name, board_qty, status,
            price_adjust_percent
     FROM Quotations WHERE id = ?`,
    [quoteId],
  );
}

async function getQuoteItems(quoteId) {
  return all(
    `SELECT * FROM QuotationItems
     WHERE quotation_id = ?
     ORDER BY line_no ASC, id ASC`,
    [quoteId],
  );
}

async function getFullQuote(quoteId) {
  return get(`SELECT * FROM Quotations WHERE id = ?`, [quoteId]);
}

async function getCostLines(quoteId) {
  return all(
    `SELECT * FROM QuotationCostLines
     WHERE quotation_id = ?
     ORDER BY id ASC`,
    [quoteId],
  );
}

async function ensureImportRow(quoteId, exchangeRate) {
  const timestamp = nowIso();
  const existing = await getImportRow(quoteId);
  if (existing) {
    if (exchangeRate != null && Number.isFinite(Number(exchangeRate))) {
      await run(
        `UPDATE QuotationComponentImports
         SET exchange_rate = ?, imported_at = ?
         WHERE quotation_id = ?`,
        [Math.max(0, toNumber(exchangeRate)), timestamp, quoteId],
      );
    } else {
      await run(
        `UPDATE QuotationComponentImports
         SET imported_at = ?
         WHERE quotation_id = ?`,
        [timestamp, quoteId],
      );
    }
    return;
  }
  await run(
    `INSERT INTO QuotationComponentImports
      (quotation_id, source, source_file, status, exchange_rate,
       started_at, finished_at, imported_at)
     VALUES (?, 'manual', 'Nhập tay', 'success', ?, ?, ?, ?)`,
    [
      quoteId,
      Math.max(0, toNumber(exchangeRate)),
      timestamp,
      timestamp,
      timestamp,
    ],
  );
}

function findBomMatch(items, mpn, existing, sameMpn, boardQty = 1) {
  const key = normalizeMpn(mpn);
  const bom = buildBomLines(items, boardQty);
  const line = key
    ? bom.lines.find(
        (item) =>
          item.normalized_mpn === key ||
          normalizeMpn(item.raw_mpn) === key,
      )
    : null;
  const existingLineNos = sameMpn
    ? (Array.isArray(existing?.matched_line_nos)
        ? existing.matched_line_nos
        : []
      )
        .map(Number)
        .filter((value) => Number.isFinite(value) && value > 0)
    : [];
  const lineNos = line?.matched_line_nos?.length
    ? line.matched_line_nos
    : existingLineNos;
  return { line, lineNos };
}

async function syncManualPriceToBom({ quote, priceRow, exchangeRate }) {
  const rate = Math.max(0, toNumber(exchangeRate));
  if (!rate) return { items: [], skipped: [] };

  const items = await getQuoteItems(quote.id);
  const lineNos = new Set(
    (priceRow.matched_line_nos || [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0),
  );
  const key = normalizeMpn(
    priceRow.mpn || priceRow.requested_mpn || priceRow.original_mpn,
  );
  const matches = items.filter((item) => {
    if (lineNos.size) return lineNos.has(Number(item.line_no));
    return key && normalizeMpn(item.mpn || item.raw_mpn) === key;
  });

  const perBoard = toNumber(quote.nre_exchange_rate) > 0;
  const updated = [];
  const skipped = [];
  for (const item of matches) {
    const unit = String(item.unit || "con").toLowerCase();
    if (unit && unit !== "con") {
      skipped.push({ line_no: item.line_no, reason: `Đơn vị ${item.unit}` });
      continue;
    }
    const unitPrice = round2(toNumber(priceRow.unit_price_usd) * rate);
    const lineTotal = computeItemTotal(
      { ...item, unit_price: unitPrice },
      quote.board_qty,
      perBoard,
    );
    await run(
      `UPDATE QuotationItems
       SET unit_price = ?, line_total = ?
       WHERE id = ? AND quotation_id = ?`,
      [unitPrice, lineTotal, item.id, quote.id],
    );
    updated.push({ ...item, unit_price: unitPrice, line_total: lineTotal });
  }
  return { items: updated, skipped };
}

async function recalculateQuoteTotals(quoteId) {
  const quote = await getFullQuote(quoteId);
  const items = await getQuoteItems(quoteId);
  const costLines = await getCostLines(quoteId);
  const componentTotal = await getComponentPriceTotal(quoteId);
  const totals = computeTotals(
    items,
    costLines,
    quote.board_qty,
    quote.discount_value,
    quote.vat_percent,
    quote.nre_cost_usd,
    quote.nre_exchange_rate,
    quote.extra_cost_percent,
    componentTotal.total_vnd,
  );
  const timestamp = nowIso();
  await run(
    `UPDATE Quotations
     SET subtotal = ?, discount_value = ?, vat_percent = ?, total = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      totals.subtotal,
      totals.discount,
      totals.vat,
      totals.total,
      timestamp,
      quoteId,
    ],
  );
  return {
    ...quote,
    subtotal: totals.subtotal,
    discount_value: totals.discount,
    vat_percent: totals.vat,
    total: totals.total,
    updated_at: timestamp,
    totals,
  };
}

async function getImportRow(quoteId) {
  return get(
    `SELECT * FROM QuotationComponentImports WHERE quotation_id = ?`,
    [quoteId],
  );
}

function parsePriceRow(row, boardQty = 1) {
  const warnings = parseJson(row.warnings, []);
  const parsed = {
    ...row,
    matched_line_nos: parseJson(row.matched_line_nos, []),
    warnings,
  };
  if (!parsed.price_source) {
    const legacyFallback = hasProductInfoWarning(warnings);
    parsed.price_source = legacyFallback
      ? "product_info"
      : toNumber(parsed.extended_price_usd) > 0
        ? "mylists"
        : "none";
    if (legacyFallback) {
      parsed.reference_unit_price_usd =
        toNumber(parsed.reference_unit_price_usd) ||
        toNumber(parsed.unit_price_usd);
      parsed.reference_extended_price_usd =
        toNumber(parsed.reference_extended_price_usd) ||
        toNumber(parsed.extended_price_usd);
      parsed.reference_moq =
        toNumber(parsed.reference_moq) || toNumber(parsed.moq);
      parsed.unit_price_usd = 0;
      parsed.extended_price_usd = 0;
    }
  }
  parsed.unit_price_usd = round2(toNumber(parsed.unit_price_usd));
  parsed.extended_price_usd = round2(toNumber(parsed.extended_price_usd));
  parsed.reference_unit_price_usd = round2(
    toNumber(parsed.reference_unit_price_usd),
  );
  parsed.reference_extended_price_usd = round2(
    toNumber(parsed.reference_extended_price_usd),
  );
  parsed.reference_moq = round2(toNumber(parsed.reference_moq));
  const boards = Math.max(1, Math.round(toNumber(boardQty, 1)));
  parsed.quantity_total = round2(
    toNumber(parsed.quantity_total) ||
      round2(
        (toNumber(parsed.quantity_purchased) ||
          toNumber(parsed.quantity_requested)) *
          boards,
      ),
  );
  parsed.image_url = String(parsed.image_url || "").trim();
  parsed.thumbnail_url = String(
    parsed.thumbnail_url || parsed.image_url || "",
  ).trim();
  parsed.mouser_pn = String(parsed.mouser_pn || "").trim();
  return parsed;
}

async function getPriceRows(quoteId, boardQty = 1) {
  const rows = await all(
    `SELECT * FROM QuotationComponentPrices
     WHERE quotation_id = ?
     ORDER BY
       CASE WHEN line_no IS NULL THEN 1 ELSE 0 END,
       line_no ASC,
       id ASC`,
    [quoteId],
  );
  return applyQuoteComponentTaxes(quoteId, rows.map((row) => parsePriceRow(row, boardQty)));
}

function mergeManualRows(rows, manualRows, boardQty = 1) {
  if (!manualRows.length) return rows;
  const result = [...(rows || [])];
  for (const manual of manualRows) {
    const key = normalizeMpn(
      manual.mpn || manual.requested_mpn || manual.original_mpn,
    );
    const index = key
      ? result.findIndex((row) => {
          const rowKey = normalizeMpn(
            row.mpn || row.requested_mpn || row.original_mpn,
          );
          return rowKey === key;
        })
      : -1;
    if (index >= 0) {
      const base = result[index];
      result[index] = {
        ...base,
        ...manual,
        line_no: manual.line_no != null ? manual.line_no : base.line_no,
        source_index:
          manual.source_index != null ? manual.source_index : base.source_index,
        matched_line_nos:
          manual.matched_line_nos?.length
            ? manual.matched_line_nos
            : base.matched_line_nos || [],
        price_source: "manual",
      };
    } else {
      result.push(manual);
    }
  }
  return result;
}

async function replacePriceRows(quoteId, rows, preserveManual = true, boardQty = 1) {
  const boards = Math.max(1, Math.round(toNumber(boardQty, 1)));
  const manualRows = preserveManual
    ? (
        await all(
          `SELECT * FROM QuotationComponentPrices
           WHERE quotation_id = ? AND price_source = 'manual'
           ORDER BY id ASC`,
          [quoteId],
        )
      ).map((row) => parsePriceRow(row, boards))
    : [];
  const finalRows = mergeManualRows(rows, manualRows, boards);
  await run(`DELETE FROM QuotationComponentPrices WHERE quotation_id = ?`, [
    quoteId,
  ]);
  const timestamp = nowIso();
  for (const row of finalRows) {
    const quantityTotal = round2(
      toNumber(row.quantity_total) ||
        round2(
          (toNumber(row.quantity_purchased) ||
            toNumber(row.quantity_requested)) *
            boards,
        ),
    );
    await run(
      `INSERT INTO QuotationComponentPrices
       (quotation_id, line_no, source_index, mpn, requested_mpn, original_mpn,
        manufacturer, description, digikey_pn, digikey_unique_id, mouser_pn,
        quantity_requested, quantity_purchased, quantity_total, moq, pack_type, selected_pack_type,
        unit_price_usd, extended_price_usd, availability, quantity_available,
        stock_status, lead_time, lead_weeks, part_status, rohs_status,
        country_of_origin, us_tariff, unit_of_measure, customer_reference,
        reference_designator, product_notes, match_status, matched_line_nos,
        warnings, price_source, image_url, thumbnail_url,
        reference_unit_price_usd, reference_extended_price_usd, reference_moq,
        imported_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteId,
        row.line_no != null ? Number(row.line_no) : null,
        row.source_index != null ? Number(row.source_index) : null,
        row.mpn || "",
        row.requested_mpn || "",
        row.original_mpn || "",
        row.manufacturer || "",
        row.description || "",
        row.digikey_pn || "",
        row.digikey_unique_id || "",
        row.mouser_pn || "",
        toNumber(row.quantity_requested),
        toNumber(row.quantity_purchased),
        quantityTotal,
        toNumber(row.moq),
        row.pack_type || "",
        row.selected_pack_type || "",
        round2(toNumber(row.unit_price_usd)),
        round2(toNumber(row.extended_price_usd)),
        row.availability != null ? Number(row.availability) : null,
        row.quantity_available != null ? Number(row.quantity_available) : null,
        row.stock_status || "",
        row.lead_time || "",
        row.lead_weeks || "",
        row.part_status || "",
        row.rohs_status || "",
        row.country_of_origin || "",
        row.us_tariff || "",
        row.unit_of_measure || "",
        row.customer_reference || "",
        row.reference_designator || "",
        row.product_notes || "",
        row.match_status || "",
        JSON.stringify(Array.isArray(row.matched_line_nos) ? row.matched_line_nos : []),
        JSON.stringify(Array.isArray(row.warnings) ? row.warnings : []),
        row.price_source ||
          (toNumber(row.extended_price_usd) > 0 ? "mylists" : "none"),
        row.image_url || "",
        row.thumbnail_url || row.image_url || "",
        round2(toNumber(row.reference_unit_price_usd)),
        round2(toNumber(row.reference_extended_price_usd)),
        round2(toNumber(row.reference_moq)),
        timestamp,
      ],
    );
  }
}

async function setImportRunning(quoteId, bomHash) {
  const timestamp = nowIso();
  await run(
    `INSERT INTO QuotationComponentImports
      (quotation_id, source, status, started_at, finished_at, error_message,
       bom_hash, my_lists_calls, product_info_calls, retry_count)
     VALUES (?, 'auto', 'running', ?, NULL, NULL, ?, 0, 0, 0)
     ON CONFLICT(quotation_id) DO UPDATE SET
       source = 'auto',
       source_file = '',
       status = 'running',
       started_at = excluded.started_at,
       finished_at = NULL,
       error_message = NULL,
       bom_hash = excluded.bom_hash,
       my_lists_calls = 0,
       product_info_calls = 0,
       mouser_calls = 0,
       retry_count = 0`,
    [quoteId, timestamp, bomHash],
  );
}

async function setImportError(quoteId, message) {
  await run(
    `UPDATE QuotationComponentImports
     SET status = 'error', error_message = ?, finished_at = ?
     WHERE quotation_id = ?`,
    [String(message || "Lỗi lấy giá DigiKey").slice(0, 2000), nowIso(), quoteId],
  );
}

async function saveAutoResult(quoteId, fetched, rows, summary, boardQty = 1) {
  const timestamp = nowIso();
  const totalUsd = round2(summary.total_usd);
  await run("BEGIN");
  try {
    await replacePriceRows(quoteId, rows, true, boardQty);
    await run(
      `INSERT INTO QuotationComponentImports
        (quotation_id, source, source_file, digikey_list_id, digikey_list_name,
         digikey_list_created_at, status, error_message, total_usd, line_count,
         priced_count, matched_count, missing_count, bom_hash, my_lists_calls,
         product_info_calls, mouser_calls, retry_count, quota_remaining, started_at, finished_at,
         imported_at)
       VALUES (?, 'auto', '', ?, ?, ?, 'success', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
       ON CONFLICT(quotation_id) DO UPDATE SET
         source = 'auto',
         source_file = '',
         digikey_list_id = excluded.digikey_list_id,
         digikey_list_name = excluded.digikey_list_name,
         digikey_list_created_at = excluded.digikey_list_created_at,
         status = 'success',
         error_message = NULL,
         total_usd = excluded.total_usd,
         line_count = excluded.line_count,
         priced_count = excluded.priced_count,
         matched_count = excluded.matched_count,
         missing_count = excluded.missing_count,
         bom_hash = excluded.bom_hash,
         my_lists_calls = excluded.my_lists_calls,
         product_info_calls = excluded.product_info_calls,
         mouser_calls = excluded.mouser_calls,
         retry_count = excluded.retry_count,
         quota_remaining = excluded.quota_remaining,
         finished_at = excluded.finished_at,
         imported_at = excluded.imported_at`,
      [
        quoteId,
        fetched.listId,
        fetched.listName,
        timestamp,
        totalUsd,
        summary.line_count,
        summary.priced_count,
        summary.matched_count,
        summary.missing_count,
        summary.bom_hash || "",
        fetched.calls,
        fetched.productInfoCalls || 0,
        fetched.mouserCalls || 0,
        JSON.stringify(quota.getState("mylists")),
        timestamp,
        timestamp,
        timestamp,
      ],
    );
    await run("COMMIT");
  } catch (error) {
    await run("ROLLBACK");
    throw error;
  }
}

async function saveManualResult(quote, sourceFile, rows, summary, exchangeRate) {
  const timestamp = nowIso();
  await run("BEGIN");
  try {
    await replacePriceRows(quote.id, rows, true, quote.board_qty);
    await run(
      `INSERT INTO QuotationComponentImports
        (quotation_id, source, source_file, status, error_message, exchange_rate,
         total_usd, line_count, priced_count, matched_count, missing_count,
         my_lists_calls, product_info_calls, retry_count, started_at, finished_at,
         imported_at)
       VALUES (?, 'manual', ?, 'success', NULL, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)
       ON CONFLICT(quotation_id) DO UPDATE SET
         source = 'manual',
         source_file = excluded.source_file,
         status = 'success',
         error_message = NULL,
         exchange_rate = excluded.exchange_rate,
         total_usd = excluded.total_usd,
         line_count = excluded.line_count,
         priced_count = excluded.priced_count,
         matched_count = excluded.matched_count,
         missing_count = excluded.missing_count,
         my_lists_calls = 0,
         product_info_calls = 0,
         retry_count = 0,
         finished_at = excluded.finished_at,
         imported_at = excluded.imported_at`,
      [
        quote.id,
        sourceFile || "",
        Math.max(0, toNumber(exchangeRate)),
        round2(summary.total_usd),
        summary.line_count,
        summary.priced_count,
        summary.matched_count,
        summary.missing_count,
        timestamp,
        timestamp,
        timestamp,
      ],
    );
    await run("COMMIT");
  } catch (error) {
    await run("ROLLBACK");
    throw error;
  }
}

async function applyProductInfoFallback(rows, boardQty = 1) {
  if (String(process.env.DIGIKEY_PRODUCTINFO_FALLBACK || "1") === "0") {
    return 0;
  }
  const maxCalls = Math.max(
    0,
    Math.min(
      100,
      Number(process.env.DIGIKEY_PRODUCTINFO_MAX_PER_FETCH || 25),
    ),
  );
  if (!maxCalls) return 0;
  const boards = Math.max(1, Math.round(toNumber(boardQty, 1)));

  const seen = new Set();
  let calls = 0;
  for (const row of rows) {
    if (calls >= maxCalls) break;
    if (!Array.isArray(row.warnings)) row.warnings = [];
    const needsPrice = !(toNumber(row.extended_price_usd) > 0);
    const needsPartNumber = !row.digikey_pn;
    const needsImage = !row.image_url && !row.thumbnail_url;
    if (!needsPrice && !needsPartNumber && !needsImage) continue;

    const mpn = row.requested_mpn || row.mpn || row.original_mpn;
    const key = normalizeMpn(mpn);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    try {
      calls += 1;
      const requestedTotal =
        toNumber(row.quantity_total) ||
        toNumber(row.quantity_requested) * boards ||
        1;
      const info = await productInfo.resolveProduct(mpn, requestedTotal);
      if (!info) {
        if (needsPrice) row.warnings.push("ProductInformation không có dữ liệu");
        continue;
      }

      const hasMyListsPrice = !needsPrice && isMyListsPriceRow(row);
      row.mpn = row.mpn || info.mpn || "";
      row.requested_mpn = row.requested_mpn || info.requested_mpn || "";
      row.original_mpn = row.original_mpn || info.original_mpn || "";
      row.manufacturer = row.manufacturer || info.manufacturer || "";
      row.description = row.description || info.description || "";
      row.digikey_pn = row.digikey_pn || info.digikey_pn || "";
      row.digikey_unique_id =
        row.digikey_unique_id || info.digikey_unique_id || "";
      row.pack_type = row.pack_type || info.pack_type || "";
      row.selected_pack_type =
        row.selected_pack_type || info.selected_pack_type || "";
      row.availability = row.availability ?? info.availability;
      row.quantity_available = row.quantity_available ?? info.quantity_available;
      row.stock_status = row.stock_status || info.stock_status || "";
      row.lead_time = row.lead_time || info.lead_time || "";
      row.lead_weeks = row.lead_weeks || info.lead_weeks || "";
      row.part_status = row.part_status || info.part_status || "";
      row.rohs_status = row.rohs_status || info.rohs_status || "";
      row.country_of_origin = row.country_of_origin || info.country_of_origin || "";
      row.us_tariff = row.us_tariff || info.us_tariff || "";
      row.image_url = row.image_url || info.image_url || "";
      row.thumbnail_url =
        row.thumbnail_url || info.thumbnail_url || row.image_url || "";

      if (!hasMyListsPrice) {
        const referenceTotal =
          toNumber(info.quantity_total) ||
          toNumber(info.quantity_purchased) ||
          toNumber(info.quantity_requested);
        const perBoard = round2(referenceTotal / boards);
        const referenceUnit = round2(toNumber(info.unit_price_usd));
        const referenceExtended = round2(referenceUnit * perBoard);
        if (referenceExtended > 0 || referenceUnit > 0) {
          row.reference_unit_price_usd = referenceUnit;
          row.reference_extended_price_usd = referenceExtended;
          row.reference_moq = round2(
            Math.max(0, toNumber(info.moq) / boards),
          );
          row.quantity_total = referenceTotal || row.quantity_total;
          row.quantity_requested = perBoard || row.quantity_requested;
          row.quantity_purchased = perBoard || row.quantity_purchased;
          row.warnings.push(
            "Giá tham khảo ProductInformation (không tính tổng)",
          );
        }
        row.price_source = row.price_source || "none";
      }
    } catch (error) {
      row.warnings.push(
        `ProductInformation: ${errorMessage(error)}`,
      );
      const status = error.response?.status || error.status;
      if (status === 401 || status === 429) break;
    }
  }
  return calls;
}

async function applyMouserFallback(rows, boardQty = 1) {
  if (String(process.env.MOUSER_FALLBACK || "1") === "0") {
    return { calls: 0, applied: 0, errors: [] };
  }
  if (!mouser.isConfigured()) {
    return { calls: 0, applied: 0, errors: [] };
  }
  const maxRows = Math.max(0, Number(process.env.MOUSER_MAX_PER_FETCH || 100));
  if (!maxRows) return { calls: 0, applied: 0, errors: [] };
  const boards = Math.max(1, Math.round(toNumber(boardQty, 1)));

  const requests = [];
  const seen = new Set();
  for (const row of rows) {
    if (requests.length >= maxRows) break;
    if (toNumber(row.extended_price_usd) > 0) continue;
    if (String(row.match_status || "") === "NO_MPN") continue;
    const mpn = row.requested_mpn || row.mpn || row.original_mpn;
    const key = normalizeMpn(mpn);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    requests.push({
      mpn,
      manufacturer: row.manufacturer || "",
      quantity:
        toNumber(row.quantity_total) ||
        toNumber(row.quantity_purchased) * boards ||
        toNumber(row.quantity_requested) * boards ||
        1,
      row,
    });
  }
  if (!requests.length) return { calls: 0, applied: 0, errors: [] };

  let searchResult;
  try {
    searchResult = await mouser.searchParts(requests);
  } catch (error) {
    console.error("[Mouser] Lỗi tìm giá:", error);
    return { calls: 0, applied: 0, errors: [errorMessage(error)] };
  }
  const { results, calls, errors } = searchResult;
  let applied = 0;
  for (const request of requests) {
    const row = request.row;
    if (!Array.isArray(row.warnings)) row.warnings = [];
    const info = results.get(normalizeMpn(request.mpn));
    if (!info) {
      if (errors.length) {
        const message = `Mouser: ${errors[0]}`;
        if (!row.warnings.includes(message)) row.warnings.push(message);
      }
      continue;
    }
    const total = round2(
      toNumber(info.quantity_total) ||
        toNumber(info.quantity_purchased) ||
        toNumber(info.quantity_requested) ||
        request.quantity,
    );
    const perBoard = round2(total / boards);
    row.mpn = row.mpn || info.mpn || "";
    row.requested_mpn = row.requested_mpn || info.requested_mpn || "";
    row.original_mpn = row.original_mpn || info.original_mpn || "";
    row.manufacturer = row.manufacturer || info.manufacturer || "";
    row.description = row.description || info.description || "";
    row.mouser_pn = info.mouser_pn || row.mouser_pn || "";
    row.quantity_requested = perBoard;
    row.quantity_purchased = perBoard;
    row.quantity_total = total;
    row.moq = round2(Math.max(0, toNumber(info.moq) / boards));
    row.unit_price_usd = round2(toNumber(info.unit_price_usd));
    row.extended_price_usd = round2(row.unit_price_usd * perBoard);
    row.availability = info.availability ?? row.availability;
    row.quantity_available = info.quantity_available ?? row.quantity_available;
    row.stock_status = row.stock_status || info.stock_status || "";
    row.lead_time = row.lead_time || info.lead_time || "";
    row.lead_weeks = row.lead_weeks || info.lead_weeks || "";
    row.part_status = row.part_status || info.part_status || "";
    row.rohs_status = row.rohs_status || info.rohs_status || "";
    row.country_of_origin =
      row.country_of_origin || info.country_of_origin || "";
    row.us_tariff = row.us_tariff || info.us_tariff || "";
    row.image_url = row.image_url || info.image_url || "";
    row.thumbnail_url =
      row.thumbnail_url || info.thumbnail_url || row.image_url || "";
    row.price_source = "mouser";
    row.match_status =
      row.match_status === "UNMATCHED" ? "UNMATCHED" : info.match_status;
    for (const warning of info.warnings || []) {
      if (!row.warnings.includes(warning)) row.warnings.push(warning);
    }
    if (!row.warnings.includes("Giá từ Mouser")) {
      row.warnings.push("Giá từ Mouser");
    }
    applied += 1;
  }
  return { calls, applied, errors };
}

async function runAutoFetch({
  username,
  quote,
  items,
  bom,
  bomHash,
  oldListId,
  io,
  digikeyConnected = true,
}) {
  let fetched = {
    listId: "",
    listName: "",
    apiParts: [],
    calls: 0,
    productInfoCalls: 0,
    mouserCalls: 0,
  };
  try {
    if (digikeyConnected) {
      try {
        fetched = await myLists.fetchListPricing(username, quote, bom);
      } catch (digikeyError) {
        if (!mouser.isConfigured()) throw digikeyError;
        console.warn(
          "[DigiKey MyLists] Fetch lỗi, chuyển sang Mouser:",
          digikeyError.message,
        );
        fetched = {
          listId: "",
          listName: "",
          apiParts: [],
          calls: 0,
          productInfoCalls: 0,
          mouserCalls: 0,
          digikeyError: errorMessage(digikeyError),
        };
      }
    } else {
      fetched.digikeyError = "Chưa kết nối DigiKey";
    }

    const stillExists = await get(`SELECT id FROM Quotations WHERE id = ?`, [
      quote.id,
    ]);
    if (!stillExists) {
      if (fetched.listId) {
        try {
          await myLists.deleteList(username, fetched.listId);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    const rows = buildAutoRows(fetched.apiParts || [], bom);
    if (!fetched.digikeyError) {
      fetched.productInfoCalls = await applyProductInfoFallback(rows, quote.board_qty);
    }
    const mouserResult = await applyMouserFallback(rows, quote.board_qty);
    fetched.mouserCalls = mouserResult.calls;

    if (fetched.digikeyError) {
      for (const row of rows) {
        if (toNumber(row.extended_price_usd) > 0) continue;
        if (!Array.isArray(row.warnings)) row.warnings = [];
        row.warnings.push(`DigiKey: ${fetched.digikeyError}`);
      }
    }

    const summary = summarizeRows(rows);
    summary.bom_hash = bomHash;
    await saveAutoResult(quote.id, fetched, rows, summary, quote.board_qty);
    await recalculateQuoteTotals(quote.id);

    if (!fetched.digikeyError && oldListId && oldListId !== fetched.listId) {
      try {
        await myLists.deleteList(username, oldListId);
      } catch (error) {
        console.warn(
          "[DigiKey MyLists] Không xoá được list cũ:",
          error.message,
        );
      }
    }

    await writeAudit(
      "QuotationComponentPrice",
      quote.id,
      "fetch_digikey",
      null,
      {
        list_id: fetched.listId,
        total_usd: summary.total_usd,
        line_count: summary.line_count,
        mouser_calls: fetched.mouserCalls,
        digikey_error: fetched.digikeyError || null,
      },
      username,
    );
    if (io) {
      io.emit("QuotationComponentPricesUpdate", {
        quotation_id: quote.id,
        status: "success",
      });
      io.emit("QuotationUpdate", { quotation_id: quote.id });
    }
  } catch (error) {
    console.error("[DigiKey MyLists] Fetch lỗi:", error);
    if (fetched?.listId) {
      try {
        await myLists.deleteList(username, fetched.listId);
      } catch {
        /* ignore */
      }
    }
    await setImportError(quote.id, errorMessage(error));
    await writeAudit(
      "QuotationComponentPrice",
      quote.id,
      "fetch_digikey_error",
      null,
      { error: errorMessage(error) },
      username,
    );
    if (io) {
      io.emit("QuotationComponentPricesUpdate", {
        quotation_id: quote.id,
        status: "error",
      });
    }
  }
}

async function buildPreviewRows({ username, items, boardQty, priceBookId, priceAdjustPercent = 0 }) {
  const fakeQuote = {
    id: "preview",
    quote_no: "PREVIEW",
    project_name: "Preview",
    board_qty: boardQty,
  };
  const bom = buildBomLines(items, boardQty);
  if (!bom.lines.length) {
    const error = new Error("BOM không có linh kiện có MPN để lấy giá.");
    error.status = 400;
    throw error;
  }
  const status = await oauth.getStatus(username);
  const digikeyConnected = Boolean(status.connected);
  const mouserConfigured = mouser.isConfigured();
  if (!digikeyConnected && !mouserConfigured) {
    const error = new Error("Chưa kết nối DigiKey và chưa cấu hình Mouser.");
    error.status = 409;
    error.code = "DIGIKEY_NOT_CONNECTED";
    throw error;
  }
  let fetched = {
    listId: "",
    listName: "",
    apiParts: [],
    calls: 0,
    productInfoCalls: 0,
    mouserCalls: 0,
  };
  let listIdForCleanup = "";
  try {
    if (digikeyConnected) {
      try {
        fetched = await myLists.fetchListPricing(username, fakeQuote, bom);
        listIdForCleanup = fetched.listId || "";
      } catch (digikeyError) {
        if (!mouserConfigured) throw digikeyError;
        fetched = {
          listId: "",
          listName: "",
          apiParts: [],
          calls: 0,
          productInfoCalls: 0,
          mouserCalls: 0,
          digikeyError: errorMessage(digikeyError),
        };
      }
    } else {
      fetched.digikeyError = "Chưa kết nối DigiKey";
    }
    const rows = buildAutoRows(fetched.apiParts || [], bom);
    if (!fetched.digikeyError) {
      fetched.productInfoCalls = await applyProductInfoFallback(rows, boardQty);
    }
    const mouserResult = await applyMouserFallback(rows, boardQty);
    fetched.mouserCalls = mouserResult.calls;
    if (fetched.digikeyError) {
      for (const row of rows) {
        if (toNumber(row.extended_price_usd) > 0) continue;
        if (!Array.isArray(row.warnings)) row.warnings = [];
        row.warnings.push(`DigiKey: ${fetched.digikeyError}`);
      }
    }
    const taxedRows = await applyPreviewComponentTaxes(priceBookId, items, rows);
    const bomHash = computeBomHash(bom);
    const adjustedRows = applyPriceAdjustToRows(
      taxedRows,
      Number(priceAdjustPercent) || 0,
    );
    const summary = summarizeRows(adjustedRows);
    summary.bom_hash = bomHash;
    const timestamp = nowIso();
    const result = {
      prices: adjustedRows,
      import: {
        source: "auto",
        source_file: "",
        digikey_list_id: fetched.listId || "",
        digikey_list_name: fetched.listName || "",
        digikey_list_created_at: timestamp,
        status: "success",
        error_message: fetched.digikeyError || null,
        total_usd: summary.total_usd,
        reference_total_usd: summary.reference_total_usd,
        line_count: summary.line_count,
        priced_count: summary.priced_count,
        matched_count: summary.matched_count,
        missing_count: summary.missing_count,
        no_price_count: summary.no_price_count,
        bom_hash: bomHash,
        my_lists_calls: fetched.calls,
        product_info_calls: fetched.productInfoCalls || 0,
        mouser_calls: fetched.mouserCalls || 0,
        retry_count: 0,
        quota_remaining: JSON.stringify(quota.getState("mylists")),
        started_at: timestamp,
        finished_at: timestamp,
        imported_at: timestamp,
      },
      digikey_status: status,
      mouser_status: { configured: mouserConfigured },
      summary,
      listId: fetched.listId || "",
    };
    if (fetched.listId) {
      await myLists.deleteList(username, fetched.listId).catch(() => {});
      result.import.digikey_list_id_deleted = true;
    }
    return result;
  } catch (error) {
    if (listIdForCleanup) {
      await myLists.deleteList(username, listIdForCleanup).catch(() => {});
    }
    throw error;
  }
}

module.exports = (io) => ({
  async previewFetch(req, res) {
    try {
      const username = getCaller(req).username;
      const body = req.body || {};
      const items = Array.isArray(body.items) ? body.items : [];
      const boardQty = Math.max(1, Math.round(toNumber(body.board_qty, 1)));
      const priceBookId = body.price_book_id ? Number(body.price_book_id) : null;
      const priceAdjustPercent = Number(body.price_adjust_percent) || 0;
      if (!items.length) {
        return res.status(400).json({ error: "Chưa có dòng BOM nào để lấy giá linh kiện" });
      }
      const result = await buildPreviewRows({
        username,
        items,
        boardQty,
        priceBookId,
        priceAdjustPercent,
      });
      res.json({
        status: "success",
        prices: result.prices,
        import: {
          ...result.import,
          exchange_rate: Math.max(0, toNumber(body.exchange_rate)),
        },
        digikey_status: result.digikey_status,
        mouser_status: result.mouser_status,
        summary: result.summary,
        quota: quota.getSummary(),
      });
    } catch (error) {
      res.status(error.status || 500).json({
        code: error.code,
        error: errorMessage(error),
      });
    }
  },

  async get(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const username = getCaller(req).username;
      const quote = await getQuote(quoteId);
      if (!quote) return res.status(404).json({ error: "Không tìm thấy báo giá" });
      const importRow = await getImportRow(quoteId);
      const prices = await getPriceRows(quoteId, quote.board_qty);
      const summary = summarizeRows(prices);
      if (importRow) {
        importRow.total_usd = summary.total_usd;
        importRow.reference_total_usd = summary.reference_total_usd;
        importRow.line_count = summary.line_count;
        importRow.priced_count = summary.priced_count;
        importRow.missing_count = summary.missing_count;
        importRow.no_price_count = summary.no_price_count;
      }
      const digikeyStatus = username
        ? await oauth.getStatus(username)
        : { configured: false, connected: false };
      res.json({
        quote,
        import: importRow,
        prices,
        digikey_status: digikeyStatus,
        mouser_status: { configured: mouser.isConfigured() },
        quota: quota.getSummary(),
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async fetchDigiKey(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const username = getCaller(req).username;
      const quote = await getQuote(quoteId);
      if (!quote) return res.status(404).json({ error: "Không tìm thấy báo giá" });

      const status = await oauth.getStatus(username);
      const mouserConfigured = mouser.isConfigured();
      if (!status.connected && !mouserConfigured) {
        return res.status(409).json({
          code: "DIGIKEY_NOT_CONNECTED",
          error: "Chưa kết nối DigiKey và chưa cấu hình Mouser.",
        });
      }

      const items = await getQuoteItems(quoteId);
      const bom = buildBomLines(items, quote.board_qty);
      if (!bom.lines.length) {
        return res.status(400).json({
          error: "BOM không có linh kiện có MPN để lấy giá.",
        });
      }

      const existing = await getImportRow(quoteId);
      if (existing?.status === "running" && existing.started_at) {
        const started = Date.parse(existing.started_at);
        if (Number.isFinite(started) && Date.now() - started < 15 * 60 * 1000) {
          return res.status(409).json({
            code: "DIGIKEY_FETCH_RUNNING",
            error: "Đang lấy giá DigiKey cho báo giá này.",
          });
        }
      }

      const bomHash = computeBomHash(bom);
      const force = Boolean(req.body?.force);
      const ttlHours = Math.max(
        1,
        Number(process.env.DIGIKEY_COMPONENT_AUTO_REFRESH_HOURS || 24),
      );
      if (!force && existing?.status === "success" && existing.bom_hash === bomHash) {
        const importedAt = Date.parse(existing.imported_at || "");
        if (
          Number.isFinite(importedAt) &&
          Date.now() - importedAt < ttlHours * 3600000
        ) {
          return res.json({
            status: "success",
            skipped: true,
            import: existing,
            message: "BOM chưa thay đổi, dùng giá đã lấy gần nhất.",
          });
        }
      }

      const oldListId = existing?.digikey_list_id || "";
      await setImportRunning(quoteId, bomHash);
      if (io) {
        io.emit("QuotationComponentPricesUpdate", {
          quotation_id: quoteId,
          status: "running",
        });
      }

      setImmediate(() => {
        runAutoFetch({
          username,
          quote,
          items,
          bom,
          bomHash,
          oldListId,
          io,
          digikeyConnected: Boolean(status.connected),
        }).catch((error) => {
          console.error("[DigiKey MyLists] Background error:", error);
        });
      });

      res.status(202).json({ status: "running" });
    } catch (error) {
      res.status(500).json({ error: errorMessage(error) });
    }
  },

  async importManual(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const username = getCaller(req).username;
      const quote = await getQuote(quoteId);
      if (!quote) return res.status(404).json({ error: "Không tìm thấy báo giá" });
      if (!req.file?.buffer) {
        return res.status(400).json({ error: "Chưa chọn file myLists.xlsx" });
      }

      const items = await getQuoteItems(quoteId);
      const parsed = buildManualRows(req.file.buffer, items, quote.board_qty);
      const summary = summarizeRows(parsed.rows);
      const existing = await getImportRow(quoteId);
      const exchangeRate =
        req.body?.exchange_rate != null
          ? toNumber(req.body.exchange_rate)
          : toNumber(existing?.exchange_rate);

      await saveManualResult(
        quote,
        req.file.originalname,
        parsed.rows,
        summary,
        exchangeRate,
      );
      await recalculateQuoteTotals(quoteId);
      await writeAudit(
        "QuotationComponentPrice",
        quoteId,
        "import_manual",
        null,
        {
          file: req.file.originalname,
          total_usd: summary.total_usd,
          line_count: summary.line_count,
        },
        username,
      );
      if (io) {
        io.emit("QuotationComponentPricesUpdate", {
          quotation_id: quoteId,
          status: "success",
        });
        io.emit("QuotationUpdate", { quotation_id: quoteId });
      }

      const importRow = await getImportRow(quoteId);
      const prices = await getPriceRows(quoteId, quote.board_qty);
      res.json({ import: importRow, prices });
    } catch (error) {
      res.status(400).json({ error: errorMessage(error) });
    }
  },

  async saveManual(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const priceId = req.params.priceId
        ? Number(req.params.priceId)
        : null;
      const username = getCaller(req).username;
      const quote = await getFullQuote(quoteId);
      if (!quote) return res.status(404).json({ error: "Không tìm thấy báo giá" });
      if (["Chấp nhận", "Từ chối"].includes(quote.status)) {
        return res.status(400).json({ error: "Báo giá đã chốt, không thể sửa" });
      }

      const body = req.body || {};
      const mpn = String(body.mpn ?? "").trim();
      if (!mpn) return res.status(400).json({ error: "Vui lòng nhập MPN" });

      const quantity = toNumber(
        body.quantity_per_board ??
          body.quantity_purchased ??
          body.quantity_requested,
      );
      if (!(quantity > 0)) {
        return res.status(400).json({ error: "SL mua/board phải lớn hơn 0" });
      }

      const unitPrice = Math.max(0, toNumber(body.unit_price_usd));
      const existingRate = await getImportRow(quoteId);
      const exchangeRate =
        body.exchange_rate != null
          ? Math.max(0, toNumber(body.exchange_rate))
          : Math.max(0, toNumber(existingRate?.exchange_rate));
      if (!(exchangeRate > 0)) {
        return res.status(400).json({
          error: "Vui lòng nhập tỷ giá trong tab Giá linh kiện trước khi lưu",
        });
      }

      let existing = null;
      if (priceId != null) {
        if (!Number.isFinite(priceId)) {
          return res.status(400).json({ error: "Mã dòng giá không hợp lệ" });
        }
        const raw = await get(
          `SELECT * FROM QuotationComponentPrices
           WHERE id = ? AND quotation_id = ?`,
          [priceId, quoteId],
        );
        if (!raw) {
          return res.status(404).json({ error: "Không tìm thấy dòng giá" });
        }
        existing = parsePriceRow(raw, quote.board_qty);
      } else {
        const key = normalizeMpn(mpn);
        if (key) {
          existing =
            (await getPriceRows(quoteId, quote.board_qty)).find((row) => {
              const rowKey = normalizeMpn(
                row.mpn || row.requested_mpn || row.original_mpn,
              );
              return rowKey === key;
            }) || null;
        }
      }

      const key = normalizeMpn(mpn);
      const existingKey = normalizeMpn(
        existing?.mpn || existing?.requested_mpn || existing?.original_mpn,
      );
      const sameMpn = Boolean(existing && existingKey && existingKey === key);
      const items = await getQuoteItems(quoteId);
      const { line, lineNos } = findBomMatch(
        items,
        mpn,
        sameMpn ? existing : null,
        sameMpn,
        quote.board_qty,
      );

      const warnings = ["Giá nhập thủ công"];
      if (!lineNos.length) warnings.push("Không khớp dòng BOM");

      const availabilityRaw = body.availability;
      const availability =
        availabilityRaw == null || availabilityRaw === ""
          ? existing?.availability ?? null
          : Math.round(toNumber(availabilityRaw));
      const moq =
        body.moq == null || body.moq === ""
          ? toNumber(existing?.moq)
          : Math.max(0, toNumber(body.moq));

      const row = {
        line_no: existing?.line_no != null ? Number(existing.line_no) : line?.line_no ?? null,
        source_index: existing?.source_index != null ? Number(existing.source_index) : null,
        mpn,
        requested_mpn: existing?.requested_mpn || mpn,
        original_mpn: existing?.original_mpn || mpn,
        manufacturer: String(body.manufacturer ?? existing?.manufacturer ?? "").trim(),
        description: String(
          body.description ?? existing?.description ?? line?.description ?? "",
        ).trim(),
        quantity_requested: quantity,
        quantity_purchased: quantity,
        quantity_total: round2(quantity * Math.max(1, Math.round(toNumber(quote.board_qty, 1)))),
        moq: round2(moq),
        unit_price_usd: round2(unitPrice),
        extended_price_usd: round2(quantity * unitPrice),
        availability,
        stock_status: String(body.stock_status ?? existing?.stock_status ?? "").trim(),
        reference_designator: String(
          body.reference_designator ??
            existing?.reference_designator ??
            line?.reference_designator ??
            "",
        ).trim(),
        product_notes: String(body.product_notes ?? existing?.product_notes ?? "").trim(),
        match_status: lineNos.length ? "MATCHED" : "UNMATCHED",
        matched_line_nos: lineNos,
        warnings,
        price_source: "manual",
        imported_at: nowIso(),
      };

      await run("BEGIN");
      try {
        await ensureImportRow(quoteId, exchangeRate);
        let saved;
        if (existing?.id) {
          await run(
            `UPDATE QuotationComponentPrices
             SET line_no = ?, source_index = ?, mpn = ?, requested_mpn = ?,
                  original_mpn = ?, manufacturer = ?, description = ?,
                  quantity_requested = ?, quantity_purchased = ?, quantity_total = ?, moq = ?,
                  unit_price_usd = ?, extended_price_usd = ?, availability = ?,
                 stock_status = ?, reference_designator = ?, product_notes = ?,
                 match_status = ?, matched_line_nos = ?, warnings = ?,
                 price_source = ?, imported_at = ?
             WHERE id = ? AND quotation_id = ?`,
            [
              row.line_no,
              row.source_index,
              row.mpn,
              row.requested_mpn,
              row.original_mpn,
              row.manufacturer,
              row.description,
              row.quantity_requested,
              row.quantity_purchased,
              row.quantity_total,
              row.moq,
              row.unit_price_usd,
              row.extended_price_usd,
              row.availability,
              row.stock_status,
              row.reference_designator,
              row.product_notes,
              row.match_status,
              JSON.stringify(row.matched_line_nos),
              JSON.stringify(row.warnings),
              row.price_source,
              row.imported_at,
              existing.id,
              quoteId,
            ],
          );
          saved = { ...row, id: existing.id, quotation_id: quoteId };
        } else {
          const result = await run(
            `INSERT INTO QuotationComponentPrices
              (quotation_id, line_no, source_index, mpn, requested_mpn,
               original_mpn, manufacturer, description, quantity_requested,
               quantity_purchased, quantity_total, moq, unit_price_usd, extended_price_usd,
               availability, stock_status, reference_designator, product_notes,
               match_status, matched_line_nos, warnings, price_source, imported_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              quoteId,
              row.line_no,
              row.source_index,
              row.mpn,
              row.requested_mpn,
              row.original_mpn,
              row.manufacturer,
              row.description,
              row.quantity_requested,
              row.quantity_purchased,
              row.quantity_total,
              row.moq,
              row.unit_price_usd,
              row.extended_price_usd,
              row.availability,
              row.stock_status,
              row.reference_designator,
              row.product_notes,
              row.match_status,
              JSON.stringify(row.matched_line_nos),
              JSON.stringify(row.warnings),
              row.price_source,
              row.imported_at,
            ],
          );
          saved = { ...row, id: result.lastID, quotation_id: quoteId };
        }

        const sync = await syncManualPriceToBom({
          quote,
          priceRow: saved,
          exchangeRate,
        });
        const updatedQuote = await recalculateQuoteTotals(quoteId);
        await run("COMMIT");

        await writeAudit(
          "QuotationComponentPrice",
          quoteId,
          existing?.id ? "manual_update" : "manual_add",
          existing,
          { ...saved, exchange_rate: exchangeRate },
          username,
        );
        if (io) {
          io.emit("QuotationComponentPricesUpdate", {
            quotation_id: quoteId,
            status: "success",
          });
          io.emit("QuotationUpdate", { quotation_id: quoteId });
        }

        const prices = await getPriceRows(quoteId, quote.board_qty);
        res.json({
          price: saved,
          prices,
          items: sync.items,
          skipped: sync.skipped,
          quote: updatedQuote,
          bom_updated_count: sync.items.length,
        });
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
    } catch (error) {
      res.status(400).json({ error: errorMessage(error) });
    }
  },

  async updateExchangeRate(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const rate = Math.max(0, toNumber(req.body?.exchange_rate));
      const existing = await getImportRow(quoteId);
      if (!existing) {
        return res.status(404).json({ error: "Chưa có dữ liệu giá linh kiện" });
      }
      await run(
        `UPDATE QuotationComponentImports SET exchange_rate = ? WHERE quotation_id = ?`,
        [rate, quoteId],
      );
      await recalculateQuoteTotals(quoteId);
      await writeAudit(
        "QuotationComponentPrice",
        quoteId,
        "exchange_rate_update",
        { exchange_rate: Number(existing.exchange_rate) || 0 },
        { exchange_rate: rate },
        getCaller(req).username,
      );
      if (io) io.emit("QuotationUpdate", { quotation_id: quoteId });
      res.json({ exchange_rate: rate });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updatePriceAdjust(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const quote = await getFullQuote(quoteId);
      if (!quote) {
        return res.status(404).json({ error: "Không tìm thấy báo giá" });
      }
      const raw = Number(req.body?.price_adjust_percent);
      const percent = Number.isFinite(raw) ? Math.max(-100, raw) : 0;
      const before = Number(quote.price_adjust_percent) || 0;
      await run(
        `UPDATE Quotations SET price_adjust_percent = ?, updated_at = ? WHERE id = ?`,
        [percent, nowIso(), quoteId],
      );
      await recalculateQuoteTotals(quoteId);
      await writeAudit(
        "QuotationComponentPrice",
        quoteId,
        "price_adjust_update",
        { price_adjust_percent: before },
        { price_adjust_percent: percent },
        getCaller(req).username,
      );
      if (io) io.emit("QuotationUpdate", { quotation_id: quoteId });
      res.json({ price_adjust_percent: percent });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async remove(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const username = getCaller(req).username;
      const existing = await getImportRow(quoteId);
      if (!existing) return res.json({ message: "Không có dữ liệu để xoá" });
      await run("BEGIN");
      try {
        await run(
          `DELETE FROM QuotationComponentPrices WHERE quotation_id = ?`,
          [quoteId],
        );
        await run(
          `DELETE FROM QuotationComponentImports WHERE quotation_id = ?`,
          [quoteId],
        );
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
      await recalculateQuoteTotals(quoteId);
      await writeAudit(
        "QuotationComponentPrice",
        quoteId,
        "delete",
        existing,
        null,
        username,
      );
      if (existing.digikey_list_id) {
        try {
          await myLists.deleteList(username, existing.digikey_list_id);
        } catch (error) {
          console.warn(
            "[DigiKey MyLists] Không xoá được list khi xoá dữ liệu:",
            error.message,
          );
        }
      }
      if (io) {
        io.emit("QuotationComponentPricesUpdate", {
          quotation_id: quoteId,
          status: "deleted",
        });
        io.emit("QuotationUpdate", { quotation_id: quoteId });
      }
      res.json({ message: "Đã xoá dữ liệu giá linh kiện" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async export(req, res) {
    try {
      const quoteId = Number(req.params.id);
      const quote = await getQuote(quoteId);
      if (!quote) return res.status(404).json({ error: "Không tìm thấy báo giá" });
      const importRow = await getImportRow(quoteId);
      const prices = applyPriceAdjustToRows(
        await getPriceRows(quoteId, quote.board_qty),
        quote.price_adjust_percent,
      );
      if (!prices.length) {
        return res.status(400).json({ error: "Chưa có dữ liệu giá linh kiện" });
      }
      const summary = summarizeRows(prices);
      if (importRow) {
        importRow.total_usd = summary.total_usd;
        importRow.reference_total_usd = summary.reference_total_usd;
        importRow.line_count = summary.line_count;
        importRow.priced_count = summary.priced_count;
        importRow.missing_count = summary.missing_count;
        importRow.no_price_count = summary.no_price_count;
      }
      const buffer = await buildComponentPriceWorkbook(
        quote,
        importRow,
        prices,
      );
      const filename = `GiaLinhKien_${String(quote.quote_no || quote.id).replace(
        /[^\w-]/g,
        "_",
      )}.xlsx`;
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
});
