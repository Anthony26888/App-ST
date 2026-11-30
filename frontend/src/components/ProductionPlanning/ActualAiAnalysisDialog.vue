<template>
  <v-dialog
    :model-value="modelValue"
    max-width="1180"
    scrollable
    persistent
    @update:model-value="onModelUpdate"
  >
    <v-card class="ai-dialog rounded-xl">
      <v-card-title class="ai-dialog__title">
        <div>
          <div class="text-subtitle-1 font-weight-bold">
            AI đề xuất nhân lực theo thời gian thực tế
          </div>
          <div class="text-caption text-medium-emphasis">
            Số liệu do thuật toán tính từ actual CT; AI chỉ diễn giải và ưu
            tiên.
          </div>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          aria-label="Đóng"
          :disabled="saving"
          @click="close"
        />
      </v-card-title>

      <v-card-text class="ai-dialog__body">
        <v-alert
          v-if="analysis?.ai?.warning"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-4"
        >
          {{ analysis.ai.warning }}
        </v-alert>
        <v-alert
          v-if="exportError"
          type="error"
          variant="tonal"
          density="compact"
          class="mb-4"
        >
          {{ exportError }}
        </v-alert>

        <div class="ai-summary">
          <div class="ai-summary__text">
            <div class="ai-summary__label">
              <v-icon icon="mdi-robot-outline" size="18" />
              Phân tích
            </div>
            <p>{{ analysis?.summary || 'Chưa có nội dung phân tích.' }}</p>
          </div>
          <div class="ai-summary__chips">
            <v-chip size="small" variant="tonal" color="primary">
              Target {{ formatNumber(target, 0) }} pcs
            </v-chip>
            <v-chip size="small" variant="tonal">
              Hiện tại
              {{ formatNumber(analysis?.line_capacity_current, 0) }} pcs
            </v-chip>
            <v-chip
              size="small"
              variant="tonal"
              :color="proposedLineCapacity >= target ? 'success' : 'error'"
            >
              Dự kiến {{ formatNumber(proposedLineCapacity, 0) }} pcs
            </v-chip>
            <v-chip
              v-if="extraTotal > 0"
              size="small"
              variant="tonal"
              color="warning"
            >
              +{{ extraTotal }} người
            </v-chip>
          </div>
        </div>

        <v-row v-if="priorities.length || risks.length" dense class="mt-1">
          <v-col v-if="priorities.length" cols="12" md="6">
            <div class="ai-list">
              <div class="ai-list__title">Ưu tiên</div>
              <ul>
                <li v-for="(item, index) in priorities" :key="`p-${index}`">
                  {{ item }}
                </li>
              </ul>
            </div>
          </v-col>
          <v-col v-if="risks.length" cols="12" md="6">
            <div class="ai-list ai-list--risk">
              <div class="ai-list__title">Rủi ro / lưu ý</div>
              <ul>
                <li v-for="(item, index) in risks" :key="`r-${index}`">
                  {{ item }}
                </li>
              </ul>
            </div>
          </v-col>
        </v-row>

        <div class="ai-table-wrap">
          <v-table density="compact" class="ai-table">
            <thead>
              <tr>
                <th>Công đoạn</th>
                <th class="text-right">Actual CT</th>
                <th class="text-right">Hiện</th>
                <th class="text-right">Cần</th>
                <th>Đề xuất</th>
                <th>Nguồn nhân lực</th>
                <th class="text-right">Năng lực dự kiến</th>
                <th
                  class="text-right"
                  title="Năng lực thực tế theo dây chuyền, giới hạn bởi công đoạn trước"
                >
                  Năng lực thực tế dây chuyền
                </th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.process_key">
                <td>
                  <div class="process-name">{{ row.process_name }}</div>
                  <div class="text-caption text-medium-emphasis">
                    {{ row.department_name || 'Chưa gán phòng ban' }}
                    <span v-if="row.use_machine"> · Máy</span>
                  </div>
                </td>
                <td class="text-right">
                  {{ formatNumber(row.actual_seconds, 0) }}s/pcs
                </td>
                <td class="text-right">{{ row.current_staff }}</td>
                <td class="text-right">{{ row.required_staff }}</td>
                <td>
                  <v-text-field
                    v-model.number="row.proposed_staff"
                    type="number"
                    min="0"
                    step="1"
                    density="compact"
                    variant="outlined"
                    hide-details
                    class="staff-input"
                    :disabled="locked || Boolean(row.use_machine)"
                    :aria-label="`Số người đề xuất cho ${row.process_name}`"
                    @blur="normalizeStaff(row)"
                  />
                </td>
                <td class="source-cell">{{ sourceLabel(row) }}</td>
                <td
                  class="text-right font-weight-medium"
                  :class="
                    rowCapacity(row) >= target ? 'text-success' : 'text-error'
                  "
                >
                  {{ formatNumber(rowCapacity(row), 0) }} pcs
                </td>
                <td class="text-right font-weight-medium">
                  <template v-if="row.line_capacity_current == null">—</template>
                  <template v-else>
                    {{ formatNumber(row.line_capacity_current, 0) }} pcs
                  </template>
                </td>
                <td>
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="rowCapacity(row) >= target ? 'success' : 'error'"
                    :title="rowIssue(row)"
                  >
                    {{ rowCapacity(row) >= target ? 'Đạt' : 'Chưa đạt' }}
                  </v-chip>
                  <div v-if="rowCapacity(row) < target" class="row-issue">
                    {{ rowIssue(row) }}
                  </div>
                </td>
              </tr>
            </tbody>
            <tfoot class="ai-table__totals">
              <tr>
                <td>Tổng nhân lực</td>
                <td />
                <td class="text-right">{{ totalCurrentStaff }}</td>
                <td class="text-right">{{ totalRequiredStaff }}</td>
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            </tfoot>
          </v-table>
        </div>
      </v-card-text>

      <v-card-actions class="ai-dialog__actions">
        <div class="text-caption text-medium-emphasis">
          Lưu và áp dụng sẽ ghi ngay và chuyển cơ sở tính sang thực tế.
        </div>
        <v-spacer />
        <v-btn
          class="text-caption"
          variant="text"
          color="#00A862"
          prepend-icon="mdi-file-excel-outline"
          :loading="exporting"
          :disabled="saving || exporting || !rows.length"
          @click="exportExcel"
        >
          In Excel
        </v-btn>
        <v-btn
          prepend-icon="mdi-backup-restore"
          class="text-caption"
          variant="text"
          :disabled="locked || saving"
          @click="resetRows"
        >
          Khôi phục đề xuất AI
        </v-btn>
        <ButtonCancel @click="close" />
        <ButtonSave
          :loading="saving"
          :disabled="locked || saving || !rows.length"
          @click="apply"
        />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { formatNumber, toNumber } from '@/utils/productionPlanning.js';
