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
          v-if="canManagePlan"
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
                <v-spacer />
                <div class="text-caption text-medium-emphasis">
                  Chọn phạm vi mặt cho từng công đoạn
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

              <v-row dense class="mb-3">
                <v-col cols="12" md="6">
                  <v-select
                    v-model="selectedTemplateId"
                    :items="processTemplateOptions"
                    item-title="title"
                    item-value="value"
                    label="Quy trình chuẩn"
                    density="compact"
                    variant="outlined"
                    hide-details
                    clearable
                    prepend-inner-icon="mdi-sitemap-outline"
                    no-data-text="Chưa có quy trình chuẩn"
                    @update:model-value="applyProcessTemplate"
                  />
                </v-col>
              </v-row>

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
                  <v-select
                    v-model="newProcessDepartment"
                    :items="departmentOptions"
                    item-title="name"
                    item-value="name"
                    label="Phòng ban"
                    density="compact"
                    variant="outlined"
                    hide-details
                    clearable
                    prepend-inner-icon="mdi-domain"
                    @update:model-value="onDepartmentInput"
                  />
                </v-col>
                <v-col cols="12" md="2">
                  <v-select
                    v-model="newProcessScope"
                    :items="layerScopeOptions"
                    item-title="label"
                    item-value="value"
                    label="Mặt"
                    density="compact"
                    variant="outlined"
                    hide-details
                    prepend-inner-icon="mdi-layers-triple-outline"
                    @update:model-value="onScopeInput"
                  />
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
                  </div>
                </v-col>
                <v-col cols="12" md="1">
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
                    <th class="text-left" style="width: 150px">Mặt</th>
                    <th class="text-left" style="width: 200px">Hình thức</th>
                    <th class="text-right" style="width: 150px">TG chuẩn</th>
                    <th class="text-right" style="width: 120px">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="row in processRows" :key="row.key">
                    <tr v-if="row.type === 'header'" class="bg-grey-lighten-4">
                      <td
                        colspan="7"
                        class="py-1 font-weight-bold text-subtitle-2"
                      >
                        {{ row.group }}
                      </td>
                    </tr>
                    <tr
                      v-else
                      :data-process-row="row.index"
                      :class="{
                        'drag-source': processDragIndex === row.index,
                        'drag-target':
                          processDragOverIndex === row.index &&
                          processDragIndex !== row.index,
                      }"
                    >
                      <td class="text-center">
                        <v-chip size="x-small" color="primary" variant="tonal">
                          {{ row.index + 1 }}
                        </v-chip>
                      </td>
                      <td>
                        <div class="text-body-2 font-weight-medium">
                          {{ row.process.name }}
                        </div>
                        <div class="d-md-none text-caption text-medium-emphasis">
                          {{ row.process.department_name || 'Chưa gán phòng ban' }}
                        </div>
                      </td>
                      <td class="text-body-2 d-none d-md-table-cell">
                        {{ row.process.department_name || 'Chưa gán' }}
                      </td>
                      <td>
                        <v-select
                          :model-value="row.process.layer_scope || 'SINGLE'"
                          :items="layerScopeOptions"
                          item-title="label"
                          item-value="value"
                          density="compact"
                          variant="underlined"
                          hide-details
                          @update:model-value="
                            updateProcessScope(row.index, $event)
                          "
                        />
                      </td>
                      <td>
                        <v-select
                          :model-value="row.process.mode"
                          :items="processModeOptions"
                          item-title="label"
                          item-value="value"
                          density="compact"
                          variant="underlined"
                          hide-details
                          @update:model-value="
                            updateProcessMode(row.index, $event)
                          "
                        />
                      </td>
                      <td class="text-right text-body-2">
                        <div class="d-flex align-center justify-end ga-1">
                          <v-text-field
                            :model-value="row.process.standard_time_seconds"
                            type="number"
                            min="0"
                            step="1"
                            density="compact"
                            variant="underlined"
                            hide-details
                            suffix="s"
                            class="tg-inline"
                            @update:model-value="
                              updateProcessStandardTime(row.index, $event)
                            "
                          />
                        </div>
                        <div
                          v-if="row.process.layer_times?.scope === 'BOTH'"
                          class="text-caption text-medium-emphasis"
                        >
                          TOP {{ row.process.layer_times.top_seconds ?? 0 }} +
                          BOTTOM {{ row.process.layer_times.bottom_seconds ?? 0 }}
                        </div>
                      </td>
                      <td class="text-right process-actions">
                        <v-btn
                          icon="mdi-drag-vertical"
                          size="x-small"
                          variant="text"
                          class="drag-handle"
                          title="Giữ và kéo để đổi thứ tự"
                          @pointerdown.prevent="
                            startProcessDrag($event, row.index)
                          "
                          @pointermove="onProcessDragMove($event)"
                          @pointerup="endProcessDrag($event)"
                          @pointercancel="cancelProcessDrag"
                          @keydown.up.prevent="moveProcess(row.index, -1)"
                          @keydown.down.prevent="moveProcess(row.index, 1)"
                        />
                        <v-btn
                          icon="mdi-close"
                          size="x-small"
                          variant="text"
                          color="error"
                          @click="removeProcess(row.index)"
                        />
                      </td>
                    </tr>
                  </template>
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
import {
  allLayerCounts,
  resolveLayerTimes,
} from '@/utils/productionPlanning.js';

