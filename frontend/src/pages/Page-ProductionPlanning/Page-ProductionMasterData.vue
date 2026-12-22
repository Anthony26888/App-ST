<template>
  <v-card variant="text" class="app-page">
    <PageHeader
      :crumbs="[
        { title: 'Sản xuất' },
        { title: 'Kế hoạch sản xuất', to: '/Ke-hoach-san-xuat' },
        { title: 'Danh mục' },
      ]"
      back-to="/Ke-hoach-san-xuat"
    />

    <v-card-text class="d-flex flex-column flex-grow-1" style="min-height: 0">
      <v-card
        variant="elevated"
        elevation="0"
        class="rounded-xl border app-card-fill"
      >
        <v-tabs v-model="tab" color="primary" density="comfortable">
          <v-tab value="departments" class="text-caption">
            <v-icon start icon="mdi-office-building-outline" />
            Phòng ban
          </v-tab>
          <v-tab value="jobItems" class="text-caption">
            <v-icon start icon="mdi-briefcase-outline" />
            Nghiệp vụ
          </v-tab>
          <v-tab value="processTemplates" class="text-caption">
            <v-icon start icon="mdi-sitemap-outline" />
            Quy trình chuẩn
          </v-tab>
          <v-tab value="employees" class="text-caption">
            <v-icon start icon="mdi-account-outline" />
            Nhân sự
          </v-tab>
        </v-tabs>

        <v-divider />

        <v-window v-model="tab" class="pa-4">
          <v-window-item value="departments">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openDepartment()" />
              <v-spacer />
              <InputSearch v-model="searchDepartment" />
            </div>

            <AppDataTable
              v-model:search="searchDepartment"
              :headers="departmentHeaders"
              :items="departments"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có phòng ban"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openDepartment(item)" />
                  <ButtonRemove
                    :disabled="Number(item.process_count) > 0"
                    @click="askDelete('department', item)"
                  />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>

          <v-window-item value="jobItems">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openJobItem()" />
              <v-spacer />
              <InputSearch v-model="searchJobItem" />
            </div>

            <AppDataTable
              v-model:search="searchJobItem"
              :headers="jobHeaders"
              :items="jobItems"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có nghiệp vụ"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.group_name="{ item }">
                <v-chip
                  v-if="item.group_name"
                  size="x-small"
                  variant="tonal"
                  color="secondary"
                >
                  {{ item.group_name }}
                </v-chip>
                <span v-else class="text-caption text-medium-emphasis">—</span>
              </template>
              <template #item.work_type="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="workTypeColor(item.work_type)"
                >
                  {{ formatWorkType(item.work_type) }}
                </v-chip>
              </template>
              <template #item.layer_scope="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="layerScopeColor(item.layer_scope)"
                >
                  {{ layerScopeLabels[item.layer_scope] || 'Chung' }}
                </v-chip>
              </template>
              <template #item.throughput="{ item }">
                <span class="text-caption text-medium-emphasis">
                  {{ formatJobThroughput(item) }}
                </span>
              </template>
              <template #item.keywords="{ item }">
                <span class="text-caption text-medium-emphasis">
                  {{ item.keywords || '—' }}
                </span>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openJobItem(item)" />
                  <ButtonRemove
                    :disabled="Number(item.employee_count) > 0"
                    @click="askDelete('jobItem', item)"
                  />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>

          <v-window-item value="processTemplates">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openProcessTemplate()" />
              <v-spacer />
              <InputSearch v-model="searchProcessTemplate" />
            </div>

            <AppDataTable
              v-model:search="searchProcessTemplate"
              :headers="processTemplateHeaders"
              :items="processTemplates"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có quy trình chuẩn"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.steps="{ item }">
                <div class="d-flex flex-wrap ga-1">
                  <v-chip
                    v-for="(step, index) in (item.items || []).slice(0, 4)"
                    :key="step.id || index"
                    size="x-small"
                    variant="tonal"
                    color="teal"
                  >
                    {{ index + 1 }}. {{ formatTemplateStepName(step) }}
                  </v-chip>
                  <span
                    v-if="(item.items || []).length > 4"
                    class="text-caption text-medium-emphasis"
                  >
                    +{{ item.items.length - 4 }}
                  </span>
                </div>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openProcessTemplate(item)" />
                  <ButtonRemove @click="askDelete('processTemplate', item)" />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>

          <v-window-item value="employees">
            <div class="d-flex align-center flex-wrap ga-2 mb-3">
              <ButtonAdd @click="openEmployee()" />
              <v-spacer />
              <InputSearch v-model="searchEmployee" />
            </div>

            <AppDataTable
              v-model:search="searchEmployee"
              :headers="employeeHeaders"
              :items="employees"
              :loading="loading"
              item-value="id"
              no-data-text="Chưa có nhân sự"
            >
              <template #item.code="{ item }">
                <v-chip size="small" variant="tonal" color="primary">
                  {{ item.code }}
                </v-chip>
              </template>
              <template #item.jobs="{ item }">
                <div class="d-flex flex-wrap ga-1">
                  <v-chip
                    v-for="job in (item.jobs || []).slice(0, 2)"
                    :key="job.id"
                    size="x-small"
                    variant="tonal"
                    color="teal"
                  >
                    {{ job.name }}
                  </v-chip>
                  <span
                    v-if="(item.jobs || []).length > 2"
                    class="text-caption text-medium-emphasis"
                  >
                    +{{ item.jobs.length - 2 }}
                  </span>
                </div>
              </template>
              <template #item.is_active="{ item }">
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="item.is_active ? 'success' : 'grey'"
                >
                  {{ item.is_active ? 'Hoạt động' : 'Tắt' }}
                </v-chip>
              </template>
              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-1">
                  <ButtonEdit @click="openEmployee(item)" />
                  <ButtonRemove @click="askDelete('employee', item)" />
                </div>
              </template>
            </AppDataTable>
          </v-window-item>
        </v-window>
      </v-card>
    </v-card-text>

    <BaseDialog
      v-model="jobDialog"
      :title="jobForm.id ? 'Sửa nghiệp vụ' : 'Thêm nghiệp vụ'"
      :icon="jobForm.id ? 'mdi-pencil' : 'mdi-plus'"
      max-width="560"
      :fullscreen="mdAndDown"
    >
      <v-row dense>
        <v-col cols="12" sm="5">
          <v-text-field
            v-model="jobForm.code"
            label="Mã nghiệp vụ"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="7">
          <v-text-field
            v-model="jobForm.name"
            label="Tên nghiệp vụ"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-select
            v-model="jobForm.department_id"
            :items="departments"
            item-title="name"
            item-value="id"
            label="Phòng ban"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            prepend-inner-icon="mdi-domain"
          />
        </v-col>
        <v-col cols="12">
          <v-combobox
            v-model="jobForm.group_name"
            :items="jobGroupOptions"
            label="Nhóm nghiệp vụ"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            prepend-inner-icon="mdi-shape-outline"
          />
        </v-col>
        <v-col cols="12">
          <v-select
            v-model="jobForm.work_type"
            :items="workTypeOptions"
            item-title="title"
            item-value="value"
            label="Hình thức"
            density="compact"
            variant="outlined"
            hide-details
            prepend-inner-icon="mdi-cog-outline"
          />
        </v-col>
        <v-col cols="12">
          <v-select
            v-model="jobForm.layer_scope"
            :items="layerScopeOptions"
            item-title="label"
            item-value="value"
            label="Phạm vi lớp"
            density="compact"
            variant="outlined"
            hide-details
            prepend-inner-icon="mdi-layers-triple-outline"
          />
        </v-col>
        <v-col cols="12">
          <div class="text-caption text-medium-emphasis">
            Chọn "Cả hai mặt" cho SMT/AOI chạy cả TOP lẫn BOTTOM. Các nghiệp vụ
            board-level giữ "Chung".
          </div>
        </v-col>
        <v-col cols="12">
          <div class="text-caption text-medium-emphasis mb-1">
            Năng suất (tuỳ chọn)
          </div>
        </v-col>
        <v-col cols="12" sm="4">
          <v-select
            v-model="jobForm.time_unit"
            :items="throughputTimeUnits"
            label="Đơn vị thời gian"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            prepend-inner-icon="mdi-clock-outline"
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-select
            v-model="jobForm.quantity_type"
            :items="throughputQuantityTypes"
            label="Tính theo"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            prepend-inner-icon="mdi-format-list-numbered"
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-text-field
            v-model.number="jobForm.quantity_per_unit"
                :label="
                  jobForm.quantity_type === 'BOARD'
                    ? 'Số board / đơn vị'
                    : 'Số lượng / đơn vị'
                "
            type="number"
            min="1"
            step="1"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            :disabled="!jobForm.time_unit || !jobForm.quantity_type"
            prepend-inner-icon="mdi-speedometer"
          />
        </v-col>
        <v-col cols="12">
          <div class="text-caption text-medium-emphasis">
            Để trống nếu nghiệp vụ không dùng năng suất. Ví dụ: 3600 linh
            kiện/giờ, 100 pad/phút hoặc 3600 board/giờ. Với BOARD, 1 board =
            1 sản phẩm = 1 pcs.
          </div>
        </v-col>
        <v-col cols="12">
          <v-text-field
            v-model="jobForm.keywords"
            label="Từ khóa (cách nhau bằng dấu phẩy)"
            density="compact"
            variant="outlined"
            hide-details
            hint="VD: han, hàn, solder, reflow"
            persistent-hint
          />
        </v-col>
        <v-col cols="12">
          <v-textarea
            v-model="jobForm.description"
            label="Mô tả"
            rows="2"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-switch
            v-model="jobForm.is_active"
            label="Đang sử dụng"
            color="primary"
            density="compact"
            hide-details
          />
        </v-col>
      </v-row>
      <template #actions>
        <v-spacer />
        <ButtonCancel @click="jobDialog = false" />
        <ButtonSave :loading="saving" @click="saveJobItem" />
      </template>
    </BaseDialog>

    <BaseDialog
      v-model="processTemplateDialog"
      max-width="1100"
      :title="processTemplateForm.id ? 'Sửa quy trình chuẩn' : 'Thêm quy trình chuẩn'"
      :icon="processTemplateForm.id ? 'mdi-pencil' : 'mdi-plus'"
      :fullscreen="mdAndDown"
    >
      <v-row dense>
        <v-col cols="12" sm="5">
          <v-text-field
            v-model="processTemplateForm.code"
            label="Mã quy trình"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="7">
          <v-text-field
            v-model="processTemplateForm.name"
            label="Tên quy trình chuẩn"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-textarea
            v-model="processTemplateForm.description"
            label="Mô tả"
            rows="2"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-switch
            v-model="processTemplateForm.is_active"
            label="Đang sử dụng"
            color="primary"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <div class="text-subtitle-2 font-weight-bold mb-2">
            Các công đoạn
          </div>
        </v-col>
        <v-col cols="12" sm="9">
          <v-select
            v-model="newTemplateJobId"
            :items="templateJobOptions"
            item-title="title"
            item-value="id"
            item-type="type"
            label="Chọn nghiệp vụ"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            prepend-inner-icon="mdi-briefcase-outline"
          />
        </v-col>
        <v-col cols="12" sm="3">
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-plus"
            class="text-caption w-100"
            :disabled="!newTemplateJobId"
            @click="addTemplateItem"
          >
            Thêm
          </v-btn>
        </v-col>
        <v-col cols="12">
          <v-table
            v-if="processTemplateForm.items.length"
            density="compact"
            class="border rounded"
          >
            <thead>
              <tr>
                <th style="width: 44px">#</th>
                <th>Công đoạn</th>
                <th>Phòng ban</th>
                <th>Phạm vi lớp</th>
                <th>Hình thức</th>
                <th style="width: 132px">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in templateRows" :key="row.key">
                <tr v-if="row.type === 'header'" class="bg-grey-lighten-4">
                  <td colspan="6" class="py-1 font-weight-bold text-subtitle-2">
                    {{ row.group }}
                  </td>
                </tr>
                <tr
                  v-else
                  :data-template-row="row.index"
                  :class="{
                    'drag-source': dragIndex === row.index,
                    'drag-target':
                      dragOverIndex === row.index &&
                      dragIndex !== row.index,
                  }"
                >
                  <td>{{ row.index + 1 }}</td>
                  <td>{{ templateItemName(row.item) }}</td>
                  <td>{{ templateItemDepartment(row.item) }}</td>
                  <td>
                    <v-chip
                      size="x-small"
                      variant="tonal"
                      :color="layerScopeColor(templateItemLayerScope(row.item))"
                    >
                      {{
                        layerScopeLabels[templateItemLayerScope(row.item)] ||
                        'Chung'
                      }}
                    </v-chip>
                  </td>
                  <td>
                    <v-chip
                      size="x-small"
                      variant="tonal"
                      :color="workTypeColor(templateItemWorkType(row.item))"
                    >
                      {{ formatWorkType(templateItemWorkType(row.item)) }}
                    </v-chip>
                  </td>
                  <td class="text-right">
                    <v-btn
                      icon="mdi-drag-vertical"
                      size="x-small"
                      variant="text"
                      class="drag-handle"
                      title="Giữ và kéo để đổi thứ tự"
                      @pointerdown.prevent="
                        startTemplateDrag($event, row.index)
                      "
                      @pointermove="onTemplateDragMove($event)"
                      @pointerup="endTemplateDrag($event)"
                      @pointercancel="cancelTemplateDrag"
                      @keydown.up.prevent="moveTemplateItem(row.index, -1)"
                      @keydown.down.prevent="moveTemplateItem(row.index, 1)"
                    />
                    <v-btn
                      icon="mdi-close"
                      size="x-small"
                      variant="text"
                      color="error"
                      @click="removeTemplateItem(row.index)"
                    />
                  </td>
                </tr>
              </template>
            </tbody>
          </v-table>
          <div v-else class="text-caption text-medium-emphasis py-3">
            Chưa có công đoạn nào.
          </div>
        </v-col>
      </v-row>
      <template #actions>
        <v-spacer />
        <ButtonCancel @click="processTemplateDialog = false" />
        <ButtonSave :loading="saving" @click="saveProcessTemplate" />
      </template>
    </BaseDialog>

    <BaseDialog
      v-model="employeeDialog"
      max-width="640"
      :title="employeeForm.id ? 'Sửa nhân sự' : 'Thêm nhân sự'"
      :icon="employeeForm.id ? 'mdi-pencil' : 'mdi-plus'"
      :fullscreen="mdAndDown"
    >
      <v-row dense>
        <v-col cols="12" sm="4">
          <v-text-field
            v-model="employeeForm.code"
            label="Mã nhân sự"
            density="compact"
            variant="outlined"
            hide-details
            :readonly="Boolean(employeeForm.lockedCode)"
          />
        </v-col>
        <v-col cols="12" sm="8">
          <v-text-field
            v-model="employeeForm.name"
            label="Tên nhân sự"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-model="employeeForm.department_id"
            :items="departments"
            item-title="name"
            item-value="id"
            label="Phòng ban"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="6">
          <v-switch
            v-model="employeeForm.is_active"
            label="Đang sử dụng"
            color="primary"
            density="compact"
            hide-details
          />
        </v-col>
        <v-col cols="12">
          <v-select
            v-model="employeeForm.job_ids"
            :items="jobItems.filter((item) => item.is_active)"
            item-title="name"
            item-value="id"
            label="Nghiệp vụ phụ trách"
            multiple
            chips
            closable-chips
            density="compact"
            variant="outlined"
            hide-details
            hint="Chọn một hoặc nhiều nghiệp vụ; hệ thống sẽ gán vào công đoạn phù hợp."
            persistent-hint
          />
        </v-col>
      </v-row>
      <template #actions>
        <v-spacer />
        <ButtonCancel @click="employeeDialog = false" />
        <ButtonSave :loading="saving" @click="saveEmployee" />
      </template>
    </BaseDialog>

    <BaseDialog
      v-model="departmentDialog"
      max-width="480"
      :title="departmentForm.id ? 'Sửa phòng ban' : 'Thêm phòng ban'"
      :icon="departmentForm.id ? 'mdi-pencil' : 'mdi-plus'"
      :fullscreen="mdAndDown"
    >
      <v-row dense>
        <v-col cols="12" sm="5">
          <v-text-field
            v-model="departmentForm.code"
            label="Mã"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="7">
          <v-text-field
            v-model="departmentForm.name"
            label="Tên phòng ban"
            density="compact"
            variant="outlined"
            hide-details
          />
        </v-col>
      </v-row>
      <template #actions>
        <v-spacer />
        <ButtonCancel @click="departmentDialog = false" />
        <ButtonSave :loading="saving" @click="saveDepartment" />
      </template>
    </BaseDialog>

    <!-- <v-dialog v-model="stationDialog" max-width="720">
      <v-card>
        <v-card-title class="text-subtitle-1 font-weight-bold">
          {{ stationForm.id ? 'Sửa trạm' : 'Thêm trạm' }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="3">
              <v-text-field
                v-model="stationForm.code"
                label="Mã trạm"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="5">
              <v-text-field
                v-model="stationForm.name"
                label="Tên trạm"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="2">
              <v-text-field
                v-model.number="stationForm.sequence"
                label="Thứ tự"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="2">
              <v-text-field
                v-model.number="stationForm.parallel_capacity"
                label="Song song"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.standard_time_seconds"
                label="TG chuẩn"
                type="number"
                min="0"
                step="0.1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.reference_actual_seconds"
                label="TG thực tế tham chiếu"
                type="number"
                min="0"
                step="0.1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="s"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-switch
                v-model="stationForm.is_active"
                label="Hoạt động"
                color="primary"
                density="compact"
                hide-details
                inset
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-select
                v-model="stationForm.measurement_mode"
                :items="measurementModes"
                item-title="label"
                item-value="value"
                label="Cách đo"
                density="compact"
                variant="outlined"
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="stationForm.batch_size"
                label="Cỡ lô"
                type="number"
                min="1"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                suffix="pcs"
                :disabled="stationForm.measurement_mode !== 'BATCH'"
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="stationDialog = false">Huỷ</v-btn>
          <v-btn color="primary" :loading="saving" @click="saveStation">
            Lưu
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog> -->

    <BaseDialog
      v-model="deleteDialog"
      max-width="420"
      title="Xoá dữ liệu"
      icon="mdi-delete"
      :fullscreen="mdAndDown"
    >
      Xoá <b>{{ deleteTarget?.item?.name }}</b
      >. Thao tác này không thể hoàn tác.
      <template #actions>
        <v-spacer />
        <ButtonCancel @click="deleteDialog = false" />
        <ButtonDelete :loading="saving" @click="confirmDelete" />
      </template>
    </BaseDialog>

    <SnackbarSuccess v-model="snackbarSuccess" :message="message" />
    <SnackbarFailed v-model="snackbarFailed" :message="errorMessage" />
  </v-card>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import AppDataTable from '@/components/App-DataTable.vue';
import InputSearch from '@/components/Input-Search.vue';
import PageHeader from '@/components/Page-Header.vue';
import SnackbarFailed from '@/components/Snackbar-Failed.vue';
import SnackbarSuccess from '@/components/Snackbar-Success.vue';
import { useProductionPlanningApi } from '@/composables/ProductionPlanning/useProductionPlanningApi.js';
import ButtonCancel from '@/components/Button-Cancel.vue';
import ButtonSave from '@/components/Button-Save.vue';
import ButtonEdit from '@/components/Button-Edit.vue';
import ButtonRemove from '@/components/Button-Remove.vue';
import ButtonDelete from '@/components/Button-Delete.vue';

const api = useProductionPlanningApi();

const tab = ref('departments');
const loading = ref(false);
const loadingStations = ref(false);
const saving = ref(false);
const departments = ref([]);
const processes = ref([]);
const stations = ref([]);
const shifts = ref([]);
const loadingShifts = ref(false);
const jobItems = ref([]);
const employees = ref([]);
const processTemplates = ref([]);
const searchJobItem = ref('');
const searchEmployee = ref('');
const searchProcessTemplate = ref('');
const selectedProcessId = ref(null);
const searchDepartment = ref('');
const snackbarSuccess = ref(false);
const snackbarFailed = ref(false);
const message = ref('');
const errorMessage = ref('');

const departmentDialog = ref(false);
const processDialog = ref(false);
const stationDialog = ref(false);
const jobDialog = ref(false);
const employeeDialog = ref(false);
const processTemplateDialog = ref(false);
const deleteDialog = ref(false);
const deleteTarget = ref(null);

const departmentForm = reactive({ id: null, code: '', name: '' });
const processForm = reactive({
  id: null,
  code: '',
  name: '',
  department_id: null,
});
const stationForm = reactive({
  id: null,
  code: '',
  name: '',
  sequence: 1,
  standard_time_seconds: 0,
  reference_actual_seconds: 0,
  parallel_capacity: 1,
  measurement_mode: 'PER_PCS',
  batch_size: null,
  is_active: true,
});

const throughputTimeUnits = [
  { value: 'HOUR', title: 'Giờ' },
  { value: 'MINUTE', title: 'Phút' },
  { value: 'SECOND', title: 'Giây' },
];

const throughputQuantityTypes = [
  { value: 'COMPONENT', title: 'Linh kiện' },
  { value: 'PAD', title: 'Pad' },
  { value: 'BOARD', title: 'Board / sản phẩm' },
];

const throughputTimeUnitLabels = {
  HOUR: 'giờ',
  MINUTE: 'phút',
  SECOND: 'giây',
};

const throughputQuantityTypeLabels = {
  COMPONENT: 'linh kiện',
  PAD: 'pad',
  BOARD: 'board/sản phẩm',
};

const workTypeOptions = [
  { value: 'MANUAL', title: 'Thủ công' },
  { value: 'MACHINE', title: 'Sử dụng máy' },
  { value: 'PREPARATION', title: 'Chuẩn bị' },
];

const workTypeLabels = {
  MANUAL: 'Thủ công',
  MACHINE: 'Sử dụng máy',
  PREPARATION: 'Chuẩn bị',
};

const workTypeColors = {
  MANUAL: 'primary',
  MACHINE: 'secondary',
  PREPARATION: 'warning',
};

const layerScopeOptions = [
  { value: 'SINGLE', label: 'Chung / Toàn board' },
  { value: 'TOP', label: 'TOP' },
  { value: 'BOTTOM', label: 'BOTTOM' },
  { value: 'BOTH', label: 'Cả hai mặt' },
];

const layerScopeLabels = {
  SINGLE: 'Chung',
  TOP: 'TOP',
  BOTTOM: 'BOTTOM',
  BOTH: 'Cả hai mặt',
};

const layerScopeColors = {
  SINGLE: 'info',
  TOP: 'success',
  BOTTOM: 'error',
  BOTH: 'warning',
};

function layerScopeColor(value) {
  return layerScopeColors[value] || 'info';
}

const jobForm = reactive({
  id: null,
  code: '',
  name: '',
  keywords: '',
  description: '',
  department_id: null,
  group_name: '',
  time_unit: null,
  quantity_type: null,
  quantity_per_unit: null,
  work_type: 'MANUAL',
  layer_scope: 'SINGLE',
  is_active: true,
});
const employeeForm = reactive({
  id: null,
  code: '',
  name: '',
  department_id: null,
  job_ids: [],
  is_active: true,
  lockedCode: false,
});
const processTemplateForm = reactive({
  id: null,
  code: '',
  name: '',
  description: '',
  is_active: true,
  items: [],
});
const newTemplateJobId = ref(null);
const dragIndex = ref(null);
const dragOverIndex = ref(null);

const jobGroupOptions = computed(() =>
  Array.from(
    new Set(
      jobItems.value
        .map((item) => String(item.group_name || '').trim())
        .filter(Boolean),
    ),
  ).sort()
);

const templateJobOptions = computed(() => {
  const groups = new Map();
  for (const job of jobItems.value.filter((item) => item.is_active)) {
    const key = String(job.group_name || '').trim() || 'Khác';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(job);
  }
  return Array.from(groups, ([group, jobs]) => [
    {
      type: 'subheader',
      title: group,
      props: {
        class: 'bg-grey-lighten-4 text-caption font-weight-bold text-primary py-1',
      },
    },
    ...jobs.map((job) => ({ ...job, type: 'item', title: job.name })),
  ]).flat();
});

const templateRows = computed(() => {
  const groups = new Map();
  processTemplateForm.items.forEach((item, index) => {
    const group = templateItemGroup(item) || 'Chưa phân nhóm';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ type: 'item', item, index });
  });
  return Array.from(groups, ([group, rows]) => [
    { type: 'header', group, key: `header-${group}` },
    ...rows.map((row) => ({
      ...row,
      key: `item-${row.item.job_item_id}-${row.index}`,
    })),
  ]).flat();
});

const departmentHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên phòng ban', key: 'name', sortable: true },
  { title: 'Công đoạn', key: 'process_count', align: 'center' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

const jobHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên nghiệp vụ', key: 'name', sortable: true },
  { title: 'Nhóm', key: 'group_name', sortable: true },
  { title: 'Phòng ban', key: 'department_name', sortable: true },
  { title: 'Hình thức', key: 'work_type' },
  { title: 'Phạm vi lớp', key: 'layer_scope' },
  { title: 'Năng suất', key: 'throughput' },
  { title: 'Từ khóa', key: 'keywords' },
  { title: 'Nhân sự', key: 'employee_count', align: 'center' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

const processTemplateHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên quy trình chuẩn', key: 'name', sortable: true },
  { title: 'Số bước', key: 'item_count', align: 'center' },
  { title: 'Các công đoạn', key: 'steps' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

const employeeHeaders = [
  { title: 'Mã', key: 'code', sortable: true },
  { title: 'Tên nhân sự', key: 'name', sortable: true },
  { title: 'Phòng ban', key: 'department_name', sortable: true },
  { title: 'Nghiệp vụ', key: 'jobs' },
  { title: 'Trạng thái', key: 'is_active', align: 'center' },
  { title: '', key: 'actions', sortable: false, align: 'end', width: 100 },
];

function findTemplateJob(item) {
  if (!item) return null;
  const id = Number(item.job_item_id);
  return jobItems.value.find((job) => Number(job.id) === id) || null;
}

function templateItemName(item) {
  const job = findTemplateJob(item);
  return item?.job_name || item?.job_name_snapshot || job?.name || '—';
}

function templateItemDepartment(item) {
  const job = findTemplateJob(item);
  return item?.department_name || job?.department_name || 'Chưa gán';
}

function templateItemWorkType(item) {
  const job = findTemplateJob(item);
  return (
    item?.job_work_type ||
    item?.work_type_snapshot ||
    job?.work_type ||
    'MANUAL'
  );
}

function templateItemLayerScope(item) {
  const job = findTemplateJob(item);
  return item?.job_layer_scope || job?.layer_scope || 'SINGLE';
}

function templateItemGroup(item) {
  const job = findTemplateJob(item);
  return item?.job_group_name || job?.group_name || '';
}

function formatTemplateStepName(item) {
  return templateItemName(item);
}

function formatWorkType(value) {
  return workTypeLabels[value] || workTypeLabels.MANUAL;
}

function workTypeColor(value) {
  return workTypeColors[value] || workTypeColors.MANUAL;
}

function formatJobThroughput(item) {
  const quantity = Number(item?.quantity_per_unit);
  const unit = throughputTimeUnitLabels[item?.time_unit];
  const quantityType = throughputQuantityTypeLabels[item?.quantity_type];
  if (!Number.isFinite(quantity) || quantity <= 0 || !unit || !quantityType) {
    return '—';
  }
  if (item?.quantity_type === 'BOARD') {
    return `${quantity.toLocaleString('vi-VN')} board/${unit}`;
  }
  return `${quantity.toLocaleString('vi-VN')} ${quantityType}/${unit}`;
}

function showSuccess(text) {
  message.value = text;
  snackbarSuccess.value = false;
  nextTick(() => {
    snackbarSuccess.value = true;
  });
}

function showError(error, fallback) {
  errorMessage.value = error.response?.data?.error || fallback;
  snackbarFailed.value = true;
}

async function loadDepartments() {
  loading.value = true;
  try {
    departments.value = await api.listDepartments();
  } catch (error) {
    showError(error, 'Không tải được phòng ban');
  } finally {
    loading.value = false;
  }
}

async function loadProcesses() {
  loading.value = true;
  try {
    processes.value = await api.listProcesses();
    if (
      !selectedProcessId.value ||
      !processes.value.some((item) => item.id === selectedProcessId.value)
    ) {
      selectedProcessId.value = processes.value[0]?.id ?? null;
    }
  } catch (error) {
    showError(error, 'Không tải được công đoạn');
  } finally {
    loading.value = false;
  }
}

async function loadStations() {
  if (!selectedProcessId.value) {
    stations.value = [];
    return;
  }
  loadingStations.value = true;
  try {
    stations.value = await api.listStations(selectedProcessId.value);
  } catch (error) {
    showError(error, 'Không tải được danh sách trạm');
  } finally {
    loadingStations.value = false;
  }
}

async function loadShifts() {
  loadingShifts.value = true;
  try {
    shifts.value = (await api.listShifts()) || [];
  } catch (error) {
    showError(error, 'Không tải được ca làm việc');
  } finally {
    loadingShifts.value = false;
  }
}

async function loadJobItems() {
  try {
    jobItems.value = (await api.listJobItems()) || [];
  } catch (error) {
    showError(error, 'Không tải được nghiệp vụ');
  }
}

async function loadProcessTemplates() {
  try {
    processTemplates.value = (await api.listProcessTemplates()) || [];
  } catch (error) {
    showError(error, 'Không tải được quy trình chuẩn');
  }
}

async function loadEmployees() {
  try {
    employees.value = (await api.listEmployees()) || [];
  } catch (error) {
    showError(error, 'Không tải được nhân sự');
  }
}

async function loadAll() {
  await Promise.all([
    loadDepartments(),
    loadProcesses(),
    loadShifts(),
    loadJobItems(),
    loadProcessTemplates(),
    loadEmployees(),
  ]);
  await loadStations();
}

function openJobItem(item = null) {
  Object.assign(jobForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
    keywords: item?.keywords ?? '',
    description: item?.description ?? '',
    department_id: item?.department_id ?? null,
    group_name: item?.group_name ?? '',
    time_unit: item?.time_unit ?? null,
    quantity_type: item?.quantity_type ?? null,
    quantity_per_unit: item?.quantity_per_unit ?? null,
    work_type: item?.work_type ?? 'MANUAL',
    layer_scope: item?.layer_scope ?? 'SINGLE',
    is_active: item ? !!item.is_active : true,
  });
  jobDialog.value = true;
}

async function saveJobItem() {
  saving.value = true;
  try {
    const payload = {
      code: jobForm.code,
      name: jobForm.name,
      keywords: jobForm.keywords,
      description: jobForm.description,
      department_id: jobForm.department_id ?? null,
      group_name: jobForm.group_name || null,
      time_unit: jobForm.time_unit || null,
      quantity_type: jobForm.quantity_type || null,
      quantity_per_unit:
        jobForm.time_unit && jobForm.quantity_type
          ? jobForm.quantity_per_unit || null
          : null,
      work_type: jobForm.work_type || 'MANUAL',
      layer_scope: jobForm.layer_scope || 'SINGLE',
      is_active: jobForm.is_active ? 1 : 0,
    };
    if (jobForm.id) {
      await api.updateJobItem(jobForm.id, payload);
    } else {
      await api.addJobItem(payload);
    }
    jobDialog.value = false;
    showSuccess('Đã lưu nghiệp vụ');
    await Promise.all([loadJobItems(), loadEmployees()]);
  } catch (error) {
    showError(error, 'Không lưu được nghiệp vụ');
  } finally {
    saving.value = false;
  }
}

function openProcessTemplate(item = null) {
  Object.assign(processTemplateForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    is_active: item ? !!item.is_active : true,
    items: (item?.items || []).map((step) => ({
      job_item_id: step.job_item_id,
      job_name: step.job_name,
      job_name_snapshot: step.job_name_snapshot,
      department_name: step.department_name,
      job_work_type: step.job_work_type,
      work_type_snapshot: step.work_type_snapshot,
      sequence: step.sequence,
    })),
  });
  newTemplateJobId.value = null;
  normalizeTemplateItems();
  processTemplateDialog.value = true;
}

function normalizeTemplateItems() {
  const groups = new Map();
  for (const item of processTemplateForm.items) {
    const group = templateItemGroup(item) || 'Chưa phân nhóm';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  }
  processTemplateForm.items = Array.from(groups.values()).flat();
}

function removeTemplateItem(index) {
  processTemplateForm.items.splice(index, 1);
  normalizeTemplateItems();
}

function addTemplateItem() {
  if (!newTemplateJobId.value) return;
  const job = jobItems.value.find(
    (item) => Number(item.id) === Number(newTemplateJobId.value)
  );
  processTemplateForm.items.push({
    job_item_id: newTemplateJobId.value,
    job_name: job?.name,
    department_name: job?.department_name,
    job_work_type: job?.work_type,
    job_layer_scope: job?.layer_scope,
    job_group_name: job?.group_name,
  });
  newTemplateJobId.value = null;
  normalizeTemplateItems();
}

function moveTemplateItem(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= processTemplateForm.items.length) return;
  const list = [...processTemplateForm.items];
  [list[index], list[target]] = [list[target], list[index]];
  processTemplateForm.items = list;
  normalizeTemplateItems();
}

