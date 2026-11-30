<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-table-clock" />
        <div class="text-subtitle-1 font-weight-bold">
          So sánh kịch bản thời gian
        </div>
        <v-spacer />
        <span class="text-caption text-medium-emphasis">
          Chỉ so sánh năng lực, không lập lịch theo giờ
        </span>
      </div>

      <div class="table-wrap">
        <v-table density="compact" class="scenario-table">
          <thead>
            <tr>
              <th class="text-left">Số giờ</th>
              <th class="text-right">Takt hiệu dụng</th>
              <th class="text-right">Người cần</th>
              <th class="text-right">Đủ người</th>
              <th class="text-right">Năng lực/ngày</th>
              <th class="text-right">Ngày hoàn thành</th>
              <th class="text-left">Kết quả</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.hours"
              class="scenario-row"
              :class="{ 'scenario-row--active': row.hours === currentHours }"
              @click="$emit('select-hours', row.hours)"
            >
              <td class="text-left font-weight-bold">{{ row.hours }}h</td>
              <td class="text-right">
                {{ formatNumber(row.calculation.effective_takt_seconds, 1) }}s
              </td>
              <td class="text-right">
                {{ row.calculation.total_required_manpower }}
              </td>
              <td class="text-right">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="
                    row.calculation.shortage_manpower > 0
                      ? 'warning'
                      : 'success'
                  "
                >
                  {{
                    row.calculation.shortage_manpower > 0
                      ? `Thiếu ${row.calculation.shortage_manpower}`
                      : "Đủ"
                  }}
                </v-chip>
              </td>
              <td class="text-right">
                {{ formatNumber(row.calculation.capacity_quantity, 0) }}
              </td>
              <td class="text-right">
                {{ row.calculation.days_to_complete || "—" }}
              </td>
              <td class="text-left">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="FEASIBILITY_COLOR[row.calculation.feasibility_status]"
                >
                  {{ FEASIBILITY_LABEL[row.calculation.feasibility_status] }}
                </v-chip>
              </td>
            </tr>
          </tbody>
        </v-table>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed } from "vue";
import {
  FEASIBILITY_COLOR,
  FEASIBILITY_LABEL,
  HOUR_OPTIONS,
  buildHoursScenario,
  formatNumber,
} from "@/utils/productionPlanning.js";

const props = defineProps({
  plan: { type: Object, required: true },
  departments: { type: Array, default: () => [] },
  processes: { type: Array, default: () => [] },
  currentHours: { type: Number, default: 0 },
});

defineEmits(["select-hours"]);

const rows = computed(() =>
  HOUR_OPTIONS.map((hours) => ({
    hours,
    calculation: buildHoursScenario(
      props.plan,
      hours,
      props.departments,
      props.processes,
    ),
  })),
);
</script>

<style scoped>
.table-wrap {
  overflow-x: auto;
}

.scenario-table {
  min-width: 720px;
}

.scenario-table :deep(th) {
  white-space: nowrap;
  font-size: 0.72rem;
}

.scenario-table :deep(td) {
  font-size: 0.78rem;
  white-space: nowrap;
}

.scenario-row {
  cursor: pointer;
}

.scenario-row--active {
  background: rgba(var(--v-theme-primary), 0.08);
}
</style>
