<template>
  <v-dialog
    :model-value="modelValue"
    max-width="660"
    scrollable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="rounded-xl">
      <v-card-title class="d-flex align-start ga-2">
        <div class="min-width-0">
          <div class="text-subtitle-1 font-weight-bold">
            Chọn nhân viên cho công đoạn
          </div>
          <div class="text-caption text-medium-emphasis text-truncate">
            {{ process?.process_name || '' }}
            <template v-if="station?.station_name">
              · {{ station.station_name }}</template
            >
          </div>
        </div>
        <v-spacer />
        <v-btn
          icon="mdi-close"
          variant="text"
          aria-label="Đóng"
          @click="emit('update:modelValue', false)"
        />
      </v-card-title>

      <v-card-text>
        <v-alert type="info" variant="tonal" density="compact" class="mb-3">
          Chỉ hiện nhân sự
          <b>cùng phòng ban</b>
          với công đoạn. Nhân sự đã làm công đoạn khác vẫn được chọn (kiêm
          nhiệm).
        </v-alert>

        <div class="d-flex flex-wrap align-center ga-2 mb-3">
          <v-chip size="small" variant="tonal" color="primary">
            Cần {{ required }} người
          </v-chip>
          <v-chip
            size="small"
            variant="tonal"
            :color="selected.length === required ? 'success' : 'warning'"
          >
            Đã chọn {{ selected.length }}
          </v-chip>
          <v-chip
            v-if="selected.length > required"
            size="small"
            variant="tonal"
            color="warning"
          >
            Vượt {{ selected.length - required }} người
          </v-chip>
          <v-chip
            v-if="selected.length < required"
            size="small"
            variant="tonal"
            color="warning"
          >
            Còn thiếu {{ required - selected.length }} người
          </v-chip>
        </div>

        <div v-if="candidates.length" class="d-flex flex-column ga-2">
          <v-card
            v-for="employee in candidates"
            :key="employee.id"
            :class="[
              'employee-tile',
              { 'employee-tile--selected': selected.includes(employee.id) },
            ]"
            variant="flat"
            border
            ripple
            @click="toggle(employee)"
          >
            <div class="d-flex align-center ga-3 pa-3">
              <v-icon
                :color="selected.includes(employee.id) ? 'primary' : 'grey'"
                :icon="
                  selected.includes(employee.id)
                    ? 'mdi-check-circle'
                    : 'mdi-circle-outline'
                "
                size="24"
              />
              <div class="min-width-0 flex-grow-1">
                <div class="text-body-2 font-weight-medium">
                  {{ employee.name }}
                  <span class="text-caption text-medium-emphasis">
                    · {{ employee.code }}
                  </span>
                </div>
                <div class="d-flex flex-wrap ga-1 mt-1">
                  <v-chip
                    v-for="job in (employee.jobs || []).slice(0, 3)"
                    :key="job.id"
                    size="x-small"
                    variant="tonal"
                    color="teal"
                  >
                    {{ job.name }}
                  </v-chip>
                  <span
                    v-if="(employee.jobs || []).length > 3"
                    class="text-caption text-medium-emphasis"
                  >
                    +{{ employee.jobs.length - 3 }}
                  </span>
                </div>
                <div
                  v-if="otherAssignments(employee).length"
                  class="text-caption text-medium-emphasis mt-1"
                >
                  Đang làm:
                  {{ otherAssignments(employee).join(', ') }}
                </div>
              </div>
              <v-spacer />
              <v-chip
                v-if="otherAssignments(employee).length >= 2"
                size="x-small"
                variant="tonal"
                color="warning"
              >
                Đã kiêm {{ otherAssignments(employee).length }} vị trí
              </v-chip>
            </div>
          </v-card>
        </div>

        <div v-else class="text-caption text-medium-emphasis py-8 text-center">
          Không có nhân sự cùng phòng ban với công đoạn này.
        </div>
      </v-card-text>

      <v-card-actions class="flex-wrap ga-2">
        <div class="text-caption text-medium-emphasis">
          Lựa chọn chỉ áp dụng cho trạm này và được lưu là chỉ định tay.
        </div>
        <v-spacer />
        <ButtonCancel
          :disabled="saving"
          @click="emit('update:modelValue', false)"
        />

        <ButtonSave
          :loading="saving"
          :disabled="locked || !selected.length"
          @click="save"
        />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import ButtonCancel from '../Button-Cancel.vue';