function moveTemplateItemTo(from, to) {
  if (from == null || to == null || from === to) return;
  const list = [...processTemplateForm.items];
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  processTemplateForm.items = list;
  normalizeTemplateItems();
}

function startTemplateDrag(event, index) {
  dragIndex.value = index;
  dragOverIndex.value = index;
  event.currentTarget.setPointerCapture?.(event.pointerId);
}

function onTemplateDragMove(event) {
  if (dragIndex.value == null) return;
  const row = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest?.('[data-template-row]');
  const index = row ? Number(row.dataset.templateRow) : null;
  if (Number.isInteger(index)) dragOverIndex.value = index;
}

function endTemplateDrag(event) {
  moveTemplateItemTo(dragIndex.value, dragOverIndex.value);
  dragIndex.value = null;
  dragOverIndex.value = null;
  event?.currentTarget?.releasePointerCapture?.(event.pointerId);
}

function cancelTemplateDrag() {
  dragIndex.value = null;
  dragOverIndex.value = null;
}

async function saveProcessTemplate() {
  saving.value = true;
  try {
    const payload = {
      code: processTemplateForm.code,
      name: processTemplateForm.name,
      description: processTemplateForm.description,
      is_active: processTemplateForm.is_active ? 1 : 0,
      items: processTemplateForm.items.map((item) => ({
        job_item_id: item.job_item_id,
      })),
    };
    if (processTemplateForm.id) {
      await api.updateProcessTemplate(processTemplateForm.id, payload);
    } else {
      await api.addProcessTemplate(payload);
    }
    processTemplateDialog.value = false;
    showSuccess('Đã lưu quy trình chuẩn');
    await loadProcessTemplates();
  } catch (error) {
    showError(error, 'Không lưu được quy trình chuẩn');
  } finally {
    saving.value = false;
  }
}

