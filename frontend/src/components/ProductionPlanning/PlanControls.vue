<template>
  <div class="plan-controls">
    <div class="d-flex flex-wrap align-center ga-2 mb-2">
      <v-icon color="primary" icon="mdi-tune-variant" />
      <div class="text-subtitle-2 font-weight-bold">Thông số mô phỏng</div>
      <v-chip
        size="small"
        variant="tonal"
        :color="modelValue.basis_mode === 'ACTUAL' ? 'warning' : 'primary'"
      >
        {{ modelValue.basis_mode === 'ACTUAL' ? 'Thực tế' : 'Định mức' }}
      </v-chip>
      <v-spacer />
      <v-chip
        size="small"
        variant="tonal"
        color="primary"
        prepend-icon="mdi-clock-check-outline"
      >
        Net {{ formatDuration(netAvailableSeconds) }}
      </v-chip>
    </div>

    <div class="control-grid">
      <div class="control-item">
        <v-text-field
          :model-value="modelValue.target_quantity"
          label="Target kỳ này"
          type="number"
          min="1"
          step="1"
          density="compact"
          variant="outlined"
          hide-details
          suffix="pcs"
          prepend-inner-icon="mdi-target"
          @update:model-value="setTarget"
        />
      </div>

      <div class="control-item control-item--hours">
        <div class="control-label">Thời gian khả dụng</div>
        <v-btn-toggle
          :model-value="hours"
          mandatory
          divided
          density="compact"
          color="primary"
          class="w-100 hours-toggle"
          aria-label="Thời gian khả dụng"
          @update:model-value="setHours"
        >
          <v-btn
            v-for="option in HOUR_OPTIONS"
            :key="option"
            :value="option"
            class="flex-grow-1 text-caption"
          >
            {{ option }}h
          </v-btn>
        </v-btn-toggle>
      </div>

      <div class="control-item">
        <v-text-field
          :model-value="lossPercent"
          label="Tổn thất"
          type="number"
          min="0"
          max="100"
          step="0.5"
          density="compact"
          variant="outlined"
          hide-details
          suffix="%"
          prepend-inner-icon="mdi-timer-sand"
          @update:model-value="setLossPercent"
        />
      </div>

      <div class="control-item">
        <v-text-field
          :model-value="modelValue.efficiency_percent"
          label="Hiệu suất"
          type="number"
          min="1"
          max="100"
          step="1"
          density="compact"
          variant="outlined"
          hide-details
          suffix="%"
          prepend-inner-icon="mdi-speedometer"
          @update:model-value="setEfficiency"
        />
      </div>

      <div class="control-item control-item--basis">
        <div class="control-label">Cơ sở tính</div>
        <v-btn-toggle
          :model-value="modelValue.basis_mode"
          mandatory
          divided
          density="compact"
          color="primary"
          class="w-100 basis-toggle"
          aria-label="Cơ sở tính"
          @update:model-value="setBasis"
        >
          <v-btn value="STANDARD" class="flex-grow-1 text-caption">
            Định mức
          </v-btn>
          <v-btn value="ACTUAL" class="flex-grow-1 text-caption">
            Thực tế
          </v-btn>
        </v-btn-toggle>
      </div>

      <div class="control-item control-item--layers">
        <div class="control-label">Số liệu theo mặt</div>
        <v-row dense>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              :model-value="topComponentCount"
              label="TOP · linh kiện"
              type="number"
              min="0"
              step="1"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-chip"
              @update:model-value="setTopComponentCount"
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              :model-value="topPadCount"
              label="TOP · pad"
              type="number"
              min="0"
              step="1"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-dots-grid"
              @update:model-value="setTopPadCount"
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              :model-value="bottomComponentCount"
              label="BOTTOM · linh kiện"
              type="number"
              min="0"
              step="1"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-chip"
              @update:model-value="setBottomComponentCount"
            />
          </v-col>
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              :model-value="bottomPadCount"
              label="BOTTOM · pad"
              type="number"
              min="0"
              step="1"
              density="compact"
              variant="outlined"
              hide-details
              prepend-inner-icon="mdi-dots-grid"
              @update:model-value="setBottomPadCount"
            />
          </v-col>
        </v-row>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import {
  HOUR_OPTIONS,
  formatDuration,
  toNumber,
} from '@/utils/productionPlanning.js';

