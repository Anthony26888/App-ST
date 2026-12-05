const db = require("../../database.js");
const { getCaller } = require("../../middleware/auth.js");
const {
  calculatePlan,
  summarizeActuals,
  summarizeDowntime,
} = require("../../services/ProductionPlanning/calculation.service.js");
const {
  previewEmployeeMapping: buildEmployeeMappingPreview,
  validateAssignmentRows,
} = require("../../services/ProductionPlanning/employeeMapping.service.js");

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

const text = (value, fallback = "") =>
  value == null ? fallback : String(value).trim();

const usernameFrom = (req) =>
  text(getCaller(req)?.username || req.headers["x-username"]);

// ====== Approval workflow ======
// Draft -> PendingApproval (submit)
// PendingApproval -> Approved (approve) | Rejected (reject)
// Approved -> Running (start) -> Completed (complete)
// Mọi trạng thái sau Draft -> Draft (reopen) để chỉnh sửa lại
const APPROVAL_TRANSITIONS = {
  APPROVE: { from: ["PendingApproval"], to: "Approved" },
  REJECT: { from: ["PendingApproval"], to: "Rejected" },
  START: { from: ["Approved"], to: "Running" },
  COMPLETE: { from: ["Running"], to: "Completed" },
  REOPEN: {
    from: ["PendingApproval", "Approved", "Running", "Rejected"],
    to: "Draft",
  },
};

const APPROVAL_LABELS = {
  SUBMIT: "Gửi duyệt",
  APPROVE: "Duyệt",
  REJECT: "Từ chối",
  START: "Bắt đầu sản xuất",
  COMPLETE: "Hoàn thành",
  REOPEN: "Mở lại chỉnh sửa",
};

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

async function loadPlan(planId) {
  return get(`SELECT * FROM production_plans WHERE id = ?`, [planId]);
}

async function loadPlanDetailForMapping(planId) {
  const plan = await get(`SELECT * FROM production_plans WHERE id = ?`, [planId]);
  if (!plan) return null;

  const departments = await all(
    `SELECT ppd.*, d.name AS department_name
     FROM production_plan_departments ppd
     LEFT JOIN production_departments d ON d.id = ppd.department_id
     WHERE ppd.plan_id = ?
     ORDER BY d.name ASC, ppd.id ASC`,
    [planId],
  );

  const processes = await all(
    `SELECT pp.*, p.code AS process_code, p.name AS process_name,
            d.name AS department_name
     FROM production_plan_processes pp
     LEFT JOIN production_processes p ON p.id = pp.process_id
     LEFT JOIN production_departments d ON d.id = pp.department_id
     WHERE pp.plan_id = ?
     ORDER BY pp.sequence ASC, pp.id ASC`,
    [planId],
  );

  const stations = await all(
    `SELECT ps.*, st.code AS station_code, st.name AS master_station_name,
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

async function loadEmployeesWithJobs() {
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
  return rows.map((row) => ({
    ...row,
    jobs: jobsByEmployee.get(row.id) || [],
  }));
}

async function createVersion(planId, snapshot, changeSummary, username) {
  const version = await get(
    `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
     FROM production_plan_versions WHERE plan_id = ?`,
    [planId],
  );
  const versionNumber = Number(version?.next_version || 1);
  const created = await run(
    `INSERT INTO production_plan_versions
     (plan_id, version_number, snapshot_json, change_summary, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      planId,
      versionNumber,
      JSON.stringify(snapshot),
      text(changeSummary),
      username,
      nowIso(),
    ],
  );
  return { id: created.lastID, version_number: versionNumber };
}

