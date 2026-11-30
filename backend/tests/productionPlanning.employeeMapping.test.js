const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-pp-employee-mapping-test.db",
);

process.env.DB_PATH = tempDbPath;
try {
  fs.unlinkSync(tempDbPath);
} catch {
  /* chưa có file */
}

let controller;
let extended;
const { matchJobToProcess } = require("../services/ProductionPlanning/employeeMapping.service.js");

beforeAll(async () => {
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

async function addDepartment(name) {
  const res = fakeRes();
  await controller.addDepartment(req({ code: name, name }), res);
  const rows = await new Promise((resolve, reject) => {
    const db = require("../database.js");
    db.all(
      `SELECT id FROM production_departments WHERE UPPER(code) = UPPER(?)`,
      [name],
      (err, list) => (err ? reject(err) : resolve(list)),
    );
  });
  return rows[0]?.id;
}

async function addProcess(code, name, departmentId) {
  const res = fakeRes();
  await controller.addProcess(req({ code, name, department_id: departmentId }), res);
  const rows = await new Promise((resolve, reject) => {
    const db = require("../database.js");
    db.all(
      `SELECT id FROM production_processes WHERE UPPER(code) = UPPER(?)`,
      [code],
      (err, list) => (err ? reject(err) : resolve(list)),
    );
  });
  return rows[0]?.id;
}

async function createPlan() {
  const res = fakeRes();
  await controller.addPlan(
    req({
      customer_name: "Khách Mapping",
      order_name: "Đơn Mapping",
      order_quantity: 1000,
      target_quantity: 100,
      production_date: "2026-11-19",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      shift_name: "Ca 1",
      departments: [
        { department_name: "SMT", available_manpower: 3 },
        { department_name: "QC", available_manpower: 2 },
      ],
      processes: [
        {
          name: "Reflow",
          department_name: "SMT",
          planned_quantity: 100,
          manual_manpower: 0,
          use_machine: 0,
          standard_time_seconds: 500,
        },
        {
          name: "Kiểm tra ngoại quan",
          department_name: "QC",
          planned_quantity: 100,
          manual_manpower: 0,
          use_machine: 0,
          standard_time_seconds: 300,
        },
      ],
    }),
    res,
  );
  return res.body?.id;
}

test("matchJobToProcess khớp từ khóa tiếng Việt có dấu", () => {
  const job = { name: "Hàn reflow", keywords: "han,hàn,solder" };
  const result = matchJobToProcess(job, {
    process_name: "Reflow",
    department_name: "SMT",
    stations: [],
  });
  expect(result.match).toBe(true);
  expect(result.score).toBeGreaterThanOrEqual(0.5);
});

test("CRUD nghiệp vụ + nhân sự và chặn xoá khi đang dùng", async () => {
  const deptId = await addDepartment("SMT_MASTER");
  const jobRes = fakeRes();
  await controller.addJobItem(
    req({
      code: "HAN_REFLOW",
      name: "Hàn reflow",
      keywords: "han,hàn,solder,reflow",
      department_id: deptId,
      is_active: 1,
    }),
    jobRes,
  );
  expect(jobRes.statusCode).toBe(200);

  const checkRes = fakeRes();
  await controller.addJobItem(
    req({
      code: "KIEM_TRA",
      name: "Kiểm tra",
      keywords: "kiem tra,aoi,inspection",
      is_active: 1,
    }),
    checkRes,
  );

  const listRes = fakeRes();
  await controller.listJobItems(req({}, {}), listRes);
  const reflow = listRes.body.find((item) => item.code === "HAN_REFLOW");
  expect(reflow).toBeTruthy();
  expect(reflow.department_name).toBe("SMT_MASTER");

  const employeeRes = fakeRes();
  await controller.addEmployee(
    req({
      code: "NV001",
      name: "An",
      department_id: deptId,
      job_ids: [reflow.id],
      is_active: 1,
    }),
    employeeRes,
  );
  expect(employeeRes.statusCode).toBe(200);

  const employeesRes = fakeRes();
  await controller.listEmployees(req({}, {}), employeesRes);
  const employee = employeesRes.body.find((item) => item.code === "NV001");
  expect(employee.jobs).toHaveLength(1);

  const deleteJobRes = fakeRes();
  await controller.deleteJobItem(req({}, { id: reflow.id }), deleteJobRes);
  expect(deleteJobRes.statusCode).toBe(400);
});

test("preview khớp dữ liệu và apply lưu phân công + cảnh báo edit tay", async () => {
  const planId = await createPlan();
  const smtId = await addDepartment("SMT");
  const qcId = await addDepartment("QC");

  const reflowJob = { id: null, name: "Hàn reflow", keywords: "han,hàn,reflow" };
  const checkJob = { id: null, name: "Kiểm tra", keywords: "kiem tra,aoi" };

  const addJob = async (code, name, keywords) => {
    const res = fakeRes();
    await controller.addJobItem(
      req({ code, name, keywords, is_active: 1 }),
      res,
    );
    const rows = await new Promise((resolve, reject) => {
      const db = require("../database.js");
      db.all(
        `SELECT id FROM production_job_items WHERE UPPER(code) = UPPER(?)`,
        [code],
        (err, list) => (err ? reject(err) : resolve(list)),
      );
    });
    return rows[0].id;
  };
  reflowJob.id = await addJob("JOB_REFLOW", "Hàn reflow", "han,hàn,reflow");
  checkJob.id = await addJob("JOB_CHECK", "Kiểm tra", "kiem tra,aoi");

  const addEmployee = async (code, name, departmentId, jobIds) => {
    const res = fakeRes();
    await controller.addEmployee(
      req({
        code,
        name,
        department_id: departmentId,
        job_ids: jobIds,
        is_active: 1,
      }),
      res,
    );
  };

  await addEmployee("NV020", "An", smtId, [reflowJob.id, checkJob.id]);
  await addEmployee("NV021", "Bình", smtId, [reflowJob.id]);
  await addEmployee("NV022", "Chi", qcId, [checkJob.id]);
  await addEmployee("NV023", "Dũng", smtId, []);

  const previewRes = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), previewRes);
  expect(previewRes.statusCode).toBe(200);
  expect(previewRes.body.mappingSource).toBe("keyword");
  expect(previewRes.body.warning).toBe("");
  expect(previewRes.body.summary.totalAssigned).toBeGreaterThan(0);
  expect(previewRes.body.summary.totalRequired).toBe(4);

  const firstRow = previewRes.body.rows[0];
  expect(firstRow.assigned.length).toBe(2);

  const qcPreviewRow = previewRes.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(qcPreviewRow.assigned.map((item) => item.employee_code)).toEqual([
    "NV022",
  ]);

  const applyRows = previewRes.body.rows.map((row) => ({
    plan_station_id: row.plan_station_id,
    assigned: row.assigned.map((item) => ({
      employee_master_id: item.employee_master_id,
      employee_code: item.employee_code,
      employee_name: item.employee_name,
      job_id: item.job_id,
      job_name: item.job_name,
      source: item.source,
      reason: item.reason,
      confidence: item.confidence,
      manual_edited: 0,
    })),
  }));

  const applyRes = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: applyRows }, { id: planId }),
    applyRes,
  );
  expect(applyRes.statusCode).toBe(200);
  expect(applyRes.body.allocations.length).toBeGreaterThan(0);
  expect(applyRes.body.allocations.every((row) => row.source === "auto")).toBe(
    true,
  );

  const wrongRows = applyRows.map((row, index) => {
    if (index !== 0) return row;
    const nv4 = previewRes.body.employees.find(
      (item) => item.code === "NV023",
    );
    return {
      ...row,
      assigned: [
        {
          employee_master_id: nv4.id,
          employee_code: nv4.code,
          employee_name: nv4.name,
          job_id: null,
          job_name: "",
          source: "manual",
          reason: "Chỉnh tay",
          confidence: null,
          manual_edited: 1,
        },
      ],
    };
  });

  const wrongRes = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: wrongRows }, { id: planId }),
    wrongRes,
  );
  expect(wrongRes.statusCode).toBe(200);
  const warningRow = wrongRes.body.allocations.find(
    (row) => row.mapping_warning,
  );
  expect(warningRow).toBeTruthy();
});

