const { test, expect } = require("@playwright/test");
const ExcelJS = require("exceljs");
const { authHeaders } = require("./auth");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";

test.describe("Cân bằng chuyền + không tách trạm + AI", () => {
  test("công đoạn không có trạm master vẫn tự sinh trạm và có card", async ({
    page,
  }) => {
    const planId = await createPlanWithoutStations(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    // Card phòng ban phải hiển thị (không phải "Chưa có công đoạn")
    const flowCards = await page.locator(".flow-card");
    expect(await flowCards.count()).toBe(1);
    await expect(flowCards.first()).toContainText("Phòng SMT");
    await expect(flowCards.first()).toContainText("Tổng TG cần");
    await expect(flowCards.first()).toContainText("Nhân lực");
    await expect(flowCards.first().locator(".flow-metric--pcs")).toContainText(
      "NL thực tế dây chuyền",
    );
    await expect(
      flowCards.first().locator(".flow-metric--pcs"),
    ).toContainText("—");
    await expect(flowCards.first()).not.toContainText("TG thực tế");
    await expect(flowCards.first()).not.toContainText("Năng lực");

    const borderRadius = await flowCards.first().evaluate((element) =>
      parseFloat(getComputedStyle(element).borderRadius),
    );
    expect(borderRadius).toBeGreaterThan(8);

    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();

    // Mỗi công đoạn chỉ còn một dòng tính, giữ nguyên tên
    for (const process of detail.calculation.processes) {
      expect(process.stations).toHaveLength(1);
      expect(process.stations[0].station_name).toBe(
        process.process_name,
      );
      expect(process.stations[0].is_derived).toBe(0);
    }

    // Chart cân chuyền phải có nhóm
    const groups = await page.locator(".chart-shell .shr").count();
    expect(groups).toBeGreaterThan(0);

    // Không còn thông báo thiếu cấu hình thời gian
    await expect(page.locator("body")).not.toContainText(
      "Chưa có dữ liệu thời gian",
    );
  });

  test("không tách trạm theo Takt, chỉ tăng nhân lực để đạt target", async ({
    page,
  }) => {
    const planId = await createPlanWithoutStations(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();

    const effectiveTakt = detail.calculation.effective_takt_seconds;
    expect(effectiveTakt).toBeGreaterThan(0);

    for (const process of detail.calculation.processes) {
      const station = process.stations[0];
      expect(process.stations).toHaveLength(1);
      expect(station.station_name).toBe(process.process_name);
      expect(station.is_derived).toBe(0);
      expect(station.required_manpower).toBeGreaterThanOrEqual(1);

      if (station.planning_time_seconds > effectiveTakt + 0.01) {
        expect(station.required_manpower).toBeGreaterThan(1);
      }
    }

    // Mỗi công đoạn sau không được có năng lực vượt công đoạn trước
    const chained = [...detail.calculation.processes].sort(
      (a, b) => a.sequence - b.sequence,
    );
    for (let index = 1; index < chained.length; index += 1) {
      expect(chained[index].capacity_quantity).toBeLessThanOrEqual(
        chained[index - 1].capacity_quantity + 0.01,
      );
    }
  });

  test("nhập thời gian thực tế hiện thanh so sánh và tổng sản lượng", async ({
    page,
  }) => {
    const planId = await createPlanWithoutStations(page);
    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();

    for (const process of detail.calculation.processes) {
      const station = process.stations[0];
      const res = await page.request.post(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        {
          headers: authHeaders(),
          data: {
            plan_station_id: station.plan_station_id,
            quantity_completed: 100,
            defect_quantity: 0,
            processing_seconds: station.planning_time_seconds * 100,
          },
        },
      );
      expect(res.ok()).toBeTruthy();
    }

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const actualRows = page.locator(".chart-shell .actual-row");
    const actualBars = actualRows.locator(".gb--actual");
    expect(await actualBars.count()).toBe(
      detail.calculation.processes.length,
    );
    await expect(actualRows.first()).toContainText("Thực tế");

    const firstBanner = page.locator(".chart-shell .shr").first();
    const firstEmployeeRow = firstBanner.locator(
      'xpath=following-sibling::*[contains(@class,"grow-row")][1]',
    );
    const bannerBox = await firstBanner.boundingBox();
    const employeeBox = await firstEmployeeRow.boundingBox();
    const actualBox = await actualRows.first().boundingBox();
    expect(employeeBox.y).toBeGreaterThan(bannerBox.y);
    expect(actualBox.y).toBeGreaterThan(employeeBox.y);

    const firstActualBar = actualBars.first();
    const firstActualBarWidth = (await firstActualBar.boundingBox()).width;
    expect(firstActualBarWidth).toBeGreaterThan(0);

    const actualsBefore = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        { headers: authHeaders() },
      )
    ).json();
    const handle = firstActualBar.locator(".hd");
    await handle.scrollIntoViewIfNeeded();
    const handleBox = await handle.boundingBox();
    await page.mouse.move(
      handleBox.x + handleBox.width / 2,
      handleBox.y + handleBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      handleBox.x + handleBox.width / 2 + 80,
      handleBox.y + handleBox.height / 2,
      { steps: 6 },
    );
    await page.mouse.up();
    await page.waitForTimeout(300);

    const firstActualBarAfter = (await firstActualBar.boundingBox()).width;
    expect(firstActualBarAfter).toBeGreaterThan(firstActualBarWidth + 2);

    const actualsAfter = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        { headers: authHeaders() },
      )
    ).json();
    expect(actualsAfter.summary).toEqual(actualsBefore.summary);

    const card = page.locator(".flow-card").first();
    await expect(card).toContainText("Tổng TG cần");
    await expect(card).toContainText("Nhân lực");
    await expect(card).not.toContainText("TG thực tế");
    await expect(card).not.toContainText("Năng lực thực tế");
    await expect(page.locator("body")).toContainText("SL thực tế");
  });

  test("AI đề xuất nhân lực, dialog cho chỉnh sửa, áp dụng lưu DB và giữ thanh thực tế", async ({
    page,
  }) => {
    const planId = await createPlanWithoutStations(page);
    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();

    for (const process of detail.calculation.processes) {
      const station = process.stations[0];
      const res = await page.request.post(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        {
          headers: authHeaders(),
          data: {
            plan_station_id: station.plan_station_id,
            quantity_completed: 100,
            defect_quantity: 0,
            processing_seconds: station.planning_time_seconds * 100 * 1.4,
          },
        },
      );
      expect(res.ok()).toBeTruthy();
    }

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    await expect(
      page.locator(".flow-card").first().locator(".flow-metric--pcs"),
    ).toHaveText(/\d+\s+pcs\/kỳ/);

    await expect(
      page.locator(".chart-shell .actual-row .actual-warning").first(),
    ).toBeVisible();

    const actualBar = page.locator(".chart-shell .gb--actual").first();
    const actualTextBefore = await actualBar.locator(".gb-text").innerText();
    const firstBanner = page.locator(".chart-shell .shr").first();
    const bannerBefore = await firstBanner.innerText();
    const manpowerCard = page
      .locator(".card-statistic")
      .filter({ hasText: "Nhân lực" })
      .first();
    const manpowerBefore = await manpowerCard
      .locator(".app-stat-value")
      .innerText();

    const viNumber = (value) =>
      Number(value).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
    const cycleCard = page
      .locator(".card-statistic")
      .filter({ hasText: "Cycle time" })
      .first();
    const expectedCycleValue = `${viNumber(
      detail.calculation.effective_takt_seconds,
    )}s`;
    const expectedTaktSubtitle = `Takt ${viNumber(
      detail.calculation.takt_time_seconds,
    )}s`;
    await expect(cycleCard.locator(".app-stat-value")).toHaveText(
      expectedCycleValue,
    );
    await expect(cycleCard).toContainText(expectedTaktSubtitle);

    const expectActualBarsAligned = async () => {
      const banners = page.locator(".chart-shell .shr");
      const count = await banners.count();
      for (let index = 0; index < count; index += 1) {
        const banner = banners.nth(index);
        const bar = banner.locator(
          "xpath=following-sibling::div[contains(@class,'actual-row')][1]//div[contains(@class,'gb--actual')]",
        );
        if ((await bar.count()) === 0) continue;
        const greenBar = banner
          .locator(
            "xpath=following-sibling::div[contains(@class,'grow-row')][.//div[contains(@class,'gb') and not(contains(@class,'gb--actual'))]][1]//div[contains(@class,'gb') and not(contains(@class,'gb--actual'))]",
          )
          .first();
        const actualLeft = await bar.evaluate((node) =>
          Number.parseFloat(node.style.left),
        );
        const greenLeft = await greenBar.evaluate((node) =>
          Number.parseFloat(node.style.left),
        );
        expect(actualLeft).toBeCloseTo(greenLeft, 2);
      }
    };
    await expectActualBarsAligned();

    await page.getByRole("button", { name: "AI đề xuất" }).click();
    const dialog = page.locator(".ai-dialog");
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog).toContainText(
      "AI đề xuất nhân lực theo thời gian thực tế",
    );
    await expect(dialog).toHaveCSS("border-radius", "24px");
    await expect(dialog).toHaveCSS("overflow-x", "hidden");
    expect(await dialog.locator("tbody tr").count()).toBe(
      detail.calculation.processes.length,
    );
    await expect(dialog.locator("thead")).toContainText(
      "Năng lực thực tế dây chuyền",
    );
    const chainValues = await dialog
      .locator("tbody tr td:nth-child(8)")
      .allInnerTexts();
    const chainNumbers = chainValues.map((value) =>
      Number(value.replace(/[^\d]/g, "")),
    );
    for (let index = 1; index < chainNumbers.length; index += 1) {
      expect(chainNumbers[index]).toBeLessThanOrEqual(chainNumbers[index - 1]);
    }
    const footer = dialog.locator("tfoot");
    await expect(footer).toContainText("Tổng nhân lực");
    await expect(footer.locator("td").nth(2)).toHaveText(/\d+/);
    await expect(footer.locator("td").nth(3)).toHaveText(/\d+/);
    await expect(dialog).toContainText(
      "Lưu và áp dụng sẽ ghi ngay và chuyển cơ sở tính sang thực tế.",
    );

    await dialog
      .getByRole("button", { name: "Lưu", exact: true })
      .click();
    await expect(page.locator("body")).toContainText(
      "Đã lưu đề xuất nhân lực và chuyển cơ sở tính sang thực tế.",
    );
    await expect(dialog).toBeHidden();
    await page.waitForTimeout(400);

    await expectActualBarsAligned();
    expect(await actualBar.locator(".gb-text").innerText()).toBe(
      actualTextBefore,
    );
    expect(await firstBanner.innerText()).not.toBe(bannerBefore);

    const savedDetail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();
    const firstSavedStation = savedDetail.calculation.processes[0].stations[0];
    expect(firstSavedStation.allocated_manpower).toBeGreaterThan(
      detail.calculation.processes[0].stations[0].allocated_manpower,
    );
    expect(savedDetail.plan.basis_mode).toBe("ACTUAL");

    const aiRows = savedDetail.ai_staffing?.processes || [];
    const totalProposed = aiRows.reduce(
      (sum, row) => sum + Math.max(0, Number(row.proposed_staff) || 0),
      0,
    );
    const totalRequired = aiRows.reduce(
      (sum, row) => sum + Math.max(0, Number(row.required_staff) || 0),
      0,
    );
    await expect(manpowerCard.locator(".app-stat-value")).toHaveText(
      `${totalProposed}/${totalRequired}`,
    );
    await expect(manpowerCard).toContainText("Đủ nhân lực theo đề xuất AI");
    expect(await manpowerCard.locator(".app-stat-value").innerText()).not.toBe(
      manpowerBefore,
    );
    await expect(cycleCard.locator(".app-stat-value")).toHaveText(
      expectedCycleValue,
    );
    const resultCard = page
      .locator(".card-statistic")
      .filter({ hasText: "Kết quả" })
      .first();
    await expect(resultCard.locator(".app-stat-value")).toHaveText("Khả thi");

    const actualAfterApply = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        { headers: authHeaders() },
      )
    ).json();
    const secondsByStation = new Map(
      (actualAfterApply.summary || []).map((row) => [
        row.plan_station_id,
        row.seconds_per_piece,
      ])
    );
    for (const process of savedDetail.calculation.processes) {
      const actualTotal = process.stations.reduce(
        (sum, station) =>
          sum + (secondsByStation.get(station.plan_station_id) || 0),
        0
      );
      expect(process.actual_total_seconds_per_pcs).toBeCloseTo(actualTotal, 0);
      for (const station of process.stations) {
        expect(station.planning_time_seconds).toBeCloseTo(
          secondsByStation.get(station.plan_station_id) || 0,
          0
        );
      }
    }

    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    await expectActualBarsAligned();
    expect(await actualBar.locator(".gb-text").innerText()).toBe(
      actualTextBefore,
    );
    await expect(manpowerCard.locator(".app-stat-value")).toHaveText(
      `${totalProposed}/${totalRequired}`,
    );
    await expect(manpowerCard).toContainText("Đủ nhân lực theo đề xuất AI");
    await expect(cycleCard.locator(".app-stat-value")).toHaveText(
      expectedCycleValue,
    );
    await expect(resultCard.locator(".app-stat-value")).toHaveText("Khả thi");

    const actualRows = page.locator(".chart-shell .actual-row");
    await expect(actualRows.first()).toBeVisible();
    await page.locator(".actual-switch").click();
    await expect(actualRows).toHaveCount(0);
    await page.locator(".actual-switch").click();
    await expect(actualRows).toHaveCount(detail.calculation.processes.length);
  });

  test("chuông AI mở lại bản đã lưu và xuất Excel bảng đang chỉnh sửa", async ({
    page,
  }) => {
    const { planId } = await createPlanWithActuals(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    await page.getByRole("button", { name: "AI đề xuất" }).click();
    const dialog = page.locator(".ai-dialog");
    await expect(dialog).toBeVisible({ timeout: 15000 });

    const firstStaffInput = dialog.locator("tbody input").first();
    await firstStaffInput.fill("3");
    await firstStaffInput.press("Tab");

    const downloadPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "In Excel" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^AI_De_xuat_nhan_luc_.*\.xlsx$/
    );

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.worksheets[0];
    expect(worksheet.name).toBe("AI de xuat nhan luc");

    const cells = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        cells.push(String(cell.value ?? ""));
      });
    });
    const content = cells.join(" ");
    expect(content).toContain("BẢNG ĐỀ XUẤT NHÂN LỰC SẢN XUẤT");
    expect(content).toContain("Khách cân chuyền");
    expect(content).toContain("Đơn cân chuyền");
    expect(content).toContain("18/11/2026");
    expect(content).toContain("In kem hàn");
    expect(content).toContain("Tổng cycle time");
    expect(content).not.toContain("Phân tích AI");
    expect(workbook.model.media.length).toBeGreaterThan(0);

    let headerRowNumber = 0;
    let totalsRowNumber = 0;
    worksheet.eachRow((row) => {
      const values = row.values;
      if (values.includes("Công đoạn")) headerRowNumber = row.number;
      if (values.includes("TỔNG CỘNG")) totalsRowNumber = row.number;
    });
    expect(headerRowNumber).toBeGreaterThan(0);
    expect(totalsRowNumber).toBeGreaterThan(headerRowNumber);

    const headerValues = worksheet
      .getRow(headerRowNumber)
      .values.slice(1)
      .map(String);
    expect(headerValues).toContain("Cycle time");
    expect(headerValues).toContain("Đề xuất");
    expect(headerValues).toContain("Tiến độ sản xuất");
    expect(headerValues).toContain("Năng lực thực tế dây chuyền");
    expect(headerValues).not.toContain("Hiện");
    expect(headerValues).not.toContain("Cần");
    expect(headerValues).not.toContain("Năng lực dự kiến");
    expect(headerValues).not.toContain("Actual CT (s/pcs)");

    const cycleColumn = headerValues.indexOf("Cycle time") + 1;
    const proposedColumn = headerValues.indexOf("Đề xuất") + 1;
    const progressColumn = headerValues.indexOf("Tiến độ sản xuất") + 1;
    const firstDataRow = worksheet.getRow(headerRowNumber + 1);
    const secondDataRow = worksheet.getRow(headerRowNumber + 2);

    expect(Number(firstDataRow.getCell(cycleColumn).value)).toBe(420);
    expect(Number(firstDataRow.getCell(proposedColumn).value)).toBe(3);
    expect(firstDataRow.getCell(cycleColumn).numFmt).toContain("s/pcs");
    expect(firstDataRow.getCell(progressColumn).numFmt).toContain("pcs");
    expect(firstDataRow.getCell(proposedColumn).fill.fgColor.argb).toBe(
      "FFE5E7EB",
    );
    expect(secondDataRow.getCell(proposedColumn).fill?.fgColor?.argb).not.toBe(
      "FFE5E7EB",
    );
    expect(
      Number(worksheet.getRow(totalsRowNumber).getCell(cycleColumn).value),
    ).toBe(672);

    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".actual-ai-bell")).toBeEnabled();

    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    await expect(page.locator(".actual-ai-bell")).toBeEnabled();
    await page.locator(".actual-ai-bell").click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("tbody input").first()).toHaveValue("3");
  });

  test("nút edit trên banner mở dialog nhập thời gian thực tế", async ({
    page,
  }) => {
    const planId = await createPlanWithoutStations(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    await page
      .locator(
        '.chart-shell .shr button[title="Nhập thời gian thực tế"]',
      )
      .first()
      .click();

    await expect(page.locator("body")).toContainText(
      "Nhập thời gian thực tế",
    );
    await expect(page.getByLabel("Số lượng đo")).toHaveCount(0);
    await page.getByLabel("Thời gian thực tế").fill("12.5");
    const measuredDialog = page
      .locator(".v-dialog")
      .filter({ hasText: "Nhập thời gian thực tế" });
    await measuredDialog
      .getByRole("button", { name: "Lưu", exact: true })
      .click();
    await page.waitForTimeout(600);

    await expect(
      page.locator(".chart-shell .actual-row .gb--actual").first(),
    ).toBeVisible();
  });

  test("API Estimate trả về TG định mức (fallback khi chưa cấu hình AI)", async ({
    page,
  }) => {
    const res = await page.request.post(
      `${API}/Manufacture/ProductionPlanning/Processes/Estimate`,
      {
        headers: authHeaders(),
        data: { process_name: "Dán linh kiện", department_name: "SMT" },
      },
    );
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.standard_seconds).toBeGreaterThan(0);
    expect(body.stations.length).toBeGreaterThan(0);
    expect(["ai", "default"]).toContain(body.source);
  });

  test("Cài đặt có card cấu hình AI cho admin", async ({ page }) => {
    await page.goto("/Cai-dat/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);

    await expect(page.locator("body")).toContainText(
      "AI ước tính thời gian định mức",
    );
    await expect(page.getByLabel("Base URL")).toBeTruthy();
  });

  test("nút AI ước tính điền TG chuẩn ở form tạo", async ({ page }) => {
    await page.goto("/Ke-hoach-san-xuat/Tao-moi");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);

    await page
      .getByRole("combobox", { name: /Tên quy trình/ })
      .fill("Dán linh kiện");
    await page.getByLabel("Phòng ban").fill("SMT");
    await page
      .locator('button[title="AI ước tính thời gian định mức"]')
      .click();
    await page.waitForTimeout(2500);

    const value = await page.getByLabel("TG chuẩn").inputValue();
    expect(Number(value)).toBeGreaterThan(0);
  });
});

