const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const JSZip = require("jszip");
const { normalizeMpn, isMyListsPriceRow, toNumber } = require("./digikeyComponentPricing.js");

const TEMPLATE_PATH = path.join(__dirname, "..", "templates", "customer-quote-template.xlsx");
const DRAWING_PATH = "xl/drawings/drawing1.xml";
const COMPANY_INFO = [
  "CÔNG TY TNHH THƯƠNG MẠI SẢN XUẤT SIÊU THUẬT",
  "Mã số thuế: 0 3 1 0 5 4 4 9 5 5",
  "Trụ sở: 95/10 Phạm Văn Hai, P.Tân Sơn Hòa, TP.HCM",
  "Chi nhánh: 12B TL 07, Phường An Phú Đông, TP.HCM",
  "Điện thoại: (028) 2210 6822 – Fax: (028) 2253 3691",
];

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function formatVnd(value) {
  return new Intl.NumberFormat("en-US").format(Math.round(Number(value) || 0));
}

function formatDateVN(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `Ngày ${String(d.getDate()).padStart(2, "0")} tháng ${String(d.getMonth() + 1).padStart(2, "0")} năm ${d.getFullYear()}`;
}

function cloneValue(value) {
  if (value == null || typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value));
}

function copyCellStyle(source, target) {
  if (source.font) target.font = { ...source.font };
  if (source.fill) target.fill = { ...source.fill };
  if (source.alignment) target.alignment = { ...source.alignment };
  if (source.border) target.border = JSON.parse(JSON.stringify(source.border));
  if (source.numFmt) target.numFmt = source.numFmt;
}

function snapshotRows(ws, startRow, endRow, maxCol = 15) {
  const rows = [];
  for (let r = startRow; r <= endRow; r++) {
    const source = ws.getRow(r);
    const cells = [];
    for (let c = 1; c <= maxCol; c++) {
      const cell = source.getCell(c);
      cells.push({
        value: cloneValue(cell.value),
        font: cell.font ? { ...cell.font } : undefined,
        fill: cell.fill ? { ...cell.fill } : undefined,
        alignment: cell.alignment ? { ...cell.alignment } : undefined,
        border: cell.border ? JSON.parse(JSON.stringify(cell.border)) : undefined,
        numFmt: cell.numFmt,
      });
    }
    rows.push({ height: source.height, cells });
  }
  return rows;
}

function applySnapshotRow(ws, rowNum, snapshot) {
  const row = ws.getRow(rowNum);
  row.height = snapshot.height;
  for (let c = 0; c < snapshot.cells.length; c++) {
    const source = snapshot.cells[c];
    const target = row.getCell(c + 1);
    target.value = cloneValue(source.value);
    copyCellStyle(source, target);
  }
}

function clearRows(ws, startRow, endRow, maxCol = 15) {
  for (let r = startRow; r <= endRow; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= maxCol; c++) {
      const cell = row.getCell(c);
      cell.value = null;
      cell.style = {};
    }
    row.height = undefined;
  }
}

function truncateRows(ws, keepCount) {
  const keep = Math.max(0, keepCount);
  if (ws._rows.length > keep) ws._rows.splice(keep);
}

function setLabeledText(cell, label, value, boldLabel = false) {
  const runs = [];
  if (label) {
    runs.push(
      boldLabel
        ? {
            font: { bold: true, size: 11, name: "Times New Roman" },
            text: label,
          }
        : { text: label },
    );
  }
  runs.push({ text: String(value ?? "") });
  cell.value = { richText: runs };
}

const PCB_COST_ALIASES = ["PCB", "PCA"];
const PCBA_COST_ALIASES = ["PCBA", "PCAB"];

function normalizeCostName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function getCostTotalByAliases(costLines, aliases) {
  const normalizedAliases = aliases.map(normalizeCostName);
  return (costLines || [])
    .filter((line) => {
      const name = normalizeCostName(line.name);
      return normalizedAliases.some((alias) => name === alias || name.endsWith(alias));
    })
    .reduce((sum, line) => sum + (toNumber(line.amount) || 0), 0);
}

