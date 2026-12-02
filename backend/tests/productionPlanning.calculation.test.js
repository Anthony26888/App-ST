const {
  calculatePlan,
  statusFromCapacity,
} = require("../services/ProductionPlanning/calculation.service.js");

const basePlan = {
  target_quantity: 120,
  gross_available_seconds: 28800,
  break_seconds: 0,
  planned_nonproduction_seconds: 0,
  efficiency_percent: 100,
  basis_mode: "STANDARD",
  order_quantity: 1000,
};

const departments = [{ department_id: 1, available_manpower: 6 }];

const processes = [
  {
    id: 1,
    process_id: 1,
    process_name: "SMT",
    department_id: 1,
    sequence: 1,
    manual_manpower: null,
    actual_total_seconds_per_pcs: null,
    stations: [
      {
        id: 1,
        station_id: 1,
        station_name: "In kem hàn",
        sequence: 1,
        standard_time_seconds: 120,
        reference_actual_seconds: 130,
      },
      {
        id: 2,
        station_id: 2,
        station_name: "Gắn linh kiện",
        sequence: 2,
        standard_time_seconds: 300,
        reference_actual_seconds: 320,
      },
      {
        id: 3,
        station_id: 3,
        station_name: "Reflow + AOI",
        sequence: 3,
        standard_time_seconds: 180,
        reference_actual_seconds: 190,
      },
    ],
  },
];

