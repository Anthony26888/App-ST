jest.mock("../services/ProductionPlanning/appSettings.service.js", () => ({
  getAiSettings: jest.fn(),
}));

const {
  buildActualStaffingAnalysis,
} = require("../services/ProductionPlanning/actualStaffing.service.js");

function station(planStationId, parallelCapacity = 1) {
  return {
    plan_station_id: planStationId,
    source_plan_station_id: planStationId,
    parallel_capacity: parallelCapacity,
    station_key: `station-${planStationId}`,
  };
}

function process({
  id,
  name,
  allocated,
  actualSeconds,
  useMachine = 0,
  parallel = 1,
  departmentId = 1,
  available = 3,
}) {
  return {
    plan_process_id: id,
    process_id: id,
    process_name: name,
    department_id: departmentId,
    department_name: "Phòng 1",
    available_manpower: available,
    allocated_manpower: allocated,
    use_machine: useMachine,
    sequence: id,
    stations: [station(id * 10, parallel)],
    _actualSeconds: actualSeconds,
  };
}

function actualRows(processes) {
  return processes.map((item) => ({
    plan_station_id: item.stations[0].plan_station_id,
    seconds_per_piece: item._actualSeconds,
    good_quantity: 10,
    records: 1,
  }));
}

function calculationOf(processes) {
  return {
    net_available_seconds: 28800,
    processes: processes.map(({ _actualSeconds, ...item }) => item),
  };
}

const plan = { target_quantity: 120 };

describe("buildActualStaffingAnalysis", () => {
  test("tăng ca theo công đoạn làm giảm số người thiếu", () => {
    const processes = [
      process({ id: 1, name: "Cắt", allocated: 1, actualSeconds: 480 }),
    ];
    const calculation = calculationOf(processes);
    calculation.processes[0].available_seconds = 57600;
    calculation.processes[0].overtime_seconds = 28800;

    const result = buildActualStaffingAnalysis({
      plan,
      calculation,
      actualSummary: actualRows(processes),
    });

    expect(result.ok).toBe(true);
    expect(result.processes[0]).toMatchObject({
      available_seconds: 57600,
      overtime_seconds: 28800,
      required_staff: 1,
      shortage_staff: 0,
    });
  });

  test("điều chuyển người dư cùng phòng ban sang công đoạn thiếu", () => {
    const processes = [
      process({ id: 1, name: "Cắt", allocated: 2, actualSeconds: 240 }),
      process({ id: 2, name: "Lắp", allocated: 1, actualSeconds: 480 }),
    ];

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes),
    });

    expect(result.ok).toBe(true);
    expect(result.extra_hires_total).toBe(0);
    expect(result.support_moves).toHaveLength(1);
    expect(result.support_moves[0]).toMatchObject({
      from_process_name: "Cắt",
      to_process_name: "Lắp",
      count: 1,
    });

    const cut = result.processes.find((row) => row.process_name === "Cắt");
    const assembly = result.processes.find(
      (row) => row.process_name === "Lắp"
    );
    expect(cut.proposed_staff).toBe(1);
    expect(assembly.proposed_staff).toBe(2);
    expect(result.line_capacity_proposed).toBe(120);
    expect(result.warnings).toHaveLength(0);
  });

  test("đề xuất thêm người khi phòng ban không còn người dư", () => {
    const processes = [
      process({
        id: 1,
        name: "Cắt",
        allocated: 1,
        actualSeconds: 240,
        available: 2,
      }),
      process({
        id: 2,
        name: "Lắp",
        allocated: 1,
        actualSeconds: 480,
        available: 2,
      }),
    ];

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes),
    });

    expect(result.ok).toBe(true);
    expect(result.support_moves).toHaveLength(0);
    expect(result.extra_hires_total).toBe(1);
    const assembly = result.processes.find(
      (row) => row.process_name === "Lắp"
    );
    expect(assembly.proposed_staff).toBe(2);
    expect(assembly.support_label).toContain("Thêm mới 1");
    expect(result.line_capacity_proposed).toBe(120);
  });

  test("cảnh báo công đoạn máy không đạt target và không tăng người", () => {
    const processes = [
      process({
        id: 1,
        name: "Máy dán",
        allocated: 1,
        actualSeconds: 1000,
        useMachine: 1,
        parallel: 2,
        available: 5,
      }),
    ];

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes),
    });

    expect(result.ok).toBe(true);
    expect(result.extra_hires_total).toBe(0);
    expect(result.processes[0].proposed_staff).toBe(1);
    expect(result.processes[0].meets_target).toBe(false);
    expect(result.processes[0].warning).toContain("không thể tăng người");
    expect(result.warnings).toHaveLength(1);
    expect(result.line_capacity_proposed).toBeLessThan(120);
  });

  test("từ chối phân tích khi còn công đoạn chưa có actual", () => {
    const processes = [
      process({ id: 1, name: "Cắt", allocated: 1, actualSeconds: 240 }),
      process({ id: 2, name: "Lắp", allocated: 1, actualSeconds: 480 }),
    ];

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes).slice(0, 1),
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("Lắp");
  });

  test("narrative ngắn gọn, giới hạn ưu tiên và rủi ro", () => {
    const processes = [1, 2, 3].map((id) =>
      process({
        id,
        name: `Máy ${id}`,
        allocated: 1,
        actualSeconds: 1000,
        useMachine: 1,
        parallel: 2,
        available: 5,
      }),
    );

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes),
    });

    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(2);
    expect(result.priorities.length).toBeLessThanOrEqual(2);
    expect(result.risks).toHaveLength(2);
    expect(result.summary.length).toBeLessThanOrEqual(320);
    expect(result.priorities.every((item) => item.length <= 140)).toBe(true);
    expect(result.risks.every((item) => item.length <= 140)).toBe(true);
  });

  test("giữ nguyên danh sách công đoạn, không tách trạm", () => {
    const processes = [
      process({ id: 1, name: "Cắt", allocated: 1, actualSeconds: 240 }),
      process({ id: 2, name: "Lắp", allocated: 2, actualSeconds: 480 }),
    ];

    const result = buildActualStaffingAnalysis({
      plan,
      calculation: calculationOf(processes),
      actualSummary: actualRows(processes),
    });

    expect(result.processes).toHaveLength(2);
    expect(result.processes.map((row) => row.process_name)).toEqual([
      "Cắt",
      "Lắp",
    ]);
  });
});
