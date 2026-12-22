const db = require("../../database.js");
const { getCaller } = require("../../middleware/auth.js");
const { formatDateLocal } = require("../../utils/date.js");
const {
  calculatePlan,
  summarizeActuals,
  summarizeDowntime,
  round2,
} = require("../../services/ProductionPlanning/calculation.service.js");
const {
  estimateProcessTime,
} = require("../../services/ProductionPlanning/aiEstimate.service.js");
const {
  analyzeActualStaffing,
} = require("../../services/ProductionPlanning/actualStaffing.service.js");

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

const get = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))),
  );

const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    }),
  );

const nowIso = () => new Date().toISOString();

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const toIntOrNull = (value) => {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

const toPositiveOrNull = (value) => {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const text = (value, fallback = "") =>
  value == null ? fallback : String(value).trim();

const slugCode = (value) =>
  text(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

async function findOrCreateDepartment(name) {
  const cleanName = text(name);
  if (!cleanName) return null;

  const existing = await get(
    `SELECT * FROM production_departments
     WHERE LOWER(name) = LOWER(?) OR UPPER(code) = UPPER(?)
     LIMIT 1`,
    [cleanName, slugCode(cleanName)],
  );
  if (existing) return existing.id;

  const baseCode = slugCode(cleanName) || "PHONG-BAN";
  let code = baseCode;
  let suffix = 1;
  while (await get(`SELECT id FROM production_departments WHERE code = ?`, [code])) {
    suffix += 1;
    code = `${baseCode}-${suffix}`;
  }

  const created = await run(
    `INSERT INTO production_departments
     (code, name, is_active, created_at, updated_at)
     VALUES (?, ?, 1, ?, ?)`,
    [code, cleanName, nowIso(), nowIso()],
  );
  return created.lastID;
}

async function findOrCreateProcess(name, departmentId) {
  const cleanName = text(name);
  if (!cleanName) return null;

  const existing = await get(
    `SELECT * FROM production_processes
     WHERE LOWER(name) = LOWER(?) OR UPPER(code) = UPPER(?)
     LIMIT 1`,
    [cleanName, slugCode(cleanName)],
  );
  if (existing) return existing.id;

  const baseCode = slugCode(cleanName) || "CONG-DOAN";
  let code = baseCode;
  let suffix = 1;
  while (await get(`SELECT id FROM production_processes WHERE code = ?`, [code])) {
    suffix += 1;
    code = `${baseCode}-${suffix}`;
  }

  const created = await run(
    `INSERT INTO production_processes
     (code, name, description, department_id, is_active, created_at, updated_at)
     VALUES (?, ?, '', ?, 1, ?, ?)`,
    [code, cleanName, toIntOrNull(departmentId), nowIso(), nowIso()],
  );
  return created.lastID;
}

async function findOrCreateJobItem(name, departmentId) {
  const cleanName = text(name);
  if (!cleanName) return null;

  const existing = await get(
    `SELECT * FROM production_job_items WHERE LOWER(name) = LOWER(?) LIMIT 1`,
    [cleanName],
  );
  if (existing) {
    const resolvedDepartmentId = toIntOrNull(departmentId);
    if (!toIntOrNull(existing.department_id) && resolvedDepartmentId) {
      await run(
        `UPDATE production_job_items
         SET department_id = ?, updated_at = ?
         WHERE id = ?`,
        [resolvedDepartmentId, nowIso(), existing.id],
      );
    }
    return existing.id;
  }

  const baseCode = slugCode(cleanName) || "NGHIEP-VU";
  let code = baseCode;
  let suffix = 1;
  while (
    await get(`SELECT id FROM production_job_items WHERE code = ?`, [code])
  ) {
    suffix += 1;
    code = `${baseCode}-${suffix}`;
  }

  const created = await run(
    `INSERT INTO production_job_items
     (code, name, keywords, description, department_id, is_active,
      created_at, updated_at)
     VALUES (?, ?, ?, '', ?, 1, ?, ?)`,
    [
      code,
      cleanName,
      cleanName,
      toIntOrNull(departmentId),
      nowIso(),
      nowIso(),
    ],
  );
  return created.lastID;
}

const THROUGHPUT_TIME_UNITS = {
  HOUR: 3600,
  MINUTE: 60,
  SECOND: 1,
};
const THROUGHPUT_QUANTITY_TYPES = new Set(["COMPONENT", "PAD", "BOARD"]);
const JOB_WORK_TYPES = new Set(["MANUAL", "MACHINE", "PREPARATION"]);

function validateWorkType(value) {
  const workType = text(value).toUpperCase();
  if (workType && !JOB_WORK_TYPES.has(workType)) {
    return "Hình thức chỉ nhận Thủ công/Sử dụng máy/Chuẩn bị";
  }
  return null;
}

function normalizeWorkType(value, fallback = "MANUAL") {
  const workType = text(value).toUpperCase();
  return JOB_WORK_TYPES.has(workType) ? workType : fallback;
}

const JOB_LAYER_SCOPES = new Set(["SINGLE", "TOP", "BOTTOM", "BOTH"]);

function validateLayerScope(value) {
  if (value === undefined || value === null || value === "") return null;
  if (!JOB_LAYER_SCOPES.has(text(value).toUpperCase())) {
    return "Phạm vi lớp chỉ nhận Một mặt/Toàn board, TOP, BOTTOM, Cả hai mặt";
  }
  return null;
}

function normalizeLayerScope(value, fallback = "SINGLE") {
  const scope = text(value).toUpperCase();
  return JOB_LAYER_SCOPES.has(scope) ? scope : fallback;
}

function validateThroughputFields(body) {
  const unit = text(body.time_unit).toUpperCase();
  const quantityType = text(body.quantity_type).toUpperCase();
  if (unit && !THROUGHPUT_TIME_UNITS[unit]) {
    return "Đơn vị thời gian chỉ nhận Giờ/Phút/Giây";
  }
  if (quantityType && !THROUGHPUT_QUANTITY_TYPES.has(quantityType)) {
    return "Loại năng suất chỉ nhận Linh kiện/Pad";
  }
  if (
    body.quantity_per_unit !== undefined &&
    body.quantity_per_unit !== null &&
    body.quantity_per_unit !== "" &&
    toNumber(body.quantity_per_unit, 0) <= 0
  ) {
    return "Số lượng năng suất phải lớn hơn 0";
  }
  return null;
}

function normalizeThroughputFields(body, before = {}) {
  const unit = text(
    body.time_unit !== undefined ? body.time_unit : before.time_unit,
  ).toUpperCase();
  const quantityType = text(
    body.quantity_type !== undefined
      ? body.quantity_type
      : before.quantity_type,
  ).toUpperCase();
  const rawQuantity =
    body.quantity_per_unit !== undefined
      ? body.quantity_per_unit
      : before.quantity_per_unit;
  const quantity = toPositiveOrNull(rawQuantity);
  if (!unit || !quantityType || !quantity) {
    return { time_unit: null, quantity_type: null, quantity_per_unit: null };
  }
  return {
    time_unit: unit,
    quantity_type: quantityType,
    quantity_per_unit: quantity,
  };
}

async function findJobItemByName(name) {
  const cleanName = text(name);
  if (!cleanName) return null;
  return get(
    `SELECT * FROM production_job_items
     WHERE LOWER(name) = LOWER(?)
     ORDER BY is_active DESC, id ASC
     LIMIT 1`,
    [cleanName],
  );
}

function normalizeProcessTemplateItems(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item, index) => ({
      jobItemId: toIntOrNull(item?.job_item_id ?? item?.job_id),
      sequence: index + 1,
    }))
    .filter((item) => item.jobItemId);
}

async function validateProcessTemplateItems(items) {
  for (const item of items) {
    const job = await get(
      `SELECT id FROM production_job_items WHERE id = ?`,
      [item.jobItemId],
    );
    if (!job) return "Nghiệp vụ trong quy trình chuẩn không tồn tại";
  }
  return null;
}

async function loadProcessTemplate(id) {
  const template = await get(
    `SELECT * FROM production_process_templates WHERE id = ?`,
    [id],
  );
  if (!template) return null;
  const items = await all(
    `SELECT pti.*,
            j.code AS job_code,
            j.name AS job_name,
            j.department_id AS job_department_id,
            j.work_type AS job_work_type,
            j.time_unit AS job_time_unit,
            j.quantity_type AS job_quantity_type,
            j.quantity_per_unit AS job_quantity_per_unit,
            d.name AS department_name
     FROM production_process_template_items pti
     JOIN production_job_items j ON j.id = pti.job_item_id
     LEFT JOIN production_departments d ON d.id = j.department_id
     WHERE pti.template_id = ?
     ORDER BY pti.sequence ASC, pti.id ASC`,
    [id],
  );
  return { ...template, items };
}

function computeThroughputFromCount(job, count) {
  const secondsPerUnit = THROUGHPUT_TIME_UNITS[text(job.time_unit).toUpperCase()];
  const quantityPerUnit = toPositiveOrNull(job.quantity_per_unit);
  if (!secondsPerUnit || !quantityPerUnit) return null;
  const quantityType = text(job.quantity_type).toUpperCase();
  let value = 0;
  if (quantityType === "COMPONENT" || quantityType === "PAD") {
    value = toPositiveOrNull(count);
  } else if (quantityType === "BOARD") {
    value = 1;
  } else {
    return null;
  }
  if (!value) return null;
  return Math.max(1, Math.round((value / quantityPerUnit) * secondsPerUnit));
}

async function resolveThroughputSeconds(jobName, counts = {}, scopeOverride) {
  const job = await findJobItemByName(jobName);
  if (!job) return null;
  const quantityType = text(job.quantity_type).toUpperCase();
  const scope = normalizeLayerScope(scopeOverride || job.layer_scope, "SINGLE");

  const legacyComponent = toPositiveOrNull(counts.component_count);
  const legacyPad = toPositiveOrNull(counts.pad_count);
  const topComponent = toPositiveOrNull(
    counts.top_component_count ?? counts.component_count,
  );
  const bottomComponent = toPositiveOrNull(
    counts.bottom_component_count ?? counts.component_count,
  );
  const topPad = toPositiveOrNull(counts.top_pad_count ?? counts.pad_count);
  const bottomPad = toPositiveOrNull(
    counts.bottom_pad_count ?? counts.pad_count,
  );

  const topCount =
    quantityType === "PAD" ? topPad : topComponent;
  const bottomCount =
    quantityType === "PAD" ? bottomPad : bottomComponent;

  let count = 0;
  if (quantityType === "BOARD") {
    count = 1;
  } else if (scope === "BOTH") {
    count = topCount + bottomCount;
  } else if (scope === "TOP") {
    count = topCount;
  } else if (scope === "BOTTOM") {
    count = bottomCount;
  } else {
    count = quantityType === "PAD" ? legacyPad : legacyComponent;
  }
  if (!count) return null;

  return computeThroughputFromCount(job, count);
}

function scaleStationsToTotal(stations, totalSeconds) {
  const rows = Array.isArray(stations)
    ? stations.map((station) => ({ ...station }))
    : [];
  if (!rows.length) return rows;

  const currentTotal = rows.reduce(
    (sum, station) =>
      sum + Math.max(0, toNumber(station.standard_time_seconds, 0)),
    0,
  );
  const target = Math.max(0, toNumber(totalSeconds, 0));
  if (currentTotal <= 0) {
    const share = target / rows.length;
    return rows.map((station) => ({
      ...station,
      standard_time_seconds: round2(share),
    }));
  }
  const factor = target / currentTotal;
  return rows.map((station) => ({
    ...station,
    standard_time_seconds: round2(
      Math.max(0, toNumber(station.standard_time_seconds, 0)) * factor,
    ),
  }));
}

async function findOrCreateStation(processId, payload = {}) {
  const name = text(payload.name);
  if (!name) return null;

  const existing = await get(
    `SELECT * FROM production_stations
     WHERE process_id = ? AND LOWER(name) = LOWER(?)
     LIMIT 1`,
    [processId, name],
  );
  if (existing) return existing;

  const master = await get(
    `SELECT code FROM production_processes WHERE id = ?`,
    [processId],
  );
  const baseCode = `${text(master?.code, "CONG-DOAN")}-`;
  const rows = await all(
    `SELECT code FROM production_stations WHERE process_id = ?`,
    [processId],
  );
  let code = `${baseCode}${String(rows.length + 1).padStart(2, "0")}`;
  let suffix = 1;
  while (
    await get(
      `SELECT id FROM production_stations WHERE process_id = ? AND code = ?`,
      [processId, code],
    )
  ) {
    suffix += 1;
    code = `${baseCode}${String(rows.length + 1).padStart(2, "0")}-${suffix}`;
  }

  const created = await run(
    `INSERT INTO production_stations
     (process_id, code, name, sequence, standard_time_seconds,
      reference_actual_seconds, manual_time_seconds, machine_time_seconds,
      setup_time_seconds, batch_size, measurement_mode, machine_id,
      parallel_capacity, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, NULL, 'PER_PCS', NULL, 1, 1, ?, ?)`,
    [
      processId,
      code,
      name,
      Math.max(1, toNumber(payload.sequence, rows.length + 1)),
      Math.max(0, toNumber(payload.standard_time_seconds, 0)),
      Math.max(0, toNumber(payload.reference_actual_seconds, 0)),
      nowIso(),
      nowIso(),
    ],
  );
  return get(`SELECT * FROM production_stations WHERE id = ?`, [
    created.lastID,
  ]);
}

async function resolvePlanProcess(item) {
  const source = item || {};
  const processId = toIntOrNull(source.process_id);
  if (processId) {
    const master = await get(
      `SELECT * FROM production_processes WHERE id = ?`,
      [processId],
    );
    const departmentId =
      toIntOrNull(source.department_id) ?? toIntOrNull(master?.department_id);
    if (master?.name) {
      await findOrCreateJobItem(master.name, departmentId);
    }
    return { processId, departmentId };
  }

  const departmentName = text(source.department_name);
  const departmentId =
    toIntOrNull(source.department_id) ??
    (departmentName ? await findOrCreateDepartment(departmentName) : null);

  const processName = text(source.name) || text(source.process_name);
  const resolvedProcessId = await findOrCreateProcess(processName, departmentId);
  if (processName) {
    await findOrCreateJobItem(processName, departmentId);
  }
  return { processId: resolvedProcessId, departmentId };
}

const usernameFrom = (req) =>
  text(getCaller(req)?.username || req.headers["x-username"]);

async function writeAudit(entity, entityId, action, before, after, username) {
  try {
    await run(
      `INSERT INTO AuditLogs
       (entity, entity_id, action, before_json, after_json, username, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        entity,
        entityId,
        action,
        before ? JSON.stringify(before) : null,
        after ? JSON.stringify(after) : null,
        username || "",
        nowIso(),
      ],
    );
  } catch (error) {
    console.error("Ghi audit Production Planning lỗi:", error.message);
  }
}

function parseStoredJson(value, fallback) {
  if (value == null || value === "") return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

async function loadAiStaffingProposal(planId) {
  const record = await get(
    `SELECT * FROM production_plan_ai_staffing WHERE plan_id = ?`,
    [planId],
  );
  if (!record) return null;

  const analysis = parseStoredJson(record.analysis_json, null);
  const rows = parseStoredJson(record.rows_json, null);
  if (!analysis || !Array.isArray(rows)) return null;

  const plan = await get(
    `SELECT target_quantity, gross_available_seconds, break_seconds,
            planned_nonproduction_seconds, net_available_seconds,
            efficiency_percent
     FROM production_plans WHERE id = ?`,
    [planId],
  );
  if (!plan) return null;

  const planNet =
    plan.net_available_seconds != null
      ? toNumber(plan.net_available_seconds, 0)
      : Math.max(
          0,
          toNumber(plan.gross_available_seconds, 0) -
            toNumber(plan.break_seconds, 0) -
            toNumber(plan.planned_nonproduction_seconds, 0),
        );
  const analysisTarget = toNumber(analysis.target_quantity, -1);
  const analysisNet = toNumber(analysis.net_available_seconds, -1);
  const analysisEfficiency = analysis.efficiency_percent;
  if (analysisTarget >= 0 && Math.abs(analysisTarget - toNumber(plan.target_quantity, 0)) > 0.01) {
    return null;
  }
  if (analysisNet >= 0 && Math.abs(analysisNet - planNet) > 0.01) {
    return null;
  }
  if (
    analysisEfficiency != null &&
    Math.abs(
      toNumber(analysisEfficiency, 100) -
        toNumber(plan.efficiency_percent, 100),
    ) > 0.01
  ) {
    return null;
  }

  return {
    ...analysis,
    processes: rows,
    saved_at: record.updated_at,
    saved_by: record.updated_by,
  };
}

async function saveAiStaffingProposal(planId, analysis, rows, username) {
  const cleanRows = Array.isArray(rows) ? rows : [];
  const cleanAnalysis =
    analysis && typeof analysis === "object"
      ? analysis
      : { ok: true, processes: cleanRows };
  const existing = await get(
    `SELECT id FROM production_plan_ai_staffing WHERE plan_id = ?`,
    [planId],
  );
  const now = nowIso();

  if (existing) {
    await run(
      `UPDATE production_plan_ai_staffing
       SET analysis_json = ?, rows_json = ?, updated_by = ?, updated_at = ?
       WHERE plan_id = ?`,
      [
        JSON.stringify(cleanAnalysis),
        JSON.stringify(cleanRows),
        username || "",
        now,
        planId,
      ],
    );
    return;
  }

  await run(
    `INSERT INTO production_plan_ai_staffing
     (plan_id, analysis_json, rows_json, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      planId,
      JSON.stringify(cleanAnalysis),
      JSON.stringify(cleanRows),
      username || "",
      username || "",
      now,
      now,
    ],
  );
}

function remapAiStaffingRows(rows, idMap) {
  if (!Array.isArray(rows) || !idMap || !idMap.size) return rows || [];
  return rows.map((row) => {
    const oldId = toIntOrNull(row?.plan_process_id);
    const newId = oldId == null ? null : idMap.get(oldId);
    if (!newId || Number(newId) === Number(oldId)) return row;
    const processKeyMatched =
      row?.process_key == null || String(row.process_key) === String(oldId);
    return {
      ...row,
      plan_process_id: newId,
      process_key: processKeyMatched ? String(newId) : row.process_key,
    };
  });
}

async function remapStoredAiStaffingRows(planId, idMap) {
  if (!idMap || !idMap.size) return;
  const record = await get(
    `SELECT rows_json FROM production_plan_ai_staffing WHERE plan_id = ?`,
    [planId],
  );
  if (!record) return;

  const rows = parseStoredJson(record.rows_json, null);
  const nextRows = remapAiStaffingRows(rows, idMap);
  if (!Array.isArray(rows) || JSON.stringify(nextRows) === JSON.stringify(rows)) {
    return;
  }

  await run(
    `UPDATE production_plan_ai_staffing
     SET rows_json = ?, updated_at = ?
     WHERE plan_id = ?`,
    [JSON.stringify(nextRows), nowIso(), planId],
  );
}

async function generatePlanCode(productionDate) {
  const date = formatDateLocal(productionDate) || formatDateLocal(new Date());
  const compact = String(date || "").replace(/-/g, "");
  const prefix = `PP-${compact}-`;
  const rows = await all(
    `SELECT plan_code FROM production_plans WHERE plan_code LIKE ?`,
    [`${prefix}%`],
  );
  const maxSeq = rows.reduce((max, row) => {
    const seq = Number(String(row.plan_code || "").split("-").pop()) || 0;
    return Math.max(max, seq);
  }, 0);
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

async function getOrderSnapshot(orderId) {
  if (!orderId) return null;
  return get(
    `SELECT pd.id,
            pd.ProductDetail AS product_name,
            pd.QuantityProduct AS order_quantity,
            pd.CustomerID AS customer_id,
            po.PONumber AS order_code,
            po.DateDelivery AS delivery_date,
            c.CustomerName AS customer_name
     FROM ProductDetails pd
     LEFT JOIN PurchaseOrders po ON po.id = pd.POID
     LEFT JOIN Customers c ON c.id = pd.CustomerID
     WHERE pd.id = ?`,
    [orderId],
  );
}

async function loadPlanDetail(planId) {
  const plan = await get(`SELECT * FROM production_plans WHERE id = ?`, [planId]);
  if (!plan) return null;

  const departments = await all(
    `SELECT ppd.*,
            d.code AS department_code,
            d.name AS department_name
     FROM production_plan_departments ppd
     LEFT JOIN production_departments d ON d.id = ppd.department_id
     WHERE ppd.plan_id = ?
     ORDER BY d.name ASC, ppd.id ASC`,
    [planId],
  );

  const processes = await all(
    `SELECT pp.*,
            p.code AS process_code,
            p.name AS process_name,
            d.name AS department_name
     FROM production_plan_processes pp
     LEFT JOIN production_processes p ON p.id = pp.process_id
     LEFT JOIN production_departments d ON d.id = pp.department_id
     WHERE pp.plan_id = ?
     ORDER BY pp.sequence ASC, pp.id ASC`,
    [planId],
  );

  const stations = await all(
    `SELECT ps.*,
            st.code AS station_code,
            st.name AS master_station_name,
            COALESCE(ps.name, st.name) AS station_name
     FROM production_plan_stations ps
     LEFT JOIN production_stations st ON st.id = ps.station_id
     WHERE ps.plan_id = ?
     ORDER BY ps.plan_process_id ASC, ps.sequence ASC, ps.id ASC`,
    [planId],
  );

  const stationsByProcess = new Map();
  for (const station of stations) {
    if (!stationsByProcess.has(station.plan_process_id)) {
      stationsByProcess.set(station.plan_process_id, []);
    }
    stationsByProcess.get(station.plan_process_id).push(station);
  }

  return {
    plan,
    departments,
    processes: processes.map((process) => ({
      ...process,
      stations: stationsByProcess.get(process.id) || [],
    })),
  };
}

/**
 * Sinh trạm cho các công đoạn chưa có trạm trong kế hoạch.
 * Nguồn TG: nhập tay (standard_time_seconds của plan_process) → AI → định mức mặc định.
 */
async function ensurePlanStations(planId, detail) {
  for (const process of detail.processes || []) {
    if (process.stations && process.stations.length) continue;

    const masterStations = await all(
      `SELECT * FROM production_stations
       WHERE process_id = ? AND is_active = 1
       ORDER BY sequence ASC, id ASC`,
      [process.process_id],
    );

    // Quy trình sử dụng máy: luôn chỉ sinh 1 trạm duy nhất.
    if (Number(process.use_machine) === 1) {
      const stationName = text(process.process_name) || "Công đoạn";
      let seconds = Math.max(0, toNumber(process.standard_time_seconds, 0));
      let reference = seconds;

      if (masterStations.length && seconds <= 0) {
        seconds = masterStations.reduce(
          (sum, station) =>
            sum + Math.max(0, toNumber(station.standard_time_seconds, 0)),
          0,
        );
        reference =
          masterStations.reduce(
            (sum, station) =>
              sum + Math.max(0, toNumber(station.reference_actual_seconds, 0)),
            0,
          ) || seconds;
      }

      if (seconds <= 0) {
        const estimate = await estimateProcessTime({
          processName: process.process_name,
          departmentName: process.department_name,
        });
        seconds = Math.max(0, Number(estimate.standard_seconds) || 0);
        reference = Math.max(
          0,
          Number(estimate.reference_actual_seconds) || seconds,
        );
      }
      if (seconds <= 0) continue;

      let masterStation = masterStations[0];
      if (!masterStation) {
        masterStation = await findOrCreateStation(process.process_id, {
          name: stationName,
          sequence: 1,
          standard_time_seconds: seconds,
          reference_actual_seconds: reference,
        });
      }
      if (!masterStation) continue;

      await insertPlanStation(
        planId,
        process.id,
        {
          ...masterStation,
          name: stationName,
          sequence: 1,
          standard_time_seconds: seconds,
          reference_actual_seconds: reference,
        },
        process.planned_quantity,
      );
      continue;
    }

    if (masterStations.length) {
      for (const station of masterStations) {
        await insertPlanStation(planId, process.id, station, process.planned_quantity);
      }
      continue;
    }

    let seconds = Math.max(0, toNumber(process.standard_time_seconds, 0));
    let reference = seconds;
    const stationName = text(process.process_name) || "Công đoạn";

    if (seconds <= 0) {
      const estimate = await estimateProcessTime({
        processName: process.process_name,
        departmentName: process.department_name,
      });
      seconds = Math.max(0, Number(estimate.standard_seconds) || 0);
      reference = Math.max(0, Number(estimate.reference_actual_seconds) || seconds);
    }

    if (seconds <= 0) continue;

    const masterStation = await findOrCreateStation(process.process_id, {
      name: stationName,
      sequence: 1,
      standard_time_seconds: seconds,
      reference_actual_seconds: reference,
    });
    if (!masterStation) continue;

    await insertPlanStation(
      planId,
      process.id,
      masterStation,
      process.planned_quantity,
    );
  }
}

async function recalculateAndPersist(planId) {
  let detail = await loadPlanDetail(planId);
  if (!detail) throw new Error("Không tìm thấy kế hoạch");

  // Kế hoạch cũ hoặc kế hoạch nhập tay chưa có trạm → tự sinh trạm
  // (TG nhập tay → AI → định mức mặc định) rồi mới tính.
  if (detail.processes.some((process) => !process.stations.length)) {
    await ensurePlanStations(planId, detail);
    detail = await loadPlanDetail(planId);
  }

  const calculation = calculatePlan(detail);
  const now = nowIso();

  await run("BEGIN IMMEDIATE");
  try {
    await run(
      `UPDATE production_plans
       SET net_available_seconds = ?,
           takt_time_seconds = ?,
           effective_takt_seconds = ?,
           capacity_quantity = ?,
           feasibility_status = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        calculation.net_available_seconds,
        calculation.takt_time_seconds,
        calculation.effective_takt_seconds,
        calculation.capacity_quantity,
        calculation.feasibility_status,
        now,
        planId,
      ],
    );

    for (const process of calculation.processes) {
      await run(
        `UPDATE production_plan_processes
         SET planned_manpower = ?, capacity_quantity = ?, status = ?, updated_at = ?
         WHERE id = ?`,
        [
          process.allocated_manpower,
          process.capacity_quantity,
          process.status,
          now,
          process.plan_process_id,
        ],
      );

    // Một công đoạn chỉ còn một dòng tính; dùng trạm gốc để ghi kết quả
    const stationAggregates = new Map();
    for (const station of process.stations) {
      const targetStationId = station.source_plan_station_id;
      if (!targetStationId) continue;
      const current = stationAggregates.get(targetStationId) || {
        planned_time_seconds: 0,
        required_manpower: 0,
        allocated_manpower: 0,
        capacity_quantity: 0,
        cycle_per_person_seconds: 0,
        status: "NO_DATA",
      };
      current.planned_time_seconds += station.planning_time_seconds || 0;
      current.required_manpower += station.required_manpower || 0;
      current.allocated_manpower += station.allocated_manpower || 0;
      current.capacity_quantity = Math.min(
        current.capacity_quantity || Infinity,
        station.capacity_quantity || 0,
      );
      if (station.cycle_per_person_seconds) {
        current.cycle_per_person_seconds = Math.min(
          current.cycle_per_person_seconds || Infinity,
          station.cycle_per_person_seconds,
        );
      }
      if (station.status && station.status !== "NO_DATA") {
        current.status = station.status;
      }
      stationAggregates.set(targetStationId, current);
    }

    for (const [stationId, aggregate] of stationAggregates) {
      await run(
        `UPDATE production_plan_stations
         SET planned_time_seconds = ?,
             required_manpower = ?,
             planned_manpower = ?,
             capacity_quantity = ?,
             cycle_per_person_seconds = ?,
             status = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          round2(aggregate.planned_time_seconds),
          aggregate.required_manpower,
          aggregate.allocated_manpower,
          round2(aggregate.capacity_quantity),
          round2(aggregate.cycle_per_person_seconds),
          aggregate.status,
          now,
          stationId,
        ],
      );
    }
    }

    await run("COMMIT");
  } catch (error) {
    await run("ROLLBACK");
    throw error;
  }

  return {
    ...calculation,
    detail: await loadPlanDetail(planId),
  };
}

