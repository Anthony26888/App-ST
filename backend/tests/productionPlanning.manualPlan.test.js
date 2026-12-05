const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-pp-manual-test.db",
);

process.env.DB_PATH = tempDbPath;

let controller;

beforeAll(async () => {
  try {
    fs.unlinkSync(tempDbPath);
  } catch {
    /* chưa có file */
  }

  const db = require("../database.js");
  await new Promise((resolve, reject) => {
    db.get("SELECT 1", [], (err) => (err ? reject(err) : resolve()));
  });

  controller = require("../controllers/Manufacture/ProductionPlanning.controller.js")({
    emit: () => {},
  });
});

afterAll(async () => {
  const db = require("../database.js");
  await new Promise((resolve) => db.close(resolve));
});

function fakeRes() {
  const res = {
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
  return res;
}

describe("Production Planning - nhập tay khách hàng/đơn hàng/quy trình", () => {
  test("tạo kế hoạch không có order_id vẫn lưu customer_name và order_name", async () => {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Công ty TNHH Minh Phát",
          order_name: "Đơn hàng tháng 11 - PCB",
          order_quantity: 5000,
          target_quantity: 1000,
          production_date: "2026-11-18",
          period_type: "DAY",
          basis_mode: "STANDARD",
          gross_available_seconds: 8 * 3600,
          break_seconds: 288,
          planned_nonproduction_seconds: 0,
          efficiency_percent: 90,
          departments: [
            {
              department_name: "Lắp ráp",
              available_manpower: 5,
            },
          ],
          processes: [
            {
              name: "Dán linh kiện",
              department_name: "Lắp ráp",
              standard_time_seconds: 120,
              sequence: 1,
              planned_quantity: 1000,
            },
          ],
        },
        headers: { "x-username": "tester" },
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.id).toBeTruthy();

    const detailRes = fakeRes();
    await controller.getPlan({ params: { id: res.body.id } }, detailRes);

    expect(detailRes.body.plan.customer_name).toBe("Công ty TNHH Minh Phát");
    expect(detailRes.body.plan.order_name).toBe("Đơn hàng tháng 11 - PCB");
    expect(detailRes.body.plan.order_id).toBeNull();
    expect(detailRes.body.plan.order_quantity).toBe(5000);
    expect(detailRes.body.plan.status).toBe("Draft");
    expect(detailRes.body.processes.length).toBe(1);
    expect(detailRes.body.processes[0].process_name).toBe("Dán linh kiện");
    expect(detailRes.body.processes[0].department_name).toBe("Lắp ráp");

    // Mỗi công đoạn là một dòng tính, không tách trạm ảo
    const stations = detailRes.body.calculation.processes[0].stations;
    expect(stations.length).toBe(1);
    const station = stations[0];
    expect(station.station_name).toBe("Dán linh kiện");
    expect(station.planning_time_seconds).toBe(120);
    expect(station.is_derived).toBe(0);
    expect(station.required_manpower).toBe(5);
    expect(station.allocated_manpower).toBe(5);
    expect(station.shortage_manpower).toBe(0);
    expect(station.capacity_quantity).toBeGreaterThanOrEqual(1000);
    expect(detailRes.body.calculation.takt_time_seconds).toBeGreaterThan(0);
  });

  test("quy trình sử dụng máy chỉ có 1 trạm", async () => {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Công ty Máy",
          order_name: "Đơn hàng trạm máy",
          order_quantity: 5000,
          target_quantity: 1000,
          production_date: "2026-11-18",
          period_type: "DAY",
          basis_mode: "STANDARD",
          gross_available_seconds: 8 * 3600,
          break_seconds: 288,
          planned_nonproduction_seconds: 0,
          efficiency_percent: 90,
          departments: [
            {
              department_name: "Phòng máy",
              available_manpower: 5,
            },
          ],
          processes: [
            {
              name: "In kem hàn",
              department_name: "Phòng máy",
              standard_time_seconds: 300,
              use_machine: 1,
              sequence: 1,
              planned_quantity: 1000,
            },
          ],
        },
        headers: { "x-username": "tester" },
      },
      res,
    );

    expect(res.statusCode).toBe(200);

    const detailRes = fakeRes();
    await controller.getPlan({ params: { id: res.body.id } }, detailRes);

    expect(detailRes.body.processes[0].use_machine).toBe(1);
    expect(detailRes.body.processes[0].stations.length).toBe(1);

    const stations = detailRes.body.calculation.processes[0].stations;
    expect(stations.length).toBe(1);
    expect(stations[0].station_name).toBe("In kem hàn");
    expect(stations[0].planning_time_seconds).toBe(300);
    expect(stations[0].is_derived).toBe(0);
    expect(stations[0].required_manpower).toBe(1);
    expect(stations[0].allocated_manpower).toBe(1);
    expect(stations[0].shortage_manpower).toBe(0);
    expect(detailRes.body.calculation.processes[0].capacity_quantity).toBe(
      95.04,
    );
  });

  test("AI chỉ ước tính tổng thời gian và giữ nguyên tên quy trình", async () => {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Công ty AI",
          order_name: "Đơn hàng AI",
          order_quantity: 5000,
          target_quantity: 1000,
          production_date: "2026-11-18",
          period_type: "DAY",
          basis_mode: "STANDARD",
          gross_available_seconds: 8 * 3600,
          break_seconds: 288,
          planned_nonproduction_seconds: 0,
          efficiency_percent: 90,
          departments: [
            {
              department_name: "Phòng AI",
              available_manpower: 5,
            },
          ],
          processes: [
            {
              name: "Hàn linh kiện AI",
              department_name: "Phòng AI",
              sequence: 1,
              planned_quantity: 1000,
            },
          ],
        },
        headers: { "x-username": "tester" },
      },
      res,
    );

    expect(res.statusCode).toBe(200);

    const detailRes = fakeRes();
    await controller.getPlan({ params: { id: res.body.id } }, detailRes);

    // AI/định mức mặc định chỉ tạo 1 trạm master, không đổi tên quy trình.
    expect(detailRes.body.processes[0].process_name).toBe("Hàn linh kiện AI");
    const masterStations = detailRes.body.processes[0].stations;
    expect(masterStations.length).toBe(1);
    expect(masterStations[0].station_name).toBe("Hàn linh kiện AI");
    expect(masterStations[0].standard_time_seconds).toBeGreaterThan(0);

    const stations = detailRes.body.calculation.processes[0].stations;
    expect(stations.length).toBe(1);
    expect(stations[0].station_name).toBe("Hàn linh kiện AI");
    expect(stations[0].is_derived).toBe(0);
    expect(stations[0].required_manpower).toBeGreaterThan(0);
  });

  test("thiếu tên khách hàng hoặc đơn hàng bị từ chối", async () => {
    const missingCustomer = fakeRes();
    await controller.addPlan(
      {
        body: {
          order_name: "Đơn A",
          target_quantity: 10,
          gross_available_seconds: 3600,
          efficiency_percent: 90,
        },
        headers: { "x-username": "tester" },
      },
      missingCustomer,
    );
    expect(missingCustomer.statusCode).toBe(400);
    expect(missingCustomer.body.error).toMatch(/khách hàng/i);

    const missingOrder = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Khách A",
          target_quantity: 10,
          gross_available_seconds: 3600,
          efficiency_percent: 90,
        },
        headers: { "x-username": "tester" },
      },
      missingOrder,
    );
    expect(missingOrder.statusCode).toBe(400);
    expect(missingOrder.body.error).toMatch(/đơn hàng/i);
  });

  test("tạo lại cùng tên phòng ban/quy trình không sinh bản ghi trùng", async () => {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Khách B",
          order_name: "Đơn B",
          target_quantity: 100,
          gross_available_seconds: 3600,
          efficiency_percent: 90,
          departments: [
            { department_name: "Lắp ráp", available_manpower: 3 },
          ],
          processes: [
            {
              name: "Dán linh kiện",
              department_name: "Lắp ráp",
              standard_time_seconds: 60,
              sequence: 1,
            },
          ],
        },
        headers: { "x-username": "tester" },
      },
      res,
    );

    expect(res.statusCode).toBe(200);

    const db = require("../database.js");
    const departments = await new Promise((resolve, reject) =>
      db.all(
        "SELECT id FROM production_departments WHERE LOWER(name) = LOWER(?)",
        ["Lắp ráp"],
        (err, rows) => (err ? reject(err) : resolve(rows)),
      ),
    );
    const processes = await new Promise((resolve, reject) =>
      db.all(
        "SELECT id FROM production_processes WHERE LOWER(name) = LOWER(?)",
        ["Dán linh kiện"],
        (err, rows) => (err ? reject(err) : resolve(rows)),
      ),
    );

    expect(departments.length).toBe(1);
    expect(processes.length).toBe(1);
  });
});