module.exports = (io) => ({
  // ====== Approval ======
  async listPendingApprovals(req, res) {
    try {
      const rows = await all(
        `SELECT p.*,
                (SELECT COUNT(*) FROM production_plan_processes pp WHERE pp.plan_id = p.id) AS process_count,
                (SELECT COUNT(*) FROM production_plan_stations ps WHERE ps.plan_id = p.id) AS station_count,
                (SELECT COUNT(*) FROM production_plan_approvals pa WHERE pa.plan_id = p.id) AS approval_count
         FROM production_plans p
         WHERE p.status = 'PendingApproval'
         ORDER BY p.updated_at DESC, p.id DESC`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async transitionPlan(req, res) {
    try {
      const planId = Number(req.params.id);
      const action = text(req.body?.action).toUpperCase();
      const transition = APPROVAL_TRANSITIONS[action];
      if (!transition) {
        return res.status(400).json({ error: "Hành động không hợp lệ" });
      }

      const plan = await loadPlan(planId);
      if (!plan) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      if (!transition.from.includes(plan.status)) {
        return res.status(400).json({
          error: `Kế hoạch đang ${plan.status}, không thể ${
            APPROVAL_LABELS[action] || action
          }`,
        });
      }

      const username = usernameFrom(req);
      const now = nowIso();
      const comment = text(req.body?.comment);

      let versionId = null;
      if (action === "SUBMIT" || action === "REOPEN") {
        const snapshot = await get(
          `SELECT p.* FROM production_plans p WHERE p.id = ?`,
          [planId],
        );
        const version = await createVersion(
          planId,
          snapshot,
          APPROVAL_LABELS[action] || action,
          username,
        );
        versionId = version.id;
      }

      await run("BEGIN IMMEDIATE");
      try {
        await run(
          `UPDATE production_plans
           SET status = ?, updated_at = ?,
               approved_by = CASE WHEN ? = 'APPROVE' THEN ? ELSE approved_by END,
               approved_at = CASE WHEN ? = 'APPROVE' THEN ? ELSE approved_at END
           WHERE id = ?`,
          [
            transition.to,
            now,
            action,
            username,
            action,
            now,
            planId,
          ],
        );
        await run(
          `INSERT INTO production_plan_approvals
           (plan_id, version_id, action, comment, actor_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [planId, versionId, action, comment, username, now],
        );
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }

      const after = await loadPlan(planId);
      await writeAudit(
        "ProductionPlan",
        planId,
        `approval:${action}`,
        plan,
        after,
        username,
      );
      io.emit("ProductionPlanningUpdate", { action, id: planId });
      res.json({
        message: `${APPROVAL_LABELS[action] || action} thành công`,
        status: transition.to,
        plan: after,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async listApprovals(req, res) {
    try {
      const rows = await all(
        `SELECT pa.*, pv.version_number
         FROM production_plan_approvals pa
         LEFT JOIN production_plan_versions pv ON pv.id = pa.version_id
         WHERE pa.plan_id = ?
         ORDER BY pa.created_at ASC, pa.id ASC`,
        [Number(req.params.id)],
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Versions ======
  async listVersions(req, res) {
    try {
      const rows = await all(
        `SELECT id, plan_id, version_number, change_summary, created_by, created_at
         FROM production_plan_versions
         WHERE plan_id = ?
         ORDER BY version_number DESC`,
        [Number(req.params.id)],
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async getVersion(req, res) {
    try {
      const row = await get(
        `SELECT * FROM production_plan_versions WHERE id = ? AND plan_id = ?`,
        [Number(req.params.versionId), Number(req.params.id)],
      );
      if (!row) {
        return res.status(404).json({ error: "Không tìm thấy phiên bản" });
      }
      let snapshot = null;
      try {
        snapshot = JSON.parse(row.snapshot_json || "null");
      } catch {
        snapshot = null;
      }
      res.json({ ...row, snapshot });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Simulations ======
  async listSimulations(req, res) {
    try {
      const rows = await all(
        `SELECT * FROM production_simulations
         WHERE plan_id = ?
         ORDER BY created_at DESC, id DESC`,
        [Number(req.params.id)],
      );
      res.json(
        rows.map((row) => {
          let input = null;
          let result = null;
          try {
            input = JSON.parse(row.input_json || "null");
          } catch {
            input = null;
          }
          try {
            result = JSON.parse(row.result_json || "null");
          } catch {
            result = null;
          }
          return { ...row, input, result };
        }),
      );
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addSimulation(req, res) {
    try {
      const planId = Number(req.params.id);
      const plan = await loadPlan(planId);
      if (!plan) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });

      const body = req.body || {};
      const username = usernameFrom(req);
      const input = body.input && typeof body.input === "object" ? body.input : {};
      const result =
        body.result && typeof body.result === "object" ? body.result : {};

      const created = await run(
        `INSERT INTO production_simulations
         (plan_id, base_version_id, scenario_name, input_json, result_json,
          feasibility_status, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          toIntOrNull(body.base_version_id),
          text(body.scenario_name) || `Kịch bản ${new Date().toLocaleString("vi-VN")}`,
          JSON.stringify(input),
          JSON.stringify(result),
          text(body.feasibility_status, result?.feasibility_status || "NO_DATA"),
          username,
          nowIso(),
        ],
      );

      io.emit("ProductionPlanningUpdate", { action: "simulation", id: planId });
      res.json({
        id: created.lastID,
        message: "Đã lưu kịch bản mô phỏng",
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteSimulation(req, res) {
    try {
      const planId = Number(req.params.id);
      const simulationId = Number(req.params.simulationId);
      await run(
        `DELETE FROM production_simulations WHERE id = ? AND plan_id = ?`,
        [simulationId, planId],
      );
      io.emit("ProductionPlanningUpdate", { action: "simulation", id: planId });
      res.json({ message: "Đã xoá kịch bản mô phỏng" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Actuals ======
  async listActuals(req, res) {
    try {
      const planId = Number(req.params.id);
      const rows = await all(
        `SELECT pa.*, st.name AS station_name, p.name AS process_name
         FROM production_actuals pa
         LEFT JOIN production_plan_stations ps ON ps.id = pa.plan_station_id
         LEFT JOIN production_stations st ON st.id = ps.station_id
         LEFT JOIN production_plan_processes pp ON pp.id = ps.plan_process_id
         LEFT JOIN production_processes p ON p.id = pp.process_id
         WHERE pa.plan_id = ?
         ORDER BY pa.recorded_at DESC, pa.id DESC`,
        [planId],
      );
      res.json({
        items: rows,
        summary: summarizeActuals(rows),
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addActual(req, res) {
    try {
      const planId = Number(req.params.id);
      const plan = await loadPlan(planId);
      if (!plan) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });

      const body = req.body || {};
      const planStationId = toIntOrNull(body.plan_station_id);
      if (!planStationId) {
        return res.status(400).json({ error: "Chọn trạm sản xuất" });
      }
      const station = await get(
        `SELECT id FROM production_plan_stations
         WHERE id = ? AND plan_id = ?`,
        [planStationId, planId],
      );
      if (!station) {
        return res.status(400).json({ error: "Trạm không thuộc kế hoạch này" });
      }

      const process = await get(
        `SELECT pp.layer_scope
         FROM production_plan_stations ps
         JOIN production_plan_processes pp ON pp.id = ps.plan_process_id
         WHERE ps.id = ? AND ps.plan_id = ?`,
        [planStationId, planId],
      );
      const isBoth = String(process?.layer_scope || "").toUpperCase() === "BOTH";
      const topSeconds = isBoth
        ? Math.max(0, toNumber(body.top_processing_seconds, 0))
        : 0;
      const bottomSeconds = isBoth
        ? Math.max(0, toNumber(body.bottom_processing_seconds, 0))
        : 0;
      const processingSeconds =
        topSeconds > 0 || bottomSeconds > 0
          ? topSeconds + bottomSeconds
          : Math.max(0, toNumber(body.processing_seconds, 0));

      const quantity = Math.max(
        0,
        Math.trunc(toNumber(body.quantity_completed, 0)),
      );
      if (quantity <= 0) {
        return res.status(400).json({ error: "Số lượng hoàn thành phải lớn hơn 0" });
      }

      const username = usernameFrom(req);
      const created = await run(
        `INSERT INTO production_actuals
         (plan_id, plan_station_id, employee_id, machine_id, measurement_mode,
          quantity_completed, processing_seconds, top_processing_seconds,
          bottom_processing_seconds, setup_seconds, downtime_seconds,
          defect_quantity, recorded_at, recorded_by, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          planStationId,
          text(body.employee_id) || null,
          toIntOrNull(body.machine_id),
          text(body.measurement_mode, "PER_PCS").toUpperCase() === "BATCH"
            ? "BATCH"
            : "PER_PCS",
          quantity,
          processingSeconds,
          topSeconds,
          bottomSeconds,
          Math.max(0, toNumber(body.setup_seconds, 0)),
          Math.max(0, toNumber(body.downtime_seconds, 0)),
          Math.max(0, Math.trunc(toNumber(body.defect_quantity, 0))),
          text(body.recorded_at) || nowIso(),
          username,
          text(body.notes),
        ],
      );

      await run(
        `DELETE FROM production_plan_ai_staffing WHERE plan_id = ?`,
        [planId],
      );

      io.emit("ProductionPlanningUpdate", { action: "actual", id: planId });
      res.json({ id: created.lastID, message: "Đã ghi nhận số liệu thực tế" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteActual(req, res) {
    try {
      const planId = Number(req.params.id);
      await run(
        `DELETE FROM production_actuals WHERE id = ? AND plan_id = ?`,
        [Number(req.params.actualId), planId],
      );
      await run(
        `DELETE FROM production_plan_ai_staffing WHERE plan_id = ?`,
        [planId],
      );
      io.emit("ProductionPlanningUpdate", { action: "actual", id: planId });
      res.json({ message: "Đã xoá bản ghi thực tế" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Downtime ======
  async listDowntime(req, res) {
    try {
      const rows = await all(
        `SELECT pd.*, st.name AS station_name, p.name AS process_name
         FROM production_downtime pd
         LEFT JOIN production_plan_stations ps ON ps.id = pd.plan_station_id
         LEFT JOIN production_stations st ON st.id = ps.station_id
         LEFT JOIN production_plan_processes pp ON pp.id = ps.plan_process_id
         LEFT JOIN production_processes p ON p.id = pp.process_id
         WHERE pd.plan_id = ?
         ORDER BY pd.recorded_at DESC, pd.id DESC`,
        [Number(req.params.id)],
      );
      res.json({
        items: rows,
        summary: summarizeDowntime(rows),
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addDowntime(req, res) {
    try {
      const planId = Number(req.params.id);
      const plan = await loadPlan(planId);
      if (!plan) return res.status(404).json({ error: "Không tìm thấy kế hoạch" });

      const body = req.body || {};
      const planStationId = toIntOrNull(body.plan_station_id);
      if (!planStationId) {
        return res.status(400).json({ error: "Chọn trạm sản xuất" });
      }
      const station = await get(
        `SELECT id FROM production_plan_stations
         WHERE id = ? AND plan_id = ?`,
        [planStationId, planId],
      );
      if (!station) {
        return res.status(400).json({ error: "Trạm không thuộc kế hoạch này" });
      }

      const duration = Math.max(0, toNumber(body.duration_seconds, 0));
      if (duration <= 0) {
        return res.status(400).json({ error: "Thời gian dừng phải lớn hơn 0" });
      }

      const username = usernameFrom(req);
      const created = await run(
        `INSERT INTO production_downtime
         (plan_id, plan_station_id, reason_code, duration_seconds,
          quantity_affected, notes, recorded_at, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          planStationId,
          text(body.reason_code, "KHAC").toUpperCase(),
          duration,
          Math.max(0, Math.trunc(toNumber(body.quantity_affected, 0))),
          text(body.notes),
          text(body.recorded_at) || nowIso(),
          username,
        ],
      );

      io.emit("ProductionPlanningUpdate", { action: "downtime", id: planId });
      res.json({ id: created.lastID, message: "Đã ghi nhận thời gian dừng" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteDowntime(req, res) {
    try {
      const planId = Number(req.params.id);
      await run(
        `DELETE FROM production_downtime WHERE id = ? AND plan_id = ?`,
        [Number(req.params.downtimeId), planId],
      );
      io.emit("ProductionPlanningUpdate", { action: "downtime", id: planId });
      res.json({ message: "Đã xoá bản ghi dừng máy" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Shifts (phase 4) ======
  async listShifts(req, res) {
    try {
      const rows = await all(
        `SELECT * FROM production_shifts
         ORDER BY is_active DESC, name ASC, id ASC`,
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addShift(req, res) {
    try {
      const body = req.body || {};
      const code = text(body.code).toUpperCase();
      const name = text(body.name);
      if (!code || !name) {
        return res.status(400).json({ error: "Thiếu mã hoặc tên ca" });
      }
      const exists = await get(
        `SELECT id FROM production_shifts WHERE UPPER(code) = UPPER(?)`,
        [code],
      );
      if (exists) {
        return res.status(409).json({ error: "Mã ca đã tồn tại" });
      }
      const created = await run(
        `INSERT INTO production_shifts
         (code, name, start_time, end_time, break_minutes, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          name,
          text(body.start_time) || null,
          text(body.end_time) || null,
          Math.max(0, toNumber(body.break_minutes, 0)),
          toNumber(body.is_active, 1) ? 1 : 0,
          nowIso(),
          nowIso(),
        ],
      );
      res.json({ id: created.lastID, message: "Đã thêm ca làm việc" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async updateShift(req, res) {
    try {
      const id = Number(req.params.id);
      const before = await get(`SELECT * FROM production_shifts WHERE id = ?`, [id]);
      if (!before) return res.status(404).json({ error: "Không tìm thấy ca làm việc" });
      const body = req.body || {};
      await run(
        `UPDATE production_shifts
         SET code = ?, name = ?, start_time = ?, end_time = ?, break_minutes = ?,
             is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          text(body.code, before.code).toUpperCase(),
          text(body.name, before.name),
          body.start_time === undefined
            ? before.start_time
            : text(body.start_time) || null,
          body.end_time === undefined
            ? before.end_time
            : text(body.end_time) || null,
          Math.max(
            0,
            toNumber(body.break_minutes, before.break_minutes || 0),
          ),
          toNumber(body.is_active, before.is_active) ? 1 : 0,
          nowIso(),
          id,
        ],
      );
      res.json({ message: "Đã cập nhật ca làm việc" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteShift(req, res) {
    try {
      const id = Number(req.params.id);
      const used = await get(
        `SELECT COUNT(*) AS total FROM production_plans WHERE shift_id = ?`,
        [id],
      );
      if (Number(used?.total || 0) > 0) {
        return res
          .status(400)
          .json({ error: "Ca đang được kế hoạch sử dụng" });
      }
      await run(`DELETE FROM production_shifts WHERE id = ?`, [id]);
      res.json({ message: "Đã xoá ca làm việc" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Employee mapping (nghiệp vụ → công đoạn) ======
  async previewEmployeeMapping(req, res) {
    try {
      const planId = Number(req.params.id);
      const detail = await loadPlanDetailForMapping(planId);
      if (!detail) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }
      if (String(detail.plan.status || "Draft") !== "Draft") {
        return res
          .status(400)
          .json({ error: "Kế hoạch đã chốt, không thể phân bổ nhân sự" });
      }

      const employees = await loadEmployeesWithJobs();
      const jobItems = await all(
        `SELECT * FROM production_job_items ORDER BY name ASC, id ASC`,
      );
      const existingRows = await all(
        `SELECT * FROM production_plan_allocations
         WHERE plan_id = ?
         ORDER BY id ASC`,
        [planId],
      );
      const existingByStation = new Map();
      for (const row of existingRows) {
        const key = Number(row.plan_station_id);
        if (!existingByStation.has(key)) existingByStation.set(key, []);
        const noteText = text(row.note);
        const source = text(row.source) || "manual";
        existingByStation.get(key).push({
          employee_master_id: row.employee_master_id ?? null,
          employee_code: row.employee_id,
          employee_name: row.employee_name || row.employee_id,
          job_id: null,
          job_name: noteText.startsWith("Nghiệp vụ: ")
            ? noteText.slice("Nghiệp vụ: ".length)
            : "",
          source,
          reason: text(
            row.mapping_reason,
            source === "manual" ? "Chỉ định tay" : "",
          ),
          confidence: row.mapping_confidence,
          is_dual: toNumber(row.is_dual),
          cross_department: toNumber(row.cross_department),
          manual_edited:
            source === "manual"
              ? toNumber(row.manual_edited, 1)
              : toNumber(row.manual_edited),
        });
      }
      const preview = await buildEmployeeMappingPreview({
        plan: detail.plan,
        calculation: calculatePlan(detail),
        employees,
        jobItems,
        existingByStation,
        trimStationIds: Array.isArray(req.body?.station_ids)
          ? req.body.station_ids
          : [],
      });
      res.json({ ...preview, employees });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async applyEmployeeMapping(req, res) {
    try {
      const planId = Number(req.params.id);
      const plan = await loadPlan(planId);
      if (!plan) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }
      if (String(plan.status || "Draft") !== "Draft") {
        return res
          .status(400)
          .json({ error: "Kế hoạch đã chốt, không thể phân bổ nhân sự" });
      }

      const detail = await loadPlanDetailForMapping(planId);
      if (!detail) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }
      const employees = await loadEmployeesWithJobs();
      const { rows, errors, summary } = validateAssignmentRows({
        rows: Array.isArray(req.body?.rows) ? req.body.rows : [],
        processes: calculatePlan(detail).processes,
        employees,
      });
      if (errors.length) {
        return res.status(400).json({ error: errors[0], errors });
      }

      const stationIds = [
        ...new Set(
          rows
            .map((row) => Number(row.plan_station_id))
            .filter((id) => Number.isFinite(id) && id > 0),
        ),
      ];

      await run("BEGIN IMMEDIATE");
      try {
        if (stationIds.length) {
          const placeholders = stationIds.map(() => "?").join(", ");
          await run(
            `DELETE FROM production_plan_allocations
             WHERE plan_id = ? AND plan_station_id IN (${placeholders})`,
            [planId, ...stationIds],
          );
        }
        for (const row of rows) {
          for (const item of row.assigned) {
            const itemSource = text(item.source, "auto");
            const dbSource = itemSource === "manual" ? "manual" : "auto";
            await run(
              `INSERT INTO production_plan_allocations
               (plan_id, plan_station_id, employee_id, employee_name,
                employee_master_id, source, is_dual, cross_department,
                manual_edited, mapping_reason, mapping_confidence,
                mapping_source, mapping_warning, note, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                planId,
                row.plan_station_id,
                item.employee_code,
                item.employee_name,
                item.employee_master_id,
                dbSource,
                toNumber(item.is_dual) ? 1 : 0,
                toNumber(item.cross_department) ? 1 : 0,
                toNumber(item.manual_edited) ? 1 : 0,
                item.reason,
                item.confidence == null ? null : toNumber(item.confidence, null),
                itemSource,
                item.warning,
                item.job_name ? `Nghiệp vụ: ${item.job_name}` : "",
                nowIso(),
                nowIso(),
              ],
            );
          }
        }
        await run("COMMIT");
      } catch (error) {
        await run("ROLLBACK");
        throw error;
      }

      io.emit("ProductionPlanningUpdate", { action: "allocation", id: planId });
      const allocations = await all(
        `SELECT * FROM production_plan_allocations WHERE plan_id = ?
         ORDER BY id ASC`,
        [planId],
      );
      res.json({
        message: "Đã áp dụng phân công nhân sự",
        summary,
        warnings: rows.filter((row) => text(row.warning)),
        allocations,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async assignStationEmployee(req, res) {
    try {
      const planId = Number(req.params.id);
      const plan = await loadPlan(planId);
      if (!plan) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }
      if (String(plan.status || "Draft") !== "Draft") {
        return res
          .status(400)
          .json({ error: "Kế hoạch đã chốt, không thể phân bổ nhân sự" });
      }

      const stationId = Number(req.body?.plan_station_id);
      if (!stationId) {
        return res.status(400).json({ error: "Chọn trạm sản xuất" });
      }
      const detail = await loadPlanDetailForMapping(planId);
      if (!detail) {
        return res.status(404).json({ error: "Không tìm thấy kế hoạch" });
      }
      const employees = await loadEmployeesWithJobs();
      const { rows, errors } = validateAssignmentRows({
        rows: [
          {
            plan_station_id: stationId,
            assigned: Array.isArray(req.body?.assigned) ? req.body.assigned : [],
          },
        ],
        processes: calculatePlan(detail).processes,
        employees,
      });
      if (errors.length) {
        return res.status(400).json({ error: errors[0], errors });
      }

      const row = rows[0];
      await run("BEGIN IMMEDIATE");
      try {
        await run(
          `DELETE FROM production_plan_allocations
           WHERE plan_id = ? AND plan_station_id = ?`,
          [planId, stationId],
        );
        for (const item of row.assigned) {
          await run(
            `INSERT INTO production_plan_allocations
             (plan_id, plan_station_id, employee_id, employee_name,
              employee_master_id, source, is_dual, cross_department,
              manual_edited, mapping_reason, mapping_confidence,
              mapping_source, mapping_warning, note, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              planId,
              stationId,
              item.employee_code,
              item.employee_name,
              item.employee_master_id,
              "manual",
              toNumber(item.is_dual) ? 1 : 0,
              toNumber(item.cross_department) ? 1 : 0,
              1,
              item.reason || "Chỉ định tay",
              item.confidence == null ? null : toNumber(item.confidence, null),
              "manual",
              item.warning,
              item.job_name ? `Nghiệp vụ: ${item.job_name}` : "",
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

      io.emit("ProductionPlanningUpdate", { action: "allocation", id: planId });
      const allocations = await all(
        `SELECT * FROM production_plan_allocations WHERE plan_id = ?
         ORDER BY id ASC`,
        [planId],
      );
      res.json({
        message: "Đã chỉ định nhân viên cho công đoạn",
        row,
        allocations,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // ====== Workforce slots (phase 4) ======
  async listAllocations(req, res) {
    try {
      const rows = await all(
        `SELECT * FROM production_plan_allocations
         WHERE plan_id = ?
         ORDER BY id ASC`,
        [Number(req.params.id)],
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async addAllocation(req, res) {
    try {
      const planId = Number(req.params.id);
      const body = req.body || {};
      const planStationId = toIntOrNull(body.plan_station_id);
      if (!planStationId) {
        return res.status(400).json({ error: "Chọn trạm sản xuất" });
      }
      const employeeId = text(body.employee_id);
      if (!employeeId) {
        return res.status(400).json({ error: "Nhập mã nhân viên" });
      }
      const station = await get(
        `SELECT id FROM production_plan_stations
         WHERE id = ? AND plan_id = ?`,
        [planStationId, planId],
      );
      if (!station) {
        return res.status(400).json({ error: "Trạm không thuộc kế hoạch này" });
      }

      const created = await run(
        `INSERT INTO production_plan_allocations
         (plan_id, plan_station_id, employee_id, employee_name, note,
          created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          planStationId,
          employeeId,
          text(body.employee_name),
          text(body.note),
          nowIso(),
          nowIso(),
        ],
      );

      io.emit("ProductionPlanningUpdate", { action: "allocation", id: planId });
      res.json({ id: created.lastID, message: "Đã phân công nhân viên" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async deleteAllocation(req, res) {
    try {
      const planId = Number(req.params.id);
      await run(
        `DELETE FROM production_plan_allocations WHERE id = ? AND plan_id = ?`,
        [Number(req.params.allocationId), planId],
      );
      io.emit("ProductionPlanningUpdate", { action: "allocation", id: planId });
      res.json({ message: "Đã bỏ phân công nhân viên" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
});

module.exports.APPROVAL_TRANSITIONS = APPROVAL_TRANSITIONS;
module.exports.APPROVAL_LABELS = APPROVAL_LABELS;