const props = defineProps({
  modelValue: { type: Object, required: true },
});

const emit = defineEmits(['update:modelValue']);

const hours = computed(() => {
  const gross = Math.max(0, toNumber(props.modelValue.gross_available_seconds));
  return gross > 0 ? Math.round((gross / 3600) * 100) / 100 : 1;
});

const lossPercent = computed(() => {
  const gross = Math.max(0, toNumber(props.modelValue.gross_available_seconds));
  const loss = Math.max(0, toNumber(props.modelValue.break_seconds));
  return gross > 0 ? Math.round((loss / gross) * 10000) / 100 : 0;
});

const netAvailableSeconds = computed(() =>
  Math.max(
    0,
    toNumber(props.modelValue.gross_available_seconds) -
      toNumber(props.modelValue.break_seconds) -
      toNumber(props.modelValue.planned_nonproduction_seconds)
  )
);

const topComponentCount = computed(() =>
  Math.max(0, toNumber(props.modelValue.top_component_count ?? props.modelValue.component_count, 0)),
);
const topPadCount = computed(() =>
  Math.max(0, toNumber(props.modelValue.top_pad_count ?? props.modelValue.pad_count, 0)),
);
const bottomComponentCount = computed(() =>
  Math.max(0, toNumber(props.modelValue.bottom_component_count ?? props.modelValue.component_count, 0)),
);
const bottomPadCount = computed(() =>
  Math.max(0, toNumber(props.modelValue.bottom_pad_count ?? props.modelValue.pad_count, 0)),
);

function update(patch) {
  emit('update:modelValue', { ...props.modelValue, ...patch });
}

function setTarget(value) {
  update({ target_quantity: Math.max(0, toNumber(value)) });
}

function setTopComponentCount(value) {
  update({ top_component_count: Math.max(0, toNumber(value)) });
}

function setTopPadCount(value) {
  update({ top_pad_count: Math.max(0, toNumber(value)) });
}

function setBottomComponentCount(value) {
  update({ bottom_component_count: Math.max(0, toNumber(value)) });
}

function setBottomPadCount(value) {
  update({ bottom_pad_count: Math.max(0, toNumber(value)) });
}

function setHours(value) {
  const nextHours = Math.max(0, toNumber(value, 1));
  const gross = nextHours * 3600;
  const nextLoss = gross * (lossPercent.value / 100);
  update({
    gross_available_seconds: gross,
    break_seconds: nextLoss,
  });
}

function setLossPercent(value) {
  const gross = Math.max(0, toNumber(props.modelValue.gross_available_seconds));
  const nextLoss = gross * (Math.max(0, toNumber(value)) / 100);
  update({ break_seconds: nextLoss });
}

function setEfficiency(value) {
  update({ efficiency_percent: Math.max(1, toNumber(value, 100)) });
}

function setBasis(value) {
  if (!value) return;
  update({ basis_mode: value });
}
</script>

<style scoped>
.plan-controls {
  width: 100%;
}

.control-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  align-items: end;
}

.control-item {
  min-width: 0;
}

.control-item--layers {
  grid-column: 1 / -1;
}

.control-label {
  margin-bottom: 4px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 0.75rem;
  line-height: 1.2;
}

.hours-toggle :deep(.v-btn),
.basis-toggle :deep(.v-btn) {
  min-width: 0;
  min-height: 40px;
  padding-inline: 8px;
}

@media (max-width: 959px) {
  .control-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .control-item--hours,
  .control-item--basis,
  .control-item--layers {
    grid-column: span 2;
  }
}

@media (max-width: 599px) {
  .control-grid {
    grid-template-columns: 1fr;
  }

  .control-item--hours,
  .control-item--basis,
  .control-item--layers {
    grid-column: auto;
  }
}
</style>
