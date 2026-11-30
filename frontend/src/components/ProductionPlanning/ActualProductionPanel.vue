<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-clipboard-text-clock-outline" />
        <div class="text-subtitle-1 font-weight-bold">
          Số liệu thực tế & thời gian dừng
        </div>
        <v-chip size="small" variant="tonal" color="primary">
          {{ actuals.length }} bản ghi
        </v-chip>
        <v-chip size="small" variant="tonal" color="warning">
          {{ downtimes.length }} lần dừng
        </v-chip>
        <v-spacer />
        <v-btn
          size="small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-clipboard-plus-outline"
          :disabled="locked"
          @click="openActualDialog"
        >
          Ghi nhận thực tế
        </v-btn>
        <v-btn
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-timer-off-outline"
          :disabled="locked"
          @click="openDowntimeDialog"
        >
          Ghi nhận dừng
        </v-btn>
      </div>

      <v-row dense>
        <v-col cols="12" lg="6">
          <div class="text-subtitle-2 font-weight-bold mb-2">
            Sản lượng thực tế
          </div>
          <div class="table-wrap">
            <v-table density="compact">
              <thead>
                <tr>
                  <th class="text-left">Trạm</th>
                  <th class="text-right">Hoàn thành</th>
                  <th class="text-right">Lỗi</th>
                  <th class="text-right">s/pcs</th>
                  <th class="text-left">TG</th>
                  <th class="text-right"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in actuals" :key="row.id">
                  <td class="text-left">
                    <div class="font-weight-medium">
                      {{ row.station_name || "—" }}
                    </div>
                    <div class="text-caption text-medium-emphasis">
                      {{ row.process_name || "" }}
                    </div>
                  </td>
                  <td class="text-right">
                    {{ formatNumber(row.quantity_completed, 0) }}
                  </td>
                  <td class="text-right">
                    {{ formatNumber(row.defect_quantity, 0) }}
                  </td>
                  <td class="text-right">
                    {{ formatNumber(row.processing_seconds, 0) }}s
                  </td>
                  <td class="text-left text-caption text-medium-emphasis">
                    {{ formatDateTime(row.recorded_at) }}
                  </td>
                  <td class="text-right">
                    <v-btn
                      size="x-small"
                      variant="text"
                      color="error"
                      icon="mdi-delete-outline"
                      :disabled="locked"
                      @click="emit('delete-actual', row)"
                    />
                  </td>
                </tr>
                <tr v-if="!actuals.length">
                  <td colspan="6" class="text-center py-4 text-medium-emphasis">
                    Chưa ghi nhận số liệu thực tế
                  </td>
                </tr>
              </tbody>
            </v-table>
          </div>

          <div v-if="actualSummary.length" class="mt-3">
            <div class="text-subtitle-2 font-weight-bold mb-1">
              Tổng hợp theo trạm
            </div>
            <div
              v-for="row in actualSummary"
              :key="row.plan_station_id"
              class="d-flex flex-wrap align-center ga-2 text-caption py-1"
            >
              <span class="font-weight-medium">
                {{ row.station_name || "—" }}
              </span>
              <span class="text-medium-emphasis">
                {{ formatNumber(row.quantity_completed, 0) }} pcs ·
                lỗi {{ formatNumber(row.defect_rate, 1) }}% ·
                {{ formatNumber(row.seconds_per_piece, 1) }}s/pcs
              </span>
            </div>
          </div>
        </v-col>

        <v-col cols="12" lg="6">
          <div class="text-subtitle-2 font-weight-bold mb-2">
            Thời gian dừng máy
          </div>
          <div class="table-wrap">
            <v-table density="compact">
              <thead>
                <tr>
                  <th class="text-left">Trạm</th>
                  <th class="text-left">Lý do</th>
                  <th class="text-right">Thời gian</th>
                  <th class="text-right">SP ảnh hưởng</th>
                  <th class="text-right"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in downtimes" :key="row.id">
                  <td class="text-left">{{ row.station_name || "—" }}</td>
                  <td class="text-left">
                    {{ DOWNTIME_REASON_LABEL[row.reason_code] || row.reason_code }}
                  </td>
                  <td class="text-right">
                    {{ formatNumber(row.duration_seconds, 0) }}s
                  </td>
                  <td class="text-right">
                    {{ formatNumber(row.quantity_affected, 0) }}
                  </td>
                  <td class="text-right">
                    <v-btn
                      size="x-small"
                      variant="text"
                      color="error"
                      icon="mdi-delete-outline"
                      :disabled="locked"
                      @click="emit('delete-downtime', row)"
                    />
                  </td>
                </tr>
                <tr v-if="!downtimes.length">
                  <td colspan="5" class="text-center py-4 text-medium-emphasis">
                    Chưa ghi nhận thời gian dừng
                  </td>
                </tr>
              </tbody>
            </v-table>
          </div>

          <div v-if="downtimeSummary.length" class="mt-3">
            <div class="text-subtitle-2 font-weight-bold mb-1">
              Tổng hợp theo lý do
            </div>
            <div
              v-for="row in downtimeSummary"
              :key="row.reason_code"
              class="d-flex flex-wrap align-center ga-2 text-caption py-1"
            >
              <span class="font-weight-medium">
                {{ DOWNTIME_REASON_LABEL[row.reason_code] || row.reason_code }}
              </span>
              <span class="text-medium-emphasis">
                {{ formatNumber(row.duration_seconds, 0) }}s ·
                {{ row.events }} lần
              </span>
            </div>
          </div>
        </v-col>
      </v-row>
    </v-card-text>

    <v-dialog v-model="actualDialog" max-width="560">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Ghi nhận sản lượng thực tế
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12">
              <v-select
                v-model="actualForm.plan_station_id"
                :items="stationOptions"
                item-title="title"
                item-value="value"
                label="Trạm sản xuất"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="actualForm.quantity_completed"
                label="Số lượng hoàn thành"
                type="number"
                min="1"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="actualForm.defect_quantity"
                label="Số lượng lỗi"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="actualForm.processing_seconds"
                label="TG gia công"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="actualForm.setup_seconds"
                label="TG chuẩn bị"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="actualForm.downtime_seconds"
                label="TG dừng"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="actualForm.employee_id"
                label="Mã nhân viên"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-text-field
                v-model="actualForm.notes"
                label="Ghi chú"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="actualDialog = false">Huỷ</v-btn>
          <v-btn
            color="primary"
            :loading="submitting"
            @click="submitActual"
          >
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="downtimeDialog" max-width="520">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          Ghi nhận thời gian dừng
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12">
              <v-select
                v-model="downtimeForm.plan_station_id"
                :items="stationOptions"
                item-title="title"
                item-value="value"
                label="Trạm sản xuất"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="downtimeForm.reason_code"
                :items="reasonOptions"
                item-title="label"
                item-value="value"
                label="Lý do dừng"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="downtimeForm.duration_seconds"
                label="Thời gian dừng"
                type="number"
                min="1"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="downtimeForm.quantity_affected"
                label="Sản phẩm ảnh hưởng"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
              />
            </v-col>
            <v-col cols="12">
              <v-text-field
                v-model="downtimeForm.notes"
                label="Ghi chú"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="downtimeDialog = false">Huỷ</v-btn>
          <v-btn
            color="warning"
            :loading="submitting"
            @click="submitDowntime"
          >
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup>
import { computed, reactive, ref } from "vue";
import {
  DOWNTIME_REASON_LABEL,
  formatNumber,
} from "@/utils/productionPlanning.js";

