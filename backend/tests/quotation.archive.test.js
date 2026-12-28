const fs = require("fs");
const os = require("os");
const path = require("path");

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), "appst-quotation-archive-test-"));
process.env.DB_PATH = path.join(baseDir, "test.db");

let db;
let controller;
let bookId;

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) reject(error);
      else resolve({ lastID: this.lastID });
    });
  });
}
function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
  });
}
function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    download() { this.downloaded = true; return this; },
  };
}

beforeAll(async () => {
  db = require("../database.js");
  await dbGet("SELECT 1");
  const book = await dbRun(
    `INSERT INTO PriceBooks (name, currency, version, pricing_mode, is_default) VALUES (?, 'VND', 1, 'per_component', 0)`,
    ["Archive Book"],
  );
  bookId = book.lastID;
  controller = require("../controllers/Quotation/Quotation.controller.js")({ emit: () => {} });
});

afterAll(async () => {
  await new Promise((resolve) => db.close(resolve));
  fs.rmSync(baseDir, { recursive: true, force: true });
});

describe("quotation archive attachment", () => {
  test("lưu file .zip cùng báo giá và tải xuống đúng tên gốc", async () => {
    const tmpFile = path.join(baseDir, "upload.zip");
    fs.writeFileSync(tmpFile, "fake-zip-content");
    const body = {
      customer_name: "Khách archive",
      project_name: "Dự án archive",
      price_book_id: bookId,
      board_qty: 1,
      nre_cost_usd: 0,
      nre_exchange_rate: 0,
      items: [
        {
          line_no: 1,
          mpn: "MPN-ARCHIVE",
          quantity_per_board: 1,
          unit: "con",
          unit_price: 1000,
          line_total: 1000,
        },
      ],
      cost_lines: [],
    };
    const req = {
      body: { payload: JSON.stringify(body) },
      file: {
        originalname: "gerber-board.zip",
        path: tmpFile,
        size: fs.statSync(tmpFile).size,
      },
      headers: {},
    };
    const res = response();
    await controller.createQuote(req, res);
    expect(res.statusCode).toBe(200);
    const quoteId = res.body.id;
    expect(quoteId).toBeTruthy();

    const bundleRes = response();
    await controller.getQuote({ params: { id: String(quoteId) }, headers: {} }, bundleRes);
    expect(bundleRes.body.attachments).toHaveLength(1);
    expect(bundleRes.body.attachments[0].file_name).toBe("gerber-board.zip");
    expect(bundleRes.body.attachments[0].type).toBe(".zip");

    const dlRes = response();
    await controller.downloadAttachment(
      { params: { id: String(quoteId), attachmentId: String(bundleRes.body.attachments[0].id) } },
      dlRes,
    );
    expect(dlRes.downloaded).toBe(true);
  });

  test("chặn file không phải .zip/.rar", async () => {
    const tmpFile = path.join(baseDir, "evil.exe");
    fs.writeFileSync(tmpFile, "x");
    const req = {
      body: {
        payload: JSON.stringify({
          customer_name: "Khách",
          project_name: "Dự án",
          price_book_id: bookId,
          board_qty: 1,
          nre_cost_usd: 0,
          nre_exchange_rate: 0,
          items: [{ line_no: 1, mpn: "X", quantity_per_board: 1, unit: "con", unit_price: 0, line_total: 0 }],
          cost_lines: [],
        }),
      },
      file: { originalname: "evil.exe", path: tmpFile, size: 1 },
      headers: {},
    };
    const res = response();
    await controller.createQuote(req, res);
    expect(res.statusCode).toBe(400);
  });
});
