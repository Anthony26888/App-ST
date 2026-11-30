<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-history" />
        <div class="text-subtitle-1 font-weight-bold">Lịch sử phiên bản</div>
        <v-chip size="small" variant="tonal" color="primary">
          {{ versions.length }} phiên bản
        </v-chip>
        <v-spacer />
        <span class="text-caption text-medium-emphasis">
          Mỗi lần gửi duyệt hoặc mở lại sẽ tạo một phiên bản
        </span>
      </div>

      <v-table v-if="versions.length" density="compact">
        <thead>
          <tr>
            <th class="text-left">Phiên bản</th>
            <th class="text-left">Thay đổi</th>
            <th class="text-left">Người tạo</th>
            <th class="text-left">Thời điểm</th>
            <th class="text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="version in versions" :key="version.id">
            <td class="text-left">
              <v-chip size="x-small" variant="tonal" color="primary">
                v{{ version.version_number }}
              </v-chip>
            </td>
            <td class="text-left">
              {{ version.change_summary || "—" }}
            </td>
            <td class="text-left">{{ version.created_by || "—" }}</td>
            <td class="text-left">{{ formatDateTime(version.created_at) }}</td>
            <td class="text-right">
              <v-btn
                size="x-small"
                variant="text"
                prepend-icon="mdi-eye-outline"
                @click="emit('view', version)"
              >
                Xem
              </v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>

      <div v-else class="text-caption text-medium-emphasis">
        Chưa có phiên bản nào được lưu.
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { defineEmits } from "vue";

defineProps({
  versions: { type: Array, default: () => [] },
});

const emit = defineEmits(["view"]);

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN");
}
</script>
