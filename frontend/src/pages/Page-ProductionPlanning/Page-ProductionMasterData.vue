<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[
        { title: 'Sản xuất' },
        { title: 'Kế hoạch sản xuất', to: '/Ke-hoach-san-xuat' },
        { title: 'Danh mục' },
      ]"
      back-to="/Ke-hoach-san-xuat"
    />

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-card
        variant="elevated"
        elevation="0"
        class="rounded-xl border app-card-fill"
      >
        <v-tabs v-model="tab" color="primary" density="comfortable">
          <v-tab value="departments" class="text-caption">
            <v-icon start icon="mdi-office-building-outline" />
            Phòng ban
          </v-tab>
          <v-tab value="jobItems" class="text-caption">
            <v-icon start icon="mdi-briefcase-outline" />
            Nghiệp vụ
          </v-tab>
          <v-tab value="employees" class="text-caption">
            <v-icon start icon="mdi-account-outline" />
            Nhân sự
          </v-tab>
        </v-tabs>

        <v-divider />

        <v-window v-model="tab" class="pa-4">
          <v-window-item value="departments">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openDepartment()" />
              <v-spacer />
              <InputSearch v-model="searchDepartment" />
            </div>

            <AppDataTable
              v-model:search="searchDepartment"
              :headers="departmentHeaders"
              :items="departments"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có phòng ban"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openDepartment(item)" />
                  <ButtonRemove
                    :disabled="Number(item.process_count) > 0"
                    @click="askDelete('department', item)"
                  />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>

          <v-window-item value="jobItems">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openJobItem()" />
              <v-spacer />
              <InputSearch v-model="searchJobItem" />
            </div>

            <AppDataTable
              v-model:search="searchJobItem"
              :headers="jobHeaders"
              :items="jobItems"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có nghiệp vụ"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.keywords="{ item }">
                <span class="text-caption text-medium-emphasis">
                  {{ item.keywords || '—' }}
                </span>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openJobItem(item)" />
                  <ButtonRemove
                    :disabled="Number(item.employee_count) > 0"
                    @click="askDelete('jobItem', item)"
                  />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>

          <v-window-item value="employees">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openEmployee()" />
              <v-spacer />
              <InputSearch v-model="searchEmployee" />
            </div>

            <AppDataTable
              v-model:search="searchEmployee"
              :headers="employeeHeaders"
              :items="employees"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có nhân sự"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.jobs="{ item }">
                <div class="d-flex flex-wrap ga-1">
                  <v-chip
                    v-for="job in (item.jobs || []).slice(0, 2)"
                    :key="job.id"
                    size="x-small"
                    variant="tonal"
                    color="teal"
                  >
                    {{ job.name }}
                  </v-chip>
                  <span
                    v-if="(item.jobs || []).length > 2"
                    class="text-caption text-medium-emphasis"
                  >
                    +{{ item.jobs.length - 2 }}
                  </span>
                </div>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openEmployee(item)" />
                  <ButtonRemove @click="askDelete('employee', item)" />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>
        </v-window>
      </v-card>
    </v-card-text>

    <v-dialog v-model="jobDialog" max-width="560">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ jobForm.id ? 'Sửa nghiệp vụ' : 'Thêm nghiệp vụ' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="5">
              <v-text-field
                v-model="jobForm.code"
                label="Mã nghiệp vụ"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="7">
              <v-text-field
                v-model="jobForm.name"
                label="Tên nghiệp vụ"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-select
                v-model="jobForm.department_id"
                :items="departments"
                item-title="name"
                item-value="id"
                label="Phòng ban"
                density="compact"
                variant="outlined"
                hide-details
                clearable
                prepend-inner-icon="mdi-domain"
              />
            </v-col>
            <v-col cols="12">
              <v-text-field
                v-model="jobForm.keywords"
                label="Từ khóa (cách nhau bằng dấu phẩy)"
                density="compact"
                variant="outlined"
                hide-details
                hint="VD: han, hàn, solder, reflow"
                persistent-hint
              />
            </v-col>
            <v-col cols="12">
              <v-textarea
                v-model="jobForm.description"
                label="Mô tả"
                rows="2"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-switch
                v-model="jobForm.is_active"
                label="Đang sử dụng"
                color="primary"
                density="compact"
                hide-details
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <ButtonCancel @click="jobDialog = false" />
          <ButtonSave :loading="saving" @click="saveJobItem" />
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="employeeDialog" max-width="640">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ employeeForm.id ? 'Sửa nhân sự' : 'Thêm nhân sự' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model="employeeForm.code"
                label="Mã nhân sự"
                density="compact"
                variant="outlined"
                hide-details
                :readonly="Boolean(employeeForm.lockedCode)"
              />
            </v-col>
            <v-col cols="12" sm="8">
              <v-text-field
                v-model="employeeForm.name"
                label="Tên nhân sự"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="employeeForm.department_id"
                :items="departments"
                item-title="name"
                item-value="id"
                label="Phòng ban"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-switch
                v-model="employeeForm.is_active"
                label="Đang sử dụng"
                color="primary"
                density="compact"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-select
                v-model="employeeForm.job_ids"
                :items="jobItems.filter((item) => item.is_active)"
                item-title="name"
                item-value="id"
                label="Nghiệp vụ phụ trách"
                multiple
                chips
                closable-chips
                density="compact"
                variant="outlined"
                hide-details
                hint="Chọn một hoặc nhiều nghiệp vụ; hệ thống sẽ gán vào công đoạn phù hợp."
                persistent-hint
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <ButtonCancel @click="employeeDialog = false" />
          <ButtonSave :loading="saving" @click="saveEmployee" />
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="departmentDialog" max-width="480">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ departmentForm.id ? 'Sửa phòng ban' : 'Thêm phòng ban' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="5">
              <v-text-field
                v-model="departmentForm.code"
                label="Mã"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="7">
              <v-text-field
                v-model="departmentForm.name"
                label="Tên phòng ban"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="departmentDialog = false">Huỷ</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveDepartment">
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="processDialog" max-width="560">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ processForm.id ? 'Sửa công đoạn' : 'Thêm công đoạn' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="5">
              <v-text-field
                v-model="processForm.code"
                label="Mã"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="7">
              <v-text-field
                v-model="processForm.name"
                label="Tên công đoạn"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-select
                v-model="processForm.department_id"
                :items="departments"
                item-title="name"
                item-value="id"
                label="Phòng ban"
                density="compact"
                variant="outlined"
                hide-details
                clearable
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="processDialog = false">Huỷ</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveProcess">
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="stationDialog" max-width="720">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ stationForm.id ? 'Sửa trạm' : 'Thêm trạm' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="3">
              <v-text-field
                v-model="stationForm.code"
                label="Mã trạm"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="5">
              <v-text-field
                v-model="stationForm.name"
                label="Tên trạm"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="2">
              <v-text-field
                v-model.number="stationForm.sequence"
                label="Thứ tự"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="2">
              <v-text-field
                v-model.number="stationForm.parallel_capacity"
                label="Song song"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.standard_time_seconds"
                label="TG chuẩn"
                type="number"
                min="0"
                step="0.1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.reference_actual_seconds"
                label="TG thực tế tham chiếu"
                type="number"
                min="0"
                step="0.1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-switch
                v-model="stationForm.is_active"
                label="Hoạt động"
                color="primary"
                density="compact"
                hide-details
                inset
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-select
                v-model="stationForm.measurement_mode"
                :items="measurementModes"
                item-title="label"
                item-value="value"
                label="Cách đo"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.batch_size"
                label="Cỡ lô"
                type="number"
                min="1"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
                :disabled="stationForm.measurement_mode !== 'BATCH'"
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="stationDialog = false">Huỷ</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveStation">
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Xoá dữ liệu?
        </v-card-title>
        <v-card-text>
          Xoá <b>{{ deleteTarget?.item?.name }}</b
          >. Thao tác này không thể hoàn tác.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialog = false">Huỷ</v-btn>
          <v-btn color="error" :loading="saving" @click="confirmDelete">
            Xoá
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
    <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
  </v-card>
