<template>
  <v-card variant="text" class="app-page">
    <PageHeader :crumbs="[{ title: 'Kinh doanh' }, { title: 'Báo giá' }]" />

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-row class="mb-3">
        <v-col cols="6" md="4">
          <CardStatistic
            title="Tổng báo giá"
            :value="quotes.length"
            icon="mdi-file-document-multiple-outline"
            color="primary"
            subtitle="Tất cả báo giá"
          />
        </v-col>
        <v-col cols="6" md="4">
          <CardStatistic
            title="Bản nháp"
            :value="countStatus('Nháp')"
            icon="mdi-pencil-outline"
            color="grey"
            subtitle="Chưa gửi khách"
          />
        </v-col>
        <!-- <v-col cols="6" md="3">
          <CardStatistic
            title="Đã gửi"
            :value="countStatus('Đã gửi')"
            icon="mdi-send-outline"
            color="info"
            subtitle="Đang chờ phản hồi"
          />
        </v-col> -->
        <v-col cols="6" md="4">
          <CardStatistic
            title="Đã chấp nhận"
            :value="countStatus('Chấp nhận')"
            icon="mdi-check-circle-outline"
            color="success"
            :subtitle="formatMoney(totalAccepted)"
          />
        </v-col>
      </v-row>

      <v-card
        variant="elevated"
        elevation="0"
        class="rounded-xl border app-card-fill"
      >
        <v-card-title class="d-flex align-center flex-wrap ga-2 pe-2">
          <ButtonAdd v-if="isAdminOrSale" @add="goCreate" />
          <v-btn
            v-if="isAdminOrSale"
            variant="tonal"
            color="secondary"
            prepend-icon="mdi-tag-multiple-outline"
            class="text-caption ms-2"
            @click="goPriceBook"
          >
            Bảng giá mẫu
          </v-btn>
          <v-btn
            v-if="isAdminOrSale"
            variant="tonal"
            color="primary"
            prepend-icon="mdi-account-cog-outline"
            class="text-caption ms-2"
            @click="openSaleSettings"
          >
            Cài đặt sale
          </v-btn>
          <v-btn
            variant="tonal"
            color="success"
            prepend-icon="mdi-microsoft-excel"
            class="text-caption ms-2"
            :disabled="!canExportAccepted"
            :loading="exporting"
            :title="
              canExportAccepted
                ? `Xuất ${selectedQuoteIds.length} báo giá đã Chấp nhận`
                : exportDisabledReason
            "
            @click="exportSelectedQuotes"
          >
            Xuất Excel gộp ({{ selectedQuoteIds.length }})
          </v-btn>
          <v-spacer />
          <InputSearch v-model="search" />
        </v-card-title>

        <!-- <v-card-text class="pb-0">
          <v-chip-group
            v-model="statusFilter"
            selected-class="text-primary"
            filter
            class="mb-2"
          >
            <v-chip value="all" size="small" variant="tonal" filter
              >Tất cả</v-chip
            >
            <v-chip
              v-for="status in statuses"
              :key="status"
              :value="status"
              size="small"
              variant="tonal"
              filter
            >
              {{ status }}
            </v-chip>
          </v-chip-group>
        </v-card-text> -->

        <v-card-text class="app-table-fill pt-0">
          <AppDataTable
            :headers="headers"
            :items="filteredQuotes"
            :search="search"
            :items-per-page="15"
            :group-by="groupBy"
            show-select
            v-model="selectedQuoteIds"
          >
            <template
              #group-header="{ item, columns, toggleGroup, isGroupOpen }"
            >
              <tr class="bg-grey-lighten-4">
                <td
                  :colspan="columns.length"
                  class="cursor-pointer"
                  v-ripple
                  @click="toggleGroup(item)"
                >
                  <div class="d-flex align-center flex-wrap ga-2">
                    <v-btn
                      :icon="isGroupOpen(item) ? '$expand' : '$next'"
                      color="medium-emphasis"
                      density="comfortable"
                      size="small"
                      variant="text"
                    />
                    <span class="font-weight-bold text-primary">
                      {{ item.value || 'Chưa có khách hàng' }}
                      ({{ item.items.length }})
                    </span>
                    <!-- <span class="text-caption text-medium-emphasis">
                      {{ formatMoney(groupTotal(item.items)) }}
                    </span> -->
                    <v-spacer />
                    <v-btn
                      v-if="item.value"
                      size="small"
                      variant="tonal"
                      color="primary"
                      prepend-icon="mdi-plus"
                      class="text-caption"
                      @click.stop="goCreateForCustomer(item.value)"
                    >
                      Tạo báo giá
                    </v-btn>
                  </div>
                </td>
              </tr>
            </template>
            <template #[`item.total`]="{ item }">
              <span class="font-weight-medium">{{
                formatMoney(item.display_total ?? item.total)
              }}</span>
            </template>
            <template #[`item.status`]="{ item }">
              <v-chip
                :color="statusColor(item.status)"
                variant="tonal"
                size="small"
              >
                {{ item.status }}
              </v-chip>
            </template>
            <template #[`item.created_at`]="{ item }">
              {{ formatDate(item.created_at) }}
            </template>
            <template #[`item.valid_until`]="{ item }">
              {{ formatDate(item.valid_until) }}
            </template>
            <template #[`item.id`]="{ item }">
              <div class="d-flex align-center">
                <ButtonEye @detail="goDetail(item.id)" />
                <v-btn
                  icon="mdi-pencil-outline"
                  size="xs"
                  color="primary"
                  variant="text"
                  :disabled="isQuoteLocked(item)"
                  v-tooltip:top="
                    isQuoteLocked(item)
                      ? 'Báo giá đã chốt, không thể sửa'
                      : 'Sửa thông tin'
                  "
                  @click="openEditQuote(item)"
                />
                <v-btn
                  icon="mdi-delete-outline"
                  size="xs"
                  color="error"
                  variant="text"
                  v-tooltip:top="'Xoá'"
                  @click="askDelete(item)"
                />
              </div>
            </template>
            <template #no-data>
              <div class="app-empty-state text-center">
                <v-icon size="48" color="medium-emphasis"
                  >mdi-file-document-outline</v-icon
                >
                <p class="text-body-2 text-medium-emphasis mt-2">
                  Chưa có báo giá nào. Bấm "Thêm" để tạo báo giá đầu tiên.
                </p>
              </div>
            </template>
          </AppDataTable>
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
    Bạn có chắc chắn muốn xoá báo giá
    <strong>{{ selectedQuote?.quote_no }}</strong
    >?
    <template #actions>
      <ButtonCancel @cancel="dialogDelete = false" />
      <ButtonDelete @delete="removeQuote" />
    </template>
  </BaseDialog>

  <BaseDialog
    v-model="dialogEdit"
    width="760"
    title="Sửa thông tin báo giá"
    icon="mdi-pencil-outline"
  >
    <v-row dense>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.quote_no"
          label="Mã báo giá"
          variant="outlined"
          density="compact"
          hide-details="auto"
          readonly
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.status"
          label="Trạng thái"
          variant="outlined"
          density="compact"
          hide-details="auto"
          readonly
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.customer_name"
          label="Khách hàng"
          variant="outlined"
          density="compact"
          hide-details="auto"
          readonly
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.project_name"
          label="Dự án"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model.number="editForm.board_qty"
          label="Số board"
          type="number"
          min="1"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <InputDate
          v-model="editForm.valid_until"
          label="Ngày hiệu lực"
          density="compact"
        />
      </v-col>
      <v-col cols="12">
        <v-text-field
          v-model="editForm.customer_address"
          label="Địa chỉ khách hàng"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.contact_name"
          label="Người liên hệ"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.contact_title"
          label="Chức vụ"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.contact_phone"
          label="Số điện thoại"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="editForm.contact_email"
          label="Email"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12">
        <v-text-field
          v-model="editForm.payment_terms"
          label="Điều khoản thanh toán"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12">
        <v-textarea
          v-model="editForm.lead_time"
          label="Thời gian giao hàng"
          variant="outlined"
          density="compact"
          rows="2"
          auto-grow
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12">
        <v-textarea
          v-model="editForm.note"
          label="Ghi chú"
          variant="outlined"
          density="compact"
          rows="2"
          auto-grow
          hide-details="auto"
        />
      </v-col>
      <v-col v-if="editAffectedCount > 1" cols="12">
        <v-alert
          type="info"
          variant="tonal"
          density="compact"
          class="text-caption"
        >
          Thông tin khách hàng sẽ được cập nhật cho
          {{ editAffectedCount }} báo giá của khách này.
        </v-alert>
      </v-col>
    </v-row>
    <template #actions>
      <ButtonCancel @cancel="dialogEdit = false" />
      <ButtonSave :loading="savingEdit" @click="saveEditQuote" />
    </template>
  </BaseDialog>

  <BaseDialog
    v-model="dialogSale"
    width="520"
    title="Cài đặt thông tin sale"
    icon="mdi-account-cog-outline"
  >
    <v-row dense>
      <v-col cols="12">
        <v-text-field
          v-model="saleSettings.sale_name"
          label="Tên sale"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12">
        <v-text-field
          v-model="saleSettings.sale_phone"
          label="Số điện thoại"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
      <v-col cols="12">
        <v-text-field
          v-model="saleSettings.sale_email"
          label="Email"
          variant="outlined"
          density="compact"
          hide-details="auto"
        />
      </v-col>
    </v-row>
    <template #actions>
      <ButtonCancel @cancel="dialogSale = false" />
      <ButtonSave :loading="savingSale" @click="saveSaleSettings" />
    </template>
  </BaseDialog>

  <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
  <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import axios from 'axios';