function openEmployee(item = null) {
  Object.assign(employeeForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
    department_id: item?.department_id ?? departments.value[0]?.id ?? null,
    job_ids: (item?.jobs || []).map((job) => job.id),
    is_active: item ? !!item.is_active : true,
    lockedCode: false,
  });
  employeeDialog.value = true;
}

async function saveEmployee() {
  saving.value = true;
  try {
    const payload = {
      code: employeeForm.code,
      name: employeeForm.name,
      department_id: employeeForm.department_id,
      job_ids: employeeForm.job_ids,
      is_active: employeeForm.is_active ? 1 : 0,
    };
    if (employeeForm.id) {
      await api.updateEmployee(employeeForm.id, payload);
    } else {
      await api.addEmployee(payload);
    }
    employeeDialog.value = false;
    showSuccess('Đã lưu nhân sự');
    await Promise.all([loadEmployees(), loadJobItems()]);
  } catch (error) {
    showError(error, 'Không lưu được nhân sự');
  } finally {
    saving.value = false;
  }
}

function openDepartment(item = null) {
  Object.assign(departmentForm, {
    id: item?.id ?? null,
    code: item?.code ?? '',
    name: item?.name ?? '',
  });
  departmentDialog.value = true;
}

async function saveDepartment() {
  saving.value = true;
  try {
    if (departmentForm.id) {
      await api.updateDepartment(departmentForm.id, {
        code: departmentForm.code,
        name: departmentForm.name,
      });
    } else {
      await api.addDepartment({
        code: departmentForm.code,
        name: departmentForm.name,
      });
    }
    departmentDialog.value = false;
    showSuccess('Đã lưu phòng ban');
    await loadDepartments();
  } catch (error) {
    showError(error, 'Không lưu được phòng ban');
  } finally {
    saving.value = false;
  }
}

