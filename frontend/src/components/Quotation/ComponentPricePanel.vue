<template>
  <div>
    <v-card-title class="d-flex align-center flex-wrap ga-2 pe-2 pt-3 pb-1">
      <v-btn
        v-if="canFetchPrices"
        color="primary"
        variant="tonal"
        prepend-icon="mdi-cloud-download-outline"
        class="text-caption"
        :loading="componentFetching"
        :disabled="componentImport?.status === 'running'"
        @click="fetchDigikeyPrices(true)"
      >
        Lấy giá tự động
      </v-btn>

      <!-- <v-menu :close-on-content-click="false" location="bottom start">
        <template #activator="{ props: menuProps }">
          <v-btn
            v-bind="menuProps"
            variant="tonal"
            color="success"
            prepend-icon="mdi-microsoft-excel"
            append-icon="mdi-chevron-down"
            class="text-caption"
          >
            Nhập file
          </v-btn>
        </template>
        <v-card min-width="320" class="pa-3">
          <v-file-input
            v-model="componentFile"
            label="Chọn myLists.xlsx"
            accept=".xlsx,.xls"
            density="compact"
            variant="outlined"
            hide-details
            prepend-icon=""
            prepend-inner-icon="mdi-file-excel-outline"
            class="mb-2"
          />
          <v-btn
            block
            color="success"
            variant="tonal"
            prepend-icon="mdi-upload"
            size="small"
            class="text-caption"
            :loading="componentUploading"
            :disabled="!hasComponentFile"
            @click="importComponentFile"
          >
            Nhập dữ liệu
          </v-btn>
        </v-card>
      </v-menu> -->

      <!-- <v-btn
        color="primary"
        variant="tonal"
        prepend-icon="mdi-cash-plus"
        class="text-caption"
        :disabled="componentImport?.status === 'running'"
        @click="openManualDialog()"
      >
        Thêm giá thủ công
      </v-btn> -->

      <v-btn
        v-if="pcbCost !== null"
        variant="tonal"
        color="primary"
        prepend-icon="mdi-artboard"
        class="text-caption"
        @click="openPcbDialog"
      >
        Giá PCB
      </v-btn>

      <!-- <v-btn
        variant="tonal"
        color="secondary"
        prepend-icon="mdi-download"
        class="text-caption"
        :disabled="!componentPrices.length"
        @click="exportComponentPrices"
      >
        Xuất Excel
      </v-btn> -->

      <v-divider vertical inset class="mx-1" />

      <v-menu location="bottom start">
        <template #activator="{ props: menuProps }">
          <v-btn
            v-bind="menuProps"
            variant="tonal"
            prepend-icon="mdi-filter-outline"
            append-icon="mdi-chevron-down"
            class="text-caption"
          >
            Lọc: {{ currentFilterLabel }}
          </v-btn>
        </template>
        <v-list density="compact" nav>
          <v-list-item
            v-for="opt in componentFilterOptions"
            :key="opt.value"
            :active="componentFilter === opt.value"
            @click="componentFilter = opt.value"
          >
            <v-list-item-title>{{ opt.title }}</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>

      <v-spacer />

      <InputSearch v-model="componentSearch" style="max-width: 250px" />

      <div class="d-flex align-center ga-1">
        <span
          class="text-caption text-medium-emphasis"
          :title="vcbRateDate ? `Ngày ${vcbRateDate}` : ''"
        >
          VCB bán:
          {{
            Number(exchangeRate) > 0 ? `${formatMoney(exchangeRate)}/USD` : '—'
          }}
        </span>
        <v-btn
          icon="mdi-refresh"
          size="x-small"
          variant="text"
          :loading="vcbRateLoading"
          title="Cập nhật tỷ giá Vietcombank"
          @click="updateVcbRate"
        />
      </div>

      <v-number-input
        :model-value="priceAdjustPercent"
        label="Điều chỉnh đơn giá"
        min="-100"
        :reverse="false"
        control-variant="stacked"
        :hideInput="false"
        :inset="false"
        variant="outlined"
        density="compact"
        hide-details
        suffix="%"
        style="max-width: 150px"
        @update:model-value="onPriceAdjustPercentChange"
      />

      <v-btn
        v-if="canManagePrices"
        icon="mdi-delete-outline"
        variant="text"
        color="error"
        size="small"
        :disabled="!componentPrices.length"
        title="Xoá dữ liệu"
        @click="deleteComponentPrices"
      />
    </v-card-title>

    <v-alert
      v-if="vcbRateError"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
      closable
      @click:close="vcbRateError = ''"
    >
      {{ vcbRateError }}
    </v-alert>
    <v-alert
      v-if="componentError"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
      closable
      @click:close="componentError = ''"
    >
      {{ componentError }}
    </v-alert>
    <v-alert
      v-else-if="componentImport?.status === 'running'"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      <div class="d-flex align-center ga-2">
        <v-progress-circular indeterminate size="18" width="2" />
        Đang lấy giá DigiKey/Mouser... Bạn có thể chuyển tab khác.
      </div>
    </v-alert>
    <v-alert
      v-else-if="componentImport?.status === 'error'"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      Lần lấy giá gần nhất lỗi: {{ componentImport.error_message }}
    </v-alert>
    <v-alert
      v-else-if="
        digikeyStatus && !digikeyStatus.connected && mouserStatus?.configured
      "
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      Chưa kết nối DigiKey — sẽ lấy giá từ Mouser.
      <a
        href="#"
        class="text-primary font-weight-medium"
        @click.prevent="emit('open-connection')"
      >
        Vào Cài đặt
      </a>
      nếu muốn dùng DigiKey.
    </v-alert>
    <v-alert
      v-else-if="digikeyStatus && !digikeyStatus.connected"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      Chưa kết nối DigiKey hoặc Mouser.
      <a
        href="#"
        class="text-primary font-weight-medium"
        @click.prevent="emit('open-connection')"
      >
        Vào Cài đặt để kết nối
      </a>
      hoặc dùng file myLists.xlsx.
    </v-alert>
    <v-alert
      v-else-if="componentMessage"
      type="success"
      variant="tonal"
      density="compact"
      class="mb-3"
      closable
      @click:close="componentMessage = ''"
    >
      {{ componentMessage }}
    </v-alert>

    <v-row class="mb-3">
      <v-col cols="12" sm="6" :md="pcbCost !== null ? 3 : 4">
        <CardStatistic
          title="Tổng giá linh kiện"
          :value="formatUsd(componentGrandTotal)"
          icon="mdi-currency-usd"
          color="success"
          :subtitle="
            formatMoney(componentGrandTotal * (Number(exchangeRate) || 0))
          "
        />
      </v-col>
      <v-col cols="12" sm="6" :md="pcbCost !== null ? 3 : 4">
        <CardStatistic
          title="Tổng giá linh kiện / board"
          :value="formatUsd(componentGrandTotalPerBoardCard)"
          icon="mdi-currency-usd"
          color="teal"
          :subtitle="
            formatMoney(
              componentGrandTotalPerBoardCard * (Number(exchangeRate) || 0)
            )
          "
        />
      </v-col>
      <!-- <v-col cols="12" sm="6" :md="pcbCost !== null ? 3 : 4">
        <CardStatistic
          title="Tổng có hàng / board"
          :value="formatUsd(componentInStockTotal)"
          icon="mdi-check-circle-outline"
          color="teal"
          :subtitle="
            formatMoney(componentInStockTotal * (Number(exchangeRate) || 0))
          "
        />
      </v-col> -->
      <v-col cols="12" sm="6" :md="pcbCost !== null ? 3 : 4">
        <CardStatistic
          title="Trạng thái"
          :value="`${componentPricedCount} / ${componentPrices.length} có giá`"
          icon="mdi-format-list-checks"
          color="info"
          label1="Chưa giá"
          :totalLabel1="componentMissingPriceCount"
          label2="Non-Stock"
          :totalLabel2="
            componentNonStockTotal > 0
              ? formatUsd(componentNonStockTotal)
              : undefined
          "
        />
      </v-col>
      <v-col v-if="pcbCost !== null" cols="12" sm="6" md="3">
        <CardStatistic
          title="Giá PCB"
          :value="
            formatUsd(
              Number(exchangeRate) > 0
                ? pcbCost / Number(exchangeRate)
                : pcbCost
            )
          "
          icon="mdi-artboard"
          color="deep-orange"
          :subtitle="
            Number(exchangeRate) > 0 ? formatMoney(pcbCost) : ''
          "
        />
      </v-col>
    </v-row>

    <div
      v-if="componentImport?.source"
      class="text-caption text-medium-emphasis mb-2 px-1"
    >
      Nguồn:
      {{
        componentImport.source === 'auto'
          ? componentHasMouser
            ? componentImport.digikey_list_id
              ? 'MyLists API + Mouser'
              : 'Mouser'
            : 'MyLists API'
          : componentImport.source === 'manual' &&
              componentImport.source_file === 'Nhập tay'
            ? 'Thủ công'
            : 'File myLists.xlsx'
      }}
      <span v-if="componentImport.digikey_list_name">
        · {{ componentImport.digikey_list_name }}
      </span>
      <span v-if="componentImport.imported_at">
        · {{ formatDateTime(componentImport.imported_at) }}
      </span>
    </div>

    <div
      v-if="componentPrices.length"
      class="text-caption text-medium-emphasis mb-2 px-1"
    >
      Thành tiền = Đơn giá × SL cần mua tổng (SL/board × số board); tổng báo giá vẫn tính cho 1 board.
    </div>

    <AppDataTable
      :headers="visibleComponentHeaders"
      :items="filteredComponentPrices"
      :items-per-page="25"
      density="compact"
    >
      <template #[`item.mpn`]="{ item }">
        <span class="text-caption">{{ item.mpn || '—' }}</span>
        <div
          v-if="item.mouser_pn"
          class="text-grey text-caption"
          style="font-size: 10px"
        >
          Mouser: {{ item.mouser_pn }}
        </div>
      </template>
      <template #[`item.description`]="{ item }">
        <span
          class="text-caption d-inline-block text-truncate"
          style="max-width: 220px"
          :title="item.description || ''"
        >
          {{ item.description || '—' }}
        </span>
      </template>
      <template #[`item.image_url`]="{ item }">
        <v-img
          v-if="item.image_url || item.thumbnail_url"
          :src="componentImageUrl(item)"
          width="36"
          height="36"
          cover
          class="rounded border cursor-pointer mx-auto"
          @click="openComponentImage(item)"
        />
        <span v-else class="text-caption text-medium-emphasis">—</span>
      </template>
      <template #[`item.digikey_pn`]="{ item }">
        <span class="text-caption">{{ item.digikey_pn || '—' }}</span>
      </template>
      <template #[`item.quantity_purchased`]="{ item }">
        <span class="text-caption">{{ formatQty(item.quantity_purchased) }}</span>
      </template>
      <template #[`item.quantity_total`]="{ item }">
        <span class="font-weight-medium">{{
          formatQty(item.quantity_total)
        }}</span>
      </template>
      <template #[`item.unit_price_usd`]="{ item }">
        <div class="d-flex align-center ga-1">
          <span>{{ formatUsd(item.unit_price_usd) }}</span>
          <v-chip
            v-if="Number(item.price_adjust_percent)"
            size="x-small"
            variant="tonal"
            color="info"
            :title="`Đơn giá đã điều chỉnh ${item.price_adjust_percent}%`"
          >
            {{ item.price_adjust_percent > 0 ? '+' : ''
            }}{{ item.price_adjust_percent }}%
          </v-chip>
          <v-chip
            v-if="Number(item.tax_percent) > 0"
            size="x-small"
            variant="tonal"
            color="success"
            :title="item.tax_keyword ? `Từ khoá: ${item.tax_keyword}` : ''"
          >
            +{{ item.tax_percent }}%
          </v-chip>
        </div>
        <div
          v-if="
            hasOriginalPrice(item) ||
            Number(item.reference_unit_price_usd) > 0
          "
          class="text-caption text-medium-emphasis"
        >
          <template v-if="hasOriginalPrice(item)">
            Gốc {{ formatUsd(item.unit_price_base_usd) }}
          </template>
          <template
            v-if="
              hasOriginalPrice(item) &&
              Number(item.reference_unit_price_usd) > 0
            "
          >
            ·
          </template>
          <template v-if="Number(item.reference_unit_price_usd) > 0">
            Tham khảo {{ formatUsd(item.reference_unit_price_usd) }}
          </template>
        </div>
      </template>
      <template #[`item.extended_price_usd`]="{ item }">
        <span class="font-weight-medium">{{
          formatUsd(item.extended_price_usd)
        }}</span>
      </template>
      <template #[`item.match_status`]="{ item }">
        <v-chip
          size="x-small"
          variant="tonal"
          :color="componentStatusColor(item.match_status)"
        >
          {{ componentStatusLabel(item.match_status) }}
        </v-chip>
      </template>
      <template #[`item.price_source`]="{ item }">
        <v-chip
          size="x-small"
          variant="tonal"
          :color="priceSourceColor(item.price_source)"
        >
          {{ priceSourceLabel(item.price_source) }}
        </v-chip>
      </template>
      <template #[`item.actions`]="{ item }">
        <v-btn
          v-if="canManagePrices"
          icon="mdi-pencil-outline"
          size="x-small"
          variant="text"
          color="primary"
          :disabled="componentImport?.status === 'running'"
          title="Nhập/sửa giá thủ công"
          @click="openManualDialog(item)"
        />
      </template>
      <template #[`item.warnings`]="{ item }">
        <span class="text-caption text-medium-emphasis">
          {{ (item.warnings || []).join(', ') || '—' }}
        </span>
      </template>
    </AppDataTable>

    <div
      v-if="!componentPrices.length && componentImport?.status !== 'running'"
      class="text-caption text-medium-emphasis mt-3"
    >
      Chưa có dữ liệu giá linh kiện. Bấm “Lấy giá tự động” (DigiKey → Mouser),
      nhập file myLists.xlsx hoặc “Thêm giá thủ công”.
    </div>

    <BaseDialog
      v-model="manualDialog"
      width="640"
      :title="manualEditingId ? 'Sửa giá thủ công' : 'Thêm giá thủ công'"
      icon="mdi-cash-plus"
    >
      <v-alert
        v-if="!(Number(exchangeRate) > 0)"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-3"
      >
        Vui lòng nhập Tỷ giá ở phía trên trước khi lưu giá thủ công.
      </v-alert>
      <v-row dense>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="manualForm.mpn"
            label="MPN *"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="manualForm.manufacturer"
            label="NSX"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="manualForm.description"
            label="Mô tả"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model.number="manualForm.quantity_per_board"
            type="number"
            min="0.0001"
            step="any"
            label="SL mua/board *"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model.number="manualForm.unit_price_usd"
            type="number"
            min="0"
            step="any"
            label="Đơn giá USD *"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            :model-value="formatQty(manualTotalQty)"
            label="SL cần mua tổng"
            variant="outlined"
            density="compact"
            hide-details
            readonly
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            :model-value="formatUsd(manualPreviewTotal)"
            label="Thành tiền"
            variant="outlined"
            density="compact"
            hide-details
            readonly
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model.number="manualForm.moq"
            type="number"
            min="0"
            label="MOQ"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model.number="manualForm.availability"
            type="number"
            label="Tồn kho"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="manualForm.stock_status"
            label="Trạng thái tồn kho"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-text-field
            v-model="manualForm.product_notes"
            label="Ghi chú"
            variant="outlined"
            density="compact"
            hide-details
          />
        </v-col>
      </v-row>
      <div class="text-caption text-medium-emphasis mt-2">
        Quy đổi VND:
        {{ formatMoney(manualPreviewTotal * (Number(exchangeRate) || 0)) }}
      </div>
      <template #actions>
        <ButtonCancel @cancel="manualDialog = false" />
        <ButtonSave :disabled="manualSaveDisabled" @save="saveManualPrice" />
      </template>
    </BaseDialog>

    <BaseDialog
      v-model="dialogComponentImage"
      width="520"
      title="Ảnh linh kiện"
      icon="mdi-image-outline"
    >
      <div class="text-center">
        <div class="text-subtitle-2 font-weight-medium mb-2">
          {{ componentImageMpn }}
        </div>
        <v-img
          v-if="componentImageSrc"
          :src="componentImageSrc"
          max-height="360"
          contain
        />
      </div>
    </BaseDialog>

    <BaseDialog
      v-model="dialogPcb"
      width="420"
      title="Nhập giá PCB"
      icon="mdi-artboard"
    >
      <v-text-field
        v-model.number="pcbForm.amount"
        label="Giá PCB (USD)"
        type="number"
        min="0"
        step="any"
        prefix="$"
        variant="outlined"
        density="compact"
        hide-details
      />
      <template #actions>
        <ButtonCancel @cancel="dialogPcb = false" />
        <ButtonSave @save="savePcb" />
      </template>
    </BaseDialog>
  </div>
