<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-start justify-space-between ga-3">
        <div class="min-width-0">
          <div class="text-caption text-medium-emphasis">
            {{ basisMode === "ACTUAL" ? "Chế độ thực tế" : "Chế độ chuẩn" }}
          </div>
          <div class="text-h6 font-weight-bold">
            {{ processTitle }}
          </div>
          <div class="text-caption text-medium-emphasis mt-1">
            Cần {{ process.required_manpower }} người · Đang phân bổ
            {{ process.allocated_manpower }} người
          </div>
        </div>

        <div class="d-flex flex-wrap align-center justify-end ga-2">
          <v-chip
            size="small"
            variant="tonal"
            :color="workTypeColor"
            prepend-icon="mdi-cog-outline"
          >
            {{ workTypeLabel }}
          </v-chip>
          <v-chip
            size="small"
            variant="tonal"
            :color="statusColor(process.status)"
            prepend-icon="mdi-speedometer"
          >
            Năng lực {{ formatNumber(process.capacity_quantity, 0) }} pcs
          </v-chip>
        </div>
      </div>

      <v-row dense class="mt-3">
        <v-col v-if="basisMode === 'ACTUAL'" cols="12" sm="6" md="3">
          <v-text-field
            :model-value="actualValue"
            label="Tổng TG thực tế"
            type="number"
            min="0"
            step="0.1"
            density="compact"
            variant="outlined"
            hide-details
            suffix="s/pcs"
            prepend-inner-icon="mdi-timer-outline"
            @update:model-value="setActualTotal"
          />
        </v-col>

        <v-col cols="12" sm="6" md="4">
          <div class="text-caption text-medium-emphasis mb-1">
            Nhân lực công đoạn
          </div>
          <div v-if="isMachine" class="d-flex align-center ga-2">
            <v-chip size="small" variant="tonal" color="info">
              Cố định 1 nhân viên
            </v-chip>
          </div>
          <div v-else class="d-flex align-center ga-2">
            <v-btn
              icon="mdi-minus"
              size="small"
              variant="tonal"
              :disabled="manualValue <= 0"
              @click="stepManual(-1)"
            />
            <v-text-field
              :model-value="manualValue"
              type="number"
              min="0"
              step="1"
              density="compact"
              variant="outlined"
              hide-details
              class="manual-input"
              suffix="người"
              @update:model-value="setManual"
            />
            <v-btn
              icon="mdi-plus"
              size="small"
              variant="tonal"
              :disabled="manualValue >= maxManual"
              @click="stepManual(1)"
            />
          </div>
          <div class="text-caption text-medium-emphasis mt-1">
            {{
              isMachine
                ? "Công đoạn sử dụng máy: không tăng nhân viên, không áp dụng hiệu suất"
                : manualOverride
                  ? "Đang dùng số người nhập tay"
                  : `Đang tự động phân bổ ${process.allocated_manpower} người`
            }}
          </div>
        </v-col>

        <v-col cols="12" md="5" class="d-flex align-end flex-wrap ga-2">
          <template v-if="!isMachine">
            <v-btn
              variant="tonal"
              color="primary"
              size="small"
              prepend-icon="mdi-auto-fix"
              @click="clearManual"
            >
              Tự động
            </v-btn>
            <v-btn
              variant="text"
              size="small"
              prepend-icon="mdi-restore"
              @click="clearAll"
            >
              Xóa nhập
            </v-btn>
          </template>
          <v-spacer />
          <span class="text-caption text-medium-emphasis">
            Có sẵn {{ formatNumber(process.available_manpower, 0) }} người
          </span>
        </v-col>
      </v-row>

      <div class="text-caption text-medium-emphasis mt-2">
        <template v-if="basisMode === 'ACTUAL'">
          TG thực tế được cộng gộp cho toàn công đoạn.
        </template>
        <template v-else>
          Đang dùng tổng TG chuẩn của công đoạn. Chuyển sang “Thực tế” để nhập
          tổng thời gian đo được.
        </template>
      </div>

      <div class="table-wrap mt-3">
        <v-table density="compact" class="detail-table">
          <thead>
            <tr>
              <th class="text-left">Công đoạn</th>
              <th class="text-right">Tỷ trọng</th>
              <th class="text-right">TG chuẩn</th>
              <th class="text-right">TG tham chiếu</th>
              <th class="text-right">TG tính toán</th>
              <th class="text-right">Cần</th>
              <th class="text-right">Phân bổ</th>
              <th class="text-right">CT / người</th>
              <th class="text-right">Năng lực / ngày</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="station in process.stations"
              :key="station.plan_station_id ?? station.station_key"
              :class="{ 'bottleneck-row': station.is_bottleneck }"
            >
              <td class="text-left">
                <div class="font-weight-medium">
                  {{ station.station_name }}
                </div>
                <v-chip
                  v-if="station.is_bottleneck"
                  size="x-small"
                  color="error"
                  variant="tonal"
                  class="mt-1"
                >
                  Cổ chai
                </v-chip>
              </td>
              <td class="text-right">
                {{ formatNumber(station.weight_percent, 1) }}%
              </td>
              <td class="text-right">
                {{ formatNumber(station.standard_time_seconds, 1) }}s
              </td>
              <td class="text-right">
                {{ formatNumber(station.reference_actual_seconds, 1) }}s
              </td>
              <td class="text-right font-weight-medium">
                {{ formatNumber(station.planning_time_seconds, 1) }}s
              </td>
              <td class="text-right">{{ station.required_manpower }}</td>
              <td class="text-right">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="
                    station.allocated_manpower < station.required_manpower
                      ? 'error'
                      : 'success'
                  "
                >
                  {{ station.allocated_manpower }}
                </v-chip>
                <span
                  v-if="station.shortage_manpower > 0"
                  class="text-error text-caption ms-1"
                >
                  -{{ station.shortage_manpower }}
                </span>
              </td>
              <td class="text-right">
                {{ formatNumber(station.cycle_per_person_seconds, 1) }}s
              </td>
              <td class="text-right">
                {{ formatNumber(station.capacity_quantity, 0) }}
              </td>
            </tr>
            <tr v-if="!process.stations.length">
              <td colspan="9" class="text-center py-6 text-medium-emphasis">
                Công đoạn chưa có dữ liệu thời gian
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td class="font-weight-bold">Tổng</td>
              <td class="text-right font-weight-bold">100%</td>
              <td colspan="4"></td>
              <td class="text-right font-weight-bold">
                {{ process.allocated_manpower }}
              </td>
              <td class="text-right font-weight-bold">—</td>
              <td class="text-right font-weight-bold">
                {{ formatNumber(process.capacity_quantity, 0) }}
              </td>
            </tr>
          </tfoot>
        </v-table>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber, toNumber } from "@/utils/productionPlanning.js";