</template>

<script setup>
import { nextTick, onMounted, reactive, ref, watch } from 'vue';
import AppDataTable from '@/components/App-DataTable.vue';
import InputSearch from '@/components/Input-Search.vue';
import PageHeader from '@/components/Page-Header.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import { useProductionPlanningApi } from '@/composables/ProductionPlanning/useProductionPlanningApi.js';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonSave from '@/components/Button-Save.vue';
import ButtonEdit from '@/components/Button-Edit.vue';
import ButtonRemove from '@/components/Button-Remove.vue';

const api = useProductionPlanningApi();

const tab = ref('departments');
const loading = ref(false);
const loadingStations = ref(false);
const saving = ref(false);
const departments = ref([]);
const processes = ref([]);
const stations = ref([]);
const shifts = ref([]);
const loadingShifts = ref(false);
const jobItems = ref([]);
const employees = ref([]);
const searchJobItem = ref('');
const searchEmployee = ref('');
const selectedProcessId = ref(null);
const searchDepartment = ref('');
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const departmentDialog = ref(false);
const processDialog = ref(false);
const stationDialog = ref(false);
const jobDialog = ref(false);
const employeeDialog = ref(false);
const deleteDialog = ref(false);
const deleteTarget = ref(null);

const departmentForm = reactive({ id: null, code: '', name: '' });
const processForm = reactive({
  id: null,
  code: '',
  name: '',
  department_id: null,
});
const stationForm = reactive({
  id: null,
  code: '',
  name: '',
  sequence: 1,
  standard_time_seconds: 0,
  reference_actual_seconds: 0,
  parallel_capacity: 1,
  measurement_mode: 'PER_PCS',
  batch_size: null,
  is_active: true,
});