async function createPlanWithActuals(page) {
  const planId = await createPlanWithoutStations(page);
  const detail = await (
    await page.request.get(
      `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
      { headers: authHeaders() },
    )
  ).json();

  for (const process of detail.calculation.processes) {
    for (const station of process.stations) {
      const res = await page.request.post(
        `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Actuals`,
        {
          headers: authHeaders(),
          data: {
            plan_station_id: station.plan_station_id,
            quantity_completed: 100,
            defect_quantity: 0,
            processing_seconds: station.planning_time_seconds * 100 * 1.4,
          },
        },
      );
      expect(res.ok()).toBeTruthy();
    }
  }

  return { planId, detail };
}

async function createPlanWithoutStations(page) {
  const res = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Plans/Add`,
    {
      headers: authHeaders(),
      data: {
        customer_name: "Khách cân chuyền",
        order_name: "Đơn cân chuyền",
        order_quantity: 5000,
        target_quantity: 2000,
        production_date: "2026-11-18",
        period_type: "DAY",
        basis_mode: "STANDARD",
        gross_available_seconds: 8 * 3600,
        break_seconds: 288,
        planned_nonproduction_seconds: 0,
        efficiency_percent: 90,
        departments: [
          { department_name: "Phòng SMT", available_manpower: 8 },
        ],
        processes: [
          {
            name: "In kem hàn",
            department_name: "Phòng SMT",
            standard_time_seconds: 300,
            sequence: 1,
            planned_quantity: 2000,
          },
          {
            name: "Kiểm tra AOI",
            department_name: "Phòng SMT",
            standard_time_seconds: 180,
            sequence: 2,
            planned_quantity: 2000,
          },
        ],
      },
    },
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.id;
}
