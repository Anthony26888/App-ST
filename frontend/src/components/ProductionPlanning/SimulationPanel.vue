<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-flask-outline" />
        <div class="text-subtitle-1 font-weight-bold">Kịch bản mô phỏng</div>
        <v-chip size="small" variant="tonal" color="primary">
          {{ simulations.length }} đã lưu
        </v-chip>
        <v-spacer />
        <v-btn
          size="small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-content-save-outline"
          :loading="saving"
          :disabled="locked"
          @click="saveCurrent"
        >
          Lưu kịch bản hiện tại
        </v-btn>
      </div>

      <v-table v-if="simulations.length" density="compact">
        <thead>
          <tr>
            <th class="text-left">Tên kịch bản</th>
            <th class="text-right">Giờ</th>
            <th class="text-right">Target</th>
            <th class="text-right">Năng lực</th>
            <th class="text-left">Kết quả</th>
            <th class="text-left">Người tạo</th>
            <th class="text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in simulations" :key="row.id">
            <td class="text-left">
              <div class="font-weight-medium">
                {{ row.scenario_name || "Kịch bản" }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ formatDateTime(row.created_at) }}
              </div>
            </td>
            <td class="text-right">
              {{ row.input?.hours ?? "—" }}h
            </td>
            <td class="text-right">
              {{ formatNumber(row.input?.target_quantity, 0) }}
            </td>
            <td class="text-right">
              {{ formatNumber(row.result?.capacity_quantity, 0) }}
            </td>
            <td class="text-left">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="FEASIBILITY_COLOR[row.feasibility_status] || 'grey'"
              >
                {{ FEASIBILITY_LABEL[row.feasibility_status] || "—" }}
              </v-chip>
            </td>
            <td class="text-left">{{ row.created_by || "—" }}</td>
            <td class="text-right">
              <v-btn
                size="x-small"
                variant="text"
                prepend-icon="mdi-restore"
                @click="emit('apply', row)"
              >
                Áp dụng
              </v-btn>
              <v-btn
                size="x-small"
                variant="text"
                color="error"
                icon="mdi-delete-outline"
                :disabled="locked"
                @click="emit('delete', row)"
              />
            </td>
          </tr>
        </tbody>
      </v-table>

      <div v-else class="text-caption text-medium-emphasis">
        Chưa lưu kịch bản nào. Điều chỉnh thời gian/target rồi bấm lưu để so
        sánh sau.
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import {
  FEASIBILITY_COLOR,
  FEASIBILITY_LABEL,
  formatNumber,
} from "@/utils/productionPlanning.js";

defineProps({
  simulations: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
});

const emit = defineEmits(["save", "apply", "delete"]);

function saveCurrent() {
  emit("save");
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN");
}
</script>