async function replacePlanDepartments(planId, departments) {
  await run(`DELETE FROM production_plan_departments WHERE plan_id = ?`, [planId]);
  const seen = new Set();
  for (const item of Array.isArray(departments) ? departments : []) {
    const departmentId =
      toIntOrNull(item.department_id) ??
      (text(item.department_name)
        ? await findOrCreateDepartment(item.department_name)
        : null);
    if (!departmentId || seen.has(departmentId)) continue;
    seen.add(departmentId);
    await run(
      `INSERT INTO production_plan_departments
       (plan_id, department_id, available_manpower, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        planId,
        departmentId,
        Math.max(0, toNumber(item.available_manpower, 0)),
        nowIso(),
        nowIso(),
      ],
    );
  }
}

async function insertPlanStation(planId, planProcessId, station, fallbackQty) {
  await run(
    `INSERT INTO production_plan_stations
     (plan_id, plan_process_id, station_id, name, sequence,
      standard_time_seconds,
      reference_actual_seconds, parallel_capacity, measurement_mode, batch_size,
      is_derived, derived_from_station_id, planned_quantity, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      planId,
      planProcessId,
      station.id,
      text(station.name) || null,
      toNumber(station.sequence, 1),
      toNumber(station.standard_time_seconds, 0),
      toNumber(station.reference_actual_seconds, 0),
      Math.max(1, toNumber(station.parallel_capacity, 1)),
      String(station.measurement_mode || "PER_PCS").toUpperCase() === "BATCH"
        ? "BATCH"
        : "PER_PCS",
      toIntOrNull(station.batch_size),
      station.is_derived ? 1 : 0,
      toIntOrNull(station.derived_from_station_id),
      fallbackQty,
      nowIso(),
      nowIso(),
    ],
  );
}

async function insertPlanProcesses(
  planId,
  processList,
  targetQuantity,
  {
    effectiveTakt = 0,
    componentCount = 0,
    padCount = 0,
    topComponentCount = 0,
    bottomComponentCount = 0,
    topPadCount = 0,
    bottomPadCount = 0,
  } = {},
) {
  const layerCounts = {
    component_count: componentCount,
    pad_count: padCount,
    top_component_count: topComponentCount,
    bottom_component_count: bottomComponentCount,
    top_pad_count: topPadCount,
    bottom_pad_count: bottomPadCount,
  };
  for (let index = 0; index < (processList || []).length; index += 1) {
    const item = processList[index] || {};
    const resolved = await resolvePlanProcess(item);
    const processId = resolved.processId;
    if (!processId) continue;

    const master = await get(
      `SELECT * FROM production_processes WHERE id = ?`,
      [processId],
    );
    if (!master) throw new Error(`Không tìm thấy công đoạn id=${processId}`);

    const departmentId =
      resolved.departmentId ?? toIntOrNull(master.department_id);
    const plannedQuantity = Math.max(
      0,
      toNumber(item.planned_quantity, targetQuantity),
    );
    const manualManpower = toIntOrNull(item.manual_manpower);
    const actualTotal = toPositiveOrNull(item.actual_total_seconds_per_pcs);
    const job = await findJobItemByName(master.name);
    const explicitWorkType =
      item.work_type || (Number(item.use_machine) === 1 ? "MACHINE" : null);
    const workType = normalizeWorkType(explicitWorkType || job?.work_type);
    const useMachine = workType === "MACHINE" ? 1 : 0;
    const layerScope = normalizeLayerScope(
      item.layer_scope ?? job?.layer_scope,
      "SINGLE",
    );
    const throughputSeconds = await resolveThroughputSeconds(
      master.name,
      layerCounts,
      layerScope,
    );
    const standardTimeSeconds =
      throughputSeconds ?? Math.max(0, toNumber(item.standard_time_seconds, 0));

    const created = await run(
      `INSERT INTO production_plan_processes
       (plan_id, process_id, department_id, sequence, planned_quantity,
        manual_manpower, actual_total_seconds_per_pcs, notes,
        standard_time_seconds, use_machine, work_type, layer_scope, overtime_seconds,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        planId,
        processId,
        departmentId,
        toNumber(item.sequence, index + 1),
        plannedQuantity,
        manualManpower,
        actualTotal,
        text(item.notes),
        standardTimeSeconds,
        useMachine,
        workType,
        layerScope,
        Math.max(0, toNumber(item.overtime_seconds, 0)),
        nowIso(),
        nowIso(),
      ],
    );

    const planProcessId = created.lastID;
    let masterStations = await all(
      `SELECT * FROM production_stations
       WHERE process_id = ? AND is_active = 1
       ORDER BY sequence ASC, id ASC`,
      [processId],
    );

    const sourceStations = [];

    // Quy trình sử dụng máy: luôn chỉ có 1 trạm duy nhất.
    if (useMachine) {
      const stationName =
        text(item.name) || text(master.name) || "Công đoạn";
      let totalSeconds = standardTimeSeconds;
      let referenceSeconds = totalSeconds;

      if (masterStations.length && totalSeconds <= 0) {
        totalSeconds = masterStations.reduce(
          (sum, station) =>
            sum + Math.max(0, toNumber(station.standard_time_seconds, 0)),
          0,
        );
        referenceSeconds =
          masterStations.reduce(
            (sum, station) =>
              sum + Math.max(0, toNumber(station.reference_actual_seconds, 0)),
            0,
          ) || totalSeconds;
      }

      if (totalSeconds <= 0) {
        const estimate = await estimateProcessTime({
          processName: text(item.name) || master.name,
          departmentName: text(item.department_name),
        });
        totalSeconds = Math.max(0, Number(estimate.standard_seconds) || 0);
        referenceSeconds = Math.max(
          0,
          Number(estimate.reference_actual_seconds) || totalSeconds,
        );
      }

      if (totalSeconds > 0) {
        let baseStation = masterStations[0];
        if (!baseStation) {
          baseStation = await findOrCreateStation(processId, {
            name: stationName,
            sequence: 1,
            standard_time_seconds: totalSeconds,
            reference_actual_seconds: referenceSeconds,
          });
        }
        if (baseStation) {
          sourceStations.push({
            ...baseStation,
            name: stationName,
            sequence: 1,
            standard_time_seconds: totalSeconds,
            reference_actual_seconds: referenceSeconds,
            planned_quantity: plannedQuantity,
          });
        }
      }
    } else {
      // Công đoạn chưa có trạm master → tạo 1 trạm từ TG nhập tay, AI hoặc định mức mặc định
      if (!masterStations.length) {
        let seconds = standardTimeSeconds;
        let referenceSeconds = standardTimeSeconds;
        const stationName = text(item.name) || "Công đoạn";

        if (seconds <= 0) {
          const estimate = await estimateProcessTime({
            processName: text(item.name),
            departmentName: text(item.department_name),
          });
          seconds = Math.max(0, Number(estimate.standard_seconds) || 0);
          referenceSeconds = Math.max(
            0,
            Number(estimate.reference_actual_seconds) || seconds,
          );
        }

        if (seconds > 0) {
          const manualStation = await findOrCreateStation(processId, {
            name: stationName,
            sequence: 1,
            standard_time_seconds: seconds,
            reference_actual_seconds: referenceSeconds,
          });
          if (manualStation) masterStations = [manualStation];
        }
      }

      const requestedStations = Array.isArray(item.stations) ? item.stations : null;
      if (requestedStations && requestedStations.length) {
        for (const requested of requestedStations) {
          const stationId = toIntOrNull(requested.station_id ?? requested.id);
          const masterStation =
            masterStations.find((station) => station.id === stationId) ||
            (stationId
              ? await get(`SELECT * FROM production_stations WHERE id = ?`, [stationId])
              : null) ||
            (await findOrCreateStation(processId, requested));
          if (!masterStation) continue;
          // Nếu client gửi trạm ảo cũ, vẫn lấy TG từ trạm gốc
          // để tránh ghi đè dữ liệu gốc.
          const isDerived =
            toIntOrNull(requested.derived_from_station_id) != null ||
            Number(requested.is_derived) === 1;
          sourceStations.push({
            ...masterStation,
            sequence: requested.sequence ?? masterStation.sequence,
            standard_time_seconds: isDerived
              ? masterStation.standard_time_seconds
              : requested.standard_time_seconds ??
                masterStation.standard_time_seconds,
            reference_actual_seconds: isDerived
              ? masterStation.reference_actual_seconds
              : requested.reference_actual_seconds ??
                masterStation.reference_actual_seconds,
            parallel_capacity:
              requested.parallel_capacity ?? masterStation.parallel_capacity,
            measurement_mode:
              requested.measurement_mode ?? masterStation.measurement_mode,
            batch_size: requested.batch_size ?? masterStation.batch_size,
            planned_quantity: Math.max(
              0,
              toNumber(requested.planned_quantity, plannedQuantity),
            ),
          });
        }
      } else {
        for (const station of masterStations) {
          sourceStations.push({
            ...station,
            planned_quantity: plannedQuantity,
          });
        }
      }
    }

    // Ghi trạm ở mức master (1 dòng / trạm master).
    // Việc tách trạm theo Takt thực hiện động trong calculation engine
    // để đổi Target/thời gian là tự chia lại ngay.
    const finalStations =
      throughputSeconds != null
        ? scaleStationsToTotal(sourceStations, throughputSeconds)
        : sourceStations;
    let sequence = 1;
    for (const station of finalStations) {
      await insertPlanStation(
        planId,
        planProcessId,
        { ...station, sequence: sequence++ },
        station.planned_quantity ?? plannedQuantity,
      );
    }
  }
}

async function replacePlanProcesses(
  planId,
  processList,
  targetQuantity,
  options = {},
) {
  const oldStations = await all(
    `SELECT id, station_id FROM production_plan_stations WHERE plan_id = ?`,
    [planId],
  );
  const oldProcesses = await all(
    `SELECT id, process_id, sequence FROM production_plan_processes WHERE plan_id = ?`,
    [planId],
  );
  const oldActuals = await all(
    `SELECT id, plan_station_id FROM production_actuals WHERE plan_id = ?`,
    [planId],
  );
  const oldDowntimes = await all(
    `SELECT id, plan_station_id FROM production_downtime WHERE plan_id = ?`,
    [planId],
  );

  await run(`DELETE FROM production_plan_stations WHERE plan_id = ?`, [planId]);
  await run(`DELETE FROM production_plan_processes WHERE plan_id = ?`, [planId]);
  await insertPlanProcesses(planId, processList, targetQuantity, options);

  const newProcesses = await all(
    `SELECT id, process_id, sequence FROM production_plan_processes
     WHERE plan_id = ? ORDER BY sequence ASC, id ASC`,
    [planId],
  );
  const newProcessByKey = new Map();
  for (const process of newProcesses) {
    const key = `${process.process_id}:${process.sequence}`;
    if (!newProcessByKey.has(key)) {
      newProcessByKey.set(key, process.id);
    }
  }
  const newProcessByProcessId = new Map();
  for (const process of newProcesses) {
    if (!newProcessByProcessId.has(process.process_id)) {
      newProcessByProcessId.set(process.process_id, process.id);
    }
  }
  const planProcessIdMap = new Map();
  for (const process of oldProcesses) {
    const newId =
      newProcessByKey.get(`${process.process_id}:${process.sequence}`) ||
      newProcessByProcessId.get(process.process_id);
    if (newId) {
      planProcessIdMap.set(Number(process.id), Number(newId));
    }
  }

  await remapStoredAiStaffingRows(planId, planProcessIdMap);

  const newStations = await all(
    `SELECT id, station_id FROM production_plan_stations WHERE plan_id = ?`,
    [planId],
  );
  const oldStationByPlanStation = new Map(
    oldStations.map((station) => [station.id, station.station_id]),
  );
  const newPlanStationByStation = new Map(
    newStations.map((station) => [station.station_id, station.id]),
  );

  for (const actual of oldActuals) {
    const newId = newPlanStationByStation.get(
      oldStationByPlanStation.get(actual.plan_station_id),
    );
    if (newId) {
      await run(
        `UPDATE production_actuals SET plan_station_id = ? WHERE id = ?`,
        [newId, actual.id],
      );
    }
  }
  for (const downtime of oldDowntimes) {
    const newId = newPlanStationByStation.get(
      oldStationByPlanStation.get(downtime.plan_station_id),
    );
    if (newId) {
      await run(
        `UPDATE production_downtime SET plan_station_id = ? WHERE id = ?`,
        [newId, downtime.id],
      );
    }
  }

  return planProcessIdMap;
}

/**
 * Takt hiệu dụng = (Net / Target) × Hiệu suất.
 * Dùng để quyết định tách trạm và số người mỗi trạm.
 */
function effectiveTaktOf(netAvailable, targetQuantity, efficiencyPercent) {
  const net = Math.max(0, toNumber(netAvailable, 0));
  const target = Math.max(0, toNumber(targetQuantity, 0));
  const efficiency = Math.max(0, toNumber(efficiencyPercent, 100)) / 100;
  if (target <= 0 || net <= 0) return 0;
  return (net / target) * efficiency;
}

function validatePlanPayload(payload) {
  const target = toNumber(payload.target_quantity, 0);
  const gross = toNumber(payload.gross_available_seconds, 0);
  const efficiency = toNumber(payload.efficiency_percent, 100);
  if (target <= 0) return "Target sản xuất phải lớn hơn 0";
  if (gross <= 0) return "Thời gian khả dụng phải lớn hơn 0";
  if (efficiency <= 0) return "Hiệu suất công nhân phải lớn hơn 0";
  if (efficiency > 200) return "Hiệu suất công nhân không vượt quá 200%";
  return null;
}

// ====== Validation master data (phase 6) ======
const MAX_CODE_LENGTH = 40;
const MAX_NAME_LENGTH = 120;

function validateMasterFields(body, { label = "dữ liệu" } = {}) {
  const code = text(body.code).toUpperCase();
  const name = text(body.name);
  if (!code) return `Thiếu mã ${label}`;
  if (!name) return `Thiếu tên ${label}`;
  if (code.length > MAX_CODE_LENGTH) {
    return `Mã ${label} không vượt quá ${MAX_CODE_LENGTH} ký tự`;
  }
  if (name.length > MAX_NAME_LENGTH) {
    return `Tên ${label} không vượt quá ${MAX_NAME_LENGTH} ký tự`;
  }
  if (!/^[A-Z0-9\-_]+$/.test(code)) {
    return `Mã ${label} chỉ được gồm ký tự chữ in hoa, số, dấu - và _`;
  }
  return null;
}

async function ensureUniqueCode(table, code, excludeId = null) {
  const row = await get(
    `SELECT id FROM ${table} WHERE UPPER(code) = UPPER(?) LIMIT 1`,
    [code],
  );
  if (!row) return null;
  if (excludeId != null && Number(row.id) === Number(excludeId)) return null;
  return row.id;
}

module.exports = (io) => ({
  async listPlans(req, res) {
    try {
      const { date, status, order_id } = req.query || {};
      const where = [];
      const params = [];
      if (date) {
        where.push("p.production_date = ?");
        params.push(date);
      }
      if (status) {
        where.push("p.status = ?");
        params.push(status);
      }
      if (order_id) {
        where.push("p.order_id = ?");
        params.push(order_id);
      }
      const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const rows = await all(
        `SELECT p.*,
                (SELECT COUNT(*) FROM production_plan_processes pp WHERE pp.plan_id = p.id) AS process_count,
                (SELECT COUNT(*) FROM production_plan_stations ps WHERE ps.plan_id = p.id) AS station_count
         FROM production_plans p
         ${clause}
         ORDER BY p.production_date DESC, p.id DESC`,
        params,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async estimateProcess(req, res) {
    try {
      const body = req.body || {};
      const processName = text(body.process_name || body.name);
      if (!processName) {
        return res.status(400).json({ error: "Nhập tên công đoạn" });
      }
      const result = await estimateProcessTime({
        processName,
        departmentName: text(body.department_name),
      });
      res.json({
        process_name: processName,
        ...result,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async analyzeActuals(req, res) {
    try {
      const detail = await loadPlanDetail(req.params.id);
      if (!detail) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }

      const actuals = await all(
        `SELECT * FROM production_actuals WHERE plan_id = ? ORDER BY id ASC`,
        [req.params.id],
      );
      const actualSummary = summarizeActuals(actuals);
      const result = await analyzeActualStaffing({
        plan: detail.plan,
        calculation: calculatePlan(detail),
        actualSummary,
      });

      if (!result.ok) {
        return res.status(400).json({ error: result.error, ...result });
      }

      await saveAiStaffingProposal(
        Number(req.params.id),
        result,
        result.processes,
        usernameFrom(req),
      );
      res.json({ ...result, saved: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listOrders(req, res) {
    try {
      const rows = await all(
        `SELECT pd.id,
                pd.ProductDetail AS product_name,
                pd.QuantityProduct AS order_quantity,
                pd.QuantityDelivered AS delivered_quantity,
                pd.CustomerID AS customer_id,
                po.PONumber AS order_code,
                po.DateCreated AS date_created,
                po.DateDelivery AS delivery_date,
                c.CustomerName AS customer_name
         FROM ProductDetails pd
         LEFT JOIN PurchaseOrders po ON po.id = pd.POID
         LEFT JOIN Customers c ON c.id = pd.CustomerID
         WHERE COALESCE(pd.QuantityProduct, 0) > 0
         ORDER BY po.DateCreated DESC, pd.id DESC
         LIMIT 500`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getPlan(req, res) {
    try {
      const detail = await loadPlanDetail(req.params.id);
      if (!detail) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      const aiStaffing = await loadAiStaffingProposal(Number(req.params.id));
      res.json({
        ...detail,
        calculation: calculatePlan(detail),
        ai_staffing: aiStaffing,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addPlan(req, res) {
    try {
      const body = req.body || {};
      const error = validatePlanPayload(body);
      if (error) return res.status(400).json({ error });
      if (!text(body.customer_name)) {
        return res.status(400).json({ error: "Nhập tên khách hàng" });
      }
      if (!text(body.order_name)) {
        return res.status(400).json({ error: "Nhập tên đơn hàng" });
      }

      const username = usernameFrom(req);
      const productionDate =
        formatDateLocal(body.production_date) || formatDateLocal(new Date());
      let planCode = text(body.plan_code);
      if (!planCode) planCode = await generatePlanCode(productionDate);

      const existing = await get(
        `SELECT id FROM production_plans WHERE plan_code = ?`,
        [planCode],
      );
      if (existing) {
        return res.status(409).json({ error: "Mã kế hoạch đã tồn tại" });
      }

      const orderId = toIntOrNull(body.order_id);
      const order = await getOrderSnapshot(orderId);
      const targetQuantity = Math.max(0, toNumber(body.target_quantity, 0));
      const componentCount = Math.max(0, toNumber(body.component_count, 0));
      const padCount = Math.max(0, toNumber(body.pad_count, 0));
      const topComponentCount = Math.max(
        0,
        toNumber(body.top_component_count, componentCount),
      );
      const topPadCount = Math.max(
        0,
        toNumber(body.top_pad_count, padCount),
      );
      const bottomComponentCount = Math.max(
        0,
        toNumber(body.bottom_component_count, componentCount),
      );
      const bottomPadCount = Math.max(
        0,
        toNumber(body.bottom_pad_count, padCount),
      );
      const gross = Math.max(0, toNumber(body.gross_available_seconds, 0));
      const breakSeconds = Math.max(0, toNumber(body.break_seconds, 0));
      const nonProduction = Math.max(
        0,
        toNumber(body.planned_nonproduction_seconds, 0),
      );
      const netAvailable = Math.max(0, gross - breakSeconds - nonProduction);
      const efficiency = Math.max(0, toNumber(body.efficiency_percent, 100));
      const basisMode =
        String(body.basis_mode || "STANDARD").toUpperCase() === "ACTUAL"
          ? "ACTUAL"
          : "STANDARD";

      const now = nowIso();
      await run("BEGIN IMMEDIATE");
      let planId;
      try {
        const created = await run(
          `INSERT INTO production_plans
           (plan_code, order_id, order_code, product_name, customer_name,
            order_name, shift_name, order_quantity, component_count, pad_count,
            top_component_count, top_pad_count, bottom_component_count,
            bottom_pad_count, period_type, production_date, shift_id,
            target_quantity, basis_mode,
            gross_available_seconds, break_seconds, planned_nonproduction_seconds,
            net_available_seconds, efficiency_percent, status, feasibility_status,
            created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            planCode,
            orderId,
            text(body.order_code, order?.order_code || ""),
            text(body.product_name, order?.product_name || ""),
            text(body.customer_name, order?.customer_name || ""),
            text(body.order_name, order?.product_name || ""),
            text(body.shift_name),
            Math.max(0, toNumber(body.order_quantity, order?.order_quantity || 0)),
            componentCount,
            padCount,
            topComponentCount,
            topPadCount,
            bottomComponentCount,
            bottomPadCount,
            text(body.period_type, "DAY").toUpperCase() === "SHIFT" ? "SHIFT" : "DAY",
            productionDate,
            toIntOrNull(body.shift_id),
            targetQuantity,
            basisMode,
            gross,
            breakSeconds,
            nonProduction,
            netAvailable,
            efficiency,
            "Draft",
            "NO_DATA",
            username,
            now,
            now,
          ],
        );
        planId = created.lastID;

        await replacePlanDepartments(planId, body.departments);
        await insertPlanProcesses(planId, body.processes, targetQuantity, {
          effectiveTakt: effectiveTaktOf(netAvailable, targetQuantity, efficiency),
          componentCount,
          padCount,
          topComponentCount,
          bottomComponentCount,
          topPadCount,
          bottomPadCount,
        });
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }

      const result = await recalculateAndPersist(planId);
      await writeAudit("ProductionPlan", planId, "create", null, result.detail, username);
      io.emit("ProductionPlanningUpdate", { action: "create", id: planId });
      res.json({
        id: planId,
        plan_code: planCode,
        message: "Đã tạo kế hoạch sản xuất",
        ...result,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updatePlan(req, res) {
    try {
      const planId = Number(req.params.id);
      const before = await loadPlanDetail(planId);
      if (!before) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      if (
        ["PendingApproval", "Approved", "Running", "Completed", "Cancelled"].includes(
          before.plan.status,
        )
      ) {
        return res.status(400).json({ error: "Kế hoạch đã chốt, không thể sửa" });
      }

      const body = req.body || {};
      const merged = {
        ...before.plan,
        ...body,
      };
      const error = validatePlanPayload({
        target_quantity: merged.target_quantity,
        gross_available_seconds: merged.gross_available_seconds,
        efficiency_percent: merged.efficiency_percent,
      });
      if (error) return res.status(400).json({ error });

      const username = usernameFrom(req);
      const productionDate =
        formatDateLocal(merged.production_date) || before.plan.production_date;
      const targetQuantity = Math.max(0, toNumber(merged.target_quantity, 0));
      const componentCount = Math.max(0, toNumber(merged.component_count, 0));
      const padCount = Math.max(0, toNumber(merged.pad_count, 0));
      const legacyComponentChanged =
        body.component_count !== undefined &&
        Number(body.component_count) !== Number(before.plan.component_count);
      const legacyPadChanged =
        body.pad_count !== undefined &&
        Number(body.pad_count) !== Number(before.plan.pad_count);
      const topComponentChanged =
        body.top_component_count !== undefined &&
        Number(body.top_component_count) !==
          Number(before.plan.top_component_count);
      const topPadChanged =
        body.top_pad_count !== undefined &&
        Number(body.top_pad_count) !== Number(before.plan.top_pad_count);
      const bottomComponentChanged =
        body.bottom_component_count !== undefined &&
        Number(body.bottom_component_count) !==
          Number(before.plan.bottom_component_count);
      const bottomPadChanged =
        body.bottom_pad_count !== undefined &&
        Number(body.bottom_pad_count) !==
          Number(before.plan.bottom_pad_count);
      const topComponentCount = Math.max(
        0,
        toNumber(
          topComponentChanged
            ? body.top_component_count
            : legacyComponentChanged
              ? componentCount
              : merged.top_component_count ?? componentCount,
          componentCount,
        ),
      );
      const topPadCount = Math.max(
        0,
        toNumber(
          topPadChanged
            ? body.top_pad_count
            : legacyPadChanged
              ? padCount
              : merged.top_pad_count ?? padCount,
          padCount,
        ),
      );
      const bottomComponentCount = Math.max(
        0,
        toNumber(
          bottomComponentChanged
            ? body.bottom_component_count
            : legacyComponentChanged
              ? componentCount
              : merged.bottom_component_count ?? componentCount,
          componentCount,
        ),
      );
      const bottomPadCount = Math.max(
        0,
        toNumber(
          bottomPadChanged
            ? body.bottom_pad_count
            : legacyPadChanged
              ? padCount
              : merged.bottom_pad_count ?? padCount,
          padCount,
        ),
      );
      const orderId = toIntOrNull(merged.order_id);
      const order = await getOrderSnapshot(orderId);
      const gross = Math.max(0, toNumber(merged.gross_available_seconds, 0));
      const breakSeconds = Math.max(0, toNumber(merged.break_seconds, 0));
      const nonProduction = Math.max(
        0,
        toNumber(merged.planned_nonproduction_seconds, 0),
      );
      const netAvailable = Math.max(0, gross - breakSeconds - nonProduction);
      const efficiency = Math.max(0, toNumber(merged.efficiency_percent, 100));
      const previousNet = Math.max(
        0,
        toNumber(before.plan.net_available_seconds, 0) ||
          toNumber(before.plan.gross_available_seconds, 0) -
            toNumber(before.plan.break_seconds, 0) -
            toNumber(before.plan.planned_nonproduction_seconds, 0),
      );
      const aiInputsChanged =
        targetQuantity !== toNumber(before.plan.target_quantity, 0) ||
        Math.abs(netAvailable - previousNet) > 0.01 ||
        Math.abs(efficiency - toNumber(before.plan.efficiency_percent, 100)) >
          0.01;
      const basisMode =
        String(merged.basis_mode || "STANDARD").toUpperCase() === "ACTUAL"
          ? "ACTUAL"
          : "STANDARD";

      await run("BEGIN IMMEDIATE");
      try {
        await run(
           `UPDATE production_plans
            SET order_id = ?, order_code = ?, product_name = ?,
                customer_name = ?, order_name = ?, shift_name = ?, order_quantity = ?,
                component_count = ?, pad_count = ?,
                top_component_count = ?, top_pad_count = ?,
                bottom_component_count = ?, bottom_pad_count = ?,
                period_type = ?, production_date = ?, shift_id = ?, target_quantity = ?,
                basis_mode = ?, gross_available_seconds = ?, break_seconds = ?,
                planned_nonproduction_seconds = ?, net_available_seconds = ?,
                efficiency_percent = ?, updated_at = ?
            WHERE id = ?`,
          [
            orderId,
            text(merged.order_code, order?.order_code || before.plan.order_code || ""),
            text(merged.product_name, order?.product_name || before.plan.product_name || ""),
            text(merged.customer_name) || before.plan.customer_name || "",
            text(merged.order_name) ||
              before.plan.order_name ||
              before.plan.product_name ||
              "",
            text(merged.shift_name) || before.plan.shift_name || "",
            Math.max(
              0,
              toNumber(
                merged.order_quantity,
                order?.order_quantity || before.plan.order_quantity || 0,
              ),
            ),
            componentCount,
            padCount,
            topComponentCount,
            topPadCount,
            bottomComponentCount,
            bottomPadCount,
            String(merged.period_type || "DAY").toUpperCase() === "SHIFT"
              ? "SHIFT"
              : "DAY",
            productionDate,
            toIntOrNull(merged.shift_id),
            targetQuantity,
            basisMode,
            gross,
            breakSeconds,
            nonProduction,
            netAvailable,
            efficiency,
            nowIso(),
            planId,
          ],
        );

        if (
          aiInputsChanged &&
          !(body.ai_staffing && typeof body.ai_staffing === "object")
        ) {
          await run(
            `DELETE FROM production_plan_ai_staffing WHERE plan_id = ?`,
            [planId],
          );
        }

        let planProcessIdMap = new Map();
        if (Array.isArray(body.departments)) {
          await replacePlanDepartments(planId, body.departments);
        }
        if (Array.isArray(body.processes)) {
          planProcessIdMap = await replacePlanProcesses(
            planId,
            body.processes,
            targetQuantity,
            {
              effectiveTakt: effectiveTaktOf(
                netAvailable,
                targetQuantity,
                efficiency,
              ),
              componentCount,
              padCount,
              topComponentCount,
              bottomComponentCount,
              topPadCount,
              bottomPadCount,
            },
          );
        }
        if (body.ai_staffing && typeof body.ai_staffing === "object") {
          const existingAi = await loadAiStaffingProposal(planId);
          const savedAnalysis =
            body.ai_staffing.analysis &&
            typeof body.ai_staffing.analysis === "object"
              ? body.ai_staffing.analysis
              : existingAi;
          const savedRows = Array.isArray(body.ai_staffing.rows)
            ? body.ai_staffing.rows
            : Array.isArray(savedAnalysis?.processes)
              ? savedAnalysis.processes
              : [];
          const remappedRows = remapAiStaffingRows(savedRows, planProcessIdMap);
          const remappedAnalysis = savedAnalysis
            ? { ...savedAnalysis, processes: remappedRows }
            : null;
          await saveAiStaffingProposal(
            planId,
            remappedAnalysis,
            remappedRows,
            username,
          );
        }
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }

      const result = await recalculateAndPersist(planId);
      if (result?.detail) {
        result.detail.ai_staffing = await loadAiStaffingProposal(planId);
      }
      await writeAudit("ProductionPlan", planId, "update", before, result.detail, username);
      io.emit("ProductionPlanningUpdate", { action: "update", id: planId });
      res.json({ message: "Đã cập nhật kế hoạch sản xuất", ...result });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async submitPlan(req, res) {
    try {
      const planId = Number(req.params.id);
      const detail = await loadPlanDetail(planId);
      if (!detail) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      if (detail.plan.status !== "Draft") {
        return res.status(400).json({ error: "Chỉ gửi duyệt kế hoạch nháp" });
      }

      const result = await recalculateAndPersist(planId);
      if (!result.processes.length) {
        return res.status(400).json({ error: "Kế hoạch chưa có công đoạn" });
      }

      const username = usernameFrom(req);
      const now = nowIso();
      const version = await get(
        `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
         FROM production_plan_versions WHERE plan_id = ?`,
        [planId],
      );
      const versionId = await run(
        `INSERT INTO production_plan_versions
         (plan_id, version_number, snapshot_json, change_summary, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          planId,
          Number(version?.next_version || 1),
          JSON.stringify(result.detail),
          "Gửi duyệt kế hoạch",
          username,
          now,
        ],
      );

      await run(
        `UPDATE production_plans
         SET status = 'PendingApproval', updated_at = ?
         WHERE id = ?`,
        [now, planId],
      );
      await run(
        `INSERT INTO production_plan_approvals
         (plan_id, version_id, action, comment, actor_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          planId,
          versionId.lastID,
          "SUBMIT",
          text(req.body?.comment),
          username,
          now,
        ],
      );

      const after = await loadPlanDetail(planId);
      after.ai_staffing = await loadAiStaffingProposal(planId);
      await writeAudit(
        "ProductionPlan",
        planId,
        "submit",
        detail,
        after,
        username,
      );
      io.emit("ProductionPlanningUpdate", { action: "submit", id: planId });
      res.json({ message: "Đã gửi duyệt kế hoạch sản xuất", detail: after });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deletePlan(req, res) {
    try {
      const planId = Number(req.params.id);
      const before = await loadPlanDetail(planId);
      if (!before) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      if (
        ["PendingApproval", "Approved", "Running", "Completed"].includes(
          before.plan.status,
        )
      ) {
        return res.status(400).json({ error: "Kế hoạch đã chốt, không thể xoá" });
      }
      await run(`DELETE FROM production_plans WHERE id = ?`, [planId]);
      await writeAudit(
        "ProductionPlan",
        planId,
        "delete",
        before,
        null,
        usernameFrom(req),
      );
      io.emit("ProductionPlanningUpdate", { action: "delete", id: planId });
      res.json({ message: "Đã xoá kế hoạch sản xuất" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async calculatePlan(req, res) {
    try {
      const planId = Number(req.params.id);
      const detail = await loadPlanDetail(planId);
      if (!detail) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      const result = await recalculateAndPersist(planId);
      io.emit("ProductionPlanningUpdate", { action: "calculate", id: planId });
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listJobItems(req, res) {
    try {
      const rows = await all(
        `SELECT j.*, d.name AS department_name,
                (SELECT COUNT(*) FROM production_employee_jobs ej
                 WHERE ej.job_id = j.id) AS employee_count
         FROM production_job_items j
         LEFT JOIN production_departments d ON d.id = j.department_id
         ORDER BY j.name ASC, j.id ASC`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addJobItem(req, res) {
    try {
      const body = req.body || {};
      const invalid = validateMasterFields(body, { label: "nghiệp vụ" });
      if (invalid) return res.status(400).json({ error: invalid });
      const throughputError = validateThroughputFields(body);
      if (throughputError) {
        return res.status(400).json({ error: throughputError });
      }
      const workTypeError = validateWorkType(body.work_type);
      if (workTypeError) {
        return res.status(400).json({ error: workTypeError });
      }
      const validation = validateLayerScope(body.layer_scope);
      if (validation) return res.status(400).json({ error: validation });
      const throughput = normalizeThroughputFields(body);
      const workType = normalizeWorkType(body.work_type, "MANUAL");
      const layerScope = normalizeLayerScope(body.layer_scope);
      const code = text(body.code).toUpperCase();
      if (await ensureUniqueCode("production_job_items", code)) {
        return res.status(409).json({ error: "Mã nghiệp vụ đã tồn tại" });
      }
      const departmentId = toIntOrNull(body.department_id);
      if (departmentId) {
        const department = await get(
          `SELECT id FROM production_departments WHERE id = ?`,
          [departmentId],
        );
        if (!department) {
          return res.status(400).json({ error: "Phòng ban không tồn tại" });
        }
      }
      const created = await run(
         `INSERT INTO production_job_items
          (code, name, keywords, description, department_id, group_name,
           time_unit, quantity_type, quantity_per_unit, work_type, layer_scope, is_active,
           created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          text(body.name),
          text(body.keywords),
          text(body.description),
          departmentId,
          text(body.group_name),
          throughput.time_unit,
          throughput.quantity_type,
          throughput.quantity_per_unit,
          workType,
          layerScope,
          toNumber(body.is_active, 1) ? 1 : 0,
          nowIso(),
          nowIso(),
        ],
      );
      res.json({ id: created.lastID, message: "Đã thêm nghiệp vụ" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateJobItem(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(
        `SELECT * FROM production_job_items WHERE id = ?`,
        [id],
      );
      if (!before) {
        return res.status(404).json({ error: "Không tìm thấy nghiệp vụ" });
      }
      const body = req.body || {};
      const invalid = validateMasterFields(
        { code: body.code ?? before.code, name: body.name ?? before.name },
        { label: "nghiệp vụ" },
      );
      if (invalid) return res.status(400).json({ error: invalid });
      const throughputError = validateThroughputFields(body);
      if (throughputError) {
        return res.status(400).json({ error: throughputError });
      }
      const workTypeError = validateWorkType(body.work_type);
      if (workTypeError) {
        return res.status(400).json({ error: workTypeError });
      }
      const layerScopeError = validateLayerScope(body.layer_scope);
      if (layerScopeError) {
        return res.status(400).json({ error: layerScopeError });
      }
      const throughput = normalizeThroughputFields(body, before);
      const workType = normalizeWorkType(body.work_type, before.work_type);
      const layerScope = normalizeLayerScope(
        body.layer_scope !== undefined ? body.layer_scope : before.layer_scope,
        before.layer_scope
      );
      const code = text(body.code, before.code).toUpperCase();
      if (await ensureUniqueCode("production_job_items", code, id)) {
        return res.status(409).json({ error: "Mã nghiệp vụ đã tồn tại" });
      }
      const departmentId =
        body.department_id !== undefined
          ? toIntOrNull(body.department_id)
          : toIntOrNull(before.department_id);
      if (departmentId) {
        const department = await get(
          `SELECT id FROM production_departments WHERE id = ?`,
          [departmentId],
        );
        if (!department) {
          return res.status(400).json({ error: "Phòng ban không tồn tại" });
        }
      }
      await run(
        `UPDATE production_job_items
         SET code = ?, name = ?, keywords = ?, description = ?,
             department_id = ?, group_name = ?, time_unit = ?, quantity_type = ?,
             quantity_per_unit = ?, work_type = ?, layer_scope = ?, is_active = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          code,
          text(body.name, before.name),
          text(body.keywords, before.keywords),
          text(body.description, before.description),
          departmentId,
          text(body.group_name, before.group_name),
          throughput.time_unit,
          throughput.quantity_type,
          throughput.quantity_per_unit,
          workType,
          layerScope,
          toNumber(body.is_active, before.is_active) ? 1 : 0,
          nowIso(),
          id,
        ],
      );
      res.json({ message: "Đã cập nhật nghiệp vụ" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteJobItem(req, res) {
    try {
      const id = Number(req.params.id);
      const used = await get(
        `SELECT COUNT(*) AS total FROM production_employee_jobs WHERE job_id = ?`,
        [id],
      );
      if (Number(used?.total || 0) > 0) {
        return res
          .status(400)
          .json({ error: "Nghiệp vụ đang được nhân sự sử dụng" });
      }
      const templateUsed = await get(
        `SELECT COUNT(*) AS total FROM production_process_template_items WHERE job_item_id = ?`,
        [id],
      );
      if (Number(templateUsed?.total || 0) > 0) {
        return res
          .status(400)
          .json({ error: "Nghiệp vụ đang được quy trình chuẩn sử dụng" });
      }
      await run(`DELETE FROM production_job_items WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá nghiệp vụ" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listProcessTemplates(req, res) {
    try {
      const templates = await all(
        `SELECT * FROM production_process_templates
         ORDER BY name ASC, id ASC`,
      );
      const result = [];
      for (const template of templates) {
        const detail = await loadProcessTemplate(template.id);
        result.push({
          ...detail,
          item_count: (detail?.items || []).length,
        });
      }
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getProcessTemplate(req, res) {
    try {
      const detail = await loadProcessTemplate(Number(req.params.id));
      if (!detail) {
        return res.status(404).json({ error: "Không tìm thấy quy trình chuẩn" });
      }
      res.json(detail);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addProcessTemplate(req, res) {
    try {
      const body = req.body || {};
      const invalid = validateMasterFields(body, { label: "quy trình chuẩn" });
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code).toUpperCase();
      if (await ensureUniqueCode("production_process_templates", code)) {
        return res.status(409).json({ error: "Mã quy trình chuẩn đã tồn tại" });
      }
      const items = normalizeProcessTemplateItems(body.items);
      const itemError = await validateProcessTemplateItems(items);
      if (itemError) return res.status(400).json({ error: itemError });

      await run("BEGIN IMMEDIATE");
      try {
        const created = await run(
          `INSERT INTO production_process_templates
           (code, name, description, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            code,
            text(body.name),
            text(body.description),
            toNumber(body.is_active, 1) ? 1 : 0,
            nowIso(),
            nowIso(),
          ],
        );
        for (const item of items) {
          const job = await get(
            `SELECT * FROM production_job_items WHERE id = ?`,
            [item.jobItemId],
          );
          await run(
            `INSERT INTO production_process_template_items
             (template_id, job_item_id, job_name_snapshot,
              department_id_snapshot, work_type_snapshot,
              sequence, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              created.lastID,
              item.jobItemId,
              job?.name || "",
              toIntOrNull(job?.department_id),
              text(job?.work_type, "MANUAL"),
              item.sequence,
              nowIso(),
              nowIso(),
            ],
          );
        }
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
      res.json({ message: "Đã thêm quy trình chuẩn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateProcessTemplate(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(
        `SELECT * FROM production_process_templates WHERE id = ?`,
        [id],
      );
      if (!before) {
        return res.status(404).json({ error: "Không tìm thấy quy trình chuẩn" });
      }
      const body = req.body || {};
      const invalid = validateMasterFields(
        {
          code: body.code ?? before.code,
          name: body.name ?? before.name,
        },
        { label: "quy trình chuẩn" },
      );
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code, before.code).toUpperCase();
      if (await ensureUniqueCode("production_process_templates", code, id)) {
        return res.status(409).json({ error: "Mã quy trình chuẩn đã tồn tại" });
      }
      const items = normalizeProcessTemplateItems(body.items);
      const itemError = await validateProcessTemplateItems(items);
      if (itemError) return res.status(400).json({ error: itemError });

      await run("BEGIN IMMEDIATE");
      try {
        await run(
          `UPDATE production_process_templates
           SET code = ?, name = ?, description = ?, is_active = ?,
               updated_at = ?
           WHERE id = ?`,
          [
            code,
            text(body.name, before.name),
            text(body.description, before.description),
            toNumber(body.is_active, before.is_active) ? 1 : 0,
            nowIso(),
            id,
          ],
        );
        await run(
          `DELETE FROM production_process_template_items WHERE template_id = ?`,
          [id],
        );
        for (const item of items) {
          const job = await get(
            `SELECT * FROM production_job_items WHERE id = ?`,
            [item.jobItemId],
          );
          await run(
            `INSERT INTO production_process_template_items
             (template_id, job_item_id, job_name_snapshot,
              department_id_snapshot, work_type_snapshot,
              sequence, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              item.jobItemId,
              job?.name || "",
              toIntOrNull(job?.department_id),
              text(job?.work_type, "MANUAL"),
              item.sequence,
              nowIso(),
              nowIso(),
            ],
          );
        }
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
      res.json({ message: "Đã cập nhật quy trình chuẩn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteProcessTemplate(req, res) {
    try {
      const id = Number(req.params.id);
      await run(`DELETE FROM production_process_templates WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá quy trình chuẩn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listEmployees(req, res) {
    try {
      const rows = await all(
        `SELECT e.*, d.name AS department_name
         FROM production_employees e
         LEFT JOIN production_departments d ON d.id = e.department_id
         ORDER BY e.code ASC, e.id ASC`,
      );
      const links = await all(
        `SELECT ej.employee_id, j.id, j.code, j.name
         FROM production_employee_jobs ej
         JOIN production_job_items j ON j.id = ej.job_id
         ORDER BY j.name ASC`,
      );
      const jobsByEmployee = new Map();
      for (const link of links) {
        if (!jobsByEmployee.has(link.employee_id)) {
          jobsByEmployee.set(link.employee_id, []);
        }
        jobsByEmployee.get(link.employee_id).push({
          id: link.id,
          code: link.code,
          name: link.name,
        });
      }
      res.json(
        rows.map((row) => ({
          ...row,
          jobs: jobsByEmployee.get(row.id) || [],
        })),
      );
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addEmployee(req, res) {
    try {
      const body = req.body || {};
      const invalid = validateMasterFields(body, { label: "nhân sự" });
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code).toUpperCase();
      if (await ensureUniqueCode("production_employees", code)) {
        return res.status(409).json({ error: "Mã nhân sự đã tồn tại" });
      }
      const departmentId = toIntOrNull(body.department_id);
      if (!departmentId) {
        return res.status(400).json({ error: "Chọn phòng ban cho nhân sự" });
      }
      const department = await get(
        `SELECT id FROM production_departments WHERE id = ?`,
        [departmentId],
      );
      if (!department) {
        return res.status(400).json({ error: "Phòng ban không tồn tại" });
      }

      await run("BEGIN IMMEDIATE");
      try {
        const created = await run(
          `INSERT INTO production_employees
           (code, name, department_id, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            code,
            text(body.name),
            departmentId,
            toNumber(body.is_active, 1) ? 1 : 0,
            nowIso(),
            nowIso(),
          ],
        );
        const employeeId = created.lastID;
        for (const jobId of Array.isArray(body.job_ids) ? body.job_ids : []) {
          const id = toIntOrNull(jobId);
          if (!id) continue;
          await run(
            `INSERT OR IGNORE INTO production_employee_jobs
             (employee_id, job_id) VALUES (?, ?)`,
            [employeeId, id],
          );
        }
        await run("COMMIT");
        res.json({ id: employeeId, message: "Đã thêm nhân sự" });
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateEmployee(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(
        `SELECT * FROM production_employees WHERE id = ?`,
        [id],
      );
      if (!before) {
        return res.status(404).json({ error: "Không tìm thấy nhân sự" });
      }
      const body = req.body || {};
      const invalid = validateMasterFields(
        { code: body.code ?? before.code, name: body.name ?? before.name },
        { label: "nhân sự" },
      );
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code, before.code).toUpperCase();
      if (code !== before.code) {
        const used = await get(
          `SELECT
             (SELECT COUNT(*) FROM production_plan_allocations
              WHERE employee_id = ? OR employee_master_id = ?) AS allocation_count,
             (SELECT COUNT(*) FROM production_actuals WHERE employee_id = ?) AS actual_count`,
          [before.code, id, before.code],
        );
        if (
          Number(used?.allocation_count || 0) > 0 ||
          Number(used?.actual_count || 0) > 0
        ) {
          return res.status(400).json({
            error: "Mã nhân sự đã có dữ liệu, không thể thay đổi",
          });
        }
      }
      if (await ensureUniqueCode("production_employees", code, id)) {
        return res.status(409).json({ error: "Mã nhân sự đã tồn tại" });
      }
      const departmentId =
        body.department_id === undefined
          ? before.department_id
          : toIntOrNull(body.department_id);
      if (!departmentId) {
        return res.status(400).json({ error: "Chọn phòng ban cho nhân sự" });
      }

      await run("BEGIN IMMEDIATE");
      try {
        await run(
          `UPDATE production_employees
           SET code = ?, name = ?, department_id = ?, is_active = ?,
               updated_at = ?
           WHERE id = ?`,
          [
            code,
            text(body.name, before.name),
            departmentId,
            toNumber(body.is_active, before.is_active) ? 1 : 0,
            nowIso(),
            id,
          ],
        );
        await run(
          `DELETE FROM production_employee_jobs WHERE employee_id = ?`,
          [id],
        );
        for (const jobId of Array.isArray(body.job_ids) ? body.job_ids : []) {
          const job = toIntOrNull(jobId);
          if (!job) continue;
          await run(
            `INSERT OR IGNORE INTO production_employee_jobs
             (employee_id, job_id) VALUES (?, ?)`,
            [id, job],
          );
        }
        await run("COMMIT");
        res.json({ message: "Đã cập nhật nhân sự" });
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteEmployee(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(
        `SELECT * FROM production_employees WHERE id = ?`,
        [id],
      );
      if (!before) {
        return res.status(404).json({ error: "Không tìm thấy nhân sự" });
      }
      const used = await get(
        `SELECT
           (SELECT COUNT(*) FROM production_plan_allocations
            WHERE employee_id = ? OR employee_master_id = ?) AS allocation_count,
           (SELECT COUNT(*) FROM production_actuals WHERE employee_id = ?) AS actual_count`,
        [before.code, id, before.code],
      );
      if (
        Number(used?.allocation_count || 0) > 0 ||
        Number(used?.actual_count || 0) > 0
      ) {
        await run(
          `UPDATE production_employees SET is_active = 0, updated_at = ?
           WHERE id = ?`,
          [nowIso(), id],
        );
        return res.json({
          message: "Nhân sự đã có dữ liệu, đã chuyển sang trạng thái Tắt",
          disabled: true,
        });
      }
      await run(`DELETE FROM production_employees WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá nhân sự" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listDepartments(req, res) {
    try {
      const rows = await all(
        `SELECT d.*,
                (SELECT COUNT(*) FROM production_processes p WHERE p.department_id = d.id) AS process_count
         FROM production_departments d
         ORDER BY d.name ASC, d.id ASC`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addDepartment(req, res) {
    try {
      const body = req.body || {};
      const invalid = validateMasterFields(body, { label: "phòng ban" });
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code).toUpperCase();
      const name = text(body.name);
      if (await ensureUniqueCode("production_departments", code)) {
        return res.status(409).json({ error: "Mã phòng ban đã tồn tại" });
      }
      const created = await run(
        `INSERT INTO production_departments
         (code, name, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [code, name, toNumber(body.is_active, 1) ? 1 : 0, nowIso(), nowIso()],
      );
      res.json({ id: created.lastID, message: "Đã thêm phòng ban" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateDepartment(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(`SELECT * FROM production_departments WHERE id = ?`, [id]);
      if (!before) return res.status(404).json({ error: "Không tìm thấy phòng ban" });
      const body = req.body || {};
      const invalid = validateMasterFields(
        { code: body.code ?? before.code, name: body.name ?? before.name },
        { label: "phòng ban" },
      );
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code, before.code).toUpperCase();
      if (await ensureUniqueCode("production_departments", code, id)) {
        return res.status(409).json({ error: "Mã phòng ban đã tồn tại" });
      }
      await run(
        `UPDATE production_departments
         SET code = ?, name = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          code,
          text(body.name, before.name),
          toNumber(body.is_active, before.is_active) ? 1 : 0,
          nowIso(),
          id,
        ],
      );
      res.json({ message: "Đã cập nhật phòng ban" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteDepartment(req, res) {
    try {
      const id = Number(req.params.id);
      const used = await get(
        `SELECT COUNT(*) AS total FROM production_processes WHERE department_id = ?`,
        [id],
      );
      if (Number(used?.total || 0) > 0) {
        return res.status(400).json({ error: "Phòng ban đang được công đoạn sử dụng" });
      }
      await run(`DELETE FROM production_departments WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá phòng ban" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listProcesses(req, res) {
    try {
      const rows = await all(
        `SELECT p.*,
                d.code AS department_code,
                d.name AS department_name,
                (SELECT COUNT(*) FROM production_stations s WHERE s.process_id = p.id) AS station_count
         FROM production_processes p
         LEFT JOIN production_departments d ON d.id = p.department_id
         ORDER BY p.name ASC, p.id ASC`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addProcess(req, res) {
    try {
      const body = req.body || {};
      const invalid = validateMasterFields(body, { label: "công đoạn" });
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code).toUpperCase();
      const name = text(body.name);
      if (await ensureUniqueCode("production_processes", code)) {
        return res.status(409).json({ error: "Mã công đoạn đã tồn tại" });
      }
      const created = await run(
        `INSERT INTO production_processes
         (code, name, description, department_id, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          name,
          text(body.description),
          toIntOrNull(body.department_id),
          toNumber(body.is_active, 1) ? 1 : 0,
          nowIso(),
          nowIso(),
        ],
      );
      res.json({ id: created.lastID, message: "Đã thêm công đoạn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateProcess(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(`SELECT * FROM production_processes WHERE id = ?`, [id]);
      if (!before) return res.status(404).json({ error: "Không tìm thấy công đoạn" });
      const body = req.body || {};
      const invalid = validateMasterFields(
        { code: body.code ?? before.code, name: body.name ?? before.name },
        { label: "công đoạn" },
      );
      if (invalid) return res.status(400).json({ error: invalid });
      const code = text(body.code, before.code).toUpperCase();
      if (await ensureUniqueCode("production_processes", code, id)) {
        return res.status(409).json({ error: "Mã công đoạn đã tồn tại" });
      }
      await run(
        `UPDATE production_processes
         SET code = ?, name = ?, description = ?, department_id = ?,
             is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          code,
          text(body.name, before.name),
          text(body.description, before.description),
          body.department_id === undefined
            ? before.department_id
            : toIntOrNull(body.department_id),
          toNumber(body.is_active, before.is_active) ? 1 : 0,
          nowIso(),
          id,
        ],
      );
      res.json({ message: "Đã cập nhật công đoạn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteProcess(req, res) {
    try {
      const id = Number(req.params.id);
      const used = await get(
        `SELECT COUNT(*) AS total FROM production_plan_processes WHERE process_id = ?`,
        [id],
      );
      if (Number(used?.total || 0) > 0) {
        return res.status(400).json({ error: "Công đoạn đang được kế hoạch sử dụng" });
      }
      await run(`DELETE FROM production_processes WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá công đoạn" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listStations(req, res) {
    try {
      const processId = Number(req.params.id);
      const rows = await all(
        `SELECT s.*, p.name AS process_name
         FROM production_stations s
         LEFT JOIN production_processes p ON p.id = s.process_id
         WHERE s.process_id = ?
         ORDER BY s.sequence ASC, s.id ASC`,
        [processId],
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addStation(req, res) {
    try {
      const processId = Number(req.params.id);
      const process = await get(`SELECT id FROM production_processes WHERE id = ?`, [
        processId,
      ]);
      if (!process) return res.status(404).json({ error: "Không tìm thấy công đoạn" });
      const body = req.body || {};
      const code = text(body.code).toUpperCase();
      const name = text(body.name);
      if (!code || !name) {
        return res.status(400).json({ error: "Thiếu mã hoặc tên trạm" });
      }
      if (code.length > MAX_CODE_LENGTH) {
        return res
          .status(400)
          .json({ error: `Mã trạm không vượt quá ${MAX_CODE_LENGTH} ký tự` });
      }
      if (name.length > MAX_NAME_LENGTH) {
        return res
          .status(400)
          .json({ error: `Tên trạm không vượt quá ${MAX_NAME_LENGTH} ký tự` });
      }
      const duplicate = await get(
        `SELECT id FROM production_stations
         WHERE process_id = ? AND UPPER(code) = UPPER(?) LIMIT 1`,
        [processId, code],
      );
      if (duplicate) {
        return res.status(409).json({ error: "Mã trạm đã tồn tại trong công đoạn" });
      }
      const created = await run(
        `INSERT INTO production_stations
         (process_id, code, name, sequence, standard_time_seconds,
          reference_actual_seconds, manual_time_seconds, machine_time_seconds,
          setup_time_seconds, batch_size, measurement_mode, machine_id,
          parallel_capacity, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          processId,
          code,
          name,
          toNumber(body.sequence, 1),
          Math.max(0, toNumber(body.standard_time_seconds, 0)),
          Math.max(0, toNumber(body.reference_actual_seconds, 0)),
          Math.max(0, toNumber(body.manual_time_seconds, 0)),
          Math.max(0, toNumber(body.machine_time_seconds, 0)),
          Math.max(0, toNumber(body.setup_time_seconds, 0)),
          toIntOrNull(body.batch_size),
          String(body.measurement_mode || "PER_PCS").toUpperCase() === "BATCH"
            ? "BATCH"
            : "PER_PCS",
          toIntOrNull(body.machine_id),
          Math.max(1, toNumber(body.parallel_capacity, 1)),
          toNumber(body.is_active, 1) ? 1 : 0,
          nowIso(),
          nowIso(),
        ],
      );
      res.json({ id: created.lastID, message: "Đã thêm trạm" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateStation(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(`SELECT * FROM production_stations WHERE id = ?`, [id]);
      if (!before) return res.status(404).json({ error: "Không tìm thấy trạm" });
      const body = req.body || {};
      await run(
        `UPDATE production_stations
         SET code = ?, name = ?, sequence = ?, standard_time_seconds = ?,
             reference_actual_seconds = ?, manual_time_seconds = ?,
             machine_time_seconds = ?, setup_time_seconds = ?, batch_size = ?,
             measurement_mode = ?, machine_id = ?, parallel_capacity = ?,
             is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          text(body.code, before.code).toUpperCase(),
          text(body.name, before.name),
          toNumber(body.sequence, before.sequence),
          Math.max(0, toNumber(body.standard_time_seconds, before.standard_time_seconds)),
          Math.max(
            0,
            toNumber(
              body.reference_actual_seconds,
              before.reference_actual_seconds,
            ),
          ),
          Math.max(0, toNumber(body.manual_time_seconds, before.manual_time_seconds)),
          Math.max(
            0,
            toNumber(body.machine_time_seconds, before.machine_time_seconds),
          ),
          Math.max(0, toNumber(body.setup_time_seconds, before.setup_time_seconds)),
          body.batch_size === undefined
            ? before.batch_size
            : toIntOrNull(body.batch_size),
          String(body.measurement_mode || before.measurement_mode).toUpperCase() ===
          "BATCH"
            ? "BATCH"
            : "PER_PCS",
          body.machine_id === undefined
            ? before.machine_id
            : toIntOrNull(body.machine_id),
          Math.max(
            1,
            toNumber(body.parallel_capacity, before.parallel_capacity || 1),
          ),
          toNumber(body.is_active, before.is_active) ? 1 : 0,
          nowIso(),
          id,
        ],
      );
      res.json({ message: "Đã cập nhật trạm" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteStation(req, res) {
    try {
      const id = Number(req.params.id);
      const used = await get(
        `SELECT COUNT(*) AS total FROM production_plan_stations WHERE station_id = ?`,
        [id],
      );
      if (Number(used?.total || 0) > 0) {
        return res.status(400).json({ error: "Trạm đang được kế hoạch sử dụng" });
      }
      await run(`DELETE FROM production_stations WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá trạm" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
});
