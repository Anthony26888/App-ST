<template>
  <div class="d-flex flex-wrap align-start justify-space-between ga-3 mb-4">
    <div class="min-width-0">
      <div class="d-flex flex-wrap align-center ga-2">
        <div class="text-h5 font-weight-bold">
          {{ plan.customer_name }} - {{ orderLabel || 'Kế hoạch mới' }}
        </div>
        <v-chip
          size="small"
          variant="tonal"
          :color="PLAN_STATUS_COLOR[plan.status] || 'grey'"
        >
          {{ PLAN_STATUS_LABEL[plan.status] || plan.status || 'Nháp' }}
        </v-chip>
        <v-chip
          v-if="plan.shift_name"
          size="small"
          color="info"
          variant="tonal"
          prepend-icon="mdi-clock-outline"
        >
          {{ plan.shift_name }}
        </v-chip>
        <v-chip
          v-if="plan.is_demo"
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-flask-outline"
        >
          Demo
        </v-chip>
      </div>
      <div class="text-body-2 text-medium-emphasis mt-1">
        <span v-if="plan.plan_code" class="font-weight-medium">
          {{ plan.plan_code }}
        </span>
        <!-- <span v-if="plan.plan_code && orderLabel"> · </span>
        <span>{{ orderLabel || 'Chưa nhập đơn hàng' }}</span>
        <span v-if="periodLabel"> · {{ periodLabel }}</span> -->
        <span> · Không lập lịch theo từng giờ</span>
      </div>
    </div>

    <div class="d-flex flex-wrap ga-2">
      <v-btn
        variant="outlined"
        prepend-icon="mdi-cog-outline"
        class="text-caption"
        @click="$emit('settings')"
      >
        Cài đặt
      </v-btn>
      <!-- <v-btn
        variant="outlined"
        prepend-icon="mdi-refresh"
        class="text-caption"
        @click="$emit('reset')"
      >
        Mô phỏng lại
      </v-btn> -->
      <v-btn
        variant="outlined"
        prepend-icon="mdi-content-save-outline"
        class="text-caption"
        :loading="saving"
        :disabled="locked"
        @click="$emit('save')"
      >
        Lưu nháp
      </v-btn>
      <!-- <v-btn
        color="primary"
        prepend-icon="mdi-send-outline"
        class="text-caption"
        :disabled="locked"
        @click="$emit('submit')"
      >
        Gửi duyệt
      </v-btn> -->
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import {
  PLAN_STATUS_COLOR,
  PLAN_STATUS_LABEL,
} from '@/utils/productionPlanning.js';

const props = defineProps({
  plan: { type: Object, required: true },
  saving: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
});

defineEmits(['reset', 'save', 'submit', 'settings']);

const orderLabel = computed(
  () =>
    props.plan.order_name ||
    props.plan.product_name ||
    props.plan.order_code ||
    ''
);

const periodLabel = computed(() => {
  if (!props.plan.production_date) return '';
  const type = String(props.plan.period_type || 'DAY').toUpperCase();
  return `${type === 'SHIFT' ? 'Ca' : 'Ngày'} ${formatDate(
    props.plan.production_date
  )}`;
});

function formatDate(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return text;
  return `${match[3]}/${match[2]}/${match[1]}`;
}
</script>

<style scoped>
.min-width-0 {
  min-width: 0;
}
</style>
