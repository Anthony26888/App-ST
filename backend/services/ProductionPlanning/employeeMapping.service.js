const MAX_POSITIONS_PER_EMPLOYEE = 2;
const KEYWORD_MIN_SCORE = 0.5;

function toNumber(value, fallback = 0) {
  if (value == null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function text(value, fallback = "") {
  return value == null ? fallback : String(value).trim();
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function isSameDepartment(employee, process) {
  const processDepartmentId = process?.department_id;
  if (processDepartmentId == null) return true;
  const employeeDepartmentId = employee?.department_id;
  if (employeeDepartmentId == null) return false;
  return Number(employeeDepartmentId) === Number(processDepartmentId);
}

function processKey(process) {
  return String(
    process?.plan_process_id ?? process?.process_id ?? process?.id ?? "",
  );
}

function processText(process) {
  const stations = (process?.stations || [])
    .map(
      (station) =>
        `${station.station_name || ""} ${station.master_station_name || ""}`,
    )
    .join(" ");
  return normalize(
    `${process?.process_name || ""} ${process?.department_name || ""} ${
      process?.description || ""
    } ${stations}`,
  );
}

function jobTerms(job) {
  return text(job?.name)
    .concat(",", text(job?.keywords))
    .split(/[,;/|]+/g)
    .map((term) => normalize(term))
    .filter(Boolean);
}

function matchJobToProcess(job, process) {
  const haystack = processText(process);
  if (!haystack || !job) return { match: false, score: 0, reason: "" };

  let best = 0;
  let reason = "";
  for (const term of jobTerms(job)) {
    if (!term) continue;
    if (haystack.includes(term)) {
      const score = term === normalize(job.name) ? 1 : 0.92;
      if (score > best) {
        best = score;
        reason = `Khớp “${text(job.name)}” với “${text(
          process.process_name,
        )}”`;
      }
      continue;
    }
    const tokens = term.split(/[^a-z0-9]+/).filter((item) => item.length >= 3);
    if (!tokens.length) continue;
    const hits = tokens.filter((token) => haystack.includes(token)).length;
    const ratio = hits / tokens.length;
    if (ratio >= 0.5) {
      const score = Math.max(0.55, ratio * 0.9);
      if (score > best) {
        best = score;
        reason = `Khớp từ khóa “${term}”`;
      }
    }
  }

  return { match: best >= KEYWORD_MIN_SCORE, score: best, reason };
}

function buildKeywordCandidates(processes, employees) {
  const qualified = new Map();
  for (const process of processes || []) {
    const key = processKey(process);
    const list = [];
    for (const employee of employees || []) {
      if (!toNumber(employee.is_active, 1)) continue;
      if (!isSameDepartment(employee, process)) continue;
      let best = null;
      for (const job of employee.jobs || []) {
        const match = matchJobToProcess(job, process);
        if (match.match && (!best || match.score > best.score)) {
          best = { job, ...match };
        }
      }
      if (best) {
        list.push({
          employee,
          job: best.job,
          source: "keyword",
          reason: best.reason,
          confidence: Math.round(best.score * 100) / 100,
        });
      }
    }
    qualified.set(key, list);
  }
  return qualified;
}

function candidateTier(process, employee, workloads) {
  if (!isSameDepartment(employee, process)) return null;
  const load = toNumber(workloads.get(employee.id), 0);
  if (load >= MAX_POSITIONS_PER_EMPLOYEE) return null;
  return load === 0 ? 0 : 1;
}

function buildRow(process, assigned, required, workloads) {
  const rows = assigned.map((item) => {
    const employee = item.employee || {};
    const employeeId = employee.id ?? item.employee_master_id ?? null;
    const employeeCode = employee.code ?? item.employee_code ?? "";
    const employeeName = employee.name ?? item.employee_name ?? "";
    const departmentId =
      employee.department_id ?? item.department_id ?? null;
    return {
      employee_master_id: employeeId,
      employee_code: employeeCode,
      employee_name: employeeName,
      department_id: departmentId,
      job_id: item.job?.id ?? item.job_id ?? null,
      job_name: item.job?.name || item.job_name || "",
      is_dual:
        toNumber(workloads.get(employeeId), 0) >=
        MAX_POSITIONS_PER_EMPLOYEE
          ? 1
          : 0,
      cross_department:
        departmentId != null &&
        process.department_id != null &&
        Number(departmentId) !== Number(process.department_id)
          ? 1
          : 0,
      source: item.source,
      reason: item.reason || "",
      confidence: item.confidence ?? null,
      manual_edited: toNumber(item.manual_edited) ? 1 : 0,
    };
  });

  const unfilled = Math.max(0, required - rows.length);
  const overstaff = Math.max(0, rows.length - required);
  const warnings = [];
  if (rows.some((row) => toNumber(row.manual_edited))) {
    warnings.push("Đã chỉ định tay");
  }
  if (overstaff > 0) warnings.push(`Vượt ${overstaff} người do chỉ định tay`);
  if (rows.some((row) => row.is_dual)) warnings.push("Có nhân sự kiêm 2 vị trí");
  if (rows.some((row) => row.cross_department)) {
    warnings.push("Có nhân sự chéo phòng ban");
  }
  if (unfilled > 0) warnings.push(`Còn thiếu ${unfilled} người`);

  return {
    plan_process_id: process.plan_process_id,
    plan_station_id: process.stations?.[0]?.plan_station_id ?? null,
    process_name: process.process_name || "Công đoạn",
    department_id: process.department_id ?? null,
    department_name: process.department_name || "",
    required,
    assigned: rows,
    unfilled,
    manualEdited: rows.some((row) => toNumber(row.manual_edited)) ? 1 : 0,
    warning: warnings.join(" · "),
  };
}

function isManualAllocation(item) {
  return (
    text(item?.source).toLowerCase() === "manual" ||
    toNumber(item?.manual_edited, 0) === 1
  );
}

function allocateProcesses(
  processes,
  qualifiedByProcess,
  existingByStation = new Map(),
  trimStationIds = [],
) {
  const trimSet = new Set(
    (trimStationIds || []).map((value) => Number(value)).filter(Number.isFinite),
  );
  const keptByStation = new Map();
  for (const process of processes || []) {
    const required = Math.max(
      0,
      Math.trunc(toNumber(process.required_manpower)),
    );
    const stationId = Number(process.stations?.[0]?.plan_station_id);
    const existing = existingByStation.get(stationId) || [];
    if (!trimSet.has(stationId)) {
      keptByStation.set(stationId, [...existing]);
      continue;
    }
    const manual = existing.filter(isManualAllocation);
    const auto = existing.filter((item) => !isManualAllocation(item));
    const autoKeep = Math.max(0, required - manual.length);
    keptByStation.set(stationId, [...manual, ...auto.slice(0, autoKeep)]);
  }

  const workloads = new Map();
  for (const items of keptByStation.values()) {
    for (const item of items || []) {
      const key = item.employee_master_id ?? item.employee_code;
      if (key == null) continue;
      workloads.set(key, toNumber(workloads.get(key), 0) + 1);
    }
  }

  const rows = [];
  for (const process of processes || []) {
    const key = processKey(process);
    const required = Math.max(0, Math.trunc(toNumber(process.required_manpower)));
    const stationId = Number(process.stations?.[0]?.plan_station_id);
    const existing = keptByStation.get(stationId) || [];

    const candidates = (qualifiedByProcess.get(key) || [])
      .map((item) => ({
        item,
        tier: candidateTier(process, item.employee, workloads),
      }))
      .filter((entry) => entry.tier !== null)
      .sort(
        (a, b) =>
          a.tier - b.tier ||
          toNumber(b.item.confidence) - toNumber(a.item.confidence) ||
          String(a.item.employee.code || "").localeCompare(
            String(b.item.employee.code || ""),
          ),
      );

    const assigned = [...existing];
    const employeeKey = (value) =>
      value == null ? null : String(value).toUpperCase();
    const usedEmployees = new Set(
      existing
        .map((item) => employeeKey(item.employee_master_id ?? item.employee_code))
        .filter(Boolean),
    );
    for (const entry of candidates) {
      if (assigned.length >= required) break;
      const employee = entry.item.employee;
      const key = employeeKey(employee.id);
      if (usedEmployees.has(key)) continue;
      const load = toNumber(workloads.get(employee.id), 0);
      if (load >= MAX_POSITIONS_PER_EMPLOYEE) continue;
      workloads.set(employee.id, load + 1);
      usedEmployees.add(key);
      assigned.push(entry.item);
    }

    rows.push(buildRow(process, assigned, required, workloads));
  }

  for (const row of rows) {
    for (const item of row.assigned) {
      if (toNumber(workloads.get(item.employee_master_id), 0) >= 2) {
        item.is_dual = 1;
      }
    }
  }

  return { rows, workloads };
}

function summarizeRows(rows) {
  let totalRequired = 0;
  let totalAssigned = 0;
  let totalUnfilled = 0;
  let crossDepartmentCount = 0;
  const workloadByEmployee = new Map();

  for (const row of rows || []) {
    totalRequired += Math.max(0, toNumber(row.required));
    totalAssigned += (row.assigned || []).length;
    totalUnfilled += Math.max(0, toNumber(row.unfilled));
    for (const item of row.assigned || []) {
      if (toNumber(item.cross_department)) crossDepartmentCount += 1;
      const key = item.employee_master_id ?? item.employee_code;
      workloadByEmployee.set(
        key,
        toNumber(workloadByEmployee.get(key), 0) + 1,
      );
    }
  }

  const dualCount = [...workloadByEmployee.values()].filter(
    (load) => load >= MAX_POSITIONS_PER_EMPLOYEE,
  ).length;
  const overPositionCount = [...workloadByEmployee.values()].filter(
    (load) => load > MAX_POSITIONS_PER_EMPLOYEE,
  ).length;

  return {
    totalRequired,
    totalAssigned,
    totalUnfilled,
    dualCount,
    crossDepartmentCount,
    overPositionCount,
    warningCount:
      rows.filter((row) => text(row.warning)).length + overPositionCount,
  };
}

async function previewEmployeeMapping({
  calculation,
  employees = [],
  jobItems = [],
  existingByStation = new Map(),
  trimStationIds = [],
}) {
  const processes = (calculation?.processes || []).filter((process) =>
    toNumber(process.required_manpower, 1) >= 1,
  );
  const activeEmployees = (employees || []).filter((employee) =>
    toNumber(employee.is_active, 1),
  );

  if (!processes.length) {
    return {
      mappingSource: "keyword",
      warning: "Kế hoạch chưa có công đoạn cần nhân sự.",
      rows: [],
      summary: summarizeRows([]),
    };
  }

  const keywordCandidates = buildKeywordCandidates(processes, activeEmployees);

  const { rows, workloads } = allocateProcesses(
    processes,
    keywordCandidates,
    existingByStation,
    trimStationIds,
  );

  const unusedJobs = (jobItems || []).filter((job) =>
    toNumber(job.is_active, 1),
  );

  return {
    mappingSource: "keyword",
    warning: "",
    rows,
    summary: summarizeRows(rows),
    jobsAvailable: unusedJobs.length,
    workload: [...workloads.entries()].map(([employeeId, load]) => ({
      employee_master_id: employeeId,
      positions: load,
    })),
  };
}

function validateAssignmentRows({ rows = [], processes = [], employees = [] }) {
  const employeeById = new Map(
    (employees || []).map((employee) => [Number(employee.id), employee]),
  );
  const processByStation = new Map();
  for (const process of processes || []) {
    for (const station of process.stations || []) {
      if (station.plan_station_id != null) {
        processByStation.set(Number(station.plan_station_id), process);
      }
    }
  }

  const workload = new Map();
  const cleaned = [];
  const errors = [];

  for (const row of rows || []) {
    const stationId = Number(row.plan_station_id);
    if (!stationId || !processByStation.has(stationId)) {
      errors.push(`Trạm ${row.plan_station_id} không thuộc kế hoạch này`);
      continue;
    }
    const process = processByStation.get(stationId);
    const assigned = [];
    const seen = new Set();

    for (const item of row.assigned || []) {
      const employee = employeeById.get(Number(item.employee_master_id));
      if (!employee) {
        errors.push(`Nhân sự không tồn tại trong công đoạn ${process.process_name}`);
        continue;
      }
      if (!toNumber(employee.is_active, 1)) {
        errors.push(`Nhân sự ${employee.code} đã bị tắt`);
        continue;
      }
      if (!isSameDepartment(employee, process)) {
        errors.push(
          `Nhân sự ${employee.code} không cùng phòng ban với công đoạn ${process.process_name}`,
        );
        continue;
      }
      if (seen.has(employee.id)) continue;
      seen.add(employee.id);

      let wrongJob = false;
      const jobs = employee.jobs || [];
      let matched = null;
      for (const job of jobs) {
        const match = matchJobToProcess(job, process);
        if (match.match) {
          matched = job;
          break;
        }
      }
      if (!matched) wrongJob = true;

      const load = toNumber(workload.get(employee.id), 0);
      const nextLoad = load + 1;
      workload.set(employee.id, nextLoad);

      const warnings = [];
      if (wrongJob) warnings.push("Sai nghiệp vụ");
      if (nextLoad > MAX_POSITIONS_PER_EMPLOYEE) warnings.push("Kiêm quá 2 vị trí");
      if (nextLoad >= MAX_POSITIONS_PER_EMPLOYEE) warnings.push("Kiêm 2 vị trí");

      assigned.push({
        employee_master_id: employee.id,
        employee_code: employee.code,
        employee_name: employee.name,
        department_id: employee.department_id ?? null,
        job_id: matched?.id ?? item.job_id ?? null,
        job_name: matched?.name || item.job_name || "",
        is_dual: nextLoad >= MAX_POSITIONS_PER_EMPLOYEE ? 1 : 0,
        cross_department: 0,
        manual_edited: toNumber(item.manual_edited, 0) ? 1 : 0,
        source: text(item.source, "auto"),
        reason: text(item.reason),
        confidence:
          item.confidence == null || item.confidence === ""
            ? null
            : toNumber(item.confidence, null),
        warning: warnings.filter((label) => label !== "Kiêm 2 vị trí").join(" · "),
      });
    }

    const required = Math.max(
      0,
      Math.trunc(toNumber(process.required_manpower, 1)),
    );
    const unfilled = Math.max(0, required - assigned.length);
    const rowWarnings = [];
    if (unfilled > 0) rowWarnings.push(`Còn thiếu ${unfilled} người`);
    if (assigned.some((item) => item.is_dual)) {
      rowWarnings.push("Có nhân sự kiêm 2 vị trí");
    }
    if (assigned.some((item) => text(item.warning))) {
      rowWarnings.push("Có dòng cần kiểm tra");
    }

    cleaned.push({
      plan_station_id: stationId,
      plan_process_id: process.plan_process_id,
      process_name: process.process_name,
      department_name: process.department_name || "",
      required,
      assigned,
      unfilled,
      warning: rowWarnings.join(" · "),
    });
  }

  return {
    rows: cleaned,
    errors,
    summary: summarizeRows(cleaned),
  };
}

module.exports = {
  normalize,
  isSameDepartment,
  matchJobToProcess,
  buildKeywordCandidates,
  previewEmployeeMapping,
  validateAssignmentRows,
  summarizeRows,
  MAX_POSITIONS_PER_EMPLOYEE,
};