describe("Production Planning calculation", () => {
  test("gop cac tram thanh mot cong doan va tinh nguoi theo takt", () => {
    const result = calculatePlan({ plan: basePlan, departments, processes });
    const process = result.processes[0];
    const station = process.stations[0];

    expect(result.takt_time_seconds).toBe(240);
    expect(result.effective_takt_seconds).toBe(240);
    expect(result.total_required_manpower).toBe(3);
    expect(result.total_allocated_manpower).toBe(3);
    expect(result.shortage_manpower).toBe(0);
    expect(result.capacity_quantity).toBe(144);
    expect(result.status).toBe("OK");
    expect(result.feasibility_status).toBe("FEASIBLE");
    expect(result.bottleneck.station_name).toBe("SMT");

    expect(process.stations.length).toBe(1);
    expect(station.station_name).toBe("SMT");
    expect(station.planning_time_seconds).toBe(600);
    expect(station.required_manpower).toBe(3);
    expect(station.allocated_manpower).toBe(3);
    expect(station.shortage_manpower).toBe(0);
    expect(station.weight_percent).toBe(100);
    expect(station.is_derived).toBe(0);
  });

  test("khong tach tram khi target tang, chi tang so nguoi can", () => {
    const result = calculatePlan({
      plan: { ...basePlan, target_quantity: 480 },
      departments,
      processes,
    });
    const process = result.processes[0];
    const station = process.stations[0];

    expect(result.effective_takt_seconds).toBe(60);
    expect(process.stations.length).toBe(1);
    expect(station.station_name).toBe("SMT");
    expect(station.required_manpower).toBe(10);
    expect(station.allocated_manpower).toBe(6);
    expect(station.shortage_manpower).toBe(4);
    expect(station.capacity_quantity).toBe(480);
    expect(station.actual_capacity_quantity).toBe(288);
    expect(result.shortage_manpower).toBe(4);
  });

  test("cong doan may co dinh 1 nguoi va khong ap dung hieu suat", () => {
    const machineProcesses = [
      {
        ...processes[0],
        process_name: "In kem hàn",
        use_machine: 1,
        stations: [
          {
            id: 9,
            station_id: 9,
            station_name: "In kem hàn",
            sequence: 1,
            standard_time_seconds: 300,
            reference_actual_seconds: 300,
          },
        ],
      },
    ];

    const at90 = calculatePlan({
      plan: { ...basePlan, efficiency_percent: 90 },
      departments,
      processes: machineProcesses,
    });
    const at100 = calculatePlan({
      plan: { ...basePlan, efficiency_percent: 100 },
      departments,
      processes: machineProcesses,
    });
    const station = at90.processes[0].stations[0];

    expect(at90.processes[0].stations.length).toBe(1);
    expect(station.station_name).toBe("In kem hàn");
    expect(station.planning_time_seconds).toBe(300);
    expect(station.is_derived).toBe(0);
    expect(station.required_manpower).toBe(1);
    expect(station.allocated_manpower).toBe(1);
    expect(station.shortage_manpower).toBe(0);
    expect(station.capacity_quantity).toBe(96);
    expect(at100.processes[0].capacity_quantity).toBe(
      at90.processes[0].capacity_quantity,
    );
  });

  test("thieu nguoi thi van tinh du target va canh bao shortage", () => {
    const result = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 2 }],
      processes,
    });
    const process = result.processes[0];
    const station = process.stations[0];

    expect(result.total_required_manpower).toBe(3);
    expect(result.total_allocated_manpower).toBe(2);
    expect(result.shortage_manpower).toBe(1);
    expect(station.required_manpower).toBe(3);
    expect(station.allocated_manpower).toBe(2);
    expect(station.shortage_manpower).toBe(1);
    expect(station.capacity_quantity).toBe(144);
    expect(station.actual_capacity_quantity).toBe(96);
  });

  test("manual manpower khong tao them tram", () => {
    const result = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 3 }],
      processes: [{ ...processes[0], manual_manpower: 3 }],
    });

    expect(result.processes[0].stations.length).toBe(1);
    expect(result.total_required_manpower).toBe(3);
    expect(result.total_allocated_manpower).toBe(3);
    expect(result.shortage_manpower).toBe(0);
    expect(result.capacity_quantity).toBe(144);
  });

  test("actual total time duoc dung cho ca cong doan da gop", () => {
    const result = calculatePlan({
      plan: { ...basePlan, basis_mode: "ACTUAL" },
      departments,
      processes: [
        {
          ...processes[0],
          actual_total_seconds_per_pcs: 900,
        },
      ],
    });
    const station = result.processes[0].stations[0];

    expect(station.planning_time_seconds).toBe(900);
    expect(station.standard_time_seconds).toBe(600);
    expect(station.weight_percent).toBe(100);
    expect(station.required_manpower).toBe(4);
    expect(result.capacity_quantity).toBe(128);
  });

  test("nang luc cong doan sau khong vuot cong doan truoc", () => {
    const chainProcesses = [
      {
        ...processes[0],
        id: 11,
        process_id: 11,
        process_name: "Công đoạn 1",
        stations: [
          {
            id: 111,
            station_id: 111,
            station_name: "Công đoạn 1",
            sequence: 1,
            standard_time_seconds: 300,
            reference_actual_seconds: 300,
          },
        ],
      },
      {
        ...processes[0],
        id: 12,
        process_id: 12,
        process_name: "Công đoạn 2",
        sequence: 2,
        stations: [
          {
            id: 121,
            station_id: 121,
            station_name: "Công đoạn 2",
            sequence: 1,
            standard_time_seconds: 240,
            reference_actual_seconds: 240,
          },
        ],
      },
      {
        ...processes[0],
        id: 13,
        process_id: 13,
        process_name: "Công đoạn 3",
        sequence: 3,
        stations: [
          {
            id: 131,
            station_id: 131,
            station_name: "Công đoạn 3",
            sequence: 1,
            standard_time_seconds: 200,
            reference_actual_seconds: 200,
          },
        ],
      },
    ];

    const result = calculatePlan({
      plan: { ...basePlan, target_quantity: 100 },
      departments,
      processes: chainProcesses,
    });

    expect(
      result.processes.map((process) => process.own_capacity_quantity),
    ).toEqual([192, 120, 144]);
    expect(
      result.processes.map((process) => process.capacity_quantity),
    ).toEqual([192, 120, 120]);
    expect(result.capacity_quantity).toBe(120);
    for (let index = 1; index < result.processes.length; index += 1) {
      expect(
        result.processes[index].capacity_quantity,
      ).toBeLessThanOrEqual(
        result.processes[index - 1].capacity_quantity + 0.01,
      );
    }
  });


  test("tang ca theo cong doan giup nang luc thuc te dat target", () => {
    const noOvertime = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 2 }],
      processes,
    });
    const withOvertime = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 2 }],
      processes: [{ ...processes[0], overtime_seconds: 7200 }],
    });

    expect(noOvertime.processes[0].actual_capacity_quantity).toBe(96);
    expect(noOvertime.processes[0].required_manpower).toBe(3);
    expect(noOvertime.processes[0].shortage_manpower).toBe(1);
    expect(noOvertime.total_overtime_seconds).toBe(0);

    const process = withOvertime.processes[0];
    const station = process.stations[0];
    expect(process.overtime_seconds).toBe(7200);
    expect(process.available_seconds).toBe(36000);
    expect(station.overtime_seconds).toBe(7200);
    expect(station.available_seconds).toBe(36000);
    expect(process.required_manpower).toBe(2);
    expect(process.shortage_manpower).toBe(0);
    expect(process.actual_capacity_quantity).toBe(120);
    expect(station.actual_capacity_quantity).toBe(120);
    expect(withOvertime.total_overtime_seconds).toBe(7200);

    const partialOvertime = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 2 }],
      processes: [{ ...processes[0], overtime_seconds: 1800 }],
    });
    expect(partialOvertime.processes[0].required_manpower).toBe(3);
    expect(partialOvertime.processes[0].shortage_manpower).toBe(1);
    expect(partialOvertime.processes[0].actual_capacity_quantity).toBe(102);
  });

  test("tang thoi gian cong doan lam giam nang luc theo nguoi hien co", () => {
    const result = calculatePlan({
      plan: basePlan,
      departments: [{ department_id: 1, available_manpower: 2 }],
      processes: [
        {
          ...processes[0],
          stations: [
            {
              ...processes[0].stations[0],
              standard_time_seconds: 900,
              reference_actual_seconds: 900,
            },
          ],
        },
      ],
    });

    const process = result.processes[0];
    const station = process.stations[0];
    expect(station.planning_time_seconds).toBe(900);
    expect(process.required_manpower).toBe(4);
    expect(process.allocated_manpower).toBe(2);
    expect(process.actual_capacity_quantity).toBe(64);
    expect(station.actual_capacity_quantity).toBe(64);
  });

  test("status thresholds", () => {
    expect(statusFromCapacity(120, 120)).toBe("OK");
    expect(statusFromCapacity(110, 120)).toBe("WARNING");
    expect(statusFromCapacity(100, 120)).toBe("ERROR");
    expect(statusFromCapacity(0, 0)).toBe("NO_DATA");
  });

  test("parallel_capacity lam giam so nguoi can va tang capacity", () => {
    const base = calculatePlan({
      plan: basePlan,
      departments,
      processes: [
        {
          ...processes[0],
          stations: processes[0].stations.map((station) => ({
            ...station,
            parallel_capacity: 1,
          })),
        },
      ],
    });

    const parallel = calculatePlan({
      plan: basePlan,
      departments,
      processes: [
        {
          ...processes[0],
          stations: processes[0].stations.map((station) => ({
            ...station,
            parallel_capacity: 2,
          })),
        },
      ],
    });

    expect(base.total_required_manpower).toBe(3);
    expect(base.capacity_quantity).toBe(144);
    expect(parallel.total_required_manpower).toBe(2);
    expect(parallel.capacity_quantity).toBe(192);
  });

  test("che do BATCH quy doi TG chuan theo co lo sang giay/pcs", () => {
    const result = calculatePlan({
      plan: { ...basePlan, target_quantity: 1200 },
      departments,
      processes: [
        {
          ...processes[0],
          stations: [
            {
              ...processes[0].stations[0],
              standard_time_seconds: 600,
              reference_actual_seconds: 600,
              measurement_mode: "BATCH",
              batch_size: 10,
            },
            {
              ...processes[0].stations[1],
              standard_time_seconds: 300,
              reference_actual_seconds: 300,
              measurement_mode: "PER_PCS",
              batch_size: null,
            },
            {
              ...processes[0].stations[2],
              standard_time_seconds: 180,
              reference_actual_seconds: 180,
              measurement_mode: "PER_PCS",
              batch_size: null,
            },
          ],
        },
      ],
    });

    const station = result.processes[0].stations[0];
    expect(station.planning_time_seconds).toBe(540);
    expect(station.standard_time_seconds).toBe(540);
    expect(station.is_derived).toBe(0);
    expect(result.processes[0].stations.length).toBe(1);
    expect(result.total_required_manpower).toBe(23);
    expect(result.capacity_quantity).toBe(1226.67);
  });
});

