export const HOUR_OPTIONS = [8, 10, 12, 16];

export const PROCESS_STATUS_LABEL = {
  OK: 'Đạt',
  WARNING: 'Cảnh báo',
  ERROR: 'Thiếu người',
  NO_DATA: 'Chưa có dữ liệu',
};

export const FEASIBILITY_LABEL = {
  FEASIBLE: 'Khả thi',
  AT_RISK: 'Có rủi ro',
  INFEASIBLE: 'Không khả thi',
  NO_DATA: 'Chưa đủ dữ liệu',
};

export const FEASIBILITY_COLOR = {
  FEASIBLE: 'success',
  AT_RISK: 'warning',
  INFEASIBLE: 'error',
  NO_DATA: 'grey',
};

export const PLAN_STATUS_COLOR = {
  Draft: 'warning',
  PendingApproval: 'info',
  Approved: 'success',
  Rejected: 'error',
  Running: 'teal',
  Completed: 'primary',
  Cancelled: 'grey',
};

export const PLAN_STATUS_LABEL = {
  Draft: 'Nháp',
  PendingApproval: 'Chờ duyệt',
  Approved: 'Đã duyệt',
  Rejected: 'Từ chối',
  Running: 'Đang sản xuất',
  Completed: 'Hoàn thành',
  Cancelled: 'Đã huỷ',
};

export const APPROVAL_ACTION_LABEL = {
  SUBMIT: 'Gửi duyệt',
  APPROVE: 'Duyệt',
  REJECT: 'Từ chối',
  START: 'Bắt đầu sản xuất',
  COMPLETE: 'Hoàn thành',
  REOPEN: 'Mở lại chỉnh sửa',
};

export const DOWNTIME_REASON_LABEL = {
  MAY_HONG: 'Máy hỏng',
  THIEU_VAT_TU: 'Thiếu vật tư',
  THIEU_NGUOI: 'Thiếu người',
  DOI_SAN_PHAM: 'Đổi sản phẩm',
  BAO_TRI: 'Bảo trì',
  KHAC: 'Khác',
};

export const round2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
};

export const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const THROUGHPUT_TIME_UNIT_SECONDS = {
  HOUR: 3600,
  MINUTE: 60,
  SECOND: 1,
};

const LAYER_SCOPES = ['SINGLE', 'TOP', 'BOTTOM', 'BOTH'];

export function normalizeLayerScope(value, fallback = 'SINGLE') {
  const scope = String(value || '').toUpperCase();
  return LAYER_SCOPES.includes(scope) ? scope : fallback;
}

export function allLayerCounts(plan = {}) {
  return {
    component_count: toNumber(plan.component_count, 0),
    pad_count: toNumber(plan.pad_count, 0),
    top_component_count: toNumber(
      plan.top_component_count ?? plan.component_count,
      0
    ),
    bottom_component_count: toNumber(
      plan.bottom_component_count ?? plan.component_count,
      0
    ),
    top_pad_count: toNumber(plan.top_pad_count ?? plan.pad_count, 0),
    bottom_pad_count: toNumber(plan.bottom_pad_count ?? plan.pad_count, 0),
  };
}

function countForScope(job, counts = {}, scope = 'SINGLE') {
  const quantityType = String(job?.quantity_type || '').toUpperCase();
  if (quantityType === 'BOARD') return 1;

  let top;
  let bottom;
  let legacy;
  if (quantityType === 'PAD') {
    top = toNumber(counts.top_pad_count ?? counts.pad_count, 0);
    bottom = toNumber(counts.bottom_pad_count ?? counts.pad_count, 0);
    legacy = toNumber(counts.pad_count, 0);
  } else {
    top = toNumber(counts.top_component_count ?? counts.component_count, 0);
    bottom = toNumber(
      counts.bottom_component_count ?? counts.component_count,
      0
    );
    legacy = toNumber(counts.component_count, 0);
  }

  if (scope === 'BOTH') return top + bottom;
  if (scope === 'TOP') return top;
  if (scope === 'BOTTOM') return bottom;
  return legacy;
}

