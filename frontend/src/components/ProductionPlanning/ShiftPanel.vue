<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-clock-outline" />
        <div class="text-subtitle-1 font-weight-bold">Ca làm việc</div>
        <v-chip size="small" variant="tonal" color="primary">
          {{ shifts.length }} ca
        </v-chip>
        <v-spacer />
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          prepend-icon="mdi-plus"
          :disabled="locked"
          @click="openAdd"
        >
          Thêm ca
        </v-btn>
      </div>

      <v-table v-if="shifts.length" density="compact">
        <thead>
          <tr>
            <th class="text-left">Mã ca</th>
            <th class="text-left">Tên ca</th>
            <th class="text-left">Giờ</th>
            <th class="text-right">Nghỉ</th>
            <th class="text-left">Trạng thái</th>
            <th class="text-right"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="shift in shifts" :key="shift.id">
            <td class="text-left font-weight-medium">{{ shift.code }}</td>
            <td class="text-left">{{ shift.name }}</td>
            <td class="text-left">
              {{ shift.start_time || "—" }} – {{ shift.end_time || "—" }}
            </td>
            <td class="text-right">{{ shift.break_minutes || 0 }} phút</td>
            <td class="text-left">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="shift.is_active ? 'success' : 'grey'"
              >
                {{ shift.is_active ? "Đang dùng" : "Tạm ẩn" }}
              </v-chip>
            </td>
            <td class="text-right">
              <v-btn
                size="x-small"
                variant="text"
                color="primary"
                icon="mdi-pencil-outline"
                :disabled="locked"
                @click="openEdit(shift)"
              />
              <v-btn
                size="x-small"
                variant="text"
                color="error"
                icon="mdi-delete-outline"
                :disabled="locked"
                @click="emit('delete', shift)"
              />
            </td>
          </tr>
        </tbody>
      </v-table>

      <div v-else class="text-caption text-medium-emphasis">
        Chưa cấu hình ca làm việc. Có thể thêm ca để gắn vào kế hoạch.
      </div>
    </v-card-text>

    <v-dialog v-model="dialog" max-width="520">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ editing ? "Sửa ca làm việc" : "Thêm ca làm việc" }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model="form.code"
                label="Mã ca"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="8">
              <v-text-field
                v-model="form.name"
                label="Tên ca"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.start_time"
                label="Giờ bắt đầu"
                type="time"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.end_time"
                label="Giờ kết thúc"
                type="time"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="form.break_minutes"
                label="Nghỉ giữa ca"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="phút"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-switch
                v-model="form.is_active"
                label="Đang sử dụng"
                color="primary"
                density="compact"
                hide-details
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialog = false">Huỷ</v-btn>
          <v-btn color="primary" :loading="saving" @click="submit">Lưu</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup>
import { reactive, ref } from "vue";

defineProps({
  shifts: { type: Array, default: () => [] },
  locked: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});

const emit = defineEmits(["add", "update", "delete"]);

const dialog = ref(false);
const editing = ref(null);
const form = reactive({
  code: "",
  name: "",
  start_time: "",
  end_time: "",
  break_minutes: 0,
  is_active: true,
});

function resetForm() {
  form.code = "";
  form.name = "";
  form.start_time = "";
  form.end_time = "";
  form.break_minutes = 0;
  form.is_active = true;
}

function openAdd() {
  editing.value = null;
  resetForm();
  dialog.value = true;
}

function openEdit(shift) {
  editing.value = shift;
  form.code = shift.code || "";
  form.name = shift.name || "";
  form.start_time = shift.start_time || "";
  form.end_time = shift.end_time || "";
  form.break_minutes = Number(shift.break_minutes || 0);
  form.is_active = !!shift.is_active;
  dialog.value = true;
}

function submit() {
  const payload = {
    code: form.code,
    name: form.name,
    start_time: form.start_time,
    end_time: form.end_time,
    break_minutes: form.break_minutes,
    is_active: form.is_active ? 1 : 0,
  };
  if (editing.value) {
    emit("update", { id: editing.value.id, payload });
  } else {
    emit("add", payload);
  }
  dialog.value = false;
}
</script>
