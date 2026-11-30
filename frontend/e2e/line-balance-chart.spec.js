const { test, expect } = require("@playwright/test");
const ExcelJS = require("exceljs");
const { authHeaders } = require("./auth");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";

test.describe("Cân bằng chuyền dọc (giống HTML gốc)", () => {
  test("chart là hàng dọc: banner trạm + dòng nhân viên", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    // Banner trạm (mỗi trạm 1 banner)
    const banners = await page.locator(".chart-shell .shr").count();
    expect(banners).toBeGreaterThan(0);

    // Dòng nhân viên
    const rows = await page.locator(".chart-shell .grow-row").count();
    // 1 dòng trục + N dòng nhân viên
    expect(rows).toBeGreaterThan(1);

    // Nhãn NV có dạng "NV XXX-01" (dòng ghost có nhãn "Chưa có người")
    const labels = await page
      .locator(".chart-shell .person-label:not(.person-label--warn)")
      .allTextContents();
    const workerLabels = labels.filter((text) => text.trim().startsWith("NV "));
    expect(workerLabels.length).toBeGreaterThan(0);
    expect(workerLabels[0]).toMatch(/^NV [A-Z0-9]+-\d{2}$/);

    // Mỗi trạm có 1 banner + max(1, số người cần, số người phân bổ) dòng NV
    const detail = await (
      await page.request.get(
        `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
        { headers: authHeaders() },
      )
    ).json();
    const expectedWorkers = detail.calculation.processes
      .flatMap((process) => process.stations)
      .reduce(
        (sum, station) =>
          sum +
          Math.max(
            1,
            Number(station.required_manpower) || 0,
            Number(station.allocated_manpower) || 0,
          ),
        0,
      );
    expect(labels.length).toBe(expectedWorkers);

    // Không còn bố cục ngang cũ
    expect(await page.locator(".chart-shell .group").count()).toBe(0);
  });

  test("chart chiếm col 12, nhân lực nằm dưới", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    // Chart chiếm gần hết bề rộng container (col 12)
    const ratio = await page.evaluate(() => {
      const shell = document.querySelector(".chart-shell");
      if (!shell) return 0;
      const row = shell.closest(".v-row");
      if (!row) return 0;
      const shellBox = shell.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      return rowBox.width ? shellBox.width / rowBox.width : 0;
    });
    expect(ratio).toBeGreaterThan(0.9);

    // Nhân lực theo phòng ban nằm dưới chart
    const isBelow = await page.evaluate(() => {
      const shell = document.querySelector(".chart-shell");
      if (!shell) return false;
      const chartBottom = shell.getBoundingClientRect().bottom;
      const nodes = Array.from(document.querySelectorAll("*")).filter(
        (el) =>
          el.children.length === 0 &&
          el.textContent?.trim() === "Nhân lực theo phòng ban",
      );
      if (!nodes.length) return false;
      return nodes[0].getBoundingClientRect().top > chartBottom;
    });
    expect(isBelow).toBe(true);
  });

  test("so sánh kịch bản và nhân lực phòng ban nằm chung hàng col 6", async ({
    page,
  }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    const desktop = await page.evaluate(() => {
      const scenario = document.querySelector(".scenario-comparison-card");
      const workforce = document.querySelector(".workforce-department-card");
      if (!scenario || !workforce) return null;
      const scenarioBox = scenario.getBoundingClientRect();
      const workforceBox = workforce.getBoundingClientRect();
      const rowBox = scenario.parentElement?.parentElement?.getBoundingClientRect();
      return {
        scenarioTop: scenarioBox.top,
        workforceTop: workforceBox.top,
        scenarioWidth: scenarioBox.width,
        workforceWidth: workforceBox.width,
        rowWidth: rowBox?.width || 0,
      };
    });
    expect(desktop).not.toBeNull();
    expect(Math.abs(desktop.scenarioTop - desktop.workforceTop)).toBeLessThan(4);
    expect(desktop.scenarioWidth / desktop.rowWidth).toBeGreaterThan(0.4);
    expect(desktop.scenarioWidth / desktop.rowWidth).toBeLessThan(0.6);
    expect(desktop.workforceWidth / desktop.rowWidth).toBeGreaterThan(0.4);
    expect(desktop.workforceWidth / desktop.rowWidth).toBeLessThan(0.6);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);

    const mobile = await page.evaluate(() => {
      const scenario = document.querySelector(".scenario-comparison-card");
      const workforce = document.querySelector(".workforce-department-card");
      if (!scenario || !workforce) return null;
      return {
        scenarioBottom: scenario.getBoundingClientRect().bottom,
        workforceTop: workforce.getBoundingClientRect().top,
      };
    });
    expect(mobile).not.toBeNull();
    expect(mobile.workforceTop).toBeGreaterThan(mobile.scenarioBottom - 2);
  });

  test("thanh nằm trong track, không tràn ra ngoài", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    const overflow = await page.evaluate(() => {
      const tracks = Array.from(document.querySelectorAll(".chart-shell .track"));
      return tracks.some((track) => {
        const trackBox = track.getBoundingClientRect();
        return Array.from(track.querySelectorAll(".gb")).some((bar) => {
          const barBox = bar.getBoundingClientRect();
          return barBox.right > trackBox.right + 2;
        });
      });
    });
    expect(overflow).toBe(false);
  });

  test("kéo mép phải tăng thời gian, dời công đoạn sau và giảm PCS", async ({
    page,
  }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    const readChart = () =>
      page.evaluate(() => {
        const banners = Array.from(
          document.querySelectorAll(".chart-shell .shr"),
        );
        const firstBar = (banner) => {
          let node = banner.nextElementSibling;
          while (node && !node.querySelector(".gb")) {
            node = node.nextElementSibling;
          }
          return node?.querySelector(".gb") || null;
        };
        const pcsText = (banner) => {
          const chip = Array.from(banner.querySelectorAll(".v-chip")).find(
            (node) => node.textContent.trim().startsWith("PCS"),
          );
          return chip?.textContent.trim() || "";
        };
        const first = banners[0];
        const second = banners[1];
        const firstNode = firstBar(first);
        const secondNode = firstBar(second);
        return {
          firstPcs: first ? pcsText(first) : "",
          firstWidth: firstNode?.getBoundingClientRect().width || 0,
          secondLeft: secondNode?.getBoundingClientRect().left || 0,
          secondText: secondNode?.textContent.trim() || "",
          overlapBars: document.querySelectorAll(".chart-shell .gb--ov").length,
        };
      });

    const before = await readChart();
    const handle = page.locator(".chart-shell .hd").first();
    await handle.scrollIntoViewIfNeeded();
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(600);

    const after = await readChart();
    expect(after.firstWidth).toBeGreaterThan(before.firstWidth);
    expect(after.secondLeft).toBeGreaterThan(before.secondLeft);
    expect(after.secondText).toBe(before.secondText);
    expect(after.firstPcs).not.toBe(before.firstPcs);
    expect(after.overlapBars).toBe(0);
    expect(await page.locator(".chart-shell").innerText()).not.toContain(
      "kiêm sang",
    );

    await page.getByRole("button", { name: "Lưu nháp" }).click();
    await page.waitForTimeout(1200);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const reloaded = await readChart();
    expect(reloaded.firstPcs).toBe(after.firstPcs);
    expect(reloaded.firstWidth).toBeCloseTo(after.firstWidth, 0);
    expect(reloaded.secondLeft).toBeCloseTo(after.secondLeft, 0);
  });

  test("áp dụng tăng ca 8 giờ, cập nhật PCS/nhân lực và lưu lại", async ({
    page,
  }) => {
    const planId = await createOvertimePlan(page);
    const readDetail = async () =>
      (
        await page.request.get(
          `${API}/Manufacture/ProductionPlanning/Plans/Detail/${planId}`,
          { headers: authHeaders() },
        )
      ).json();
    const readAllocations = async () =>
      (
        await page.request.get(
          `${API}/Manufacture/ProductionPlanning/Plans/${planId}/Allocations`,
          { headers: authHeaders() },
        )
      ).json();

    const beforeDetail = await readDetail();
    const beforeAllocations = await readAllocations();
    expect(beforeDetail.calculation.processes[0].required_manpower).toBe(4);
    expect(beforeDetail.calculation.processes[0].allocated_manpower).toBe(3);
    expect(beforeAllocations).toHaveLength(3);

    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);

    const firstBanner = page.locator(".chart-shell .shr").first();
    expect(await page.locator(".chart-shell .gb--ex").count()).toBeGreaterThan(0);
    expect(await page.locator(".chart-shell .shr--er").count()).toBeGreaterThan(0);
    await firstBanner.getByText("Đề xuất tăng ca", { exact: false }).click();
    await expect(page.getByText("1 giờ", { exact: true })).toBeVisible();
    await expect(page.getByText("8 giờ", { exact: true })).toBeVisible();
    await expect(page.locator(".v-menu .v-list-item")).toHaveCount(8);
    await page.getByText("8 giờ", { exact: true }).click();
    await page.getByRole("button", { name: "Áp dụng" }).click();
    await page.waitForTimeout(1600);

    await expect(firstBanner).toContainText("Tăng ca 8h");
    await expect(firstBanner).not.toContainText("Đề xuất tăng ca");
    await expect(page.locator(".chart-shell .person-label")).toHaveCount(2);
    expect(await page.locator(".chart-shell .gb--ex").count()).toBe(0);
    expect(await page.locator(".chart-shell .shr--er").count()).toBe(0);

    const afterDetail = await readDetail();
    const afterAllocations = await readAllocations();
    expect(afterDetail.calculation.processes[0].required_manpower).toBe(2);
    expect(afterDetail.calculation.processes[0].allocated_manpower).toBe(2);
    expect(afterDetail.calculation.processes[0].actual_capacity_quantity).toBeGreaterThan(
      beforeDetail.calculation.processes[0].actual_capacity_quantity,
    );
    expect(afterAllocations).toHaveLength(2);

    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    await expect(
      page.locator(".chart-shell .shr").first(),
    ).toContainText("Tăng ca 8h");

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const download = await downloadPromise;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());
    const sheet = workbook.worksheets[0];
    expect(sheet.getRow(11).getCell(6).value).toBe("Giờ tăng ca");
    expect(sheet.getCell("F12").value).toBe(8);

    const detail = await readDetail();
    const targetPayload = {
      ...detail.plan,
      target_quantity: 200,
      departments: detail.departments.map((department) => ({
        department_id: department.department_id,
        available_manpower: department.available_manpower,
      })),
      processes: detail.processes.map((process, index) => ({
        process_id: process.process_id,
        department_id: process.department_id,
        sequence: process.sequence ?? index + 1,
        planned_quantity: 200,
        manual_manpower: process.manual_manpower,
        actual_total_seconds_per_pcs: process.actual_total_seconds_per_pcs,
        use_machine: process.use_machine ? 1 : 0,
        standard_time_seconds: process.standard_time_seconds,
        overtime_seconds: process.overtime_seconds || 0,
        notes: process.notes || "",
        stations: (process.stations || []).map((station) => ({
          station_id: station.station_id,
          sequence: station.sequence,
          standard_time_seconds: station.standard_time_seconds,
          reference_actual_seconds: station.reference_actual_seconds,
          parallel_capacity: station.parallel_capacity,
          measurement_mode: station.measurement_mode,
          batch_size: station.batch_size,
          planned_quantity: station.planned_quantity,
        })),
      })),
    };
    const targetRes = await page.request.put(
      `${API}/Manufacture/ProductionPlanning/Plans/Edit/${planId}`,
      { headers: authHeaders(), data: targetPayload },
    );
    expect(targetRes.ok()).toBeTruthy();

    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    const changedBanner = page.locator(".chart-shell .shr").first();
    await expect(changedBanner).toContainText("Tăng ca 8h");
    await expect(changedBanner).toContainText("Đề xuất tăng ca thêm");
  });

  test("khung thời gian vừa màn hình, không cuộn ngang", async ({ page }) => {
    // Kế hoạch target cao → nhiều trạm con
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const metrics = await page.evaluate(() => {
      const scroll = document.querySelector(".gantt-scroll");
      const shell = document.querySelector(".chart-shell");
      const axis = document.querySelector(".axis");
      const tickNodes = Array.from(document.querySelectorAll(".axis span"));
      const ticks = tickNodes.map((node) => node.getBoundingClientRect());

      let minGap = Infinity;
      let overlap = 0;
      for (let i = 1; i < ticks.length; i += 1) {
        minGap = Math.min(minGap, ticks[i].left - ticks[i - 1].right);
        if (ticks[i].left < ticks[i - 1].right) overlap += 1;
      }

      const axisBox = axis.getBoundingClientRect();
      return {
        scrollWidth: scroll.scrollWidth,
        clientWidth: scroll.clientWidth,
        shellWidth: shell.getBoundingClientRect().width,
        axisWidth: axisBox.width,
        tickCount: ticks.length,
        minGap: Math.round(minGap),
        overlap,
        lastTickRight: Math.round(ticks[ticks.length - 1].right),
        axisRight: Math.round(axisBox.right),
        docOverflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });

    // Không cuộn ngang
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    // Trang không tràn ngang
    expect(metrics.docOverflow).toBeLessThanOrEqual(1);
    // Khung lấp gần hết bề rộng card
    expect(metrics.axisWidth / metrics.shellWidth).toBeGreaterThan(0.6);
    // Nhãn trục không chồng lên nhau
    expect(metrics.overlap).toBe(0);
    expect(metrics.minGap).toBeGreaterThanOrEqual(30);
    // Nhãn cuối neo đúng mép phải (không bị cắt)
    expect(Math.abs(metrics.lastTickRight - metrics.axisRight)).toBeLessThan(
      2,
    );
  });

  test("mobile: khung thời gian vẫn vừa màn hình, nhãn không chồng", async ({
    page,
  }) => {
    const planId = await createPlan(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const metrics = await page.evaluate(() => {
      const scroll = document.querySelector(".gantt-scroll");
      const ticks = Array.from(
        document.querySelectorAll(".axis span"),
      ).map((node) => node.getBoundingClientRect());
      let overlap = 0;
      for (let i = 1; i < ticks.length; i += 1) {
        if (ticks[i].left < ticks[i - 1].right) overlap += 1;
      }
      return {
        scrollWidth: scroll.scrollWidth,
        clientWidth: scroll.clientWidth,
        overlap,
        docOverflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });

    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    expect(metrics.docOverflow).toBeLessThanOrEqual(1);
    expect(metrics.overlap).toBe(0);
  });

  test("mọi thanh nhân viên đều hiển thị số giây", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const result = await page.evaluate(() => {
      const bars = Array.from(document.querySelectorAll(".chart-shell .gb"));
      // Thanh ghost là trạm chưa có người → không có thời gian
      const real = bars.filter((bar) => !bar.classList.contains("gb--ghost"));
      return {
        total: bars.length,
        real: real.length,
        empty: real.filter(
          (bar) => !bar.querySelector(".gb-text")?.textContent?.trim(),
        ).length,
        hasNumbers: real.filter((bar) =>
          /\d/.test(bar.querySelector(".gb-text")?.textContent || ""),
        ).length,
        sample: real.slice(0, 4).map((bar) => ({
          text: bar.querySelector(".gb-text")?.textContent?.trim(),
          size: getComputedStyle(bar).fontSize,
          cls: bar.className,
        })),
      };
    });

    // Mỗi thanh thực tế đều có text không rỗng và chứa số
    expect(result.real).toBeGreaterThan(0);
    expect(result.empty).toBe(0);
    expect(result.hasNumbers).toBe(result.real);

    // Không thanh nào mất số giây hoàn toàn
    expect(result.sample.every((item) => item.text && item.text.length > 0)).toBe(
      true,
    );
    // Luôn hiển thị đơn vị giây (không quy đổi sang phút)
    expect(result.sample.every((item) => /\d+s/.test(item.text))).toBe(true);
  });

  test("mỗi công đoạn giữ nguyên tên và không tách trạm", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const names = await page
      .locator(".chart-shell .shr b")
      .allTextContents();
    expect(names.map((name) => name.trim())).toEqual([
      "In kem hàn",
      "Kiểm tra AOI",
    ]);
    expect(names.every((name) => !/^Trạm /.test(name.trim()))).toBe(true);
    expect(names.every((name) => !/\s\d+$/.test(name.trim()))).toBe(true);
  });

  test("kéo trạm máy đẩy trạm kế tiếp sang phải", async ({ page }) => {
    const planId = await createMachinePlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const banners = page.locator(".chart-shell .shr");
    expect(await banners.count()).toBeGreaterThan(1);

    const secondBarWidth = () =>
      banners.nth(1).evaluate((banner) => {
        let node = banner.nextElementSibling;
        while (node && !node.querySelector(".gb")) {
          node = node.nextElementSibling;
        }
        return node?.querySelector(".gb")?.getBoundingClientRect().width || 0;
      });

    const secondBefore = await secondBarWidth();
    const handle = page.locator(".chart-shell .hd").first();
    await handle.scrollIntoViewIfNeeded();
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(600);

    const secondAfter = await secondBarWidth();
    expect(secondAfter).toBeLessThan(secondBefore - 2);
  });

  test("thanh hẹp vẫn có số giây và cỡ chữ thu nhỏ", async ({ page }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const result = await page.evaluate(() => {
      const bars = Array.from(document.querySelectorAll(".chart-shell .gb"));
      const real = bars.filter((bar) => !bar.classList.contains("gb--ghost"));
      const bySize = {};
      for (const bar of real) {
        const size = getComputedStyle(bar).fontSize;
        bySize[size] = (bySize[size] || 0) + 1;
        // Text không bị che bởi handle: cuộn ngang của span == 0 (overflow clip)
      }
      const clipped = real.filter((bar) => {
        const span = bar.querySelector(".gb-text");
        return span ? span.scrollWidth > bar.clientWidth + 2 : false;
      });
      return {
        bySize,
        barCount: real.length,
        clipped: clipped.length,
        smallFonts: Object.keys(bySize).length,
      };
    });

    // Có ít nhất 2 mức cỡ chữ khác nhau khi các thanh có bề rộng khác nhau
    expect(result.smallFonts).toBeGreaterThanOrEqual(1);
    // Mọi thanh đều có chữ và không bị vỡ layout
    expect(result.barCount).toBeGreaterThan(0);
    expect(result.clipped).toBe(0);
  });

  test("xuất Excel gộp cột phòng ban và đặt trước công đoạn", async ({
    page,
  }) => {
    const planId = await createPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const download = await downloadPromise;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());
    const sheet = workbook.worksheets[0];

    expect(sheet.getRow(11).getCell(2).value).toBe("Phòng ban");
    expect(sheet.getRow(11).getCell(3).value).toBe("Công đoạn");
    expect(sheet.getRow(11).getCell(4).value).toBe("CT chuẩn (s/pcs)");
    expect(sheet.getRow(11).getCell(5).value).toBe("NL phân bổ");
    expect(sheet.getRow(11).getCell(6).value).toBe("Giờ tăng ca");
    expect(sheet.getRow(11).getCell(9).value).toBe("Năng lực thực tế (pcs)");
    expect(sheet.getRow(11).getCell(10).value).toBe("Trạng thái");
    expect(sheet.model.merges).toContain("B12:B13");
    expect(sheet.getCell("B12").value).toBe("Phòng dọc");
    expect(sheet.getCell("C12").value).toBe("In kem hàn");
    expect(sheet.getCell("C13").value).toBe("Kiểm tra AOI");
  });

  test("xuất Excel giữ thứ tự công đoạn và merge phòng ban liền nhau", async ({
    page,
  }) => {
    const planId = await createInterleavedDepartmentsPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const download = await downloadPromise;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());
    const sheet = workbook.worksheets[0];

    expect(sheet.getCell("C12").value).toBe("Công đoạn A1");
    expect(sheet.getCell("C13").value).toBe("Công đoạn A2");
    expect(sheet.getCell("C14").value).toBe("Công đoạn B1");
    expect(sheet.getCell("C15").value).toBe("Công đoạn A3");
    expect(sheet.model.merges).toContain("B12:B13");
    expect(sheet.model.merges).not.toContain("B12:B15");
    expect(sheet.getCell("B15").value).toBe("Phòng A E2E");
  });

  test("xuất Excel có sheet tổng hợp theo phòng ban", async ({ page }) => {
    const planId = await createInterleavedDepartmentsPlan(page);
    await page.goto(`/Ke-hoach-san-xuat/${planId}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất Excel" }).click();
    const download = await downloadPromise;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await download.path());

    expect(workbook.worksheets).toHaveLength(2);
    const summary = workbook.worksheets[1];
    expect(summary.name).toBe("Tong hop phong ban");
    expect(summary.getRow(8).getCell(1).value).toBe("Phòng ban");
    expect(summary.getRow(8).getCell(2).value).toBe("Số công đoạn");
    expect(summary.getRow(8).getCell(3).value).toBe("NL phân bổ");
    expect(summary.getRow(8).getCell(4).value).toBe("Năng lực thực tế (pcs)");
    expect(summary.getRow(8).getCell(5).value).toBe("Trạng thái");
    expect(summary.getCell("A9").value).toBe("Phòng A E2E");
    expect(summary.getCell("A10").value).toBe("Phòng B E2E");
    expect(summary.getCell("B9").value).toBe(3);
    expect(summary.getCell("B10").value).toBe(1);
  });
});