function getStoredLineTotalPerBoard(item, boardQty, isBoardLayout = false) {
  const boards = Math.max(1, toNumber(boardQty) || 1);
  const lineTotal = toNumber(item.line_total) || 0;
  if (lineTotal > 0) {
    return isBoardLayout ? lineTotal : lineTotal / boards;
  }

  const qty = toNumber(item.quantity_per_board) || 0;
  const price = toNumber(item.unit_price) || 0;
  if (!qty || !price) return 0;

  switch (String(item.unit || "").toLowerCase()) {
    case "pad":
      return qty * (toNumber(item.pad_count) || 0) * price;
    case "chan":
    case "moi":
      return qty * (toNumber(item.pin_count) || 0) * price;
    case "board":
    case "fixed":
      return price;
    default:
      return qty * price;
  }
}

function buildPl1Data(bundle) {
  const { items, component_import, component_prices } = bundle;
  const exchangeRate = toNumber(component_import?.exchange_rate) || 0;
  const boardQty = Math.max(1, toNumber(bundle.quote?.board_qty) || 1);
  const isBoardLayout = toNumber(bundle.quote?.nre_exchange_rate) > 0;

  const priceMap = new Map();
  for (const p of component_prices || []) {
    if (!isMyListsPriceRow(p)) continue;
    const mpn = normalizeMpn(p.mpn || "");
    if (mpn && !priceMap.has(mpn)) {
      const qtyReq = toNumber(p.quantity_requested) || 1;
      const extUsd = toNumber(p.extended_price_usd) || 0;
      const unitUsd = qtyReq > 0 ? extUsd / qtyReq : toNumber(p.unit_price_usd) || 0;
      priceMap.set(mpn, {
        manufacturer: p.manufacturer || "",
        unitUsd,
        extendedUsd: extUsd,
      });
    }
  }

  const groups = new Map();
  for (const item of items || []) {
    if (Number(item.dnp) === 1) continue;
    const mpn = normalizeMpn(item.mpn || "");
    if (!mpn) continue;
    if (!groups.has(mpn)) {
      groups.set(mpn, {
        mpn,
        group_name: item.group_name || "",
        description: item.description || "",
        manufacturer: item.manufacturer || "",
        manufacturer2: item.manufacturer2 || "",
        manufacturer3: item.manufacturer3 || "",
        mpn2: item.mpn2 || "",
        mpn3: item.mpn3 || "",
        designators: [],
        qtyPerBoard: 0,
        storedLineTotalPerBoard: 0,
        unit: item.unit || "Chiếc",
      });
    }
    const g = groups.get(mpn);
    if (item.designator) g.designators.push(item.designator);
    g.qtyPerBoard += toNumber(item.quantity_per_board) || 0;
    g.storedLineTotalPerBoard += getStoredLineTotalPerBoard(
      item,
      boardQty,
      isBoardLayout,
    );
    if (!g.manufacturer && item.manufacturer) g.manufacturer = item.manufacturer;
    if (!g.manufacturer2 && item.manufacturer2) g.manufacturer2 = item.manufacturer2;
    if (!g.manufacturer3 && item.manufacturer3) g.manufacturer3 = item.manufacturer3;
    if (!g.mpn2 && item.mpn2) g.mpn2 = item.mpn2;
    if (!g.mpn3 && item.mpn3) g.mpn3 = item.mpn3;
  }

  const rows = [];
  let vtlkTotal = 0;
  for (const [, g] of groups) {
    const priceInfo = priceMap.get(g.mpn);
    const mfr1 = g.manufacturer || (priceInfo ? priceInfo.manufacturer : "");
    const unitUsd = priceInfo ? priceInfo.unitUsd : 0;
    const extendedUsd = priceInfo ? priceInfo.extendedUsd || 0 : 0;
    const hasDigiKeyPrice = (extendedUsd > 0 || unitUsd > 0) && exchangeRate > 0;

    let lineTotal;
    let unitVnd;
    if (hasDigiKeyPrice) {
      lineTotal = Math.round(
        (extendedUsd > 0 ? extendedUsd : g.qtyPerBoard * unitUsd) * exchangeRate,
      );
      unitVnd = g.qtyPerBoard > 0 ? lineTotal / g.qtyPerBoard : unitUsd * exchangeRate;
    } else {
      lineTotal = Math.round(g.storedLineTotalPerBoard);
      unitVnd = g.qtyPerBoard > 0 ? lineTotal / g.qtyPerBoard : 0;
    }
    vtlkTotal += lineTotal;
    rows.push({
      chungLoai: g.group_name || "",
      moTa: g.description || "",
      mfr1,
      ma1: g.mpn,
      mfr2: g.manufacturer2 || "",
      ma2: g.mpn2 || "",
      mfr3: g.manufacturer3 || "",
      ma3: g.mpn3 || "",
      qtyPerBoard: g.qtyPerBoard,
      donVi: "Chiếc",
      viTri: g.designators.join(", "),
      donGia: unitVnd,
      thanhTien: lineTotal,
    });
  }

  const customSeen = new Set();
  for (const p of component_prices || []) {
    if (!isMyListsPriceRow(p)) continue;
    const mpn = normalizeMpn(p.mpn || "");
    if (!mpn || groups.has(mpn) || customSeen.has(mpn)) continue;
    customSeen.add(mpn);
    const qtyPerBoard = Math.max(1, toNumber(p.quantity_requested) || 1);
    const extendedUsd = Math.max(0, toNumber(p.extended_price_usd));
    const lineTotal =
      exchangeRate > 0 ? Math.round(extendedUsd * exchangeRate) : 0;
    const unitVnd = qtyPerBoard > 0 ? lineTotal / qtyPerBoard : 0;
    vtlkTotal += lineTotal;
    rows.push({
      chungLoai: "",
      moTa: p.description || "",
      mfr1: p.manufacturer || "",
      ma1: p.mpn || "",
      mfr2: "",
      ma2: "",
      mfr3: "",
      ma3: "",
      qtyPerBoard,
      donVi: "Chiếc",
      viTri: p.reference_designator || "",
      donGia: unitVnd,
      thanhTien: lineTotal,
    });
  }
  return { rows, vtlkTotal };
}

