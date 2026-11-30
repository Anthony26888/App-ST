const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-quotation-ai-learning-test.db",
);

process.env.DB_PATH = tempDbPath;

let db;
let controller;
let bookId;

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

function quotePayload(mpn, rawMpn, overrides = {}) {
  return {
    customer_name: "AI Learning Test",
    project_name: "AI Learning",
    price_book_id: bookId,
    board_qty: 1,
    nre_cost_usd: 0,
    nre_exchange_rate: 0,
    created_by: "tester",
    cost_lines: [],
    items: [
      {
        line_no: 1,
        raw_mpn: rawMpn,
        mpn,
        description: "QFN-32",
        designator: "U1",
        quantity_per_board: 1,
        package: "QFN-32",
        pin_count: 32,
        pad_count: 32,
        pad_count_source: "ai",
        process_code: "HAND",
        group_code: "",
        group_name: "",
        unit: "pad",
        unit_price: 0,
        line_total: 0,
        match_method: "keyword",
        confidence: 0.9,
        needs_review: 0,
        dnp: 0,
        is_manual: 0,
        ai_source: "ai",
        warnings: [],
        ...overrides,
      },
    ],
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
     VALUES (?, 'VND', 1, 'per_pad', 0)`,
    ["AI Learning Book"],
  );
  bookId = book.lastID;
  await dbRun(
    `INSERT INTO PriceBookPadRates
     (price_book_id, process_code, process_name, rate, active)
     VALUES (?, 'HAND', 'Hàn tay', 10, 1)`,
    [bookId],
  );

  controller = require("../controllers/Quotation/Quotation.controller.js")({
    emit: () => {},
  });
});

afterAll(async () => {
  await new Promise((resolve) => db.close(resolve));
});

describe("quotation AI learning", () => {
  test("saves high-confidence AI MPN, process and raw alias on quote save", async () => {
    const res = response();
    await controller.createQuote(
      { body: quotePayload("MPN-AI-1", "RAW-AI-1") },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body?.id).toBeTruthy();

    const master = await dbGet(
      `SELECT * FROM PartMaster WHERE mpn = ?`,
      ["MPN-AI-1"],
    );
    expect(master).toMatchObject({
      pad_count: 32,
      process_code: "HAND",
      mount_type: "Hàn tay",
      source: "ai",
    });

    const alias = await dbGet(
      `SELECT * FROM PartAliases WHERE raw_mpn = ?`,
      ["RAW-AI-1"],
    );
    expect(alias).toMatchObject({
      canonical_mpn: "MPN-AI-1",
      source: "ai",
    });
  });

  test("saves AI rows with pad/process regardless of confidence", async () => {
    const res = response();
    await controller.createQuote(
      {
        body: quotePayload("MPN-AI-LOW", "RAW-AI-LOW", {
          confidence: 0.6,
        }),
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    const master = await dbGet(
      `SELECT * FROM PartMaster WHERE mpn = ?`,
      ["MPN-AI-LOW"],
    );
    expect(master).toMatchObject({
      pad_count: 32,
      process_code: "HAND",
      source: "ai",
    });

    const alias = await dbGet(
      `SELECT * FROM PartAliases WHERE raw_mpn = ?`,
      ["RAW-AI-LOW"],
    );
    expect(alias).toMatchObject({
      canonical_mpn: "MPN-AI-LOW",
      source: "ai",
    });
  });

  test("saves manual pad/process and raw alias on quote save", async () => {
    const res = response();
    await controller.createQuote(
      {
        body: quotePayload("MPN-MANUAL", "RAW-MANUAL", {
          ai_source: "",
          is_manual: 1,
          confidence: 0,
          pad_count: 48,
          process_code: "SMT",
          package: "QFN-48",
          pin_count: 48,
        }),
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    const master = await dbGet(
      `SELECT * FROM PartMaster WHERE mpn = ?`,
      ["MPN-MANUAL"],
    );
    expect(master).toMatchObject({
      pad_count: 48,
      process_code: "SMT",
      mount_type: "SMT",
      source: "manual",
    });

    const alias = await dbGet(
      `SELECT * FROM PartAliases WHERE raw_mpn = ?`,
      ["RAW-MANUAL"],
    );
    expect(alias).toMatchObject({
      canonical_mpn: "MPN-MANUAL",
      source: "manual",
    });
  });

  test("lists and updates learned MPN pad/process", async () => {
    const listRes = response();
    await controller.learnedParts(
      { query: { search: "MPN-MANUAL" } },
      listRes,
    );

    expect(listRes.statusCode).toBe(200);
    const row = listRes.body.find((part) => part.mpn === "MPN-MANUAL");
    expect(row).toMatchObject({
      pad_count: 48,
      process_code: "SMT",
      source: "manual",
    });

    const updateRes = response();
    await controller.updateLearnedPart(
      {
        params: { id: row.id },
        body: {
          pad_count: 64,
          process_code: "PICK",
          created_by: "tester",
        },
      },
      updateRes,
    );

    expect(updateRes.statusCode).toBe(200);
    const updated = await dbGet(
      `SELECT * FROM PartMaster WHERE id = ?`,
      [row.id],
    );
    expect(updated).toMatchObject({
      pad_count: 64,
      process_code: "PICK",
      mount_type: "Gắp tay",
      source: "manual",
    });
  });

  test("does not let AI learning overwrite manual master or alias", async () => {
    await controller.createQuote(
      {
        body: quotePayload("MPN-MANUAL-2", "RAW-MANUAL-2", {
          ai_source: "",
          is_manual: 1,
          confidence: 0,
          pad_count: 48,
          process_code: "SMT",
        }),
      },
      response(),
    );
    await controller.createQuote(
      {
        body: quotePayload("MPN-MANUAL-2", "RAW-MANUAL-2", {
          confidence: 0.9,
          pad_count: 16,
          process_code: "HAND",
          ai_source: "ai",
          is_manual: 0,
        }),
      },
      response(),
    );

    const master = await dbGet(
      `SELECT * FROM PartMaster WHERE mpn = ?`,
      ["MPN-MANUAL-2"],
    );
    expect(master).toMatchObject({
      pad_count: 48,
      process_code: "SMT",
      source: "manual",
    });

    const alias = await dbGet(
      `SELECT * FROM PartAliases WHERE raw_mpn = ?`,
      ["RAW-MANUAL-2"],
    );
    expect(alias).toMatchObject({
      canonical_mpn: "MPN-MANUAL-2",
      source: "manual",
    });
  });

  test("does not learn rows that are neither AI nor manual", async () => {
    await controller.createQuote(
      {
        body: quotePayload("MPN-NO-AI", "RAW-NO-AI", {
          ai_source: "",
          is_manual: 0,
          confidence: 0.99,
          group_code: "GROUP-A",
          unit_price: 100,
          pad_count: 12,
          process_code: "SMT",
        }),
      },
      response(),
    );

    const master = await dbGet(
      `SELECT * FROM PartMaster WHERE mpn = ?`,
      ["MPN-NO-AI"],
    );
    expect(master).toBeUndefined();

    const alias = await dbGet(
      `SELECT * FROM PartAliases WHERE raw_mpn = ?`,
      ["RAW-NO-AI"],
    );
    expect(alias).toBeUndefined();
  });

  test("reuses learned process and pad count in the BOM resolver", async () => {
    const { resolveBomLines } = require("../utils/bomPricing.js");
    const result = await resolveBomLines({
      priceBookId: bookId,
      boardQty: 1,
      lines: [
        {
          mpn: "RAW-AI-1",
          description: "QFN-32",
          designator: "U1",
          quantity: 1,
          package: "QFN-32",
        },
      ],
    });

    expect(result.items[0]).toMatchObject({
      pad_count: 32,
      process_code: "HAND",
      pad_count_source: "master",
    });
  });
});
