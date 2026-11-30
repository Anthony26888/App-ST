<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      back-to="/Bao-gia"
      :crumbs="[
        { title: 'Kinh doanh', to: '/Bao-gia' },
        { title: quote?.quote_no || 'Chi tiết báo giá' },
      ]"
    >
      <template #actions>
        <v-btn
          variant="tonal"
          color="success"
          prepend-icon="mdi-microsoft-excel"
          class="text-caption"
          @click="downloadFile('Export')"
        >
          Xuất Excel
        </v-btn>
        <!-- <v-btn
          variant="tonal"
          color="warning"
          prepend-icon="mdi-alert-circle-outline"
          class="text-caption ms-2"
          @click="downloadFile('UnmappedExport')"
        >
          Dòng chưa mapping
        </v-btn>
        <v-btn
          variant="tonal"
          color="secondary"
          prepend-icon="mdi-content-duplicate"
          class="text-caption ms-2"
          @click="cloneQuote"
        >
          Nhân bản
        </v-btn>
        <v-btn
          variant="tonal"
          color="error"
          prepend-icon="mdi-delete-outline"
          class="text-caption ms-2"
          @click="dialogDelete = true"
        >
          Xoá
        </v-btn> -->
      </template>
    </PageHeader>

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-row class="mb-3">
        <v-col cols="6" md="4">
          <CardStatistic
            title="Tổng tiền"
            :subtitle="formatMoney(unitPricePerBoard)"
            :value="formatMoney(unitPricePerBoard * boardQty)"
            icon="mdi-cash-multiple"
            color="primary"
          />
        </v-col>
        <v-col cols="6" md="4">
          <CardStatistic
            title="Số board"
            :value="quote?.board_qty || 0"
            icon="mdi-layers-outline"
            color="info"
          />
        </v-col>
        <!-- <v-col cols="6" md="3">
          <CardStatistic
            title="Trạng thái"
            :value="quote?.status || '—'"
            icon="mdi-progress-check"
            :color="statusColor(quote?.status)"
          />
        </v-col> -->
        <v-col cols="6" md="4">
          <CardStatistic
            title="Dòng cần kiểm tra"
            :value="reviewItems.length"
            icon="mdi-alert-outline"
            color="warning"
          />
        </v-col>
      </v-row>

      <v-card
        variant="elevated"
        elevation="0"
        class="rounded-xl border app-card-fill"
      >
        <v-card-title class="d-flex align-center flex-wrap ga-2">
          <span class="text-subtitle-1 font-weight-bold">{{
            quote?.quote_no
          }}</span>
          <v-chip
            :color="statusColor(quote?.status)"
            variant="tonal"
            size="small"
          >
            {{ quote?.status }}
          </v-chip>
          <!-- <v-chip
            v-if="quote?.pricing_mode === 'per_pad'"
            color="primary"
            variant="tonal"
            size="small"
          >
            Gia công theo pad
          </v-chip> -->
          <v-spacer />
          <v-select
            v-model="newStatus"
            :items="statuses"
            label="Đổi trạng thái"
            density="compact"
            variant="outlined"
            hide-details
            style="max-width: 220px"
          />
          <v-btn
            color="primary"
            variant="tonal"
            class="text-caption"
            :loading="updatingStatus"
            @click="updateStatus"
          >
            Cập nhật
          </v-btn>
        </v-card-title>

        <v-tabs v-model="tab" color="primary">
          <v-tab :value="0" class="text-caption">Tổng quan</v-tab>
          <v-tab :value="2" class="text-caption">Giá linh kiện</v-tab>
          <v-tab :value="1" class="text-caption">Giá gia công</v-tab>
          <v-tab :value="3" class="text-caption">Lịch sử</v-tab>
        </v-tabs>
        <v-divider />

        <v-card-text class="app-table-fill">
          <v-window v-model="tab">
            <v-window-item :value="0">
              <v-row>
                <v-col cols="12" md="7">
                  <v-card variant="outlined" class="rounded-xl">
                    <v-card-title class="text-subtitle-1"
                      >Thông tin</v-card-title
                    >
                    <v-card-text class="text-body-2">
                      <v-row dense>
                        <v-col cols="12" md="6" class="mt-2">
                          <div class="text-caption text-medium-emphasis">
                            Khách hàng
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.customer_name || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12">
                          <div class="text-caption text-medium-emphasis">
                            Địa chỉ khách hàng
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.customer_address || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Người liên hệ
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.contact_name || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Chức vụ
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.contact_title || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Điện thoại
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.contact_phone || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Email
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.contact_email || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="6">
                          <div class="text-caption text-medium-emphasis">
                            Dự án
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.project_name || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="6">
                          <div class="text-caption text-medium-emphasis">
                            Bảng giá
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.price_book_name || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="6">
                          <div class="text-caption text-medium-emphasis">
                            Ngày tạo
                          </div>
                          <div class="font-weight-medium">
                            {{ formatDate(quote?.created_at) || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="6">
                          <div class="text-caption text-medium-emphasis">
                            Hiệu lực
                          </div>
                          <div class="font-weight-medium">
                            {{ formatDate(quote?.valid_until) || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="6">
                          <div class="text-caption text-medium-emphasis">
                            Thời gian giao
                          </div>
                          <div
                            class="font-weight-medium"
                            style="white-space: pre-line"
                          >
                            {{ quote?.lead_time || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12">
                          <div class="text-caption text-medium-emphasis">
                            Điều khoản thanh toán
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.payment_terms || '—' }}
                          </div>
                        </v-col>
                        <v-col v-if="quote?.note" cols="12">
                          <div class="text-caption text-medium-emphasis">
                            Ghi chú
                          </div>
                          <div class="font-weight-medium">{{ quote.note }}</div>
                        </v-col>
                      </v-row>
                    </v-card-text>
                  </v-card>
                </v-col>

                <v-col cols="12" md="5">
                  <v-card variant="outlined" class="rounded-xl">
                    <v-card-title class="text-subtitle-1"
                      >Tổng tiền</v-card-title
                    >
                    <v-card-text class="text-body-2">
                      <template v-if="isBoardLayout">
                        <div class="d-flex mb-1">
                          <span>Vật tư linh kiện</span>
                          <v-spacer />
                          <span>{{ formatMoney(componentPriceTotalVnd) }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCB</span>
                          <v-spacer />
                          <span>{{ formatMoney(pcbCost) }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCBA</span>
                          <v-spacer />
                          <span>{{ formatMoney(pcbaPerBoard) }}</span>
                        </div>
                        <v-divider class="mb-2" />
                        <div class="d-flex align-center">
                          <span class="text-caption text-medium-emphasis"
                            >Đơn giá / board</span
                          >
                          <v-spacer />
                          <span class="text-caption font-weight-medium">
                            {{ formatMoney(unitPricePerBoard) }}
                          </span>
                        </div>
                        <div class="d-flex mt-1">
                          <span class="text-subtitle-1 font-weight-bold"
                            >Thành tiền</span
                          >
                          <v-spacer />
                          <span
                            class="text-subtitle-1 font-weight-bold text-primary"
                          >
                            {{ formatMoney(unitPricePerBoard * boardQty) }}
                          </span>
                        </div>
                        <div
                          class="d-flex mt-1 text-caption text-medium-emphasis"
                        >
                          <span>Chưa VAT</span>
                        </div>
                      </template>
                      <template v-else>
                        <div class="d-flex mb-1">
                          <span>Tạm tính</span>
                          <v-spacer />
                          <span>{{ formatMoney(quote?.subtotal) }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>Chiết khấu</span>
                          <v-spacer />
                          <span>-{{ formatMoney(quote?.discount_value) }}</span>
                        </div>
                        <div class="d-flex mb-2">
                          <span>VAT ({{ quote?.vat_percent || 0 }}%)</span>
                          <v-spacer />
                          <span>{{ formatMoney(vatAmount) }}</span>
                        </div>
                        <v-divider class="mb-2" />
                        <div class="d-flex align-center">
                          <span class="text-subtitle-1 font-weight-bold"
                            >TỔNG CỘNG</span
                          >
                          <v-spacer />
                          <span
                            class="text-subtitle-1 font-weight-bold text-primary"
                          >
                            {{ formatMoney(quote?.total) }}
                          </span>
                        </div>
                        <div class="d-flex mt-1">
                          <span class="text-caption text-medium-emphasis"
                            >Giá / board</span
                          >
                          <v-spacer />
                          <span class="text-caption font-weight-medium">
                            {{ formatMoney(pricePerBoard) }}
                          </span>
                        </div>
                      </template>
                    </v-card-text>
                  </v-card>
                </v-col>
              </v-row>
            </v-window-item>

            <v-window-item :value="1">
              <AppDataTable
                :headers="itemHeaders"
                :items="items"
                :items-per-page="20"
                :row-props="itemRowProps"
              >
                <template #[`item.mpn`]="{ item }">
                  <div class="d-flex align-center">
                    <span class="text-caption">{{ item.mpn || '—' }}</span>
                    <v-btn
                      v-if="item.mpn"
                      icon="mdi-information-variant-circle"
                      size="x-small"
                      variant="text"
                      color="primary"
                      class="ms-1"
                      @click="openDetail(item.mpn)"
                    />
                  </div>
                  <div
                    v-if="item.mpn2 || item.manufacturer2"
                    class="text-grey text-caption"
                    style="font-size: 10px"
                  >
                    M2: {{ item.mpn2 || '—' }} / NSX2:
                    {{ item.manufacturer2 || '—' }}
                  </div>
                  <div
                    v-if="item.mpn3 || item.manufacturer3"
                    class="text-grey text-caption"
                    style="font-size: 10px"
                  >
                    M3: {{ item.mpn3 || '—' }} / NSX3:
                    {{ item.manufacturer3 || '—' }}
                  </div>
                </template>
                <template #[`item.needs_review`]="{ item }">
                  <div class="d-flex flex-wrap ga-1">
                    <v-chip
                      v-if="item.dnp"
                      size="x-small"
                      color="grey"
                      variant="tonal"
                    >
                      DNP
                    </v-chip>
                    <template v-else>
                      <v-chip
                        v-if="item.ai_source"
                        size="x-small"
                        color="info"
                        variant="tonal"
                      >
                        AI tìm
                      </v-chip>
                      <v-chip
                        v-if="item.needs_review"
                        size="x-small"
                        color="warning"
                        variant="tonal"
                      >
                        Cần kiểm tra
                      </v-chip>
                      <v-chip
                        v-else
                        size="x-small"
                        color="success"
                        variant="tonal"
                        >OK</v-chip
                      >
                    </template>
                  </div>
                </template>
                <template #[`item.unit_price`]="{ item }">
                  {{ formatMoney(item.unit_price) }}
                  <span v-if="item.unit === 'pad'" class="text-medium-emphasis"
                    >/pad</span
                  >
                </template>
                <template #[`item.line_total`]="{ item }">
                  <span class="font-weight-medium">{{
                    formatMoney(displayLineTotal(item))
                  }}</span>
                </template>
                <template #[`item.match_method`]="{ item }">
                  <span class="text-caption">{{ item.match_method }}</span>
                </template>
              </AppDataTable>
            </v-window-item>

            <v-window-item :value="2">
              <ComponentPricePanel
                :quote-id="id"
                :quote-no="quote?.quote_no || ''"
                @updated="onComponentPricesUpdated"
                @totals="onComponentPriceTotals"
              />
            </v-window-item>

            <v-window-item :value="3">
              <v-timeline v-if="audit.length" density="compact" side="end">
                <v-timeline-item
                  v-for="log in audit"
                  :key="log.id"
                  dot-color="primary"
                  size="small"
                >
                  <div class="text-body-2">
                    <strong>{{ actionLabel(log.action) }}</strong>
                    <span class="text-medium-emphasis ms-2">{{
                      log.username
                    }}</span>
                  </div>
                  <div class="text-caption text-medium-emphasis">
                    {{ formatDateTime(log.created_at) }}
                  </div>
                  <div v-if="auditDetail(log)" class="text-caption mt-1">
                    {{ auditDetail(log) }}
                  </div>
                </v-timeline-item>
              </v-timeline>
              <div v-else class="text-center text-medium-emphasis py-10">
                Chưa có lịch sử thao tác.
              </div>
            </v-window-item>
          </v-window>
        </v-card-text>
      </v-card>
    </v-card-text>
  </v-card>

  <BaseDialog
    v-model="dialogDelete"
    width="420"
    title="Xoá báo giá"
    icon="mdi-delete"
  >
    Bạn có chắc chắn muốn xoá báo giá <strong>{{ quote?.quote_no }}</strong
    >?
    <template #actions>
      <ButtonCancel @cancel="dialogDelete = false" />
      <ButtonDelete @delete="removeQuote" />
    </template>
  </BaseDialog>

  <DigiKeyInfoDialog v-model="dialogDetail" :mpn="detailMpn" />

  <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
  <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import axios from 'axios';
import { useRoute, useRouter } from 'vue-router';
import PageHeader from '@/components/Page-Header.vue';
import CardStatistic from '@/components/Card-Statistic.vue';
import AppDataTable from '@/components/App-DataTable.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DigiKeyInfoDialog from '@/components/DigiKey-InfoDialog.vue';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonDelete from '@/components/Button-Delete.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import ComponentPricePanel from '@/components/Quotation/ComponentPricePanel.vue';

const Url = import.meta.env.VITE_API_URL;
const route = useRoute();
const router = useRouter();
const id = route.params.id;

const quote = ref(null);
const items = ref([]);
const costLines = ref([]);
const componentPriceTotalVnd = ref(0);
const audit = ref([]);
const tab = ref(0);
const newStatus = ref('Nháp');
const updatingStatus = ref(false);
const dialogDelete = ref(false);
const dialogDetail = ref(false);
const detailMpn = ref('');
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const statuses = ['Nháp', 'Chấp nhận'];

const itemHeaders = [
  { title: 'STT', key: 'line_no', width: '60px' },
  { title: 'Designator', key: 'designator', width: '200px' },
  { title: 'MPN', key: 'mpn', width: '180px' },
  { title: 'Description', key: 'description', width: '240px' },
  { title: 'Package', key: 'package', width: '100px' },
  { title: 'Mount', key: 'mount_type', width: '100px' },
  { title: 'SL/board', key: 'quantity_per_board', width: '90px' },
  { title: 'Số pad', key: 'pad_count', width: '80px' },
  { title: 'Quy trình', key: 'process_code', width: '100px' },
  { title: 'Đơn giá', key: 'unit_price', width: '110px' },
  { title: 'Thành tiền/board', key: 'line_total', width: '130px' },
  { title: 'Trạng thái', key: 'needs_review', width: '120px' },
];

function itemRowProps({ item }) {
  if (item.dnp) return {};
  return Number(item.line_total || 0) === 0 ? { class: 'item-row-zero' } : {};
}

const reviewItems = computed(() =>
  items.value.filter((item) => item.needs_review && !item.dnp)
);

const nreCostUsd = computed(() =>
  Math.max(0, Number(quote.value?.nre_cost_usd) || 0)
);
const nreExchangeRate = computed(() =>
  Math.max(0, Number(quote.value?.nre_exchange_rate) || 0)
);
const nreVnd = computed(() => nreCostUsd.value * nreExchangeRate.value);
const boardQty = computed(() =>
  Math.max(1, Number(quote.value?.board_qty) || 1)
);
const isBoardLayout = computed(() => nreExchangeRate.value > 0);
const extraCostPercent = computed(() =>
  Math.max(0, Number(quote.value?.extra_cost_percent) || 0)
);
function displayLineTotal(item) {
  const value = Number(item?.line_total) || 0;
  return isBoardLayout.value ? value : value / boardQty.value;
}
const itemsSubtotal = computed(() =>
  items.value.reduce((sum, item) => sum + (Number(item.line_total) || 0), 0)
);
const pcbCost = computed(() =>
  costLines.value.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0)
);
const extraFeePerBoard = computed(
  () => itemsSubtotal.value * (extraCostPercent.value / 100)
);
const pcbaTotal = computed(
  () => itemsSubtotal.value + extraFeePerBoard.value + nreVnd.value
);
const pcbaPerBoard = computed(() => pcbaTotal.value / boardQty.value);
const unitPricePerBoard = computed(
  () => componentPriceTotalVnd.value + pcbCost.value + pcbaPerBoard.value
);

const vatAmount = computed(() => {
  if (isBoardLayout.value) return 0;
  const subtotal = Number(quote.value?.subtotal) || 0;
  const discount = Number(quote.value?.discount_value) || 0;
  const vat = Number(quote.value?.vat_percent) || 0;
  return Math.max(0, subtotal - discount) * (vat / 100);
});

const pricePerBoard = computed(() =>
  Math.round((Number(quote.value?.total) || 0) / boardQty.value)
);

function formatMoney(value) {
  return `${new Intl.NumberFormat('en-US').format(Math.round(Number(value) || 0))} đ`;
}

function formatDate(value) {
  if (!value) return '';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value);
}

function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('vi-VN');
}

function statusColor(status) {
  return (
    {
      Nháp: 'grey',
      'Đã gửi': 'info',
      'Chấp nhận': 'success',
      'Từ chối': 'error',
      'Hết hạn': 'warning',
    }[status] || 'grey'
  );
}

function actionLabel(action) {
  return (
    {
      create: 'Tạo báo giá',
      update: 'Cập nhật báo giá',
      status: 'Đổi trạng thái',
      clone: 'Nhân bản',
      delete: 'Xoá',
    }[action] || action
  );
}

function auditDetail(log) {
  if (log.action === 'status') {
    try {
      const before = JSON.parse(log.before_json || '{}');
      const after = JSON.parse(log.after_json || '{}');
      return `${before.status || '?'} → ${after.status || '?'}`;
    } catch {
      return '';
    }
  }
  return '';
}

function onComponentPriceTotals(totals) {
  componentPriceTotalVnd.value = Number(totals?.total_vnd) || 0;
}

async function onComponentPricesUpdated(data) {
  await loadQuote();
  if (data?.bom_updated_count) {
    message.value = `Đã cập nhật ${data.bom_updated_count} dòng BOM từ giá thủ công`;
    snackbarSuccess.value = true;
  }
}

async function loadQuote() {
  try {
    const { data } = await axios.get(`${Url}/Quotation/Quotes/${id}`);
    quote.value = data.quote;
    items.value = data.items || [];
    costLines.value = data.cost_lines || [];
    audit.value = data.audit || [];
    componentPriceTotalVnd.value = Number(data.component_price_total_vnd) || 0;
    newStatus.value = data.quote?.status || 'Nháp';
  } catch (error) {
    console.error(error);
    errorMessage.value = 'Không tải được báo giá';
    snackbarFailed.value = true;
  }
}

async function updateStatus() {
  updatingStatus.value = true;
  try {
    await axios.put(`${Url}/Quotation/Quotes/${id}/Status`, {
      status: newStatus.value,
      username: localStorage.getItem('Username') || '',
    });
    quote.value.status = newStatus.value;
    message.value = 'Đã cập nhật trạng thái';
    snackbarSuccess.value = true;
    await loadQuote();
  } catch (error) {
    errorMessage.value = error.response?.data?.error || 'Cập nhật thất bại';
    snackbarFailed.value = true;
  } finally {
    updatingStatus.value = false;
  }
}

async function removeQuote() {
  try {
    await axios.delete(`${Url}/Quotation/Quotes/${id}`);
    dialogDelete.value = false;
    router.push('/Bao-gia');
  } catch (error) {
    errorMessage.value = error.response?.data?.error || 'Xoá thất bại';
    snackbarFailed.value = true;
  }
}

async function downloadFile(kind) {
  try {
    const response = await axios.get(`${Url}/Quotation/Quotes/${id}/${kind}`, {
      responseType: 'blob',
    });
    const suffix = kind === 'Export' ? 'BaoGia' : 'LinhKienChuaMapping';
    const filename = `${suffix}_${quote.value?.quote_no || id}.xlsx`;
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch {
    errorMessage.value = 'Xuất file thất bại';
    snackbarFailed.value = true;
  }
}

function openDetail(mpn) {
  const value = String(mpn || '').trim();
  if (!value) return;
  detailMpn.value = value;
  dialogDetail.value = true;
}

onMounted(() => {
  loadQuote();
});
</script>

<style scoped>
:deep(.item-row-zero td) {
  background-color: rgba(var(--v-theme-error), 0.08);
}
:deep(.item-row-zero:hover td) {
  background-color: rgba(var(--v-theme-error), 0.16);
}
:deep(.item-row-zero td:first-child) {
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-error));
}
</style>
