const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-pp-ai-staffing-test.db",
);

process.env.DB_PATH = tempDbPath;

let controller;
let extended;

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

  const io = { emit: () => {} };
  controller = require("../controllers/Manufacture/ProductionPlanning.controller.js")(io);
  extended = require("../controllers/Manufacture/ProductionPlanningExtended.controller.js")(io);
});

afterAll(async () => {
  const db = require("../database.js");
  await new Promise((resolve) => db.close(resolve));
});

function fakeRes() {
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

function req(body = {}, params = {}) {
  return {
    body,
    params,
    headers: { "x-username": "tester" },
  };
}

async function createPlan() {
  const res = fakeRes();
  await controller.addPlan(
    req({
      customer_name: "Khách hàng AI",
      order_name: "Đơn hàng AI",
      order_quantity: 100,
      target_quantity: 100,
      production_date: "2026-11-19",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      departments: [{ department_name: "Lắp ráp", available_manpower: 4 }],
      processes: [
        {
          name: "Lắp board",
          department_name: "Lắp ráp",
          standard_time_seconds: 240,
          sequence: 1,
          planned_quantity: 100,
        },
      ],
    }),
    res,
  );
  expect(res.statusCode).toBe(200);
  return res.body.id;
}

async function getDetail(planId) {
  const res = fakeRes();
  await controller.getPlan(req({}, { id: planId }), res);
  expect(res.statusCode).toBe(200);
  return res.body;
}

async function countAllocations(planId) {
  const db = require("../database.js");
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT id FROM production_plan_allocations WHERE plan_id = ?`,
      [planId],
      (err, rows) => (err ? reject(err) : resolve(rows || [])),
    );
  });
}

function buildUpdatePayload(detail, aiStaffing = null) {
  const payload = {
    ...detail.plan,
    departments: detail.departments.map((department) => ({
      department_id: department.department_id,
      available_manpower: department.available_manpower,
    })),
    processes: detail.processes.map((process, index) => ({
      process_id: process.process_id,
      department_id: process.department_id,
      sequence: process.sequence ?? index + 1,
      planned_quantity: process.planned_quantity || detail.plan.target_quantity,
      manual_manpower: process.manual_manpower,
      actual_total_seconds_per_pcs: process.actual_total_seconds_per_pcs,
      use_machine: process.use_machine ? 1 : 0,
      standard_time_seconds: process.standard_time_seconds,
      notes: process.notes || "",
      stations: process.stations.map((station) => ({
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
  if (aiStaffing) {
    payload.ai_staffing = aiStaffing;
  }
  return payload;
}

describe("Production Planning - lưu đề xuất nhân lực AI", () => {
  test("lưu đề xuất khi phân tích, cập nhật bản đã sửa và remap ID công đoạn", async () => {
    const planId = await createPlan();
    const detail = await getDetail(planId);
    const process = detail.calculation.processes[0];
    const oldProcessId = process.plan_process_id;
    const station = process.stations[0];

    const actualRes = fakeRes();
    await extended.addActual(
      req(
        {
          plan_station_id: station.plan_station_id,
          quantity_completed: 100,
          processing_seconds: station.planning_time_seconds * 100 * 1.4,
        },
        { id: planId },
      ),
      actualRes,
    );
    expect(actualRes.statusCode).toBe(200);

    const analysisRes = fakeRes();
    await controller.analyzeActuals(req({}, { id: planId }), analysisRes);
    expect(analysisRes.statusCode).toBe(200);
    expect(analysisRes.body.ok).toBe(true);
    expect(analysisRes.body.saved).toBe(true);

    const savedDetail = await getDetail(planId);
    expect(savedDetail.ai_staffing).toBeTruthy();
    expect(savedDetail.ai_staffing.processes).toHaveLength(1);
    expect(savedDetail.ai_staffing.processes[0].plan_process_id).toBe(
      oldProcessId,
    );

    const editedRows = savedDetail.ai_staffing.processes.map((row) => ({
      ...row,
      proposed_staff: 3,
      _initialStaff: row.proposed_staff,
    }));
    const updateRes = fakeRes();
    await controller.updatePlan(
      req(
        buildUpdatePayload(savedDetail, {
          analysis: savedDetail.ai_staffing,
          rows: editedRows,
        }),
        { id: planId },
      ),
      updateRes,
    );
    expect(updateRes.statusCode).toBe(200);

    const afterDetail = await getDetail(planId);
    const newProcessId = afterDetail.processes[0].id;
    expect(newProcessId).not.toBe(oldProcessId);
    expect(afterDetail.ai_staffing.processes[0].proposed_staff).toBe(3);
    expect(afterDetail.ai_staffing.processes[0]._initialStaff).not.toBe(3);
    expect(afterDetail.ai_staffing.processes[0].plan_process_id).toBe(
      newProcessId,
    );
  });
  test("đổi target làm vô hiệu đề xuất AI cũ", async () => {
    const planId = await createPlan();
    const detail = await getDetail(planId);
    const station = detail.calculation.processes[0].stations[0];

    const actualRes = fakeRes();
    await extended.addActual(
      req(
        {
          plan_station_id: station.plan_station_id,
          quantity_completed: 100,
          processing_seconds: station.planning_time_seconds * 100,
        },
        { id: planId },
      ),
      actualRes,
    );

    const analysisRes = fakeRes();
    await controller.analyzeActuals(req({}, { id: planId }), analysisRes);
    expect(analysisRes.statusCode).toBe(200);
    const analyzed = await getDetail(planId);
    expect(analyzed.ai_staffing).toBeTruthy();
    expect(analyzed.ai_staffing.target_quantity).toBe(100);

    const payload = buildUpdatePayload(analyzed);
    payload.target_quantity = 200;
    const updateRes = fakeRes();
    await controller.updatePlan(req(payload, { id: planId }), updateRes);
    expect(updateRes.statusCode).toBe(200);

    const after = await getDetail(planId);
    expect(after.plan.target_quantity).toBe(200);
    expect(after.ai_staffing).toBeNull();
  });

  test("áp dụng AI actual không gán NV từ danh mục", async () => {
    const planId = await createPlan();
    const detail = await getDetail(planId);
    const station = detail.calculation.processes[0].stations[0];

    const actualRes = fakeRes();
    await extended.addActual(
      req(
        {
          plan_station_id: station.plan_station_id,
          quantity_completed: 100,
          processing_seconds: station.planning_time_seconds * 100,
        },
        { id: planId },
      ),
      actualRes,
    );

    const analysisRes = fakeRes();
    await controller.analyzeActuals(req({}, { id: planId }), analysisRes);
    const analyzed = await getDetail(planId);
    const before = await countAllocations(planId);
    expect(before).toHaveLength(0);

    const updateRes = fakeRes();
    await controller.updatePlan(
      req(
        buildUpdatePayload(analyzed, {
          analysis: analyzed.ai_staffing,
          rows: analyzed.ai_staffing.processes,
        }),
        { id: planId },
      ),
      updateRes,
    );
    expect(updateRes.statusCode).toBe(200);

    const after = await countAllocations(planId);
    expect(after).toHaveLength(0);
  });

});
