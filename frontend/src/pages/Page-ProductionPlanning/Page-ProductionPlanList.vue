<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[{ title: 'Sản xuất' }, { title: 'Kế hoạch sản xuất' }]"
    />

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-row dense class="mb-3">
        <v-col cols="6" md="4">
          <CardStatistic
            title="Tổng kế hoạch"
            :value="plans.length"
            icon="mdi-calendar-clock-outline"
            color="primary"
            subtitle="Tất cả kế hoạch"
          />
        </v-col>
        <!-- <v-col cols="6" md="3">
          <CardStatistic
            title="Bản nháp"
            :value="countStatus('Draft')"
            icon="mdi-pencil-outline"
            color="warning"
            subtitle="Chưa gửi duyệt"
          />
        </v-col> -->
        <v-col cols="6" md="4">
          <CardStatistic
            title="Khả thi"
            :value="countFeasibility('FEASIBLE')"
            icon="mdi-check-decagram-outline"
            color="success"
            subtitle="Đủ năng lực"
          />
        </v-col>
        <v-col cols="6" md="4">
          <CardStatistic
            title="Rủi ro / thiếu"
            :value="
              countFeasibility('AT_RISK') + countFeasibility('INFEASIBLE')
            "
            icon="mdi-alert-outline"
            color="error"
            subtitle="Cần cân đối lại"
          />
        </v-col>
      </v-row>

      <v-card
        variant="elevated"
        elevation="0"
        class="rounded-xl border app-card-fill"
      >
        <v-card-title class="d-flex align-center flex-wrap ga-2 pe-2">
          <ButtonAdd v-if="canManagePlan" @add="goCreate" />
          <!-- <v-btn
            variant="outlined"
            color="primary"
            prepend-icon="mdi-refresh"
            class="text-caption"
            :loading="loading"
            @click="loadPlans"
          >
            Tải lại
          </v-btn> -->
          <v-btn
            v-if="canManageMasterData"
            variant="tonal"
            color="secondary"
            prepend-icon="mdi-cog-outline"
            class="text-caption"
            @click="goMasterData"
          >
            Danh mục
          </v-btn>
          <!-- <v-btn
            variant="tonal"
            color="info"
            prepend-icon="mdi-check-decagram-outline"
            class="text-caption"
            @click="goApprovals"
          >
            Chờ duyệt
            <v-badge
              v-if="pendingCount"
              :content="pendingCount"
              color="error"
              inline
              class="ms-2"
            />
          </v-btn> -->
          <v-spacer />
          <InputSearch v-model="search" />
        </v-card-title>

        <!-- <v-card-text class="pb-0">
          <div class="d-flex flex-wrap ga-2 mb-2">
            <v-chip
              v-for="option in statusOptions"
              :key="option.value"
              :color="option.color"
              :variant="statusFilter === option.value ? 'flat' : 'tonal'"
              size="small"
              @click="statusFilter = option.value"
            >
              {{ option.label }}
            </v-chip>
          </div>
        </v-card-text> -->

        <v-card-text class="pt-0">
          <AppDataTable
            v-model:search="search"
            :headers="headers"
            :items="filteredPlans"
            :loading="loading"
            item-value="id"
            no-data-text="Chưa có kế hoạch sản xuất"
            @click:row="onRowClick"
          >
            <template #item.plan_code="{ item }">
              <div class="font-weight-bold">{{ item.plan_code }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ item.order_code || 'Nhập tay' }}
              </div>
            </template>

            <template #item.customer_name="{ item }">
              <div class="text-body-2">
                {{ item.customer_name || '—' }}
              </div>
            </template>

            <template #item.order_name="{ item }">
              <div class="text-body-2">
                {{ item.order_name || item.product_name || '—' }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ item.process_count || 0 }} công đoạn ·
                {{ item.station_count || 0 }} trạm
              </div>
            </template>

            <template #item.production_date="{ item }">
              {{ formatDate(item.production_date) }}
            </template>

            <template #item.target_quantity="{ item }">
              <div class="text-right font-weight-medium">
                {{ formatNumber(item.target_quantity, 0) }}
              </div>
              <div class="text-caption text-medium-emphasis text-right">
                Đơn {{ formatNumber(item.order_quantity, 0) }}
              </div>
            </template>

            <template #item.capacity_quantity="{ item }">
              {{ formatNumber(item.capacity_quantity, 0) }}
            </template>

            <template #item.feasibility_status="{ item }">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="FEASIBILITY_COLOR[item.feasibility_status] || 'grey'"
              >
                {{
                  FEASIBILITY_LABEL[item.feasibility_status] ||
                  item.feasibility_status
                }}
              </v-chip>
            </template>

            <template #item.status="{ item }">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="PLAN_STATUS_COLOR[item.status] || 'grey'"
              >
                {{ PLAN_STATUS_LABEL[item.status] || item.status }}
              </v-chip>
            </template>

            <template #item.actions="{ item }">
              <div class="d-flex ga-1 justify-end">
                <v-btn
                  icon="mdi-eye-outline"
                  size="small"
                  variant="text"
                  color="primary"
                  @click.stop="goDetail(item.id)"
                />
                <v-btn
                  icon="mdi-delete-outline"
                  size="small"
                  variant="text"
                  color="error"
                  :disabled="
                    [
                      'PendingApproval',
                      'Approved',
                      'Running',
                      'Completed',
                    ].includes(item.status)
                  "
                  @click.stop="askDelete(item)"
                />
              </div>
            </template>
          </AppDataTable>
        </v-card-text>
      </v-card>
    </v-card-text>

    <v-dialog v-model="deleteDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Xoá kế hoạch?
        </v-card-title>
        <v-card-text>
          Xoá <b>{{ deletingPlan?.plan_code }}</b
          >. Thao tác này không thể hoàn tác.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            class="text-caption"
            variant="text"
            @click="deleteDialog = false"
            >Huỷ</v-btn
          >
          <v-btn
            class="text-caption"
            color="error"
            :loading="deleting"
            @click="confirmDelete"
          >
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
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppDataTable from '@/components/App-DataTable.vue';
import ButtonAdd from '@/components/Button-Add.vue';
import CardStatistic from '@/components/Card-Statistic.vue';
import InputSearch from '@/components/Input-Search.vue';
import PageHeader from '@/components/Page-Header.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import { useProductionPlanningApi } from '@/composables/ProductionPlanning/useProductionPlanningApi.js';
import {
  FEASIBILITY_COLOR,
  FEASIBILITY_LABEL,
  PLAN_STATUS_COLOR,
  PLAN_STATUS_LABEL,
  formatNumber,
} from '@/utils/productionPlanning.js';