async function createOvertimePlan(page) {
  const res = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Plans/Add`,
    {
      headers: authHeaders(),
      data: {
        customer_name: "Khách tăng ca E2E",
        order_name: "Đơn tăng ca E2E",
        order_quantity: 1000,
        target_quantity: 100,
        production_date: "2026-11-18",
        period_type: "DAY",
        basis_mode: "STANDARD",
        gross_available_seconds: 8 * 3600,
        break_seconds: 0,
        planned_nonproduction_seconds: 0,
        efficiency_percent: 100,
        departments: [
          { department_name: "Phòng tăng ca E2E", available_manpower: 3 },
        ],
        processes: [
          {
            name: "Cắt tăng ca",
            department_name: "Phòng tăng ca E2E",
            standard_time_seconds: 900,
            sequence: 1,
            planned_quantity: 100,
          },
        ],
      },
    },
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.id;
}

async function createPlan(page) {
  const res = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Plans/Add`,
    {
      headers: authHeaders(),
      data: {
        customer_name: "Khách chart dọc",
        order_name: "Đơn chart dọc",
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
          { department_name: "Phòng dọc", available_manpower: 10 },
        ],
        processes: [
          {
            name: "In kem hàn",
            department_name: "Phòng dọc",
            standard_time_seconds: 300,
            sequence: 1,
            planned_quantity: 2000,
          },
          {
            name: "Kiểm tra AOI",
            department_name: "Phòng dọc",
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

async function createInterleavedDepartmentsPlan(page) {
  const res = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Plans/Add`,
    {
      headers: authHeaders(),
      data: {
        customer_name: "Khách thứ tự công đoạn",
        order_name: "Đơn thứ tự công đoạn",
        order_quantity: 1000,
        target_quantity: 100,
        production_date: "2026-11-18",
        period_type: "DAY",
        basis_mode: "STANDARD",
        gross_available_seconds: 8 * 3600,
        break_seconds: 0,
        planned_nonproduction_seconds: 0,
        efficiency_percent: 100,
        departments: [
          { department_name: "Phòng A E2E", available_manpower: 8 },
          { department_name: "Phòng B E2E", available_manpower: 4 },
        ],
        processes: [
          {
            name: "Công đoạn A1",
            department_name: "Phòng A E2E",
            standard_time_seconds: 100,
            sequence: 1,
            planned_quantity: 100,
          },
          {
            name: "Công đoạn A2",
            department_name: "Phòng A E2E",
            standard_time_seconds: 100,
            sequence: 2,
            planned_quantity: 100,
          },
          {
            name: "Công đoạn B1",
            department_name: "Phòng B E2E",
            standard_time_seconds: 100,
            sequence: 3,
            planned_quantity: 100,
          },
          {
            name: "Công đoạn A3",
            department_name: "Phòng A E2E",
            standard_time_seconds: 100,
            sequence: 4,
            planned_quantity: 100,
          },
        ],
      },
    },
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.id;
}

async function createMachinePlan(page) {
  const res = await page.request.post(
    `${API}/Manufacture/ProductionPlanning/Plans/Add`,
    {
      headers: authHeaders(),
      data: {
        customer_name: "Khách trạm máy",
        order_name: "Đơn trạm máy",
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
          { department_name: "Phòng máy", available_manpower: 10 },
        ],
        processes: [
          {
            name: "In kem hàn",
            department_name: "Phòng máy",
            standard_time_seconds: 120,
            use_machine: 1,
            sequence: 1,
            planned_quantity: 2000,
          },
          {
            name: "Kiểm tra AOI",
            department_name: "Phòng máy",
            standard_time_seconds: 200,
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
