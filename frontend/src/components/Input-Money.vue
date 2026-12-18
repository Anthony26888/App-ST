<template lang="">
  <v-text-field
    :model-value="display"
    :label="label"
    :prefix="prefix"
    :suffix="suffix"
    :variant="variant"
    :density="density"
    :hide-details="hideDetails"
    :disabled="disabled"
    :readonly="readonly"
    :clearable="clearable"
    :placeholder="placeholder"
    inputmode="numeric"
    @update:model-value="onInput"
    @blur="onBlur"
  />
</template>

<script setup>
import { ref, watch } from "vue";

const props = defineProps({
  modelValue: { type: [Number, String, null], default: 0 },
  label: { type: String, default: "" },
  prefix: { type: String, default: "" },
  suffix: { type: String, default: "" },
  placeholder: { type: String, default: "" },
  variant: { type: String, default: "outlined" },
  density: { type: String, default: "compact" },
  hideDetails: { type: [Boolean, String], default: true },
  disabled: Boolean,
  readonly: Boolean,
  clearable: Boolean,
  min: { type: Number, default: 0 },
  max: { type: Number, default: Number.MAX_SAFE_INTEGER },
});

const emit = defineEmits(["update:modelValue"]);

const display = ref("");

function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "string") {
    const digits = value.replace(/\D/g, "");
    return digits ? Number(digits) : 0;
  }
  return Number(value) || 0;
}

function normalize(value) {
  const n = Math.round(toNumber(value));
  const min = Number(props.min) || 0;
  const max = Number(props.max) || Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(n, min), max);
}

function format(value) {
  const n = normalize(value);
  return n ? n.toLocaleString("vi-VN") : "";
}

watch(
  () => props.modelValue,
  (value) => {
    display.value = format(value);
  },
  { immediate: true }
);

function onInput(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const num = digits ? normalize(Number(digits)) : 0;
  display.value = digits ? num.toLocaleString("vi-VN") : "";
  emit("update:modelValue", num);
}

function onBlur() {
  display.value = format(props.modelValue);
}
</script>

<style lang=""></style>
