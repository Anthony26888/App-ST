<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[
        { title: 'Sản xuất' },
        { title: 'Kế hoạch sản xuất', to: '/Ke-hoach-san-xuat' },
        { title: planData?.plan?.plan_code || 'Chi tiết' },
      ]"
      back-to="/Ke-hoach-san-xuat"
    />

    <v-card-text class="d-flex flex-column ga-4">
      <v-skeleton-loader
        v-if="loading"
        type="card, article, card, article"
        class="rounded-xl"
      />

      <v-alert
        v-else-if="loadError"
        type="error"
        variant="tonal"
        class="rounded-xl"
      >
        {{ loadError }}
      </v-alert>

      <template v-else-if="planData">
        <PlanHeader
          :plan="planForm"
          :saving="saving"
          :locked="locked"
          @reset="resetSimulation"
          @save="savePlan"
          @submit="submitPlan"
          @settings="openSettings"
        />

        <v-alert
          v-if="locked"
          type="info"
          variant="tonal"
          class="rounded-xl"
          density="compact"
        >
          Kế hoạch đã gửi duyệt/chốt nên chỉ xem và mô phỏng cục bộ, không thể
          lưu thay đổi.
        </v-alert>

        <PlanKpiCards
          :plan="planForm"
          :calculation="calculation"
          :manpower-shortage="departmentShortage"
          :ai-staffing="appliedAiStaffing"
        />

        <ProductionFlowBoard
          :processes="calculation.processes"
          :selected-process-id="selectedProcessId"
          :actual-metrics="actualMetrics"
          @select="selectProcess"
        />

        <v-row dense>
          <v-col cols="12">
            <LineBalanceChart
              :calculation="calculation"
              :plan="planForm"
              :effective-takt="calculation.effective_takt_seconds"
              :target-quantity="planTargetQuantity"
              :actual-metrics="actualMetrics"
              :actual-locked="actualLocked"
              :actual-analysis-loading="actualAnalysisLoading"
              :has-actual-analysis="Boolean(actualAnalysis)"
              :actual-analysis-warning-count="actualWarningCount"
              :mapping-loading="mappingLoading"
              :mapping-locked="locked"
              :locked="locked"
              :signature="chartSignature"
              :allocations="allocations"
              :job-items="jobItems"
              @select="selectProcess"
              @assign="openEmployeePicker"
              @edit-actual="openActualDialog"
              @analyze-actual="analyzeActualStaffing"
              @show-actual-analysis="openActualAnalysis"
              @map-employees="openMappingDialog"
              @update-time="updateProcessTime"
              @apply-overtime="applyProcessOvertime"
              @clear-overtime="clearProcessOvertime"
            />
          </v-col>
        </v-row>

        <v-row dense align="stretch">
          <v-col cols="12" md="6">
            <ScenarioComparisonTable
              class="scenario-comparison-card h-100"
              :plan="planForm"
              :departments="departmentsForm"
              :processes="effectiveProcesses"
              :current-hours="currentHours"
              @select-hours="setHours"
            />
          </v-col>
          <v-col cols="12" md="6">
            <WorkforceByDepartment
              class="workforce-department-card h-100"
              :processes="calculation.processes"
              :allocations="allocations"
              :show-auto-assign="true"
              :disabled="locked || mappingLoading"
              @auto-assign="openMappingDialog"
            />
          </v-col>
        </v-row>
      </template>
    </v-card-text>

    <v-dialog
      :model-value="settingsDialog"
      max-width="980"
      scrollable
      @update:model-value="onSettingsVisibility"
    >
      <v-card class="plan-settings-dialog rounded-xl">
        <v-card-title class="d-flex align-start ga-2">
          <div>
            <div class="text-subtitle-1 font-weight-bold">Cài đặt mô phỏng</div>
            <div class="text-caption text-medium-emphasis">
              Thông tin kế hoạch, thông số mô phỏng và nhân lực khả dụng
            </div>
          </div>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Đóng"
            @click="closeSettings"
          />
        </v-card-title>

        <v-card-text>
          <div class="text-subtitle-2 font-weight-bold mb-2">
            Thông tin kế hoạch
          </div>
          <v-row dense align="end">
            <v-col cols="12" md="4">
              <v-text-field
                v-model="settingsForm.customer_name"
                label="Tên khách hàng"
                density="compact"
                variant="outlined"
                hide-details
                :readonly="locked"
                prepend-inner-icon="mdi-account-outline"
              />
            </v-col>
            <v-col cols="12" md="5">
              <v-text-field
                v-model="settingsForm.order_name"
                label="Đơn hàng"
                density="compact"
                variant="outlined"
                hide-details
                :readonly="locked"
                prepend-inner-icon="mdi-cart-outline"
              />
            </v-col>
            <v-col cols="12" md="3">
              <v-text-field
                v-model.number="settingsForm.order_quantity"
                label="Tổng đơn"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                :readonly="locked"
                suffix="pcs"
                prepend-inner-icon="mdi-counter"
              />
            </v-col>
          </v-row>

          <v-divider class="my-4" />

          <PlanControls v-model="settingsForm" />

          <v-divider class="my-4" />

          <DepartmentAvailabilityEditor
            :departments="settingsDepartments"
            :disabled="locked"
            :employee-counts="departmentEmployeeCounts"
            @update:availability="updateSettingsDepartmentAvailability"
          />
        </v-card-text>

        <v-card-actions class="flex-wrap ga-2">
          <div class="text-caption text-medium-emphasis">
            Thay đổi chỉ áp dụng khi bấm "Lưu". Đóng dialog để huỷ thay đổi chưa
            lưu.
          </div>
          <v-spacer />
          <ButtonSave
            :loading="saving"
            :disabled="locked"
            @click="saveSettings"
          />
        </v-card-actions>
      </v-card>
    </v-dialog>

    <EmployeeMappingDialog
      v-model="mappingDialog"
      :preview="mappingPreview"
      :employees="mappingEmployees"
      :saving="mappingSaving"
      :locked="locked"
      @apply="applyMapping"
    />

    <EmployeePickerDialog
      v-model="pickerDialog"
      :process="pickerProcess"
      :station="pickerStation"
      :employees="mappingEmployees"
      :allocations="allocations"
      :station-labels="stationLabels"
      :locked="locked"
      :saving="pickerSaving"
      @save="saveStationAssignment"
    />

    <v-dialog v-model="versionDialog" max-width="760">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Phiên bản v{{ versionDetail?.version_number ?? '' }}
        </v-card-title>
        <v-card-text>
          <pre class="version-json">{{ versionJson }}</pre>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="versionDialog = false">Đóng</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <MeasuredTimeDialog
      v-model="actualDialog"
      :process="actualProcess"
      :station="actualStation"
      :existing-metrics="actualDialogMetrics"
      :submitting="savingActual"
      :locked="actualLocked"
      @save="saveMeasuredTime"
    />

    <ActualAiAnalysisDialog
      v-model="actualAnalysisDialog"
      :analysis="actualAnalysis"
      :plan="planForm"
      :locked="locked"
      :saving="saving"
      @apply="applyActualAnalysis"
    />

    <ApprovalDialog
      v-model="approvalDialog"
      :busy="approving"
      @submit="submitApproval"
    />

    <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
    <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
  </v-card>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import PageHeader from '@/components/Page-Header.vue';