function rawThroughputForCount(job, count) {
  if (!job) return null;
  const secondsPerUnit =
    THROUGHPUT_TIME_UNIT_SECONDS[String(job.time_unit || '').toUpperCase()];
  const quantityPerUnit = toNumber(job.quantity_per_unit, 0);
  if (!secondsPerUnit || quantityPerUnit <= 0) return null;
  const quantityType = String(job.quantity_type || '').toUpperCase();
  if (
    !['COMPONENT', 'PAD', 'BOARD'].includes(quantityType)
  ) {
    return null;
  }
  if (quantityType !== 'BOARD' && !(count > 0)) return null;
  return Math.max(1, Math.round((count / quantityPerUnit) * secondsPerUnit));
}

export function computeThroughputSeconds(job, counts = {}) {
  if (!job) return null;
  const scope = normalizeLayerScope(counts.layer_scope ?? job.layer_scope);
  return rawThroughputForCount(job, countForScope(job, counts, scope));
}

export function resolveLayerTimes(job, counts = {}, scopeOverride) {
  const scope = normalizeLayerScope(
    scopeOverride ?? counts.layer_scope ?? job?.layer_scope
  );
  return {
    scope,
    top_seconds: rawThroughputForCount(job, countForScope(job, counts, 'TOP')),
    bottom_seconds: rawThroughputForCount(
      job,
      countForScope(job, counts, 'BOTTOM')
    ),
    total_seconds: rawThroughputForCount(
      job,
      countForScope(job, counts, scope)
    ),
  };
}

const toPositiveNumber = (value, fallback = 0) => {
  const n = toNumber(value, fallback);
  return n > 0 ? n : fallback;
};

const sortBySequence = (items = []) =>
  [...(items || [])].sort(
    (a, b) =>
      toNumber(a.sequence, 0) - toNumber(b.sequence, 0) ||
      toNumber(a.id, 0) - toNumber(b.id, 0)
  );

export function statusFromCapacity(capacity, target) {
  const cap = toNumber(capacity, 0);
  const tg = toNumber(target, 0);
  if (tg <= 0) return 'NO_DATA';
  if (cap >= tg) return 'OK';
  if (cap >= tg * 0.9) return 'WARNING';
  return 'ERROR';
}

export function feasibilityFromStatus(status) {
  if (status === 'OK') return 'FEASIBLE';
  if (status === 'WARNING') return 'AT_RISK';
  if (status === 'ERROR') return 'INFEASIBLE';
  return 'NO_DATA';
}

function computeStationTimes(process, stations, basisMode) {
  const items = sortBySequence(stations);
  const referenceSeconds = items.map((station) =>
    toPositiveNumber(station.reference_actual_seconds, 0)
  );
  const referenceTotal = referenceSeconds.reduce(
    (sum, value) => sum + value,
    0
  );
  const overrideTotal = toPositiveNumber(
    process.actual_total_seconds_per_pcs,
    0
  );
  const mode =
    String(basisMode || 'STANDARD').toUpperCase() === 'ACTUAL'
      ? 'ACTUAL'
      : 'STANDARD';

  return items.map((station, index) => {
    const standard = toPositiveNumber(station.standard_time_seconds, 0);
    const reference = referenceSeconds[index] || standard;
    // Chế độ BATCH: TG khai báo cho cả lô → quy đổi về giây/pcs
    const isBatch =
      String(station.measurement_mode || 'PER_PCS').toUpperCase() === 'BATCH';
    const divisor = isBatch ? Math.max(1, toNumber(station.batch_size, 1)) : 1;
    const standardPerPiece = standard / divisor;
    const referencePerPiece = reference / divisor;

    if (mode === 'STANDARD') {
      return {
        station,
        seconds: standardPerPiece,
        standard: standardPerPiece,
        reference: referencePerPiece,
      };
    }

    if (overrideTotal > 0) {
      const weightSource =
        referencePerPiece > 0 ? referencePerPiece : standardPerPiece;
      const weightTotal =
        referenceTotal > 0
          ? referenceTotal
          : items.reduce((sum, item) => {
              const itemIsBatch =
                String(item.measurement_mode || 'PER_PCS').toUpperCase() ===
                'BATCH';
              const itemDivisor = itemIsBatch
                ? Math.max(1, toNumber(item.batch_size, 1))
                : 1;
              return (
                sum +
                toPositiveNumber(item.standard_time_seconds, 0) / itemDivisor
              );
            }, 0);
      if (weightTotal > 0) {
        return {
          station,
          seconds: (overrideTotal * weightSource) / weightTotal,
          standard: standardPerPiece,
          reference: referencePerPiece,
        };
      }
      return {
        station,
        seconds: overrideTotal / Math.max(1, items.length),
        standard: standardPerPiece,
        reference: referencePerPiece,
      };
    }

    return {
      station,
      seconds: referencePerPiece,
      standard: standardPerPiece,
      reference: referencePerPiece,
    };
  });
}

