<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[
        { title: 'Sản xuất' },
        { title: 'Kế hoạch sản xuất', to: '/Ke-hoach-san-xuat' },
        { title: 'Tạo mới' },
      ]"
      back-to="/Ke-hoach-san-xuat"
    >
      <template #actions>
        <v-btn
          variant="tonal"
          color="secondary"
          prepend-icon="mdi-cog-outline"
          class="text-caption"
          @click="goMasterData"
        >
          Danh mục
        </v-btn>
      </template>
    </PageHeader>

    <v-card-text class="d-flex flex-column ga-3">
      <div class="d-flex flex-wrap align-center ga-2">
        <div class="text-h6 font-weight-bold">Tạo kế hoạch sản xuất</div>
        <!-- <v-chip
          size="small"
          color="info"
          variant="tonal"
          prepend-icon="mdi-pencil-outline"
        >
          Nháp
        </v-chip> -->
        <v-spacer />
        <div class="text-caption text-medium-emphasis">
          Nhập tay khách hàng, đơn hàng, thông số và quy trình sản xuất
        </div>
      </div>

      <v-card variant="flat" border class="rounded-xl">
        <v-card-text class="pa-3">
          <div class="d-flex align-center ga-2 mb-2">
            <v-icon color="primary" icon="mdi-cart-outline" size="20" />
            <div class="text-subtitle-2 font-weight-bold">
              Khách hàng & đơn hàng
            </div>
          </div>

          <v-row dense align="end">
            <v-col cols="12" md="3">
              <v-text-field
                v-model="planForm.customer_name"
                label="Tên khách hàng"
                density="compact"
                variant="outlined"
                hide-details
                prepend-inner-icon="mdi-account-outline"
              />
            </v-col>

            <v-col cols="12" md="3">
              <v-text-field
                v-model="planForm.order_name"
                label="Đơn hàng"
                density="compact"
                variant="outlined"
                hide-details
                prepend-inner-icon="mdi-cart-outline"
              />
            </v-col>

            <v-col cols="12" md="3">
              <v-text-field
                v-model.number="planForm.order_quantity"
                label="Tổng đơn"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
                prepend-inner-icon="mdi-counter"
              />
            </v-col>

            <v-col cols="12" md="3">
              <InputDate
                v-model="planForm.production_date"
                label="Ngày sản xuất"
                density="compact"
                hide-details
              />
            </v-col>
          </v-row>

          <v-divider class="my-3" />

          <PlanControls v-model="planForm" />
        </v-card-text>
      </v-card>

      <v-row dense>
        <v-col cols="12" lg="8">
          <v-card variant="flat" border class="rounded-xl h-100">
            <v-card-text class="pa-3">
              <div class="d-flex align-center ga-2 mb-2">
                <v-icon color="primary" icon="mdi-vector-polyline" size="20" />
                <div class="text-subtitle-2 font-weight-bold">
                  Quy trình sản xuất
                </div>
              </div>

              <v-alert
                v-if="!selectedProcesses.length"
                type="info"
                variant="tonal"
                density="compact"
                class="mb-2"
              >
                Nhập tay tên quy trình, phòng ban và thời gian chuẩn theo đúng
                thứ tự sản xuất.
              </v-alert>

              <v-row dense align="start" class="mb-2">
                <v-col cols="12" md="3">
                  <v-combobox
                    v-model="newProcessName"
                    :items="jobItemNames"
                    label="Tên quy trình"
                    density="compact"
                    variant="outlined"
                    hide-details
                    clearable
                    menu-icon="mdi-menu-down"
                    prepend-inner-icon="mdi-vector-polyline"
                    no-data-text="Chưa có nghiệp vụ"
                    @update:model-value="onProcessNameChange"
                    @keyup.enter="addManualProcess"
                  />
                </v-col>
                <v-col cols="12" md="2">
                  <v-text-field
                    v-model="newProcessDepartment"
                    label="Phòng ban"
                    density="compact"
                    variant="outlined"
                    hide-details
                    prepend-inner-icon="mdi-domain"
                    @update:model-value="onDepartmentInput"
                    @keyup.enter="addManualProcess"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <div class="d-flex align-start ga-1">
                    <v-text-field
                      :model-value="newProcessTime"
                      label="TG chuẩn"
                      type="number"
                      min="0"
                      step="1"
                      density="compact"
                      variant="outlined"
                      hide-details
                      suffix="s/pcs"
                      prepend-inner-icon="mdi-timer-outline"
                      @update:model-value="onNewProcessTimeInput"
                      @keyup.enter="addManualProcess"
                    />
                    <!-- <v-btn
                      icon="mdi-robot-outline"
                      size="small"
                      variant="tonal"
                      color="secondary"
                      class="mt-1"
                      :loading="estimating"
                      :disabled="!newProcessName.trim()"
                      title="AI ước tính thời gian định mức"
                      @click="estimateWithAi"
                    /> -->
                  </div>
                </v-col>
                <v-col cols="12" md="2">
                  <v-select
                    v-model="newProcessMode"
                    :items="processModeOptions"
                    item-title="label"
                    item-value="value"
                    label="Hình thức"
                    density="compact"
                    variant="outlined"
                    hide-details
                    prepend-inner-icon="mdi-cog-outline"
                  />
                </v-col>
                <v-col cols="12" md="2">
                  <v-btn
                    color="primary"
                    variant="tonal"
                    prepend-icon="mdi-plus"
                    class="text-caption w-100"
                    :disabled="!newProcessName.trim()"
                    @click="addManualProcess"
                  >
                    Thêm
                  </v-btn>
                </v-col>
              </v-row>

              <v-table
                v-if="selectedProcesses.length"
                density="compact"
                class="process-table"
              >
                <thead>
                  <tr>
                    <th class="text-center" style="width: 44px">#</th>
                    <th class="text-left">Quy trình</th>
                    <th class="text-left d-none d-md-table-cell">Phòng ban</th>
                    <th class="text-left" style="width: 120px">Hình thức</th>
                    <th class="text-right" style="width: 96px">TG chuẩn</th>
                    <th class="text-right" style="width: 120px">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(process, index) in selectedProcesses"
                    :key="`${process.name}-${index}`"
                  >
                    <td class="text-center">
                      <v-chip size="x-small" color="primary" variant="tonal">
                        {{ index + 1 }}
                      </v-chip>
                    </td>
                    <td>
                      <div class="text-body-2 font-weight-medium">
                        {{ process.name }}
                      </div>
                      <div class="d-md-none text-caption text-medium-emphasis">
                        {{ process.department_name || 'Chưa gán phòng ban' }}
                      </div>
                    </td>
                    <td class="text-body-2 d-none d-md-table-cell">
                      {{ process.department_name || 'Chưa gán' }}
                    </td>
                    <td>
                      <v-chip
                        size="x-small"
                        variant="tonal"
                        :color="
                          processModeColors[process.mode] ||
                          processModeColors.MANUAL
                        "
                      >
                        {{ processModeLabel(process.mode) }}
                      </v-chip>
                    </td>
                    <td class="text-right text-body-2">
                      {{ process.standard_time_seconds || 0 }}s
                      <v-chip
                        v-if="process.time_source"
                        size="x-small"
                        variant="tonal"
                        :color="
                          process.time_source === 'ai'
                            ? 'secondary'
                            : process.time_source === 'default'
                              ? 'grey'
                              : process.time_source === 'throughput'
                                ? 'success'
                                : 'primary'
                        "
                        class="ms-1"
                      >
                        {{
                          process.time_source === 'ai'
                            ? 'AI'
                            : process.time_source === 'default'
                              ? 'Mặc định'
                              : process.time_source === 'throughput'
                                ? 'Năng suất'
                                : 'Tay'
                        }}
                      </v-chip>
                    </td>
                    <td class="text-right process-actions">
                      <v-btn
                        icon="mdi-arrow-up"
                        size="x-small"
                        variant="text"
                        :disabled="index === 0"
                        @click="moveProcess(index, -1)"
                      />
                      <v-btn
                        icon="mdi-arrow-down"
                        size="x-small"
                        variant="text"
                        :disabled="index === selectedProcesses.length - 1"
                        @click="moveProcess(index, 1)"
                      />
                      <v-btn
                        icon="mdi-close"
                        size="x-small"
                        variant="text"
                        color="error"
                        @click="removeProcess(index)"
                      />
                    </td>
                  </tr>
                </tbody>
              </v-table>

              <div v-else class="process-empty">
                Chưa có quy trình trong kế hoạch.
              </div>
            </v-card-text>
          </v-card>
        </v-col>

        <v-col cols="12" lg="4">
          <v-card variant="flat" border class="rounded-xl h-100">
            <v-card-text class="pa-3">
              <div class="d-flex align-center ga-2 mb-2">
                <v-icon
                  color="primary"
                  icon="mdi-account-group-outline"
                  size="20"
                />
                <div class="text-subtitle-2 font-weight-bold">
                  Nhân lực khả dụng
                </div>
              </div>

              <div
                v-if="usedDepartments.length"
                class="d-flex flex-column ga-2"
              >
                <div
                  v-for="department in usedDepartments"
                  :key="department"
                  class="d-flex align-center ga-2"
                >
                  <div class="min-width-0 flex-grow-1">
                    <div class="text-body-2 font-weight-medium text-truncate">
                      {{ department }}
                    </div>
                    <div class="text-caption text-medium-emphasis">
                      Số người có thể huy động
                    </div>
                  </div>
                  <v-text-field
                    v-model.number="departmentAvailability[department]"
                    type="number"
                    min="0"
                    step="1"
                    density="compact"
                    variant="outlined"
                    hide-details
                    suffix="người"
                    class="manpower-input"
                    :aria-label="`Số người ${department}`"
                  />
                </div>
              </div>

              <div v-else class="process-empty">
                Nhập phòng ban ở quy trình để khai báo nhân lực.
              </div>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <div class="d-flex flex-wrap justify-end ga-2">
        <ButtonCancel @cancel="goBack" />
        <v-btn
          color="primary"
          prepend-icon="mdi-check-circle-outline"
          :loading="saving"
          @click="submit"
          class="text-caption"
        >
          Tạo kế hoạch
        </v-btn>
      </div>
    </v-card-text>

    <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
    <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
  </v-card>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ButtonCancel from '@/components/Button-Cancel.vue';