const router = useRouter();
const api = useProductionPlanningApi();
const LevelUser = localStorage.getItem('LevelUser');
const canManagePlan = computed(() =>
  ['Admin', 'Quản lý kinh doanh', 'Quản lý sản xuất'].includes(LevelUser)
);

const saving = ref(false);
const newProcessName = ref('');
const newProcessDepartment = ref('');
const newProcessTime = ref(0);
const newProcessManualTime = ref(0);
const newProcessTimeSource = ref('manual');
const newProcessMode = ref('MANUAL');
const newProcessScope = ref('SINGLE');
// const estimating = ref(false);
const selectedProcesses = ref([]);
const processDragIndex = ref(null);
const processDragOverIndex = ref(null);
const jobItems = ref([]);
const departments = ref([]);
const processTemplates = ref([]);
const selectedTemplateId = ref(null);
const autoDepartmentId = ref(null);
const autoJobName = ref('');
const autoModeName = ref('');
const autoScopeName = ref('');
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
  top_component_count: 0,
  top_pad_count: 0,
  bottom_component_count: 0,
  bottom_pad_count: 0,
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

const layerScopeOptions = [
  { value: 'SINGLE', label: 'Chung' },
  { value: 'TOP', label: 'TOP' },
  { value: 'BOTTOM', label: 'BOTTOM' },
  { value: 'BOTH', label: 'Cả hai mặt' },
];

const jobItemNames = computed(() => {
  const names = jobItems.value
    .filter((job) => job.is_active)
    .map((job) => job.name)
    .filter((name) => name);
  return [...new Set(names)];
});

const processTemplateOptions = computed(() =>
  processTemplates.value
    .filter((template) => template.is_active)
    .map((template) => ({
      title: template.name,
      value: template.id,
      item_count: template.item_count || (template.items || []).length,
    }))
);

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

function currentLayerCounts() {
  return allLayerCounts(planForm.value);
}

function applyProcessTemplate(id) {
  if (!id) return;
  const template = processTemplates.value.find(
    (item) => Number(item.id) === Number(id)
  );
  if (!template) return;
  const counts = currentLayerCounts();
  const rows = [];
  for (const step of template.items || []) {
    const job = jobItems.value.find(
      (item) => Number(item.id) === Number(step.job_item_id)
    );
    if (!job) continue;
    const times = resolveLayerTimes(job, counts);
    const seconds = times.total_seconds ?? 0;
    const departmentName = job.department_name || '';
    if (
      departmentName &&
      departmentAvailability[departmentName] === undefined
    ) {
      departmentAvailability[departmentName] = 0;
    }
    rows.push({
      name: job.name,
      group_name: job.group_name || '',
      department_name: departmentName,
      department_id: job.department_id ?? null,
      standard_time_seconds: seconds,
      manual_standard_time_seconds: 0,
      manual_time_source: 'manual',
      time_source: seconds > 0 ? 'throughput' : 'manual',
      mode: normalizeProcessMode(job.work_type),
      layer_scope: times.scope,
      layer_times: times,
      station_count: 0,
    });
  }
  selectedProcesses.value = rows;
  normalizeSelectedProcesses();
  syncProcessThroughputTimes();
  message.value = `Đã áp quy trình chuẩn ${template.name}`;
  snackbarSuccess.value = true;
}