function allocateManpower(needList, manualManpower, availableManpower) {
  const needs = needList.map((value) =>
    Math.max(0, Math.ceil(toNumber(value)))
  );
  const available = Math.max(0, Math.floor(toNumber(availableManpower)));
  const manual = Math.max(0, Math.floor(toNumber(manualManpower)));

  if (manual > 0) {
    const people = Math.min(manual, available);
    const allocation = needs.map(() => 0);
    if (people <= 0) return allocation;

    const order = needs
      .map((_, index) => index)
      .filter((index) => toNumber(needList[index]) > 0)
      .sort((a, b) => needList[b] - needList[a]);

    let remaining = people;
    for (const index of order) {
      if (remaining <= 0) break;
      allocation[index] = 1;
      remaining -= 1;
    }

    while (remaining > 0) {
      let targetIndex = -1;
      let targetRatio = -1;
      allocation.forEach((count, index) => {
        if (count <= 0) return;
        const ratio = toNumber(needList[index]) / Math.max(1, count);
        if (ratio > targetRatio) {
          targetRatio = ratio;
          targetIndex = index;
        }
      });
      if (targetIndex < 0) break;
      allocation[targetIndex] += 1;
      remaining -= 1;
    }
    return allocation;
  }

  let pool = available;
  return needs.map((need) => {
    const count = Math.min(need, Math.max(0, pool));
    pool -= count;
    return count;
  });
}

function scaleStationsToTotal(stations, totalSeconds) {
  const list = Array.isArray(stations) ? stations : [];
  if (!list.length) return list;
  const currentTotal = list.reduce(
    (sum, station) =>
      sum + Math.max(0, toNumber(station.standard_time_seconds, 0)),
    0
  );
  if (currentTotal <= 0) {
    return list.map((station, index) => ({
      ...station,
      standard_time_seconds:
        index === 0 ? Math.max(0, totalSeconds) : 0,
    }));
  }
  const ratio = Math.max(0, totalSeconds) / currentTotal;
  return list.map((station) => ({
    ...station,
    standard_time_seconds:
      Math.max(0, toNumber(station.standard_time_seconds, 0)) * ratio,
  }));
}

export function applyProcessOverrides(processes = [], overrides = {}) {
  return (processes || []).map((process) => {
    const override = overrides[process.id] || {};
    const standardOverride =
      override.standard_time_seconds === undefined ||
      override.standard_time_seconds === null
        ? null
        : Math.max(0, toNumber(override.standard_time_seconds, 0));
    const stations =
      standardOverride != null
        ? scaleStationsToTotal(process.stations, standardOverride)
        : process.stations;
    return {
      ...process,
      stations,
      standard_time_seconds:
        standardOverride == null
          ? process.standard_time_seconds
          : standardOverride,
      manual_manpower:
        override.manual_manpower === undefined
          ? process.manual_manpower
          : override.manual_manpower,
      actual_total_seconds_per_pcs:
        override.actual_total_seconds_per_pcs === undefined
          ? process.actual_total_seconds_per_pcs
          : override.actual_total_seconds_per_pcs,
      overtime_seconds:
        override.overtime_seconds === undefined
          ? process.overtime_seconds
          : Math.max(0, toNumber(override.overtime_seconds, 0)),
    };
  });
}

