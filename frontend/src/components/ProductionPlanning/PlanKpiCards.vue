<template>
  <v-row dense>
    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Tổng đơn hàng"
        :value="formatNumber(plan.order_quantity, 0)"
        icon="mdi-cart-outline"
        color="primary"
        :subtitle="
          calculation.days_to_complete
            ? `Hoàn thành ~${formatNumber(calculation.days_to_complete, 0)} ngày`
            : 'Chưa có đơn hàng'
        "
      />
    </v-col>

    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Target kỳ này"
        :value="formatNumber(plan.target_quantity, 0)"
        icon="mdi-target"
        color="info"
        subtitle="Sản lượng cần đạt"
      />
    </v-col>

    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Thời gian khả dụng"
        :value="`${formatNumber(calculation.net_available_seconds / 3600, 2)}h`"
        icon="mdi-clock-outline"
        color="deep-purple"
        :subtitle="`Gross ${formatNumber(plan.gross_available_seconds / 3600, 2)}h`"
      />
    </v-col>

    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Cycle time"
        :value="`${formatNumber(calculation.effective_takt_seconds, 1)}s`"
        icon="mdi-pulse"
        color="teal"
        :subtitle="`Takt ${formatNumber(calculation.takt_time_seconds, 1)}s`"
      />
    </v-col>

    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Nhân lực"
        :value="manpowerValue"
        icon="mdi-account-group-outline"
        :color="shortageManpower > 0 ? 'warning' : 'success'"
        :subtitle="manpowerSubtitle"
      />
    </v-col>

    <v-col
      cols="6"
      md="4"
      lg="2"
    >
      <CardStatistic
        title="Kết quả"
        :value="FEASIBILITY_LABEL[feasibilityStatus]"
        icon="mdi-check-decagram-outline"
        :color="FEASIBILITY_COLOR[feasibilityStatus]"
        :subtitle="bottleneckLabel"
      />
    </v-col>
  </v-row>
</template>

<script setup>
import { computed } from "vue";
import CardStatistic from "@/components/Card-Statistic.vue";
import {
  FEASIBILITY_COLOR,
  FEASIBILITY_LABEL,
  calculateActualStaffingKpi,
  formatNumber,
  toNumber,
} from "@/utils/productionPlanning.js";

const props = defineProps({
  plan: { type: Object, required: true },
  calculation: { type: Object, required: true },
  manpowerShortage: { type: Number, default: null },
  aiStaffing: { type: Object, default: null },
});

const aiKpi = computed(() => {
  if (!props.aiStaffing) return null;
  const rows = Array.isArray(props.aiStaffing.processes)
    ? props.aiStaffing.processes
    : [];
  if (
    !rows.length ||
    rows.length !== (props.calculation.processes || []).length
  ) {
    return null;
  }
  return calculateActualStaffingKpi({
    plan: props.plan,
    processes: props.calculation.processes,
  });
});

const aiManpowerTotals = computed(() => {
  if (!props.aiStaffing) return null;
  const rows = Array.isArray(props.aiStaffing.processes)
    ? props.aiStaffing.processes
    : [];
  if (!rows.length) return null;
  const totalProposed = rows.reduce(
    (sum, row) => sum + Math.trunc(toNumber(row.proposed_staff, 0)),
    0,
  );
  const totalRequired = rows.reduce(
    (sum, row) => sum + Math.trunc(toNumber(row.required_staff, 0)),
    0,
  );
  return {
    totalProposed,
    totalRequired,
    shortage: Math.max(0, totalRequired - totalProposed),
  };
});

const shortageManpower = computed(() => {
  if (aiManpowerTotals.value) return aiManpowerTotals.value.shortage;
  return props.manpowerShortage === null
    ? props.calculation.shortage_manpower
    : props.manpowerShortage;
});

const manpowerValue = computed(() => {
  if (aiManpowerTotals.value) {
    return `${aiManpowerTotals.value.totalProposed}/${aiManpowerTotals.value.totalRequired}`;
  }
  return `${props.calculation.total_allocated_manpower}/${props.calculation.total_required_manpower}`;
});

const manpowerSubtitle = computed(() => {
  if (aiManpowerTotals.value) {
    return shortageManpower.value > 0
      ? `Thiếu ${shortageManpower.value} người theo đề xuất AI`
      : "Đủ nhân lực theo đề xuất AI";
  }
  return shortageManpower.value > 0
    ? `Thiếu ${shortageManpower.value} người`
    : "Đủ nhân lực theo tính toán";
});

const feasibilityStatus = computed(
  () => aiKpi.value?.feasibility_status || props.calculation.feasibility_status,
);

const bottleneckLabel = computed(() => {
  const bottleneck = aiKpi.value?.bottleneck || props.calculation.bottleneck;
  if (!bottleneck) return "Chưa xác định điểm nghẽn";
  return `Cổ chai: ${bottleneck.station_name || bottleneck.process_name}`;
});
</script>