import InputDate from '@/components/Input-Date.vue';
import PageHeader from '@/components/Page-Header.vue';
import PlanControls from '@/components/ProductionPlanning/PlanControls.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import { useProductionPlanningApi } from '@/composables/ProductionPlanning/useProductionPlanningApi.js';
import { computeThroughputSeconds } from '@/utils/productionPlanning.js';

const router = useRouter();
const api = useProductionPlanningApi();

const saving = ref(false);
const newProcessName = ref('');
const newProcessDepartment = ref('');
const newProcessTime = ref(0);
const newProcessManualTime = ref(0);
const newProcessTimeSource = ref('manual');
const newProcessMode = ref('MANUAL');
// const estimating = ref(false);
const selectedProcesses = ref([]);
const jobItems = ref([]);
const autoDepartmentId = ref(null);
const autoJobName = ref('');
const autoModeName = ref('');
const departmentAutoFilled = ref(false);
const departmentAvailability = reactive({});
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const today = new Date();
const defaultDate = `${today.getFullYear()}-${String(
  today.getMonth() + 1
).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

const planForm = ref({
  order_id: null,
  customer_name: '',
  order_name: '',
  order_quantity: 0,
  component_count: 0,
  pad_count: 0,
  target_quantity: 0,
  production_date: defaultDate,
  period_type: 'DAY',
  basis_mode: 'STANDARD',
  gross_available_seconds: 8 * 3600,
  break_seconds: 0,
  planned_nonproduction_seconds: 3600,
  efficiency_percent: 100,
});

const processModeOptions = [
  { value: 'MANUAL', label: 'Thủ công' },
  { value: 'MACHINE', label: 'Sử dụng máy' },
  { value: 'PREPARATION', label: 'Chuẩn bị' },
];

const processModeColors = {
  MANUAL: 'primary',
  MACHINE: 'secondary',
  PREPARATION: 'warning',
};

const jobItemNames = computed(() => {
  const names = jobItems.value
    .filter((job) => job.is_active)
    .map((job) => job.name)
    .filter((name) => name);
  return [...new Set(names)];
});

function findJobByName(name) {
  const clean = String(name || '')
    .trim()
    .toLowerCase();
  if (!clean) return null;
  return (
    jobItems.value.find(
      (job) =>
        String(job.name || '')
          .trim()
          .toLowerCase() === clean
    ) || null
  );
}

function normalizeProcessMode(value) {
  const mode = String(value || '').toUpperCase();
  return processModeOptions.some((option) => option.value === mode)
    ? mode
    : 'MANUAL';
}

function processModeLabel(mode) {
  return (
    processModeOptions.find((option) => option.value === mode)?.label ||
    'Thủ công'
  );
}

function syncProcessThroughputTimes() {
  if (!selectedProcesses.value.length) return;
  const counts = {
    component_count: planForm.value.component_count,
    pad_count: planForm.value.pad_count,
  };
  selectedProcesses.value = selectedProcesses.value.map((process) => {
    const throughputTime = computeThroughputSeconds(
      findJobByName(process.name),
      counts
    );
    const manualTime = Math.max(
      0,
      Number(
        process.manual_standard_time_seconds ?? process.standard_time_seconds
      ) || 0
    );
    const nextSeconds = throughputTime ?? manualTime;
    const nextSource = throughputTime
      ? 'throughput'
      : process.manual_time_source || 'manual';
    if (
      process.standard_time_seconds === nextSeconds &&
      process.time_source === nextSource
    ) {
      return process;
    }
    return {
      ...process,
      standard_time_seconds: nextSeconds,
      time_source: nextSource,
    };
  });
}

function syncNewProcessTime() {
  const throughputTime = computeThroughputSeconds(
    findJobByName(newProcessName.value),
    {
      component_count: planForm.value.component_count,
      pad_count: planForm.value.pad_count,
    }
  );
  if (throughputTime != null) {
    newProcessTime.value = throughputTime;
    newProcessTimeSource.value = 'throughput';
    return;
  }
  newProcessTime.value = newProcessManualTime.value;
  newProcessTimeSource.value = 'manual';
}

function onNewProcessTimeInput(value) {
  newProcessManualTime.value = Math.max(0, Number(value) || 0);
  newProcessTime.value = newProcessManualTime.value;
  newProcessTimeSource.value = 'manual';
}

function syncThroughputTimes() {
  syncProcessThroughputTimes();
  syncNewProcessTime();
}

watch(
  [
    () => planForm.value.component_count,
    () => planForm.value.pad_count,
    newProcessName,
    jobItems,
  ],
  syncThroughputTimes,
  { deep: true }
);

function clearAutoDepartment() {
  newProcessDepartment.value = '';
  autoDepartmentId.value = null;
  autoJobName.value = '';
  departmentAutoFilled.value = false;
}

function onProcessNameChange(value) {
  const name = String(value || '').trim();
  if (!name) {
    if (departmentAutoFilled.value) clearAutoDepartment();
    if (autoModeName.value) {
      newProcessMode.value = 'MANUAL';
      autoModeName.value = '';
    }
    return;
  }
  const job = findJobByName(name);
  if (job) {
    newProcessDepartment.value = job.department_name || '';
    autoDepartmentId.value = job.department_id ?? null;
    autoJobName.value = job.name;
    departmentAutoFilled.value = true;
    newProcessMode.value = normalizeProcessMode(job.work_type);
    autoModeName.value = job.name;
    return;
  }
  if (departmentAutoFilled.value && name !== autoJobName.value) {
    clearAutoDepartment();
  }
  if (autoModeName.value && name !== autoModeName.value) {
    newProcessMode.value = 'MANUAL';
    autoModeName.value = '';
  }
}

function onDepartmentInput() {
  autoDepartmentId.value = null;
  autoJobName.value = '';
  departmentAutoFilled.value = false;
}

onMounted(async () => {
  try {
    const rows = await api.listJobItems();
    jobItems.value = Array.isArray(rows) ? rows : [];
  } catch {
    jobItems.value = [];
  }
});

const usedDepartments = computed(() => {
  const names = selectedProcesses.value
    .map((process) => (process.department_name || '').trim())
    .filter((name) => name);
  return [...new Set(names)];
});

function addManualProcess() {
  const name = newProcessName.value.trim();
  if (!name) return;
  const departmentName = newProcessDepartment.value.trim();
  if (
    selectedProcesses.value.some(
      (process) =>
        process.name.toLowerCase() === name.toLowerCase() &&
        (process.department_name || '').toLowerCase() ===
          departmentName.toLowerCase()
    )
  ) {
    errorMessage.value = 'Quy trình này đã có trong kế hoạch';
    snackbarFailed.value = true;
    return;
  }
  const displayedTime = Math.max(0, Number(newProcessTime.value) || 0);
  const manualTime = Math.max(0, Number(newProcessManualTime.value) || 0);
  selectedProcesses.value.push({
    name,
    department_name: departmentName,
    department_id: autoDepartmentId.value,
    standard_time_seconds: displayedTime,
    manual_standard_time_seconds: manualTime,
    manual_time_source:
      newProcessTimeSource.value === 'throughput'
        ? 'manual'
        : newProcessTimeSource.value,
    time_source: newProcessTimeSource.value,
    mode: normalizeProcessMode(newProcessMode.value),
    station_count: 0,
  });
  if (departmentName && departmentAvailability[departmentName] === undefined) {
    departmentAvailability[departmentName] = 0;
  }
  syncProcessThroughputTimes();
  newProcessName.value = '';
  newProcessDepartment.value = '';
  autoDepartmentId.value = null;
  autoJobName.value = '';
  autoModeName.value = '';
  departmentAutoFilled.value = false;
  newProcessTime.value = 0;
  newProcessManualTime.value = 0;
  newProcessTimeSource.value = 'manual';
  newProcessMode.value = 'MANUAL';
}

// async function estimateWithAi() {
//   const name = newProcessName.value.trim();
//   if (!name) return;

//   estimating.value = true;
//   try {
//     const result = await api.estimateProcessTime({
//       process_name: name,
//       department_name: newProcessDepartment.value.trim(),
//     });
//     newProcessTime.value = Math.round(Number(result.standard_seconds) || 0);
//     newProcessTimeSource.value = result.source === 'ai' ? 'ai' : 'default';
//     if (result.warning) {
//       errorMessage.value = result.warning;
//       snackbarFailed.value = true;
//     } else {
//       message.value = result.reasoning
//         ? `AI ước tính ${newProcessTime.value}s/pcs: ${result.reasoning}`
//         : `AI ước tính ${newProcessTime.value}s/pcs`;
//       snackbarSuccess.value = true;
//     }
//   } catch (error) {
//     errorMessage.value =
//       error.response?.data?.error || 'Không ước tính được thời gian định mức';
//     snackbarFailed.value = true;
//   } finally {
//     estimating.value = false;
//   }
// }

function removeProcess(index) {
  const removed = selectedProcesses.value[index];
  selectedProcesses.value.splice(index, 1);
  if (!removed) return;
  const stillUsed = selectedProcesses.value.some(
    (process) =>
      (process.department_name || '') === (removed.department_name || '')
  );
  if (!stillUsed && removed.department_name) {
    delete departmentAvailability[removed.department_name];
  }
}

function moveProcess(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= selectedProcesses.value.length) return;
  const list = [...selectedProcesses.value];
  [list[index], list[target]] = [list[target], list[index]];
  selectedProcesses.value = list;
}

function goBack() {
  router.push('/Ke-hoach-san-xuat');
}

function goMasterData() {
  router.push('/Ke-hoach-san-xuat/Danh-muc');
}

async function submit() {
  if (!planForm.value.customer_name.trim()) {
    errorMessage.value = 'Nhập tên khách hàng';
    snackbarFailed.value = true;
    return;
  }
  if (!planForm.value.order_name.trim()) {
    errorMessage.value = 'Nhập tên đơn hàng';
    snackbarFailed.value = true;
    return;
  }
  if (!planForm.value.target_quantity || planForm.value.target_quantity <= 0) {
    errorMessage.value = 'Target sản xuất phải lớn hơn 0';
    snackbarFailed.value = true;
    return;
  }
  if (!selectedProcesses.value.length) {
    errorMessage.value = 'Nhập ít nhất một quy trình sản xuất';
    snackbarFailed.value = true;
    return;
  }

  saving.value = true;
  try {
    const result = await api.createPlan({
      ...planForm.value,
      departments: usedDepartments.value.map((name) => ({
        department_name: name,
        available_manpower: Number(departmentAvailability[name] || 0),
      })),
      processes: selectedProcesses.value.map((process, index) => ({
        name: process.name,
        department_name: process.department_name,
        department_id: process.department_id ?? null,
        standard_time_seconds: Number(process.standard_time_seconds || 0),
        use_machine: process.mode === 'MACHINE' ? 1 : 0,
        work_type: normalizeProcessMode(process.mode),
        sequence: index + 1,
        planned_quantity: planForm.value.target_quantity,
      })),
    });
    message.value = result.message || 'Đã tạo kế hoạch sản xuất';
    snackbarSuccess.value = true;
    router.push(`/Ke-hoach-san-xuat/${result.id}`);
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không tạo được kế hoạch sản xuất';
    snackbarFailed.value = true;
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.min-width-0 {
  min-width: 0;
}

.control-label {
  margin-bottom: 4px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 0.75rem;
  line-height: 1.2;
}

.process-table :deep(th) {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.process-table :deep(td) {
  padding-block: 6px;
}

.process-actions {
  white-space: nowrap;
}

.process-empty {
  padding: 20px 8px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 0.75rem;
  text-align: center;
}

.manpower-input {
  max-width: 132px;
}

.period-toggle :deep(.v-btn) {
  min-height: 40px;
}
</style>