export function calculateLineBalance({
  plan,
  departments = [],
  processes = [],
}) {
  const target = toPositiveNumber(plan?.target_quantity, 0);
  const netAvailable = Math.max(
    0,
    toNumber(plan?.gross_available_seconds, 0) -
      toNumber(plan?.break_seconds, 0) -
      toNumber(plan?.planned_nonproduction_seconds, 0)
  );
  const efficiencyPercent = Math.max(
    0,
    toNumber(plan?.efficiency_percent, 100)
  );
  const efficiency = efficiencyPercent / 100;
  const taktTime = target > 0 && netAvailable > 0 ? netAvailable / target : 0;
  const effectiveTakt = taktTime * efficiency;
  const basisMode =
    String(plan?.basis_mode || 'STANDARD').toUpperCase() === 'ACTUAL'
      ? 'ACTUAL'
      : 'STANDARD';
  const availableByDept = new Map(
    (departments || []).map((item) => [
      toNumber(item.department_id, 0),
      Math.max(0, toNumber(item.available_manpower, 0)),
    ])
  );

  let totalRequired = 0;
  let totalAllocated = 0;
  let totalOvertime = 0;
  let preparationSecondsTotal = 0;
  let planCapacity = Infinity;
  let upstreamCapacity = Infinity;
  let upstreamActualCapacity = Infinity;

  const processResults = sortBySequence(processes).map((process) => {
    const processStations = sortBySequence(process.stations || []);
    const departmentId =
      process.department_id != null ? toNumber(process.department_id, 0) : null;
    const hasDepartment = departmentId != null;
    const departmentAvailable = hasDepartment
      ? (availableByDept.get(departmentId) ?? 0)
      : toPositiveNumber(process.manual_manpower, 0);
    const manualManpower = toPositiveNumber(process.manual_manpower, 0);
    const useMachine = toNumber(process.use_machine, 0) === 1;
    const isPreparation =
      String(process.work_type || '').toUpperCase() === 'PREPARATION';
    const overtimeSeconds = Math.max(
      0,
      toNumber(process.overtime_seconds, 0)
    );
    const processAvailable = netAvailable + overtimeSeconds;

    // Mỗi công đoạn là một đơn vị cân bằng duy nhất: cộng gộp toàn bộ
    // thời gian các trạm con hiện có, không tách thêm trạm/quy trình.
    const computedStationTimes = computeStationTimes(
      process,
      processStations,
      basisMode
    );
    const totalSeconds = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.seconds),
      0
    );
    const totalStandard = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.standard),
      0
    );
    const totalReference = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.reference),
      0
    );
    const oneTimeSeconds = isPreparation ? totalSeconds : 0;
    const cycleSeconds = isPreparation ? 0 : totalSeconds;
    preparationSecondsTotal += oneTimeSeconds;

    const baseStation =
      processStations[0] || computedStationTimes[0]?.station || {};
    const stationName =
      process.process_name ||
      process.name ||
      baseStation.station_name ||
      baseStation.name ||
      'Công đoạn';
    const parallel = Math.max(
      1,
      Math.trunc(toNumber(baseStation.parallel_capacity, 1)) || 1
    );

    // Công đoạn thủ công: số người cần để đạt target trong ngày.
    // Công đoạn máy: cố định 1 nhân viên, số máy lấy theo parallel_capacity.
    const required = useMachine
      ? cycleSeconds > 0
        ? 1
        : 0
      : target > 0 &&
          cycleSeconds > 0 &&
          processAvailable > 0 &&
          efficiency > 0
        ? Math.ceil(
            (cycleSeconds * target) /
              (processAvailable * parallel * efficiency) -
              1e-9
          )
        : 0;

    const [allocated] = allocateManpower(
      [required],
      useMachine ? 0 : manualManpower,
      departmentAvailable
    );

    // Với công đoạn thủ công, capacity luôn tính theo số người cần để đủ
    // target; nếu manual/available bố trí nhiều hơn thì dùng số lớn hơn.
    // Công đoạn máy không áp dụng hiệu suất thủ công và không tăng người.
    const staffingForCapacity = useMachine
      ? Math.min(1, allocated || 0)
      : Math.max(required, allocated || 0);
    const capacityFactor = useMachine ? 1 : efficiency;
    const capacity =
      cycleSeconds > 0 && staffingForCapacity > 0
        ? (staffingForCapacity * parallel * processAvailable * capacityFactor) /
          cycleSeconds
        : 0;
    const actualCapacity =
      cycleSeconds > 0 && allocated > 0
        ? (allocated * parallel * processAvailable * capacityFactor) /
          cycleSeconds
        : 0;

    const shortage = Math.max(0, required - (allocated || 0));
    const ownCapacity = capacity;
    const ownActualCapacity = actualCapacity;
    // Mỗi công đoạn nằm trên cùng một dây chuyền: năng lực hiệu lực không được
    // vượt công đoạn trước nó theo sequence.
    const processCapacity = isPreparation
      ? upstreamCapacity
      : Math.min(ownCapacity, upstreamCapacity);
    const processActualCapacity = isPreparation
      ? upstreamActualCapacity
      : Math.min(ownActualCapacity, upstreamActualCapacity);
    if (!isPreparation) {
      upstreamCapacity = processCapacity;
      upstreamActualCapacity = processActualCapacity;
    }
    const stationStatus = statusFromCapacity(processCapacity, target);

    const stationResult = {
      plan_station_id: baseStation.id ?? null,
      source_plan_station_id:
        baseStation.parent_plan_station_id ?? baseStation.id ?? null,
      station_key: `process-${process.id ?? process.process_id ?? stationName}`,
      station_id: baseStation.station_id ?? null,
      station_name: stationName,
      sequence: process.sequence ?? baseStation.sequence ?? 1,
      standard_time_seconds: round2(totalStandard),
      reference_actual_seconds: round2(totalReference),
      planning_time_seconds: round2(cycleSeconds),
      one_time_seconds: round2(oneTimeSeconds),
      is_preparation: isPreparation ? 1 : 0,
      available_seconds: round2(processAvailable),
      overtime_seconds: round2(overtimeSeconds),
      weight_percent: cycleSeconds > 0 ? 100 : 0,
      required_manpower: required,
      allocated_manpower: allocated || 0,
      shortage_manpower: shortage,
      capacity_quantity: round2(processCapacity),
      own_capacity_quantity: round2(ownCapacity),
      actual_capacity_quantity: round2(processActualCapacity),
      own_actual_capacity_quantity: round2(ownActualCapacity),
      cycle_per_person_seconds:
        staffingForCapacity > 0
          ? round2(cycleSeconds / staffingForCapacity)
          : 0,
      status: stationStatus,
      is_bottleneck: false,
      is_derived: 0,
      derived_index: null,
      derived_total: null,
      derived_from_station_id: null,
      parallel_capacity: parallel,
    };

    const stationResults = [stationResult];
    const processStatus = statusFromCapacity(processCapacity, target);
    const processRequired = required;
    const processAllocated = allocated || 0;

    totalRequired += processRequired;
    totalAllocated += processAllocated;
    totalOvertime += overtimeSeconds;
    if (!isPreparation && processCapacity < planCapacity) planCapacity = processCapacity;

    return {
      plan_process_id: process.id,
      process_id: process.process_id,
      process_name: process.process_name || process.name || '',
      department_id: departmentId,
      department_name: process.department_name || '',
      available_manpower: round2(departmentAvailable),
      required_manpower: processRequired,
      allocated_manpower: processAllocated,
      shortage_manpower: shortage,
      capacity_quantity: round2(processCapacity),
      own_capacity_quantity: round2(ownCapacity),
      actual_capacity_quantity: round2(processActualCapacity),
      own_actual_capacity_quantity: round2(ownActualCapacity),
      status: processStatus,
      manual_manpower: manualManpower,
      use_machine: useMachine ? 1 : 0,
      work_type:
        process.work_type || (useMachine ? 'MACHINE' : 'MANUAL'),
      layer_scope: process.layer_scope || 'SINGLE',
      layer_times: process.layer_times || null,
      is_preparation: isPreparation ? 1 : 0,
      one_time_seconds: round2(oneTimeSeconds),
      available_seconds: round2(processAvailable),
      overtime_seconds: round2(overtimeSeconds),
      actual_total_seconds_per_pcs: round2(
        process.actual_total_seconds_per_pcs
      ),
      stations: stationResults,
    };
  });

  if (!processResults.length || planCapacity === Infinity) planCapacity = 0;

  const planStatus = statusFromCapacity(planCapacity, target);
  const planBottleneck = processResults
    .flatMap((process) =>
      process.stations.map((station) => ({
        ...station,
        process_name: process.process_name,
      }))
    )
    .filter((station) => !station.is_preparation)
    .reduce(
      (best, station) =>
        !best || station.capacity_quantity < best.capacity_quantity
          ? station
          : best,
      null
    );

  if (planBottleneck) {
    const bottleneckStation = processResults
      .flatMap((process) => process.stations)
      .find((station) => station.station_key === planBottleneck.station_key);
    if (bottleneckStation) bottleneckStation.is_bottleneck = true;
  }

  const orderQuantity = Math.max(0, toNumber(plan?.order_quantity, 0));
  const dailyOutput = Math.max(0, Math.min(target || 0, planCapacity || 0));
  const productionDays =
    orderQuantity > 0 && dailyOutput > 0
      ? Math.ceil(orderQuantity / dailyOutput)
      : 0;
  const preparationAvailableSeconds = Math.max(
    1,
    netAvailable * (efficiency > 0 ? efficiency : 1)
  );
  const preparationDays =
    preparationSecondsTotal > 0
      ? Math.ceil(preparationSecondsTotal / preparationAvailableSeconds)
      : 0;
  const daysToComplete = productionDays + preparationDays;

  return {
    net_available_seconds: round2(netAvailable),
    takt_time_seconds: round2(taktTime),
    effective_takt_seconds: round2(effectiveTakt),
    efficiency_percent: round2(efficiencyPercent),
    capacity_quantity: round2(planCapacity),
    status: planStatus,
    feasibility_status: feasibilityFromStatus(planStatus),
    total_required_manpower: totalRequired,
    total_allocated_manpower: totalAllocated,
    total_overtime_seconds: round2(totalOvertime),
    shortage_manpower: Math.max(0, totalRequired - totalAllocated),
    preparation_seconds_total: round2(preparationSecondsTotal),
    days_to_complete: daysToComplete,
    bottleneck: planBottleneck
      ? {
          process_name: planBottleneck.process_name,
          station_name: planBottleneck.station_name,
          capacity_quantity: planBottleneck.capacity_quantity,
        }
      : null,
    processes: processResults,
  };
}

