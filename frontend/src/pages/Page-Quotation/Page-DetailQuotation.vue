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
      <!-- <v-row class="mb-3">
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
        <v-col cols="6" md="3">
          <CardStatistic
            title="Trạng thái"
            :value="quote?.status || '—'"
            icon="mdi-progress-check"
            :color="statusColor(quote?.status)"
          />
        </v-col>
        <v-col cols="6" md="4">
          <CardStatistic
            title="Dòng cần kiểm tra"
            :value="reviewItems.length"
            icon="mdi-alert-outline"
            color="warning"
          />
        </v-col>
      </v-row> -->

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
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Dự án
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.project_name || '—' }}
                          </div>
                        </v-col>
                        <v-col cols="12" md="3">
                          <div class="text-caption text-medium-emphasis">
                            Số lượng board
                          </div>
                          <div class="font-weight-medium">
                            {{ quote?.board_qty || '0' }}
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

                  <v-card variant="outlined" class="rounded-xl mt-3">
                    <v-card-text class="py-2 px-3">
                      <div class="d-flex align-center flex-wrap ga-2">
                        <v-icon size="16" color="warning">
                          mdi-alert-outline
                        </v-icon>
                        <span class="text-caption">
                          Thiếu giá linh kiện:
                          <strong
                            :class="
                              componentStats.missing
                                ? 'text-warning'
                                : 'text-success'
                            "
                          >
                            {{ componentStats.missing }}
                          </strong>
                        </span>
                        <span class="text-caption">
                          Thiếu giá pad:
                          <strong
                            :class="
                              padStats.missing ? 'text-error' : 'text-success'
                            "
                          >
                            {{ padStats.missing }}
                          </strong>
                        </span>
                        <v-spacer />
                        <v-btn
                          v-if="componentStats.missing || padStats.missing"
                          size="x-small"
                          variant="text"
                          color="primary"
                          @click="tab = componentStats.missing ? 2 : 1"
                        >
                          Kiểm tra
                        </v-btn>
                        <v-chip
                          v-else
                          size="x-small"
                          variant="tonal"
                          color="success"
                        >
                          Đã đủ giá
                        </v-chip>
                      </div>
                    </v-card-text>
                  </v-card>
                </v-col>
              </v-row>
            </v-window-item>

            <v-window-item :value="1">
              <v-row dense class="mb-3">
                <v-col cols="12" sm="6" md="3">
                  <CardStatistic
                    title="Tổng giá gia công / board"
                    :value="formatMoney(itemsSubtotalPerBoard)"
                    icon="mdi-cash-multiple"
                    color="primary"
                  />
                </v-col>
                <v-col cols="12" sm="6" md="3">
                  <CardStatistic
                    title="Số lượng đạt"
                    :value="`${padStats.priced}/${padStats.total}`"
                    :subtitle="
                      padStats.total
                        ? `Thiếu ${padStats.missing} dòng`
                        : 'Không áp dụng'
                    "
                    icon="mdi-check-circle-outline"
                    :color="padStats.missing ? 'warning' : 'success'"
                  />
                </v-col>
                <v-col cols="12" sm="6" md="3">
                  <CardStatistic
                    title="Thiếu pad"
                    :value="padStats.missing"
                    subtitle="Linh kiện chưa đủ giá pad"
                    icon="mdi-alert-outline"
                    :color="padStats.missing ? 'error' : 'success'"
                  />
                </v-col>
                <v-col cols="12" sm="6" md="3">
                  <CardStatistic
                    title="NRE Cost"
                    :value="formatUsd(nreCostUsd)"
                    :subtitle="formatMoney(nreVnd)"
                    icon="mdi-cash-clock"
                    color="info"
                  />
                </v-col>
              </v-row>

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
                :pcb-cost="pcbCost"
                @updated="onComponentPricesUpdated"
                @totals="onComponentPriceTotals"
                @pcb-cost-change="onPcbCostChange"
              />
            </v-window-item>

            <v-window-item :value="3">
              <div class="d-flex align-center flex-wrap ga-2 mb-4">
                <template
                  v-for="(stage, index) in auditStages"
                  :key="stage.key"
                >
                  <v-chip
                    size="small"
                    :color="stage.reached ? 'success' : 'grey'"
                    :variant="stage.reached ? 'tonal' : 'outlined'"
                    :prepend-icon="
                      stage.reached ? 'mdi-check-circle' : 'mdi-circle-outline'
                    "
                  >
                    {{ stage.title }}
                  </v-chip>
                  <v-icon
                    v-if="index < auditStages.length - 1"
                    icon="mdi-chevron-right"
                    size="16"
                    color="grey"
                  />
                </template>
              </div>

              <v-timeline
                v-if="auditTimeline.length"
                density="compact"
                side="end"
              >
                <v-timeline-item
                  v-for="log in auditTimeline"
                  :key="log.id"
                  :dot-color="auditColor(log)"
                  :icon="auditIcon(log)"
                  size="small"
                >
                  <div class="d-flex align-center flex-wrap ga-2">
                    <strong class="text-body-2">{{ auditLabel(log) }}</strong>
                    <v-chip
                      v-if="log.groupedCount > 1"
                      size="x-small"
                      variant="tonal"
                      color="info"
                    >
                      ×{{ log.groupedCount }}
                    </v-chip>
                    <span class="text-caption text-medium-emphasis">
                      {{ log.username || '—' }}
                    </span>
                    <v-spacer />
                    <span class="text-caption text-medium-emphasis">
                      {{ formatDateTime(log.created_at) }}
                    </span>
                  </div>
                  <div class="text-caption mt-1">{{ auditSummary(log) }}</div>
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

