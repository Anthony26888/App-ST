<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      back-to="/Bao-gia"
      :crumbs="[
        { title: 'Kinh doanh', to: '/Bao-gia' },
        { title: 'Tạo báo giá' },
      ]"
    />

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-card variant="elevated" elevation="0" class="rounded-xl border">
        <v-tabs v-model="step" color="primary" show-arrows>
          <v-tab :value="1" class="text-caption">1. Thông tin</v-tab>
          <v-tab :value="2" class="text-caption">2. Nhập dữ liệu</v-tab>
          <v-tab :value="3" class="text-caption">3. Xem trước</v-tab>
        </v-tabs>
        <v-divider />

        <v-card-text class="pt-4">
          <v-window v-model="step">
            <!-- ================= STEP 1 ================= -->
            <v-window-item :value="1">
              <v-row dense class="mt-2">
                <v-col cols="12">
                  <v-combobox
                    v-model="form.customer_name"
                    :items="customerNames"
                    label="Khách hàng *"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    clearable
                    no-filter
                    menu-icon="mdi-menu-down"
                    no-data-text="Chưa có khách hàng"
                    @update:modelValue="onCustomerChange"
                  />
                </v-col>
                <v-col cols="12">
                  <v-text-field
                    v-model="form.customer_address"
                    label="Địa chỉ khách hàng"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model="form.contact_name"
                    label="Người liên hệ"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model="form.contact_title"
                    label="Chức vụ"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model="form.contact_phone"
                    label="Điện thoại liên hệ"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model="form.contact_email"
                    label="Email liên hệ"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-select
                    v-model="form.price_book_id"
                    :items="priceBooks"
                    item-title="name"
                    item-value="id"
                    label="Bảng giá áp dụng *"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    @update:modelValue="loadPriceBook"
                  />
                </v-col>
                <v-col cols="12" md="">
                  <v-select
                    v-model="form.currency"
                    :items="['VND', 'USD']"
                    label="Tiền tệ"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <InputDate
                    v-model="form.valid_until"
                    label="Ngày hiệu lực"
                    density="compact"
                  />
                </v-col>
                <!-- <v-col cols="12" md="8">
                  <v-text-field
                    v-model="form.payment_terms"
                    label="Điều khoản thanh toán"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    placeholder="VD: 50% tạm ứng, 50% sau khi giao"
                  />
                </v-col> -->
                <v-col cols="12">
                  <v-textarea
                    v-model="form.lead_time"
                    label="Thời gian giao hàng"
                    variant="outlined"
                    density="compact"
                    rows="2"
                    auto-grow
                    hide-details="auto"
                    :placeholder="'VD:\n- Lô 1: 4 chiếc trong 8 tuần\n- Lô 2: 4 chiếc trong 10 tuần'"
                  />
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    v-model="form.note"
                    label="Ghi chú"
                    variant="outlined"
                    density="compact"
                    rows="2"
                    auto-grow
                    hide-details="auto"
                  />
                </v-col>
              </v-row>
            </v-window-item>

            <!-- ================= STEP 2 ================= -->
            <v-window-item :value="2">
              <v-row dense class="mt-2">
                <v-col cols="12">
                  <v-file-input
                    label="File BOM khách hàng (.xlsx, .xls, .csv)"
                    accept=".xlsx,.xls,.csv"
                    variant="outlined"
                    density="compact"
                    prepend-icon="mdi-file-excel"
                    show-size
                    :loading="loadingFile"
                    @update:modelValue="onFileChange"
                  />
                </v-col>
              </v-row>

              <v-alert
                v-if="bomError"
                type="error"
                variant="tonal"
                density="compact"
                class="mt-2"
              >
                {{ bomError }}
              </v-alert>

              <div class="text-subtitle-2 mt-4 mb-2">
                Danh sách báo giá theo sheet
              </div>
              <v-row
                v-for="row in sheetRows"
                :key="row.id"
                dense
                align="center"
                class="mb-2"
              >
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model="row.project_name"
                    label="Tên dự án *"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-text-field
                    v-model.number="row.board_qty"
                    label="Số lượng board *"
                    type="number"
                    min="1"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                  />
                </v-col>
                <v-col cols="12" md="3">
                  <v-select
                    :model-value="row.sheet_name"
                    :items="availableSheetsFor(row)"
                    item-title="title"
                    item-value="value"
                    label="Sheet"
                    variant="outlined"
                    density="compact"
                    hide-details
                    @update:model-value="onSheetSelect(row, $event)"
                  />
                </v-col>
                <v-col cols="12" md="2">
                  <v-file-input
                    :model-value="row.archive"
                    label="File Gerber (.zip, .rar)"
                    accept=".zip,.rar"
                    variant="outlined"
                    density="compact"
                    prepend-icon="mdi-folder-zip-outline"
                    show-size
                    clearable
                    class="mt-5"
                    @update:model-value="onRowArchiveChange(row, $event)"
                  />
                </v-col>
                <v-col cols="12" md="1">
                  <v-btn
                    icon="mdi-close"
                    size="small"
                    variant="text"
                    color="error"
                    :disabled="sheetRows.length <= 1"
                    @click="removeSheetRow(row.id)"
                  />
                </v-col>
              </v-row>

              <v-btn
                variant="tonal"
                color="primary"
                size="small"
                prepend-icon="mdi-plus"
                class="mb-4 text-caption"
                :disabled="
                  !sheetOptions.length ||
                  sheetRows.length >= sheetOptions.length
                "
                @click="addSheetRow"
              >
                Thêm sheet
              </v-btn>

              <template v-if="sheetRows.length">
                <v-tabs
                  v-model="activeTab"
                  color="primary"
                  density="compact"
                  show-arrows
                  class="border rounded-t-xl"
                >
                  <v-tab
                    v-for="row in sheetRows"
                    :key="row.id"
                    :value="row.id"
                    class="text-caption"
                  >
                    {{ row.project_name || `Dự án ${row.index}` }}
                  </v-tab>
                </v-tabs>
                <v-divider />
                <v-window
                  v-model="activeTab"
                  class="border rounded-b-xl border-t-0"
                >
                  <v-window-item
                    v-for="row in sheetRows"
                    :key="row.id"
                    :value="row.id"
                  >
                    <v-card-text class="pt-3">
                      <!-- <v-row dense>
                        <v-col cols="12" md="3">
                          <v-select
                            :model-value="row.headerRow"
                            :items="rowOptionsFor(row.sheet_name)"
                            item-title="title"
                            item-value="value"
                            label="Dòng tiêu đề"
                            variant="outlined"
                            density="compact"
                            hide-details
                            @update:model-value="
                              changeHeaderRow($event, row.sheet_name)
                            "
                          />
                        </v-col>
                      </v-row> -->

                      <template v-if="columnOptionsFor(row.sheet_name).length">
                        <div class="text-subtitle-2 mt-4 mb-2">Ánh xạ cột</div>
                        <v-row dense>
                          <v-col
                            v-for="field in mappingFields"
                            :key="field.key"
                            cols="6"
                            md="3"
                          >
                            <v-select
                              :model-value="
                                sheetConfigs[row.sheet_name]?.mapping?.[
                                  field.key
                                ]
                              "
                              :items="columnOptionsFor(row.sheet_name)"
                              item-title="title"
                              item-value="value"
                              :label="field.label"
                              variant="outlined"
                              density="compact"
                              hide-details
                              clearable
                              @update:model-value="
                                updateSheetMapping(
                                  row.sheet_name,
                                  field.key,
                                  $event
                                )
                              "
                            />
                          </v-col>
                        </v-row>

                        <div class="d-flex align-center mt-4 mb-2">
                          <span class="text-subtitle-2">Xem trước dữ liệu</span>
                          <v-spacer />
                          <v-chip size="small" variant="tonal" color="primary">
                            {{ buildLines(row.sheet_name).length }} dòng
                          </v-chip>
                        </div>

                        <v-table density="compact" class="border rounded">
                          <thead>
                            <tr class="bg-grey-lighten-4">
                              <th class="text-caption">Designator</th>
                              <th class="text-caption">MPN</th>
                              <th class="text-caption">Description</th>
                              <th class="text-caption">SL/board</th>
                              <th class="text-caption">Package</th>
                              <th class="text-caption">Pad</th>
                              <th class="text-caption">Quy trình</th>
                              <th class="text-caption">Note</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr
                              v-for="(line, lineIndex) in previewForSheet(
                                row.sheet_name
                              )"
                              :key="lineIndex"
                            >
                              <td class="text-caption">
                                {{ line.designator || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.mpn || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.description || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.quantity || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.package || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.pad_count || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.process_code || '—' }}
                              </td>
                              <td class="text-caption">
                                {{ line.note || '—' }}
                              </td>
                            </tr>
                            <tr v-if="!previewForSheet(row.sheet_name).length">
                              <td
                                colspan="8"
                                class="text-center text-grey py-4 text-caption"
                              >
                                Không có dữ liệu. Kiểm tra lại dòng tiêu đề và
                                ánh xạ cột.
                              </td>
                            </tr>
                          </tbody>
                        </v-table>
                      </template>

                      <div v-else class="text-center text-medium-emphasis py-6">
                        <v-icon size="40">mdi-microsoft-excel</v-icon>
                        <p class="text-body-2 mt-2">
                          Chọn file BOM để bắt đầu.
                        </p>
                      </div>
                    </v-card-text>
                  </v-window-item>
                </v-window>
              </template>
            </v-window-item>

            <!-- ================= STEP 3 (Xem trước) ================= -->
            <v-window-item :value="3">
              <div
                v-for="(row, rowIndex) in sheetRows"
                :key="row.id"
                class="mb-6"
              >
                <div class="text-subtitle-1 font-weight-medium mb-2">
                  Báo giá {{ rowIndex + 1 }}/{{ sheetRows.length }} —
                  {{ row.project_name || 'Chưa đặt tên' }}
                </div>
                <v-row>
                  <v-col cols="12" lg="7">
                    <v-card variant="outlined" class="rounded-xl">
                      <v-card-title class="text-subtitle-1"
                        >Thông tin báo giá</v-card-title
                      >
                      <v-card-text class="text-body-2">
                        <v-row dense>
                          <v-col cols="12" md="6">
                            <div class="text-caption text-medium-emphasis">
                              Khách hàng
                            </div>
                            <div class="font-weight-medium">
                              {{ form.customer_name || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="6">
                            <div class="text-caption text-medium-emphasis">
                              Dự án
                            </div>
                            <div class="font-weight-medium">
                              {{ row.project_name || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12">
                            <div class="text-caption text-medium-emphasis">
                              Địa chỉ khách hàng
                            </div>
                            <div class="font-weight-medium">
                              {{ form.customer_address || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="3">
                            <div class="text-caption text-medium-emphasis">
                              Người liên hệ
                            </div>
                            <div class="font-weight-medium">
                              {{ form.contact_name || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="3">
                            <div class="text-caption text-medium-emphasis">
                              Chức vụ
                            </div>
                            <div class="font-weight-medium">
                              {{ form.contact_title || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="3">
                            <div class="text-caption text-medium-emphasis">
                              Điện thoại
                            </div>
                            <div class="font-weight-medium">
                              {{ form.contact_phone || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="3">
                            <div class="text-caption text-medium-emphasis">
                              Email
                            </div>
                            <div class="font-weight-medium">
                              {{ form.contact_email || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="6">
                            <div class="text-caption text-medium-emphasis">
                              Số board
                            </div>
                            <div class="font-weight-medium">
                              {{ row.board_qty }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="6">
                            <div class="text-caption text-medium-emphasis">
                              Bảng giá
                            </div>
                            <div class="font-weight-medium">
                              {{ priceBookName }}
                            </div>
                          </v-col>
                          <v-col cols="12" md="6">
                            <div class="text-caption text-medium-emphasis">
                              Hiệu lực
                            </div>
                            <div class="font-weight-medium">
                              {{ formatDate(form.valid_until) || '—' }}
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
                              {{ form.lead_time || '—' }}
                            </div>
                          </v-col>
                          <v-col cols="12">
                            <div class="text-caption text-medium-emphasis">
                              Điều khoản thanh toán
                            </div>
                            <div class="font-weight-medium">
                              {{ form.payment_terms || '—' }}
                            </div>
                          </v-col>
                          <v-col v-if="form.note" cols="12">
                            <div class="text-caption text-medium-emphasis">
                              Ghi chú
                            </div>
                            <div class="font-weight-medium">
                              {{ form.note }}
                            </div>
                          </v-col>
                          <v-col cols="12">
                            <div class="text-caption text-medium-emphasis">
                              File Gerber (.zip/.rar)
                            </div>
                            <div class="font-weight-medium">
                              {{ row.archive?.name || '—' }}
                            </div>
                          </v-col>
                        </v-row>
                      </v-card-text>
                    </v-card>

                    <v-alert
                      v-if="rowReviewCount(row) || rowUnmappedCount(row)"
                      type="warning"
                      variant="tonal"
                      class="mt-3"
                    >
                      Có {{ rowReviewCount(row) }} dòng cần kiểm tra và
                      {{ rowUnmappedCount(row) }} dòng chưa gán nhóm giá. Bạn
                      vẫn có thể lưu, sau đó xử lý lại trong trang chi tiết.
                    </v-alert>
                  </v-col>

                  <v-col cols="12" lg="5">
                    <v-card variant="outlined" class="rounded-xl">
                      <v-card-title class="text-subtitle-1"
                        >Tổng tiền</v-card-title
                      >
                      <v-card-text class="text-body-2">
                        <div class="d-flex mb-1">
                          <span>Vật tư linh kiện</span>
                          <v-spacer />
                          <span>{{
                            formatMoney(
                              rowHasQuoteData(row)
                                ? rowTotals(row).componentPriceTotalVnd
                                : 0
                            )
                          }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCB</span>
                          <v-spacer />
                          <span>{{
                            formatMoney(
                              rowHasQuoteData(row) ? rowTotals(row).pcbCost : 0
                            )
                          }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCBA</span>
                          <v-spacer />
                          <span>{{
                            formatMoney(
                              rowHasQuoteData(row)
                                ? rowTotals(row).pcbaPerBoard
                                : 0
                            )
                          }}</span>
                        </div>
                        <v-divider class="mb-2" />
                        <div class="d-flex align-center">
                          <span class="text-caption text-medium-emphasis"
                            >Đơn giá / board</span
                          >
                          <v-spacer />
                          <span class="text-caption font-weight-medium">
                            {{
                              formatMoney(
                                rowHasQuoteData(row)
                                  ? rowTotals(row).unitPricePerBoard
                                  : 0
                              )
                            }}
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
                            {{
                              formatMoney(
                                rowHasQuoteData(row)
                                  ? rowTotals(row).unitPricePerBoard *
                                      rowBoardQty(row)
                                  : 0
                              )
                            }}
                          </span>
                        </div>
                        <div
                          class="d-flex mt-1 text-caption text-medium-emphasis"
                        >
                          <span>Chưa VAT</span>
                        </div>
                      </v-card-text>
                    </v-card>
                  </v-col>
                </v-row>
              </div>
            </v-window-item>
          </v-window>
        </v-card-text>

        <v-divider />
        <v-card-actions class="px-4 py-3">
          <v-btn
            variant="text"
            :disabled="step === 1 || saving"
            @click="prev"
            class="text-caption"
          >
            Quay lại
          </v-btn>
          <v-btn
            v-if="items.length"
            variant="text"
            color="error"
            :disabled="saving"
            @click="startNewQuote"
            class="text-caption"
          >
            Bắt đầu báo giá mới
          </v-btn>
          <v-spacer />
          <v-btn
            v-if="step < 3"
            color="primary"
            :loading="resolving"
            @click="next"
            class="text-caption"
          >
            Tiếp tục
            <v-icon end>mdi-arrow-right</v-icon>
          </v-btn>
          <v-btn
            v-else
            color="primary"
            :loading="saving"
            prepend-icon="mdi-content-save"
            @click="save(false)"
            class="text-caption"
          >
            Lưu {{ sheetRows.length }} báo giá
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-card-text>
  </v-card>

  <BaseDialog
    v-model="resultDialog"
    title="Kết quả tạo báo giá"
    icon="mdi-check-circle-outline"
    :max-width="700"
  >
    <div
      v-for="result in saveResults"
      :key="result.key"
      class="d-flex align-center py-2 border-b"
    >
      <v-icon
        :icon="result.error ? 'mdi-close-circle' : 'mdi-check-circle'"
        :color="result.error ? 'error' : 'success'"
        size="18"
        class="me-2"
      />
      <div class="flex-grow-1 text-body-2">
        <template v-if="result.error">
          <span class="font-weight-medium">{{ result.project_name }}</span>
          <span class="text-error"> — {{ result.error }}</span>
        </template>
        <template v-else>
          <span class="font-weight-medium">{{ result.quote_no }}</span>
          <span class="text-medium-emphasis"> · {{ result.project_name }}</span>
        </template>
      </div>
      <v-btn
        v-if="!result.error && result.id"
        size="small"
        variant="tonal"
        color="primary"
        @click="openCreatedQuote(result.id)"
        class="text-caption"
      >
        Mở
      </v-btn>
    </div>
    <template #actions>
      <v-spacer />
      <v-btn
        variant="text"
        @click="resultDialog = false"
        class="text-caption"
        to="/Bao-gia"
        >Đóng</v-btn
      >
    </template>
  </BaseDialog>

  <DigiKeyInfoDialog v-model="dialogDetail" :mpn="detailMpn" />
  <PriceGroupDialog
    v-model="dialogGroup"
    :initial="groupInitial"
    :saving="savingGroup"
    :price-book-id="form.price_book_id"
    :pricing-mode="priceBookDetail.book?.pricing_mode"
    :existing-codes="existingGroupCodes"
    assign-existing
    @submit="saveGroupFromQuote"
    @use-existing="assignExistingGroup"
  />
  <PriceOverrideDialog
    v-model="dialogOverride"
    :initial="overrideInitial"
    :saving="savingOverride"
    @submit="saveOverrideFromQuote"
  />

  <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
  <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import axios from 'axios';
import { useRoute, useRouter } from 'vue-router';
import PageHeader from '@/components/Page-Header.vue';
import InputDate from '@/components/Input-Date.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DigiKeyInfoDialog from '@/components/DigiKey-InfoDialog.vue';
import PriceGroupDialog from '@/components/Quotation/PriceGroup-Dialog.vue';
import PriceOverrideDialog from '@/components/Quotation/PriceOverride-Dialog.vue';
import { useBomImport } from '@/composables/Quotation/useBomImport.js';

const Url = import.meta.env.VITE_API_URL;
const route = useRoute();
const router = useRouter();

const step = ref(1);
const loadingFile = ref(false);
const resolving = ref(false);
const aiSuggesting = ref(false);
const saving = ref(false);
const componentPriceTotalVnd = ref(0);
const vcbRateLoading = ref(false);
const vcbRateError = ref('');
const vcbRateDate = ref('');

let nextRowId = 1;
const sheetRows = ref([]);
const activeTab = ref(null);
const resolvedByRow = ref({});
const resultDialog = ref(false);
const saveResults = ref([]);

const customers = ref([]);
const priceBooks = ref([]);
const priceBookDetail = ref({
  book: null,
  groups: [],
  overrides: [],
  pad_rates: [],
  tax_keywords: [],
});
// const EXTRA_COST_OPTIONS = [0, 5, 10, 15, 20];

const items = ref([]);

const dialogDetail = ref(false);
const detailMpn = ref('');
const dialogGroup = ref(false);
const dialogOverride = ref(false);
const groupInitial = ref({});
const overrideInitial = ref({});
const sourceItem = ref(null);
const savingGroup = ref(false);
const savingOverride = ref(false);

const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const form = reactive({
  customer_name: '',
  customer_id: null,
  customer_address: '',
  contact_name: '',
  contact_title: '',
  contact_phone: '',
  contact_email: '',
  price_book_id: null,
  currency: 'VND',
  valid_until: '',
  payment_terms: '',
  lead_time: '',
  discount_value: 0,
  vat_percent: 8,
  nre_cost_usd: 480,
  nre_exchange_rate: 0,
  extra_cost_percent: 0,
  note: '',
});

const {
  sheetName,
  sheetOptions,
  headerRow,
  mapping,
  sheetConfigs,
  rowOptions,
  rowOptionsFor,
  columnOptions,
  columnOptionsFor,
  mappedPreview,
  error: bomError,
  loadFile,
  changeHeaderRow,
  changeSheet,
  buildLines,
} = useBomImport();

function createSheetRow(name = '') {
  const id = nextRowId++;
  sheetRows.value.push({
    id,
    index: sheetRows.value.length + 1,
    project_name: '',
    board_qty: 1,
    sheet_name: name,
    archive: null,
  });
  activeTab.value = id;
  return id;
}

createSheetRow();

const mappingFields = [
  { key: 'designator', label: 'Designator / Ref' },
  { key: 'mpn', label: 'Mã 1 (MPN)' },
  // { key: 'mpn2', label: 'Mã 2' },
  // { key: 'mpn3', label: 'Mã 3' },
  // { key: 'manufacturer', label: 'Nhà SX 1' },
  // { key: 'manufacturer2', label: 'Nhà SX 2' },
  // { key: 'manufacturer3', label: 'Nhà SX 3' },
  { key: 'description', label: 'Description' },
  { key: 'quantity', label: 'Số lượng' },
  { key: 'package', label: 'Package / Footprint' },
  { key: 'pad_count', label: 'Số pad (nếu có)' },
  { key: 'process', label: 'Quy trình (nếu có)' },
  { key: 'note', label: 'Note' },
];

const customerNames = computed(() => {
  const names = customers.value
    .map((customer) => String(customer.name || '').trim())
    .filter(Boolean);
  return [...new Set(names)];
});

const isPadMode = computed(
  () => priceBookDetail.value.book?.pricing_mode === 'per_pad'
);

const padRateMap = computed(() => {
  const map = new Map();
  (priceBookDetail.value.pad_rates || []).forEach((rate) => {
    map.set(
      String(rate.process_code || '').toUpperCase(),
      Number(rate.rate) || 0
    );
  });
  return map;
});

const priceBookName = computed(() => {
  const book = priceBooks.value.find((item) => item.id === form.price_book_id);
  return book ? book.name : '—';
});

const existingGroupCodes = computed(() =>
  (priceBookDetail.value.groups || []).map((group) => group.group_code)
);

const itemSearch = ref('');
const onlyReview = ref(false);
const pinnedItems = ref([]);

const filteredItems = computed(() => {
  const keyword = itemSearch.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (
      onlyReview.value &&
      !item.needs_review &&
      !pinnedItems.value.includes(item)
    ) {
      return false;
    }
    if (!keyword) return true;
    return [
      item.designator,
      item.mpn,
      item.description,
      item.package,
      item.group_code,
      item.group_name,
      item.process_code,
      item.pad_count_source,
    ].some((value) =>
      String(value || '')
        .toLowerCase()
        .includes(keyword)
    );
  });
});

const itemsSubtotal = computed(() =>
  items.value.reduce((sum, item) => sum + (Number(item.line_total) || 0), 0)
);
const extraCostPercent = computed(() =>
  Math.max(0, Number(form.extra_cost_percent) || 0)
);
const nreCostUsd = computed(() => Math.max(0, Number(form.nre_cost_usd) || 0));
const nreVnd = computed(
  () => nreCostUsd.value * Math.max(0, Number(form.nre_exchange_rate) || 0)
);
function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

const costLines = ref([{ name: 'PCB', amount: 0, fixed: true }]);
const pcbCost = computed(() =>
  round2(
    costLines.value.reduce(
      (sum, fee) => sum + round2(Number(fee.amount) || 0),
      0
    )
  )
);
const extraFeePerBoard = computed(
  () => itemsSubtotal.value * (extraCostPercent.value / 100)
);
const pcbaTotal = computed(
  () => itemsSubtotal.value + extraFeePerBoard.value + nreVnd.value
);
const pcbaPerBoard = computed(
  () => nreVnd.value + (itemsSubtotal.value + extraFeePerBoard.value)
);
const unitPricePerBoard = computed(
  () => componentPriceTotalVnd.value + pcbCost.value + pcbaPerBoard.value
);
const hasQuoteData = computed(() => items.value.length > 0);
const reviewCount = computed(
  () => items.value.filter((item) => item.needs_review).length
);
const noPriceCount = computed(
  () => items.value.filter((item) => hasNoPrice(item)).length
);
const unmappedCount = computed(() =>
  isPadMode.value
    ? items.value.filter((item) => !item.pad_count && Number(item.dnp) !== 1)
        .length
    : items.value.filter((item) => !item.group_code).length
);
const dnpCount = computed(
  () => items.value.filter((item) => Number(item.dnp) === 1).length
);

function hasNoPrice(item) {
  if (Number(item.dnp) === 1) return false;
  return Number(item.unit_price) <= 0 || Number(item.line_total) <= 0;
}

function formatMoney(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(value) || 0))} đ`;
}

function formatDate(value) {
  if (!value) return '';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value);
}

function methodLabel(method) {
  return (
    {
      master: 'Part Master',
      alias: 'Alias',
      mpn_override: 'Giá MPN',
      package_exact: 'Package',
      package_wildcard: 'Package',
      package_contains: 'Package',
      package_regex: 'Package',
      keyword: 'Từ khóa',
      manual: 'Thủ công',
      dnp: 'DNP',
      none: 'Chưa có',
    }[method] ||
    method ||
    '—'
  );
}

function methodColor(method) {
  if (method === 'manual') return 'primary';
  if (method === 'dnp') return 'grey';
  if (method === 'none') return 'error';
  if (method === 'keyword') return 'warning';
  return 'success';
}

function onCustomerChange(value) {
  const name = String(value || '').trim();
  const found = customers.value.find(
    (customer) => String(customer.name || '').trim() === name
  );
  form.customer_id = found?.id ?? null;
  form.customer_address = found?.customer_address || '';
  form.contact_name = found?.contact_name || '';
  form.contact_title = found?.contact_title || '';
  form.contact_phone = found?.contact_phone || '';
  form.contact_email = found?.contact_email || '';
}

function applyCustomerPreset() {
  const raw = route.query.customer_name;
  const name = String(Array.isArray(raw) ? raw[0] : raw || '').trim();
  if (!name) return;
  form.customer_name = name;
  onCustomerChange(name);
}

async function loadInitial() {
  try {
    const [customerRes, bookRes] = await Promise.all([
      axios.get(`${Url}/Quotation/Customers`),
      axios.get(`${Url}/Quotation/PriceBook/List`),
    ]);
    customers.value = Array.isArray(customerRes.data) ? customerRes.data : [];
    priceBooks.value = Array.isArray(bookRes.data) ? bookRes.data : [];
    const defaultBook =
      priceBooks.value.find((book) => Number(book.is_default) === 1) ||
      priceBooks.value[0];
    if (defaultBook) {
      form.price_book_id = defaultBook.id;
      await loadPriceBook();
    }
  } catch (error) {
    console.error(error);
    errorMessage.value = 'Không tải được dữ liệu khách hàng / bảng giá';
    snackbarFailed.value = true;
  }
}

async function loadVcbRate(force = false) {
  vcbRateLoading.value = true;
  vcbRateError.value = '';
  try {
    const { data } = await axios.get(
      `${Url}/Quotation/ExchangeRate/Vietcombank`,
      { params: force ? { force: 1 } : {} }
    );
    const rate = Number(data?.rate) || 0;
    if (rate <= 0) {
      throw new Error('Tỷ giá Vietcombank không hợp lệ');
    }
    form.nre_exchange_rate = rate;
    vcbRateDate.value = data?.date || '';
  } catch (error) {
    vcbRateError.value =
      error.response?.data?.error ||
      error.message ||
      'Không lấy được tỷ giá Vietcombank';
  } finally {
    vcbRateLoading.value = false;
  }
}

async function loadPriceBook() {
  if (!form.price_book_id) return;
  try {
    const { data } = await axios.get(
      `${Url}/Quotation/PriceBook/${form.price_book_id}`
    );
    priceBookDetail.value = {
      book: data.book,
      groups: Array.isArray(data.groups) ? data.groups : [],
      overrides: Array.isArray(data.overrides) ? data.overrides : [],
      pad_rates: Array.isArray(data.pad_rates) ? data.pad_rates : [],
      tax_keywords: Array.isArray(data.tax_keywords) ? data.tax_keywords : [],
    };
  } catch (error) {
    console.error(error);
  }
}

async function onFileChange(file) {
  loadingFile.value = true;
  try {
    await loadFile(file);
    const previous = sheetRows.value.map((row) => row.sheet_name);
    sheetRows.value.forEach((row) => {
      if (!sheetOptions.value.some((item) => item.value === row.sheet_name)) {
        row.sheet_name = '';
      }
    });
    const firstUnused = sheetOptions.value.find(
      (item) => !previous.includes(item.value)
    );
    if (sheetRows.value.length === 1 && !sheetRows.value[0].sheet_name) {
      sheetRows.value[0].sheet_name =
        firstUnused?.value || sheetOptions.value[0]?.value || '';
    }
    resolvedByRow.value = {};
  } finally {
    loadingFile.value = false;
  }
}

function availableSheetsFor(row) {
  const used = sheetRows.value
    .filter((item) => item.id !== row.id && item.sheet_name)
    .map((item) => item.sheet_name);
  return sheetOptions.value.filter((item) => !used.includes(item.value));
}

function onSheetSelect(row, name) {
  if (!name) return;
  row.sheet_name = name;
  changeSheet(name);
  delete resolvedByRow.value[row.id];
}

function addSheetRow() {
  const firstUnused = sheetOptions.value.find(
    (item) => !sheetRows.value.some((row) => row.sheet_name === item.value)
  );
  createSheetRow(firstUnused?.value || '');
}

function removeSheetRow(id) {
  if (sheetRows.value.length <= 1) return;
  sheetRows.value = sheetRows.value.filter((row) => row.id !== id);
  sheetRows.value.forEach((row, index) => {
    row.index = index + 1;
  });
  delete resolvedByRow.value[id];
  if (activeTab.value === id) {
    activeTab.value = sheetRows.value[0]?.id || null;
  }
}

function onRowArchiveChange(row, file) {
  row.archive = file || null;
}

function updateSheetMapping(sheet, key, value) {
  const config = sheetConfigs.value[sheet];
  if (!config) return;
  config.mapping = { ...config.mapping, [key]: value };
  if (sheet === sheetName.value) mapping.value[key] = value;
  resolvedByRow.value = {};
}

function previewForSheet(name) {
  return buildLines(name).slice(0, 12);
}

function rowResolvedItems(row) {
  return resolvedByRow.value[row.id]?.items || [];
}

function rowBoardQty(row) {
  return Math.max(1, Number(row.board_qty) || 1);
}

function rowTotals(row) {
  const resolved = resolvedByRow.value[row.id];
  const rowItems = resolved?.items || [];
  const components = Number(resolved?.componentPriceTotalVnd) || 0;
  const rowCostLines = resolved?.costLines || costLines.value;
  const subtotal = rowItems.reduce(
    (sum, item) => sum + (Number(item.line_total) || 0),
    0
  );
  const pcb = round2(
    rowCostLines.reduce((sum, fee) => sum + round2(Number(fee.amount) || 0), 0)
  );
  const pcba = nreVnd.value / rowBoardQty(row) + subtotal;
  return {
    componentPriceTotalVnd: components,
    pcbCost: pcb,
    pcbaPerBoard: pcba,
    unitPricePerBoard: components + pcb + pcba,
  };
}

function rowHasQuoteData(row) {
  return rowResolvedItems(row).length > 0;
}

function rowReviewCount(row) {
  return rowResolvedItems(row).filter((item) => item.needs_review).length;
}

function rowUnmappedCount(row) {
  const rowItems = rowResolvedItems(row);
  return isPadMode.value
    ? rowItems.filter((item) => !item.pad_count && Number(item.dnp) !== 1)
        .length
    : rowItems.filter((item) => !item.group_code).length;
}

function validateInfo() {
  if (!form.customer_name?.trim()) {
    errorMessage.value = 'Vui lòng nhập hoặc chọn khách hàng';
    snackbarFailed.value = true;
    return false;
  }
  if (!form.price_book_id) {
    errorMessage.value = 'Vui lòng chọn bảng giá mẫu';
    snackbarFailed.value = true;
    return false;
  }
  return true;
}

function padRateFor(processCode) {
  return (
    Number(padRateMap.value.get(String(processCode || '').toUpperCase())) || 0
  );
}

function applyPadRate(item) {
  if (!isPadMode.value || item.unit === 'con') return;
  item.unit = 'pad';
  item.unit_price = padRateFor(item.process_code);
}

function recomputeLine(item) {
  applyPadRate(item);
  item.line_total = computeLineTotal(item);
}

function computeLineTotal(item) {
  if (Number(item.dnp) === 1) return 0;
  const qty = Number(item.quantity_per_board) || 0;
  const price = Number(item.unit_price) || 0;
  const pin = Number(item.pin_count) || 0;
  const pad = Number(item.pad_count) || 0;
  let base = 0;
  switch (item.unit) {
    case 'pad':
      base = Math.round(qty * pad * price);
      break;
    case 'chan':
    case 'moi':
      base = Math.round(qty * pin * price);
      break;
    case 'board':
      base = Math.round(price);
      break;
    case 'fixed':
      base = Math.round(price);
      break;
    default:
      base = Math.round(qty * price);
      break;
  }
  return base;
}

function recomputeAll() {
  items.value.forEach((item) => {
    recomputeLine(item);
  });
}

function touchItem(item) {
  item.is_manual = 1;
  item.match_method = 'manual';
  item.confidence = 1;
  item.needs_review = isPadMode.value
    ? !item.process_code ||
      item.process_code === 'PICK' ||
      !Number(item.pad_count)
      ? 1
      : 0
    : 0;
  item.line_total = computeLineTotal(item);
}

function onPriceChange(item) {
  touchItem(item);
}

function onGroupChange(item) {
  item.ai_source = '';
  const group = (priceBookDetail.value.groups || []).find(
    (g) => g.group_code === item.group_code
  );
  if (isPadMode.value) {
    item.group_name = group?.group_name || '';
    item.mount_type = group?.mount_type || item.mount_type;
    if (!item.is_manual && group?.mount_type) {
      const mount = String(group.mount_type).toUpperCase();
      if (mount.includes('GẮP')) {
        item.process_code = '';
        item.needs_review = 1;
      } else if (mount.includes('HÀN')) {
        item.process_code = 'HAND';
      } else {
        item.process_code = 'SMT';
      }
    }
    if (!item.pad_count && group?.pin_count != null && group.pin_count !== '') {
      item.pad_count = Number(group.pin_count);
      item.pad_count_source = 'group';
    }
    item.unit = 'pad';
    recomputeLine(item);
    return;
  }

  if (group) {
    item.group_name = group.group_name;
    item.unit = group.unit;
    item.mount_type = group.mount_type || item.mount_type;
    item.unit_price = Number(group.unit_price) || 0;
    if (group.pin_count != null && group.pin_count !== '') {
      item.pin_count = Number(group.pin_count);
    }
  } else {
    item.group_name = '';
    item.unit_price = 0;
  }
  touchItem(item);
}

function onPadInput(item) {
  item.ai_source = '';
  item.pad_count_source = 'manual';
  item.is_manual = 1;
  recomputeLine(item);
}

function commitPadCount(item) {
  item.ai_source = '';
  item.pad_count_source = 'manual';
  item.is_manual = 1;
  item.match_method = 'manual';
  item.needs_review =
    !item.process_code ||
    item.process_code === 'PICK' ||
    !Number(item.pad_count)
      ? 1
      : 0;
  recomputeLine(item);
}

function onProcessChange(item) {
  item.ai_source = '';
  if (!item.process_code || item.process_code === 'PICK') {
    item.unit = 'pad';
    item.unit_price = 0;
    item.is_manual = 1;
    item.match_method = 'manual';
    item.needs_review = 1;
    item.line_total = 0;
    item.warnings = (item.warnings || []).filter(
      (warning) => warning !== 'PICK_MANUAL'
    );
    if (item.process_code === 'PICK') {
      item.warnings.push('PICK_MANUAL');
    }
    return;
  }
  item.is_manual = 1;
  item.match_method = 'manual';
  item.needs_review = !Number(item.pad_count) ? 1 : 0;
  item.warnings = (item.warnings || []).filter(
    (warning) => warning !== 'PICK_MANUAL'
  );
  recomputeLine(item);
}

function isAiEligible(item, allowComplete = false) {
  if (!item || Number(item.dnp) === 1 || item.unit === 'con') return false;
  if (allowComplete) return true;
  return (
    !Number(item.pad_count) ||
    !item.process_code ||
    item.process_code === 'PICK' ||
    Number(item.needs_review) === 1
  );
}

function aiNeedsReview(item, suggestion) {
  if (!Number(item.pad_count)) return 1;
  if (!['SMT', 'HAND'].includes(item.process_code)) return 1;
  if (Number(suggestion?.confidence) < 0.7) return 1;
  const blockers = ['MISSING_PAD', 'NO_PAD_RATE', 'MISSING_PIN'];
  return (item.warnings || []).some((warning) => blockers.includes(warning))
    ? 1
    : 0;
}

async function aiSuggestPadProcess(row = null) {
  if (!isPadMode.value) return;
  const targets = (row ? [row] : filteredItems.value).filter((item) =>
    isAiEligible(item, Boolean(row))
  );
  if (!targets.length) {
    errorMessage.value = row
      ? 'Dòng này không thể dùng AI (DNP hoặc tính theo cụm).'
      : 'Không có dòng nào thiếu pad/quy trình cần AI hỗ trợ.';
    snackbarFailed.value = true;
    return;
  }

  aiSuggesting.value = true;
  try {
    const { data } = await axios.post(`${Url}/Quotation/AI/PadProcess`, {
      items: targets.map((item) => ({
        line_no: item.line_no,
        mpn: item.mpn,
        mpn2: item.mpn2,
        mpn3: item.mpn3,
        description: item.description,
        package: item.package,
        designator: item.designator,
        dnp: item.dnp,
        unit: item.unit,
      })),
    });
    const suggestions = new Map(
      (data.items || []).map((item) => [Number(item.line_no), item])
    );
    let updated = 0;
    for (const item of targets) {
      const suggestion = suggestions.get(Number(item.line_no));
      if (!suggestion) continue;

      if (Number(suggestion.pad_count) > 0) {
        item.pad_count = Number(suggestion.pad_count);
        item.pad_count_source = 'ai';
        item.warnings = (item.warnings || []).filter(
          (warning) => warning !== 'MISSING_PAD'
        );
      }
      if (['SMT', 'HAND'].includes(suggestion.process_code)) {
        item.process_code = suggestion.process_code;
        item.warnings = (item.warnings || []).filter(
          (warning) => warning !== 'PICK_MANUAL'
        );
      }
      item.ai_source = 'ai';
      item.is_manual = 0;
      item.confidence = Math.max(
        Number(item.confidence) || 0,
        Number(suggestion.confidence) || 0
      );
      item.needs_review = aiNeedsReview(item, suggestion);
      recomputeLine(item);
      if (!pinnedItems.value.includes(item)) pinnedItems.value.push(item);
      updated += 1;
    }

    const warnings = Array.isArray(data.warnings) ? data.warnings : [];
    if (!updated) {
      const firstWarning = warnings[0];
      errorMessage.value = firstWarning
        ? `Dòng #${firstWarning.line_no}: ${
            firstWarning.message || 'AI không xác định được pad/quy trình.'
          }`
        : 'AI không xác định được pad/quy trình cho các dòng đã chọn.';
      snackbarFailed.value = true;
      return;
    }
    const warningCount = warnings.length;
    const firstWarning = warnings[0];
    message.value = `AI đã điền ${updated} dòng${
      warningCount
        ? `; ${warningCount} dòng chưa xác định${
            firstWarning
              ? ` (VD: dòng #${firstWarning.line_no}: ${firstWarning.message})`
              : ''
          }`
        : ''
    }`;
    snackbarSuccess.value = true;
  } catch (error) {
    console.error(error);
    errorMessage.value =
      error.response?.data?.error || 'AI tìm pad/quy trình thất bại';
    snackbarFailed.value = true;
  } finally {
    aiSuggesting.value = false;
  }
}

function normalizePackage(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function normalizeMpn(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function openDetail(mpn) {
  const value = String(mpn || '').trim();
  if (!value) return;
  detailMpn.value = value;
  dialogDetail.value = true;
}

function openGroupDialog(item = null) {
  sourceItem.value = item || null;
  groupInitial.value = item
    ? {
        mpn: item.mpn || '',
        description: item.description || '',
        group_name: '',
        mount_type: item.mount_type || 'SMT',
        unit: item.unit || 'con',
        unit_price: Number(item.unit_price) || 0,
        pin_mode: item.pin_count != null ? 'fixed' : 'manual',
        pin_count: item.pin_count ?? null,
        patterns: item.package || '',
        priority: 100,
        active: true,
      }
    : {};
  dialogGroup.value = true;
}

function openOverrideDialog(item = null) {
  sourceItem.value = item || null;
  overrideInitial.value = item
    ? {
        mpn: item.mpn || '',
        unit_price: Number(item.unit_price) || 0,
        mount_type: item.mount_type || '',
        pin_count: item.pin_count ?? null,
        scope: 'global',
        note: item.note || '',
      }
    : {};
  dialogOverride.value = true;
}

function applyGroupToItems(groupCode, patterns) {
  const patternSet = new Set(
    (patterns || [])
      .map((pattern) => normalizePackage(pattern?.pattern ?? pattern))
      .filter(Boolean)
  );
  items.value.forEach((item) => {
    const pkg = normalizePackage(item.package);
    const isSource = sourceItem.value === item;
    const samePackage = pkg && patternSet.has(pkg);
    if (!isSource && !samePackage) return;
    item.group_code = groupCode;
    onGroupChange(item);
  });
}

function applyOverrideToItems(payload) {
  const targetMpn = normalizeMpn(payload.mpn);
  const price = Number(payload.unit_price) || 0;
  const updated = [];
  pinnedItems.value = [];
  items.value.forEach((item) => {
    const matches = [item.mpn, item.raw_mpn]
      .map((value) => normalizeMpn(value))
      .some((value) => value && value === targetMpn);
    if (!matches) return;
    item.unit_price = price;
    item.unit = 'con';
    if (payload.mount_type) item.mount_type = payload.mount_type;
    if (payload.pin_count != null && payload.pin_count !== '') {
      item.pin_count = Number(payload.pin_count);
    }
    if (!item.group_code) {
      item.group_code = 'MPN_OVERRIDE';
      item.group_name = 'Giá riêng MPN';
    }
    item.is_manual = 1;
    item.match_method = 'mpn_override';
    item.confidence = 0.95;
    item.needs_review = 0;
    item.line_total = computeLineTotal(item);
    updated.push(item);
  });
  pinnedItems.value = updated;
}

function selectRow(item) {
  if (pinnedItems.value.length && !pinnedItems.value.includes(item)) {
    pinnedItems.value = [];
  }
}

watch(onlyReview, () => {
  pinnedItems.value = [];
});

function assignExistingGroup(payload) {
  if (!payload?.group_code) return;
  dialogGroup.value = false;
  applyGroupToItems(
    payload.group_code,
    payload.pattern ? [payload.pattern] : []
  );
  sourceItem.value = null;
  message.value = `Đã gán nhóm ${payload.group_code}`;
  snackbarSuccess.value = true;
}

async function saveGroupFromQuote(payload) {
  if (!form.price_book_id) {
    errorMessage.value = 'Vui lòng chọn bảng giá mẫu';
    snackbarFailed.value = true;
    return;
  }
  savingGroup.value = true;
  try {
    await axios.post(`${Url}/Quotation/PriceBook/${form.price_book_id}/Group`, {
      ...payload,
      created_by: localStorage.getItem('Username') || '',
    });
    await loadPriceBook();
    applyGroupToItems(payload.group_code, payload.patterns);
    dialogGroup.value = false;
    sourceItem.value = null;
    message.value = 'Đã thêm nhóm giá';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value = error.response?.data?.error || 'Lưu nhóm giá thất bại';
    snackbarFailed.value = true;
  } finally {
    savingGroup.value = false;
  }
}

async function saveOverrideFromQuote(payload) {
  if (!form.price_book_id) {
    errorMessage.value = 'Vui lòng chọn bảng giá mẫu';
    snackbarFailed.value = true;
    return;
  }
  savingOverride.value = true;
  try {
    await axios.post(
      `${Url}/Quotation/PriceBook/${form.price_book_id}/Override`,
      {
        ...payload,
        created_by: localStorage.getItem('Username') || '',
      }
    );
    await loadPriceBook();
    applyOverrideToItems(payload);
    dialogOverride.value = false;
    sourceItem.value = null;
    message.value = 'Đã thêm giá riêng MPN';
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value = error.response?.data?.error || 'Lưu giá MPN thất bại';
    snackbarFailed.value = true;
  } finally {
    savingOverride.value = false;
  }
}

async function resolveItems() {
  resolving.value = true;
  try {
    for (const row of sheetRows.value) {
      if (!row.project_name?.trim()) {
        errorMessage.value = 'Vui lòng nhập tên dự án cho từng sheet';
        snackbarFailed.value = true;
        step.value = 2;
        activeTab.value = row.id;
        return;
      }
      if (!row.sheet_name) {
        errorMessage.value = 'Vui lòng chọn sheet cho từng dòng';
        snackbarFailed.value = true;
        step.value = 2;
        activeTab.value = row.id;
        return;
      }
      if (!Number(row.board_qty) || Number(row.board_qty) <= 0) {
        errorMessage.value = 'Số lượng board phải lớn hơn 0';
        snackbarFailed.value = true;
        step.value = 2;
        activeTab.value = row.id;
        return;
      }
      const lines = buildLines(row.sheet_name);
      if (!lines.length) {
        errorMessage.value = `Không có dòng BOM nào trong sheet ${row.sheet_name}. Kiểm tra lại file và ánh xạ cột.`;
        snackbarFailed.value = true;
        step.value = 2;
        activeTab.value = row.id;
        return;
      }
      const { data } = await axios.post(`${Url}/Quotation/ResolveBom`, {
        price_book_id: form.price_book_id,
        board_qty: row.board_qty,
        lines,
      });
      const resolvedItems = (data.items || []).map((item, index) => {
        const explicitProcess = String(
          lines[index]?.process_code || lines[index]?.process || ''
        ).trim();
        const next = {
          ...item,
          ai_source: item.ai_source || '',
          warnings: Array.isArray(item.warnings) ? item.warnings : [],
        };
        if (next.process_code === 'PICK' && !explicitProcess) {
          next.process_code = '';
          next.unit = 'pad';
          next.unit_price = 0;
          next.line_total = 0;
          next.needs_review = 1;
          next.warnings = next.warnings.filter((w) => w !== 'PICK_MANUAL');
        }
        return next;
      });
      const nextItems = resolvedItems.map((item) => {
        const copy = { ...item };
        recomputeLine(copy);
        return copy;
      });
      resolvedByRow.value = {
        ...resolvedByRow.value,
        [row.id]: {
          lines,
          items: nextItems,
          componentPriceTotalVnd: componentPriceTotalVnd.value,
          costLines: costLines.value.map((fee) => ({ ...fee })),
        },
      };
    }
    pinnedItems.value = [];
    items.value = resolvedByRow.value[sheetRows.value[0]?.id]?.items || [];
    step.value = 3;
  } catch (error) {
    console.error(error);
    errorMessage.value = error.response?.data?.error || 'Mapping BOM thất bại';
    snackbarFailed.value = true;
  } finally {
    resolving.value = false;
  }
}

async function next() {
  if (step.value === 1) {
    if (!validateInfo()) return;
    step.value = 2;
    return;
  }
  if (step.value === 2) {
    if (Object.keys(resolvedByRow.value).length !== sheetRows.value.length) {
      await resolveItems();
      return;
    }
    step.value = 3;
    return;
  }
  if (step.value === 3) {
    await save(false);
  }
}

function prev() {
  if (step.value > 1) step.value -= 1;
}

async function downloadQuote(id, quoteNo) {
  const response = await axios.get(`${Url}/Quotation/Quotes/${id}/Export`, {
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.download = `BaoGia_${quoteNo || id}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

function buildPayload(row) {
  const resolved = resolvedByRow.value[row.id] || {};
  return {
    customer_id: form.customer_id,
    customer_name: form.customer_name,
    customer_address: form.customer_address,
    contact_name: form.contact_name,
    contact_title: form.contact_title,
    contact_phone: form.contact_phone,
    contact_email: form.contact_email,
    project_name: row.project_name,
    price_book_id: form.price_book_id,
    currency: form.currency,
    board_qty: row.board_qty,
    valid_until: form.valid_until,
    payment_terms: form.payment_terms,
    lead_time: form.lead_time,
    discount_value: form.discount_value,
    vat_percent: form.vat_percent,
    nre_cost_usd: form.nre_cost_usd,
    nre_exchange_rate: form.nre_exchange_rate,
    extra_cost_percent: form.extra_cost_percent,
    note: form.note,
    created_by: localStorage.getItem('Username') || '',
    items: resolved.items || [],
    cost_lines: resolved.costLines || costLines.value,
  };
}

function validateArchive(file) {
  const archiveName = String(file?.name || '').toLowerCase();
  const archiveExt = archiveName.includes('.')
    ? archiveName.slice(archiveName.lastIndexOf('.'))
    : '';
  if (!['.zip', '.rar'].includes(archiveExt)) {
    return 'File lưu trữ phải là .zip hoặc .rar';
  }
  if (Number(file.size) > 50 * 1024 * 1024) {
    return 'File lưu trữ vượt quá 50MB';
  }
  return '';
}

function startNewQuote() {
  componentPriceTotalVnd.value = 0;
  costLines.value = [{ name: 'PCB', amount: 0, fixed: true }];
  items.value = [];
  resolvedByRow.value = {};
  sheetRows.value = [];
  createSheetRow();
  step.value = 1;
  form.nre_cost_usd = 480;
  form.extra_cost_percent = 0;
}

function openCreatedQuote(id) {
  router.push(`/Bao-gia/${id}`);
}

async function save(exportAfter) {
  if (saving.value) return;
  if (nreCostUsd.value > 0 && Number(form.nre_exchange_rate) <= 0) {
    errorMessage.value = 'Chưa có tỷ giá Vietcombank để quy đổi NRE Cost';
    snackbarFailed.value = true;
    return;
  }
  for (const row of sheetRows.value) {
    if (!row.project_name?.trim()) {
      errorMessage.value = 'Vui lòng nhập tên dự án cho từng sheet';
      snackbarFailed.value = true;
      step.value = 2;
      activeTab.value = row.id;
      return;
    }
    if (!Number(row.board_qty) || Number(row.board_qty) <= 0) {
      errorMessage.value = 'Số lượng board phải lớn hơn 0';
      snackbarFailed.value = true;
      step.value = 2;
      activeTab.value = row.id;
      return;
    }
    const resolved = resolvedByRow.value[row.id];
    if (!resolved?.items?.length) {
      errorMessage.value = `Chưa có dòng BOM đã xử lý cho ${row.project_name}`;
      snackbarFailed.value = true;
      step.value = 2;
      activeTab.value = row.id;
      return;
    }
    const archiveError = validateArchive(row.archive);
    if (archiveError) {
      errorMessage.value = archiveError;
      snackbarFailed.value = true;
      step.value = 2;
      activeTab.value = row.id;
      return;
    }
  }

  saving.value = true;
  const results = [];
  try {
    for (const row of sheetRows.value) {
      try {
        const payload = buildPayload(row);
        const formData = new FormData();
        formData.append('payload', JSON.stringify(payload));
        if (row.archive) {
          formData.append('archive', row.archive);
        }
        const response = await axios.post(`${Url}/Quotation/Quotes`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const data = response.data;
        results.push({
          key: row.id,
          id: data.id,
          quote_no: data.quote_no,
          project_name: row.project_name,
          error: '',
        });
        if (exportAfter) {
          try {
            await downloadQuote(data.id, data.quote_no);
          } catch (downloadError) {
            console.error(downloadError);
          }
        }
      } catch (error) {
        console.error(error);
        results.push({
          key: row.id,
          id: null,
          quote_no: '',
          project_name: row.project_name,
          error: error.response?.data?.error || 'Lưu báo giá thất bại',
        });
      }
    }
    const successCount = results.filter((item) => !item.error).length;
    saveResults.value = results;
    resultDialog.value = true;
    if (successCount) {
      message.value = `Đã tạo ${successCount}/${results.length} báo giá`;
      snackbarSuccess.value = true;
    }
    if (successCount < results.length) {
      errorMessage.value = `${results.length - successCount} báo giá chưa tạo được. Xem chi tiết trong danh sách kết quả.`;
      snackbarFailed.value = true;
    }
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  await Promise.all([loadInitial(), loadVcbRate()]);
  applyCustomerPreset();
});
</script>

<style scoped>
.quotation-summary {
  position: sticky;
  top: 80px;
}

.quotation-table-wrap {
  overflow: hidden;
}

.cell-ellipsis {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pad-input {
  width: 68px;
  margin: 0 auto;
}

@media (max-width: 1264px) {
  .quotation-summary {
    position: static;
  }
}
</style>
