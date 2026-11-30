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