const measurementModes = [
  { value: 'PER_PCS', label: 'Per PCS' },
  { value: 'BATCH', label: 'Theo lô (batch)' },
];

const jobForm = reactive({
  id: null,
  code: '',
  name: '',
  keywords: '',
  description: '',
  department_id: null,
  is_active: true,
});
const employeeForm = reactive({
  id: null,
  code: '',
  name: '',
  department_id: null,
  job_ids: [],
  is_active: true,
  lockedCode: false,
});

const departmentHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên phòng ban', key: 'name', sortable: true },
  { title: 'Công đoạn', key: 'process_count', align: 'center' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

const jobHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên nghiệp vụ', key: 'name', sortable: true },
  { title: 'Phòng ban', key: 'department_name', sortable: true },
  { title: 'Từ khóa', key: 'keywords' },
  { title: 'Nhân sự', key: 'employee_count', align: 'center' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

const employeeHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên nhân sự', key: 'name', sortable: true },
  { title: 'Phòng ban', key: 'department_name', sortable: true },
  { title: 'Nghiệp vụ', key: 'jobs' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

function showSuccess(text) {
  message.value = text;
  snackbarSuccess.value = false;
  nextTick(() => {
    snackbarSuccess.value = true;
  });
}

function showError(error, fallback) {
  errorMessage.value = error.response?.data?.error || fallback;
  snackbarFailed.value = true;
}

async function loadDepartments() {
  loading.value = true;
  try {
    departments.value = await api.listDepartments();
  } catch (error) {
    showError(error, 'Không tải được phòng ban');
  } finally {
    loading.value = false;
  }
}

async function loadProcesses() {
  loading.value = true;
  try {
    processes.value = await api.listProcesses();
    if (
      !selectedProcessId.value ||
      !processes.value.some((item) => item.id === selectedProcessId.value)
    ) {
      selectedProcessId.value = processes.value[0]?.id ?? null;
    }
  } catch (error) {
    showError(error, 'Không tải được công đoạn');
  } finally {
    loading.value = false;
  }
}

async function loadStations() {
  if (!selectedProcessId.value) {
    stations.value = [];
    return;
  }
  loadingStations.value = true;
  try {
    stations.value = await api.listStations(selectedProcessId.value);
  } catch (error) {
    showError(error, 'Không tải được danh sách trạm');
  } finally {
    loadingStations.value = false;
  }
}

async function loadShifts() {
  loadingShifts.value = true;
  try {
    shifts.value = (await api.listShifts()) || [];
  } catch (error) {
    showError(error, 'Không tải được ca làm việc');
  } finally {
    loadingShifts.value = false;
  }
}

async function loadJobItems() {
  try {
    jobItems.value = (await api.listJobItems()) || [];
  } catch (error) {
    showError(error, 'Không tải được nghiệp vụ');
  }
}

async function loadEmployees() {
  try {
    employees.value = (await api.listEmployees()) || [];
  } catch (error) {
    showError(error, 'Không tải được nhân sự');
  }
}

async function loadAll() {
  await Promise.all([
    loadDepartments(),
    loadProcesses(),
    loadShifts(),
    loadJobItems(),
    loadEmployees(),
  ]);
  await loadStations();
}

function openJobItem(item = null) {
  Object.assign(jobForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
    keywords: item?.keywords ?? '',
    description: item?.description ?? '',
    department_id: item?.department_id ?? null,
    is_active: item ? !!item.is_active : true,
  });
  jobDialog.value = true;
}

async function saveJobItem() {
  saving.value = true;
  try {
    const payload = {
      code: jobForm.code,
      name: jobForm.name,
      keywords: jobForm.keywords,
      description: jobForm.description,
      department_id: jobForm.department_id ?? null,
      is_active: jobForm.is_active ? 1 : 0,
    };
    if (jobForm.id) {
      await api.updateJobItem(jobForm.id, payload);
    } else {
      await api.addJobItem(payload);
    }
    jobDialog.value = false;
    showSuccess('Đã lưu nghiệp vụ');
    await Promise.all([loadJobItems(), loadEmployees()]);
  } catch (error) {
    showError(error, 'Không lưu được nghiệp vụ');
  } finally {
    saving.value = false;
  }
}

function openEmployee(item = null) {
  Object.assign(employeeForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
    department_id: item?.department_id ?? departments.value[0]?.id ?? null,
    job_ids: (item?.jobs || []).map((job) => job.id),
    is_active: item ? !!item.is_active : true,
    lockedCode: false,
  });
  employeeDialog.value = true;
}

async function saveEmployee() {
  saving.value = true;
  try {
    const payload = {
      code: employeeForm.code,
      name: employeeForm.name,
      department_id: employeeForm.department_id,
      job_ids: employeeForm.job_ids,
      is_active: employeeForm.is_active ? 1 : 0,
    };
    if (employeeForm.id) {
      await api.updateEmployee(employeeForm.id, payload);
    } else {
      await api.addEmployee(payload);
    }
    employeeDialog.value = false;
    showSuccess('Đã lưu nhân sự');
    await Promise.all([loadEmployees(), loadJobItems()]);
  } catch (error) {
    showError(error, 'Không lưu được nhân sự');
  } finally {
    saving.value = false;
  }
}

function openDepartment(item = null) {
  Object.assign(departmentForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
  });
  departmentDialog.value = true;
}