describe("Production Planning - năng suất linh kiện/pad", () => {
  const componentJobName = "Gắn linh kiện năng suất";
  const padJobName = "In thiếc năng suất";
  const boardJobName = "Gắn board năng suất";

  beforeAll(async () => {
    const componentRes = fakeRes();
    await controller.addJobItem(
      {
        body: {
          code: "NV-TH",
          name: componentJobName,
          time_unit: "HOUR",
          quantity_type: "COMPONENT",
          quantity_per_unit: 3600,
          is_active: 1,
        },
      },
      componentRes,
    );
    expect(componentRes.statusCode).toBe(200);

    const padRes = fakeRes();
    await controller.addJobItem(
      {
        body: {
          code: "NV-PD",
          name: padJobName,
          time_unit: "MINUTE",
          quantity_type: "PAD",
          quantity_per_unit: 100,
          is_active: 1,
        },
      },
      padRes,
    );
    expect(padRes.statusCode).toBe(200);

    const boardRes = fakeRes();
    await controller.addJobItem(
      {
        body: {
          code: "NV-BOARD",
          name: boardJobName,
          time_unit: "HOUR",
          quantity_type: "BOARD",
          quantity_per_unit: 3600,
          is_active: 1,
        },
      },
      boardRes,
    );
    expect(boardRes.statusCode).toBe(200);
  });

  async function createPlan(body) {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Khách năng suất",
          order_name: "Đơn năng suất",
          target_quantity: 1,
          gross_available_seconds: 28800,
          efficiency_percent: 100,
          departments: [
            { department_name: "Năng suất", available_manpower: 5 },
          ],
          ...body,
        },
        headers: { "x-username": "tester" },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    return res.body;
  }

  async function getDetail(id) {
    const res = fakeRes();
    await controller.getPlan({ params: { id } }, res);
    expect(res.statusCode).toBe(200);
    return res.body;
  }

  test("tính TG từ năng suất linh kiện theo giờ", async () => {
    const created = await createPlan({
      component_count: 1800,
      pad_count: 0,
      processes: [
        {
          name: componentJobName,
          department_name: "Năng suất",
          standard_time_seconds: 99,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.plan.component_count).toBe(1800);
    expect(detail.processes[0].standard_time_seconds).toBe(1800);
    const station = detail.calculation.processes[0].stations[0];
    expect(station.standard_time_seconds).toBe(1800);
  });

  test("tính TG từ năng suất pad theo phút và ghi đè TG nhập tay", async () => {
    const created = await createPlan({
      component_count: 5000,
      pad_count: 250,
      processes: [
        {
          name: padJobName,
          department_name: "Năng suất",
          standard_time_seconds: 999,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.plan.pad_count).toBe(250);
    expect(detail.processes[0].standard_time_seconds).toBe(150);
    expect(
      detail.calculation.processes[0].stations[0].standard_time_seconds,
    ).toBe(150);
  });

  test("tính TG từ năng suất BOARD, 1 board = 1 pcs", async () => {
    const created = await createPlan({
      component_count: 0,
      pad_count: 0,
      processes: [
        {
          name: boardJobName,
          department_name: "Năng suất",
          standard_time_seconds: 999,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.processes[0].standard_time_seconds).toBe(1);
    expect(
      detail.calculation.processes[0].stations[0].standard_time_seconds,
    ).toBe(1);
  });

  test("giữ TG nhập tay khi nghiệp vụ sai loại năng suất", async () => {
    const created = await createPlan({
      component_count: 0,
      pad_count: 500,
      processes: [
        {
          name: componentJobName,
          department_name: "Năng suất",
          standard_time_seconds: 120,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.processes[0].standard_time_seconds).toBe(120);
  });

  test("scale thời gian các trạm master theo TG năng suất", async () => {
    const processRes = fakeRes();
    await controller.addProcess(
      {
        body: {
          code: "PP-SCALE",
          name: componentJobName,
          is_active: 1,
        },
      },
      processRes,
    );
    expect(processRes.statusCode).toBe(200);

    for (const station of [
      { code: "SC1", name: "Trạm 1", sequence: 1, standard_time_seconds: 100 },
      { code: "SC2", name: "Trạm 2", sequence: 2, standard_time_seconds: 200 },
    ]) {
      const stationRes = fakeRes();
      await controller.addStation(
        { params: { id: processRes.body.id }, body: station },
        stationRes,
      );
      expect(stationRes.statusCode).toBe(200);
    }

    const created = await createPlan({
      component_count: 600,
      pad_count: 0,
      processes: [
        {
          process_id: processRes.body.id,
          standard_time_seconds: 999,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.processes[0].standard_time_seconds).toBe(600);
    const stations = detail.processes[0].stations;
    expect(stations).toHaveLength(2);
    expect(stations[0].standard_time_seconds).toBe(200);
    expect(stations[1].standard_time_seconds).toBe(400);
    expect(
      detail.calculation.processes[0].stations[0].planning_time_seconds,
    ).toBe(600);
  });

  test("cập nhật số lượng board tính lại TG chuẩn", async () => {
    const created = await createPlan({
      component_count: 1800,
      pad_count: 0,
      processes: [
        {
          name: componentJobName,
          department_name: "Năng suất",
          standard_time_seconds: 99,
          sequence: 1,
        },
      ],
    });

    const before = await getDetail(created.id);
    const updateRes = fakeRes();
    await controller.updatePlan(
      {
        params: { id: created.id },
        body: {
          ...before.plan,
          component_count: 3600,
          pad_count: 0,
          processes: before.processes.map((process) => ({
            process_id: process.process_id,
            sequence: process.sequence,
            planned_quantity: process.planned_quantity,
            standard_time_seconds: process.standard_time_seconds,
          })),
        },
        headers: { "x-username": "tester" },
      },
      updateRes,
    );
    expect(updateRes.statusCode).toBe(200);

    const after = await getDetail(created.id);
    expect(after.plan.component_count).toBe(3600);
    expect(after.processes[0].standard_time_seconds).toBe(3600);
    expect(
      after.calculation.processes[0].stations[0].standard_time_seconds,
    ).toBe(3600);
  });
});

describe("Production Planning - hình thức nghiệp vụ", () => {
  const preparationJobName = "Chuẩn bị vật tư test";
  const machineJobName = "Gia công máy test";

  beforeAll(async () => {
    for (const job of [
      { code: "NV-WT-PREP", name: preparationJobName, work_type: "PREPARATION" },
      { code: "NV-WT-MACH", name: machineJobName, work_type: "MACHINE" },
    ]) {
      const res = fakeRes();
      await controller.addJobItem({ body: job }, res);
      expect(res.statusCode).toBe(200);
    }
  });

  async function createPlan(body) {
    const res = fakeRes();
    await controller.addPlan(
      {
        body: {
          customer_name: "Khách hình thức",
          order_name: "Đơn hình thức",
          target_quantity: 10,
          gross_available_seconds: 28800,
          efficiency_percent: 100,
          departments: [
            { department_name: "Hình thức", available_manpower: 3 },
          ],
          ...body,
        },
        headers: { "x-username": "tester" },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    return res.body;
  }

  async function getDetail(id) {
    const res = fakeRes();
    await controller.getPlan({ params: { id } }, res);
    expect(res.statusCode).toBe(200);
    return res.body;
  }

  test("lưu hình thức Chuẩn bị từ nghiệp vụ và tính như thủ công", async () => {
    const created = await createPlan({
      processes: [
        {
          name: preparationJobName,
          department_name: "Hình thức",
          standard_time_seconds: 60,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.processes[0].work_type).toBe("PREPARATION");
    expect(detail.processes[0].use_machine).toBe(0);
    expect(detail.calculation.processes[0].work_type).toBe("PREPARATION");
  });

  test("lưu hình thức Sử dụng máy từ nghiệp vụ", async () => {
    const created = await createPlan({
      processes: [
        {
          name: machineJobName,
          department_name: "Hình thức",
          standard_time_seconds: 60,
          sequence: 1,
        },
      ],
    });

    const detail = await getDetail(created.id);
    expect(detail.processes[0].work_type).toBe("MACHINE");
    expect(detail.processes[0].use_machine).toBe(1);
    expect(detail.calculation.processes[0].work_type).toBe("MACHINE");
  });

  test("cập nhật hình thức của công đoạn trong kế hoạch", async () => {
    const created = await createPlan({
      processes: [
        {
          name: preparationJobName,
          department_name: "Hình thức",
          standard_time_seconds: 60,
          sequence: 1,
        },
      ],
    });

    const before = await getDetail(created.id);
    const updateRes = fakeRes();
    await controller.updatePlan(
      {
        params: { id: created.id },
        body: {
          ...before.plan,
          processes: before.processes.map((process) => ({
            process_id: process.process_id,
            sequence: process.sequence,
            planned_quantity: process.planned_quantity,
            standard_time_seconds: process.standard_time_seconds,
            work_type: "MACHINE",
            use_machine: 1,
          })),
        },
        headers: { "x-username": "tester" },
      },
      updateRes,
    );
    expect(updateRes.statusCode).toBe(200);

    const after = await getDetail(created.id);
    expect(after.processes[0].work_type).toBe("MACHINE");
    expect(after.processes[0].use_machine).toBe(1);
  });

  test("từ chối hình thức không hợp lệ", async () => {
    const res = fakeRes();
    await controller.addJobItem(
      {
        body: {
          code: "NV-WT-BAD",
          name: "Hình thức sai",
          work_type: "INVALID",
        },
      },
      res,
    );
    expect(res.statusCode).toBe(400);
  });
});

describe("Production Planning - phân luồng TOP/BOTTOM", () => {
  function createPlan(body) {
    const res = fakeRes();
    return controller.addPlan(
      {
        body: {
          customer_name: "Khách layer",
          order_name: "Đơn layer",
          target_quantity: 100,
          gross_available_seconds: 28800,
          efficiency_percent: 100,
          departments: [
            { department_name: "Layer dept", available_manpower: 3 },
          ],
          processes: [
            {
              name: "Công đoạn layer",
              department_name: "Layer dept",
              standard_time_seconds: 60,
              sequence: 1,
            },
          ],
          ...body,
        },
        headers: { "x-username": "tester" },
      },
      res,
    ).then(() => res);
  }

  async function detailOf(id) {
    const res = fakeRes();
    await controller.getPlan({ params: { id } }, res);
    return res.body;
  }

  test("lưu số liệu riêng cho TOP và BOTTOM", async () => {
    const res = await createPlan({
      top_component_count: 100,
      top_pad_count: 10,
      bottom_component_count: 200,
      bottom_pad_count: 20,
      layer: "BOTTOM",
    });
    expect(res.statusCode).toBe(200);

    const detail = await detailOf(res.body.id);
    expect(detail.plan.top_component_count).toBe(100);
    expect(detail.plan.top_pad_count).toBe(10);
    expect(detail.plan.bottom_component_count).toBe(200);
    expect(detail.plan.bottom_pad_count).toBe(20);
  });

  test("fallback số liệu cũ cho cả hai mặt", async () => {
    const res = await createPlan({
      component_count: 77,
      pad_count: 8,
    });
    expect(res.statusCode).toBe(200);

    const detail = await detailOf(res.body.id);
    expect(detail.plan.top_component_count).toBe(77);
    expect(detail.plan.top_pad_count).toBe(8);
    expect(detail.plan.bottom_component_count).toBe(77);
    expect(detail.plan.bottom_pad_count).toBe(8);
  });
});

describe("Production Planning - phạm vi lớp của nghiệp vụ", () => {
  const bothJobName = "SMT cả hai mặt test";
  const singleJobName = "Công đoạn chung test";

  beforeAll(async () => {
    for (const [code, name, scope] of [
      ["NV-LAYER-BOTH", bothJobName, "BOTH"],
      ["NV-LAYER-SINGLE", singleJobName, "SINGLE"],
    ]) {
      const res = fakeRes();
      await controller.addJobItem(
        {
          body: {
            code,
            name,
            time_unit: "HOUR",
            quantity_type: "COMPONENT",
            quantity_per_unit: 3600,
            layer_scope: scope,
            is_active: 1,
          },
        },
        res,
      );
      expect(res.statusCode).toBe(200);
    }
  });

  function createPlan(body) {
    const res = fakeRes();
    return controller.addPlan(
      {
        body: {
          customer_name: "Khách scope",
          order_name: "Đơn scope",
          target_quantity: 100,
          gross_available_seconds: 28800,
          efficiency_percent: 100,
          top_component_count: 1800,
          bottom_component_count: 1800,
          component_count: 3600,
          departments: [{ department_name: "Scope dept", available_manpower: 3 }],
          processes: [
            {
              name: body.name,
              department_name: "Scope dept",
              standard_time_seconds: 999,
              sequence: 1,
              layer_scope: body.layer_scope,
            },
          ],
        },
        headers: { "x-username": "tester" },
      },
      res,
    ).then(() => res);
  }

  async function detailOf(id) {
    const res = fakeRes();
    await controller.getPlan({ params: { id } }, res);
    return res.body;
  }

  test("BOTH cộng thời gian TOP và BOTTOM", async () => {
    const res = await createPlan({ name: bothJobName, layer_scope: "BOTH" });
    expect(res.statusCode).toBe(200);

    const detail = await detailOf(res.body.id);
    expect(detail.processes[0].layer_scope).toBe("BOTH");
    expect(detail.processes[0].standard_time_seconds).toBe(3600);
  });

  test("SINGLE giữ nguyên thời gian theo số liệu legacy", async () => {
    const res = await createPlan({ name: singleJobName, layer_scope: "SINGLE" });
    expect(res.statusCode).toBe(200);

    const detail = await detailOf(res.body.id);
    expect(detail.processes[0].layer_scope).toBe("SINGLE");
    expect(detail.processes[0].standard_time_seconds).toBe(3600);
  });
});
