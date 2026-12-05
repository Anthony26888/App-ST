<template>
  <v-dialog v-model="dialog" max-width="460" persistent>
    <v-card>
      <v-card-title class="text-subtitle-1 font-weight-bold">
        Nhập thời gian thực tế
      </v-card-title>
      <v-card-text>
        <div class="text-body-2 font-weight-medium">
          {{ processName }}
        </div>
        <div class="text-caption text-medium-emphasis mb-3">
          {{ departmentName }}
          <template v-if="stationName"> · {{ stationName }}</template>
        </div>

        <v-alert
          v-if="existingMetrics?.hasActual"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-3"
        >
          Đã có {{ existingMetrics.records || 0 }} lần đo ·
          {{ formatNumber(existingMetrics.actual_seconds, 1) }}s/pcs<span
            v-if="isBoth && (existingMetrics.actual_top_seconds || existingMetrics.actual_bottom_seconds)"
          >
            · TOP {{ formatNumber(existingMetrics.actual_top_seconds, 1) }}s ·
            BOTTOM {{ formatNumber(existingMetrics.actual_bottom_seconds, 1) }}s</span
          >. Lần lưu này ghi thêm một lần đo.
        </v-alert>

        <template v-if="isBoth">
          <v-text-field
            v-model.number="form.actual_top_seconds"
            label="Thời gian thực tế TOP"
            type="number"
            min="0.1"
            step="0.1"
            density="comfortable"
            variant="outlined"
            suffix="giây/pcs"
            autofocus
            :error-messages="displayedTopValidation ? [displayedTopValidation] : []"
            @keyup.enter="submit"
          />
          <v-text-field
            v-model.number="form.actual_bottom_seconds"
            label="Thời gian thực tế BOTTOM"
            type="number"
            min="0.1"
            step="0.1"
            density="comfortable"
            variant="outlined"
            suffix="giây/pcs"
            :error-messages="
              displayedBottomValidation ? [displayedBottomValidation] : []
            "
            @keyup.enter="submit"
          />
          <div class="text-caption text-medium-emphasis mb-2">
            Tổng 2 mặt: {{ formatNumber(topSeconds + bottomSeconds, 1) }} giây/pcs
          </div>
        </template>

        <v-text-field
          v-else
          v-model.number="form.actual_seconds"
          label="Thời gian thực tế"
          type="number"
          min="0.1"
          step="0.1"
          density="comfortable"
          variant="outlined"
          suffix="giây/pcs"
          autofocus
          :error-messages="displayedValidation ? [displayedValidation] : []"
          @keyup.enter="submit"
        />

        <div class="text-caption text-medium-emphasis">
          Thời gian đo được để hoàn thành 1 sản phẩm tốt.
        </div>
      </v-card-text>

      <v-card-actions>
        <v-spacer></v-spacer>
        <ButtonCancel @click="dialog = false" />
        <ButtonSave
          :loading="submitting"
          :disabled="!canSave || locked"
          @click="submit"
        />
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, reactive, watch } from 'vue';
import { formatNumber, toNumber } from '@/utils/productionPlanning.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  process: { type: Object, default: null },
  station: { type: Object, default: null },
  existingMetrics: { type: Object, default: null },
  submitting: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'save']);

const form = reactive({
  actual_seconds: null,
  actual_top_seconds: null,
  actual_bottom_seconds: null,
});

const dialog = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const processName = computed(() => props.process?.process_name || 'Công đoạn');
const departmentName = computed(
  () => props.process?.department_name || 'Chưa gán phòng ban'
);
const stationName = computed(() => props.station?.station_name || '');
const planStationId = computed(
  () =>
    props.station?.plan_station_id ??
    props.station?.source_plan_station_id ??
    null
);
const isBoth = computed(
  () => String(props.process?.layer_scope || '').toUpperCase() === 'BOTH'
);

const actualSeconds = computed(() =>
  Math.max(0, toNumber(form.actual_seconds, 0))
);
const topSeconds = computed(() =>
  Math.max(0, toNumber(form.actual_top_seconds, 0))
);
const bottomSeconds = computed(() =>
  Math.max(0, toNumber(form.actual_bottom_seconds, 0))
);

const validationMessage = computed(() => {
  if (!planStationId.value) return 'Công đoạn chưa có trạm để ghi nhận.';
  if (!isBoth.value && actualSeconds.value <= 0) {
    return 'Thời gian thực tế phải lớn hơn 0.';
  }
  if (isBoth.value && topSeconds.value <= 0) {
    return 'Thời gian thực tế TOP phải lớn hơn 0.';
  }
  if (isBoth.value && bottomSeconds.value <= 0) {
    return 'Thời gian thực tế BOTTOM phải lớn hơn 0.';
  }
  return '';
});

const canSave = computed(() => !validationMessage.value);

const displayedValidation = computed(() => {
  if (!planStationId.value) return validationMessage.value;
  if (form.actual_seconds === null || form.actual_seconds === '') return '';
  return validationMessage.value;
});

const displayedTopValidation = computed(() => {
  if (!planStationId.value) return validationMessage.value;
  if (form.actual_top_seconds === null || form.actual_top_seconds === '') {
    return '';
  }
  return validationMessage.value;
});

const displayedBottomValidation = computed(() => {
  if (!planStationId.value) return validationMessage.value;
  if (form.actual_bottom_seconds === null || form.actual_bottom_seconds === '') {
    return '';
  }
  return validationMessage.value;
});

function resetForm() {
  form.actual_seconds = null;
  form.actual_top_seconds = null;
  form.actual_bottom_seconds = null;
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) resetForm();
  }
);

watch(
  () => props.station,
  () => {
    if (props.modelValue) resetForm();
  }
);

function submit() {
  if (!canSave.value || props.locked || props.submitting) return;
  const payload = {
    plan_station_id: planStationId.value,
    quantity_completed: 1,
    defect_quantity: 0,
    setup_seconds: 0,
    downtime_seconds: 0,
    employee_id: '',
    notes: '',
  };
  if (isBoth.value) {
    payload.top_processing_seconds = topSeconds.value;
    payload.bottom_processing_seconds = bottomSeconds.value;
    payload.processing_seconds = topSeconds.value + bottomSeconds.value;
  } else {
    payload.processing_seconds = actualSeconds.value;
  }
  emit('save', payload);
}
</script>