</template>

<script setup>
import axios from 'axios';
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import CardStatistic from '@/components/Card-Statistic.vue';
import AppDataTable from '@/components/App-DataTable.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import InputSearch from '@/components/Input-Search.vue';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonSave from '@/components/Button-Save.vue';

const props = defineProps({
  quoteId: { type: [Number, String], default: null, required: false },
  quoteNo: { type: String, default: '' },
  pcbCost: { type: Number, default: null },
  boardQty: { type: Number, default: 1 },
  previewItems: { type: Array, default: () => [] },
  previewPriceBookId: { type: [Number, String], default: null },
  previewExchangeRate: { type: Number, default: 0 },
});
const emit = defineEmits([
  'updated',
  'totals',
  'draft-expired',
  'pcb-cost-change',
  'preview-change',
  'open-connection',
]);
const isPreview = computed(
  () => props.quoteId == null || props.quoteId === '' || props.quoteId === 0
);

const Url = import.meta.env.VITE_API_URL;

const levelUser = localStorage.getItem('LevelUser');
const canFetchPrices = computed(() =>
  ['Admin', 'Quản lý kinh doanh', 'Quản lý mua hàng'].includes(levelUser)
);
const canManagePrices = computed(() =>
  ['Admin', 'Quản lý mua hàng'].includes(levelUser)
);

