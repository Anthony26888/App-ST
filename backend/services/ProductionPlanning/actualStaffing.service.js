const { getAiSettings } = require("./appSettings.service.js");
const {
  callProvider,
  parseJsonLoose,
} = require("./aiEstimate.service.js");

const EPSILON = 1e-9;

function toNumber(value, fallback = 0) {
  if (value == null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function round2(value) {
  return Math.round((toNumber(value, 0) + Number.EPSILON) * 100) / 100;
}

function processKeyOf(process) {
  return String(
    process?.plan_process_id ??
      process?.process_id ??
      process?.id ??
      process?.process_name ??
      "",
  );
}

function ownCapacityOf({
  actualSeconds,
  staff,
  parallel,
  netAvailable,
  useMachine,
  efficiency = 1,
}) {
  if (actualSeconds <= 0 || netAvailable <= 0) return 0;
  const effectiveStaff = useMachine
    ? Math.min(1, Math.max(0, staff))
    : Math.max(0, staff);
  if (effectiveStaff <= 0) return 0;
  const efficiencyFactor = useMachine ? 1 : Math.max(0, efficiency);
  return (
    (effectiveStaff *
      Math.max(1, parallel) *
      netAvailable *
      efficiencyFactor) /
    actualSeconds
  );
}

function requiredStaffOf({
  actualSeconds,
  parallel,
  netAvailable,
  target,
  useMachine,
  efficiency = 1,
}) {
  if (useMachine) return actualSeconds > 0 ? 1 : 0;
  const efficiencyFactor = Math.max(0, efficiency);
  if (
    actualSeconds <= 0 ||
    netAvailable <= 0 ||
    target <= 0 ||
    efficiencyFactor <= 0
  ) {
    return 0;
  }
  return Math.ceil(
    (actualSeconds * target) /
      (Math.max(1, parallel) * netAvailable * efficiencyFactor) -
      EPSILON,
  );
}

function actualSecondsForProcess(process, summaryByStation) {
  const stations = process.stations || [];
  let actualSeconds = 0;
  let goodQuantity = 0;
  let records = 0;
  let measuredStations = 0;

  for (const station of stations) {
    const row =
      summaryByStation.get(station.plan_station_id) ??
      summaryByStation.get(station.source_plan_station_id) ??
      summaryByStation.get(Number(station.plan_station_id));
    const seconds = toNumber(row?.seconds_per_piece, 0);
    const good = toNumber(row?.good_quantity, 0);
    if (seconds > 0 && good > 0) {
      actualSeconds += seconds;
      goodQuantity += good;
      records += toNumber(row?.records, 1);
      measuredStations += 1;
    }
  }

  return {
    measured: stations.length > 0 && measuredStations === stations.length,
    actualSeconds: round2(actualSeconds),
    goodQuantity,
    records,
  };
}

function buildSupportLabel(row) {
  const parts = [];
  if (row.support_in.length) {
    const total = row.support_in.reduce((sum, item) => sum + item.count, 0);
    parts.push(
      `Nhận ${total} từ ${row.support_in.map((item) => item.from_process_name).join(", ")}`,
    );
  }
  if (row.support_out.length) {
    const total = row.support_out.reduce((sum, item) => sum + item.count, 0);
    parts.push(
      `Chuyển ${total} sang ${row.support_out.map((item) => item.to_process_name).join(", ")}`,
    );
  }
  if (row.pool_added > 0) parts.push(`Nhân lực chưa phân bổ +${row.pool_added}`);
  if (row.extra_hires > 0) parts.push(`Thêm mới ${row.extra_hires}`);
  return parts.length ? parts.join(" · ") : "Giữ nguyên";
}

function localNarrative(analysis) {
  const warnings = analysis.warnings || [];
  const extra = analysis.extra_hires_total || 0;
  const moves = analysis.support_moves || [];
  const moved = moves.reduce((sum, move) => sum + move.count, 0);

  const priorities = [];
  if (moved > 0) {
    priorities.push(`Điều chuyển ${moved} nhân viên nội bộ.`);
  }
  if (extra > 0) {
    priorities.push(`Bổ sung ${extra} nhân viên.`);
  }
  if (!priorities.length) {
    priorities.push(
      warnings.length
        ? "Kiểm tra công đoạn chưa đạt target."
        : "Giữ nguyên nhân lực hiện tại.",
    );
  }

  const summary = warnings.length
    ? `Còn ${warnings.length} công đoạn chưa đạt target ${analysis.target_quantity} pcs. ${priorities[0]}`
    : extra > 0
      ? `Đạt target ${analysis.target_quantity} pcs nếu bổ sung ${extra} nhân viên.`
      : `Đạt target ${analysis.target_quantity} pcs với nhân lực hiện tại.`;

  const risks = warnings.length
    ? warnings
        .slice(0, 2)
        .map((item) => `${item.process_name}: ${item.warning}`)
    : ["Cần phân tích lại nếu actual CT thay đổi."];

  return {
    summary: summary.slice(0, 320),
    priorities: priorities.slice(0, 2),
    risks: risks.map((item) => item.slice(0, 140)),
  };
}

function buildAiPrompt(analysis) {
  const compact = {
    target_quantity: analysis.target_quantity,
    net_available_seconds: analysis.net_available_seconds,
    current_line_capacity: analysis.line_capacity_current,
    proposed_line_capacity: analysis.line_capacity_proposed,
    extra_hires_total: analysis.extra_hires_total,
    support_moves: analysis.support_moves,
    warnings: analysis.warnings,
    processes: analysis.processes.map((row) => ({
      process_name: row.process_name,
      department_name: row.department_name,
      use_machine: row.use_machine,
      actual_seconds: row.actual_seconds,
      available_seconds: row.available_seconds,
      overtime_seconds: row.overtime_seconds,
      current_staff: row.current_staff,
      required_staff: row.required_staff,
      proposed_staff: row.proposed_staff,
      own_capacity_proposed: row.own_capacity_proposed,
      meets_target: row.meets_target,
      support_label: row.support_label,
    })),
  };

  return [
    "Dữ liệu phân tích nhân lực đã được tính bằng thuật toán xác định:",
    JSON.stringify(compact),
    "",
    'Trả về DUY NHẤT JSON: {"summary":"...","priorities":["..."],"risks":["..."]}',
    "Không thay đổi số liệu, không đề xuất tách công đoạn.",
  ].join("\n");
}

async function explainStaffingAnalysis(analysis) {
  const fallback = localNarrative(analysis);
  const settings = await getAiSettings();

  if (!settings.enabled || !settings.api_key) {
    return {
      source: "local",
      provider: settings.provider || null,
      summary: fallback.summary,
      priorities: fallback.priorities,
      risks: fallback.risks,
      warning: settings.enabled
        ? "Chưa cấu hình API key AI, dùng diễn giải cục bộ."
        : "Tính năng AI đang tắt, dùng diễn giải cục bộ.",
    };
  }

  const systemPrompt = [
    "Bạn là chuyên gia lập kế hoạch sản xuất.",
    "Bạn chỉ diễn giải và ưu tiên kế hoạch nhân lực đã được tính sẵn.",
    "Không tự thay đổi số liệu, không đề xuất tách công đoạn hoặc tạo quy trình mới.",
    "Trả lời bằng tiếng Việt, ngắn gọn, thực tế.",
    "Tóm tắt tối đa 2 câu; tối đa 2 ưu tiên và 2 rủi ro, mỗi mục dưới 15 từ.",
    "Trả về DUY NHẤT một JSON hợp lệ, không markdown.",
    'JSON: {"summary":"...","priorities":["..."],"risks":["..."]}',
  ].join("\n");

  try {
    const content = await callProvider(settings, buildAiPrompt(analysis), systemPrompt);
    const parsed = parseJsonLoose(content);
    if (!parsed) throw new Error("AI không trả về JSON hợp lệ");

    const summary = String(parsed.summary || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!summary) throw new Error("AI không trả về tóm tắt");

    return {
      source: "ai",
      provider: settings.provider,
      model: settings.model,
      summary: summary.slice(0, 320),
      priorities: Array.isArray(parsed.priorities)
        ? parsed.priorities
            .map((item) => String(item || "").replace(/\s+/g, " ").trim())
            .filter(Boolean)
            .slice(0, 2)
            .map((item) => item.slice(0, 140))
        : fallback.priorities,
      risks: Array.isArray(parsed.risks)
        ? parsed.risks
            .map((item) => String(item || "").replace(/\s+/g, " ").trim())
            .filter(Boolean)
            .slice(0, 2)
            .map((item) => item.slice(0, 140))
        : fallback.risks,
    };
  } catch (error) {
    return {
      source: "local",
      provider: settings.provider || null,
      summary: fallback.summary,
      priorities: fallback.priorities,
      risks: fallback.risks,
      warning: `AI không khả dụng (${error.message}). Đã dùng diễn giải cục bộ.`,
    };
  }
}

function buildActualStaffingAnalysis({ plan, calculation, actualSummary = [] }) {
  const target = Math.max(0, toNumber(plan?.target_quantity, 0));
  const netAvailable = Math.max(
    0,
    toNumber(calculation?.net_available_seconds, 0),
  );
  const efficiency =
    Math.max(0, toNumber(plan?.efficiency_percent, 100)) / 100;
  const calculationProcesses = calculation?.processes || [];

  if (!calculationProcesses.length) {
    return {
      ok: false,
      error: "Kế hoạch chưa có công đoạn để phân tích.",
    };
  }
  if (target <= 0) {
    return { ok: false, error: "Kế hoạch chưa có target quantity hợp lệ." };
  }
  if (netAvailable <= 0) {
    return { ok: false, error: "Kế hoạch chưa có thời gian sản xuất khả dụng." };
  }

  const summaryByStation = new Map();
  for (const row of actualSummary || []) {
    if (row?.plan_station_id == null) continue;
    summaryByStation.set(row.plan_station_id, row);
    summaryByStation.set(Number(row.plan_station_id), row);
  }

  const missingProcesses = [];
  const rows = calculationProcesses.map((process) => {
    const actual = actualSecondsForProcess(process, summaryByStation);
    if (!actual.measured) {
      missingProcesses.push(process.process_name || "Công đoạn");
    }

    const useMachine = Number(process.use_machine) === 1;
    const parallel = Math.max(
      1,
      Math.trunc(
        toNumber(process.stations?.[0]?.parallel_capacity, 1),
      ) || 1,
    );
    const processAvailable = Math.max(
      0,
      toNumber(process.available_seconds, netAvailable),
    );
    const currentStaff = Math.max(
      0,
      Math.trunc(toNumber(process.allocated_manpower, 0)),
    );
    const requiredStaff = requiredStaffOf({
      actualSeconds: actual.actualSeconds,
      parallel,
      netAvailable: processAvailable,
      target,
      useMachine,
      efficiency,
    });
    const departmentId =
      process.department_id == null ? null : toNumber(process.department_id, 0);

    return {
      plan_process_id: process.plan_process_id,
      process_key: processKeyOf(process),
      process_name: process.process_name || "Công đoạn",
      department_id: departmentId,
      department_name: process.department_name || "",
      department_key:
        departmentId == null ? `none-${process.plan_process_id}` : String(departmentId),
      department_available: Math.max(
        0,
        toNumber(process.available_manpower, 0),
      ),
      sequence: toNumber(process.sequence, 0),
      use_machine: useMachine ? 1 : 0,
      parallel,
      actual_seconds: actual.actualSeconds,
      actual_good_quantity: actual.goodQuantity,
      actual_records: actual.records,
      measured: actual.measured,
      current_staff: currentStaff,
      required_staff: requiredStaff,
      proposed_staff: useMachine ? Math.max(1, currentStaff) : currentStaff,
      shortage_staff: Math.max(0, requiredStaff - currentStaff),
      surplus_staff: Math.max(0, currentStaff - requiredStaff),
      pool_added: 0,
      extra_hires: 0,
      support_in: [],
      support_out: [],
      support_label: "Giữ nguyên",
      available_seconds: processAvailable,
      overtime_seconds: Math.max(
        0,
        toNumber(
          process.overtime_seconds,
          processAvailable - Math.max(0, toNumber(netAvailable, 0)),
        ),
      ),
      own_capacity_current: round2(
        ownCapacityOf({
          actualSeconds: actual.actualSeconds,
          staff: currentStaff,
          parallel,
          netAvailable: processAvailable,
          useMachine,
          efficiency,
        }),
      ),
      own_capacity_proposed: 0,
      line_capacity_current: 0,
      line_capacity_proposed: 0,
      meets_target: false,
      warning: "",
    };
  });

  if (missingProcesses.length) {
    return {
      ok: false,
      error: `Cần nhập đủ thời gian thực tế cho tất cả công đoạn. Còn thiếu: ${missingProcesses.join(", ")}.`,
      missing_processes: missingProcesses,
    };
  }

  const departmentGroups = new Map();
  for (const row of rows) {
    if (!departmentGroups.has(row.department_key)) {
      departmentGroups.set(row.department_key, []);
    }
    departmentGroups.get(row.department_key).push(row);
  }

  const supportMoves = [];
  for (const groupRows of departmentGroups.values()) {
    const available = Math.max(
      0,
      ...groupRows.map((row) => row.department_available),
    );
    const totalCurrent = groupRows.reduce(
      (sum, row) => sum + row.current_staff,
      0,
    );
    let unassigned = Math.max(0, available - totalCurrent);

    const manualRows = groupRows.filter((row) => !row.use_machine);
    const surplusRows = manualRows
      .filter((row) => row.current_staff > row.required_staff)
      .map((row) => ({
        row,
        remaining: row.current_staff - row.required_staff,
      }));
    const deficitRows = manualRows
      .filter((row) => row.required_staff > row.current_staff)
      .sort((a, b) => a.sequence - b.sequence || a.plan_process_id - b.plan_process_id);

    for (const deficitRow of deficitRows) {
      let need = deficitRow.required_staff - deficitRow.current_staff;

      for (const surplus of surplusRows) {
        if (need <= 0) break;
        if (surplus.remaining <= 0) continue;
        const count = Math.min(need, surplus.remaining);
        surplus.row.proposed_staff -= count;
        deficitRow.proposed_staff += count;
        surplus.remaining -= count;
        need -= count;

        const move = {
          from_process_id: surplus.row.plan_process_id,
          from_process_name: surplus.row.process_name,
          to_process_id: deficitRow.plan_process_id,
          to_process_name: deficitRow.process_name,
          department_id: deficitRow.department_id,
          department_name: deficitRow.department_name,
          count,
        };
        supportMoves.push(move);
        surplus.row.support_out.push({
          to_process_id: deficitRow.plan_process_id,
          to_process_name: deficitRow.process_name,
          count,
        });
        deficitRow.support_in.push({
          from_process_id: surplus.row.plan_process_id,
          from_process_name: surplus.row.process_name,
          count,
        });
      }

      if (need > 0 && unassigned > 0) {
        const count = Math.min(need, unassigned);
        deficitRow.proposed_staff += count;
        deficitRow.pool_added += count;
        unassigned -= count;
        need -= count;
      }

      if (need > 0) {
        deficitRow.proposed_staff += need;
        deficitRow.extra_hires += need;
      }
    }
  }

  for (const row of rows) {
    if (row.use_machine) {
      row.proposed_staff = Math.max(1, row.current_staff);
    }
    row.support_label = buildSupportLabel(row);
    row.own_capacity_proposed = round2(
      ownCapacityOf({
        actualSeconds: row.actual_seconds,
        staff: row.use_machine ? 1 : row.proposed_staff,
        parallel: row.parallel,
        netAvailable: row.available_seconds,
        useMachine: Boolean(row.use_machine),
        efficiency,
      }),
    );
  }

  let upstreamCurrent = Infinity;
  let upstreamProposed = Infinity;
  for (const row of rows) {
    const currentLine = Math.min(row.own_capacity_current, upstreamCurrent);
    const proposedLine = Math.min(row.own_capacity_proposed, upstreamProposed);
    upstreamCurrent = currentLine;
    upstreamProposed = proposedLine;

    row.line_capacity_current = round2(currentLine);
    row.line_capacity_proposed = round2(proposedLine);
    row.meets_target =
      row.own_capacity_proposed + EPSILON >= target;
    row.warning = row.meets_target
      ? ""
      : row.use_machine
        ? `Công đoạn máy chỉ đạt ${Math.floor(row.own_capacity_proposed)}/${target} pcs, không thể tăng người.`
        : `Thiếu ${Math.max(
            0,
            row.required_staff - row.proposed_staff,
          )} người để đạt target.`;
  }

  const warnings = rows
    .filter((row) => row.warning)
    .map((row) => ({
      process_key: row.process_key,
      process_name: row.process_name,
      warning: row.warning,
    }));
  const extraHiresTotal = rows.reduce(
    (sum, row) => sum + row.extra_hires,
    0,
  );
  const lineCapacityCurrent = rows.length
    ? round2(Math.min(...rows.map((row) => row.line_capacity_current)))
    : 0;
  const lineCapacityProposed = rows.length
    ? round2(Math.min(...rows.map((row) => row.line_capacity_proposed)))
    : 0;

  const analysis = {
    ok: true,
    target_quantity: target,
    net_available_seconds: round2(netAvailable),
    line_capacity_current: lineCapacityCurrent,
    line_capacity_proposed: lineCapacityProposed,
    extra_hires_total: extraHiresTotal,
    support_moves: supportMoves,
    warnings,
    processes: rows,
  };

  const narrative = localNarrative(analysis);
  return {
    ...analysis,
    summary: narrative.summary,
    local_summary: narrative.summary,
    priorities: narrative.priorities,
    risks: narrative.risks,
  };
}

async function analyzeActualStaffing({ plan, calculation, actualSummary = [] }) {
  const analysis = buildActualStaffingAnalysis({
    plan,
    calculation,
    actualSummary,
  });
  if (!analysis.ok) return analysis;

  const ai = await explainStaffingAnalysis(analysis);
  return {
    ...analysis,
    summary: ai.summary || analysis.local_summary,
    priorities: ai.priorities || analysis.priorities,
    risks: ai.risks || analysis.risks,
    ai,
  };
}

module.exports = {
  buildActualStaffingAnalysis,
  analyzeActualStaffing,
};
