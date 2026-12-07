const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-quotation-tax-keyword-test.db",
);

process.env.DB_PATH = tempDbPath;

let db;
let controller;
let bookId;
let quoteId;

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) reject(error);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) reject(error);
      else resolve(row);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows || []);
    });
  });
}

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

beforeAll(async () => {
  try {
    fs.unlinkSync(tempDbPath);
  } catch {
    /* chưa có file */
  }

  db = require("../database.js");
  await dbGet("SELECT 1");

  const book = await dbRun(
    `INSERT INTO PriceBooks (name, currency, version, pricing_mode, is_default)
     VALUES (?, 'VND', 1, 'per_component', 0)`,
    ["Tax Keyword Book"],
  );
  bookId = book.lastID;

  const quote = await dbRun(
    `INSERT INTO Quotations (quote_no, price_book_id, board_qty, nre_exchange_rate)
     VALUES (?, ?, 1, 0)`,
    ["Q-TAX-1", bookId],
  );
  quoteId = quote.lastID;

  await dbRun(
    `INSERT INTO QuotationItems (quotation_id, line_no, description)
     VALUES (?, 1, ?)`,
    [quoteId, "Điện trở 10K 0603"],
  );
  await dbRun(
    `INSERT INTO QuotationItems (quotation_id, line_no, description)
     VALUES (?, 2, ?)`,
    [quoteId, "IC cảm biến nhiệt độ"],
  );

  await dbRun(
    `INSERT INTO QuotationComponentPrices
      (quotation_id, line_no, mpn, description, quantity_purchased,
       unit_price_usd, extended_price_usd, matched_line_nos, price_source)
     VALUES (?, 1, 'RES-10K', 'RES 10K', 10, 0.1, 1, ?, 'mylists')`,
    [quoteId, JSON.stringify([1])],
  );
  await dbRun(
    `INSERT INTO QuotationComponentPrices
      (quotation_id, line_no, mpn, description, quantity_purchased,
       unit_price_usd, extended_price_usd, matched_line_nos, price_source)
     VALUES (?, 2, 'IC-SENSOR', 'SENSOR IC', 2, 1, 2, ?, 'mylists')`,
    [quoteId, JSON.stringify([2])],
  );

  await dbRun(
    `INSERT INTO QuotationComponentImports
      (quotation_id, source, status, exchange_rate)
     VALUES (?, 'manual', 'success', 25000)`,
    [quoteId],
  );

  await dbRun(
    `INSERT INTO PriceBookTaxKeywords (price_book_id, keyword, percent)
     VALUES (?, 'IC', 10)`,
    [bookId],
  );
  await dbRun(
    `INSERT INTO PriceBookTaxKeywords (price_book_id, keyword, percent)
     VALUES (?, 'cảm biến', 8)`,
    [bookId],
  );

  controller = require("../controllers/Quotation/Quotation.controller.js")({
    emit: () => {},
  });
});

afterAll(async () => {
  await new Promise((resolve) => db.close(resolve));
});

describe("quotation tax keywords", () => {
  test("lưu và đọc cấu hình từ khoá nộp thuế theo bảng giá", async () => {
    const res = response();
    await controller.upsertTaxKeywords(
      {
        params: { id: String(bookId) },
        body: {
          keywords: [
            { keyword: "IC", percent: 10 },
            { keyword: "cảm biến", percent: 8 },
            { keyword: "   ", percent: 5 },
            { keyword: "ic", percent: 99 },
          ],
        },
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body?.keywords).toHaveLength(2);

    const getRes = response();
    await controller.getPriceBook(
      { params: { id: String(bookId) } },
      getRes,
    );
    expect(getRes.statusCode).toBe(200);
    expect(getRes.body?.tax_keywords).toHaveLength(2);
    expect(
      getRes.body.tax_keywords.map((item) => item.keyword).sort(),
    ).toEqual(["IC", "cảm biến"].sort());
  });

  test("cộng % thuế vào tổng giá linh kiện", async () => {
    const { getComponentPriceTotal } = require(
      "../services/Quotation/componentPriceTotals.service.js",
    );
    const totals = await getComponentPriceTotal(quoteId);
    expect(totals.total_usd).toBeCloseTo(3.16, 2);
    expect(totals.total_vnd).toBe(79000);
  });

  test("ưu tiên từ khoá dài nhất và bỏ qua dòng không khớp", async () => {
    const {
      applyQuoteComponentTaxes,
    } = require("../services/Quotation/componentTax.service.js");
    const rows = await dbAll(
      `SELECT * FROM QuotationComponentPrices
       WHERE quotation_id = ?
       ORDER BY line_no ASC`,
      [quoteId],
    );
    const result = await applyQuoteComponentTaxes(quoteId, rows);
    const line1 = result.find((row) => Number(row.line_no) === 1);
    const line2 = result.find((row) => Number(row.line_no) === 2);

    expect(line1.tax_percent).toBe(0);
    expect(line1.extended_price_usd).toBe(1);

    expect(line2.tax_keyword).toBe("cảm biến");
    expect(line2.tax_percent).toBe(8);
    expect(line2.tax_amount_usd).toBeCloseTo(0.16, 2);
    expect(line2.extended_price_usd).toBeCloseTo(2.16, 2);
  });
});
