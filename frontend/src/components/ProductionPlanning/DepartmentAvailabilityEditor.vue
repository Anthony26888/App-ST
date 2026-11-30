<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-account-hard-hat-outline" />
        <div class="text-subtitle-1 font-weight-bold">
          Nhân lực khả dụng theo phòng ban
        </div>
        <v-chip size="small" variant="tonal" color="primary">
          Tổng {{ formatNumber(totalAvailable, 0) }} người
        </v-chip>
        <v-spacer />
        <span class="text-caption text-medium-emphasis">
          Số người huy động được trong kỳ
        </span>
      </div>

      <v-row v-if="departments.length" dense>
        <v-col
          v-for="department in departments"
          :key="department.department_id"
          cols="12"
          sm="6"
          md="4"
          lg="3"
        >
          <v-text-field
            :model-value="derivedValue(department)"
            :label="department.department_name || 'Phòng ban'"
            type="number"
            min="0"
            step="1"
            density="compact"
            variant="outlined"
            hide-details
            suffix="người"
            prepend-inner-icon="mdi-account-group-outline"
            :disabled="disabled"
            :readonly="isDerived(department)"
            :hint="isDerived(department) ? 'Tự tính từ danh mục nhân sự' : ''"
            :persistent-hint="isDerived(department)"
            @update:model-value="onUpdate(department, $event)"
          />
        </v-col>
      </v-row>

      <div v-else class="text-caption text-medium-emphasis">
        Kế hoạch chưa gắn phòng ban.
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber, toNumber } from "@/utils/productionPlanning.js";

const props = defineProps({
  departments: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
  employeeCounts: { type: Object, default: () => ({}) },
});

const emit = defineEmits(["update:availability"]);

const totalAvailable = computed(() =>
  props.departments.reduce(
    (sum, department) =>
      sum + Math.max(0, toNumber(derivedValue(department))),
    0,
  ),
);

function isDerived(department) {
  const key = String(department.department_id ?? "");
  return props.employeeCounts[key] !== undefined;
}

function derivedValue(department) {
  return isDerived(department)
    ? props.employeeCounts[String(department.department_id)]
    : department.available_manpower;
}

function onUpdate(department, value) {
  emit("update:availability", {
    department_id: department.department_id,
    value: Math.max(0, toNumber(value)),
  });
}
</script>