import ButtonSave from '../Button-Save.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  process: { type: Object, default: () => ({}) },
  station: { type: Object, default: () => ({}) },
  employees: { type: Array, default: () => [] },
  allocations: { type: Array, default: () => [] },
  stationLabels: { type: Object, default: () => ({}) },
  locked: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'save']);

const selected = ref([]);

const required = computed(() =>
  Math.max(
    1,
    Number(
      props.station?.required_manpower ?? props.process?.required_manpower ?? 1
    )
  )
);

const candidates = computed(() => {
  const departmentId = props.process?.department_id ?? null;
  return (props.employees || []).filter((employee) => {
    if (!Number(employee.is_active ?? 1)) return false;
    if (departmentId == null || String(departmentId) === 'null') return true;
    return String(employee.department_id) === String(departmentId);
  });
});

function stationLabel(planStationId) {
  return props.stationLabels[String(planStationId)] || `Trạm #${planStationId}`;
}

function existingRows(employee) {
  const employeeKey = employee.id;
  const employeeCode = employee.code;
  return (props.allocations || []).filter(
    (row) =>
      Number(row.employee_master_id ?? -1) === employeeKey ||
      String(row.employee_id) === String(employeeCode)
  );
}

function otherAssignments(employee) {
  const currentStationId = Number(props.station?.plan_station_id);
  return existingRows(employee)
    .filter((row) => Number(row.plan_station_id) !== currentStationId)
    .map((row) => stationLabel(row.plan_station_id));
}

function jobFor(employee) {
  const jobs = employee.jobs || [];
  if (!jobs.length) return null;
  const processName = String(props.process?.process_name || '').toLowerCase();
  const matched = jobs.find((job) => {
    const name = String(job.name || '').toLowerCase();
    if (!name) return false;
    return processName.includes(name) || name.includes(processName);
  });
  return matched || jobs[0];
}

function toggle(employee) {
  if (props.locked) return;
  const index = selected.value.indexOf(employee.id);
  if (index >= 0) {
    selected.value.splice(index, 1);
  } else {
    selected.value = [...selected.value, employee.id];
  }
}

watch(
  () => props.modelValue,
  (value) => {
    if (!value) return;
    const currentStationId = Number(props.station?.plan_station_id);
    const rows = (props.allocations || []).filter(
      (row) => Number(row.plan_station_id) === currentStationId
    );
    selected.value = rows
      .map((row) => {
        const byId = (props.employees || []).find(
          (item) => String(item.id) === String(row.employee_master_id)
        );
        const byCode = (props.employees || []).find(
          (item) => String(item.code) === String(row.employee_id)
        );
        return (byId || byCode)?.id ?? null;
      })
      .filter((id) => id != null);
  }
);

function save() {
  const assigned = selected.value
    .map((id) => {
      const employee = (props.employees || []).find((item) => item.id === id);
      if (!employee) return null;
      const job = jobFor(employee);
      const departmentId = props.process?.department_id ?? null;
      const crossDepartment =
        departmentId != null &&
        String(employee.department_id) !== String(departmentId)
          ? 1
          : 0;
      return {
        employee_master_id: employee.id,
        employee_code: employee.code,
        employee_name: employee.name,
        department_id: employee.department_id ?? null,
        job_id: job?.id ?? null,
        job_name: job?.name || '',
        source: 'manual',
        reason: 'Chỉ định tay',
        confidence: null,
        is_dual: 0,
        cross_department: crossDepartment,
        manual_edited: 1,
        warning: '',
      };
    })
    .filter(Boolean);

  emit('save', {
    plan_station_id: props.station?.plan_station_id ?? null,
    assigned,
  });
}
</script>

<style scoped>
.min-width-0 {
  min-width: 0;
}

.employee-tile {
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.employee-tile--selected {
  border-color: rgb(var(--v-theme-primary)) !important;
  background: rgba(var(--v-theme-primary), 0.05);
}
</style>