async function saveProcess() {
  saving.value = true;
  try {
    if (processForm.id) {
      await api.updateProcess(processForm.id, {
        code: processForm.code,
        name: processForm.name,
        department_id: processForm.department_id,
      });
    } else {
      await api.addProcess({
        code: processForm.code,
        name: processForm.name,
        department_id: processForm.department_id,
      });
    }
    processDialog.value = false;
    showSuccess('Đã lưu công đoạn');
    await loadProcesses();
  } catch (error) {
    showError(error, 'Không lưu được công đoạn');
  } finally {
    saving.value = false;
  }
}

async function saveStation() {
  saving.value = true;
  try {
    const payload = {
      code: stationForm.code,
      name: stationForm.name,
      sequence: stationForm.sequence,
      standard_time_seconds: stationForm.standard_time_seconds,
      reference_actual_seconds: stationForm.reference_actual_seconds,
      parallel_capacity: stationForm.parallel_capacity,
      measurement_mode: stationForm.measurement_mode,
      batch_size:
        stationForm.measurement_mode === 'BATCH'
          ? stationForm.batch_size
          : null,
      is_active: stationForm.is_active ? 1 : 0,
    };
    if (stationForm.id) {
      await api.updateStation(stationForm.id, payload);
    } else {
      await api.addStation(selectedProcessId.value, payload);
    }
    stationDialog.value = false;
    showSuccess('Đã lưu trạm');
    await Promise.all([loadStations(), loadProcesses()]);
  } catch (error) {
    showError(error, 'Không lưu được trạm');
  } finally {
    saving.value = false;
  }
}