test("chỉ định tay theo trạm được giữ lại và bổ sung auto khi apply lại", async () => {
  const planId = await createPlan();
  const smtId = await addDepartment("SMT");
  const qcId = await addDepartment("QC");

  const addJobRecord = async (code, name, keywords) => {
    await controller.addJobItem(
      req({ code, name, keywords, is_active: 1 }),
      fakeRes(),
    );
    const rows = await new Promise((resolve, reject) => {
      const db = require("../database.js");
      db.all(
        `SELECT id FROM production_job_items WHERE UPPER(code) = UPPER(?)`,
        [code],
        (err, list) => (err ? reject(err) : resolve(list)),
      );
    });
    return rows[0].id;
  };

  const reflowJobId = await addJobRecord(
    "JOB2_REFLOW",
    "Hàn reflow",
    "han,reflow",
  );
  const checkJobId = await addJobRecord(
    "JOB2_CHECK",
    "Kiểm tra",
    "kiem tra,aoi",
  );

  const nvARes = fakeRes();
  await controller.addEmployee(
    req({
      code: "NV010",
      name: "An 10",
      department_id: smtId,
      job_ids: [reflowJobId, checkJobId],
      is_active: 1,
    }),
    nvARes,
  );
  expect(nvARes.statusCode).toBe(200);
  await controller.addEmployee(
    req({
      code: "NV011",
      name: "Bình 11",
      department_id: smtId,
      job_ids: [reflowJobId],
      is_active: 1,
    }),
    fakeRes(),
  );
  const nvQcRes = fakeRes();
  await controller.addEmployee(
    req({
      code: "NV012",
      name: "Chi 12",
      department_id: qcId,
      job_ids: [checkJobId],
      is_active: 1,
    }),
    nvQcRes,
  );
  expect(nvQcRes.statusCode).toBe(200);
  await controller.addEmployee(
    req({
      code: "NV013",
      name: "Dung 13",
      department_id: qcId,
      job_ids: [checkJobId],
      is_active: 1,
    }),
    fakeRes(),
  );

  const preview1 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview1);
  const qcRow = preview1.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(qcRow).toBeTruthy();

  const assignRes = fakeRes();
  await extended.assignStationEmployee(
    req(
      {
        plan_station_id: qcRow.plan_station_id,
        assigned: [
          {
            employee_master_id: nvQcRes.body.id,
            employee_code: "NV012",
            employee_name: "Chi 12",
            job_id: checkJobId,
            job_name: "Kiểm tra",
            source: "manual",
            reason: "Chỉ định tay",
            manual_edited: 1,
          },
        ],
      },
      { id: planId },
    ),
    assignRes,
  );
  expect(assignRes.statusCode).toBe(200);
  const manualAllocations = assignRes.body.allocations.filter(
    (row) => Number(row.plan_station_id) === Number(qcRow.plan_station_id),
  );
  expect(manualAllocations).toHaveLength(1);
  expect(manualAllocations[0].source).toBe("manual");
  expect(manualAllocations[0].manual_edited).toBe(1);

  const preview2 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview2);
  const qcAfterManual = preview2.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(qcAfterManual.manualEdited).toBe(1);
  expect(qcAfterManual.assigned[0].employee_code).toBe("NV012");
  expect(qcAfterManual.warning).toContain("Đã chỉ định tay");

  const applyRows = preview2.body.rows.map((row) => ({
    plan_station_id: row.plan_station_id,
    assigned: row.assigned.map((item) => ({
      employee_master_id: item.employee_master_id,
      employee_code: item.employee_code,
      employee_name: item.employee_name,
      job_id: item.job_id,
      job_name: item.job_name,
      source: item.source,
      reason: item.reason,
      confidence: item.confidence,
      manual_edited: item.manual_edited,
    })),
  }));
  const applyRes = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: applyRows }, { id: planId }),
    applyRes,
  );
  expect(applyRes.statusCode).toBe(200);
  const afterApply = applyRes.body.allocations.filter(
    (row) => Number(row.plan_station_id) === Number(qcRow.plan_station_id),
  );
  expect(afterApply).toHaveLength(2);
  const manualAfter = afterApply.find((row) => row.source === "manual");
  expect(manualAfter.employee_id).toBe("NV012");
  const autoAfter = afterApply.find((row) => row.source === "auto");
  expect(autoAfter).toBeTruthy();
  expect(autoAfter.employee_id).not.toBe("NV012");
  const autoEmployee = preview2.body.employees.find(
    (employee) => Number(employee.id) === Number(autoAfter.employee_master_id),
  );
  expect(Number(autoEmployee?.department_id)).toBe(Number(qcId));
});

