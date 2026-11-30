const { test, expect } = require("@playwright/test");
const ExcelJS = require("exceljs");
const { authHeaders } = require("./auth");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";

const suffix = `${String(Date.now()).slice(-6)}${Math.random()
  .toString(36)
  .slice(2, 5)}`;
let departmentSeq = 0;

async function apiPost(page, path, data) {
  const res = await page.request.post(`${API}${path}`, {
    data,
    headers: authHeaders(),
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

async function ensureDepartment(page, name) {
  departmentSeq += 1;
  const created = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Departments/Add`,
    {
      data: { code: `DEPT-${suffix}-${departmentSeq}`, name },
      headers: authHeaders(),
    },
  );
  const list = await (
    await page.request.get(`${API}/Manufacture/ProductionPlanning/Departments`, {
      headers: authHeaders(),
    })
  ).json();
  const row = list.find((item) => item.name === name);
  expect(
    row,
    `Không tạo được phòng ban ${name} (${created.status()} ${await created.text()})`,
  ).toBeTruthy();
  return row.id;
}

async function addJobItem(page, code, name, keywords, departmentId = null) {
  const payload = { code, name, keywords, is_active: 1 };
  if (departmentId) payload.department_id = departmentId;
  const created = await apiPost(
    page,
    "/Manufacture/ProductionPlanning/JobItems/Add",
    payload,
  );
  return created.id;
}

async function addEmployee(page, code, name, departmentId, jobIds) {
  const created = await apiPost(
    page,
    "/Manufacture/ProductionPlanning/Employees/Add",
    { code, name, department_id: departmentId, job_ids: jobIds, is_active: 1 },
  );
  return created.id;
}

async function createMappingPlan(page) {
  const departmentName = `SMT E2E ${suffix}`;
  const departmentId = await ensureDepartment(page, departmentName);
  const jobId = await addJobItem(
    page,
    `REFLOW-${suffix}`,
    "Hàn reflow",
    "reflow,han,solder",
  );
  await addEmployee(page, `NV-${suffix}-A`, "Minh E2E", departmentId, [jobId]);
  await addEmployee(page, `NV-${suffix}-B`, "Hùng E2E", departmentId, [jobId]);

  const created = await apiPost(
    page,
    "/Manufacture/ProductionPlanning/Plans/Add",
    {
      customer_name: "Khách Mapping E2E",
      order_name: `Đơn Mapping ${suffix}`,
      order_quantity: 1000,
      target_quantity: 100,
      production_date: "2026-11-20",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      departments: [
        { department_name: departmentName, available_manpower: 2 },
      ],
      processes: [
        {
          name: "Reflow E2E",
          department_name: departmentName,
          standard_time_seconds: 500,
          sequence: 1,
          planned_quantity: 100,
        },
      ],
    },
  );
  return { planId: created.id, departmentName };
}

async function createPartialMappingPlan(page) {
  const runSeq = ++departmentSeq;
  const departmentName = `SMT PARTIAL ${suffix}-${runSeq}`;
  const jobSlug = `zx${suffix}${runSeq}`;
  const crossEmployeeCode = `NV-PARTIAL-OTHER-${suffix}-${runSeq}`;
  const crossEmployeeName = `Ngoài Phòng Ban ${suffix}`;
  const departmentId = await ensureDepartment(page, departmentName);
  const jobId = await addJobItem(
    page,
    `CLEANP-${suffix}-${runSeq}`,
    `Hàn ${jobSlug}`,
    `${jobSlug},han`,
  );
  await addEmployee(
    page,
    `NV-PARTIAL-${suffix}-${runSeq}`,
    "Nguyên Hải Đăng",
    departmentId,
    [jobId],
  );
  const otherJobId = await addJobItem(
    page,
    `CHECKPARTIAL-${suffix}-${runSeq}`,
    "Kiểm tra",
    "kiem tra,aoi",
  );
  await addEmployee(
    page,
    `NV-PARTIAL-B-${suffix}-${runSeq}`,
    "Lan Không Khớp",
    departmentId,
    [otherJobId],
  );
  const otherDepartmentId = await ensureDepartment(
    page,
    `SMT OTHER ${suffix}-${runSeq}`,
  );
  await addEmployee(
    page,
    crossEmployeeCode,
    crossEmployeeName,
    otherDepartmentId,
    [jobId],
  );

  const created = await apiPost(
    page,
    "/Manufacture/ProductionPlanning/Plans/Add",
    {
      customer_name: "Khách Mapping Partial E2E",
      order_name: `Đơn Mapping Partial ${suffix}-${runSeq}`,
      order_quantity: 1000,
      target_quantity: 100,
      production_date: "2026-11-20",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      departments: [
        { department_name: departmentName, available_manpower: 2 },
      ],
      processes: [
        {
          name: `CleanP ${jobSlug}`,
          department_name: departmentName,
          standard_time_seconds: 500,
          sequence: 1,
          planned_quantity: 100,
        },
      ],
    },
  );
  return {
    planId: created.id,
    departmentName,
    crossEmployeeCode,
    crossEmployeeName,
  };
}

test.describe("Nhân sự + nghiệp vụ + mapping tự động", () => {
  test("nút Đề xuất nhân lực trên chart thay tên tạm và giữ tên tạm khi thiếu người", async ({
    page,
  }) => {
    const { planId, crossEmployeeCode, crossEmployeeName } =
      await createPartialMappingPlan(page);

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const chart = page.locator(".chart-shell");
    await expect(
      chart.locator(".person-label").filter({ hasText: "NV CLEANP-01" }),
    ).toBeVisible();
    await expect(
      chart.locator(".person-label").filter({ hasText: "NV CLEANP-02" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Đề xuất nhân lực", exact: true })
      .click();

    const dialog = page.locator(".v-dialog").filter({
      hasText: "Phân bổ nhân sự tự động",
    });
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog).toContainText("Nguyên Hải Đăng");

    const preview = await apiPost(
      page,
      `/Manufacture/ProductionPlanning/Plans/${planId}/EmployeeMapping/Preview`,
      {},
    );
    expect(
      preview.rows[0].assigned.map((item) => item.employee_code),
    ).not.toContain(crossEmployeeCode);
    await expect(dialog).not.toContainText(crossEmployeeName);

    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.locator("body")).toContainText(
      "Đã áp dụng phân công nhân sự",
    );

    await expect(
      chart.getByText("Nguyên Hải Đăng").first(),
    ).toBeVisible({ timeout: 10000 });
    await expect(chart).not.toContainText(crossEmployeeName);
    await expect(
      chart.locator(".person-label").filter({ hasText: "NV CLEANP-02" }),
    ).toBeVisible();
    await expect(
      chart.locator(".person-label").filter({ hasText: "NV CLEANP-01" }),
    ).toHaveCount(0);
  });

  test("Tự động phân bổ nhân sự và chart hiện tên NV", async ({ page }) => {
    const { planId } = await createMappingPlan(page);

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    await page.getByRole("button", { name: "Tự động phân bổ" }).click();

    const dialog = page.locator(".v-dialog").filter({
      hasText: "Phân bổ nhân sự tự động",
    });
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByRole("columnheader", { name: "Nghiệp vụ" })).toBeVisible();
    await expect(dialog.getByText(/Hàn reflow\s*×2/)).toBeVisible();
    await expect(dialog).not.toContainText("AI");
    await expect(dialog).toContainText("Minh E2E");
    await expect(dialog).toContainText("Hùng E2E");

    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.locator("body")).toContainText(
      "Đã áp dụng phân công nhân sự",
    );

    const labels = page
      .locator(".chart-shell .person-label")
      .filter({ hasText: /Minh E2E|Hùng E2E/ });
    await expect(labels.first()).toBeVisible({ timeout: 10000 });

    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    await expect(
      page
        .locator(".chart-shell .person-label")
        .filter({ hasText: /Minh E2E|Hùng E2E/ })
        .first(),
    ).toBeVisible();
  });

  test("nhấn thanh thời gian để chỉ định NV cùng phòng ban, cho phép kiêm", async ({ page }) => {
    const departmentName = `SMT QUICK ${suffix}`;
    const departmentId = await ensureDepartment(page, departmentName);
    const reflowJobId = await addJobItem(
      page,
      `QJOB1-${suffix}`,
      "Hàn reflow",
      "reflow,han",
    );
    const assemblyJobId = await addJobItem(
      page,
      `QJOB2-${suffix}`,
      "Lắp ráp",
      "lap rap,assembly",
    );
    await addEmployee(
      page,
      `NVQ-${suffix}-A`,
      "Minh Quick",
      departmentId,
      [reflowJobId, assemblyJobId],
    );
    await addEmployee(
      page,
      `NVQ-${suffix}-B`,
      "Hùng Quick",
      departmentId,
      [reflowJobId, assemblyJobId],
    );
    await addEmployee(
      page,
      `NVQ-${suffix}-C`,
      "Lan Quick",
      departmentId,
      [reflowJobId, assemblyJobId],
    );

    const created = await apiPost(
      page,
      "/Manufacture/ProductionPlanning/Plans/Add",
      {
        customer_name: "Khách Quick E2E",
        order_name: `Đơn Quick ${suffix}`,
        order_quantity: 1000,
        target_quantity: 100,
        production_date: "2026-11-20",
        period_type: "DAY",
        basis_mode: "STANDARD",
        gross_available_seconds: 8 * 3600,
        break_seconds: 0,
        planned_nonproduction_seconds: 0,
        efficiency_percent: 100,
        departments: [
          { department_name: departmentName, available_manpower: 3 },
        ],
        processes: [
          {
            name: "Reflow Quick E2E",
            department_name: departmentName,
            standard_time_seconds: 500,
            sequence: 1,
            planned_quantity: 100,
          },
          {
            name: "Lắp ráp Quick E2E",
            department_name: departmentName,
            standard_time_seconds: 300,
            sequence: 2,
            planned_quantity: 100,
          },
        ],
      },
    );
    const planId = created.id;

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    await page
      .locator(".chart-shell .gb:not(.gb--actual):not(.gb--ov)")
      .first()
      .click();

    let picker = page.locator(".v-dialog").filter({
      hasText: "Chọn nhân viên cho công đoạn",
    });
    await expect(picker).toBeVisible({ timeout: 10000 });
    await expect(picker).toContainText("Minh Quick");
    await expect(picker).toContainText("Hùng Quick");
    await expect(picker).not.toContainText("Khác phòng ban");

    await picker.locator(".employee-tile", { hasText: "Minh Quick" }).click();
    await picker.getByRole("button", { name: /Lưu 1 NV/ }).click();
    await expect(page.locator("body")).toContainText(
      "Đã chỉ định nhân viên cho công đoạn",
    );

    const secondBanner = page.locator(".chart-shell .shr").nth(1);
    const secondBar = secondBanner.locator(
      "xpath=following-sibling::div[contains(@class,'grow-row')][1]//div[contains(@class,'gb') and not(contains(@class,'gb--actual'))][1]",
    );
    await secondBar.click();

    picker = page.locator(".v-dialog").filter({
      hasText: "Chọn nhân viên cho công đoạn",
    });
    await expect(picker).toBeVisible({ timeout: 10000 });
    await picker.locator(".employee-tile", { hasText: "Minh Quick" }).click();
    await picker.getByRole("button", { name: /Lưu 1 NV/ }).click();

    await expect(page.locator("body")).toContainText(
      "Đã chỉ định nhân viên cho công đoạn",
    );
    await expect(
      page.locator(".chart-shell").getByText(/Minh Quick/).first(),
    ).toBeVisible();
    await expect(
      page.locator(".chart-shell .person-label").filter({
        hasText: "Minh Quick",
      }),
    ).toHaveCount(2);
    await expect(page.locator("body")).toContainText(
      "1 người trên 2 phân công",
    );

    await page.getByRole("button", { name: "Tự động phân bổ" }).click();
    const mapping = page.locator(".v-dialog").filter({
      hasText: "Phân bổ nhân sự tự động",
    });
    await expect(mapping).toBeVisible({ timeout: 15000 });
    await expect(mapping).toContainText("Đã chỉ định tay");
    await expect(mapping).toContainText("Minh Quick");
  });

  test("Danh mục: thêm/sửa/xoá nhân sự và nghiệp vụ", async ({ page }) => {
    const jobCode = `JOBUI-${suffix}`;
    const employeeCode = `NVUI-${suffix}`;
    await ensureDepartment(page, `JOB DEPT ${suffix}`);

    await page.goto("/Ke-hoach-san-xuat/Danh-muc");
    await page.waitForLoadState("networkidle");

    await page.getByRole("tab", { name: "Nghiệp vụ" }).click();
    const jobWindow = page
      .locator(".v-window-item")
      .filter({ hasText: "Tên nghiệp vụ" });
    await jobWindow.getByRole("button", { name: "Thêm", exact: true }).click();

    let dialog = page.locator(".v-dialog").filter({
      hasText: "Thêm nghiệp vụ",
    });
    await dialog.getByLabel("Mã nghiệp vụ").fill(jobCode);
    await dialog.getByLabel("Tên nghiệp vụ").fill("Kiểm tra UI");
    await dialog.locator(".v-select").first().click();
    await page.getByRole("option").first().click();
    await dialog
      .getByLabel("Từ khóa (cách nhau bằng dấu phẩy)")
      .fill("kiem tra,aoi");
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();

    await expect(page.locator("body")).toContainText("Đã lưu nghiệp vụ");
    await expect(page.locator("tbody tr", { hasText: "Kiểm tra UI" }).first()).toBeVisible();

    await page.getByRole("tab", { name: "Nhân sự" }).click();
    const employeeWindow = page
      .locator(".v-window-item")
      .filter({ hasText: "Tên nhân sự" });
    await employeeWindow
      .getByRole("button", { name: "Thêm", exact: true })
      .click();

    dialog = page.locator(".v-dialog").filter({
      hasText: "Thêm nhân sự",
    });
    await dialog.getByLabel("Mã nhân sự").fill(employeeCode);
    await dialog.getByLabel("Tên nhân sự").fill("NV UI Mới");
    await dialog.locator(".v-select").first().click();
    await page.getByRole("option").first().click();
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();

    await expect(page.locator("body")).toContainText("Đã lưu nhân sự");
    const row = page.locator("tbody tr", { hasText: employeeCode });
    await expect(row).toBeVisible();

    await row.getByRole("button").first().click();
    dialog = page.locator(".v-dialog").filter({ hasText: "Sửa nhân sự" });
    await dialog.getByLabel("Tên nhân sự").fill("NV UI Đã Sửa");
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();

    await expect(page.locator("tbody tr", { hasText: employeeCode })).toContainText(
      "NV UI Đã Sửa",
    );

    await row.getByRole("button").nth(1).click();
    dialog = page.locator(".v-dialog").filter({ hasText: "Xoá dữ liệu?" });
    await dialog.getByRole("button", { name: "Xoá", exact: true }).click();

    await expect(
      page.locator("tbody tr", { hasText: employeeCode }),
    ).toHaveCount(0);
  });

  test("Tạo kế hoạch: chọn nghiệp vụ tự điền phòng ban và tự tạo nghiệp vụ mới", async ({
    page,
  }) => {
    const departmentName = `AUTO DEPT ${suffix}`;
    const departmentId = await ensureDepartment(page, departmentName);
    const jobName = `Nghiệp vụ E2E ${suffix}`;
    await addJobItem(page, `PICK-${suffix}`, jobName, "pick", departmentId);

    const newProcessName = `Quy trình tự tạo ${suffix}`;
    const newDepartmentName = `AUTO DEPT NEW ${suffix}`;

    await page.goto("/Ke-hoach-san-xuat/Tao-moi");
    await page.waitForLoadState("networkidle");

    const processInput = page.getByRole("combobox", {
      name: /Tên quy trình/,
    });
    await processInput.click();
    await processInput.fill(jobName);
    await page.getByRole("option", { name: jobName }).click();
    await expect(page.getByLabel("Phòng ban")).toHaveValue(departmentName);

    await processInput.fill("");
    await expect(page.getByLabel("Phòng ban")).toHaveValue("");

    await processInput.fill(newProcessName);
    await page.getByLabel("Phòng ban").fill(newDepartmentName);
    await page.getByLabel("TG chuẩn").fill("60");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.locator("tbody")).toContainText(newProcessName);

    await page.getByLabel("Tên khách hàng").fill("Khách E2E");
    await page.getByLabel("Đơn hàng").fill(`Đơn tự tạo ${suffix}`);
    await page.getByLabel("Target kỳ này").fill("10");
    await page.getByRole("button", { name: "Tạo kế hoạch" }).click();

    await expect(page).toHaveURL(/\/Ke-hoach-san-xuat\/\d+$/, {
      timeout: 15000,
    });

    await page.goto("/Ke-hoach-san-xuat/Danh-muc");
    await page.waitForLoadState("networkidle");
    await page.getByRole("tab", { name: "Nghiệp vụ" }).click();
    const jobWindow = page
      .locator(".v-window-item")
      .filter({ hasText: "Tên nghiệp vụ" });
    await expect(jobWindow.locator("tbody")).toContainText(newProcessName);
  });

  test("xuất Excel bảng cân bằng chuyền kèm tên nhân sự và số liệu thực tế", async ({
    page,
  }) => {
    const { planId } = await createPartialMappingPlan(page);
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

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    await page
      .getByRole("button", { name: "Đề xuất nhân lực", exact: true })
      .click();
    const dialog = page.locator(".v-dialog").filter({
      hasText: "Phân bổ nhân sự tự động",
    });
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.locator("body")).toContainText(
      "Đã áp dụng phân công nhân sự",
    );
    await expect(
      page.locator(".chart-shell").getByText("Nguyên Hải Đăng").first(),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(
      /^Can_bang_chuyen_.*\.xlsx$/,
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());
    const sheet = workbook.worksheets[0];
    expect(sheet.name).toBe("Can bang chuyen");

    const cells = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        cells.push(String(cell.value ?? ""));
      });
    });
    const content = cells.join(" ");
    expect(content).toContain("BẢNG CÂN BẰNG CHUYỀN THEO CÔNG ĐOẠN");
    expect(content).toContain("Nhân viên");
    expect(content).toContain("Nguyên Hải Đăng");
    expect(content).toContain("Chưa có người");
    expect(content).toContain("Năng lực thực tế (pcs)");
  });
});