import { useRouter } from 'vue-router';
import PageHeader from '@/components/Page-Header.vue';
import CardStatistic from '@/components/Card-Statistic.vue';
import AppDataTable from '@/components/App-DataTable.vue';
import InputSearch from '@/components/Input-Search.vue';
import InputDate from '@/components/Input-Date.vue';
import ButtonAdd from '@/components/Button-Add.vue';
import ButtonEye from '@/components/Button-Eye.vue';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonDelete from '@/components/Button-Delete.vue';
import ButtonSave from '@/components/Button-Save.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';

const Url = import.meta.env.VITE_API_URL;
const router = useRouter();
const levelUser = localStorage.getItem('LevelUser');
const isAdminOrSale = computed(() =>
  ['Admin', 'Quản lý kinh doanh', 'Kinh doanh'].includes(levelUser)
);

const quotes = ref([]);
const search = ref('');
const statusFilter = ref('all');
// const statuses = ['Nháp', 'Đã gửi', 'Chấp nhận', 'Từ chối', 'Hết hạn'];

const dialogDelete = ref(false);
const selectedQuote = ref(null);
const dialogEdit = ref(false);
const savingEdit = ref(false);
const editingQuote = ref(null);
const editForm = ref({
  quote_no: '',
  status: '',
  customer_name: '',
  project_name: '',
  board_qty: 1,
  valid_until: '',
  customer_address: '',
  contact_name: '',
  contact_title: '',
  contact_phone: '',
  contact_email: '',
  payment_terms: '',
  lead_time: '',
  note: '',
});
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');
const selectedQuoteIds = ref([]);
const exporting = ref(false);
const dialogSale = ref(false);
const savingSale = ref(false);
const saleSettings = ref({ sale_name: '', sale_phone: '', sale_email: '' });