test("không mapping nhân sự chéo phòng ban", async () => {
  const planId = await createPlan();
  const smtId = await addDepartment("SMT");
  const qcId = await addDepartment("QC");
  const stamp = Date.now();

  const jobRes = fakeRes();
  await controller.addJobItem(
    req({
      code: `JOB_CROSS_${stamp}`,
      name: "Kiểm tra",
      keywords: "kiem tra,aoi",
      is_active: 1,
    }),
    jobRes,
  );
  expect(jobRes.statusCode).toBe(200);
  const jobId = jobRes.body.id;

  const smtRes = fakeRes();
  await controller.addEmployee(
    req({
      code: `NV_CROSS_SMT_${stamp}`,
      name: `SMT ${stamp}`,
      department_id: smtId,
      job_ids: [jobId],
      is_active: 1,
    }),
    smtRes,
  );
  expect(smtRes.statusCode).toBe(200);

  const qcRes = fakeRes();
  await controller.addEmployee(
    req({
      code: `NV_CROSS_QC_${stamp}`,
      name: `QC ${stamp}`,
      department_id: qcId,
      job_ids: [jobId],
      is_active: 1,
    }),
    qcRes,
  );
  expect(qcRes.statusCode).toBe(200);

  const preview = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview);
  expect(preview.statusCode).toBe(200);
  const qcRow = preview.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(qcRow).toBeTruthy();

  const smtEmployeeIds = new Set(
    preview.body.employees
      .filter((employee) => Number(employee.department_id) === Number(smtId))
      .map((employee) => Number(employee.id)),
  );
  expect(
    qcRow.assigned.every(
      (item) => !smtEmployeeIds.has(Number(item.employee_master_id)),
    ),
  ).toBe(true);

  const crossAssignment = {
    employee_master_id: smtRes.body.id,
    employee_code: `NV_CROSS_SMT_${stamp}`,
    employee_name: `SMT ${stamp}`,
    job_id: jobId,
    job_name: "Kiểm tra",
    source: "manual",
    reason: "Chỉ định tay",
    manual_edited: 1,
  };
  const rows = preview.body.rows.map((row) => ({
    plan_station_id: row.plan_station_id,
    assigned: row.assigned.map((item) => ({ ...item })),
  }));
  const targetRow = rows.find(
    (row) => Number(row.plan_station_id) === Number(qcRow.plan_station_id),
  );
  targetRow.assigned = [crossAssignment];

  const crossApply = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows }, { id: planId }),
    crossApply,
  );
  expect(crossApply.statusCode).toBe(400);
  expect(String(crossApply.body?.error || "")).toContain("phòng ban");

  const crossAssign = fakeRes();
  await extended.assignStationEmployee(
    req(
      {
        plan_station_id: qcRow.plan_station_id,
        assigned: [crossAssignment],
      },
      { id: planId },
    ),
    crossAssign,
  );
  expect(crossAssign.statusCode).toBe(400);
  expect(String(crossAssign.body?.error || "")).toContain("phòng ban");
});

