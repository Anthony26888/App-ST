<template>
  <v-card variant="flat" border class="rounded-xl h-100">
    <v-card-text class="pa-4">
      <div class="d-flex align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-account-multiple-check-outline" />
        <div class="text-subtitle-1 font-weight-bold">
          Nhân lực theo phòng ban
        </div>
        <v-spacer />
        <v-btn
          v-if="showAutoAssign"
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="mdi-account-multiple-plus-outline"
          class="text-caption"
          :disabled="disabled"
          @click="emit('autoAssign')"
        >
          Tự động phân bổ
        </v-btn>
      </div>

      <div v-if="rows.length" class="d-flex flex-column ga-3">
        <div v-for="row in rows" :key="row.key">
          <div class="d-flex align-center justify-space-between ga-2">
            <div class="min-width-0">
              <div class="text-body-2 font-weight-medium text-truncate">
                {{ row.name }}
              </div>
              <div class="text-caption text-medium-emphasis">
                Có sẵn {{ formatNumber(row.available, 0) }} · Cần
                {{ row.required }} · Phân bổ {{ row.allocated }}
              </div>
            </div>
            <v-chip
              size="x-small"
              variant="tonal"
              :color="row.shortage > 0 ? 'warning' : 'success'"
            >
              {{ row.shortage > 0 ? `Thiếu ${row.shortage}` : "Đủ" }}
            </v-chip>
          </div>
          <v-progress-linear
            :model-value="row.percent"
            :color="row.shortage > 0 ? 'warning' : 'success'"
            height="7"
            rounded
            class="mt-1"
          />
        </div>
      </div>

      <div v-else class="text-caption text-medium-emphasis py-6 text-center">
        Chưa có dữ liệu nhân lực.
      </div>

      <v-divider class="my-3" />

      <div class="d-flex align-center justify-space-between text-caption">
        <span class="text-medium-emphasis">Tổng phân bổ / cần</span>
        <span class="font-weight-bold">
          {{ totalAllocated }} / {{ totalRequired }} người
        </span>
      </div>

      <div
        v-if="allocations.length"
        class="d-flex align-center justify-space-between text-caption mt-1"
      >
        <span class="text-medium-emphasis">Đã gán tên nhân sự</span>
        <span class="font-weight-bold">
          {{ uniqueEmployees }} người trên {{ allocations.length }} phân công
        </span>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber } from "@/utils/productionPlanning.js";

const props = defineProps({
  processes: { type: Array, default: () => [] },
  showAutoAssign: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  allocations: { type: Array, default: () => [] },
});

const emit = defineEmits(["autoAssign"]);

const uniqueEmployees = computed(() => {
  const ids = new Set(
    props.allocations
      .map((row) => row.employee_master_id ?? row.employee_id)
      .filter((id) => id != null),
  );
  return ids.size;
});

const rows = computed(() => {
  const map = new Map();

  for (const process of props.processes || []) {
    const key = process.department_id ?? "none";
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: process.department_name || "Chưa gán phòng ban",
        available: Number(process.available_manpower) || 0,
        required: 0,
        allocated: 0,
      });
    }
    const row = map.get(key);
    row.required += Number(process.required_manpower) || 0;
    row.allocated += Number(process.allocated_manpower) || 0;
    row.available = Math.max(
      row.available,
      Number(process.available_manpower) || 0,
    );
  }

  return [...map.values()].map((row) => {
    const effective = Math.min(row.available, row.allocated);
    return {
      ...row,
      shortage: Math.max(0, row.required - effective),
      percent:
        row.required > 0
          ? Math.min(100, (effective / row.required) * 100)
          : 100,
    };
  });
});

const totalRequired = computed(() =>
  rows.value.reduce((sum, row) => sum + row.required, 0),
);

const totalAllocated = computed(() =>
  rows.value.reduce((sum, row) => sum + row.allocated, 0),
);
</script>

<style scoped>
.min-width-0 {
  min-width: 0;
}
</style>
