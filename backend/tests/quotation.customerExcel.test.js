const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-customer-excel-test.db",
);
process.env.DB_PATH = tempDbPath;

try {
  fs.unlinkSync(tempDbPath);
} catch {
  // ignore missing file
}

const { buildCustomerQuoteWorkbook } = require("../utils/customerQuoteExcel.js");
const db = require("../database.js");

function makeBundle(items, overrides = {}) {
  return {
    quote: {
      id: 1,
      quote_no: "BG-TEST-0001",
      customer_name: "Khách test",
      customer_address: "Địa chỉ test",
      contact_name: "Người liên hệ",
      contact_title: "GD",
      contact_phone: "0900000000",
      contact_email: "test@example.com",
      project_name: "Dự án test",
      board_qty: 1,
      created_at: "2026-12-01T00:00:00.000Z",
      lead_time: "4 tuần",
      status: "Nháp",
      nre_cost_usd: 0,
      nre_exchange_rate: 0,
      extra_cost_percent: 0,
    },
    sale_profile: {},
    items,
    cost_lines: [],
    component_import: { exchange_rate: 0 },
    component_prices: [],
    ...overrides,
  };
}

function item(overrides = {}) {
  return {
    line_no: 1,
    designator: "C1",
    mpn: "MPN-1",
    description: "Capacitor",
    package: "0805",
    quantity_per_board: 2,
    unit_price: 1000,
    line_total: 2000,
    dnp: 0,
    unit: "Chiếc",
    manufacturer: "MFR-1",
    manufacturer2: "",
    manufacturer3: "",
    mpn2: "",
    mpn3: "",
    ...overrides,
  };
}

