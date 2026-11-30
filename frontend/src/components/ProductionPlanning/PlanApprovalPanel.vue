<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-check-decagram-outline" />
        <div class="text-subtitle-1 font-weight-bold">Quy trình duyệt</div>
        <v-spacer />
        <span class="text-caption text-medium-emphasis">
          {{ statusLabel }}
        </span>
      </div>

      <v-alert
        v-if="status === 'PendingApproval'"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-3"
      >
        Kế hoạch đang chờ duyệt. Có thể mở lại chỉnh sửa nếu cần.
      </v-alert>

      <v-alert
        v-if="status === 'Rejected'"
        type="error"
        variant="tonal"
        density="compact"
        class="mb-3"
      >
        Kế hoạch đã bị từ chối{{ rejectComment ? `: ${rejectComment}` : "" }}.
      </v-alert>

      <div class="d-flex flex-wrap ga-2">
        <v-btn
          v-if="canApprove && status === 'PendingApproval'"
          color="success"
          variant="flat"
          prepend-icon="mdi-check-circle-outline"
          size="small"
          :loading="busy"
          @click="$emit('approve')"
        >
          Duyệt
        </v-btn>
        <v-btn
          v-if="canApprove && status === 'PendingApproval'"
          color="error"
          variant="tonal"
          prepend-icon="mdi-close-circle-outline"
          size="small"
          :disabled="busy"
          @click="$emit('reject')"
        >
          Từ chối
        </v-btn>
        <v-btn
          v-if="canApprove && status === 'Approved'"
          color="info"
          variant="flat"
          prepend-icon="mdi-play-circle-outline"
          size="small"
          :loading="busy"
          @click="$emit('start')"
        >
          Bắt đầu sản xuất
        </v-btn>
        <v-btn
          v-if="canApprove && status === 'Running'"
          color="primary"
          variant="flat"
          prepend-icon="mdi-flag-checkered"
          size="small"
          :loading="busy"
          @click="$emit('complete')"
        >
          Hoàn thành
        </v-btn>
        <v-btn
          v-if="canEdit && ['PendingApproval', 'Approved', 'Running'].includes(status)"
          variant="tonal"
          prepend-icon="mdi-lock-open-variant-outline"
          size="small"
          :loading="busy"
          @click="$emit('reopen')"
        >
          Mở lại chỉnh sửa
        </v-btn>
      </div>

      <v-divider class="my-3" />

      <div class="text-subtitle-2 font-weight-bold mb-2">Lịch sử</div>
      <div v-if="history.length" class="d-flex flex-column ga-2">
        <div
          v-for="row in history"
          :key="row.id"
          class="d-flex flex-wrap align-center ga-2"
        >
          <v-chip
            size="x-small"
            variant="tonal"
            :color="actionColor(row.action)"
          >
            {{ actionLabel(row.action) }}
          </v-chip>
          <span class="text-caption text-medium-emphasis">
            {{ formatDateTime(row.created_at) }} · {{ row.actor_id || "—" }}
          </span>
          <span v-if="row.comment" class="text-caption">
            “{{ row.comment }}”
          </span>
        </div>
      </div>
      <div v-else class="text-caption text-medium-emphasis">
        Chưa có thao tác duyệt nào.
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  status: { type: String, default: "Draft" },
  history: { type: Array, default: () => [] },
  busy: { type: Boolean, default: false },
  canApprove: { type: Boolean, default: false },
  canEdit: { type: Boolean, default: false },
});

defineEmits(["approve", "reject", "start", "complete", "reopen"]);

const ACTION_LABEL = {
  SUBMIT: "Gửi duyệt",
  APPROVE: "Duyệt",
  REJECT: "Từ chối",
  START: "Bắt đầu SX",
  COMPLETE: "Hoàn thành",
  REOPEN: "Mở lại",
};

const ACTION_COLOR = {
  SUBMIT: "info",
  APPROVE: "success",
  REJECT: "error",
  START: "teal",
  COMPLETE: "primary",
  REOPEN: "warning",
};

const statusLabel = computed(() => {
  if (props.status === "PendingApproval") return "Đang chờ duyệt";
  if (props.status === "Approved") return "Đã duyệt";
  if (props.status === "Rejected") return "Đã từ chối";
  if (props.status === "Running") return "Đang sản xuất";
  if (props.status === "Completed") return "Đã hoàn thành";
  return "Bản nháp";
});

const rejectComment = computed(
  () =>
    props.history
      .filter((row) => row.action === "REJECT")
      .slice(-1)[0]?.comment || "",
);

function actionLabel(action) {
  return ACTION_LABEL[action] || action;
}

function actionColor(action) {
  return ACTION_COLOR[action] || "grey";
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN");
}
</script>