const componentImport = ref(null);
const componentPrices = ref([]);
const componentLoading = ref(false);
const componentFetching = ref(false);
// const componentUploading = ref(false);
// const componentFile = ref(null);
const componentError = ref('');
const componentMessage = ref('');
const exchangeRate = ref(0);
const vcbRateLoading = ref(false);
const vcbRateDate = ref('');
const vcbRateError = ref('');
const priceAdjustPercent = ref(0);
let priceAdjustTimer = null;
const componentFilter = ref('all');
const componentSearch = ref('');
const dialogComponentImage = ref(false);
const componentImageSrc = ref('');
const componentImageMpn = ref('');
const dialogPcb = ref(false);
const pcbForm = reactive({ amount: 0 });
const digikeyStatus = ref(null);
const mouserStatus = ref(null);
let componentPollTimer = null;

const manualDialog = ref(false);
const manualSaving = ref(false);
const manualEditingId = ref(null);
const manualForm = reactive({
  mpn: '',
  manufacturer: '',
  description: '',
  quantity_per_board: 1,
  unit_price_usd: 0,
  moq: 0,
  availability: '',
  stock_status: '',
  product_notes: '',
});

const componentHeaders = [
  { title: 'STT', key: 'line_no', width: '60px' },
  { title: 'MPN', key: 'mpn', width: '170px' },
  { title: 'Description', key: 'description', width: '220px' },
  // { title: 'Ảnh', key: 'image_url', width: '56px', sortable: false },
  { title: 'NSX', key: 'manufacturer', width: '120px' },
  { title: 'SL mua/board', key: 'quantity_purchased', width: '110px' },
  { title: 'SL cần mua tổng', key: 'quantity_total', width: '130px' },
  { title: 'MOQ', key: 'moq', width: '80px' },
  { title: 'Pack Type', key: 'pack_type', width: '120px' },
  { title: 'Đơn giá', key: 'unit_price_usd', width: '150px' },
  { title: 'Thành tiền', key: 'extended_price_usd', width: '140px' },
  { title: 'Tồn kho', key: 'availability', width: '100px' },
  { title: 'Trạng thái', key: 'match_status', width: '120px' },
  { title: 'Nguồn giá', key: 'price_source', width: '110px' },
  { title: 'Thao tác', key: 'actions', width: '90px', sortable: false },
];

