const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-pp-phase45-test.db",
);

process.env.DB_PATH = tempDbPath;

let controller;
let extended;

beforeAll(async () => {
  // Xoá DB tạm từ lần chạy trước để test độc lập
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

const req = (body = {}, params = {}) => ({
  body,
  params,
  headers: { "x-username": "tester" },
});

async function createDraftPlan(overrides = {}) {
  const res = fakeRes();
  await controller.addPlan(
    req({
      customer_name: "Khách Test",
      order_name: "Đơn Test",
      order_quantity: 1000,
      target_quantity: 100,
      production_date: "2026-11-18",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 288,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 90,
      shift_name: "Ca 1",
      departments: [
        { department_name: "Lắp ráp", available_manpower: 5 },
      ],
      processes: [
        {
          name: "Dán linh kiện",
          department_name: "Lắp ráp",
          standard_time_seconds: 120,
          sequence: 1,
          planned_quantity: 100,
        },
      ],
      ...overrides,
    }),
    res,
  );
  expect(res.statusCode).toBe(200);
  return res.body.id;
}

async function getDetail(planId) {
  const res = fakeRes();
  await controller.getPlan(req({}, { id: planId }), res);
  return res.body;
}

async function firstStationId(planId) {
  const detail = await getDetail(planId);
  return detail.processes[0].stations[0].id;
}

describe("Phase 5 – Approval workflow", () => {
  test("submit đưa kế hoạch sang PendingApproval và tạo version", async () => {
    const planId = await createDraftPlan();
    const res = fakeRes();
    await controller.submitPlan(req({}, { id: planId }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.detail.plan.status).toBe("PendingApproval");

    const versions = fakeRes();
    await extended.listVersions(req({}, { id: planId }), versions);
    expect(versions.body.length).toBe(1);
    expect(versions.body[0].version_number).toBe(1);

    const approvals = fakeRes();
    await extended.listApprovals(req({}, { id: planId }), approvals);
    expect(approvals.body.length).toBe(1);
    expect(approvals.body[0].action).toBe("SUBMIT");
  });

  test("duyệt chuyển sang Approved, từ chối chuyển sang Rejected", async () => {
    const approveId = await createDraftPlan();
    await controller.submitPlan(req({}, { id: approveId }), fakeRes());

    const approveRes = fakeRes();
    await extended.transitionPlan(
      req({ action: "APPROVE", comment: "OK" }, { id: approveId }),
      approveRes,
    );
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.status).toBe("Approved");

    const rejectId = await createDraftPlan();
    await controller.submitPlan(req({}, { id: rejectId }), fakeRes());
    const rejectRes = fakeRes();
    await extended.transitionPlan(
      req({ action: "REJECT", comment: "Thiếu nhân lực" }, { id: rejectId }),
      rejectRes,
    );
    expect(rejectRes.body.status).toBe("Rejected");
  });

  test("không duyệt được kế hoạch chưa gửi duyệt", async () => {
    const planId = await createDraftPlan();
    const res = fakeRes();
    await extended.transitionPlan(
      req({ action: "APPROVE" }, { id: planId }),
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/không thể/i);
  });

  test("mở lại đưa kế hoạch về Draft và tạo version mới", async () => {
    const planId = await createDraftPlan();
    await controller.submitPlan(req({}, { id: planId }), fakeRes());
    await extended.transitionPlan(
      req({ action: "APPROVE" }, { id: planId }),
      fakeRes(),
    );

    const res = fakeRes();
    await extended.transitionPlan(
      req({ action: "REOPEN" }, { id: planId }),
      res,
    );
    expect(res.body.status).toBe("Draft");

    const versions = fakeRes();
    await extended.listVersions(req({}, { id: planId }), versions);
    expect(versions.body.length).toBe(2);
  });

  test("danh sách chờ duyệt chỉ chứa kế hoạch PendingApproval", async () => {
    const pendingId = await createDraftPlan();
    await controller.submitPlan(req({}, { id: pendingId }), fakeRes());
    await createDraftPlan();

    const res = fakeRes();
    await extended.listPendingApprovals(req(), res);
    expect(res.body.length).toBeGreaterThan(0);
    expect(
      res.body.every((plan) => plan.status === "PendingApproval"),
    ).toBe(true);
  });
});

describe("Phase 4 – Simulation lưu trữ", () => {
  test("lưu, xem và xoá kịch bản mô phỏng", async () => {
    const planId = await createDraftPlan();

    const createRes = fakeRes();
    await extended.addSimulation(
      req(
        {
          scenario_name: "16h",
          input: { hours: 16, target_quantity: 100 },
          result: { capacity_quantity: 150, feasibility_status: "FEASIBLE" },
          feasibility_status: "FEASIBLE",
        },
        { id: planId },
      ),
      createRes,
    );
    expect(createRes.statusCode).toBe(200);

    const listRes = fakeRes();
    await extended.listSimulations(req({}, { id: planId }), listRes);
    expect(listRes.body.length).toBe(1);
    expect(listRes.body[0].input.hours).toBe(16);
    expect(listRes.body[0].result.capacity_quantity).toBe(150);

    const delRes = fakeRes();
    await extended.deleteSimulation(
      req({}, { id: planId, simulationId: createRes.body.id }),
      delRes,
    );
    expect(delRes.statusCode).toBe(200);

    const afterRes = fakeRes();
    await extended.listSimulations(req({}, { id: planId }), afterRes);
    expect(afterRes.body.length).toBe(0);
  });
});

describe("Phase 5 – Actuals & Downtime", () => {
  test("ghi nhận số liệu thực tế và tổng hợp theo trạm", async () => {
    const planId = await createDraftPlan();
    const stationId = await firstStationId(planId);

    const res = fakeRes();
    await extended.addActual(
      req(
        {
          plan_station_id: stationId,
          quantity_completed: 100,
          defect_quantity: 5,
          processing_seconds: 1200,
          setup_seconds: 60,
          downtime_seconds: 30,
          employee_id: "NV001",
        },
        { id: planId },
      ),
      res,
    );
    expect(res.statusCode).toBe(200);

    const listRes = fakeRes();
    await extended.listActuals(req({}, { id: planId }), listRes);
    expect(listRes.body.items.length).toBe(1);
    expect(listRes.body.summary.length).toBe(1);
    expect(listRes.body.summary[0].good_quantity).toBe(95);
    expect(listRes.body.summary[0].defect_rate).toBe(5);
  });

  test("công đoạn BOTH lưu thời gian thực tế TOP/BOTTOM", async () => {
    const planId = await createDraftPlan({
      departments: [{ department_name: "Hàn", available_manpower: 3 }],
      processes: [
        {
          name: "SMT thực tế",
          department_name: "Hàn",
          standard_time_seconds: 120,
          sequence: 1,
          layer_scope: "BOTH",
        },
      ],
    });
    const stationId = await firstStationId(planId);

    const res = fakeRes();
    await extended.addActual(
      req(
        {
          plan_station_id: stationId,
          quantity_completed: 1,
          top_processing_seconds: 80,
          bottom_processing_seconds: 40,
        },
        { id: planId },
      ),
      res,
    );
    expect(res.statusCode).toBe(200);

    const listRes = fakeRes();
    await extended.listActuals(req({}, { id: planId }), listRes);
    const summary = listRes.body.summary[0];
    expect(summary.seconds_per_piece).toBe(120);
    expect(summary.top_seconds_per_piece).toBe(80);
    expect(summary.bottom_seconds_per_piece).toBe(40);
  });

  test("ghi nhận downtime và tổng hợp theo lý do", async () => {
    const planId = await createDraftPlan();
    const stationId = await firstStationId(planId);

    await extended.addDowntime(
      req(
        {
          plan_station_id: stationId,
          reason_code: "MAY_HONG",
          duration_seconds: 600,
          quantity_affected: 20,
        },
        { id: planId },
      ),
      fakeRes(),
    );

    const listRes = fakeRes();
    await extended.listDowntime(req({}, { id: planId }), listRes);
    expect(listRes.body.items.length).toBe(1);
    expect(listRes.body.summary[0].reason_code).toBe("MAY_HONG");
    expect(listRes.body.summary[0].duration_seconds).toBe(600);
  });

  test("trạm không thuộc kế hoạch bị từ chối", async () => {
    const planId = await createDraftPlan();
    const res = fakeRes();
    await extended.addActual(
      req(
        { plan_station_id: 999999, quantity_completed: 10 },
        { id: planId },
      ),
      res,
    );
    expect(res.statusCode).toBe(400);
  });
});

describe("Phase 4 – Workforce allocations & Shifts", () => {
  test("phân công và bỏ phân công nhân viên", async () => {
    const planId = await createDraftPlan();
    const stationId = await firstStationId(planId);

    const res = fakeRes();
    await extended.addAllocation(
      req(
        { plan_station_id: stationId, employee_id: "NV001", employee_name: "An" },
        { id: planId },
      ),
      res,
    );
    expect(res.statusCode).toBe(200);

    const listRes = fakeRes();
    await extended.listAllocations(req({}, { id: planId }), listRes);
    expect(listRes.body.length).toBe(1);
    expect(listRes.body[0].employee_id).toBe("NV001");

    await extended.deleteAllocation(
      req({}, { id: planId, allocationId: res.body.id }),
      fakeRes(),
    );
    const afterRes = fakeRes();
    await extended.listAllocations(req({}, { id: planId }), afterRes);
    expect(afterRes.body.length).toBe(0);
  });

  test("thêm / sửa / xoá ca làm việc", async () => {
    const addRes = fakeRes();
    await extended.addShift(
      req({
        code: "CA1",
        name: "Ca 1",
        start_time: "08:00",
        end_time: "17:00",
        break_minutes: 60,
      }),
      addRes,
    );
    expect(addRes.statusCode).toBe(200);

    const duplicate = fakeRes();
    await extended.addShift(req({ code: "CA1", name: "Ca 1" }), duplicate);
    expect(duplicate.statusCode).toBe(409);

    const listRes = fakeRes();
    await extended.listShifts(req(), listRes);
    expect(listRes.body.length).toBe(1);
    expect(listRes.body[0].break_minutes).toBe(60);

    const delRes = fakeRes();
    await extended.deleteShift(req({}, { id: addRes.body.id }), delRes);
    expect(delRes.statusCode).toBe(200);
  });
});

describe("Phase 6 – Validation master data", () => {
  test("mã phòng ban trùng bị từ chối", async () => {
    const first = fakeRes();
    await controller.addDepartment(req({ code: "PB-UNIQUE", name: "Phò ban X" }), first);
    expect(first.statusCode).toBe(200);

    const dup = fakeRes();
    await controller.addDepartment(req({ code: "PB-UNIQUE", name: "Khác" }), dup);
    expect(dup.statusCode).toBe(409);
  });

  test("mã công đoạn chứa ký tự không hợp lệ bị từ chối", async () => {
    const res = fakeRes();
    await controller.addProcess(req({ code: "SMT A", name: "SMT" }), res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/ký tự/i);
  });

  test("thiếu mã hoặc tên bị từ chối", async () => {
    const res = fakeRes();
    await controller.addDepartment(req({ name: "Không mã" }), res);
    expect(res.statusCode).toBe(400);
  });

  test("mã trùng trong danh mục trạm bị từ chối", async () => {
    const process = fakeRes();
    await controller.addProcess(req({ code: "SMT", name: "SMT" }), process);
    const first = fakeRes();
    await controller.addStation(
      req({ code: "SMT-01", name: "Trạm 1" }, { id: process.body.id }),
      first,
    );
    expect(first.statusCode).toBe(200);

    const dup = fakeRes();
    await controller.addStation(
      req({ code: "SMT-01", name: "Trạm 2" }, { id: process.body.id }),
      dup,
    );
    expect(dup.statusCode).toBe(409);
  });
});