export function calculateActualStaffingKpi({ plan, processes = [] }) {
  const mode = String(plan?.basis_mode || 'STANDARD').toUpperCase();
  if (mode !== 'ACTUAL') return null;

  const target = toPositiveNumber(plan?.target_quantity, 0);
  const netAvailable = Math.max(
    0,
    toNumber(plan?.gross_available_seconds, 0) -
      toNumber(plan?.break_seconds, 0) -
      toNumber(plan?.planned_nonproduction_seconds, 0)
  );
  const efficiency = Math.max(0, toNumber(plan?.efficiency_percent, 100)) / 100;
  const sorted = sortBySequence(processes);
  if (!sorted.length || target <= 0 || netAvailable <= 0) return null;

  let totalRequired = 0;
  let totalAllocated = 0;
  let totalOvertime = 0;
  let lineCapacity = Infinity;
  let bottleneck = null;

  for (const process of sorted) {
    const stations = sortBySequence(process.stations || []);
    const stationSeconds = stations.reduce(
      (sum, station) =>
        sum + Math.max(0, toNumber(station.planning_time_seconds, 0)),
      0
    );
    const seconds =
      stationSeconds > 0
        ? stationSeconds
        : toPositiveNumber(process.actual_total_seconds_per_pcs, 0);
    const baseStation = stations[0] || {};
    const parallel = Math.max(
      1,
      Math.trunc(toNumber(baseStation.parallel_capacity, 1)) || 1
    );
    const useMachine = toNumber(process.use_machine, 0) === 1;
    const efficiencyFactor = useMachine ? 1 : efficiency;
    const overtimeSeconds = Math.max(
      0,
      toNumber(process.overtime_seconds, 0)
    );
    const processAvailable = netAvailable + overtimeSeconds;
    const required = useMachine
      ? seconds > 0
        ? 1
        : 0
      : seconds > 0 && efficiency > 0
        ? Math.ceil(
            (seconds * target) /
              (parallel * processAvailable * efficiency) -
              1e-9
          )
        : 0;
    const allocated = Math.max(0, toNumber(process.allocated_manpower, 0));
    const staff = useMachine ? Math.min(1, allocated) : allocated;
    const ownCapacity =
      seconds > 0 && staff > 0
        ? (staff * parallel * processAvailable * efficiencyFactor) / seconds
        : 0;

    totalRequired += required;
    totalAllocated += allocated;
    totalOvertime += overtimeSeconds;
    lineCapacity = Math.min(lineCapacity, ownCapacity);

    if (!bottleneck || ownCapacity < bottleneck.capacity_quantity) {
      bottleneck = {
        process_name: process.process_name || '',
        station_name: baseStation.station_name || '',
        capacity_quantity: round2(ownCapacity),
      };
    }
  }

  const capacity = Number.isFinite(lineCapacity)
    ? Math.floor(lineCapacity + 1e-9)
    : 0;
  const status = statusFromCapacity(capacity, target);

  return {
    total_required_manpower: totalRequired,
    total_allocated_manpower: totalAllocated,
    total_overtime_seconds: round2(totalOvertime),
    shortage_manpower: Math.max(0, totalRequired - totalAllocated),
    capacity_quantity: capacity,
    status,
    feasibility_status: feasibilityFromStatus(status),
    bottleneck,
  };
}

