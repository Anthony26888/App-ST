<template>
  <v-card variant="flat" border class="rounded-xl">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-account-multiple-check-outline" />
        <div class="text-subtitle-1 font-weight-bold">
          Phân công nhân viên theo trạm
        </div>
        <v-chip size="small" variant="tonal" color="primary">
          {{ allocations.length }} phân công
        </v-chip>
        <v-spacer />
        <span class="text-caption text-medium-emphasis">
          Bổ sung lớp phân công chi tiết bên cạnh số người/phòng ban
        </span>
      </div>

      <v-row dense align="end" class="mb-2">
        <v-col cols="12" md="4">
          <v-select
            v-model="form.plan_station_id"
            :items="stationOptions"
            item-title="title"
            item-value="value"
            label="Trạm sản xuất"
            density="compact"
            variant="outlined"
            hide-details
            :disabled="locked"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-text-field
            v-model="form.employee_id"
            label="Mã nhân viên"
            density="compact"
            variant="outlined"
            hide-details
            :disabled="locked"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-text-field
            v-model="form.employee_name"
            label="Tên nhân viên"
            density="compact"
            variant="outlined"
            hide-details
            :disabled="locked"
          />
        </v-col>
        <v-col cols="12" md="2">
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-plus"
            class="w-100 text-caption"
            :disabled="locked || !form.plan_station_id || !form.employee_id"
            :loading="saving"
            @click="submit"
          >
            Phân công
          </v-btn>
        </v-col>
      </v-row>

      <v-table v-if="allocations.length" density="compact">
        <thead>
          <tr>
            <th class="text-left">Trạm</th>
            <th class="text-left">Mã NV</th>
            <th class="text-left">Tên NV</th>
            <th class="text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in allocations" :key="row.id">
            <td class="text-left">{{ row.station_name || row.plan_station_id }}</td>
            <td class="text-left">{{ row.employee_id }}</td>
            <td class="text-left">{{ row.employee_name || "—" }}</td>
            <td class="text-right">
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
        Chưa có phân công nhân viên. Số người/phòng ban ở trên vẫn được dùng để
        tính năng lực.
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed, reactive } from "vue";

const props = defineProps({
  stations: { type: Array, default: () => [] },
  allocations: { type: Array, default: () => [] },
  locked: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});

const emit = defineEmits(["add", "delete"]);

const form = reactive({
  plan_station_id: null,
  employee_id: "",
  employee_name: "",
});

const stationOptions = computed(() =>
  props.stations.map((station) => ({
    value: station.plan_station_id,
    title: `${station.station_name}${
      station.process_name ? ` · ${station.process_name}` : ""
    }`,
  })),
);

function submit() {
  emit("add", { ...form });
  form.employee_id = "";
  form.employee_name = "";
}
</script>
