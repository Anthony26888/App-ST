<template>
  <v-dialog
    :model-value="modelValue"
    max-width="1120"
    scrollable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="rounded-xl">
      <v-card-title class="d-flex align-start ga-2">
        <div>
          <div class="text-subtitle-1 font-weight-bold">
            Phân bổ nhân sự tự động
          </div>
          <div class="text-caption text-medium-emphasis">
            Khớp nghiệp vụ với công đoạn; chỉ chọn nhân sự cùng phòng ban, thay
            đổi vẫn được lưu kèm cảnh báo.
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
        <div class="d-flex flex-wrap align-center ga-2 mb-3">
          <v-chip size="small" variant="tonal" color="primary">
            Khớp dữ liệu
          </v-chip>
          <v-chip size="small" variant="tonal" color="primary">
            {{ rows.length }} công đoạn
          </v-chip>
          <v-chip size="small" variant="tonal" color="teal">
            {{ summary.totalAssigned }} phân công
          </v-chip>
          <v-chip
            v-if="summary.dualCount"
            size="small"
            variant="tonal"
            color="warning"
          >
            {{ summary.dualCount }} NV kiêm 2 vị trí
          </v-chip>
          <v-chip
            v-if="summary.warningCount"
            size="small"
            variant="tonal"
            color="error"
          >
            {{ summary.warningCount }} cần kiểm tra
          </v-chip>
        </div>

        <v-alert
          v-if="preview.warning"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-3"
        >
          {{ preview.warning }}
        </v-alert>

        <v-table v-if="rows.length" density="compact">
          <thead>
            <tr>
              <th class="text-left">Công đoạn</th>
              <th class="text-left">Nghiệp vụ</th>
              <th class="text-center">Cần</th>
              <th class="text-left">Nhân sự gán (có thể chỉnh)</th>
              <th class="text-left">Cảnh báo</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.plan_station_id ?? row.plan_process_id"
            >
              <td class="text-left">
                <div class="text-body-2 font-weight-medium">
                  {{ row.process_name }}
                </div>
                <div class="text-caption text-medium-emphasis">
                  {{ row.department_name || 'Chưa rõ phòng ban' }}
                </div>
              </td>
              <td class="text-left">
                <div class="d-flex flex-wrap ga-1">
                  <v-tooltip
                    v-for="job in visibleJobs(row)"
                    :key="job.key"
                    location="top"
                  >
                    <template #activator="{ props: tipProps }">
                      <v-chip
                        v-bind="tipProps"
                        size="x-small"
                        variant="tonal"
                        color="teal"
                      >
                        {{ job.name }}
                        <span v-if="job.count > 1"> ×{{ job.count }}</span>
                      </v-chip>
                    </template>
                    <div
                      v-for="item in jobEmployees(row, job.key)"
                      :key="item.employee_master_id"
                    >
                      {{ tooltipText(item) }}
                    </div>
                  </v-tooltip>
                  <span
                    v-if="extraJobCount(row)"
                    class="text-caption text-medium-emphasis align-self-center"
                  >
                    +{{ extraJobCount(row) }}
                  </span>
                </div>
              </td>
              <td class="text-center font-weight-bold">
                {{ row.required }}
              </td>
              <td class="text-left">
                <v-select
                  :model-value="row.selectedIds"
                  :items="employeeOptionsFor(row)"
                  item-title="label"
                  item-value="id"
                  multiple
                  chips
                  closable-chips
                  density="compact"
                  variant="outlined"
                  hide-details
                  :disabled="locked || saving"
                  @update:model-value="updateRow(row, $event)"
                >
                  <template #chip="{ props: chipProps, item }">
                    <v-chip
                      v-bind="chipProps"
                      size="x-small"
                      :color="chipColor(row, item.value)"
                    >
                      {{ item.title }}
                    </v-chip>
                  </template>
                </v-select>
              </td>
              <td class="text-left">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="row.warning ? 'warning' : 'success'"
                >
                  {{ row.warning || 'Ổn' }}
                </v-chip>
              </td>
            </tr>
          </tbody>
        </v-table>

        <div v-else class="text-caption text-medium-emphasis py-8 text-center">
          Không có công đoạn cần phân bổ nhân sự.
        </div>
      </v-card-text>

      <v-card-actions class="flex-wrap ga-2">
        <div class="text-caption text-medium-emphasis">
          Cảnh báo không chặn lưu; hệ thống sẽ ghi lại để bạn kiểm tra sau.
        </div>
        <v-spacer />
        <ButtonCancel
          :disabled="saving"
          @click="emit('update:modelValue', false)"
        />

        <ButtonSave
          :loading="saving"
          :disabled="locked || !rows.length"
          @click="apply"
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
  preview: { type: Object, default: () => ({}) },
  employees: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'apply']);

const rows = ref([]);

function employeeOptionsFor(row) {
  const departmentId = row?.department_id ?? null;
  const selectedIds = new Set(
    (row?.assigned || []).map((item) => item.employee_master_id)
  );
  return (props.employees || [])
    .filter((employee) => Number(employee.is_active ?? 1))
    .filter((employee) => {
      if (departmentId == null || String(departmentId) === 'null') return true;
      if (selectedIds.has(employee.id)) return true;
      return String(employee.department_id) === String(departmentId);
    })
    .map((employee) => ({
      ...employee,
      label: `${employee.name} (${employee.code})`,
    }));
}