async function exportWorkbook(items, overrides = {}) {
  const buffer = await buildCustomerQuoteWorkbook([makeBundle(items, overrides)]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

function cellText(row, col) {
  return String(row.getCell(col).value ?? "");
}

function headerTexts(row) {
  return Array.from({ length: 15 }, (_, index) => cellText(row, index + 1)).join("|");
}

function richText(value) {
  if (value && Array.isArray(value.richText)) {
    return value.richText.map((part) => part.text || "").join("");
  }
  return String(value || "");
}

function expectTitle(ws, lastColumn) {
  const title = richText(ws.getCell("A1").value);
  expect(title).toContain("Phụ lục III.1");
  expect(title).toContain("DANH MỤC VTLK HÀN LẮP TRÊN MẠCH");
  expect(ws.model.merges).toContain(`A1:${lastColumn}1`);
}

function expectGroupTotal(ws, address, formula, result = 2000) {
  const value = ws.getCell(address).value;
  expect(value.formula).toBe(formula);
  expect(value.result).toBe(result);
}

afterAll(async () => {
  await new Promise((resolve) => db.close(resolve));
});

describe("customer quote excel - sheet PL1", () => {
  test("xoá cả hai cặp tham khảo khi không có dữ liệu", async () => {
    const workbook = await exportWorkbook([item()]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "J");
    expect(headerTexts(header)).not.toMatch(/tham khảo 2/);
    expect(headerTexts(header)).not.toMatch(/tham khảo 3/);
    expect(headerTexts(header)).not.toMatch(/Lý do/);
    expect(cellText(header, 6)).toMatch(/Số lượng/);
    expect(cellText(header, 10)).toBe("Thành tiền");
    expect(data.getCell(6).value).toBe(2);
    expect(data.getCell(9).value).toBe(1000);
    expect(data.getCell(10).value.formula).toBe("F4*I4");
    expectGroupTotal(pl1, "J3", "SUM(J4:J4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!J3");
  });

  test("giữ cặp tham khảo 2, xoá cặp tham khảo 3", async () => {
    const workbook = await exportWorkbook([
      item({ manufacturer2: "MFR-2", mpn2: "MPN-2" }),
    ]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "L");
    expect(cellText(header, 6)).toMatch(/tham khảo 2/);
    expect(cellText(header, 7)).toBe("Mã tham khảo 2");
    expect(headerTexts(header)).not.toMatch(/tham khảo 3/);
    expect(headerTexts(header)).not.toMatch(/Lý do/);
    expect(data.getCell(6).value).toBe("MFR-2");
    expect(data.getCell(7).value).toBe("MPN-2");
    expect(data.getCell(8).value).toBe(2);
    expect(data.getCell(11).value).toBe(1000);
    expect(data.getCell(12).value.formula).toBe("H4*K4");
    expectGroupTotal(pl1, "L3", "SUM(L4:L4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!L3");
  });

  test("xoá cặp tham khảo 2, giữ cặp tham khảo 3", async () => {
    const workbook = await exportWorkbook([
      item({ manufacturer3: "MFR-3", mpn3: "MPN-3" }),
    ]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "L");
    expect(headerTexts(header)).not.toMatch(/tham khảo 2/);
    expect(headerTexts(header)).not.toMatch(/Lý do/);
    expect(cellText(header, 6)).toMatch(/tham khảo 3/);
    expect(cellText(header, 7)).toBe("Mã tham khảo 3");
    expect(data.getCell(6).value).toBe("MFR-3");
    expect(data.getCell(7).value).toBe("MPN-3");
    expect(data.getCell(8).value).toBe(2);
    expect(data.getCell(11).value).toBe(1000);
    expect(data.getCell(12).value.formula).toBe("H4*K4");
    expectGroupTotal(pl1, "L3", "SUM(L4:L4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!L3");
  });

  test("giữ nguyên cả hai cặp khi có đủ dữ liệu", async () => {
    const workbook = await exportWorkbook([
      item({
        manufacturer2: "MFR-2",
        mpn2: "MPN-2",
        manufacturer3: "MFR-3",
        mpn3: "MPN-3",
      }),
    ]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "N");
    expect(cellText(header, 6)).toMatch(/tham khảo 2/);
    expect(cellText(header, 8)).toMatch(/tham khảo 3/);
    expect(headerTexts(header)).not.toMatch(/Lý do/);
    expect(data.getCell(6).value).toBe("MFR-2");
    expect(data.getCell(8).value).toBe("MFR-3");
    expect(data.getCell(14).value.formula).toBe("J4*M4");
    expectGroupTotal(pl1, "N3", "SUM(N4:N4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!N3");
  });

  test("dòng không có giá linh kiện để trống, không lấy giá công pad", async () => {
    const workbook = await exportWorkbook(
      [
        item({
          line_no: 1,
          designator: "C2",
          mpn: "0402B104K250HI",
          quantity_per_board: 10,
          pad_count: 2,
          unit: "pad",
          unit_price: 500,
          line_total: 10000,
          manufacturer: "",
        }),
        item({
          line_no: 2,
          designator: "C1",
          mpn: "CL21A106KAYNNNE",
          quantity_per_board: 8,
          unit: "con",
          unit_price: 0,
          line_total: 0,
          manufacturer: "Samsung",
        }),
      ],
      {
        component_import: { exchange_rate: 26000 },
        component_prices: [
          {
            mpn: "0402B104K250HI",
            price_source: "none",
            extended_price_usd: 0,
            unit_price_usd: 0,
          },
          {
            mpn: "CL21A106KAYNNNE",
            price_source: "mouser",
            unit_price_usd: 0.13,
            extended_price_usd: 1.04,
            quantity_requested: 8,
            quantity_purchased: 8,
          },
        ],
      },
    );
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    expect(pl1.getCell("A2").value).toBe("TT");
    expect(pl1.getCell("J2").value).toBe("Thành tiền");

    const noPriceRow = pl1.getRow(4);
    const pricedRow = pl1.getRow(5);
    expect(noPriceRow.getCell(5).value).toBe("0402B104K250HI");
    expect(noPriceRow.getCell(9).value).toBeNull();
    expect(noPriceRow.getCell(10).value).toBeNull();
    expect(pricedRow.getCell(5).value).toBe("CL21A106KAYNNNE");
    expect(pricedRow.getCell(9).value).toBeCloseTo(0.13 * 26000, 2);
    expect(pricedRow.getCell(10).value.result).toBeCloseTo(0.13 * 26000 * 8, 2);
    expectGroupTotal(pl1, "J3", "SUM(J4:J5)", 0.13 * 26000 * 8);
  });
});