const visibleComponentHeaders = computed(() =>
  canManagePrices.value
    ? componentHeaders
    : componentHeaders.filter((header) => header.key !== 'actions')
);

const componentFilterOptions = [
  { title: 'Tất cả', value: 'all' },
  { title: 'Đã khớp', value: 'MATCHED' },
  { title: 'Không có giá', value: 'NO_PRICE' },
  { title: 'Không khớp BOM', value: 'UNMATCHED' },
  { title: 'BOM thiếu trong file', value: 'MISSING_IN_LIST' },
  { title: 'Thiếu MPN', value: 'NO_MPN' },
];

const currentFilterLabel = computed(
  () =>
    componentFilterOptions.find((o) => o.value === componentFilter.value)
      ?.title || 'Tất cả'
);

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

const adjustedComponentPrices = computed(() => {
  const percent = Number(priceAdjustPercent.value) || 0;
  const boards = Math.max(1, Math.round(Number(props.boardQty) || 1));
  return componentPrices.value.map((row) => {
    const qty =
      Number(row.quantity_purchased) || Number(row.quantity_requested) || 0;
    const quantityTotal = round2(
      Number(row.quantity_total) > 0 ? Number(row.quantity_total) : qty * boards
    );
    const taxPercent = Math.max(0, Number(row.tax_percent) || 0);
    const taxFactor = 1 + taxPercent / 100;
    const baseForUnit =
      row.base_extended_price_usd != null
        ? Math.max(0, Number(row.base_extended_price_usd) || 0)
        : Math.max(0, Number(row.extended_price_usd) || 0) / taxFactor;
    const unitBase = round2(
      Number(row.unit_price_usd) || (qty > 0 ? baseForUnit / qty : 0)
    );
    const factor = Math.max(
      0,
      1 + (Number(priceAdjustPercent.value) || 0) / 100 + taxPercent / 100
    );
    const unit = round2(unitBase * factor);
    return {
      ...row,
      quantity_total: quantityTotal,
      unit_price_usd: unit,
      unit_price_base_usd: unitBase,
      price_adjust_percent: percent,
      extended_price_usd: round2(unit * quantityTotal),
      extended_price_per_board_usd: round2(unit * qty),
    };
  });
});