function syncProcessThroughputTimes() {
  if (!selectedProcesses.value.length) return;
  const counts = currentLayerCounts();
  selectedProcesses.value = selectedProcesses.value.map((process) => {
    const job = findJobByName(process.name);
    const times = resolveLayerTimes(job, counts, process.layer_scope);
    const throughputTime = times.total_seconds;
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
      process.time_source === nextSource &&
      process.layer_scope === times.scope
    ) {
      return process;
    }
    return {
      ...process,
      standard_time_seconds: nextSeconds,
      time_source: nextSource,
      layer_scope: times.scope,
      layer_times: times,
    };
  });
}

function syncNewProcessTime() {
  const times = resolveLayerTimes(
    findJobByName(newProcessName.value),
    currentLayerCounts(),
    newProcessScope.value
  );
  if (times.total_seconds != null) {
    newProcessTime.value = times.total_seconds;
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
    () => planForm.value.top_component_count,
    () => planForm.value.top_pad_count,
    () => planForm.value.bottom_component_count,
    () => planForm.value.bottom_pad_count,
    newProcessName,
    newProcessScope,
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
    if (autoScopeName.value) {
      newProcessScope.value = 'SINGLE';
      autoScopeName.value = '';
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
    const scope = job.layer_scope || 'SINGLE';
    newProcessScope.value = scope;
    autoScopeName.value = job.name;
    return;
  }
  if (departmentAutoFilled.value && name !== autoJobName.value) {
    clearAutoDepartment();
  }
  if (autoModeName.value && name !== autoModeName.value) {
    newProcessMode.value = 'MANUAL';
    autoModeName.value = '';
  }
  if (autoScopeName.value && name !== autoScopeName.value) {
    newProcessScope.value = 'SINGLE';
    autoScopeName.value = '';
  }
}

function onScopeInput() {
  autoScopeName.value = '';
}

function onDepartmentInput(value) {
  const name = String(value || '').trim();
  const department = departments.value.find(
    (item) => String(item.name || '').trim() === name
  );
  autoDepartmentId.value = department?.id ?? null;
  autoJobName.value = '';
  departmentAutoFilled.value = false;
}

onMounted(async () => {
  const [jobs, templates, depts] = await Promise.allSettled([
    api.listJobItems(),
    api.listProcessTemplates(),
    api.listDepartments(),
  ]);
  jobItems.value =
    jobs.status === 'fulfilled' && Array.isArray(jobs.value) ? jobs.value : [];
  processTemplates.value =
    templates.status === 'fulfilled' && Array.isArray(templates.value)
      ? templates.value
      : [];
  departments.value =
    depts.status === 'fulfilled' && Array.isArray(depts.value)
      ? depts.value
      : [];
});

const usedDepartments = computed(() => {
  const names = selectedProcesses.value
    .map((process) => (process.department_name || '').trim())
    .filter((name) => name);
  return [...new Set(names)];
});

const departmentOptions = computed(() =>
  departments.value.map((department) => ({
    id: department.id,
    name: department.name,
  }))
);

function processGroup(process) {
  return String(process?.group_name || '').trim() || 'Chưa phân nhóm';
}

const processRows = computed(() => {
  const groups = new Map();
  selectedProcesses.value.forEach((process, index) => {
    const group = processGroup(process);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ type: 'item', process, index });
  });
  return Array.from(groups, ([group, rows]) => [
    { type: 'header', group, key: `header-${group}` },
    ...rows.map((row) => ({ ...row, key: `process-${row.index}` })),
  ]).flat();
});

