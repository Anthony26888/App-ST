<template>
  <div class="flow-board">
    <template
      v-for="(department, index) in departmentCards"
      :key="department.key"
    >
      <v-card
        variant="flat"
        border
        class="flow-card rounded-xl"
        :class="[
          `flow-card--${statusVariant(department.status)}`,
          { 'flow-card--selected': department.selected },
        ]"
        @click="emit('select', department.lastProcess)"
      >
        <v-card-text class="pa-3">
          <div class="d-flex align-center justify-space-between ga-2">
            <div class="min-width-0">
              <div class="text-subtitle-2 font-weight-bold text-truncate">
                {{ department.name }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ department.processCount }} công đoạn
              </div>
            </div>
            <v-chip
              size="x-small"
              variant="tonal"
              :color="statusColor(department.status)"
            >
              {{ statusLabel(department.status) }}
            </v-chip>
          </div>

          <div class="flow-metrics">
            <div class="flow-metric">
              <div class="flow-metric__label">
                Tổng TG cần
              </div>
              <div class="flow-metric__value">
                {{ formatNumber(department.plannedSeconds, 0) }}
                <span class="flow-metric__unit">s/pcs</span>
              </div>
            </div>
            <div class="flow-metric">
              <div class="flow-metric__label">
                Nhân lực
              </div>
              <div class="flow-metric__value">
                {{ department.allocated }}/{{ department.required }}
              </div>
              <div
                v-if="department.shortage > 0"
                class="flow-metric__hint"
              >
                Thiếu {{ department.shortage }}
              </div>
            </div>
            <div class="flow-metric flow-metric--pcs">
              <div class="flow-metric__label">
                NL thực tế dây chuyền
              </div>
              <div class="flow-metric__value">
                {{ department.achievedPcsText }}
                <span
                  v-if="department.achievedPcs !== null"
                  class="flow-metric__unit"
                >
                  pcs/kỳ
                </span>
              </div>
            </div>
          </div>
        </v-card-text>
      </v-card>

      <div
        v-if="index < departmentCards.length - 1"
        class="flow-connector"
        aria-hidden="true"
      >
        <v-icon
          icon="mdi-chevron-right"
          size="24"
        />
      </div>
    </template>

    <v-card
      v-if="!departmentCards.length"
      variant="flat"
      border
      class="rounded-xl flex-grow-1"
    >
      <v-card-text class="text-center py-10 text-medium-emphasis">
        <v-icon
          size="42"
          icon="mdi-vector-polyline"
          class="mb-2"
        />
        <div class="text-subtitle-1 font-weight-bold">
          Chưa có công đoạn trong kế hoạch
        </div>
        <div class="text-caption">
          Thêm công đoạn để bắt đầu cân bằng chuyền.
        </div>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup>
import { computed } from "vue";
import {
  PROCESS_STATUS_LABEL,
  formatNumber,
  toNumber,
} from "@/utils/productionPlanning.js";

const props = defineProps({
  processes: { type: Array, default: () => [] },
  selectedProcessId: { type: [Number, String], default: null },
  actualMetrics: { type: Object, default: () => ({}) },
});

const emit = defineEmits(["select"]);

const STATUS_COLOR = {
  OK: "success",
  WARNING: "warning",
  ERROR: "error",
  NO_DATA: "grey",
};

const STATUS_SEVERITY = {
  OK: 0,
  WARNING: 1,
  NO_DATA: 2,
  ERROR: 3,
};

function statusColor(status) {
  return STATUS_COLOR[status] || "grey";
}

function statusVariant(status) {
  return status === "NO_DATA" ? "no-data" : String(status || "no-data").toLowerCase();
}

function statusLabel(status) {
  return PROCESS_STATUS_LABEL[status] || status || "Chưa có dữ liệu";
}

function worseStatus(current, next) {
  return (STATUS_SEVERITY[next] ?? 0) > (STATUS_SEVERITY[current] ?? 0)
    ? next
    : current;
}

function departmentKey(process) {
  if (process.department_id != null) return `id-${process.department_id}`;
  return `name-${process.department_name || "Chưa gán phòng ban"}`;
}

function processKeyOf(process) {
  return String(
    process?.plan_process_id ?? process?.process_id ?? process?.id ?? ""
  );
}

const departmentCards = computed(() => {
  const sorted = [...(props.processes || [])].sort(
    (a, b) =>
      toNumber(a.sequence, 0) - toNumber(b.sequence, 0) ||
      toNumber(a.plan_process_id, 0) - toNumber(b.plan_process_id, 0),
  );
  const groups = new Map();

  for (const process of sorted) {
    const key = departmentKey(process);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: process.department_name || "Chưa gán phòng ban",
        required: 0,
        allocated: 0,
        plannedSeconds: 0,
        status: "OK",
        processes: [],
      });
    }
    const group = groups.get(key);
    group.required += toNumber(process.required_manpower, 0);
    group.allocated += toNumber(process.allocated_manpower, 0);
    group.status = worseStatus(group.status, process.status);
    group.plannedSeconds += (process.stations || []).reduce(
      (sum, station) => sum + toNumber(station.planning_time_seconds, 0),
      0,
    );
    group.processes.push(process);
  }

  return [...groups.values()].map((group) => {
    const lastProcess = group.processes[group.processes.length - 1];
    const actual =
      props.actualMetrics?.byProcess?.[processKeyOf(lastProcess)] || null;
    const achievedPcs =
      actual?.hasActual && actual?.actual_capacity != null
        ? toNumber(actual.actual_capacity, 0)
        : null;
    return {
      ...group,
      processCount: group.processes.length,
      shortage: Math.max(0, group.required - group.allocated),
      lastProcess,
      achievedPcs,
      achievedPcsText:
        achievedPcs === null ? "—" : formatNumber(achievedPcs, 0),
      selected: group.processes.some(
        (process) =>
          String(process.plan_process_id) === String(props.selectedProcessId),
      ),
    };
  });
});
</script>

<style scoped>
.flow-board {
  display: flex;
  align-items: stretch;
  gap: 4px;
  overflow-x: auto;
  padding: 2px 2px 10px;
}

.flow-card {
  flex: 0 0 236px;
  border-top: 4px solid rgb(var(--v-theme-grey));
  cursor: pointer;
  transition:
    transform 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.flow-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.08);
}

.flow-card--ok {
  border-top-color: rgb(var(--v-theme-success));
}

.flow-card--warning {
  border-top-color: rgb(var(--v-theme-warning));
}

.flow-card--error {
  border-top-color: rgb(var(--v-theme-error));
}

.flow-card--no-data {
  border-top-color: rgb(var(--v-theme-grey));
}

.flow-card--selected {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 2px rgba(var(--v-theme-primary), 0.24);
}

.flow-connector {
  display: flex;
  align-items: center;
  color: rgba(var(--v-theme-on-surface), 0.4);
}

.min-width-0 {
  min-width: 0;
}

.flow-metrics {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 8px;
  margin-top: 12px;
}

.flow-metric {
  min-width: 0;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.flow-metric__label {
  font-size: 0.68rem;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), 0.62);
}

.flow-metric__value {
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.flow-metric__unit {
  margin-left: 2px;
  font-size: 0.7rem;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), 0.62);
}

.flow-metric__hint {
  margin-top: 2px;
  font-size: 0.68rem;
  color: rgb(var(--v-theme-error));
}

.flow-metric--pcs {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