function askDelete(type, item) {
  deleteTarget.value = { type, item };
  deleteDialog.value = true;
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  const { type, item } = deleteTarget.value;
  saving.value = true;
  try {
    let successText = 'Đã xoá dữ liệu';
    if (type === 'department') await api.deleteDepartment(item.id);
    if (type === 'process') await api.deleteProcess(item.id);
    if (type === 'station') await api.deleteStation(item.id);
    if (type === 'shift') await api.deleteShift(item.id);
    if (type === 'jobItem') await api.deleteJobItem(item.id);
    if (type === 'processTemplate') await api.deleteProcessTemplate(item.id);
    if (type === 'employee') {
      const result = await api.deleteEmployee(item.id);
      successText = result?.message || successText;
    }
    deleteDialog.value = false;
    showSuccess(successText);
    await Promise.all([
      loadDepartments(),
      loadProcesses(),
      loadStations(),
      loadShifts(),
      loadJobItems(),
      loadProcessTemplates(),
      loadEmployees(),
    ]);
  } catch (error) {
    showError(error, 'Không xoá được dữ liệu');
  } finally {
    saving.value = false;
  }
}

watch(selectedProcessId, loadStations);

onMounted(loadAll);
</script>

<style scoped>
.process-select {
  max-width: 360px;
}
.drag-handle {
  cursor: grab;
  touch-action: none;
}
.drag-handle:active {
  cursor: grabbing;
}
.drag-source {
  opacity: 0.5;
}
.drag-target td {
  border-top: 2px solid rgb(var(--v-theme-primary));
}
</style>