const headers = [
  {
    title: '',
    key: 'data-table-group',
    width: 50,
    minWidth: 0,
    maxWidth: 0,
    sortable: false,
  },
  { title: 'Mã BG', key: 'quote_no', width: '140px' },
  { title: 'Khách hàng', key: 'customer_name', width: '180px' },
  { title: 'Dự án', key: 'project_name', width: '200px' },
  { title: 'Ngày tạo', key: 'created_at', width: '110px' },
  { title: 'SL board', key: 'board_qty', width: '90px' },
  { title: 'Tổng tiền', key: 'total', width: '140px' },
  { title: 'Trạng thái', key: 'status', width: '120px' },
  { title: 'Người tạo', key: 'created_by', width: '130px' },
  { title: 'Thao tác', key: 'id', sortable: false, width: '130px' },
];

const groupBy = [{ key: 'customer_name', order: 'asc' }];

const filteredQuotes = computed(() => {
  if (statusFilter.value === 'all') return quotes.value;
  return quotes.value.filter((item) => item.status === statusFilter.value);
});

const totalAccepted = computed(() =>
  quotes.value
    .filter((item) => item.status === 'Chấp nhận')
    .reduce((sum, item) => sum + (Number(item.total) || 0), 0)
);

const selectedQuotes = computed(() =>
  quotes.value.filter((quote) => selectedQuoteIds.value.includes(quote.id))
);