const props = defineProps({
  process: { type: Object, required: true },
  override: { type: Object, default: () => ({}) },
  basisMode: { type: String, default: "STANDARD" },
});

const emit = defineEmits(["update:override"]);

const STATUS_COLOR = {
  OK: "success",
  WARNING: "warning",
  ERROR: "error",
  NO_DATA: "grey",
};

const WORK_TYPE_LABEL = {
  MANUAL: "Thủ công",
  MACHINE: "Sử dụng máy",
  PREPARATION: "Chuẩn bị",
};

const WORK_TYPE_COLOR = {
  MANUAL: "primary",
  MACHINE: "secondary",
  PREPARATION: "warning",
};

const manualOverride = computed(
  () =>
    props.override.manual_manpower !== undefined &&
    props.override.manual_manpower !== null,
);

const manualValue = computed(() => {
  const value = manualOverride.value
    ? props.override.manual_manpower
    : props.process.allocated_manpower;
  return Math.max(0, Math.floor(toNumber(value)));
});

const actualValue = computed(() => {
  const value =
    props.override.actual_total_seconds_per_pcs === undefined
      ? props.process.actual_total_seconds_per_pcs
      : props.override.actual_total_seconds_per_pcs;
  return toNumber(value) > 0 ? toNumber(value) : "";
});

const processTitle = computed(() => {
  const department = props.process.department_name || "Chưa gán phòng ban";
  const name = props.process.process_name || "Chi tiết công đoạn";
  return `${department} - ${name}`;
});

const isMachine = computed(() => toNumber(props.process.use_machine) === 1);

const workTypeCode = computed(() => {
  const value = String(props.process.work_type || "").toUpperCase();
  if (WORK_TYPE_LABEL[value]) return value;
  return isMachine.value ? "MACHINE" : "MANUAL";
});

const workTypeLabel = computed(() => WORK_TYPE_LABEL[workTypeCode.value]);
const workTypeColor = computed(() => WORK_TYPE_COLOR[workTypeCode.value]);

const maxManual = computed(() => {
  const available =
    toNumber(props.process.available_manpower) > 0
      ? toNumber(props.process.available_manpower)
      : Math.max(1, toNumber(props.process.allocated_manpower));
  return Math.max(1, Math.floor(available));
});

function statusColor(status) {
  return STATUS_COLOR[status] || "grey";
}

function patchOverride(key, value) {
  const next = { ...props.override };
  if (value === undefined) delete next[key];
  else next[key] = value;
  emit("update:override", next);
}

function setManual(value) {
  const text = String(value ?? "").trim();
  patchOverride(
    "manual_manpower",
    text === "" ? null : Math.max(0, Math.floor(toNumber(text))),
  );
}

function setActualTotal(value) {
  const text = String(value ?? "").trim();
  patchOverride(
    "actual_total_seconds_per_pcs",
    text === "" ? null : Math.max(0, toNumber(text)),
  );
}

function stepManual(delta) {
  const current =
    manualValue.value > 0
      ? manualValue.value
      : Math.floor(toNumber(props.process.allocated_manpower));
  const next = Math.min(
    maxManual.value,
    Math.max(0, current + Number(delta)),
  );
  patchOverride("manual_manpower", next);
}

function clearManual() {
  const next = { ...props.override };
  delete next.manual_manpower;
  emit("update:override", next);
}

function clearAll() {
  emit("update:override", {});
}
</script>

<style scoped>
.min-width-0 {
  min-width: 0;
}

.manual-input {
  max-width: 120px;
}

.table-wrap {
  overflow-x: auto;
}

.detail-table {
  min-width: 780px;
}

.detail-table :deep(th) {
  white-space: nowrap;
  font-size: 0.72rem;
}

.detail-table :deep(td) {
  font-size: 0.78rem;
  white-space: nowrap;
}

.detail-table :deep(tfoot td) {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.bottleneck-row {
  background: rgba(var(--v-theme-error), 0.08);
}
</style>