test("preview giữ tên auto cũ khi không còn đủ gợi ý", async () => {
  const planId = await createPlan();
  const smtId = await addDepartment("SMT");
  const stamp = Date.now();
  const jobRes = fakeRes();
  await controller.addJobItem(
    req({
      code: `JOB_PRESERVE_${stamp}`,
      name: `Hàn reflow ${stamp}`,
      keywords: `reflow,han,${stamp}`,
      is_active: 1,
    }),
    jobRes,
  );
  expect(jobRes.statusCode).toBe(200);

  const addEmployee = async (code, name) => {
    const res = fakeRes();
    await controller.addEmployee(
      req({
        code,
        name,
        department_id: smtId,
        job_ids: [jobRes.body.id],
        is_active: 1,
      }),
      res,
    );
    expect(res.statusCode).toBe(200);
    return res.body.id;
  };

  await addEmployee(`NV_PRESERVE_A_${stamp}`, `An Preserve ${stamp}`);
  await addEmployee(`NV_PRESERVE_B_${stamp}`, `Bình Preserve ${stamp}`);

  const toApplyRows = (preview) =>
    preview.body.rows.map((row) => ({
      plan_station_id: row.plan_station_id,
      assigned: row.assigned.map((item) => ({
        employee_master_id: item.employee_master_id,
        employee_code: item.employee_code,
        employee_name: item.employee_name,
        job_id: item.job_id,
        job_name: item.job_name,
        source: item.source,
        reason: item.reason,
        confidence: item.confidence,
        manual_edited: item.manual_edited,
      })),
    }));

  const preview1 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview1);
  const reflowRow1 = preview1.body.rows.find(
    (row) => row.process_name === "Reflow",
  );
  expect(reflowRow1.assigned).toHaveLength(2);

  const applyRes1 = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: toApplyRows(preview1) }, { id: planId }),
    applyRes1,
  );
  expect(applyRes1.statusCode).toBe(200);

  const reflowStationId = Number(reflowRow1.plan_station_id);
  const before = applyRes1.body.allocations.filter(
    (row) => Number(row.plan_station_id) === reflowStationId,
  );
  expect(before).toHaveLength(2);
  const beforeCodes = before.map((row) => row.employee_id).sort();

  const removed = preview1.body.employees.find(
    (employee) => employee.code === before[1].employee_id,
  );
  expect(removed).toBeTruthy();
  const updateRes = fakeRes();
  await controller.updateEmployee(
    req({ job_ids: [] }, { id: removed.id }),
    updateRes,
  );
  expect(updateRes.statusCode).toBe(200);

  const preview2 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview2);
  const reflowRow2 = preview2.body.rows.find(
    (row) => row.process_name === "Reflow",
  );
  expect(reflowRow2.assigned).toHaveLength(2);
  expect(reflowRow2.assigned.map((row) => row.employee_code).sort()).toEqual(
    beforeCodes,
  );

  const applyRes2 = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: toApplyRows(preview2) }, { id: planId }),
    applyRes2,
  );
  expect(applyRes2.statusCode).toBe(200);
  const after = applyRes2.body.allocations.filter(
    (row) => Number(row.plan_station_id) === reflowStationId,
  );
  expect(after).toHaveLength(2);
  expect(after.map((row) => row.employee_id).sort()).toEqual(beforeCodes);
});