const summary = computed(() => {
  let totalAssigned = 0;
  let totalUnfilled = 0;
  const counts = new Map();
  let warningCount = 0;
  for (const row of rows.value) {
    totalAssigned += (row.assigned || []).length;
    totalUnfilled += Math.max(0, Number(row.unfilled) || 0);
    if (row.warning) warningCount += 1;
    for (const item of row.assigned || []) {
      counts.set(
        item.employee_master_id,
        (counts.get(item.employee_master_id) || 0) + 1
      );
    }
  }
  const dualCount = [...counts.values()].filter((count) => count >= 2).length;
  const overCount = [...counts.values()].filter((count) => count > 2).length;
  return {
    totalAssigned,
    totalUnfilled,
    dualCount,
    warningCount: warningCount + overCount,
  };
});

function cloneRows() {
  rows.value = JSON.parse(JSON.stringify(props.preview?.rows || [])).map(
    (row) => ({
      ...row,
      selectedIds: (row.assigned || []).map((item) => item.employee_master_id),
    })
  );
}

watch(
  () => props.preview,
  () => cloneRows(),
  { immediate: true, deep: true }
);

watch(
  () => props.modelValue,
  (value) => {
    if (value) cloneRows();
  }
);

function updateRow(row, ids) {
  const nextIds = Array.isArray(ids) ? [...ids] : [];
  const originalIds = new Set(
    (row.assigned || []).map((item) => item.employee_master_id)
  );
  const changed =
    nextIds.length !== originalIds.size ||
    nextIds.some((id) => !originalIds.has(id));

  row.selectedIds = nextIds;
  row.assigned = nextIds.map((id) => {
    const existing = (row.assigned || []).find(
      (item) => item.employee_master_id === id
    );
    if (existing) {
      return {
        ...existing,
        manual_edited: changed ? 1 : existing.manual_edited,
      };
    }
    const employee = (props.employees || []).find((item) => item.id === id);
    const candidate = (row.candidates || []).find(
      (item) => item.employee_master_id === id
    );
    const job = candidate?.job_id
      ? { id: candidate.job_id, name: candidate.job_name }
      : (employee?.jobs || [])[0];
    return {
      employee_master_id: id,
      employee_code: employee?.code || '',
      employee_name: employee?.name || '',
      department_id: employee?.department_id ?? null,
      job_id: job?.id ?? null,
      job_name: job?.name || '',
      is_dual: 0,
      cross_department:
        employee?.department_id != null &&
        row.department_id != null &&
        Number(employee.department_id) !== Number(row.department_id)
          ? 1
          : 0,
      source: 'manual',
      reason: 'Chỉnh tay',
      confidence: null,
      manual_edited: 1,
      warning: '',
    };
  });
  row.unfilled = Math.max(0, Number(row.required) - row.assigned.length);
}

function jobKey(item) {
  const name = String(item.job_name || 'Chưa rõ nghiệp vụ').trim();
  return item.job_id != null ? `job:${item.job_id}` : `name:${name}`;
}

function jobSummary(row) {
  const map = new Map();
  for (const item of row.assigned || []) {
    const key = jobKey(item);
    const name = String(item.job_name || 'Chưa rõ nghiệp vụ').trim();
    const entry = map.get(key) || { key, name, count: 0 };
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name)
  );
}

function jobEmployees(row, key) {
  return (row.assigned || []).filter((item) => jobKey(item) === key);
}

function visibleJobs(row) {
  return jobSummary(row).slice(0, 2);
}

function extraJobCount(row) {
  return Math.max(0, jobSummary(row).length - 2);
}

const SOURCE_LABELS = {
  keyword: 'Khớp dữ liệu',
  manual: 'Chỉ định tay',
  auto: 'Tự động',
};

function sourceLabel(value) {
  return SOURCE_LABELS[value] || value || 'Tự động';
}

function chipColor(row, employeeId) {
  const item = (row.assigned || []).find(
    (entry) => entry.employee_master_id === employeeId
  );
  if (!item) return 'grey';
  if (item.warning) return 'error';
  if (item.is_dual) return 'warning';
  return 'success';
}

function tooltipText(item) {
  const parts = [item.employee_name || '', item.employee_code || '']
    .filter(Boolean)
    .join(' · ');
  const confidence =
    item.confidence == null
      ? ''
      : ` · ${Math.round(Number(item.confidence) * 100)}%`;
  return `${parts} · ${item.job_name || 'Chưa rõ nghiệp vụ'} · ${sourceLabel(
    item.source
  )}${confidence}${item.reason ? ` · ${item.reason}` : ''}`;
}

function apply() {
  emit(
    'apply',
    rows.value.map((row) => ({
      plan_station_id: row.plan_station_id,
      assigned: row.assigned.map((item) => ({ ...item })),
    }))
  );
}
</script>