const canExportAccepted = computed(
  () =>
    selectedQuoteIds.value.length > 0 &&
    selectedQuotes.value.length === selectedQuoteIds.value.length &&
    selectedQuotes.value.every((quote) => quote.status === 'Chấp nhận')
);

const exportDisabledReason = computed(() => {
  if (!selectedQuoteIds.value.length) return 'Chưa chọn báo giá nào';
  if (selectedQuotes.value.length !== selectedQuoteIds.value.length) {
    return 'Có báo giá không còn trong danh sách';
  }
  const notAccepted = selectedQuotes.value.filter(
    (quote) => quote.status !== 'Chấp nhận'
  );
  if (notAccepted.length) {
    return `Chỉ xuất các báo giá đã Chấp nhận (${notAccepted.length} báo giá chưa đạt)`;
  }
  return '';
});

const editAffectedCount = computed(() => {
  const name = String(editForm.value.customer_name || '').trim();
  if (!name) return 0;
  return quotes.value.filter(
    (item) => String(item.customer_name || '').trim() === name
  ).length;
});

function countStatus(status) {
  return quotes.value.filter((item) => item.status === status).length;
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

function isQuoteLocked(item) {
  return item?.status === 'Chấp nhận' || item?.status === 'Từ chối';
}

function formatMoney(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Number(value) || 0)} đ`;
}

function formatDate(value) {
  if (!value) return '';
  const raw = String(value);
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : raw;
}

async function loadQuotes() {
  try {
    const { data } = await axios.get(`${Url}/Quotation/Quotes`);
    quotes.value = Array.isArray(data) ? data : [];
  } catch (error) {
    console.error(error);
    errorMessage.value = 'Không tải được danh sách báo giá';
    snackbarFailed.value = true;
  }
}

function goCreate() {
  sessionStorage.removeItem('quotationDraftId');
  sessionStorage.removeItem('quotationDraftQuoteNo');
  router.push('/Bao-gia/Tao-moi');
}

function goCreateForCustomer(customerName) {
  const name = String(customerName || '').trim();
  goCreate();
  if (!name) return;
  router.replace({
    path: '/Bao-gia/Tao-moi',
    query: { customer_name: name },
  });
}

function goPriceBook() {
  router.push('/Bao-gia/Bang-gia');
}

function goDetail(id) {
  router.push(`/Bao-gia/${id}`);
}

function openEditQuote(item) {
  if (isQuoteLocked(item)) {
    errorMessage.value = 'Báo giá đã chốt, không thể sửa';
    snackbarFailed.value = true;
    return;
  }
  const validUntil =
    String(item.valid_until || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '';
  editingQuote.value = item;
  editForm.value = {
    quote_no: item.quote_no || '',
    status: item.status || '',
    customer_name: item.customer_name || '',
    project_name: item.project_name || '',
    board_qty: Number(item.board_qty) || 1,
    valid_until: validUntil,
    customer_address: item.customer_address || '',
    contact_name: item.contact_name || '',
    contact_title: item.contact_title || '',
    contact_phone: item.contact_phone || '',
    contact_email: item.contact_email || '',
    payment_terms: item.payment_terms || '',
    lead_time: item.lead_time || '',
    note: item.note || '',
  };
  dialogEdit.value = true;
}

async function saveEditQuote() {
  if (!editingQuote.value || savingEdit.value) return;
  savingEdit.value = true;
  try {
    const { data } = await axios.put(
      `${Url}/Quotation/Quotes/${editingQuote.value.id}/Info`,
      {
        project_name: editForm.value.project_name,
        board_qty: editForm.value.board_qty,
        valid_until: editForm.value.valid_until,
        customer_address: editForm.value.customer_address,
        contact_name: editForm.value.contact_name,
        contact_title: editForm.value.contact_title,
        contact_phone: editForm.value.contact_phone,
        contact_email: editForm.value.contact_email,
        payment_terms: editForm.value.payment_terms,
        lead_time: editForm.value.lead_time,
        note: editForm.value.note,
      }
    );
    dialogEdit.value = false;
    const count = Number(data?.updated_quotes) || 0;
    message.value =
      count > 1
        ? `Đã cập nhật báo giá và ${count} báo giá cùng khách`
        : 'Đã cập nhật thông tin báo giá';
    snackbarSuccess.value = true;
    await loadQuotes();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Cập nhật thông tin báo giá thất bại';
    snackbarFailed.value = true;
  } finally {
    savingEdit.value = false;
  }
}

function askDelete(item) {
  selectedQuote.value = item;
  dialogDelete.value = true;
}

async function removeQuote() {
  if (!selectedQuote.value) return;
  try {
    await axios.delete(`${Url}/Quotation/Quotes/${selectedQuote.value.id}`);
    dialogDelete.value = false;
    message.value = 'Đã xoá báo giá';
    snackbarSuccess.value = true;
    selectedQuoteIds.value = [];
    await loadQuotes();
  } catch (error) {
    errorMessage.value = error.response?.data?.error || 'Xoá thất bại';
    snackbarFailed.value = true;
  }
}

async function loadSaleSettings() {
  try {
    const { data } = await axios.get(`${Url}/Quotation/SaleSettings`);
    saleSettings.value = {
      sale_name: data?.sale_name || '',
      sale_phone: data?.sale_phone || '',
      sale_email: data?.sale_email || '',
    };
  } catch (error) {
    console.error(error);
  }
}

function openSaleSettings() {
  dialogSale.value = true;
  loadSaleSettings();
}

async function saveSaleSettings() {
  savingSale.value = true;
  try {
    const { data } = await axios.put(
      `${Url}/Quotation/SaleSettings`,
      saleSettings.value
    );
    saleSettings.value = {
      sale_name: data?.sale_name || '',
      sale_phone: data?.sale_phone || '',
      sale_email: data?.sale_email || '',
    };
    dialogSale.value = false;
    message.value = 'Đã lưu thông tin sale';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Lưu thông tin sale thất bại';
    snackbarFailed.value = true;
  } finally {
    savingSale.value = false;
  }
}

async function exportSelectedQuotes() {
  if (!selectedQuoteIds.value.length) return;
  exporting.value = true;
  try {
    const response = await axios.post(
      `${Url}/Quotation/Quotes/ExportConsolidated`,
      { ids: selectedQuoteIds.value },
      { responseType: 'blob' }
    );
    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const filename = `BaoGia_TongHop_${dateStr}.xlsx`;
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    message.value = `Đã xuất ${selectedQuoteIds.value.length} báo giá`;
    snackbarSuccess.value = true;
  } catch (error) {
    let msg = 'Xuất Excel thất bại';
    if (error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const json = JSON.parse(text);
        msg = json.error || msg;
      } catch (parseError) {
        console.error(parseError);
      }
    } else {
      msg = error.response?.data?.error || msg;
    }
    errorMessage.value = msg;
    snackbarFailed.value = true;
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  loadQuotes();
  loadSaleSettings();
});
</script>

<style scoped>
.app-empty-state {
  padding: 40px 16px;
}

.app-page :deep(.v-data-table-column--empty) {
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  padding: 0 !important;
}
</style>
