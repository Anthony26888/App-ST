const round2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
};

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const toPositiveNumber = (value, fallback = 0) => {
  const n = toNumber(value, fallback);
  return n > 0 ? n : fallback;
};

const sortBySequence = (items = []) =>
  [...items].sort(
    (a, b) =>
      toNumber(a.sequence, 0) - toNumber(b.sequence, 0) ||
      toNumber(a.id, 0) - toNumber(b.id, 0),
  );

function statusFromCapacity(capacity, target) {
  const cap = toNumber(capacity, 0);
  const tg = toNumber(target, 0);
  if (tg <= 0) return "NO_DATA";
  if (cap >= tg) return "OK";
  if (cap >= tg * 0.9) return "WARNING";
  return "ERROR";
}

function feasibilityFromStatus(status) {
  if (status === "OK") return "FEASIBLE";
  if (status === "WARNING") return "AT_RISK";
  if (status === "ERROR") return "INFEASIBLE";
  return "NO_DATA";
}

function computeStationTimes(process, stations, basisMode) {
  const items = sortBySequence(stations);
  const referenceSeconds = items.map((station) =>
    toPositiveNumber(station.reference_actual_seconds, 0),
  );
  const referenceTotal = referenceSeconds.reduce((sum, value) => sum + value, 0);
  const overrideTotal = toPositiveNumber(
    process.actual_total_seconds_per_pcs,
    0,
  );
  const mode = String(basisMode || "STANDARD").toUpperCase() === "ACTUAL"
    ? "ACTUAL"
    : "STANDARD";

  return items.map((station, index) => {
    const standard = toPositiveNumber(station.standard_time_seconds, 0);
    const reference = referenceSeconds[index] || standard;
    // Chế độ BATCH: TG khai báo cho cả lô → quy đổi về giây/pcs
    const isBatch =
      String(station.measurement_mode || "PER_PCS").toUpperCase() === "BATCH";
    const divisor = isBatch ? Math.max(1, toNumber(station.batch_size, 1)) : 1;
    const standardPerPiece = standard / divisor;
    const referencePerPiece = reference / divisor;

    if (mode === "STANDARD") {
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
                String(item.measurement_mode || "PER_PCS").toUpperCase() ===
                "BATCH";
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
  const needs = needList.map((value) => Math.max(0, Math.ceil(toNumber(value))));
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
        const ratio =
          toNumber(needList[index]) / Math.max(1, count);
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

function calculatePlan({ plan, departments = [], processes = [] }) {
  const target = toPositiveNumber(plan?.target_quantity, 0);
  const netAvailable = Math.max(
    0,
    toNumber(plan?.gross_available_seconds, 0) -
      toNumber(plan?.break_seconds, 0) -
      toNumber(plan?.planned_nonproduction_seconds, 0),
  );
  const efficiencyPercent = Math.max(
    0,
    toNumber(plan?.efficiency_percent, 100),
  );
  const efficiency = efficiencyPercent / 100;
  const taktTime = target > 0 && netAvailable > 0 ? netAvailable / target : 0;
  const effectiveTakt = taktTime * efficiency;
  const basisMode =
    String(plan?.basis_mode || "STANDARD").toUpperCase() === "ACTUAL"
      ? "ACTUAL"
      : "STANDARD";
  const availableByDept = new Map(
    (departments || []).map((item) => [
      toNumber(item.department_id, 0),
      Math.max(0, toNumber(item.available_manpower, 0)),
    ]),
  );

  let totalRequired = 0;
  let totalAllocated = 0;
  let totalOvertime = 0;
  let preparationSecondsTotal = 0;
  let planCapacity = Infinity;
  let bottleneck = null;
  let upstreamCapacity = Infinity;
  let upstreamActualCapacity = Infinity;

  const processResults = sortBySequence(processes).map((process) => {
    const processStations = sortBySequence(process.stations || []);
    const departmentId = process.department_id != null
      ? toNumber(process.department_id, 0)
      : null;
    const hasDepartment = departmentId != null;
    const departmentAvailable = hasDepartment
      ? availableByDept.get(departmentId) ?? 0
      : toPositiveNumber(process.manual_manpower, 0);
    const manualManpower = toPositiveNumber(process.manual_manpower, 0);
    const useMachine = Number(process.use_machine) === 1;
    const isPreparation =
      String(process.work_type || "").toUpperCase() === "PREPARATION";
    const overtimeSeconds = Math.max(0, toNumber(process.overtime_seconds, 0));
    const processAvailable = netAvailable + overtimeSeconds;

    // Mỗi công đoạn là một đơn vị cân bằng duy nhất: cộng gộp toàn bộ
    // thời gian các trạm con hiện có, không tách thêm trạm/quy trình.
    const computedStationTimes = computeStationTimes(
      process,
      processStations,
      basisMode,
    );
    const totalSeconds = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.seconds),
      0,
    );
    const totalStandard = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.standard),
      0,
    );
    const totalReference = computedStationTimes.reduce(
      (sum, item) => sum + Math.max(0, item.reference),
      0,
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
      "Công đoạn";
    const parallel = Math.max(
      1,
      Math.trunc(toNumber(baseStation.parallel_capacity, 1)) || 1,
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
              1e-9,
          )
        : 0;

    const [allocated] = allocateManpower(
      [required],
      useMachine ? 0 : manualManpower,
      departmentAvailable,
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
    if (!isPreparation && processCapacity < planCapacity) {
      planCapacity = processCapacity;
      bottleneck = {
        process_name: process.process_name || process.name || "",
        station_name: stationResult.station_name,
        capacity_quantity: round2(processCapacity),
      };
    }

    return {
      plan_process_id: process.id,
      process_id: process.process_id,
      process_name: process.process_name || process.name || "",
      department_id: departmentId,
      department_name: process.department_name || "",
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
      work_type: process.work_type || (useMachine ? "MACHINE" : "MANUAL"),
      is_preparation: isPreparation ? 1 : 0,
      one_time_seconds: round2(oneTimeSeconds),
      available_seconds: round2(processAvailable),
      overtime_seconds: round2(overtimeSeconds),
      actual_total_seconds_per_pcs: round2(
        process.actual_total_seconds_per_pcs,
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
      })),
    )
    .filter((station) => !station.is_preparation)
    .reduce(
      (best, station) =>
        !best || station.capacity_quantity < best.capacity_quantity
          ? station
          : best,
      null,
    );

  if (planBottleneck) {
    const bottleneckStation = processResults
      .flatMap((process) => process.stations)
      .find((station) => station.station_key === planBottleneck.station_key);
    if (bottleneckStation) bottleneckStation.is_bottleneck = true;
    bottleneck = {
      process_name: planBottleneck.process_name,
      station_name: planBottleneck.station_name,
      capacity_quantity: planBottleneck.capacity_quantity,
    };
  }

  const orderQuantity = Math.max(0, toNumber(plan?.order_quantity, 0));
  const dailyOutput = Math.max(
    0,
    Math.min(target || 0, planCapacity || 0),
  );
  const productionDays =
    orderQuantity > 0 && dailyOutput > 0
      ? Math.ceil(orderQuantity / dailyOutput)
      : 0;
  const preparationAvailableSeconds = Math.max(
    1,
    netAvailable * (efficiency > 0 ? efficiency : 1),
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
    bottleneck,
    processes: processResults,
  };
}

/**
 * Tổng hợp số liệu thực tế (production_actuals) theo trạm.
 * Dùng cho báo cáo hiệu suất thực tế và đối chiếu kế hoạch.
 */
function summarizeActuals(actuals = []) {
  const summary = new Map();

  for (const row of actuals || []) {
    const key = row.plan_station_id ?? "none";
    if (!summary.has(key)) {
      summary.set(key, {
        plan_station_id: row.plan_station_id ?? null,
        station_name: row.station_name || "",
        process_name: row.process_name || "",
        quantity_completed: 0,
        defect_quantity: 0,
        processing_seconds: 0,
        top_processing_seconds: 0,
        bottom_processing_seconds: 0,
        setup_seconds: 0,
        downtime_seconds: 0,
        records: 0,
      });
    }
    const item = summary.get(key);
    item.quantity_completed += Math.max(
      0,
      Math.trunc(toNumber(row.quantity_completed, 0)),
    );
    item.defect_quantity += Math.max(
      0,
      Math.trunc(toNumber(row.defect_quantity, 0)),
    );
    item.processing_seconds += Math.max(
      0,
      toNumber(row.processing_seconds, 0),
    );
    item.top_processing_seconds += Math.max(
      0,
      toNumber(row.top_processing_seconds, 0),
    );
    item.bottom_processing_seconds += Math.max(
      0,
      toNumber(row.bottom_processing_seconds, 0),
    );
    item.setup_seconds += Math.max(0, toNumber(row.setup_seconds, 0));
    item.downtime_seconds += Math.max(0, toNumber(row.downtime_seconds, 0));
    item.records += 1;
  }

  return [...summary.values()].map((item) => {
    const good = Math.max(0, item.quantity_completed - item.defect_quantity);
    const totalSeconds =
      item.processing_seconds + item.setup_seconds + item.downtime_seconds;
    const secondsPerPiece =
      good > 0 ? totalSeconds / good : 0;
    const topSecondsPerPiece =
      good > 0 ? item.top_processing_seconds / good : 0;
    const bottomSecondsPerPiece =
      good > 0 ? item.bottom_processing_seconds / good : 0;
    return {
      ...item,
      quantity_completed: item.quantity_completed,
      good_quantity: good,
      defect_quantity: item.defect_quantity,
      defect_rate:
        item.quantity_completed > 0
          ? round2((item.defect_quantity / item.quantity_completed) * 100)
          : 0,
      processing_seconds: round2(item.processing_seconds),
      top_processing_seconds: round2(item.top_processing_seconds),
      bottom_processing_seconds: round2(item.bottom_processing_seconds),
      setup_seconds: round2(item.setup_seconds),
      downtime_seconds: round2(item.downtime_seconds),
      seconds_per_piece: round2(secondsPerPiece),
      top_seconds_per_piece: round2(topSecondsPerPiece),
      bottom_seconds_per_piece: round2(bottomSecondsPerPiece),
    };
  });
}

/**
 * Tổng hợp downtime theo lý do.
 */
function summarizeDowntime(rows = []) {
  const summary = new Map();
  for (const row of rows || []) {
    const reason = row.reason_code || "KHAC";
    if (!summary.has(reason)) {
      summary.set(reason, {
        reason_code: reason,
        duration_seconds: 0,
        quantity_affected: 0,
        events: 0,
      });
    }
    const item = summary.get(reason);
    item.duration_seconds += Math.max(
      0,
      toNumber(row.duration_seconds, 0),
    );
    item.quantity_affected += Math.max(
      0,
      Math.trunc(toNumber(row.quantity_affected, 0)),
    );
    item.events += 1;
  }
  return [...summary.values()].map((item) => ({
    ...item,
    duration_seconds: round2(item.duration_seconds),
  }));
}

module.exports = {
  calculatePlan,
  statusFromCapacity,
  feasibilityFromStatus,
  summarizeActuals,
  summarizeDowntime,
  round2,
  toNumber,
};