function normalizeSelectedProcesses() {
  const groups = new Map();
  for (const process of selectedProcesses.value) {
    const group = processGroup(process);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(process);
  }
  selectedProcesses.value = Array.from(groups.values()).flat();
}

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
    group_name: findJobByName(name)?.group_name || '',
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
    layer_scope: newProcessScope.value,
    layer_times: resolveLayerTimes(
      findJobByName(name),
      currentLayerCounts(),
      newProcessScope.value
    ),
    station_count: 0,
  });
  if (departmentName && departmentAvailability[departmentName] === undefined) {
    departmentAvailability[departmentName] = 0;
  }
  normalizeSelectedProcesses();
  syncProcessThroughputTimes();
  newProcessName.value = '';
  newProcessDepartment.value = '';
  autoDepartmentId.value = null;
  autoJobName.value = '';
  autoModeName.value = '';
  autoScopeName.value = '';
  departmentAutoFilled.value = false;
  newProcessTime.value = 0;
  newProcessManualTime.value = 0;
  newProcessTimeSource.value = 'manual';
  newProcessMode.value = 'MANUAL';
  newProcessScope.value = 'SINGLE';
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
  normalizeSelectedProcesses();
}

function moveProcess(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= selectedProcesses.value.length) return;
  const list = [...selectedProcesses.value];
  [list[index], list[target]] = [list[target], list[index]];
  selectedProcesses.value = list;
  normalizeSelectedProcesses();
}

function moveProcessTo(from, to) {
  if (from == null || to == null || from === to) return;
  const list = [...selectedProcesses.value];
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  selectedProcesses.value = list;
  normalizeSelectedProcesses();
}

function startProcessDrag(event, index) {
  processDragIndex.value = index;
  processDragOverIndex.value = index;
  event.currentTarget.setPointerCapture?.(event.pointerId);
}

function onProcessDragMove(event) {
  if (processDragIndex.value == null) return;
  const row = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest?.('[data-process-row]');
  const index = row ? Number(row.dataset.processRow) : null;
  if (Number.isInteger(index)) processDragOverIndex.value = index;
}

function endProcessDrag(event) {
  moveProcessTo(processDragIndex.value, processDragOverIndex.value);
  processDragIndex.value = null;
  processDragOverIndex.value = null;
  event?.currentTarget?.releasePointerCapture?.(event.pointerId);
}

function cancelProcessDrag() {
  processDragIndex.value = null;
  processDragOverIndex.value = null;
}

function updateProcessStandardTime(index, value) {
  const process = selectedProcesses.value[index];
  if (!process) return;
  const seconds = Math.max(0, Number(value) || 0);
  const list = [...selectedProcesses.value];
  list[index] = {
    ...process,
    standard_time_seconds: seconds,
    manual_standard_time_seconds: seconds,
    manual_time_source: 'manual',
    time_source: 'manual',
  };
  selectedProcesses.value = list;
}

function updateProcessMode(index, value) {
  const process = selectedProcesses.value[index];
  if (!process) return;
  const list = [...selectedProcesses.value];
  list[index] = {
    ...process,
    mode: normalizeProcessMode(value),
  };
  selectedProcesses.value = list;
}

function updateProcessScope(index, value) {
  const process = selectedProcesses.value[index];
  if (!process) return;
  const list = [...selectedProcesses.value];
  list[index] = { ...process, layer_scope: value };
  selectedProcesses.value = list;
  syncProcessThroughputTimes();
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

  const counts = currentLayerCounts();
  saving.value = true;
  try {
    const result = await api.createPlan({
      ...planForm.value,
      component_count:
        counts.top_component_count + counts.bottom_component_count,
      pad_count: counts.top_pad_count + counts.bottom_pad_count,
      top_component_count: counts.top_component_count,
      bottom_component_count: counts.bottom_component_count,
      top_pad_count: counts.top_pad_count,
      bottom_pad_count: counts.bottom_pad_count,
      layer: 'TOP',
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
        layer_scope: process.layer_scope || 'SINGLE',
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

.drag-handle {
  cursor: grab;
  touch-action: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.drag-source {
  opacity: 0.5;
}

.drag-target td {
  border-top: 2px solid rgb(var(--v-theme-primary));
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

.tg-inline {
  max-width: 88px;
}

.period-toggle :deep(.v-btn) {
  min-height: 40px;
}
</style>