async function saveDepartment() {
  saving.value = true;
  try {
    if (departmentForm.id) {
      await api.updateDepartment(departmentForm.id, {
        code: departmentForm.code,
        name: departmentForm.name,
      });
    } else {
      await api.addDepartment({
        code: departmentForm.code,
        name: departmentForm.name,
      });
    }
    departmentDialog.value = false;
    showSuccess('Đã lưu phòng ban');
    await loadDepartments();
  } catch (error) {
    showError(error, 'Không lưu được phòng ban');
  } finally {
    saving.value = false;
  }
}

async function saveProcess() {
  saving.value = true;
  try {
    if (processForm.id) {
      await api.updateProcess(processForm.id, {
        code: processForm.code,
        name: processForm.name,
        department_id: processForm.department_id,
      });
    } else {
      await api.addProcess({
        code: processForm.code,
        name: processForm.name,
        department_id: processForm.department_id,
      });
    }
    processDialog.value = false;
    showSuccess('Đã lưu công đoạn');
    await loadProcesses();
  } catch (error) {
    showError(error, 'Không lưu được công đoạn');
  } finally {
    saving.value = false;
  }
}

async function saveStation() {
  saving.value = true;
  try {
    const payload = {
      code: stationForm.code,
      name: stationForm.name,
      sequence: stationForm.sequence,
      standard_time_seconds: stationForm.standard_time_seconds,
      reference_actual_seconds: stationForm.reference_actual_seconds,
      parallel_capacity: stationForm.parallel_capacity,
      measurement_mode: stationForm.measurement_mode,
      batch_size:
        stationForm.measurement_mode === 'BATCH'
          ? stationForm.batch_size
          : null,
      is_active: stationForm.is_active ? 1 : 0,
    };
    if (stationForm.id) {
      await api.updateStation(stationForm.id, payload);
    } else {
      await api.addStation(selectedProcessId.value, payload);
    }
    stationDialog.value = false;
    showSuccess('Đã lưu trạm');
    await Promise.all([loadStations(), loadProcesses()]);
  } catch (error) {
    showError(error, 'Không lưu được trạm');
  } finally {
    saving.value = false;
  }
}

function askDelete(type, item) {
  deleteTarget.value = { type, item };
  deleteDialog.value = true;
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  const { type, item } = deleteTarget.value;
  saving.value = true;
  try {
    let successText = 'Đã xoá dữ liệu';
    if (type === 'department') await api.deleteDepartment(item.id);
    if (type === 'process') await api.deleteProcess(item.id);
    if (type === 'station') await api.deleteStation(item.id);
    if (type === 'shift') await api.deleteShift(item.id);
    if (type === 'jobItem') await api.deleteJobItem(item.id);
    if (type === 'employee') {
      const result = await api.deleteEmployee(item.id);
      successText = result?.message || successText;
    }
    deleteDialog.value = false;
    showSuccess(successText);
    await Promise.all([
      loadDepartments(),
      loadProcesses(),
      loadStations(),
      loadShifts(),
      loadJobItems(),
      loadEmployees(),
    ]);
  } catch (error) {
    showError(error, 'Không xoá được dữ liệu');
  } finally {
    saving.value = false;
  }
}

watch(selectedProcessId, loadStations);

onMounted(loadAll);
</script>

<style scoped>
.process-select {
  max-width: 360px;
}
</style>