import { exportActualStaffingExcel } from '@/utils/actualStaffingExcel.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  analysis: { type: Object, default: null },
  locked: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  plan: { type: Object, default: () => ({}) },
});

const emit = defineEmits(['update:modelValue', 'apply']);

const rows = ref([]);
const exporting = ref(false);
const exportError = ref('');

const target = computed(() =>
  Math.max(
    0,
    toNumber(
      props.plan?.target_quantity,
      toNumber(props.analysis?.target_quantity, 0)
    )
  )
);
const netAvailable = computed(() => {
  const gross = props.plan?.gross_available_seconds;
  if (gross == null) {
    return Math.max(0, toNumber(props.analysis?.net_available_seconds, 0));
  }
  return Math.max(
    0,
    toNumber(gross, 0) -
      toNumber(props.plan?.break_seconds, 0) -
      toNumber(props.plan?.planned_nonproduction_seconds, 0)
  );
});
const efficiency = computed(
  () => Math.max(0, toNumber(props.plan?.efficiency_percent, 100)) / 100
);
const priorities = computed(() =>
  Array.isArray(props.analysis?.priorities)
    ? props.analysis.priorities.slice(0, 2)
    : []
);
const risks = computed(() =>
  Array.isArray(props.analysis?.risks) ? props.analysis.risks.slice(0, 2) : []
);
const sortedRows = computed(() =>
  [...rows.value].sort(
    (a, b) =>
      toNumber(a.sequence, 0) - toNumber(b.sequence, 0) ||
      toNumber(a.plan_process_id, 0) - toNumber(b.plan_process_id, 0)
  )
);

function cloneRows() {
  rows.value = (props.analysis?.processes || []).map((row) => {
    const proposedStaff = Math.max(
      0,
      Math.trunc(toNumber(row.proposed_staff, 0))
    );
    const initialStaff = Math.max(
      0,
      Math.trunc(toNumber(row._initialStaff ?? proposedStaff, 0))
    );
    return {
      ...row,
      proposed_staff: proposedStaff,
      _initialStaff: initialStaff,
    };
  });
}

watch(
  () => props.analysis,
  () => cloneRows(),
  { immediate: true }
);

function close() {
  if (props.saving) return;
  emit('update:modelValue', false);
}

function onModelUpdate(value) {
  if (!value && props.saving) return;
  emit('update:modelValue', value);
}

function normalizeStaff(row) {
  row.proposed_staff = Math.max(0, Math.trunc(toNumber(row.proposed_staff, 0)));
}

function rowCapacity(row) {
  if (netAvailable.value <= 0) return 0;
  const actualSeconds = Math.max(0, toNumber(row.actual_seconds, 0));
  if (actualSeconds <= 0) return 0;
  const parallel = Math.max(1, Math.trunc(toNumber(row.parallel, 1)) || 1);
  const staff = row.use_machine
    ? 1
    : Math.max(0, Math.trunc(toNumber(row.proposed_staff, 0)));
  const efficiencyFactor = row.use_machine ? 1 : efficiency.value;
  return Math.max(
    0,
    Math.floor(
      (staff * parallel * netAvailable.value * efficiencyFactor) / actualSeconds
    )
  );
}