import ActualAiAnalysisDialog from '@/components/ProductionPlanning/ActualAiAnalysisDialog.vue';
import ApprovalDialog from '@/components/ProductionPlanning/ApprovalDialog.vue';
import DepartmentAvailabilityEditor from '@/components/ProductionPlanning/DepartmentAvailabilityEditor.vue';
import EmployeeMappingDialog from '@/components/ProductionPlanning/EmployeeMappingDialog.vue';
import EmployeePickerDialog from '@/components/ProductionPlanning/EmployeePickerDialog.vue';
import LineBalanceChart from '@/components/ProductionPlanning/LineBalanceChart.vue';
import MeasuredTimeDialog from '@/components/ProductionPlanning/MeasuredTimeDialog.vue';
import PlanControls from '@/components/ProductionPlanning/PlanControls.vue';
import PlanHeader from '@/components/ProductionPlanning/PlanHeader.vue';
import PlanKpiCards from '@/components/ProductionPlanning/PlanKpiCards.vue';
import ProductionFlowBoard from '@/components/ProductionPlanning/ProductionFlowBoard.vue';
import ScenarioComparisonTable from '@/components/ProductionPlanning/ScenarioComparisonTable.vue';
import WorkforceByDepartment from '@/components/ProductionPlanning/WorkforceByDepartment.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import { useProductionPlanningApi } from '@/composables/ProductionPlanning/useProductionPlanningApi.js';
import {
  allLayerCounts,
  applyProcessOverrides,
  calculateActualMetrics,
  calculateLineBalance,
  resolveLayerTimes,
  round2,
  toNumber,
} from '@/utils/productionPlanning.js';
import ButtonSave from '@/components/Button-Save.vue';

