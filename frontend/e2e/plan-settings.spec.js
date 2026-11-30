const { test, expect } = require("@playwright/test");
const { authHeaders } = require("./auth");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";

async function createPlan(page) {
  const payload = {
    customer_name: "Khách cài đặt E2E",
    order_name: "Đơn cài đặt E2E",
    order_quantity: 5000,
    target_quantity: 1200,
    production_date: "2026-11-18",
    period_type: "DAY",
    basis_mode: "STANDARD",
    gross_available_seconds: 8 * 3600,
    break_seconds: 288,
    planned_nonproduction_seconds: 3600,
    efficiency_percent: 90,
    departments: [{ department_name: "Lắp ráp cài đặt E2E", available_manpower: 5 }],
    processes: [
      {
        name: "Dán linh kiện cài đặt E2E",
        department_name: "Lắp ráp cài đặt E2E",
        standard_time_seconds: 120,
        sequence: 1,
        planned_quantity: 1200,
      },
    ],
  };
  const res = await page.request.post(`${API}/Manufacture/ProductionPlanning/Plans/Add`, {
    data: payload,
    headers: authHeaders(),
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.id;
}

test.describe("Cài đặt mô phỏng", () => {
  test("mặc định khi tạo mới: 8h, tổn thất 0%, hiệu suất 100%, net 7h", async ({
    page,
  }) => {
    await page.goto("/Ke-hoach-san-xuat/Tao-moi");
    await page.waitForLoadState("networkidle");

    await expect(page.getByLabel("Tổn thất")).toHaveValue("0");
    await expect(page.getByLabel("Hiệu suất")).toHaveValue("100");
    await expect(page.locator(".plan-controls")).toContainText("Net 7 giờ");
    await expect(
      page.getByRole("button", { name: "8h", exact: true }),
    ).toHaveClass(/v-btn--active/);
  });

  test("bấm Lưu ghi DB rồi đóng dialog", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    const dialog = page.locator(".plan-settings-dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("Tên khách hàng").fill("Khách đã lưu cài đặt");
    await dialog.getByLabel("Tổn thất").fill("5");
    await dialog.getByLabel("Hiệu suất").fill("95");
    await dialog
      .getByRole("button", { name: "Lưu", exact: true })
      .click();

    await expect(dialog).toBeHidden();
    await expect(page.locator("body")).toContainText(
      "Đã cập nhật kế hoạch sản xuất",
    );

    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();
    expect(detail.plan.customer_name).toBe("Khách đã lưu cài đặt");
    expect(detail.plan.efficiency_percent).toBe(95);
    expect(detail.plan.break_seconds).toBeCloseTo(8 * 3600 * 0.05, 0);
    expect(detail.plan.planned_nonproduction_seconds).toBe(3600);
  });

  test("đổi giờ trong dialog chỉ áp dụng sau khi bấm Lưu", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    const activeRow = page.locator(".scenario-row--active");
    await expect(activeRow).toContainText("8h");

    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    const dialog = page.locator(".plan-settings-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "10h", exact: true }).click();
    await expect(activeRow).toContainText("8h");

    await dialog.getByRole("button", { name: "Đóng" }).click();
    await expect(dialog).toBeHidden();
    await expect(activeRow).toContainText("8h");

    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    await dialog.getByRole("button", { name: "10h", exact: true }).click();
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(activeRow).toContainText("10h");
  });

  test("đóng dialog bằng nút X huỷ mọi thay đổi chưa lưu", async ({
    page,
  }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    const dialog = page.locator(".plan-settings-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Tên khách hàng").fill("Không được lưu");
    await dialog.getByLabel("Hiệu suất").fill("80");
    await dialog.getByRole("button", { name: "Đóng" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Tên khách hàng")).toHaveValue(
      "Khách cài đặt E2E",
    );
    await expect(dialog.getByLabel("Hiệu suất")).toHaveValue("90");

    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();
    expect(detail.plan.customer_name).toBe("Khách cài đặt E2E");
    expect(detail.plan.efficiency_percent).toBe(90);
  });
});
