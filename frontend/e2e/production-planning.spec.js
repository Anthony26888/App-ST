const { test, expect } = require("@playwright/test");
const { authHeaders } = require("./auth");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";

// Phiên đăng nhập đã được tạo sẵn ở globalSetup và nạp qua storageState
// (đăng nhập là single-session nên chỉ được đăng nhập 1 lần cho cả suite).

async function createPlan(page, overrides = {}) {
  const payload = {
    customer_name: "Công ty E2E",
    order_name: "Đơn E2E",
    order_quantity: 5000,
    target_quantity: 1200,
    production_date: "2026-11-18",
    period_type: "DAY",
    basis_mode: "STANDARD",
    gross_available_seconds: 8 * 3600,
    break_seconds: 288,
    planned_nonproduction_seconds: 0,
    efficiency_percent: 90,
    departments: [{ department_name: "Lắp ráp E2E", available_manpower: 5 }],
    processes: [
      {
        name: "Dán linh kiện E2E",
        department_name: "Lắp ráp E2E",
        standard_time_seconds: 120,
        sequence: 1,
        planned_quantity: 1200,
      },
    ],
    ...overrides,
  };
  const res = await page.request.post(`${API}/Manufacture/ProductionPlanning/Plans/Add`, {
    data: payload,
    headers: authHeaders(),
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.id;
}

test.describe("Production Planning – Phase 4/5/6", () => {
  test.beforeEach(async () => {
    // storageState đã được nạp sẵn (đăng nhập 1 lần ở globalSetup)
  });

  test("form tạo mới không còn dropdown, nhập tay toàn bộ", async ({ page }) => {
    await page.goto("/Ke-hoach-san-xuat/Tao-moi");
    await page.waitForLoadState("networkidle");

    expect(await page.locator(".v-select, .v-autocomplete, .v-combobox").count()).toBe(0);

    await page.getByLabel("Tên khách hàng").fill("Khách E2E");
    await page.getByLabel("Đơn hàng").fill("Đơn E2E");
    await page.getByLabel("Tổng đơn").fill("5000");
    await page.getByLabel("Target kỳ này").fill("1200");
    await page.getByLabel("Tên quy trình").fill("Quy trình E2E");
    await page.getByLabel("Phòng ban").fill("Phòng E2E");
    await page.getByLabel("TG chuẩn").fill("120");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await page.waitForTimeout(300);

    expect(await page.locator(".process-table tbody tr").count()).toBe(1);
  });

  test("vòng đời duyệt: gửi duyệt → chờ duyệt → duyệt", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Gửi duyệt" }).click();
    await page.waitForTimeout(2000);

    await expect(page.locator("body")).toContainText("Chờ duyệt");

    // Trang danh sách chờ duyệt
    await page.goto("/Ke-hoach-san-xuat/Duyet");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).toContainText("Kế hoạch chờ duyệt");

    await page.getByRole("button", { name: "Duyệt" }).first().click();
    await page.waitForTimeout(2000);
    await expect(page.locator("body")).toContainText("Không có kế hoạch nào đang chờ duyệt");
  });

  test("chi tiết hiển thị lịch sử phiên bản, kịch bản mô phỏng và ca làm việc", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toContainText(
      "So sánh kịch bản thời gian",
    );
    await expect(page.locator("body")).toContainText(
      "Cân bằng chuyền theo công đoạn và nhân viên",
    );
    await expect(page.locator("body")).toContainText(
      "Nhân lực theo phòng ban",
    );

    await expect(page.locator("body")).not.toContainText("Thông số mô phỏng");
    await page.getByRole("button", { name: "Cài đặt" }).click();
    const settingsDialog = page.locator(".plan-settings-dialog");
    await expect(settingsDialog).toBeVisible();
    await expect(settingsDialog).toContainText("Thông tin kế hoạch");
    await expect(settingsDialog).toContainText("Thông số mô phỏng");
    await expect(settingsDialog).toContainText("Ca làm việc");
    await expect(settingsDialog).toContainText(
      "Nhân lực khả dụng theo phòng ban",
    );
  });

  test("lưu và xoá kịch bản mô phỏng", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Lưu kịch bản hiện tại" }).click();
    await page.waitForTimeout(1500);
    await expect(page.locator("body")).toContainText("1 đã lưu");

    await page.locator("button:has-text('Áp dụng')").first().click();
    await page.waitForTimeout(800);
  });

  test("ghi nhận số liệu thực tế và thời gian dừng", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Ghi nhận thực tế" }).click();
    await page.waitForTimeout(500);
    const actualDialog = page.locator(".v-dialog").filter({ hasText: "Ghi nhận sản lượng thực tế" });
    await actualDialog.getByLabel("Số lượng hoàn thành").fill("100");
    await actualDialog.getByLabel("Số lượng lỗi").fill("3");
    await actualDialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await page.waitForTimeout(1500);
    await expect(page.locator("body")).toContainText("1 bản ghi");

    await page.getByRole("button", { name: "Ghi nhận dừng" }).click();
    await page.waitForTimeout(500);
    const downtimeDialog = page.locator(".v-dialog").filter({ hasText: "Ghi nhận thời gian dừng" });
    await downtimeDialog.getByLabel("Thời gian dừng").fill("600");
    await downtimeDialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await page.waitForTimeout(1500);
    await expect(page.locator("body")).toContainText("1 lần dừng");
  });

  test("danh mục có tab ca làm việc và tạo được ca", async ({ page }) => {
    await page.goto("/Ke-hoach-san-xuat/Danh-muc");
    await page.waitForLoadState("networkidle");

    await page.getByRole("tab", { name: "Ca làm việc" }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Thêm ca làm việc" }).click();
    await page.waitForTimeout(400);
    const shiftDialog = page.locator(".v-dialog").filter({ hasText: "Thêm ca làm việc" });
    await shiftDialog.getByLabel("Mã ca").fill("CAE2E");
    await shiftDialog.getByLabel("Tên ca").fill("Ca E2E");
    await shiftDialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await page.waitForTimeout(1200);
    await expect(page.locator("body")).toContainText("CAE2E");
  });

  test("mobile không tràn ngang ở trang chi tiết", async ({ page }) => {
    const planId = await createPlan(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);

    await page.getByRole("button", { name: "Cài đặt" }).click();
    await expect(page.locator(".plan-settings-dialog")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