const route = useRoute();
const api = useProductionPlanningApi();

const planId = computed(() => route.params.id);
const loading = ref(false);
const saving = ref(false);
const planData = ref(null);
const planForm = ref({});
const appliedAiStaffing = computed(() => planData.value?.ai_staffing || null);
const departmentsForm = ref([]);
const processOverrides = ref({});
const selectedProcessId = ref(null);
const jobItems = ref([]);
const detailPanelRef = ref(null);
const loadError = ref('');
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const approvals = ref([]);
const versions = ref([]);
const actuals = ref([]);
const actualSummary = ref([]);
const actualAnalysis = ref(null);
const actualAnalysisDialog = ref(false);
const actualAnalysisLoading = ref(false);
const settingsDialog = ref(false);
const settingsForm = ref({});
const settingsDepartments = ref([]);
const mappingDialog = ref(false);
const mappingPreview = ref({});
const mappingEmployees = ref([]);
const mappingLoading = ref(false);
const mappingSaving = ref(false);
const pickerDialog = ref(false);
const pickerProcess = ref(null);
const pickerStation = ref(null);
const pickerSaving = ref(false);
const actualDialog = ref(false);
const actualProcess = ref(null);
const actualStation = ref(null);
const downtimes = ref([]);
const downtimeSummary = ref([]);
const allocations = ref([]);
const savingActual = ref(false);
const approving = ref(false);
const approvalDialog = ref(false);
const versionDialog = ref(false);
const versionDetail = ref(null);

const versionJson = computed(() =>
  versionDetail.value?.snapshot
    ? JSON.stringify(versionDetail.value.snapshot, null, 2)
    : ''
);

const locked = computed(
  () => String(planForm.value.status || 'Draft') !== 'Draft'
);

const effectiveProcesses = computed(() =>
  applyProcessOverrides(planData.value?.processes || [], processOverrides.value)
);

function findJobByName(name) {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return null;
  return (
    jobItems.value.find(
      (job) => String(job.name || '').trim().toLowerCase() === clean
    ) || null
  );
}

function scaleLayerStations(stations, totalSeconds) {
  const list = Array.isArray(stations) ? stations : [];
  if (!list.length) return list;
  const current = list.reduce(
    (sum, station) => sum + Math.max(0, toNumber(station.standard_time_seconds, 0)),
    0,
  );
  if (current <= 0) {
    return list.map((station) => ({
      ...station,
      standard_time_seconds: round2(totalSeconds / list.length),
    }));
  }
  return list.map((station) => ({
    ...station,
    standard_time_seconds: round2(
      (Math.max(0, toNumber(station.standard_time_seconds, 0)) * totalSeconds) /
        current,
    ),
  }));
}

function processesForDisplay() {
  const counts = allLayerCounts(planForm.value);
  return effectiveProcesses.value.map((process) => {
    const job = findJobByName(process.process_name);
    const times = resolveLayerTimes(
      job,
      counts,
      process.layer_scope
    );
    const total = times.total_seconds;
    if (total == null) {
      return {
        ...process,
        layer_scope: times.scope,
        layer_times: times,
      };
    }
    return {
      ...process,
      layer_scope: times.scope,
      standard_time_seconds: total,
      stations: scaleLayerStations(process.stations || [], total),
      layer_times: times,
    };
  });
}

const calculation = computed(() =>
  calculateLineBalance({
    plan: planForm.value,
    departments: departmentsForm.value,
    processes: processesForDisplay(),
  })
);

const actualLocked = computed(() =>
  ['Cancelled', 'Rejected'].includes(String(planForm.value.status || 'Draft'))
);

const planTargetQuantity = computed(() =>
  toNumber(planForm.value.target_quantity, 0)
);