test("tự tạo nghiệp vụ khi lưu kế hoạch với quy trình mới", async () => {
  const stamp = Date.now();
  const departmentName = `PHAY-AUTO-${stamp}`;
  const processName = `Quy trình tự tạo ${stamp}`;

  const planRes = fakeRes();
  await controller.addPlan(
    req({
      customer_name: "Khách Auto Job",
      order_name: "Đơn Auto Job",
      order_quantity: 10,
      target_quantity: 10,
      production_date: "2026-11-19",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      shift_name: "Ca 1",
      departments: [{ department_name: departmentName, available_manpower: 1 }],
      processes: [
        {
          name: processName,
          department_name: departmentName,
          planned_quantity: 10,
          manual_manpower: 0,
          use_machine: 0,
          standard_time_seconds: 60,
        },
      ],
    }),
    planRes,
  );
  expect(planRes.statusCode).toBe(200);

  const listRes = fakeRes();
  await controller.listJobItems(req({}, {}), listRes);
  const job = listRes.body.find((item) => item.name === processName);
  expect(job).toBeTruthy();
  expect(job.department_name).toBe(departmentName);
  expect(job.keywords).toBe(processName);
});
test("tăng ca cắt auto đúng trạm và giữ chỉ định tay", async () => {
  const stamp = Date.now();
  const smtName = `SMT_OT_${stamp}`;
  const qcName = `QC_OT_${stamp}`;
  const smtId = await addDepartment(smtName);
  const qcId = await addDepartment(qcName);

  const addJob = async (code, name, keywords, departmentId) => {
    const res = fakeRes();
    await controller.addJobItem(
      req({ code, name, keywords, department_id: departmentId, is_active: 1 }),
      res,
    );
    expect(res.statusCode).toBe(200);
    return res.body.id;
  };
  const reflowJobId = await addJob(
    `JOB_OT_REFLOW_${stamp}`,
    "Hàn reflow",
    "han,reflow",
    smtId,
  );
  const checkJobId = await addJob(
    `JOB_OT_CHECK_${stamp}`,
    "Kiểm tra",
    "kiem tra",
    qcId,
  );

  const addEmployee = async (code, name, departmentId, jobIds) => {
    const res = fakeRes();
    await controller.addEmployee(
      req({
        code,
        name,
        department_id: departmentId,
        job_ids: jobIds,
        is_active: 1,
      }),
      res,
    );
    expect(res.statusCode).toBe(200);
    return res.body.id;
  };
  const nvA = await addEmployee(`NV_OT_A_${stamp}`, "A", smtId, [reflowJobId]);
  await addEmployee(`NV_OT_B_${stamp}`, "B", smtId, [reflowJobId]);
  await addEmployee(`NV_OT_C_${stamp}`, "C", smtId, [reflowJobId]);
  await addEmployee(`NV_OT_D_${stamp}`, "D", qcId, [checkJobId]);
  await addEmployee(`NV_OT_E_${stamp}`, "E", qcId, [checkJobId]);

  const planRes = fakeRes();
  await controller.addPlan(
    req({
      customer_name: "Khách tăng ca",
      order_name: "Đơn tăng ca",
      order_quantity: 1000,
      target_quantity: 100,
      production_date: "2026-11-19",
      period_type: "DAY",
      basis_mode: "STANDARD",
      gross_available_seconds: 8 * 3600,
      break_seconds: 0,
      planned_nonproduction_seconds: 0,
      efficiency_percent: 100,
      shift_name: "Ca 1",
      departments: [
        { department_name: smtName, available_manpower: 3 },
        { department_name: qcName, available_manpower: 2 },
      ],
      processes: [
        {
          name: "Reflow",
          department_name: smtName,
          planned_quantity: 100,
          manual_manpower: 0,
          use_machine: 0,
          standard_time_seconds: 500,
        },
        {
          name: "Kiểm tra ngoại quan",
          department_name: qcName,
          planned_quantity: 100,
          manual_manpower: 0,
          use_machine: 0,
          standard_time_seconds: 300,
        },
      ],
    }),
    planRes,
  );
  expect(planRes.statusCode).toBe(200);
  const planId = planRes.body.id;

  const toApplyRows = (preview) =>
    (preview.rows || []).map((row) => ({
      plan_station_id: row.plan_station_id,
      assigned: (row.assigned || []).map((item) => ({
        employee_master_id: item.employee_master_id,
        employee_code: item.employee_code,
        employee_name: item.employee_name,
        job_id: item.job_id,
        job_name: item.job_name,
        source: item.source,
        reason: item.reason,
        confidence: item.confidence,
        manual_edited: item.manual_edited || 0,
      })),
    }));

  const preview1 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview1);
  expect(preview1.statusCode).toBe(200);
  const reflowRow1 = preview1.body.rows.find(
    (row) => row.process_name === "Reflow",
  );
  const qcRow1 = preview1.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(reflowRow1.required).toBe(2);
  expect(qcRow1.required).toBe(2);

  const apply1 = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: toApplyRows(preview1.body) }, { id: planId }),
    apply1,
  );
  expect(apply1.statusCode).toBe(200);

  const assignManual = fakeRes();
  await extended.assignStationEmployee(
    req(
      {
        plan_station_id: reflowRow1.plan_station_id,
        assigned: [
          {
            employee_master_id: nvA,
            employee_code: `NV_OT_A_${stamp}`,
            employee_name: "A",
            job_id: reflowJobId,
            job_name: "Hàn reflow",
            source: "manual",
            reason: "Chỉ định tay",
            manual_edited: 1,
          },
        ],
      },
      { id: planId },
    ),
    assignManual,
  );
  expect(assignManual.statusCode).toBe(200);

  const preview2 = fakeRes();
  await extended.previewEmployeeMapping(req({}, { id: planId }), preview2);
  const apply2 = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: toApplyRows(preview2.body) }, { id: planId }),
    apply2,
  );
  expect(apply2.statusCode).toBe(200);
  const beforeOvertime = apply2.body.allocations.filter(
    (row) => Number(row.plan_station_id) === Number(reflowRow1.plan_station_id),
  );
  expect(beforeOvertime).toHaveLength(2);
  expect(beforeOvertime.filter((row) => row.source === "manual")).toHaveLength(
    1,
  );

  const db = require("../database.js");
  await new Promise((resolve, reject) => {
    db.run(
      `UPDATE production_plan_processes
       SET overtime_seconds = 25200
       WHERE plan_id = ? AND sequence = 1`,
      [planId],
      (err) => (err ? reject(err) : resolve()),
    );
  });

  const preview3 = fakeRes();
  await extended.previewEmployeeMapping(
    req({ station_ids: [reflowRow1.plan_station_id] }, { id: planId }),
    preview3,
  );
  expect(preview3.statusCode).toBe(200);
  const reflowRow3 = preview3.body.rows.find(
    (row) => row.process_name === "Reflow",
  );
  const qcRow3 = preview3.body.rows.find(
    (row) => row.process_name === "Kiểm tra ngoại quan",
  );
  expect(reflowRow3.required).toBe(1);
  expect(reflowRow3.assigned).toHaveLength(1);
  expect(reflowRow3.assigned[0].source).toBe("manual");
  expect(reflowRow3.assigned[0].employee_code).toBe(`NV_OT_A_${stamp}`);
  expect(qcRow3.required).toBe(2);
  expect(qcRow3.assigned).toHaveLength(2);

  const apply3 = fakeRes();
  await extended.applyEmployeeMapping(
    req({ rows: [toApplyRows(preview3.body)[0]] }, { id: planId }),
    apply3,
  );
  expect(apply3.statusCode).toBe(200);
  const afterTrim = apply3.body.allocations.filter(
    (row) => Number(row.plan_station_id) === Number(reflowRow1.plan_station_id),
  );
  expect(afterTrim).toHaveLength(1);
  expect(afterTrim[0].source).toBe("manual");
  const qcAfterTrim = apply3.body.allocations.filter(
    (row) => Number(row.plan_station_id) === Number(qcRow1.plan_station_id),
  );
  expect(qcAfterTrim).toHaveLength(2);

  await new Promise((resolve, reject) => {
    db.run(
      `UPDATE production_plan_processes
       SET overtime_seconds = 0
       WHERE plan_id = ? AND sequence = 1`,
      [planId],
      (err) => (err ? reject(err) : resolve()),
    );
  });

  const preview4 = fakeRes();
  await extended.previewEmployeeMapping(
    req({ station_ids: [reflowRow1.plan_station_id] }, { id: planId }),
    preview4,
  );
  const reflowRow4 = preview4.body.rows.find(
    (row) => row.process_name === "Reflow",
  );
  expect(reflowRow4.required).toBe(2);
  expect(reflowRow4.assigned).toHaveLength(2);
  expect(reflowRow4.assigned.filter((item) => item.source === "manual")).toHaveLength(
    1,
  );
});