async function savePriceAdjust(percent) {
  if (isPreview.value) {
    emitPreviewChange();
    return;
  }
  try {
    await axios.put(
      `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/PriceAdjust`,
      { price_adjust_percent: percent }
    );
    emit('updated', { price_adjust_percent: percent });
  } catch (error) {
    componentError.value =
      error.response?.data?.error || 'Lưu % điều chỉnh đơn giá thất bại';
  }
}

function onPriceAdjustPercentChange(value) {
  const next = Number(value);
  priceAdjustPercent.value = Number.isFinite(next)
    ? Math.max(-100, next)
    : 0;
  if (priceAdjustTimer) clearTimeout(priceAdjustTimer);
  priceAdjustTimer = setTimeout(
    () => savePriceAdjust(priceAdjustPercent.value),
    500
  );
}

const filteredComponentPrices = computed(() => {
  let result = adjustedComponentPrices.value;
  if (componentFilter.value !== 'all') {
    result = result.filter((row) => row.match_status === componentFilter.value);
  }
  const q = (componentSearch.value || '').trim().toLowerCase();
  if (q) {
    result = result.filter(
      (row) =>
        (row.mpn || '').toLowerCase().includes(q) ||
        (row.description || '').toLowerCase().includes(q) ||
        (row.digikey_pn || '').toLowerCase().includes(q) ||
        (row.manufacturer || '').toLowerCase().includes(q)
    );
  }
  return result;
});

const componentHasMouser = computed(() =>
  componentPrices.value.some((row) => row.price_source === 'mouser')
);

const componentPricedCount = computed(
  () =>
    adjustedComponentPrices.value.filter(
      (row) => Number(row.extended_price_usd) > 0
    ).length
);

const componentMissingPriceCount = computed(
  () =>
    adjustedComponentPrices.value.filter(
      (row) => !(Number(row.extended_price_usd) > 0)
    ).length
);

const componentNonStockTotal = computed(() =>
  round2(
    adjustedComponentPrices.value
      .filter(
        (row) =>
          /non[- ]?stock/i.test(String(row.stock_status || '')) &&
          Number(row.extended_price_usd) > 0
      )
      .reduce((sum, row) => sum + Number(row.extended_price_usd), 0)
  )
);

const componentGrandTotal = computed(() =>
  round2(
    adjustedComponentPrices.value.reduce(
      (sum, row) => sum + (Number(row.extended_price_usd) || 0),
      0
    )
  )
);

const componentGrandTotalPerBoardCard = computed(() => {
  const boards = Math.max(1, Math.round(Number(props.boardQty) || 1));
  return round2(componentGrandTotal.value / boards);
});

const componentGrandTotalPerBoard = computed(() =>
  round2(
    adjustedComponentPrices.value.reduce(
      (sum, row) => sum + (Number(row.extended_price_per_board_usd) || 0),
      0
    )
  )
);

function emitTotals() {
  const rate = Number(exchangeRate.value) || 0;
  emit('totals', {
    total_usd: componentGrandTotalPerBoard.value,
    exchange_rate: rate,
    total_vnd: round2(componentGrandTotalPerBoard.value * rate),
  });
}

watch([componentGrandTotalPerBoard, exchangeRate], emitTotals);

// const hasComponentFile = computed(() =>
//   Array.isArray(componentFile.value)
//     ? componentFile.value.length > 0
//     : !!componentFile.value
// );

const manualTotalQty = computed(() =>
  round2(
    (Number(manualForm.quantity_per_board) || 0) *
      Math.max(1, Math.round(Number(props.boardQty) || 1))
  )
);

const manualPreviewTotal = computed(() =>
  round2(manualTotalQty.value * (Number(manualForm.unit_price_usd) || 0))
);

const manualSaveDisabled = computed(
  () =>
    manualSaving.value ||
    !String(manualForm.mpn || '').trim() ||
    !(Number(manualForm.quantity_per_board) > 0) ||
    !(Number(exchangeRate.value) > 0)
);

const qtyFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 2,
});

function formatQty(value) {
  return qtyFormatter.format(Number(value) || 0);
}

function formatMoney(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(value) || 0))} đ`;
}

function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('vi-VN');
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatUsd(value) {
  return usdFormatter.format(round2(Number(value) || 0));
}

function hasOriginalPrice(item) {
  return (
    Number(item?.price_adjust_percent || 0) !== 0 ||
    Number(item?.tax_percent) > 0
  );
}

function componentImageUrl(row) {
  const raw = row?.image_url || row?.thumbnail_url || '';
  if (!raw) return '';
  return `${Url}/DigiKey/image?inline=1&url=${encodeURIComponent(raw)}`;
}

function openComponentImage(row) {
  const src = componentImageUrl(row);
  if (!src) return;
  componentImageSrc.value = src;
  componentImageMpn.value = row?.mpn || row?.requested_mpn || '';
  dialogComponentImage.value = true;
}

function componentStatusLabel(status) {
  return (
    {
      MATCHED: 'Đã khớp',
      MOQ_APPLIED: 'Đã áp MOQ',
      NO_PRICE: 'Không có giá',
      NO_MATCH: 'Chưa có trong MyList',
      UNMATCHED: 'Không khớp BOM',
      MISSING_IN_LIST: 'BOM thiếu trong file',
      DUPLICATE: 'Trùng MPN',
      NO_MPN: 'Thiếu MPN',
    }[status] ||
    status ||
    '—'
  );
}

function componentStatusColor(status) {
  return (
    {
      MATCHED: 'success',
      MOQ_APPLIED: 'success',
      NO_PRICE: 'warning',
      NO_MATCH: 'warning',
      UNMATCHED: 'info',
      MISSING_IN_LIST: 'error',
      DUPLICATE: 'warning',
      NO_MPN: 'grey',
    }[status] || 'grey'
  );
}

function priceSourceLabel(source) {
  return (
    {
      mylists: 'DigiKey',
      mouser: 'Mouser',
      manual: 'Thủ công',
      product_info: 'Tham khảo',
      none: '—',
    }[source] ||
    source ||
    '—'
  );
}

function priceSourceColor(source) {
  return (
    {
      mylists: 'success',
      mouser: 'info',
      manual: 'primary',
      product_info: 'warning',
      none: 'grey',
    }[source] || 'grey'
  );
}

function openPcbDialog() {
  const rate = Number(exchangeRate.value) || 0;
  const cost = Math.max(0, Number(props.pcbCost) || 0);
  pcbForm.amount = rate > 0 ? round2(cost / rate) : round2(cost);
  dialogPcb.value = true;
}

function savePcb() {
  const rate = Number(exchangeRate.value) || 0;
  const usd = Math.max(0, Number(pcbForm.amount) || 0);
  const amount = rate > 0 ? round2(usd * rate) : round2(usd);
  emit('pcb-cost-change', amount);
  dialogPcb.value = false;
}

function openManualDialog(row = null) {
  manualEditingId.value = row?.id ?? null;
  Object.assign(manualForm, {
    mpn: row?.mpn || row?.requested_mpn || row?.original_mpn || '',
    manufacturer: row?.manufacturer || '',
    description: row?.description || '',
    quantity_per_board:
      Number(row?.quantity_purchased || row?.quantity_requested) || 1,
    unit_price_usd: Number(row?.unit_price_usd) || 0,
    moq: Number(row?.moq) || 0,
    availability: row?.availability ?? '',
    stock_status: row?.stock_status || '',
    product_notes: row?.product_notes || '',
  });
  manualDialog.value = true;
}

async function saveManualPrice() {
  if (manualSaveDisabled.value) return;
  if (isPreview.value) {
    const boards = Math.max(1, Math.round(Number(props.boardQty) || 1));
    const qty = round2(Number(manualForm.quantity_per_board) || 0);
    const unit = round2(Number(manualForm.unit_price_usd) || 0);
    const row = {
      id: manualEditingId.value ?? undefined,
      line_no: manualEditingId.value ? undefined : null,
      mpn: String(manualForm.mpn || '').trim(),
      requested_mpn: String(manualForm.mpn || '').trim(),
      original_mpn: String(manualForm.mpn || '').trim(),
      manufacturer: String(manualForm.manufacturer || '').trim(),
      description: String(manualForm.description || '').trim(),
      quantity_requested: qty,
      quantity_purchased: qty,
      quantity_total: round2(qty * boards),
      moq: round2(Number(manualForm.moq) || 0),
      unit_price_usd: unit,
      extended_price_usd: round2(qty * unit),
      availability:
        manualForm.availability === '' || manualForm.availability == null
          ? null
          : Number(manualForm.availability),
      stock_status: String(manualForm.stock_status || '').trim(),
      product_notes: String(manualForm.product_notes || '').trim(),
      match_status: 'MATCHED',
      matched_line_nos: [],
      warnings: ['Giá nhập thủ công'],
      price_source: 'manual',
    };
    if (manualEditingId.value != null) {
      const idx = componentPrices.value.findIndex((r) => r.id === manualEditingId.value || r.line_no === manualEditingId.value);
      if (idx >= 0) componentPrices.value[idx] = { ...componentPrices.value[idx], ...row, id: componentPrices.value[idx].id, line_no: componentPrices.value[idx].line_no };
      else componentPrices.value.push(row);
    } else {
      componentPrices.value.push(row);
    }
    manualDialog.value = false;
    emitTotals();
    emitPreviewChange();
    return;
  }
  manualSaving.value = true;
  componentError.value = '';
  componentMessage.value = '';
  const payload = {
    ...manualForm,
    mpn: String(manualForm.mpn || '').trim(),
    quantity_per_board: Number(manualForm.quantity_per_board) || 0,
    unit_price_usd: Number(manualForm.unit_price_usd) || 0,
    moq: Number(manualForm.moq) || 0,
    availability:
      manualForm.availability === '' || manualForm.availability == null
        ? null
        : Number(manualForm.availability),
    exchange_rate: Number(exchangeRate.value) || 0,
  };
  try {
    const base = `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/Manual`;
    const { data } = manualEditingId.value
      ? await axios.put(`${base}/${manualEditingId.value}`, payload)
      : await axios.post(base, payload);
    manualDialog.value = false;
    componentMessage.value = data.bom_updated_count
      ? `Đã lưu giá thủ công và cập nhật ${data.bom_updated_count} dòng BOM.`
      : 'Đã lưu giá thủ công.';
    await loadComponentPrices();
    emit('updated', data);
  } catch (error) {
    componentError.value =
      error.response?.data?.error || 'Lưu giá thủ công thất bại';
  } finally {
    manualSaving.value = false;
  }
}

function isDraftMissing(error) {
  const status = Number(error?.response?.status);
  const message = String(error?.response?.data?.error || '');
  return status === 404 && /Không tìm thấy báo giá/i.test(message);
}

function applyRequestError(error, fallback) {
  if (isDraftMissing(error)) {
    componentError.value = 'Bản nháp đã hết hạn, vui lòng nhập lại BOM.';
    emit('draft-expired');
    return;
  }
  componentError.value = error.response?.data?.error || fallback;
}

function emitPreviewChange() {
  if (!isPreview.value) return;
  emit('preview-change', {
    prices: adjustedComponentPrices.value.map((row) => ({
      ...row,
      unit_price_usd: round2(row.unit_price_usd),
      extended_price_usd: round2(row.extended_price_usd),
      extended_price_per_board_usd: round2(row.extended_price_per_board_usd),
      quantity_total: round2(row.quantity_total),
    })),
    import: componentImport.value,
    exchange_rate: Number(exchangeRate.value) || 0,
    price_adjust_percent: Number(priceAdjustPercent.value) || 0,
  });
}

async function loadComponentPrices() {
  if (isPreview.value) {
    exchangeRate.value = Math.max(
      0,
      Number(props.previewExchangeRate) || Number(exchangeRate.value) || 0
    );
    emitTotals();
    emitPreviewChange();
    return null;
  }
  componentLoading.value = true;
  try {
    const { data } = await axios.get(
      `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices`
    );
    componentImport.value = data.import || null;
    componentPrices.value = data.prices || [];
    digikeyStatus.value = data.digikey_status || null;
    mouserStatus.value = data.mouser_status || null;
    if (data.quote?.price_adjust_percent != null) {
      priceAdjustPercent.value = Number(data.quote.price_adjust_percent) || 0;
    }
    exchangeRate.value =
      Number(data.import?.exchange_rate) || Number(exchangeRate.value) || 0;
    if (data.import?.status === 'running') {
      startComponentPolling();
    } else {
      stopComponentPolling();
    }
    emitTotals();
    return data;
  } catch (error) {
    applyRequestError(error, 'Không tải được giá linh kiện');
    return null;
  } finally {
    componentLoading.value = false;
  }
}

function startComponentPolling() {
  if (componentPollTimer) return;
  componentPollTimer = window.setInterval(async () => {
    const data = await loadComponentPrices();
    if (data?.import?.status !== 'running') {
      stopComponentPolling();
    }
  }, 2500);
}

function stopComponentPolling() {
  if (!componentPollTimer) return;
  window.clearInterval(componentPollTimer);
  componentPollTimer = null;
}

async function fetchDigikeyPrices(force = true) {
  componentFetching.value = true;
  componentError.value = '';
  componentMessage.value = '';
  try {
    if (isPreview.value) {
      const payloadItems = (props.previewItems || []).map((item, index) => ({
        ...item,
        line_no: Number(item.line_no) || index + 1,
      }));
      if (!payloadItems.length) {
        componentError.value = 'Chưa có dòng BOM nào để lấy giá linh kiện';
        return;
      }
      const { data } = await axios.post(
        `${Url}/Quotation/ComponentPrices/PreviewFetch`,
        {
          items: payloadItems,
          board_qty: Math.max(1, Math.round(Number(props.boardQty) || 1)),
          price_book_id: props.previewPriceBookId || null,
          price_adjust_percent: Number(priceAdjustPercent.value) || 0,
          exchange_rate: Number(exchangeRate.value) || Number(props.previewExchangeRate) || 0,
          force,
        }
      );
      componentImport.value = data.import || null;
      componentPrices.value = data.prices || [];
      digikeyStatus.value = data.digikey_status || null;
      mouserStatus.value = data.mouser_status || null;
      exchangeRate.value =
        Number(data.import?.exchange_rate) || Number(exchangeRate.value) || 0;
      componentMessage.value = 'Đã lấy giá DigiKey/Mouser (preview, chưa lưu).';
      emitTotals();
      emitPreviewChange();
      return;
    }
    const { data } = await axios.post(
      `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/FetchDigiKey`,
      { force }
    );
    componentMessage.value =
      data.message ||
      (data.skipped
        ? 'BOM không đổi, dùng lại giá đã lưu.'
        : 'Đang lấy giá DigiKey/Mouser...');
    await loadComponentPrices();
    emit('updated', data);
  } catch (error) {
    if (isPreview.value) {
      componentError.value =
        error.response?.data?.error || 'Không lấy được giá DigiKey/Mouser';
    } else {
      applyRequestError(error, 'Không lấy được giá DigiKey/Mouser');
    }
  } finally {
    componentFetching.value = false;
  }
}

// async function importComponentFile() {
//   const file = Array.isArray(componentFile.value)
//     ? componentFile.value[0]
//     : componentFile.value;
//   if (!file) {
//     componentError.value = 'Vui lòng chọn file myLists.xlsx';
//     return;
//   }
//   componentUploading.value = true;
//   componentError.value = '';
//   componentMessage.value = '';
//   try {
//     const form = new FormData();
//     form.append('file', file);
//     if (exchangeRate.value) {
//       form.append('exchange_rate', String(exchangeRate.value));
//     }
//     const { data } = await axios.post(
//       `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/Import`,
//       form
//     );
//     componentMessage.value = `Đã nhập ${
//       data.import?.line_count || data.prices?.length || 0
//     } dòng giá linh kiện.`;
//     componentFile.value = Array.isArray(componentFile.value) ? [] : null;
//     await loadComponentPrices();
//     emit('updated', data);
//   } catch (error) {
//     componentError.value =
//       error.response?.data?.error || 'Nhập file myLists.xlsx thất bại';
//   } finally {
//     componentUploading.value = false;
//   }
// }

async function updateVcbRate() {
  vcbRateLoading.value = true;
  vcbRateError.value = '';
  try {
    const { data } = await axios.get(
      `${Url}/Quotation/ExchangeRate/Vietcombank`,
      { params: { force: 1 } }
    );
    const rate = Number(data?.rate) || 0;
    if (!(rate > 0)) {
      throw new Error('Tỷ giá Vietcombank không hợp lệ');
    }
    exchangeRate.value = rate;
    vcbRateDate.value = data?.date || '';
    await saveExchangeRate();
  } catch (error) {
    vcbRateError.value =
      error.response?.data?.error ||
      error.message ||
      'Không lấy được tỷ giá Vietcombank';
  } finally {
    vcbRateLoading.value = false;
  }
}

async function saveExchangeRate() {
  if (exchangeRate.value == null || exchangeRate.value === '') return;
  if (isPreview.value) {
    emitTotals();
    emitPreviewChange();
    return;
  }
  componentError.value = '';
  try {
    const rate = Number(exchangeRate.value) || 0;
    await axios.put(
      `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/ExchangeRate`,
      { exchange_rate: rate }
    );
    emitTotals();
    emit('updated', { exchange_rate: rate });
  } catch (error) {
    componentError.value =
      error.response?.data?.error || 'Cập nhật tỷ giá thất bại';
  }
}

// async function exportComponentPrices() {
//   try {
//     const response = await axios.get(
//       `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices/Export`,
//       { responseType: 'blob' }
//     );
//     const filename = `GiaLinhKien_${props.quoteNo || props.quoteId}.xlsx`;
//     const url = window.URL.createObjectURL(new Blob([response.data]));
//     const link = document.createElement('a');
//     link.href = url;
//     link.download = filename;
//     document.body.appendChild(link);
//     link.click();
//     document.body.removeChild(link);
//     window.URL.revokeObjectURL(url);
//   } catch {
//     componentError.value = 'Xuất Excel giá linh kiện thất bại';
//   }
// }

async function deleteComponentPrices() {
  if (!window.confirm('Xoá toàn bộ dữ liệu giá linh kiện của báo giá này?')) {
    return;
  }
  if (isPreview.value) {
    componentPrices.value = [];
    componentImport.value = null;
    emitTotals();
    emitPreviewChange();
    return;
  }
  try {
    await axios.delete(
      `${Url}/Quotation/Quotes/${props.quoteId}/ComponentPrices`
    );
    componentMessage.value = 'Đã xoá dữ liệu giá linh kiện.';
    await loadComponentPrices();
    emit('updated', {});
  } catch (error) {
    componentError.value =
      error.response?.data?.error || 'Xoá dữ liệu giá linh kiện thất bại';
  }
}

watch(
  () => props.quoteId,
  () => {
    priceAdjustPercent.value = 0;
    vcbRateDate.value = '';
    vcbRateError.value = '';
    loadComponentPrices();
  }
);

watch(
  () => props.previewExchangeRate,
  (value) => {
    const rate = Number(value) || 0;
    if (isPreview.value && rate > 0) {
      exchangeRate.value = rate;
      emitTotals();
      emitPreviewChange();
    }
  }
);

watch(
  () => props.previewItems,
  () => {
    if (isPreview.value) emitPreviewChange();
  },
  { deep: true }
);

watch(
  () => componentImport.value?.status,
  (status, previous) => {
    if (previous === 'running' && status && status !== 'running') {
      emit('updated', {});
    }
  }
);

onMounted(() => loadComponentPrices());

defineExpose({ refreshForBoardQty: fetchDigikeyPrices });

onUnmounted(() => {
  stopComponentPolling();
  if (priceAdjustTimer) clearTimeout(priceAdjustTimer);
});
</script>