function resolveVatPercent() {
  return 8;
}

async function loadCompanyHeaderAnchors() {
  const templateBuffer = await fs.promises.readFile(TEMPLATE_PATH);
  const zip = await JSZip.loadAsync(templateBuffer);
  const drawing = zip.file(DRAWING_PATH);
  if (!drawing) return [];
  const xml = await drawing.async("string");
  const anchors = xml.match(/<xdr:twoCellAnchor[\s\S]*?<\/xdr:twoCellAnchor>/g) || [];
  return anchors.filter((anchor) => /Straight Connector|TextBox/.test(anchor));
}

function applyCompanyInfoFallback(ws) {
  COMPANY_INFO.forEach((text, index) => {
    const cell = ws.getCell(`D${index + 1}`);
    if (!cell.value) cell.value = text;
  });
}

async function injectCompanyHeader(buffer, anchors) {
  if (!anchors.length) return buffer;
  const zip = await JSZip.loadAsync(buffer);
  const drawing = zip.file(DRAWING_PATH);
  if (!drawing) return buffer;
  let xml = await drawing.async("string");
  const existing = xml.match(/<xdr:twoCellAnchor[\s\S]*?<\/xdr:twoCellAnchor>/g) || [];
  for (const anchor of existing) {
    if (/Straight Connector|TextBox/.test(anchor)) {
      xml = xml.replace(anchor, "");
    }
  }
  xml = xml.replace("</xdr:wsDr>", `${anchors.join("")}</xdr:wsDr>`);
  zip.file(DRAWING_PATH, xml);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

async function stripInvalidWorkbookParts(buffer) {
  const zip = await JSZip.loadAsync(buffer);

  const workbookFile = zip.file("xl/workbook.xml");
  if (workbookFile) {
    const workbookXml = (await workbookFile.async("string")).replace(
      /<definedNames\b[^>]*>([\s\S]*?)<\/definedNames>/g,
      (_match, body) => {
        const definitions = body.match(/<definedName\b[\s\S]*?<\/definedName>/g) || [];
        const valid = definitions.filter((definition) =>
          /name="_xlnm\./.test(definition),
        );
        return valid.length ? `<definedNames>${valid.join("")}</definedNames>` : "";
      },
    );
    zip.file("xl/workbook.xml", workbookXml);
  }

  const sheetFiles = Object.keys(zip.files).filter((name) =>
    /^xl\/worksheets\/sheet\d+\.xml$/.test(name),
  );
  for (const name of sheetFiles) {
    const sheetXml = (await zip.file(name).async("string"))
      .replace(/<conditionalFormatting\b[^>]*\/>/g, "")
      .replace(/<conditionalFormatting\b[^>]*>[\s\S]*?<\/conditionalFormatting>/g, "");
    zip.file(name, sheetXml);
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function writeQuoteRows(quoteWs, summaries, productStartRow) {
  const templateRows = snapshotRows(quoteWs, 20, 44, 15);
  const productStyle = templateRows[0];
  const summaryStyles = templateRows.slice(4, 7);
  const subtotalAmount = summaries.reduce(
    (sum, summary) => sum + (toNumber(summary.amount) || 0),
    0,
  );
  const vatPercent = resolveVatPercent();
  const vatAmount = (subtotalAmount * vatPercent) / 100;
  const totalAmount = subtotalAmount + vatAmount;

  const maxOldRow = Math.max(quoteWs.rowCount, 44);
  clearRows(quoteWs, productStartRow, maxOldRow, 15);

  for (let i = 0; i < summaries.length; i++) {
    const s = summaries[i];
    const rowNum = productStartRow + i;
    applySnapshotRow(quoteWs, rowNum, productStyle);
    const row = quoteWs.getRow(rowNum);
    row.getCell(2).value = i + 1;
    row.getCell(3).value = s.projectName;
    row.getCell(4).value = "Siêu Thuật";
    row.getCell(5).value = s.boardQty;
    row.getCell(6).value = "Chiếc";
    row.getCell(7).value = s.unitTotal;
    row.getCell(8).value = {
      formula: `G${rowNum}*E${rowNum}`,
      result: s.amount,
    };
    row.getCell(9).value = "Chi tiết theo PL1+PL2";
  }

  const summaryStartRow = productStartRow + summaries.length;
  const subtotalRow = summaryStartRow;
  const vatRow = summaryStartRow + 1;
  const totalRow = summaryStartRow + 2;

  applySnapshotRow(quoteWs, subtotalRow, summaryStyles[0]);
  applySnapshotRow(quoteWs, vatRow, summaryStyles[1]);
  applySnapshotRow(quoteWs, totalRow, summaryStyles[2]);

  quoteWs.getCell(`B${subtotalRow}`).value = "Thành tiền (chưa VAT)";
  quoteWs.getCell(`H${subtotalRow}`).value = {
    formula: `SUM(H${productStartRow}:H${productStartRow + summaries.length - 1})`,
    result: subtotalAmount,
  };
  quoteWs.getCell(`B${vatRow}`).value = "Thuế GTGT (VAT)";
  quoteWs.getCell(`H${vatRow}`).value = {
    formula: `H${subtotalRow}*${vatPercent}%`,
    result: vatAmount,
  };
  quoteWs.getCell(`H${totalRow}`).value = {
    formula: `H${subtotalRow}+H${vatRow}`,
    result: totalAmount,
  };

  const offset = summaryStartRow - 24;
  for (let r = 27; r <= 44; r++) {
    const source = templateRows[r - 20];
    applySnapshotRow(quoteWs, r + offset, source);
  }
  quoteWs.getCell(`B${32 + offset}`).value = {
    formula: `"* Tổng giá trị báo giá: " & TEXT(H${totalRow},"#,##0") & " VNĐ"`,
    result: `* Tổng giá trị báo giá: ${formatVnd(totalAmount)} VNĐ`,
  };

  const lastRow = summaryStartRow + 20;
  truncateRows(quoteWs, lastRow);
  quoteWs.pageSetup.printArea = `A1:I${lastRow}`;
  return lastRow;
}

function estimateLeadTimeHeight(value) {
  const text = String(value || "").trim();
  if (!text) return 62.4;
  const charsPerLine = 28;
  const lines = text.split(/\r?\n/).reduce((total, line) => {
    return total + Math.max(1, Math.ceil((line.length || 1) / charsPerLine));
  }, 0);
  return Math.min(409, Math.max(62.4, lines * 15.6));
}

function writePl2Rows(pl2Ws, summaries) {
  const prototype = snapshotRows(pl2Ws, 3, 3, 11)[0];
  clearRows(pl2Ws, 3, pl2Ws.rowCount, 11);
  truncateRows(pl2Ws, 2);
  const boardLayoutCount = summaries.filter((s) => s.isBoardLayout).length;
  if (boardLayoutCount > 0) {
    pl2Ws.getCell("H2").value =
      boardLayoutCount === summaries.length
        ? "Vật tư linh kiện"
        : "Vật tư linh kiện / VTLK";
  }

  const dataStartRow = 3;
  for (let i = 0; i < summaries.length; i++) {
    const s = summaries[i];
    const rowNum = dataStartRow + i;
    applySnapshotRow(pl2Ws, rowNum, prototype);
    const row = pl2Ws.getRow(rowNum);
    row.height = estimateLeadTimeHeight(s.leadTime);
    row.getCell(1).value = i + 1;
    row.getCell(2).value = s.projectName;
    row.getCell(3).value = "Chi tiết theo Phụ lục III";
    row.getCell(4).value = "Chiếc";
    row.getCell(5).value = s.boardQty;
    row.getCell(6).value = s.pcb;
    row.getCell(7).value = s.pcba;
    row.getCell(8).value = s.isBoardLayout
      ? s.hValue
      : {
          formula: `(F${rowNum}+G${rowNum})/E${rowNum}+'PL1. Chi tiết VTLK'!O${s.pl1GroupRow}`,
          result: s.hValue,
        };
    row.getCell(9).value = {
      formula: `F${rowNum}+G${rowNum}+H${rowNum}`,
      result: s.unitTotal,
    };
    row.getCell(10).value = {
      formula: `I${rowNum}*E${rowNum}`,
      result: s.amount,
    };
    const leadTimeCell = row.getCell(11);
    leadTimeCell.value = s.leadTime || "—";
    leadTimeCell.alignment = {
      ...leadTimeCell.alignment,
      wrapText: true,
      vertical: "middle",
    };
  }
}

function writePl1Rows(pl1Ws, summaries) {
  const groupStyle = snapshotRows(pl1Ws, 3, 3, 15)[0];
  const itemStyle = snapshotRows(pl1Ws, 4, 4, 15)[0];

  const mergesToRemove = (pl1Ws.model.merges || []).filter((m) => {
    const match = m.match(/([A-Z]+)(\d+)/);
    return match ? parseInt(match[2], 10) > 2 : false;
  });
  for (const m of mergesToRemove) {
    try {
      pl1Ws.unMergeCells(m);
    } catch {}
  }

  clearRows(pl1Ws, 3, pl1Ws.rowCount, 15);
  truncateRows(pl1Ws, 2);

  let currentRow = 3;
  for (let gi = 0; gi < summaries.length; gi++) {
    const s = summaries[gi];
    const roman = ROMAN[gi] || `${gi + 1}`;
    const groupRowNum = currentRow;
    applySnapshotRow(pl1Ws, groupRowNum, groupStyle);
    const groupRow = pl1Ws.getRow(groupRowNum);
    groupRow.height = 15.6;
    groupRow.getCell(1).value = roman;
    groupRow.getCell(2).value = s.projectName;
    pl1Ws.mergeCells(`B${groupRowNum}:M${groupRowNum}`);

    const itemStartRow = currentRow + 1;
    for (let ri = 0; ri < s.pl1Rows.length; ri++) {
      const r = s.pl1Rows[ri];
      const rowNum = currentRow + 1 + ri;
      applySnapshotRow(pl1Ws, rowNum, itemStyle);
      const row = pl1Ws.getRow(rowNum);
      row.height = 46.8;

      row.getCell(1).value = ri + 1;
      row.getCell(2).value = r.chungLoai;
      row.getCell(3).value = r.moTa;
      row.getCell(4).value = r.mfr1;
      row.getCell(5).value = r.ma1;
      row.getCell(6).value = r.mfr2;
      row.getCell(7).value = r.ma2;
      row.getCell(8).value = r.mfr3;
      row.getCell(9).value = r.ma3;
      row.getCell(10).value = r.qtyPerBoard;
      row.getCell(11).value = r.donVi;
      row.getCell(13).value = r.viTri;
      row.getCell(14).value = r.donGia;
      row.getCell(15).value = {
        formula: `J${rowNum}*N${rowNum}`,
        result: r.thanhTien,
      };
    }

    const itemEndRow = currentRow + s.pl1Rows.length;
    const groupTotal = s.pl1Rows.reduce(
      (sum, row) => sum + (toNumber(row.thanhTien) || 0),
      0,
    );
    pl1Ws.getCell(`O${groupRowNum}`).value = {
      formula: s.pl1Rows.length
        ? `SUM(O${itemStartRow}:O${itemEndRow})`
        : "0",
      result: groupTotal,
    };

    currentRow = itemEndRow + 1;
  }
}

async function buildCustomerQuoteWorkbook(bundles) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TEMPLATE_PATH);

  wb.calcProperties.fullCalcOnLoad = true;
  wb.definedNames.model = [];
  wb.worksheets.forEach((ws) => {
    ws.conditionalFormattings = [];
  });

  const quoteWs = wb.getWorksheet("Quote");
  const pl2Ws = wb.getWorksheet("PL2. Tổng hợp giá");
  const pl1Ws = wb.getWorksheet("PL1. Chi tiết VTLK");

  const exportDate = new Date().toISOString();
  const firstBundle = bundles[0];
  const quote = firstBundle.quote;
  const sale = firstBundle.sale_profile || {};
  const customerName = quote.customer_name || "";
  const quoteNoLabel = bundles.length === 1
    ? `Số Báo Giá: ${quote.quote_no || ""}`
    : `Số Báo Giá: Tổng hợp ${bundles.length} báo giá`;
  const saleName = sale.sale_name || quote.created_by || "";
  const salePhone = sale.sale_phone || "";
  const saleEmail = sale.sale_email || "";

  quoteWs.getCell("B6").value = null;
  quoteWs.getCell("I6").value = formatDateVN(quote.created_at || exportDate);
  quoteWs.getCell("I8").value = quoteNoLabel;
  setLabeledText(quoteWs.getCell("B10"), "Khách hàng: ", customerName);
  setLabeledText(quoteWs.getCell("B11"), "Địa chỉ: ", quote.customer_address || "");
  setLabeledText(quoteWs.getCell("B12"), "Người liên hệ: ", quote.contact_name || "");
  setLabeledText(quoteWs.getCell("I12"), "Chức vụ:", quote.contact_title || "", true);
  setLabeledText(quoteWs.getCell("B13"), "Di động: ", quote.contact_phone || "");
  setLabeledText(quoteWs.getCell("I13"), "Email: ", quote.contact_email || "");
  setLabeledText(quoteWs.getCell("B15"), "Người báo giá: ", saleName);
  setLabeledText(quoteWs.getCell("B16"), "Điện Thoại: ", salePhone);
  setLabeledText(quoteWs.getCell("I16"), "Email:", saleEmail, true);

  const summaries = bundles.map((b) => {
    const boardQty = Math.max(1, toNumber(b.quote.board_qty) || 1);
    const legacyPcb = getCostTotalByAliases(b.cost_lines, PCB_COST_ALIASES);
    const legacyPcba = getCostTotalByAliases(b.cost_lines, PCBA_COST_ALIASES);
    const costLineTotal = (b.cost_lines || []).reduce(
      (sum, fee) => sum + Math.max(0, toNumber(fee.amount)),
      0,
    );
    const nre =
      Math.max(0, toNumber(b.quote.nre_cost_usd)) *
      Math.max(0, toNumber(b.quote.nre_exchange_rate));
    const isBoardLayout = toNumber(b.quote.nre_exchange_rate) > 0;
    const extraPercent = Math.max(0, toNumber(b.quote.extra_cost_percent));
    const itemsSubtotal = (b.items || []).reduce(
      (sum, item) => sum + (Number(item.line_total) || 0),
      0,
    );
    const pcbaExtraFee = itemsSubtotal * (extraPercent / 100);
    const pl1 = buildPl1Data(b);
    const componentExchangeRate = Math.max(
      0,
      toNumber(b.component_import?.exchange_rate),
    );
    const componentTotalVnd =
      componentExchangeRate > 0
        ? Math.round(
            (b.component_prices || []).reduce(
              (sum, p) => sum + Math.max(0, toNumber(p.extended_price_usd)),
              0,
            ) * componentExchangeRate,
          )
        : 0;
    const boardVtlk = componentTotalVnd;
    const legacyVtlk = componentTotalVnd > 0 ? componentTotalVnd : pl1.vtlkTotal;

    let pcb;
    let pcba;
    let extraFee = 0;
    let hValue;
    let unitTotal;

    if (isBoardLayout) {
      pcb = costLineTotal;
      pcba = (itemsSubtotal + pcbaExtraFee + nre) / boardQty;
      extraFee = 0;
      hValue = boardVtlk;
      unitTotal = pcb + pcba + hValue;
    } else {
      pcb = legacyPcb;
      pcba = legacyPcba;
      hValue = (pcb + pcba) / boardQty + legacyVtlk;
      unitTotal = pcb + pcba + hValue;
    }
    const vtlk = isBoardLayout ? boardVtlk : legacyVtlk;

    return {
      quote: b.quote,
      projectName: b.quote.project_name || b.quote.quote_no || "",
      boardQty,
      pcb,
      pcba,
      nre,
      extraFee,
      isBoardLayout,
      vtlk,
      hValue,
      unitTotal,
      amount: Math.round(unitTotal * boardQty),
      leadTime: b.quote.lead_time || "",
      pl1Rows: pl1.rows,
    };
  });

  let pl1GroupRow = 3;
  for (const summary of summaries) {
    summary.pl1GroupRow = pl1GroupRow;
    pl1GroupRow += summary.pl1Rows.length + 1;
  }

  writeQuoteRows(quoteWs, summaries, 20);
  writePl2Rows(pl2Ws, summaries);
  writePl1Rows(pl1Ws, summaries);

  const anchors = await loadCompanyHeaderAnchors();
  if (!anchors.length) applyCompanyInfoFallback(quoteWs);

  const buffer = await wb.xlsx.writeBuffer();
  const withCompanyHeader = await injectCompanyHeader(Buffer.from(buffer), anchors);
  return stripInvalidWorkbookParts(withCompanyHeader);
}

module.exports = {
  buildCustomerQuoteWorkbook,
  PCB_COST_ALIASES,
  PCBA_COST_ALIASES,
  getCostTotalByAliases,
};