const router = useRouter();
const api = useProductionPlanningApi();
const LevelUser = localStorage.getItem('LevelUser');
const canManagePlan = computed(() =>
  ['Admin', 'Quản lý kinh doanh', 'Quản lý sản xuất'].includes(LevelUser)
);
const canManageMasterData = computed(() =>
  ['Admin', 'Quản lý sản xuất'].includes(LevelUser)
);

const plans = ref([]);
const pendingApprovals = ref([]);
const search = ref('');
const loading = ref(false);
const statusFilter = ref('all');
const deleteDialog = ref(false);
const deleting = ref(false);
const deletingPlan = ref(null);
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

// const statusOptions = [
//   { label: 'Tất cả', value: 'all', color: 'grey' },
//   { label: 'Nháp', value: 'Draft', color: 'warning' },
//   { label: 'Chờ duyệt', value: 'PendingApproval', color: 'info' },
//   { label: 'Đã duyệt', value: 'Approved', color: 'success' },
//   { label: 'Đang SX', value: 'Running', color: 'teal' },
//   { label: 'Hoàn thành', value: 'Completed', color: 'primary' },
// ];

// const pendingCount = computed(() => pendingApprovals.value.length);

const headers = [
  { title: 'Mã kế hoạch', key: 'plan_code', sortable: true },
  { title: 'Khách hàng', key: 'customer_name', sortable: true },
  { title: 'Đơn hàng', key: 'order_name', sortable: true },
  { title: 'Ngày sản xuất', key: 'production_date', sortable: true },
  { title: 'Target', key: 'target_quantity', sortable: true, align: 'end' },
  {
    title: 'Năng lực',
    key: 'capacity_quantity',
    sortable: true,
    align: 'end',
  },
  {
    title: 'Khả thi',
    key: 'feasibility_status',
    sortable: true,
    align: 'center',
  },
  // { title: 'Trạng thái', key: 'status', sortable: true, align: 'center' },
  {
    title: '',
    key: 'actions',
    sortable: false,
    align: 'end',
    width: 90,
  },
];

const filteredPlans = computed(() => {
  if (statusFilter.value === 'all') return plans.value;
  return plans.value.filter((plan) => plan.status === statusFilter.value);
});

// function countStatus(status) {
//   return plans.value.filter((plan) => plan.status === status).length;
// }

function countFeasibility(status) {
  return plans.value.filter((plan) => plan.feasibility_status === status)
    .length;
}

function formatDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value || '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function goCreate() {
  router.push('/Ke-hoach-san-xuat/Tao-moi');
}

function goMasterData() {
  router.push('/Ke-hoach-san-xuat/Danh-muc');
}

// function goApprovals() {
//   router.push('/Ke-hoach-san-xuat/Duyet');
// }

function goDetail(id) {
  router.push(`/Ke-hoach-san-xuat/${id}`);
}

function onRowClick(_event, payload) {
  if (payload?.item?.id) goDetail(payload.item.id);
}

async function loadPlans() {
  loading.value = true;
  try {
    const [rows, pending] = await Promise.all([
      api.listPlans(),
      api.listPendingApprovals().catch(() => []),
    ]);
    plans.value = rows || [];
    pendingApprovals.value = pending || [];
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không tải được danh sách kế hoạch';
    snackbarFailed.value = true;
  } finally {
    loading.value = false;
  }
}

function askDelete(plan) {
  deletingPlan.value = plan;
  deleteDialog.value = true;
}

async function confirmDelete() {
  if (!deletingPlan.value) return;
  deleting.value = true;
  try {
    await api.deletePlan(deletingPlan.value.id);
    deleteDialog.value = false;
    message.value = 'Đã xoá kế hoạch sản xuất';
    snackbarSuccess.value = true;
    await loadPlans();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không xoá được kế hoạch';
    snackbarFailed.value = true;
  } finally {
    deleting.value = false;
  }
}

onMounted(loadPlans);
</script>