describe("Production Planning calculation - công đoạn Chuẩn bị", () => {
  const preparationProcess = {
    id: 2,
    process_id: 2,
    process_name: "Chuẩn bị vật tư",
    department_id: 1,
    sequence: 2,
    work_type: "PREPARATION",
    manual_manpower: null,
    actual_total_seconds_per_pcs: null,
    stations: [
      {
        id: 20,
        station_id: 20,
        station_name: "Chuẩn bị vật tư",
        sequence: 1,
        standard_time_seconds: 3600,
        reference_actual_seconds: 3600,
      },
    ],
  };

  test("không tính vào cycle/capacity nhưng cộng 1 lần vào days_to_complete", () => {
    const baseline = calculatePlan({ plan: basePlan, departments, processes });
    const result = calculatePlan({
      plan: basePlan,
      departments,
      processes: [...processes, preparationProcess],
    });

    expect(result.capacity_quantity).toBe(baseline.capacity_quantity);
    expect(result.total_required_manpower).toBe(
      baseline.total_required_manpower
    );
    expect(result.bottleneck.station_name).toBe("SMT");
    expect(result.preparation_seconds_total).toBe(3600);
    expect(result.days_to_complete).toBe(baseline.days_to_complete + 1);

    const prep = result.processes.find((item) => item.process_id === 2);
    expect(prep.work_type).toBe("PREPARATION");
    expect(prep.is_preparation).toBe(1);
    expect(prep.one_time_seconds).toBe(3600);
    expect(prep.stations[0].planning_time_seconds).toBe(0);
    expect(prep.stations[0].one_time_seconds).toBe(3600);
    expect(prep.stations[0].required_manpower).toBe(0);
  });
});
