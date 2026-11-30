<template>
  <v-dialog
    :model-value="modelValue"
    max-width="640"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1 font-weight-bold">
        Ký duyệt / từ chối kế hoạch
      </v-card-title>
      <v-card-text>
        <v-text-field
          v-model="comment"
          label="Ghi chú"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-3"
        />
        <div class="text-caption text-medium-emphasis">
          Thao tác này sẽ ghi nhận vào lịch sử duyệt và không thể hoàn tác tự
          động.
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="close">Huỷ</v-btn>
        <v-btn
          color="error"
          variant="tonal"
          :loading="busy"
          @click="submit('REJECT')"
        >
          Từ chối
        </v-btn>
        <v-btn
          color="success"
          variant="flat"
          :loading="busy"
          @click="submit('APPROVE')"
        >
          Duyệt
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref } from "vue";

defineProps({
  modelValue: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit"]);
const comment = ref("");

function close() {
  emit("update:modelValue", false);
  comment.value = "";
}

function submit(action) {
  emit("submit", { action, comment: comment.value });
  comment.value = "";
}
</script>