const actualMetrics = computed(() =>
  calculateActualMetrics({
    processes: calculation.value.processes,
    actualSummary: actualSummary.value,
    netAvailableSeconds: calculation.value.net_available_seconds,
    targetQuantity: planTargetQuantity.value,
    efficiencyPercent: planForm.value.efficiency_percent,
  })
);

const actualWarningCount = computed(
  () =>
    Object.values(actualMetrics.value.byProcess || {}).filter(
      (row) => row.meets_target === false
    ).length
);

const actualDialogMetrics = computed(() => {
  const key = String(
    actualProcess.value?.plan_process_id ??
      actualProcess.value?.process_id ??
      ''
  );
  return actualMetrics.value.byProcess[key] || null;
});

const currentHours = computed(() =>
  Math.max(0, toNumber(planForm.value.gross_available_seconds) / 3600)
);

const departmentShortage = computed(() => {
  const byDepartment = new Map();
  for (const process of calculation.value.processes) {
    const key = process.department_id ?? 'none';
    if (!byDepartment.has(key)) {
      byDepartment.set(key, {
        available: toNumber(process.available_manpower),
        required: 0,
        allocated: 0,
      });
    }
    const row = byDepartment.get(key);
    row.available = Math.max(
      row.available,
      toNumber(process.available_manpower)
    );
    row.required += toNumber(process.required_manpower);
    row.allocated += toNumber(process.allocated_manpower);
  }
  return [...byDepartment.values()].reduce(
    (sum, row) =>
      sum + Math.max(0, row.required - Math.min(row.available, row.allocated)),
    0
  );
});

