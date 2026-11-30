<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[
        { title: 'Sản xuất' },
        { title: 'Kế hoạch sản xuất', to: '/Ke-hoach-san-xuat' },
        { title: 'Chờ duyệt' },
      ]"
      back-to="/Ke-hoach-san-xuat"
    />

    <v-card-text class="d-flex flex-column ga-3">
      <div class="d-flex flex-wrap align-center ga-2">
        <div class="text-h6 font-weight-bold">Kế hoạch chờ duyệt</div>
        <v-chip size="small" color="info" variant="tonal">
          {{ plans.length }}
        </v-chip>
        <v-spacer />
        <v-btn
          variant="outlined"
          prepend-icon="mdi-refresh"
          class="text-caption"
          :loading="loading"
          @click="loadPlans"
        >
          Tải lại
        </v-btn>
      </div>

      <v-alert
        v-if="!canApprove"
        type="warning"
        variant="tonal"
        density="compact"
      >
        Bạn chỉ có quyền xem danh sách chờ duyệt. Cần cấp quản lý sản xuất để
        duyệt/từ chối.
      </v-alert>

      <v-card variant="flat" border class="rounded-xl">
        <v-card-text>
          <v-table v-if="plans.length" density="comfortable">
            <thead>
              <tr>
                <th class="text-left">Mã kế hoạch</th>
                <th class="text-left">Khách hàng</th>
                <th class="text-left">Đơn hàng</th>
                <th class="text-left">Ngày SX</th>
                <th class="text-right">Target</th>
                <th class="text-left">Khả thi</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="plan in plans" :key="plan.id">
                <td class="text-left">
                  <div class="font-weight-bold">{{ plan.plan_code }}</div>
                  <div class="text-caption text-medium-emphasis">
                    {{ plan.process_count || 0 }} công đoạn ·
                    {{ plan.station_count || 0 }} trạm
                  </div>
                </td>
                <td class="text-left">{{ plan.customer_name || "—" }}</td>
                <td class="text-left">{{ plan.order_name || "—" }}</td>
                <td class="text-left">{{ formatDate(plan.production_date) }}</td>
                <td class="text-right">
                  {{ formatNumber(plan.target_quantity, 0) }}
                </td>
                <td class="text-left">
                  <v-chip
                    size="x-small"
                    variant="tonal"
                    :color="
                      FEASIBILITY_COLOR[plan.feasibility_status] || 'grey'
                    "
                  >
                    {{
                      FEASIBILITY_LABEL[plan.feasibility_status] ||
                      plan.feasibility_status
                    }}
                  </v-chip>
                </td>
                <td class="text-right">
                  <v-btn
                    size="small"
                    variant="text"
                    color="primary"
                    prepend-icon="mdi-eye-outline"
                    @click="goDetail(plan.id)"
                  >
                    Xem
                  </v-btn>
                  <v-btn
                    v-if="canApprove"
                    size="small"
                    variant="tonal"
                    color="success"
                    prepend-icon="mdi-check-circle-outline"
                    :loading="busyId === plan.id"
                    class="ms-1"
                    @click="approve(plan)"
                  >
                    Duyệt
                  </v-btn>
                  <v-btn
                    v-if="canApprove"
                    size="small"
                    variant="tonal"
                    color="error"
                    prepend-icon="mdi-close-circle-outline"
                    :disabled="busyId === plan.id"
                    class="ms-1"
                    @click="askReject(plan)"
                  >
                    Từ chối
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>

          <div v-else class="text-caption text-medium-emphasis py-6 text-center">
            Không có kế hoạch nào đang chờ duyệt.
          </div>
        </v-card-text>
      </v-card>
    </v-card-text>

    <v-dialog v-model="rejectDialog" max-width="460">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Từ chối kế hoạch?
        </v-card-title>
        <v-card-text>
          <div class="text-body-2 mb-2">
            Kế hoạch <b>{{ rejectingPlan?.plan_code }}</b> sẽ quay về trạng thái
            Nháp để chỉnh sửa.
          </div>
          <v-text-field
            v-model="rejectComment"
            label="Lý do từ chối"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="rejectDialog = false">Huỷ</v-btn>
          <v-btn color="error" :loading="rejecting" @click="confirmReject">
            Từ chối
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
    <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
  </v-card>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import PageHeader from "@/components/Page-Header.vue";
import SnackbarFailed from "@/components/Snackbar-Failed.vue";
import SnackbarSuccess from "@/components/Snackbar-Success.vue";
import { useProductionPlanningApi } from "@/composables/ProductionPlanning/useProductionPlanningApi.js";
import {
  FEASIBILITY_COLOR,
  FEASIBILITY_LABEL,
  formatNumber,
} from "@/utils/productionPlanning.js";

const router = useRouter();
const api = useProductionPlanningApi();

const plans = ref([]);
const loading = ref(false);
const busyId = ref(null);
const rejecting = ref(false);
const rejectDialog = ref(false);
const rejectingPlan = ref(null);
const rejectComment = ref("");
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref("");
const errorMessage = ref("");

const canApprove = computed(() =>
  ["Admin", "Quản lý tổng", "Quản lý sản xuất", "Quản lý kĩ thuật", "Quản lý QC"].includes(
    localStorage.getItem("LevelUser"),
  ),
);

async function loadPlans() {
  loading.value = true;
  try {
    plans.value = (await api.listPendingApprovals()) || [];
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || "Không tải được danh sách chờ duyệt";
    snackbarFailed.value = true;
  } finally {
    loading.value = false;
  }
}

function goDetail(id) {
  router.push(`/Ke-hoach-san-xuat/${id}`);
}

async function approve(plan) {
  busyId.value = plan.id;
  try {
    const result = await api.transitionPlan(plan.id, {
      action: "APPROVE",
      comment: "",
    });
    message.value = result.message || "Đã duyệt kế hoạch";
    snackbarSuccess.value = true;
    await loadPlans();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || "Không duyệt được kế hoạch";
    snackbarFailed.value = true;
  } finally {
    busyId.value = null;
  }
}

function askReject(plan) {
  rejectingPlan.value = plan;
  rejectComment.value = "";
  rejectDialog.value = true;
}

async function confirmReject() {
  if (!rejectingPlan.value) return;
  rejecting.value = true;
  try {
    const result = await api.transitionPlan(rejectingPlan.value.id, {
      action: "REJECT",
      comment: rejectComment.value,
    });
    rejectDialog.value = false;
    message.value = result.message || "Đã từ chối kế hoạch";
    snackbarSuccess.value = true;
    await loadPlans();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || "Không từ chối được kế hoạch";
    snackbarFailed.value = true;
  } finally {
    rejecting.value = false;
  }
}

function formatDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value || "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

onMounted(loadPlans);
</script>