export function calculateActualMetrics({
  processes = [],
  actualSummary = [],
  netAvailableSeconds = 0,
  targetQuantity = 0,
  efficiencyPercent = 100,
}) {
  const summaryByStation = new Map();
  for (const row of actualSummary || []) {
    if (row?.plan_station_id == null) continue;
    summaryByStation.set(row.plan_station_id, row);
    summaryByStation.set(Number(row.plan_station_id), row);
  }

  const netAvailable = Math.max(0, toNumber(netAvailableSeconds, 0));
  const target = Math.max(0, toNumber(targetQuantity, 0));
  const efficiency = Math.max(0, toNumber(efficiencyPercent, 100)) / 100;
  const sorted = [...(processes || [])].sort(
    (a, b) =>
      toNumber(a.sequence, 0) - toNumber(b.sequence, 0) ||
      toNumber(a.plan_process_id, 0) - toNumber(b.plan_process_id, 0)
  );
  const byProcess = {};
  let upstreamActualCapacity = Infinity;
  let measuredCount = 0;
  let lineCapacity = null;
  let bottleneckProcessId = null;

  for (const process of sorted) {
    const stations = process.stations || [];
    let actualSeconds = 0;
    let actualTopSeconds = 0;
    let actualBottomSeconds = 0;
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
        actualTopSeconds += toNumber(row?.top_seconds_per_piece, 0);
        actualBottomSeconds += toNumber(row?.bottom_seconds_per_piece, 0);
        goodQuantity += good;
        records += toNumber(row?.records, 1);
        measuredStations += 1;
      }
    }

    const measured =
      stations.length > 0 && measuredStations === stations.length;
    if (measured) measuredCount += 1;

    const useMachine = Number(process.use_machine) === 1;
    const parallel = Math.max(
      1,
      Math.trunc(toNumber(stations[0]?.parallel_capacity, 1)) || 1
    );
    const currentStaff = Math.max(
      0,
      Math.trunc(toNumber(process.allocated_manpower, 0))
    );
    const capacityStaff = useMachine ? Math.min(1, currentStaff) : currentStaff;
    const efficiencyFactor = useMachine ? 1 : efficiency;
    const overtimeSeconds = Math.max(
      0,
      toNumber(process.overtime_seconds, 0)
    );
    const processAvailable = netAvailable + overtimeSeconds;
    const requiredStaff = useMachine
      ? actualSeconds > 0
        ? 1
        : 0
      : actualSeconds > 0 &&
          target > 0 &&
          processAvailable > 0 &&
          efficiency > 0
        ? Math.ceil(
            (actualSeconds * target) /
              (parallel * processAvailable * efficiency) -
              1e-9
          )
        : 0;

    let actualCapacity = null;
    let ownActualCapacity = null;
    if (
      measured &&
      actualSeconds > 0 &&
      processAvailable > 0 &&
      capacityStaff > 0
    ) {
      ownActualCapacity =
        (capacityStaff * parallel * processAvailable * efficiencyFactor) /
        actualSeconds;
      actualCapacity =
        upstreamActualCapacity === Infinity
          ? ownActualCapacity
          : upstreamActualCapacity == null
            ? null
            : Math.min(upstreamActualCapacity, ownActualCapacity);
      upstreamActualCapacity = actualCapacity;
    } else {
      upstreamActualCapacity = null;
    }

    const processKey = String(
      process.plan_process_id ?? process.process_id ?? process.id ?? ''
    );
    byProcess[processKey] = {
      process_key: processKey,
      hasActual: actualSeconds > 0,
      measured,
      actual_seconds: round2(actualSeconds),
      actual_top_seconds: round2(actualTopSeconds),
      actual_bottom_seconds: round2(actualBottomSeconds),
      good_quantity: goodQuantity,
      records,
      current_staff: currentStaff,
      required_staff: requiredStaff,
      available_seconds: round2(processAvailable),
      overtime_seconds: round2(overtimeSeconds),
      parallel,
      use_machine: useMachine ? 1 : 0,
      own_actual_capacity:
        ownActualCapacity == null ? null : round2(ownActualCapacity),
      actual_capacity: actualCapacity == null ? null : round2(actualCapacity),
      meets_target:
        measured && target > 0
          ? ownActualCapacity != null && ownActualCapacity + 1e-9 >= target
          : null,
    };
  }

  if (
    sorted.length > 0 &&
    measuredCount === sorted.length &&
    netAvailable > 0
  ) {
    const capacities = sorted
      .map((process) => {
        const key = String(
          process.plan_process_id ?? process.process_id ?? process.id ?? ''
        );
        return byProcess[key]?.actual_capacity;
      })
      .filter((value) => value != null);
    if (capacities.length === sorted.length) {
      lineCapacity = Math.floor(Math.min(...capacities));
      const bottleneck = sorted.find((process) => {
        const key = String(
          process.plan_process_id ?? process.process_id ?? process.id ?? ''
        );
        return byProcess[key]?.actual_capacity === Math.min(...capacities);
      });
      bottleneckProcessId = bottleneck
        ? String(
            bottleneck.plan_process_id ??
              bottleneck.process_id ??
              bottleneck.id ??
              ''
          )
        : null;
    }
  }

  return {
    byProcess,
    measuredCount,
    totalCount: sorted.length,
    complete: sorted.length > 0 && measuredCount === sorted.length,
    lineCapacity,
    bottleneckProcessId,
  };
}

