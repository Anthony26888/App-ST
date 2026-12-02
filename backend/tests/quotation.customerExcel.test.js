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

function makeBundle(items) {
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

async function exportWorkbook(items) {
  const buffer = await buildCustomerQuoteWorkbook([makeBundle(items)]);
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

    expectTitle(pl1, "K");
    expect(headerTexts(header)).not.toMatch(/tham khảo 2/);
    expect(headerTexts(header)).not.toMatch(/tham khảo 3/);
    expect(cellText(header, 6)).toMatch(/Số lượng/);
    expect(cellText(header, 11)).toBe("Thành tiền");
    expect(data.getCell(6).value).toBe(2);
    expect(data.getCell(10).value).toBe(1000);
    expect(data.getCell(11).value.formula).toBe("F4*J4");
    expectGroupTotal(pl1, "K3", "SUM(K4:K4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!K3");
  });

  test("giữ cặp tham khảo 2, xoá cặp tham khảo 3", async () => {
    const workbook = await exportWorkbook([
      item({ manufacturer2: "MFR-2", mpn2: "MPN-2" }),
    ]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "M");
    expect(cellText(header, 6)).toMatch(/tham khảo 2/);
    expect(cellText(header, 7)).toBe("Mã tham khảo 2");
    expect(headerTexts(header)).not.toMatch(/tham khảo 3/);
    expect(data.getCell(6).value).toBe("MFR-2");
    expect(data.getCell(7).value).toBe("MPN-2");
    expect(data.getCell(8).value).toBe(2);
    expect(data.getCell(13).value.formula).toBe("H4*L4");
    expectGroupTotal(pl1, "M3", "SUM(M4:M4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!M3");
  });

  test("xoá cặp tham khảo 2, giữ cặp tham khảo 3", async () => {
    const workbook = await exportWorkbook([
      item({ manufacturer3: "MFR-3", mpn3: "MPN-3" }),
    ]);
    const pl1 = workbook.getWorksheet("PL1. Chi tiết VTLK");
    const pl2 = workbook.getWorksheet("PL2. Tổng hợp giá");
    const header = pl1.getRow(2);
    const data = pl1.getRow(4);

    expectTitle(pl1, "M");
    expect(headerTexts(header)).not.toMatch(/tham khảo 2/);
    expect(cellText(header, 6)).toMatch(/tham khảo 3/);
    expect(cellText(header, 7)).toBe("Mã tham khảo 3");
    expect(data.getCell(6).value).toBe("MFR-3");
    expect(data.getCell(7).value).toBe("MPN-3");
    expect(data.getCell(8).value).toBe(2);
    expect(data.getCell(13).value.formula).toBe("H4*L4");
    expectGroupTotal(pl1, "M3", "SUM(M4:M4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!M3");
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

    expectTitle(pl1, "O");
    expect(cellText(header, 6)).toMatch(/tham khảo 2/);
    expect(cellText(header, 8)).toMatch(/tham khảo 3/);
    expect(data.getCell(6).value).toBe("MFR-2");
    expect(data.getCell(8).value).toBe("MFR-3");
    expect(data.getCell(15).value.formula).toBe("J4*N4");
    expectGroupTotal(pl1, "O3", "SUM(O4:O4)");
    expect(pl2.getCell("H3").value.formula).toContain("'PL1. Chi tiết VTLK'!O3");
  });
});