const departmentEmployeeCounts = computed(() => {
  const counts = {};
  for (const employee of mappingEmployees.value) {
    if (!Number(employee.is_active ?? 1)) continue;
    const key = String(employee.department_id ?? '');
    if (!key || key === 'null') continue;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
});

const stationLabels = computed(() => {
  const map = {};
  for (const process of calculation.value.processes || []) {
    for (const station of process.stations || []) {
      if (station.plan_station_id == null) continue;
      const processName = process.process_name || 'Công đoạn';
      map[station.plan_station_id] = station.station_name
        ? `${processName} · ${station.station_name}`
        : processName;
    }
  }
  return map;
});

function syncDepartmentAvailability() {
  const counts = departmentEmployeeCounts.value;
  if (!Object.keys(counts).length) return;
  departmentsForm.value = departmentsForm.value.map((department) => {
    const key = String(department.department_id ?? '');
    if (counts[key] === undefined) return department;
    return { ...department, available_manpower: counts[key] };
  });
}

async function loadJobItems() {
  try {
    jobItems.value = (await api.listJobItems()) || [];
  } catch (error) {
    console.warn('Không tải được nghiệp vụ', error);
    jobItems.value = [];
  }
}

async function loadEmployees() {
  try {
    mappingEmployees.value = (await api.listEmployees()) || [];
    syncDepartmentAvailability();
  } catch (error) {
    console.warn('Không tải được danh mục nhân sự', error);
  }
}

const chartSignature = computed(() =>
  JSON.stringify({
    plan: planForm.value,
    departments: departmentsForm.value.map((item) => ({
      id: item.department_id,
      available: item.available_manpower,
    })),
    overrides: processOverrides.value,
  })
);

function applyDetail(detail, { keepSelection = false } = {}) {
  if (!detail) return;
  const previousSelection = selectedProcessId.value;
  planData.value = detail;
  planForm.value = { ...detail.plan };
  departmentsForm.value = (detail.departments || []).map((item) => ({
    ...item,
  }));
  processOverrides.value = {};
  actualAnalysis.value = detail.ai_staffing || null;
  actualAnalysisDialog.value = false;
  const canKeep =
    keepSelection &&
    (detail.processes || []).some((item) => item.id === previousSelection);
  selectedProcessId.value = canKeep
    ? previousSelection
    : (detail.processes?.[0]?.id ?? null);
}

async function loadPlan() {
  loading.value = true;
  loadError.value = '';
  try {
    const detail = await api.getPlan(planId.value);
    applyDetail(detail);
    await Promise.all([loadSideData(), loadEmployees(), loadJobItems()]);
  } catch (error) {
    loadError.value =
      error.response?.data?.error || 'Không tải được kế hoạch sản xuất';
  } finally {
    loading.value = false;
  }
}

async function loadSideData() {
  const id = planId.value;
  const results = await Promise.allSettled([
    api.listApprovals(id),
    api.listVersions(id),
    api.listActuals(id),
    api.listDowntime(id),
    api.listAllocations(id),
  ]);

  const [approvalRes, versionRes, actualRes, downtimeRes, allocationRes] =
    results;

  approvals.value =
    approvalRes.status === 'fulfilled' ? approvalRes.value || [] : [];
  versions.value =
    versionRes.status === 'fulfilled' ? versionRes.value || [] : [];

  if (actualRes.status === 'fulfilled' && actualRes.value) {
    actuals.value = actualRes.value.items || [];
    actualSummary.value = actualRes.value.summary || [];
  } else {
    actuals.value = [];
    actualSummary.value = [];
  }

  if (downtimeRes.status === 'fulfilled' && downtimeRes.value) {
    downtimes.value = downtimeRes.value.items || [];
    downtimeSummary.value = downtimeRes.value.summary || [];
  } else {
    downtimes.value = [];
    downtimeSummary.value = [];
  }

  allocations.value =
    allocationRes.status === 'fulfilled' ? allocationRes.value || [] : [];
}

async function transitionPlan({ action, comment = '' }) {
  approving.value = true;
  try {
    const result = await api.transitionPlan(planId.value, { action, comment });
    if (result.plan) {
      planForm.value = { ...result.plan };
      planData.value = { ...(planData.value || {}), plan: result.plan };
    }
    message.value = result.message || 'Đã cập nhật trạng thái kế hoạch';
    snackbarSuccess.value = true;
    await loadSideData();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không cập nhật được trạng thái kế hoạch';
    snackbarFailed.value = true;
  } finally {
    approving.value = false;
  }
}

async function submitApproval({ action, comment }) {
  await transitionPlan({ action, comment });
  approvalDialog.value = false;
}

function openActualDialog({ process, station } = {}) {
  if (!process || actualLocked.value) return;
  actualProcess.value = process;
  actualStation.value = station || process.stations?.[0] || null;
  actualDialog.value = true;
}

async function saveMeasuredTime(payload) {
  savingActual.value = true;
  try {
    const result = await api.addActual(planId.value, payload);
    message.value = result.message || 'Đã ghi nhận thời gian thực tế';
    snackbarSuccess.value = true;
    actualDialog.value = false;
    await loadSideData();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không ghi nhận được thời gian thực tế';
    snackbarFailed.value = true;
  } finally {
    savingActual.value = false;
  }
}

async function analyzeActualStaffing() {
  if (actualAnalysisLoading.value || actualLocked.value) return;
  actualAnalysisLoading.value = true;
  try {
    const result = await api.analyzeActuals(planId.value);
    actualAnalysis.value = result;
    actualAnalysisDialog.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error ||
      'Không phân tích được nhân lực theo thời gian thực tế';
    snackbarFailed.value = true;
  } finally {
    actualAnalysisLoading.value = false;
  }
}

function actualAnalysisIsStale(analysis = actualAnalysis.value) {
  if (!analysis) return true;
  const analysisTarget = toNumber(analysis.target_quantity, -1);
  const analysisNet = toNumber(analysis.net_available_seconds, -1);
  if (
    analysisTarget >= 0 &&
    Math.abs(analysisTarget - planTargetQuantity.value) > 0.01
  ) {
    return true;
  }
  const planNet = toNumber(calculation.value.net_available_seconds, -1);
  if (analysisNet >= 0 && Math.abs(analysisNet - planNet) > 0.01) {
    return true;
  }
  return false;
}

function openActualAnalysis() {
  if (actualAnalysis.value && !actualAnalysisIsStale()) {
    actualAnalysisDialog.value = true;
    return;
  }

  const actualReady =
    Boolean(actualMetrics.value?.complete) && planTargetQuantity.value > 0;

  if (!actualReady) {
    errorMessage.value =
      'Cần nhập đủ thời gian thực tế cho tất cả công đoạn trước khi đề xuất nhân lực';
    snackbarFailed.value = true;
    return;
  }

  analyzeActualStaffing();
}

async function applyActualAnalysis(rows = []) {
  if (locked.value || saving.value) return;

  const currentAnalysis = actualAnalysis.value;
  if (actualAnalysisIsStale(currentAnalysis)) {
    await analyzeActualStaffing();
    return;
  }
  const previousOverrides = { ...processOverrides.value };
  const previousBasisMode = planForm.value.basis_mode;
  const previousDepartments = departmentsForm.value.map((department) => ({
    ...department,
  }));
  const next = { ...processOverrides.value };
  const proposedByDepartment = new Map();

  for (const row of rows) {
    const proposed = Math.max(0, Math.trunc(toNumber(row.proposed_staff, 0)));
    const departmentId =
      row.department_id == null ? null : Number(row.department_id);
    if (departmentId != null) {
      const department = proposedByDepartment.get(departmentId) || {
        total: 0,
        name: '',
      };
      department.total += proposed;
      department.name =
        department.name || row.department_name || `Phòng ${departmentId}`;
      proposedByDepartment.set(departmentId, department);
    }

    const processId = row.plan_process_id ?? row.process_key;
    if (!processId) continue;

    const processOverride = { ...(next[processId] || {}) };
    const actualSeconds = Math.max(0, toNumber(row.actual_seconds, 0));
    if (actualSeconds > 0) {
      processOverride.actual_total_seconds_per_pcs = actualSeconds;
    }
    if (!row.use_machine) {
      processOverride.manual_manpower = proposed;
    }
    next[processId] = processOverride;
  }

  processOverrides.value = next;
  if (proposedByDepartment.size) {
    const nextDepartments = departmentsForm.value.map((department) => ({
      ...department,
    }));
    for (const [departmentId, proposal] of proposedByDepartment) {
      const index = nextDepartments.findIndex(
        (department) => Number(department.department_id) === departmentId
      );
      if (index >= 0) {
        const department = nextDepartments[index];
        nextDepartments[index] = {
          ...department,
          available_manpower: Math.max(
            toNumber(department.available_manpower, 0),
            proposal.total
          ),
        };
      } else {
        nextDepartments.push({
          department_id: departmentId,
          department_name: proposal.name,
          available_manpower: proposal.total,
        });
      }
    }
    departmentsForm.value = nextDepartments;
  }

  planForm.value = {
    ...planForm.value,
    basis_mode: 'ACTUAL',
  };

  const saved = await savePlan({
    quiet: true,
    aiStaffing: {
      analysis: currentAnalysis,
      rows,
    },
  });
  if (saved) {
    message.value =
      'Đã lưu đề xuất nhân lực và chuyển cơ sở tính sang thực tế.';
    snackbarSuccess.value = true;
    return;
  }

  processOverrides.value = previousOverrides;
  planForm.value = {
    ...planForm.value,
    basis_mode: previousBasisMode,
  };
  departmentsForm.value = previousDepartments;
}

function resetSimulation() {
  if (!planData.value) return;
  applyDetail(planData.value, { keepSelection: true });
}

async function openMappingDialog() {
  if (locked.value || mappingLoading.value) return;
  mappingLoading.value = true;
  try {
    const preview = await api.previewEmployeeMapping(planId.value);
    mappingPreview.value = preview || {};
    if (Array.isArray(preview?.employees)) {
      mappingEmployees.value = preview.employees;
    }
    mappingDialog.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không phân tích được nhân sự';
    snackbarFailed.value = true;
  } finally {
    mappingLoading.value = false;
  }
}

async function applyMapping(rows = []) {
  if (locked.value || mappingSaving.value) return;
  mappingSaving.value = true;
  try {
    const result = await api.applyEmployeeMapping(planId.value, { rows });
    mappingDialog.value = false;
    await loadSideData();
    message.value = result?.message || 'Đã áp dụng phân công nhân sự';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không áp dụng được phân công nhân sự';
    snackbarFailed.value = true;
  } finally {
    mappingSaving.value = false;
  }
}

function openEmployeePicker(payload) {
  if (locked.value || pickerSaving.value) return;
  pickerProcess.value = payload?.process || null;
  pickerStation.value = payload?.station || null;
  if (!pickerProcess.value || !pickerStation.value?.plan_station_id) return;
  pickerDialog.value = true;
}

async function saveStationAssignment(row) {
  if (locked.value || pickerSaving.value || !row?.plan_station_id) return;
  pickerSaving.value = true;
  try {
    const result = await api.assignStationEmployee(planId.value, {
      plan_station_id: row.plan_station_id,
      assigned: row.assigned || [],
    });
    pickerDialog.value = false;
    await loadSideData();
    message.value = result?.message || 'Đã chỉ định nhân viên cho công đoạn';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không chỉ định được nhân viên';
    snackbarFailed.value = true;
  } finally {
    pickerSaving.value = false;
  }
}

function selectProcess(process) {
  selectedProcessId.value = process.plan_process_id;
  nextTick(() => {
    detailPanelRef.value?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  });
}

function updateSettingsDepartmentAvailability({ department_id, value }) {
  settingsDepartments.value = settingsDepartments.value.map((department) =>
    department.department_id === department_id
      ? { ...department, available_manpower: value }
      : department
  );
}

function setHours(hours) {
  const gross = Math.max(0, Number(hours) || 0) * 3600;
  const currentGross = Math.max(
    0,
    toNumber(planForm.value.gross_available_seconds)
  );
  const lossSeconds = Math.max(0, toNumber(planForm.value.break_seconds));
  const lossRatio = currentGross > 0 ? lossSeconds / currentGross : 0;
  planForm.value = {
    ...planForm.value,
    gross_available_seconds: gross,
    break_seconds: gross * lossRatio,
  };
}

function setProcessOverride(processId, patch = {}) {
  const next = { ...processOverrides.value };
  const current = { ...(next[processId] || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null) delete current[key];
    else current[key] = value;
  }
  next[processId] = current;
  processOverrides.value = next;
}

function updateProcessTime({ process, seconds } = {}) {
  if (locked.value || !process) return;
  const processId = process.plan_process_id ?? process.id;
  if (processId == null) return;
  const value = Math.max(5, toNumber(seconds, 0));
  if (String(planForm.value.basis_mode || 'STANDARD').toUpperCase() === 'ACTUAL') {
    setProcessOverride(processId, {
      actual_total_seconds_per_pcs: value,
    });
    return;
  }
  setProcessOverride(processId, {
    standard_time_seconds: value,
  });
}

async function applyProcessOvertime({ process, seconds } = {}) {
  if (locked.value || !process) return;
  const processId = process.plan_process_id ?? process.id;
  if (processId == null) return;
  const value = Math.max(0, toNumber(seconds, 0));
  if (value <= 0) return;
  setProcessOverride(processId, { overtime_seconds: value });
  await persistOvertimeAndRebalance(
    process,
    'Đã áp dụng tăng ca và cập nhật lại nhân lực công đoạn.'
  );
}

async function clearProcessOvertime({ process } = {}) {
  if (locked.value || !process) return;
  const processId = process.plan_process_id ?? process.id;
  if (processId == null) return;
  setProcessOverride(processId, { overtime_seconds: 0 });
  await persistOvertimeAndRebalance(
    process,
    'Đã bỏ tăng ca và cân bằng lại nhân lực công đoạn.'
  );
}

async function persistOvertimeAndRebalance(process, successMessage) {
  const saved = await savePlan({ quiet: true });
  if (!saved) return;
  const balanced = await rebalanceEmployeeAllocations(process);
  if (!balanced) return;
  message.value = successMessage;
  snackbarSuccess.value = true;
}

async function rebalanceEmployeeAllocations(process) {
  const station = process?.stations?.[0] || process;
  const stationId = Number(station?.plan_station_id);
  if (!stationId) return true;
  try {
    const preview = await api.previewEmployeeMapping(planId.value, {
      station_ids: [stationId],
    });
    const row = (preview?.rows || []).find(
      (item) => Number(item.plan_station_id) === stationId
    );
    if (!row) return true;
    const result = await api.applyEmployeeMapping(planId.value, {
      rows: [
        {
          plan_station_id: row.plan_station_id,
          assigned: (row.assigned || []).map((item) => ({ ...item })),
        },
      ],
    });
    await loadSideData();
    message.value =
      result?.message || 'Đã cập nhật lại nhân lực cho công đoạn tăng ca.';
    snackbarSuccess.value = true;
    return true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error ||
      'Không cập nhật được danh sách nhân lực sau tăng ca';
    snackbarFailed.value = true;
    return false;
  }
}

function buildPayload({
  plan = planForm.value,
  departments = departmentsForm.value,
} = {}) {
  const effective = applyProcessOverrides(
    planData.value?.processes || [],
    processOverrides.value
  );
  return {
    ...plan,
    layer: 'TOP',
    departments: departments.map((department) => ({
      department_id: department.department_id,
      available_manpower: Math.max(0, toNumber(department.available_manpower)),
    })),
    processes: effective.map((process, index) => ({
      process_id: process.process_id,
      department_id: process.department_id,
      sequence: process.sequence ?? index + 1,
      planned_quantity: process.planned_quantity || plan.target_quantity,
      manual_manpower: process.manual_manpower,
      actual_total_seconds_per_pcs:
        process.actual_total_seconds_per_pcs,
      use_machine: process.use_machine ? 1 : 0,
      work_type:
        process.work_type || (process.use_machine ? 'MACHINE' : 'MANUAL'),
      layer_scope: process.layer_scope || 'SINGLE',
      standard_time_seconds: process.standard_time_seconds,
      overtime_seconds: Math.max(
        0,
        toNumber(process.overtime_seconds, 0)
      ),
      notes: process.notes || '',
      stations: (process.stations || []).map((station) => ({
        station_id: station.station_id,
        sequence: station.sequence,
        standard_time_seconds: station.standard_time_seconds,
        reference_actual_seconds: station.reference_actual_seconds,
        parallel_capacity: station.parallel_capacity,
        measurement_mode: station.measurement_mode,
        batch_size: station.batch_size,
        planned_quantity: station.planned_quantity,
      })),
    })),
  };
}

async function savePlan({
  quiet = false,
  aiStaffing = null,
  plan = null,
  departments = null,
} = {}) {
  if (locked.value) {
    errorMessage.value = 'Kế hoạch đã chốt, không thể lưu thay đổi';
    snackbarFailed.value = true;
    return false;
  }

  saving.value = true;
  try {
    const payload = buildPayload(
      plan || departments
        ? {
            plan: plan || planForm.value,
            departments: departments || departmentsForm.value,
          }
        : {}
    );
    if (aiStaffing) {
      payload.ai_staffing = aiStaffing;
    }
    const result = await api.updatePlan(planId.value, payload);
    applyDetail(result.detail, { keepSelection: true });
    await loadSideData();
    if (!quiet) {
      message.value = result.message || 'Đã lưu kế hoạch sản xuất';
      snackbarSuccess.value = true;
    }
    return true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không lưu được kế hoạch sản xuất';
    snackbarFailed.value = true;
    return false;
  } finally {
    saving.value = false;
  }
}

function openSettings() {
  if (!planData.value) return;
  settingsForm.value = { ...planForm.value };
  settingsDepartments.value = departmentsForm.value.map((department) => ({
    ...department,
  }));
  settingsDialog.value = true;
}

function closeSettings() {
  settingsDialog.value = false;
  settingsForm.value = {};
  settingsDepartments.value = [];
}

function onSettingsVisibility(value) {
  if (value) {
    settingsDialog.value = true;
    return;
  }
  closeSettings();
}

async function saveSettings() {
  const saved = await savePlan({
    plan: settingsForm.value,
    departments: settingsDepartments.value,
  });
  if (!saved) return;
  settingsForm.value = { ...planForm.value };
  settingsDepartments.value = departmentsForm.value.map((department) => ({
    ...department,
  }));
  settingsDialog.value = false;
}

async function submitPlan() {
  const saved = await savePlan({ quiet: true });
  if (!saved) return;

  saving.value = true;
  try {
    const result = await api.submitPlan(planId.value);
    if (result.detail) applyDetail(result.detail, { keepSelection: true });
    message.value = result.message || 'Đã gửi duyệt kế hoạch sản xuất';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không gửi duyệt được kế hoạch';
    snackbarFailed.value = true;
  } finally {
    saving.value = false;
  }
}

watch(
  () =>
    calculation.value.processes.map((item) => item.plan_process_id).join(','),
  () => {
    const exists = calculation.value.processes.some(
      (process) => process.plan_process_id === selectedProcessId.value
    );
    if (!exists) {
      selectedProcessId.value =
        calculation.value.processes[0]?.plan_process_id ?? null;
    }
  }
);

onMounted(loadPlan);
</script>

<style scoped>
.version-json {
  max-height: 55vh;
  overflow: auto;
  padding: 12px;
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  font-size: 0.72rem;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