const componentStats = computed(() => {
  const stats = quote.value?.component_price_stats || {};
  const total = Number(stats.total) || 0;
  const priced = Number(stats.priced) || 0;
  return {
    total,
    priced,
    missing: Math.max(
      0,
      Number.isFinite(Number(stats.missing))
        ? Number(stats.missing)
        : total - priced
    ),
  };
});

const padStats = computed(() => {
  const isPadQuote = String(quote.value?.pricing_mode || '') === 'per_pad';
  const rows = items.value.filter(
    (item) =>
      Number(item.dnp) !== 1 &&
      (isPadQuote || String(item.unit || '') === 'pad')
  );
  const missingRows = rows.filter((item) => !(Number(item.line_total) > 0));
  return {
    total: rows.length,
    priced: rows.length - missingRows.length,
    missing: missingRows.length,
  };
});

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
const itemsSubtotalPerBoard = computed(() =>
  isBoardLayout.value
    ? itemsSubtotal.value
    : itemsSubtotal.value / boardQty.value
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
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(value) || 0))} đ`;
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

function parseAuditJson(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isComponentAudit(log) {
  return log?.entity === 'QuotationComponentPrice';
}

const auditTimeline = computed(() => {
  const result = [];
  let componentGroup = null;
  for (const log of audit.value || []) {
    if (isComponentAudit(log)) {
      if (!componentGroup) {
        componentGroup = {
          ...log,
        action: 'component_prices',
        sourceAction: log.action,
        groupedCount: 1,
        latestJson: log.after_json,
      };
    } else {
      componentGroup.groupedCount += 1;
    }
    if (['exchange_rate_update', 'price_adjust_update'].includes(log.action)) {
      componentGroup.sourceAction = log.action;
      componentGroup.latestJson = log.after_json;
    }
    continue;
    }
    result.push(log);
  }
  if (componentGroup) result.push(componentGroup);
  return result.sort((a, b) => Number(b.id) - Number(a.id));
});

const auditStages = computed(() => {
  const logs = audit.value || [];
  const status = String(quote.value?.status || 'Nháp');
  return [
    {
      key: 'create',
      title: 'Tạo báo giá',
      reached:
        logs.some(
          (log) =>
            !isComponentAudit(log) && ['create', 'clone'].includes(log.action)
        ) || Boolean(quote.value),
    },
    {
      key: 'prices',
      title: 'Giá linh kiện',
      reached: logs.some(isComponentAudit),
    },
    {
      key: 'update',
      title: 'Cập nhật / PCB',
      reached: logs.some(
        (log) =>
          (!isComponentAudit(log) &&
            ['update', 'update_info'].includes(log.action)) ||
          (isComponentAudit(log) &&
            ['exchange_rate_update', 'price_adjust_update'].includes(
              log.action
            ))
      ),
    },
    {
      key: 'done',
      title: 'Chốt',
      reached: ['Chấp nhận', 'Từ chối'].includes(status),
    },
  ];
});

function auditLabel(log) {
  if (log.action === 'component_prices') return 'Giá linh kiện';
  return (
    {
      create: 'Tạo báo giá',
      clone: 'Nhân bản',
      update: 'Cập nhật báo giá / PCB',
      update_info: 'Cập nhật thông tin',
      status: 'Đổi trạng thái',
      delete: 'Xoá báo giá',
    }[log.action] || log.action
  );
}

function auditColor(log) {
  if (log.action === 'component_prices') {
    return (
      {
        fetch_digikey_error: 'error',
        delete: 'warning',
        exchange_rate_update: 'primary',
        price_adjust_update: 'info',
      }[log.sourceAction] || 'info'
    );
  }
  return (
    {
      create: 'success',
      clone: 'success',
      update: 'primary',
      update_info: 'primary',
      status: 'warning',
      delete: 'error',
    }[log.action] || 'grey'
  );
}

function auditIcon(log) {
  if (log.action === 'component_prices') {
    return (
      {
        fetch_digikey: 'mdi-cloud-download-outline',
        fetch_digikey_error: 'mdi-alert-circle-outline',
        import_manual: 'mdi-file-excel-outline',
        manual_add: 'mdi-cash-plus',
        manual_update: 'mdi-cash-edit',
        exchange_rate_update: 'mdi-currency-usd',
        price_adjust_update: 'mdi-percent-outline',
        delete: 'mdi-delete-outline',
      }[log.sourceAction] || 'mdi-cash-multiple'
    );
  }
  return (
    {
      create: 'mdi-file-plus-outline',
      clone: 'mdi-content-duplicate',
      update: 'mdi-pencil-outline',
      update_info: 'mdi-text-box-edit-outline',
      status: 'mdi-progress-check',
      delete: 'mdi-delete-outline',
    }[log.action] || 'mdi-history'
  );
}

function formatUsd(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function auditCostTotal(value) {
  return (Array.isArray(value) ? value : []).reduce(
    (sum, fee) => sum + (Number(fee?.amount) || 0),
    0
  );
}

function componentAuditSummary(action, after, before) {
  switch (action) {
    case 'fetch_digikey': {
      const text = `${Number(after.line_count) || 0} dòng · ${formatUsd(after.total_usd)}`;
      return after.digikey_error
        ? `${text} · DigiKey: ${after.digikey_error}`
        : text;
    }
    case 'fetch_digikey_error':
      return `Lỗi: ${after.error || '—'}`;
    case 'import_manual':
      return `${after.file || 'File'} · ${Number(after.line_count) || 0} dòng`;
    case 'manual_add':
      return `Thêm giá ${after.mpn || '—'} · ${formatUsd(after.unit_price_usd)}`;
    case 'manual_update':
      return `Sửa ${after.mpn || before.mpn || '—'} · ${formatUsd(before.unit_price_usd)} → ${formatUsd(after.unit_price_usd)}`;
    case 'exchange_rate_update':
      return `1 USD = ${formatMoney(after.exchange_rate)}`;
    case 'price_adjust_update':
      return `Điều chỉnh đơn giá ${Number(after.price_adjust_percent) > 0 ? '+' : ''}${Number(after.price_adjust_percent) || 0}%`;
    case 'delete':
      return `Đã xoá dữ liệu giá linh kiện${Number(before.line_count) ? ` · ${before.line_count} dòng` : ''}`;
    default:
      return 'Cập nhật giá linh kiện';
  }
}

function auditSummary(log) {
  const before = parseAuditJson(log.before_json);
  const after =
    log.action === 'component_prices' && log.latestJson
      ? parseAuditJson(log.latestJson)
      : parseAuditJson(log.after_json);
  if (log.action === 'component_prices') {
    const text = componentAuditSummary(log.sourceAction, after, before);
    return log.groupedCount > 1 ? `${text} · ${log.groupedCount} lần` : text;
  }
  switch (log.action) {
    case 'create':
      return `Số board ${Number(after.board_qty) || 1} · ${Array.isArray(after.items) ? after.items.length : 0} dòng BOM`;
    case 'clone':
      return `Mã mới: ${after.quote_no || '—'}`;
    case 'update': {
      const beforePcb = auditCostTotal(before.cost_lines);
      const afterPcb = auditCostTotal(after.cost_lines);
      if (beforePcb !== afterPcb) {
        return `PCB: ${formatMoney(beforePcb)} → ${formatMoney(afterPcb)}`;
      }
      return `Tổng: ${formatMoney(after.total || before.total)}`;
    }
    case 'update_info':
      return `${after.customer_name || before.customer_name || '—'} · ${after.project_name || before.project_name || '—'}`;
    case 'status':
      return `${before.status || '?'} → ${after.status || '?'}`;
    case 'delete':
      return `Xoá ${before.quote_no || 'báo giá'}`;
    default:
      return '—';
  }
}

function onComponentPriceTotals(totals) {
  componentPriceTotalVnd.value = Number(totals?.total_vnd) || 0;
}

async function onPcbCostChange(amount) {
  if (!costLines.value.length) {
    costLines.value = [{ name: 'PCB', amount: 0, fixed: true }];
  }
  costLines.value[0].amount = Math.max(0, Math.round(Number(amount) || 0));
  try {
    await axios.put(`${Url}/Quotation/Quotes/${id}`, {
      ...quote.value,
      items: items.value,
      cost_lines: costLines.value,
      created_by: localStorage.getItem('Username') || '',
    });
    message.value = 'Đã cập nhật giá PCB';
    snackbarSuccess.value = true;
    await loadQuote();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Cập nhật giá PCB thất bại';
    snackbarFailed.value = true;
  }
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