export function buildHoursScenario(plan, hours, departments, processes) {
  return calculateLineBalance({
    plan: createPlanScenario(plan, hours),
    departments,
    processes,
  });
}

export function createPlanScenario(plan, hours) {
  const gross = Math.max(0, toNumber(plan?.gross_available_seconds, 0));
  const breakSeconds = Math.max(0, toNumber(plan?.break_seconds, 0));
  const lossRatio = gross > 0 ? breakSeconds / gross : 0;
  const scenarioGross = hours * 3600;

  return {
    ...plan,
    gross_available_seconds: scenarioGross,
    break_seconds: scenarioGross * lossRatio,
    planned_nonproduction_seconds: Math.max(
      0,
      toNumber(plan?.planned_nonproduction_seconds, 0)
    ),
  };
}

export function formatNumber(value, maximumFractionDigits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('vi-VN', { maximumFractionDigits });
}

export function formatDuration(seconds) {
  const n = Math.max(0, Number(seconds) || 0);
  if (n >= 3600) {
    return `${formatNumber(n / 3600, 2)} giờ`;
  }
  if (n >= 60) {
    return `${formatNumber(n / 60, 1)} phút`;
  }
  return `${formatNumber(n, 1)} giây`;
}

/**
 * Rút gọn số giây để nhét vào thanh bar hẹp.
 * compact = false → "120s" / "2m" / "1.2h"
 * compact = true  → "120"  / "2"  / "1.2" (bỏ đơn vị khi quá chật)
 */
export function formatCompactSeconds(seconds, compact = false) {
  const n = Math.max(0, Number(seconds) || 0);
  let text;
  if (n >= 3600) {
    text = `${formatNumber(n / 3600, 1)}h`;
  } else if (n >= 60) {
    text = `${formatNumber(n / 60, 1)}m`;
  } else {
    text = `${Math.round(n)}s`;
  }
  return compact ? text.replace(/[smh]$/, '') : text;
}

export function planLossPercent(plan) {
  const gross = Math.max(0, toNumber(plan?.gross_available_seconds, 0));
  const net = Math.max(0, toNumber(plan?.net_available_seconds, 0));
  if (gross <= 0) return 0;
  return round2(((gross - net) / gross) * 100);
}

export function periodsToDays(periodType, value) {
  return String(periodType || 'DAY').toUpperCase() === 'SHIFT'
    ? Math.max(0, Number(value) || 0) / 3
    : Math.max(0, Number(value) || 0);
}
