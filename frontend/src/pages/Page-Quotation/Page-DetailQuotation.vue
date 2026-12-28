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
          color="primary"
          prepend-icon="mdi-cog-outline"
          class="text-caption"
          @click="openConnectionDialog"
        >
          Cài đặt kết nối
        </v-btn>
        <v-btn
          variant="tonal"
          color="success"
          prepend-icon="mdi-microsoft-excel"
          class="text-caption ms-2"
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
          <template v-if="canChangeStatus">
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
          </template>
        </v-card-title>

        <v-tabs v-model="tab" color="primary">
          <v-tab :value="0" class="text-caption">Tổng quan</v-tab>
          <v-tab :value="2" class="text-caption">Giá nguyên vật liệu</v-tab>
          <v-tab :value="1" class="text-caption">Giá PCBA</v-tab>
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
                        <v-col cols="12">
                          <div class="text-caption text-medium-emphasis mb-1">
                            File Gerber (.zip/.rar)
                          </div>
                          <template v-if="gerberAttachment">
                            <div class="d-flex align-center ga-2 flex-wrap">
                              <v-icon size="18" color="primary"
                                >mdi-folder-zip-outline</v-icon
                              >
                              <span class="font-weight-medium text-break">
                                {{ gerberAttachment.file_name }}
                              </span>
                              <span class="text-caption text-medium-emphasis">
                                {{ formatFileSize(gerberAttachment.file_size) }}
                              </span>
                              <v-spacer />
                              <v-btn
                                size="small"
                                variant="tonal"
                                color="primary"
                                prepend-icon="mdi-download"
                                class="text-caption"
                                :loading="archiveDownloading"
                                @click="downloadAttachment(gerberAttachment)"
                              >
                                Tải xuống
                              </v-btn>
                            </div>
                          </template>
                          <div v-else class="text-caption text-medium-emphasis">
                            Chưa có file lưu trữ
                          </div>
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
                          <span>Vật tư linh kiện / board</span>
                          <v-spacer />
                          <span>{{ formatMoney(componentPriceTotalVnd) }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCB / board</span>
                          <v-spacer />
                          <span>{{ formatMoney(pcbCost) }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>PCBA / board</span>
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
                            >Thành tiền ({{
                              quote?.board_qty || '0'
                            }}
                            pcs)</span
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

              <v-row dense class="mb-3">
                <v-col cols="12">
                  <div class="d-flex align-center flex-wrap ga-2 mb-2">
                    <v-text-field
                      v-model="itemSearch"
                      label="Tìm MPN / mô tả"
                      prepend-inner-icon="mdi-magnify"
                      variant="outlined"
                      density="compact"
                      hide-details
                      style="max-width: 360px"
                    />
                    <v-spacer />
                    <v-select
                      :model-value="itemFilter"
                      :items="itemFilterOptions"
                      item-title="title"
                      item-value="value"
                      label="Bộ lọc"
                      density="compact"
                      variant="outlined"
                      hide-details
                      style="max-width: 190px"
                      @update:model-value="onItemFilterChange"
                    >
                      <template #item="{ props: itemProps, item: opt }">
                        <v-list-item
                          v-bind="itemProps"
                          :prepend-icon="opt.raw.icon"
                          :color="
                            opt.raw.value === 'review' ? 'warning' : 'primary'
                          "
                        />
                      </template>
                    </v-select>
                    <v-menu location="bottom start">
                      <template #activator="{ props: menuProps }">
                        <v-btn
                          v-bind="menuProps"
                          size="small"
                          variant="tonal"
                          color="primary"
                          class="text-caption"
                          prepend-icon="mdi-plus"
                          append-icon="mdi-chevron-down"
                          :disabled="!quote?.price_book_id"
                        >
                          Thêm
                        </v-btn>
                      </template>
                      <v-list density="compact" class="py-1">
                        <v-list-item
                          v-for="action in itemActionOptions"
                          :key="action.value"
                          :prepend-icon="action.icon"
                          :title="action.title"
                          @click="onItemActionChange(action.value)"
                        />
                      </v-list>
                    </v-menu>
                    <v-btn
                      v-if="isPadMode"
                      size="small"
                      variant="tonal"
                      color="info"
                      class="text-caption"
                      prepend-icon="mdi-auto-fix"
                      :loading="aiSuggesting"
                      :disabled="!quote?.price_book_id || !filteredItems.length"
                      @click="aiSuggestPadProcess()"
                    >
                      AI tìm pad / quy trình
                    </v-btn>
                    <v-chip color="primary" variant="tonal" size="small">
                      {{ items.length }} dòng
                    </v-chip>
                    <v-chip color="warning" variant="tonal" size="small">
                      {{ reviewCount }} cần kiểm tra
                    </v-chip>
                    <v-chip color="error" variant="tonal" size="small">
                      {{ noPriceCount }} chưa có giá
                    </v-chip>
                    <v-chip
                      v-if="dnpCount"
                      color="grey"
                      variant="tonal"
                      size="small"
                    >
                      {{ dnpCount }} DNP
                    </v-chip>
                  </div>
                </v-col>
                <v-col cols="12" lg="8">
                  <div class="quotation-table-wrap border rounded">
                    <v-table density="compact" fixed-header height="58vh">
                      <thead>
                        <tr class="bg-grey-lighten-4">
                          <th class="text-caption">MPN</th>
                          <th class="text-caption">Description</th>
                          <th class="text-caption">Package</th>
                          <th class="text-caption">Mount</th>
                          <th class="text-caption text-center">SL/board</th>
                          <th
                            v-if="isPadMode"
                            class="text-caption text-center"
                            style="min-width: 110px"
                          >
                            Số pad
                          </th>
                          <th
                            v-if="isPadMode"
                            class="text-caption"
                            style="min-width: 150px"
                          >
                            Quy trình
                          </th>
                          <th
                            class="text-caption text-right"
                            style="min-width: 110px"
                          >
                            Đơn giá
                          </th>
                          <th
                            class="text-caption text-right"
                            style="min-width: 120px"
                          >
                            Thành tiền/board
                          </th>
                          <th v-if="!isPadMode" class="text-caption">Nguồn</th>
                          <th class="text-caption">Trạng thái</th>
                          <th
                            class="text-caption text-center"
                            style="width: 48px"
                          ></th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="(item, index) in filteredItems"
                          :key="index"
                          :class="
                            Number(item.line_total || 0) === 0 && !item.dnp
                              ? 'item-row-zero'
                              : ''
                          "
                          @click="selectRow(item)"
                        >
                          <td
                            class="text-caption cell-ellipsis"
                            :title="item.mpn"
                          >
                            <div class="d-flex align-center">
                              <span>{{ item.mpn || '—' }}</span>
                              <v-btn
                                v-if="item.mpn"
                                icon="mdi-information-variant-circle"
                                size="x-small"
                                variant="text"
                                color="primary"
                                class="ms-1"
                                @click.stop="openDetail(item.mpn)"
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
                          </td>
                          <td
                            class="text-caption cell-ellipsis"
                            :title="item.description"
                          >
                            {{ item.description || '—' }}
                          </td>
                          <td class="text-caption">
                            <v-chip
                              v-if="item.package"
                              size="x-small"
                              variant="tonal"
                              color="primary"
                            >
                              {{ item.package }}
                            </v-chip>
                            <v-chip
                              v-else
                              size="x-small"
                              variant="tonal"
                              color="warning"
                            >
                              Chưa rõ
                            </v-chip>
                          </td>
                          <td class="text-caption">
                            <v-chip
                              size="x-small"
                              variant="tonal"
                              color="secondary"
                            >
                              {{ item.mount_type || '—' }}
                            </v-chip>
                          </td>
                          <td class="text-caption text-center">
                            <v-text-field
                              v-model.number="item.quantity_per_board"
                              type="number"
                              min="0"
                              density="compact"
                              variant="underlined"
                              hide-details
                              style="max-width: 74px; margin: 0 auto"
                              :disabled="item.dnp === 1"
                              @update:modelValue="touchItem(item)"
                            />
                          </td>
                          <td v-if="isPadMode" class="text-caption">
                            <v-text-field
                              v-model.number="item.pad_count"
                              type="number"
                              min="0"
                              density="compact"
                              variant="underlined"
                              hide-details
                              class="text-center pad-input"
                              :disabled="item.dnp === 1"
                              @update:modelValue="onPadInput(item)"
                              @blur="commitPadCount(item)"
                              @keydown.enter="commitPadCount(item)"
                            />
                          </td>
                          <td v-if="isPadMode">
                            <v-select
                              v-model="item.process_code"
                              :items="['SMT', 'HAND', 'PICK']"
                              density="compact"
                              variant="underlined"
                              hide-details
                              clearable
                              placeholder="Chọn quy trình"
                              style="min-width: 150px"
                              :disabled="item.dnp === 1"
                              @update:modelValue="onProcessChange(item)"
                            />
                          </td>
                          <td
                            v-if="isPadMode"
                            class="text-caption text-right font-weight-medium"
                          >
                            {{ formatMoney(item.unit_price) }}
                            <span class="text-medium-emphasis">
                              /{{ item.unit === 'con' ? 'con' : 'pad' }}
                            </span>
                          </td>
                          <td v-else>
                            <v-text-field
                              v-model.number="item.unit_price"
                              type="number"
                              min="0"
                              density="compact"
                              variant="underlined"
                              hide-details
                              class="text-right"
                              :disabled="item.dnp === 1"
                              @update:modelValue="onPriceChange(item)"
                            />
                          </td>
                          <td
                            class="text-caption text-right font-weight-medium"
                          >
                            {{ formatMoney(displayLineTotal(item)) }}
                          </td>
                          <td v-if="!isPadMode">
                            <v-chip
                              size="x-small"
                              variant="tonal"
                              :color="methodColor(item.match_method)"
                            >
                              {{ methodLabel(item.match_method) }}
                            </v-chip>
                          </td>
                          <td>
                            <div class="d-flex flex-wrap ga-1">
                              <v-chip
                                v-if="item.dnp === 1"
                                size="x-small"
                                variant="tonal"
                                color="grey"
                              >
                                DNP
                              </v-chip>
                              <template v-else>
                                <v-chip
                                  v-if="item.ai_source"
                                  size="x-small"
                                  variant="tonal"
                                  color="info"
                                >
                                  AI tìm
                                </v-chip>
                                <v-chip
                                  v-if="item.needs_review"
                                  size="x-small"
                                  variant="tonal"
                                  color="warning"
                                >
                                  Cần kiểm tra
                                </v-chip>
                                <v-chip
                                  v-if="hasNoPrice(item)"
                                  size="x-small"
                                  variant="tonal"
                                  color="error"
                                >
                                  Chưa có giá
                                </v-chip>
                                <v-chip
                                  v-if="!item.needs_review && !hasNoPrice(item)"
                                  size="x-small"
                                  variant="tonal"
                                  color="success"
                                >
                                  OK
                                </v-chip>
                              </template>
                            </div>
                          </td>
                          <td class="text-center">
                            <v-menu location="bottom end">
                              <template #activator="{ props: menuProps }">
                                <v-btn
                                  icon="mdi-dots-vertical"
                                  size="x-small"
                                  variant="text"
                                  v-bind="menuProps"
                                  @click.stop
                                />
                              </template>
                              <v-list density="compact">
                                <v-list-item
                                  v-if="isPadMode"
                                  prepend-icon="mdi-auto-fix"
                                  title="AI tìm pad / quy trình"
                                  :disabled="
                                    item.dnp === 1 || item.unit === 'con'
                                  "
                                  @click="aiSuggestPadProcess(item)"
                                />
                                <v-list-item
                                  prepend-icon="mdi-information-variant-circle"
                                  title="Xem chi tiết DigiKey"
                                  :disabled="!item.mpn"
                                  @click="openDetail(item.mpn)"
                                />
                                <v-list-item
                                  prepend-icon="mdi-tag-plus-outline"
                                  title="Tạo nhóm giá từ dòng này"
                                  :disabled="item.dnp === 1"
                                  @click="openGroupDialog(item)"
                                />
                                <v-list-item
                                  prepend-icon="mdi-cash-plus"
                                  title="Tạo giá MPN từ dòng này"
                                  :disabled="!item.mpn || item.dnp === 1"
                                  @click="openOverrideDialog(item)"
                                />
                              </v-list>
                            </v-menu>
                          </td>
                        </tr>
                        <tr v-if="filteredItems.length === 0">
                          <td
                            :colspan="isPadMode ? 12 : 10"
                            class="text-center text-grey py-6 text-caption"
                          >
                            Không có dòng phù hợp.
                          </td>
                        </tr>
                      </tbody>
                    </v-table>
                  </div>
                </v-col>

                <v-col cols="12" lg="4" v-if="quote">
                  <div class="quotation-summary">
                    <v-card variant="outlined" class="rounded-xl mb-3">
                      <v-card-title class="text-subtitle-1 py-3">
                        <v-icon start size="18" color="primary"
                          >mdi-tag-outline</v-icon
                        >
                        Tổng hợp
                      </v-card-title>
                      <v-card-text class="text-body-2">
                        <div class="d-flex align-center mb-2">
                          <span class="text-medium-emphasis">Bảng giá</span>
                          <v-spacer />
                          <span class="font-weight-medium">{{
                            quote?.price_book_name || '—'
                          }}</span>
                        </div>
                        <v-text-field
                          v-model.number="quote.board_qty"
                          label="Số board"
                          type="number"
                          min="1"
                          density="compact"
                          variant="outlined"
                          hide-details
                          class="mb-3"
                          @update:modelValue="onBoardQtyChange"
                        />
                        <v-text-field
                          v-model.number="quote.nre_cost_usd"
                          label="NRE Cost"
                          type="number"
                          min="0"
                          prefix="$"
                          density="compact"
                          variant="outlined"
                          hide-details
                          class="mb-1"
                          @update:modelValue="persistQuoteInfo"
                        />
                        <div
                          class="d-flex align-center text-caption text-medium-emphasis mb-2"
                        >
                          <span class="font-weight-medium">
                            = {{ formatMoney(nreVnd) }}
                          </span>
                          <v-spacer />
                          <span
                            :title="vcbRateDate ? `Ngày ${vcbRateDate}` : ''"
                          >
                            VCB bán:
                            {{ formatMoney(nreExchangeRate) }}/USD
                          </span>
                          <v-btn
                            icon="mdi-refresh"
                            size="x-small"
                            variant="text"
                            :loading="vcbRateLoading"
                            title="Cập nhật tỷ giá Vietcombank"
                            @click="loadVcbRate(true)"
                          />
                        </div>
                        <div
                          v-if="vcbRateError"
                          class="text-caption text-error mb-2"
                        >
                          {{ vcbRateError }}
                        </div>
                        <div class="d-flex mb-1">
                          <span>Tổng giá pad</span>
                          <v-spacer />
                          <span class="font-weight-medium">{{
                            formatMoney(itemsSubtotal)
                          }}</span>
                        </div>
                        <div class="d-flex mb-1">
                          <span>NRE Cost (vnđ)</span>
                          <v-spacer />
                          <span class="font-weight-medium">
                            {{ formatMoney(nreVnd) }}
                          </span>
                        </div>
                        <div class="d-flex align-center mb-1">
                          <span>Phụ phí giá pad</span>
                          <v-spacer />
                          <v-number-input
                            v-model.number="quote.extra_cost_percent"
                            min="0"
                            :reverse="false"
                            controlVariant="default"
                            :hideInput="false"
                            :inset="false"
                            variant="outlined"
                            density="compact"
                            control-variant="stacked"
                            suffix="%"
                            style="max-width: 110px"
                            class="mt-1"
                            @update:model-value="persistQuoteInfo"
                          />
                        </div>
                        <div
                          class="d-flex mb-1 text-caption text-medium-emphasis"
                        >
                          <span>= {{ extraCostPercent }}% × Tổng giá pad</span>
                          <v-spacer />
                          <span>{{ formatMoney(extraFeePerBoard) }}</span>
                        </div>
                        <v-divider class="mb-2" />
                        <div class="d-flex align-center">
                          <span class="text-caption text-medium-emphasis"
                            >Đơn giá PCBA / board</span
                          >
                          <v-spacer />
                          <span class="text-caption font-weight-medium">
                            {{ formatMoney(pcbaTotal) }}
                          </span>
                        </div>
                        <div class="d-flex mt-1">
                          <span class="text-subtitle-1 font-weight-bold"
                            >Thành tiền PCBA</span
                          >
                          <v-spacer />
                          <span
                            class="text-subtitle-1 font-weight-bold text-primary"
                          >
                            {{ formatMoney(pcbaPerBoard) }}
                          </span>
                        </div>
                        <v-alert
                          v-if="unmappedCount"
                          type="warning"
                          variant="tonal"
                          density="compact"
                          class="mt-3 text-caption"
                        >
                          {{ unmappedCount }} dòng chưa gán nhóm giá.
                        </v-alert>
                        <v-alert
                          v-else-if="reviewCount"
                          type="info"
                          variant="tonal"
                          density="compact"
                          class="mt-3 text-caption"
                        >
                          {{ reviewCount }} dòng cần kiểm tra lại.
                        </v-alert>
                      </v-card-text>
                    </v-card>
                  </div>
                </v-col>
              </v-row>
            </v-window-item>

            <v-window-item :value="2">
              <div class="d-flex align-center ga-2 flex-wrap mb-3">
                <div class="d-flex align-center ga-2">
                  <v-icon size="18" color="primary"
                    >mdi-folder-zip-outline</v-icon
                  >
                  <span class="text-caption text-medium-emphasis"
                    >File Gerber (.zip/.rar)</span
                  >
                  <span
                    v-if="gerberAttachment"
                    class="text-caption font-weight-medium text-break"
                  >
                    {{ gerberAttachment.file_name }}
                  </span>
                  <span v-else class="text-caption text-medium-emphasis"
                    >Chưa có file lưu trữ</span
                  >
                </div>
                <v-spacer />
                <v-btn
                  size="small"
                  variant="tonal"
                  color="primary"
                  prepend-icon="mdi-download"
                  class="text-caption"
                  :disabled="!gerberAttachment"
                  :loading="archiveDownloading"
                  @click="downloadAttachment(gerberAttachment)"
                >
                  Tải xuống
                </v-btn>
              </div>
              <ComponentPricePanel
                ref="componentPricePanelRef"
                :quote-id="id"
                :quote-no="quote?.quote_no || ''"
                :pcb-cost="pcbCost"
                :board-qty="boardQty"
                @updated="onComponentPricesUpdated"
                @totals="onComponentPriceTotals"
                @pcb-cost-change="onPcbCostChange"
                @open-connection="openConnectionDialog"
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

  <BaseDialog
    v-model="dialogConnection"
    width="560"
    title="Cài đặt kết nối"
    icon="mdi-cog-outline"
  >
    <v-alert
      v-if="connectionMessage"
      type="success"
      variant="tonal"
      density="compact"
      class="mb-3"
      closable
      @click:close="connectionMessage = ''"
    >
      {{ connectionMessage }}
    </v-alert>
    <v-alert
      v-if="connectionError"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
      closable
      @click:close="connectionError = ''"
    >
      {{ connectionError }}
    </v-alert>

    <div class="d-flex align-center ga-3 py-2">
      <v-icon color="primary">mdi-api</v-icon>
      <div class="flex-grow-1">
        <div class="font-weight-medium">DigiKey</div>
        <div class="text-caption text-medium-emphasis">
          Lấy giá linh kiện theo MyLists API
        </div>
      </div>
      <v-chip
        size="small"
        variant="tonal"
        :color="
          digikeyStatus?.connected
            ? 'success'
            : digikeyStatus?.needs_reconnect
              ? 'warning'
              : 'grey'
        "
      >
        {{
          digikeyStatus?.connected
            ? 'Đã kết nối'
            : digikeyStatus?.needs_reconnect
              ? 'Cần kết nối lại'
              : 'Chưa kết nối'
        }}
      </v-chip>
      <v-btn
        v-if="digikeyStatus?.connected && isAdmin"
        size="small"
        variant="tonal"
        color="error"
        class="text-caption"
        :loading="digikeyLoading"
        @click="disconnectDigikey"
      >
        Ngắt kết nối
      </v-btn>
      <v-btn
        v-else
        size="small"
        variant="tonal"
        color="primary"
        class="text-caption"
        :loading="digikeyLoading"
        :disabled="digikeyStatus && !digikeyStatus.configured"
        @click="connectDigikey"
      >
        Kết nối
      </v-btn>
    </div>
    <v-divider />

    <div class="d-flex align-center ga-3 py-2">
      <v-icon color="primary">mdi-storefront-outline</v-icon>
      <div class="flex-grow-1">
        <div class="font-weight-medium">Mouser</div>
        <div class="text-caption text-medium-emphasis">
          Lấy giá khi DigiKey không có
        </div>
      </div>
      <v-chip
        size="small"
        variant="tonal"
        :color="mouserStatus?.configured ? 'success' : 'grey'"
      >
        {{ mouserStatus?.configured ? 'Đã cấu hình' : 'Chưa cấu hình' }}
      </v-chip>
      <v-btn
        size="small"
        variant="tonal"
        color="primary"
        class="text-caption"
        :loading="mouserTesting"
        :disabled="!mouserStatus?.configured"
        @click="testMouserConnection"
      >
        Kiểm tra
      </v-btn>
    </div>

    <template v-if="isAdmin">
      <v-divider />
      <div class="d-flex align-center ga-3 py-2">
        <v-icon color="secondary">mdi-robot-outline</v-icon>
        <div class="flex-grow-1">
          <div class="font-weight-medium">AI</div>
          <div class="text-caption text-medium-emphasis">
            Tìm pad / quy trình và ước tính thời gian
          </div>
        </div>
        <v-chip
          size="small"
          variant="tonal"
          :color="
            aiStatus?.enabled && aiStatus?.has_api_key
              ? 'success'
              : aiStatus?.enabled
                ? 'warning'
                : 'grey'
          "
        >
          {{
            aiStatus?.enabled && aiStatus?.has_api_key
              ? 'Đã bật'
              : aiStatus?.enabled
                ? 'Thiếu API key'
                : 'Đang tắt'
          }}
        </v-chip>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          class="text-caption"
          :loading="aiTesting"
          @click="testAiConnection"
        >
          Kiểm tra
        </v-btn>
      </div>
    </template>

    <template #actions>
      <ButtonCancel @cancel="dialogConnection = false" />
    </template>
  </BaseDialog>

  <DigiKeyInfoDialog v-model="dialogDetail" :mpn="detailMpn" />
  <PriceGroupDialog
    v-model="dialogGroup"
    :initial="groupInitial"
    :saving="savingGroup"
    :price-book-id="quote?.price_book_id"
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
import { computed, onMounted, onUnmounted, ref } from 'vue';
import axios from 'axios';
import { useRoute, useRouter } from 'vue-router';
import PageHeader from '@/components/Page-Header.vue';
import CardStatistic from '@/components/Card-Statistic.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import DigiKeyInfoDialog from '@/components/DigiKey-InfoDialog.vue';
import PriceGroupDialog from '@/components/Quotation/PriceGroup-Dialog.vue';
import PriceOverrideDialog from '@/components/Quotation/PriceOverride-Dialog.vue';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonDelete from '@/components/Button-Delete.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import ComponentPricePanel from '@/components/Quotation/ComponentPricePanel.vue';

const Url = import.meta.env.VITE_API_URL;
const route = useRoute();
const router = useRouter();
const id = route.params.id;

const levelUser = localStorage.getItem('LevelUser');
const canChangeStatus = computed(() =>
  ['Admin', 'Quản lý kinh doanh'].includes(levelUser)
);
const isAdmin = computed(() => levelUser === 'Admin');

const dialogConnection = ref(false);
const digikeyLoading = ref(false);
const mouserTesting = ref(false);
const aiTesting = ref(false);
const connectionMessage = ref('');
const connectionError = ref('');
const digikeyStatus = ref(null);
const mouserStatus = ref(null);
const aiStatus = ref(null);

const quote = ref(null);
const items = ref([]);
const attachments = ref([]);
const archiveDownloading = ref(false);
const costLines = ref([]);
const componentPriceTotalVnd = ref(0);
const componentPricePanelRef = ref(null);
let boardQtyRefetchTimer = null;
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
const itemSearch = ref('');
const itemFilter = ref('all');
const itemFilterOptions = [
  { title: 'Tất cả', value: 'all', icon: 'mdi-format-list-bulleted' },
  { title: 'Cần kiểm tra', value: 'review', icon: 'mdi-alert-circle-outline' },
  { title: 'Chưa có giá', value: 'no_price', icon: 'mdi-cash-off-outline' },
  { title: 'DNP', value: 'dnp', icon: 'mdi-block-helper' },
];
const itemActionOptions = [
  { title: 'Thêm nhóm giá', value: 'add_group', icon: 'mdi-tag-plus-outline' },
  { title: 'Thêm giá MPN', value: 'add_override', icon: 'mdi-cash-plus' },
];
const pinnedItems = ref([]);
const aiSuggesting = ref(false);
const vcbRateLoading = ref(false);
const vcbRateError = ref('');
const vcbRateDate = ref('');
const priceBookDetail = ref({
  book: null,
  groups: [],
  overrides: [],
  pad_rates: [],
});
const dialogGroup = ref(false);
const dialogOverride = ref(false);
const groupInitial = ref({});
const overrideInitial = ref({});
const savingGroup = ref(false);
const savingOverride = ref(false);
const sourceItem = ref(null);

const statuses = ['Nháp', 'Chấp nhận'];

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
function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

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
const pcbaPerBoard = computed(() => pcbaTotal.value / boardQty.value);
const unitPricePerBoard = computed(
  () => componentPriceTotalVnd.value + pcbCost.value + pcbaPerBoard.value
);

const isPadMode = computed(
  () => String(quote.value?.pricing_mode || '') === 'per_pad'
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
const existingGroupCodes = computed(() =>
  (priceBookDetail.value.groups || []).map((group) => group.group_code)
);
const filteredItems = computed(() => {
  const keyword = itemSearch.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (
      itemFilter.value === 'review' &&
      !item.needs_review &&
      !pinnedItems.value.includes(item)
    ) {
      return false;
    }
    if (itemFilter.value === 'no_price' && !hasNoPrice(item)) return false;
    if (itemFilter.value === 'dnp' && Number(item.dnp) !== 1) return false;
    if (!keyword) return true;
    return [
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
function hasNoPrice(item) {
  if (Number(item.dnp) === 1) return false;
  return Number(item.unit_price) <= 0 || Number(item.line_total) <= 0;
}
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
    case 'fixed':
      base = Math.round(price);
      break;
    default:
      base = Math.round(qty * price);
      break;
  }
  return base;
}

function recomputeLine(item) {
  applyPadRate(item);
  item.line_total = computeLineTotal(item);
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
  recomputeLine(item);
  persistQuoteItems();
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
  persistQuoteItems();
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
    if (item.process_code === 'PICK') item.warnings.push('PICK_MANUAL');
    persistQuoteItems();
    return;
  }
  item.is_manual = 1;
  item.match_method = 'manual';
  item.needs_review = !Number(item.pad_count) ? 1 : 0;
  item.warnings = (item.warnings || []).filter(
    (warning) => warning !== 'PICK_MANUAL'
  );
  recomputeLine(item);
  persistQuoteItems();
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
    if (!updated) {
      errorMessage.value =
        'AI không xác định được pad/quy trình cho các dòng đã chọn.';
      snackbarFailed.value = true;
      return;
    }
    await persistQuoteItems();
    message.value = `AI đã điền ${updated} dòng`;
    snackbarSuccess.value = true;
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'AI tìm pad/quy trình thất bại';
    snackbarFailed.value = true;
  } finally {
    aiSuggesting.value = false;
  }
}

function selectRow(item) {
  if (pinnedItems.value.length && !pinnedItems.value.includes(item)) {
    pinnedItems.value = [];
  }
}

function onItemFilterChange(value) {
  pinnedItems.value = [];
  itemFilter.value = value || 'all';
}

function onItemActionChange(value) {
  if (value === 'add_group') openGroupDialog();
  else if (value === 'add_override') openOverrideDialog();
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
  persistQuoteItems();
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
  persistQuoteItems();
}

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
  if (!quote.value?.price_book_id) return;
  savingGroup.value = true;
  try {
    await axios.post(
      `${Url}/Quotation/PriceBook/${quote.value.price_book_id}/Group`,
      { ...payload, created_by: localStorage.getItem('Username') || '' }
    );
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
  if (!quote.value?.price_book_id) return;
  savingOverride.value = true;
  try {
    await axios.post(
      `${Url}/Quotation/PriceBook/${quote.value.price_book_id}/Override`,
      { ...payload, created_by: localStorage.getItem('Username') || '' }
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

async function loadPriceBook() {
  if (!quote.value?.price_book_id) return;
  try {
    const { data } = await axios.get(
      `${Url}/Quotation/PriceBook/${quote.value.price_book_id}`
    );
    priceBookDetail.value = {
      book: data.book,
      groups: Array.isArray(data.groups) ? data.groups : [],
      overrides: Array.isArray(data.overrides) ? data.overrides : [],
      pad_rates: Array.isArray(data.pad_rates) ? data.pad_rates : [],
    };
  } catch (error) {
    console.error(error);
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
    if (!(rate > 0)) throw new Error('Tỷ giá Vietcombank không hợp lệ');
    if (quote.value) quote.value.nre_exchange_rate = rate;
    vcbRateDate.value = data?.date || '';
    await persistQuoteInfo();
  } catch (error) {
    vcbRateError.value = error.response?.data?.error || 'Không lấy được tỷ giá';
  } finally {
    vcbRateLoading.value = false;
  }
}

async function persistQuoteItems() {
  if (!quote.value) return;
  try {
    await axios.put(`${Url}/Quotation/Quotes/${id}`, {
      ...quote.value,
      items: items.value,
      cost_lines: costLines.value,
      created_by: localStorage.getItem('Username') || '',
    });
    await loadQuote();
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không lưu được thay đổi';
    snackbarFailed.value = true;
  }
}

async function persistQuoteInfo() {
  await persistQuoteItems();
}

async function onBoardQtyChange() {
  await persistQuoteInfo();
  if (boardQtyRefetchTimer) window.clearTimeout(boardQtyRefetchTimer);
  boardQtyRefetchTimer = window.setTimeout(async () => {
    await componentPricePanelRef.value?.refreshForBoardQty(false);
  }, 400);
}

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

const gerberAttachment = computed(() => attachments.value?.[0] || null);

function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

async function downloadAttachment(attachment) {
  if (!attachment?.id || archiveDownloading.value) return;
  archiveDownloading.value = true;
  try {
    const response = await axios.get(
      `${Url}/Quotation/Quotes/${id}/Attachments/${attachment.id}/download`,
      { responseType: 'blob' }
    );
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.file_name || 'gerber.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    errorMessage.value =
      error.response?.data?.error || 'Không tải được file lưu trữ';
    snackbarFailed.value = true;
  } finally {
    archiveDownloading.value = false;
  }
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
      if (
        ['exchange_rate_update', 'price_adjust_update'].includes(log.action)
      ) {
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
  costLines.value[0].amount = round2(Math.max(0, Number(amount) || 0));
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
    attachments.value = data.attachments || [];
    audit.value = data.audit || [];
    componentPriceTotalVnd.value = Number(data.component_price_total_vnd) || 0;
    newStatus.value = data.quote?.status || 'Nháp';
    if (quote.value.price_book_id !== priceBookDetail.value.book?.id) {
      await loadPriceBook();
    }
  } catch (error) {
    console.error(error);
    errorMessage.value = 'Không tải được báo giá';
    snackbarFailed.value = true;
  }
}

async function updateStatus() {
  if (!canChangeStatus.value) return;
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

async function loadConnectionStatus() {
  const tasks = [
    axios
      .get(`${Url}/DigiKey/OAuth/Status`)
      .then(({ data }) => {
        digikeyStatus.value = data;
      })
      .catch((error) => {
        digikeyStatus.value = { configured: false, connected: false };
        connectionError.value =
          error.response?.data?.error || 'Không tải được trạng thái DigiKey';
      }),
    axios
      .get(`${Url}/Settings/Mouser`)
      .then(({ data }) => {
        mouserStatus.value = data;
      })
      .catch((error) => {
        mouserStatus.value = { configured: false };
        connectionError.value =
          error.response?.data?.error || 'Không tải được trạng thái Mouser';
      }),
  ];
  if (isAdmin.value) {
    tasks.push(
      axios
        .get(`${Url}/Settings/AI`)
        .then(({ data }) => {
          aiStatus.value = data;
        })
        .catch(() => {
          aiStatus.value = { enabled: false, has_api_key: false };
        })
    );
  }
  await Promise.allSettled(tasks);
}

async function openConnectionDialog() {
  connectionMessage.value = '';
  connectionError.value = '';
  dialogConnection.value = true;
  await loadConnectionStatus();
}

async function connectDigikey() {
  if (digikeyLoading.value) return;
  digikeyLoading.value = true;
  connectionMessage.value = '';
  connectionError.value = '';
  try {
    const { data } = await axios.get(`${Url}/DigiKey/OAuth/Start`, {
      params: { return_to: `/Bao-gia/${id}` },
    });
    if (!data?.url) throw new Error('DigiKey không trả URL kết nối.');
    window.location.href = data.url;
  } catch (error) {
    connectionError.value =
      error.response?.data?.error || error.message || 'Kết nối thất bại';
    digikeyLoading.value = false;
  }
}

async function disconnectDigikey() {
  if (digikeyLoading.value) return;
  digikeyLoading.value = true;
  connectionMessage.value = '';
  connectionError.value = '';
  try {
    await axios.post(`${Url}/DigiKey/OAuth/Disconnect`);
    connectionMessage.value = 'Đã ngắt kết nối DigiKey.';
    await loadConnectionStatus();
  } catch (error) {
    connectionError.value =
      error.response?.data?.error || 'Ngắt kết nối thất bại';
  } finally {
    digikeyLoading.value = false;
  }
}

async function testMouserConnection() {
  if (mouserTesting.value) return;
  mouserTesting.value = true;
  connectionMessage.value = '';
  connectionError.value = '';
  try {
    const { data } = await axios.post(`${Url}/Settings/Mouser/Test`);
    connectionMessage.value = data.message || 'Kết nối Mouser thành công.';
  } catch (error) {
    connectionError.value =
      error.response?.data?.message ||
      error.response?.data?.error ||
      'Không kiểm tra được kết nối Mouser';
  } finally {
    mouserTesting.value = false;
  }
}

async function testAiConnection() {
  if (aiTesting.value) return;
  aiTesting.value = true;
  connectionMessage.value = '';
  connectionError.value = '';
  try {
    const { data } = await axios.post(`${Url}/Settings/AI/Test`);
    connectionMessage.value = data.message || 'Kết nối AI thành công.';
  } catch (error) {
    connectionError.value =
      error.response?.data?.message ||
      error.response?.data?.error ||
      'Không kiểm tra được kết nối AI';
  } finally {
    aiTesting.value = false;
  }
}

async function handleDigikeyQuery() {
  const result = String(route.query.digikey || '');
  if (!result) return false;
  const connectMessage = String(route.query.message || '');
  const query = { ...route.query };
  delete query.digikey;
  delete query.message;
  router.replace({ path: route.path, query });
  dialogConnection.value = true;
  await loadConnectionStatus();
  if (result === 'connected') {
    connectionMessage.value = 'Kết nối DigiKey thành công.';
  } else {
    connectionError.value = connectMessage || 'Kết nối DigiKey thất bại.';
  }
  return true;
}

onMounted(async () => {
  await loadQuote();
  await loadPriceBook();
  await handleDigikeyQuery();
});

onUnmounted(() => {
  if (boardQtyRefetchTimer) window.clearTimeout(boardQtyRefetchTimer);
});
</script>

<style scoped>
.pad-input {
  max-width: 68px;
  margin: 0 auto;
}

.cell-ellipsis {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quotation-table-wrap {
  overflow: hidden;
}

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