const props = defineProps({
  stations: { type: Array, default: () => [] },
  actuals: { type: Array, default: () => [] },
  actualSummary: { type: Array, default: () => [] },
  downtimes: { type: Array, default: () => [] },
  downtimeSummary: { type: Array, default: () => [] },
  locked: { type: Boolean, default: false },
  submitting: { type: Boolean, default: false },
});

const emit = defineEmits([
  "add-actual",
  "delete-actual",
  "add-downtime",
  "delete-downtime",
]);

const actualDialog = ref(false);
const downtimeDialog = ref(false);

const actualForm = reactive({
  plan_station_id: null,
  quantity_completed: 0,
  defect_quantity: 0,
  processing_seconds: 0,
  setup_seconds: 0,
  downtime_seconds: 0,
  employee_id: "",
  notes: "",
});

const downtimeForm = reactive({
  plan_station_id: null,
  reason_code: "MAY_HONG",
  duration_seconds: 0,
  quantity_affected: 0,
  notes: "",
});

const stationOptions = computed(() =>
  props.stations.map((station) => ({
    value: station.plan_station_id,
    title: `${station.station_name}${
      station.process_name ? ` · ${station.process_name}` : ""
    }`,
  })),
);

const reasonOptions = Object.entries(DOWNTIME_REASON_LABEL).map(
  ([value, label]) => ({ value, label }),
);

function openActualDialog() {
  actualForm.plan_station_id = stationOptions.value[0]?.value ?? null;
  actualForm.quantity_completed = 0;
  actualForm.defect_quantity = 0;
  actualForm.processing_seconds = 0;
  actualForm.setup_seconds = 0;
  actualForm.downtime_seconds = 0;
  actualForm.employee_id = "";
  actualForm.notes = "";
  actualDialog.value = true;
}

function openDowntimeDialog() {
  downtimeForm.plan_station_id = stationOptions.value[0]?.value ?? null;
  downtimeForm.reason_code = "MAY_HONG";
  downtimeForm.duration_seconds = 0;
  downtimeForm.quantity_affected = 0;
  downtimeForm.notes = "";
  downtimeDialog.value = true;
}

function submitActual() {
  emit("add-actual", { ...actualForm });
  actualDialog.value = false;
}

function submitDowntime() {
  emit("add-downtime", { ...downtimeForm });
  downtimeDialog.value = false;
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN");
}
</script>

<style scoped>
.table-wrap {
  overflow-x: auto;
}
</style>