const capacityChain = computed(() => {
  let upstream = Infinity;
  return sortedRows.value.map((row) => {
    const own = rowCapacity(row);
    upstream = Math.min(own, upstream);
    return upstream;
  });
});

const proposedLineCapacity = computed(() => {
  const chain = capacityChain.value;
  return chain.length ? Math.floor(Math.min(...chain)) : 0;
});

const extraTotal = computed(() =>
  Math.max(
    0,
    rows.value.reduce(
      (sum, row) =>
        sum +
        Math.trunc(toNumber(row.proposed_staff, 0)) -
        Math.trunc(toNumber(row.current_staff, 0)),
      0
    )
  )
);

const totalCurrentStaff = computed(() =>
  rows.value.reduce(
    (sum, row) => sum + Math.max(0, Math.trunc(toNumber(row.current_staff, 0))),
    0
  )
);

const totalRequiredStaff = computed(() =>
  rows.value.reduce(
    (sum, row) =>
      sum + Math.max(0, Math.trunc(toNumber(row.required_staff, 0))),
    0
  )
);

function sourceLabel(row) {
  const proposed = Math.trunc(toNumber(row.proposed_staff, 0));
  if (proposed !== row._initialStaff) return 'Tùy chỉnh';
  return row.support_label || 'Giữ nguyên';
}

function rowIssue(row) {
  if (rowCapacity(row) >= target.value) return '';
  if (row.use_machine) {
    return `Công đoạn máy chỉ đạt ${rowCapacity(row)}/${target.value} pcs, không thể tăng người.`;
  }
  const missing = Math.max(
    0,
    Math.trunc(toNumber(row.required_staff, 0)) -
      Math.trunc(toNumber(row.proposed_staff, 0))
  );
  return missing > 0
    ? `Cần thêm ${missing} người để đạt target.`
    : 'Năng lực dự kiến chưa đạt target.';
}

function resetRows() {
  cloneRows();
}

async function exportExcel() {
  if (exporting.value || !rows.value.length) return;
  exporting.value = true;
  exportError.value = '';
  try {
    await exportActualStaffingExcel({
      plan: props.plan || {},
      rows: sortedRows.value,
      target: target.value,
      netAvailable: netAvailable.value,
      proposedLineCapacity: proposedLineCapacity.value,
      sourceLabel,
      rowCapacity,
      rowIssue,
    });
  } catch (error) {
    exportError.value =
      error?.message || 'Không xuất được file Excel đề xuất nhân lực';
    console.error(error);
  } finally {
    exporting.value = false;
  }
}

function apply() {
  if (props.locked || props.saving) return;
  normalizeStaffRows();
  emit(
    'apply',
    rows.value.map((row) => ({
      ...row,
      proposed_staff: Math.max(0, Math.trunc(toNumber(row.proposed_staff, 0))),
    }))
  );
}

function normalizeStaffRows() {
  for (const row of rows.value) normalizeStaff(row);
}
</script>

<style scoped>
.ai-dialog {
  overflow: hidden;
}

.ai-dialog__title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 8px;
}

.ai-dialog__body {
  padding-top: 8px;
}

.ai-summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(213, 0, 249, 0.2);
  border-radius: 12px;
  background: rgba(213, 0, 249, 0.05);
}

.ai-summary__text {
  min-width: 0;
}

.ai-summary__text p {
  display: -webkit-box;
  margin: 4px 0 0;
  overflow: hidden;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.ai-summary__label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #a600c4;
}

.ai-summary__chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  min-width: 260px;
}

.ai-list {
  height: 100%;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.035);
}

.ai-list--risk {
  background: rgba(239, 68, 68, 0.06);
}

.ai-list__title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 700;
}

.ai-list ul {
  margin: 0;
  padding-left: 16px;
  font-size: 13px;
  line-height: 1.4;
}

.ai-list li + li {
  margin-top: 2px;
}

.ai-table-wrap {
  margin-top: 16px;
  overflow-x: auto;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 12px;
}

.ai-table {
  min-width: 960px;
}

.ai-table th {
  font-weight: 700;
  white-space: nowrap;
}

.ai-table__totals td {
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  background: rgba(0, 0, 0, 0.04);
  font-weight: 700;
  white-space: nowrap;
}

.process-name {
  font-weight: 600;
  line-height: 1.3;
}

.staff-input {
  width: 82px;
}

.source-cell {
  max-width: 210px;
  color: rgba(0, 0, 0, 0.66);
  line-height: 1.35;
}

.row-issue {
  margin-top: 4px;
  max-width: 190px;
  font-size: 11px;
  line-height: 1.3;
  color: rgb(var(--v-theme-error));
}

.ai-dialog__actions {
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid rgba(0, 0, 0, 0.08);
}

@media (max-width: 900px) {
  .ai-summary {
    flex-direction: column;
  }

  .ai-summary__chips {
    justify-content: flex-start;
    min-width: 0;
  }

  .ai-dialog__actions {
    flex-wrap: wrap;
  }
}
</style>
