const {
  buildBomLines,
  buildAutoRows,
  computeBomHash,
} = require("../utils/digikeyComponentPricing.js");

function bomItems() {
  return [
    { line_no: 1, mpn: "RC0402FR-0710KL", quantity_per_board: 2, description: "RES 10K" },
    { line_no: 2, mpn: "RC0402FR-0710KL", quantity_per_board: 1, description: "RES 10K" },
  ];
}

function listPart(overrides = {}) {
  return {
    ManufacturerPartNumber: "RC0402FR-0710KL",
    RequestedPartNumber: "RC0402FR-0710KL",
    Manufacturer: "Yageo",
    Description: "RES 10K",
    DigiKeyPartNumber: "311-10.0KLRCT-ND",
    Quantities: [
      {
        QuantityRequested: 30,
        CalculatedQuantity: 30,
        SelectedPackOptionIndex: 0,
        PackOptions: [{ Quantity: 30, CalculatedUnitPrice: 0.004, ExtendedPrice: 0.12 }],
      },
    ],
    ...overrides,
  };
}

describe("digikey component pricing theo SL tổng", () => {
  test("buildBomLines nhân SL theo board_qty và giữ SL/board", () => {
    const bom = buildBomLines(bomItems(), 10);
    expect(bom.board_qty).toBe(10);
    expect(bom.lines).toHaveLength(1);
    expect(bom.lines[0].quantity_per_board).toBe(3);
    expect(bom.lines[0].quantity).toBe(30);
  });

  test("buildAutoRows quy đổi SL NCC về /board, giữ SL tổng và đơn giá theo break tổng", () => {
    const bom = buildBomLines(bomItems(), 10);
    const rows = buildAutoRows([listPart()], bom);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.quantity_total).toBe(30);
    expect(row.quantity_purchased).toBe(3);
    expect(row.quantity_requested).toBe(3);
    expect(row.unit_price_usd).toBeCloseTo(0.004, 3);
    expect(row.extended_price_usd).toBeCloseTo(0.01, 2);
  });

  test("dữ liệu NCC bị áp MOQ vẫn giữ SL tổng và quy đổi /board", () => {
    const bom = buildBomLines(bomItems(), 10);
    const rows = buildAutoRows(
      [
        listPart({
          Quantities: [
            {
              QuantityRequested: 30,
              CalculatedQuantity: 100,
              SelectedPackOptionIndex: 0,
              PackOptions: [{ Quantity: 100, CalculatedUnitPrice: 0.003, ExtendedPrice: 0.3 }],
            },
          ],
        }),
      ],
      bom,
    );
    expect(rows[0].quantity_total).toBe(100);
    expect(rows[0].quantity_purchased).toBe(10);
    expect(rows[0].quantity_requested).toBe(10);
    expect(rows[0].extended_price_usd).toBeCloseTo(0.03, 6);
  });

  test("computeBomHash đổi khi board_qty đổi", () => {
    const hash10 = computeBomHash(buildBomLines(bomItems(), 10));
    const hash20 = computeBomHash(buildBomLines(bomItems(), 20));
    expect(hash10).not.toBe(hash20);
  });
});
