<template>
  <v-card variant="flat" border class="rounded-xl lb-chart">
    <v-card-text class="pa-4">
      <div class="d-flex flex-wrap align-center ga-2 mb-3">
        <v-icon color="primary" icon="mdi-chart-timeline-variant-shimmer" />
          <div class="text-subtitle-1 font-weight-bold">
            Cân bằng chuyền theo công đoạn và nhân viên
          </div>
          <v-chip
          v-if="preparationSecondsTotal > 0"
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-clock-outline"
        >
          Tổng chuẩn bị 1 lần: {{ formatDuration(preparationSecondsTotal) }}
        </v-chip>

        <v-spacer />
        <v-switch
          v-model="showActualBars"
          class="actual-switch"
          color="primary"
          label="Hiện thực tế"
          aria-label="Hiện hoặc ẩn thanh thực tế"
          size="large"
          true-icon="mdi-check"
          false-icon="mdi-close"
          density="default"
          hide-details
          inset
        ></v-switch>
        <v-btn
          variant="tonal"
          size="small"
          color="teal"
          class="text-caption"
          prepend-icon="mdi-account-search-outline"
          :loading="mappingLoading"
          :disabled="mappingLocked"
          title="Đề xuất tên nhân lực theo công đoạn từ Danh mục nhân sự và nghiệp vụ"
          @click="$emit('map-employees')"
        >
          Đề xuất nhân lực
        </v-btn>
        <v-btn
          variant="tonal"
          size="small"
          color="success"
          class="text-caption"
          prepend-icon="mdi-file-excel-outline"
          :loading="exportLoading"
          :disabled="!chartGroups.length"
          title="Xuất bảng cân bằng chuyền theo công đoạn kèm nhân viên ra Excel"
          @click="exportExcel"
        >
          Xuất Excel
        </v-btn>
        <v-btn
          variant="tonal"
          size="small"
          color="primary"
          class="text-caption"
          prepend-icon="mdi-robot-outline"
          :loading="actualAnalysisLoading"
          :disabled="!canAnalyzeActual"
          :title="
            canAnalyzeActual
              ? 'AI đề xuất nhân lực theo thời gian thực tế'
              : 'Cần nhập đủ thời gian thực tế cho tất cả công đoạn'
          "
          @click="$emit('analyze-actual')"
        >
          AI đề xuất thời gian thực tế
        </v-btn>
        <v-btn
          variant="text"
          size="small"
          icon
          class="actual-ai-bell"
          aria-label="Mở đề xuất nhân lực AI"
          :disabled="actualAnalysisLoading"
          :title="
            hasActualAnalysis
              ? 'Mở đề xuất nhân lực đã lưu'
              : canAnalyzeActual
                ? 'Phân tích và mở đề xuất nhân lực'
                : 'Cần nhập đủ thời gian thực tế cho tất cả công đoạn'
          "
          @click="$emit('show-actual-analysis')"
        >
          <v-badge
            :content="actualAnalysisWarningCount"
            :model-value="hasActualAnalysis && actualAnalysisWarningCount > 0"
            color="error"
          >
            <v-icon
              :icon="
                hasActualAnalysis && actualAnalysisWarningCount > 0
                  ? 'mdi-bell-alert-outline'
                  : 'mdi-bell-outline'
              "
              :color="
                hasActualAnalysis && actualAnalysisWarningCount > 0
                  ? 'error'
                  : 'medium-emphasis'
              "
            />
          </v-badge>
        </v-btn>
      </div>

      <div v-if="chartGroups.length" class="chart-shell">
        <div class="gantt-scroll">
          <div ref="innerRef" class="gantt-inner">
            <!-- Trục thời gian -->
            <div class="grow-row axis-row">
              <span class="axis-spacer"></span>
              <div ref="axisRef" class="axis">
                <span
                  v-for="tick in ticks"
                  :key="tick"
                  :class="{ 'axis-tick--last': tick === scaleMax }"
                  :style="{ left: `${(tick / scaleMax) * 100}%` }"
                >
                  {{ formatTick(tick) }}
                </span>
              </div>
            </div>

            <template v-for="(card, cardIndex) in chartCards" :key="card.key">
              <section class="lb-group-card" :style="groupToneStyle(cardIndex)">
                <div class="lb-group-card-title">{{ card.groupName }}</div>

                <template v-for="group in card.groups" :key="group.key">
                  <!-- Banner công đoạn / trạm -->
                  <div
                    class="shr"
                    :class="`shr--${group.variant}`"
                    role="button"
                    tabindex="0"
                    @click="$emit('select', group.process)"
                    @keyup.enter="$emit('select', group.process)"
                  >
                    <b class="text-truncate">{{ group.station.station_name }}</b>
                    <v-chip
                      size="x-small"
                      variant="tonal"
                      :color="workTypeColor(group.process.work_type)"
                    >
                      {{ workTypeLabel(group.process.work_type) }}
                    </v-chip>
                    <v-chip
                      v-if="group.layerBadge"
                      size="x-small"
                      :color="group.layerBadgeColor"
                      variant="tonal"
                    >
                      {{ group.layerBadge }}
                    </v-chip>
                    <v-chip
                      v-if="showActualBars && group.actualIsBoth"
                      size="x-small"
                      color="deep-purple"
                      variant="tonal"
                    >
                      Thực tế · TOP
                      {{ formatNumber(group.actualTopSeconds, 1) }}s · BOTTOM
                      {{ formatNumber(group.actualBottomSeconds, 1) }}s
                    </v-chip>
                    <span
                      v-if="!group.isPreparation"
                      class="text-medium-emphasis text-truncate"
                    >
                      {{ group.process.department_name || 'Chưa gán phòng ban' }} ·
                      CT {{ formatNumber(group.station.planning_time_seconds, 1) }}s
                      · {{ group.peopleCount }}/{
                      group.station.required_manpower
                      }
                      người
                    </span>
                    <v-chip
                      v-else
                      size="x-small"
                      color="warning"
                      variant="tonal"
                    >
                      Chuẩn bị 1 lần · {{ formatDuration(group.def) }}
                    </v-chip>
                    <v-chip
                      v-if="!group.isPreparation && group.station.shortage_manpower > 0"
                      size="x-small"
                      color="error"
                      variant="tonal"
                    >
                      thiếu {{ group.station.shortage_manpower }}
                    </v-chip>
                    <v-chip
                      v-if="!group.isPreparation && targetQuantity > 0"
                      size="x-small"
                      :color="pcsColor(group)"
                      variant="tonal"
                    >
                      PCS {{ formatNumber(group.pcsCapacity, 0) }}/{{
                        formatNumber(targetQuantity, 0)
                      }}
                    </v-chip>
                    <template v-if="!group.isPreparation && group.hasOvertime">
                      <v-chip size="x-small" color="info" variant="tonal">
                        Tăng ca {{ formatDuration(group.overtimeSeconds) }}
                      </v-chip>
                      <v-btn
                        size="x-small"
                        variant="text"
                        density="compact"
                        icon="mdi-close-circle-outline"
                        title="Bỏ tăng ca"
                        :disabled="locked"
                        @click.stop="clearOvertime(group)"
                      />
                    </template>
                    <template v-if="!group.isPreparation && group.canApplyOvertime">
                      <v-menu
                        :model-value="Boolean(overtimeMenu[group.key])"
                        location="bottom end"
                        :close-on-content-click="false"
                        @update:model-value="setOvertimeMenu(group, $event)"
                      >
                        <template #activator="{ props: menuProps }">
                          <span class="d-inline-flex" @click.stop>
                            <v-chip
                              v-bind="menuProps"
                              size="x-small"
                              color="warning"
                              variant="tonal"
                            >
                              {{
                                group.hasOvertime
                                  ? 'Đề xuất tăng ca thêm'
                                  : 'Đề xuất tăng ca'
                              }}
                              {{ formatDuration(group.overtimeNeeded) }}
                            </v-chip>
                          </span>
                        </template>
                        <v-card density="compact" max-width="190">
                          <v-list density="compact" class="py-1">
                            <v-list-item
                              v-for="hours in overtimeOptions"
                              :key="hours"
                              :title="`${hours} giờ`"
                              :active="overtimeSelectedHours(group) === hours"
                              density="compact"
                              @click="chooseOvertime(group, hours)"
                            />
                          </v-list>
                          <v-divider />
                          <v-card-actions class="justify-end py-1">
                            <v-btn
                              size="small"
                              variant="tonal"
                              color="warning"
                              density="compact"
                              :disabled="locked"
                              class="text-caption"
                              @click.stop="applyOvertime(group)"
                            >
                              Áp dụng
                            </v-btn>
                          </v-card-actions>
                        </v-card>
                      </v-menu>
                    </template>
                    <v-btn
                      size="x-small"
                      variant="text"
                      density="compact"
                      icon="mdi-pencil-outline"
                      :title="
                        actualLocked
                          ? 'Không thể nhập thực tế cho kế hoạch này'
                          : 'Nhập thời gian thực tế'
                      "
                      :disabled="actualLocked"
                      @click.stop="openActual(group)"
                    />
                  </div>

                  <!-- Từng nhân viên -->
                  <div
                    v-for="person in group.people"
                    :key="`${group.key}-${person.index}`"
                    class="grow-row"
                  >
                    <span
                      class="person-label"
                      :class="{ 'person-label--ghost': person.ghost }"
                      :title="person.personDetail || person.label"
                    >
                      <v-icon
                        v-if="person.warning"
                        size="12"
                        color="error"
                        icon="mdi-alert"
                      />{{ person.label }}
                    </span>
                    <div class="track" :style="{ '--gs': gridSize }">
                      <div
                        class="win"
                        :style="{
                          left: `${group.leftPercent}%`,
                          width: `${group.widthPercent}%`,
                        }"
                      />
                      <v-tooltip
                        location="top"
                        :text="personTooltip(group, person)"
                      >
                        <template #activator="{ props: tooltipProps }">
                          <div
                            v-bind="tooltipProps"
                            class="gb"
                            :class="[
                              personClass(group, person),
                              `gb--${person.textSize}`,
                              group.isPreparation ? 'gb--prep' : '',
                              group.isBoth ? 'gb--both' : '',
                            ]"
                            :style="{
                              left: `${group.leftPercent}%`,
                              width: `${person.percent}%`,
                            }"
                            @click.stop="
                              emit('assign', {
                                process: group.process,
                                station: group.station,
                                person,
                                personIndex: person.index,
                              })
                            "
                          >
                            <template v-if="group.isBoth">
                              <span
                                class="gb-seg gb-seg--top"
                                :style="{ flexBasis: `${group.topPercent}%` }"
                              >
                                <span class="gb-seg-text">TOP {{ person.topText }}</span>
                              </span>
                              <span class="gb-seg gb-seg--bottom">
                                <span class="gb-seg-text"
                                >BOTTOM {{ person.bottomText }}</span
                                >
                              </span>
                            </template>
                            <span v-else class="gb-text">
                              {{ person.labelText }}
                            </span>
                            <i
                              v-if="!person.ghost"
                              class="hd"
                              @pointerdown.stop="startDrag($event, group, person)"
                            />
                          </div>
                        </template>
                      </v-tooltip>
                    </div>
                  </div>

                  <div
                    v-if="showActualBars && group.hasActual"
                    class="grow-row actual-row"
                  >
                    <span class="person-label person-label--actual"> Thực tế </span>
                    <div class="track" :style="{ '--gs': gridSize }">
                      <v-tooltip location="top" :text="actualTooltip(group)">
                        <template #activator="{ props: tooltipProps }">
                          <div
                            v-bind="tooltipProps"
                            class="gb gb--actual"
                            :class="[
                              `gb--${group.actualTextSize}`,
                              { 'gb--actual-warning': group.actualWarning },
                              group.actualIsBoth ? 'gb--actual-both' : '',
                            ]"
                            :style="{
                              left: `${group.leftPercent}%`,
                              width: `${group.actualPercent}%`,
                            }"
                          >
                            <span
                              v-if="group.actualWarning"
                              class="actual-warning"
                              role="button"
                              tabindex="0"
                              :title="group.actualWarningMessage"
                              @pointerdown.stop
                              @click.stop="openActualWarning"
                              @keyup.enter.stop="openActualWarning"
                            >
                              !
                            </span>
                            <template v-if="group.actualIsBoth">
                              <span
                                class="gb-seg gb-seg--top"
                                :style="{ flexBasis: `${group.actualTopPercent}%` }"
                              >
                                <span class="gb-seg-text"
                                >TOP {{ group.actualTopLabel }}</span
                                >
                              </span>
                              <span class="gb-seg gb-seg--bottom">
                                <span class="gb-seg-text"
                                >BOTTOM {{ group.actualBottomLabel }}</span
                                >
                              </span>
                            </template>
                            <span v-else class="gb-text">
                              {{ group.actualLabelText }}
                            </span>
                            <i
                              class="hd"
                              @pointerdown.stop="startActualDrag($event, group)"
                            />
                          </div>
                        </template>
                      </v-tooltip>
                    </div>
                  </div>
                </template>
              </section>
            </template>
          </div>
        </div>
      </div>

      <div v-else class="text-center py-8 text-medium-emphasis text-caption">
        <v-icon size="38" icon="mdi-chart-timeline-variant" class="mb-2" />
        <div>Chưa có công đoạn để dựng biểu đồ cân bằng chuyền.</div>
      </div>

      <div class="d-flex flex-wrap ga-4 mt-3 text-caption text-medium-emphasis">
        <span class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--primary"></span>
          Thời gian làm việc của 1 nhân viên tại 1 công đoạn
        </span>
        <span class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--top"></span>
          Định mức 2 mặt · TOP (đậm) / BOTTOM (nhạt)
        </span>
        <span class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--error"></span>
          Chưa đạt PCS/target (cần thêm người hoặc tăng ca)
        </span>
        <span class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--warning"></span>
          Kéo mép phải để kéo dài công đoạn; các công đoạn sau tự dời theo
        </span>
        <span v-if="showActualBars" class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--actual"></span>
          Thời gian thực tế (s/pcs) · dấu ! = chưa đạt target
        </span>
        <span v-if="showActualBars" class="d-flex align-center ga-1">
          <span class="legend-dot legend-dot--actual-split"></span>
          Thực tế 2 mặt · TOP (đậm) / BOTTOM (nhạt)
        </span>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { formatNumber, toNumber } from '@/utils/productionPlanning.js';
import { exportLineBalanceExcel } from '@/utils/lineBalanceExcel.js';

const props = defineProps({
  calculation: { type: Object, required: true },
  plan: { type: Object, default: () => ({}) },
  effectiveTakt: { type: Number, default: 0 },
  targetQuantity: { type: Number, default: 0 },
  actualMetrics: { type: Object, default: () => ({}) },
  actualLocked: { type: Boolean, default: false },
  actualAnalysisLoading: { type: Boolean, default: false },
  hasActualAnalysis: { type: Boolean, default: false },
  actualAnalysisWarningCount: { type: Number, default: 0 },
  mappingLoading: { type: Boolean, default: false },
  mappingLocked: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
  signature: { type: String, default: '' },
  allocations: { type: Array, default: () => [] },
  jobItems: { type: Array, default: () => [] },
});

const emit = defineEmits([
  'select',
  'assign',
  'edit-actual',
  'analyze-actual',
  'show-actual-analysis',
  'map-employees',
  'update-time',
  'apply-overtime',
  'clear-overtime',
]);

const adjustments = ref({});
const actualAdjustments = ref({});
const overtimeMenu = ref({});
const overtimeSelection = ref({});
const overtimeOptions = [1, 2, 3, 4, 5, 6, 7, 8];
const exportLoading = ref(false);
const showActualBars = ref(true);
const innerRef = ref(null);
const axisRef = ref(null);
const trackWidth = ref(0);
let resizeObserver = null;

// Đo bề rộng thực của track để chọn bước trục phù hợp (tránh nhãn chồng).
function measureTrack() {
  const node = axisRef.value;
  if (!node) return;
  const width = node.getBoundingClientRect().width;
  if (width > 0) trackWidth.value = width;
}

onMounted(() => {
  measureTrack();
  if (typeof ResizeObserver !== 'undefined' && innerRef.value) {
    resizeObserver = new ResizeObserver(() => measureTrack());
    resizeObserver.observe(innerRef.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
});

// ====== Dựng danh sách trạm/nhân viên (giống drawGantt của HTML gốc) ======
const jobGroupByName = computed(() => {
  const map = new Map();
  for (const job of props.jobItems || []) {
    const key = String(job.name || '').trim().toLowerCase();
    if (key && !map.has(key)) {
      map.set(key, String(job.group_name || '').trim());
    }
  }
  return map;
});

function groupNameOf(process) {
  const key = String(process?.process_name || '').trim().toLowerCase();
  return jobGroupByName.value.get(key) || 'Chưa phân nhóm';
}

// Đơn vị đo là GIÂY/NGƯỜI: def = CT / số người.
// offset tích luỹ theo def (mỗi trạm chiếm def giây trên trục).
const groups = computed(() => {
  const list = [];
  const counters = new Map();
  const allocationByStation = new Map();
  let offset = 0;

  for (const row of props.allocations || []) {
    const stationId = Number(row.plan_station_id);
    if (!stationId) continue;
    if (!allocationByStation.has(stationId))
      allocationByStation.set(stationId, []);
    allocationByStation.get(stationId).push(row);
  }

  for (const process of props.calculation?.processes || []) {
    for (const station of process.stations || []) {
      const allocated = Math.max(
        0,
        Math.floor(toNumber(station.allocated_manpower))
      );
      const required = Math.max(
        0,
        Math.floor(toNumber(station.required_manpower))
      );
      const isPreparation =
        String(process.work_type || '').toUpperCase() === 'PREPARATION' ||
        Number(station.is_preparation) === 1;
      const seconds = isPreparation
        ? Math.max(0, toNumber(station.one_time_seconds))
        : Math.max(0, toNumber(station.planning_time_seconds));
      const isMachine = toNumber(process.use_machine, 0) === 1;
      const barStaffing = isPreparation
        ? 1
        : isMachine
          ? 1
          : Math.max(1, allocated || required);
      const stationAllocations =
        allocationByStation.get(Number(station.plan_station_id)) || [];
      const displayedPeople = isPreparation
        ? 1
        : stationAllocations.length || allocated;
      const rows = isPreparation
        ? 1
        : Math.max(required, allocated, stationAllocations.length, 1);
      const def = seconds / barStaffing;

      const key = `${process.plan_process_id}_${
        station.station_key ?? station.plan_station_id ?? station.station_name
      }`;

      const people = Array.from({ length: rows }, (_, index) => {
        const allocation = stationAllocations[index] || null;
        const isGhost = index >= displayedPeople;
        const keepPlaceholder = !allocation && index < allocated;
        const placeholder = nextPersonLabel(counters, process);
        const label = isPreparation
          ? 'Chuẩn bị 1 lần'
          : allocation
            ? allocation.employee_name || allocation.employee_id
            : keepPlaceholder
              ? placeholder
              : 'Chưa có người';
        const personDetail = allocation
          ? [
              allocation.employee_name || '',
              allocation.employee_id ? `Mã: ${allocation.employee_id}` : '',
              allocation.note || '',
              toNumber(allocation.is_dual) ? 'Kiêm 2 vị trí' : '',
              toNumber(allocation.cross_department) ? 'Chéo phòng ban' : '',
              allocation.mapping_warning || '',
            ]
              .filter(Boolean)
              .join(' · ')
          : '';
        return {
          index,
          ghost: isGhost,
          placeholder: keepPlaceholder,
          label,
          employeeName: allocation?.employee_name || '',
          employeeCode: allocation?.employee_id || '',
          personDetail,
          warning: Boolean(allocation?.mapping_warning),
          warningText: allocation?.mapping_warning || '',
          duration: 0,
          percent: 0,
          labelText: '',
          textSize: 'md',
        };
      });

      list.push({
        key,
        process,
        station,
        def,
        groupName: groupNameOf(process),
        barStaffing,
        start: offset,
        isMachine,
        isPreparation,
        peopleCount: isPreparation ? 1 : allocated,
        requiredCount: isPreparation ? 0 : required,
        people,
        variant: isPreparation ? 'prep' : 'ok',
      });

      offset += def;
    }
  }

  const groupOrder = [];
  const byGroup = new Map();
  for (const item of list) {
    if (!byGroup.has(item.groupName)) {
      byGroup.set(item.groupName, []);
      groupOrder.push(item.groupName);
    }
    byGroup.get(item.groupName).push(item);
  }
  const sorted = groupOrder.flatMap((name) =>
    byGroup
      .get(name)
      .sort((a, b) => Number(b.isPreparation) - Number(a.isPreparation)),
  );
  let start = 0;
  for (const group of sorted) {
    group.start = start;
    start += group.def;
  }
  return sorted;
});

function nextPersonLabel(counters, process) {
  const processKey = process.plan_process_id ?? process.process_id ?? 'x';
  const current = (counters.get(processKey) || 0) + 1;
  counters.set(processKey, current);
  const prefix = String(process.process_name || processKey)
    .replace(/\s+/g, '')
    .slice(0, 6)
    .toUpperCase();
  return `NV ${prefix}-${String(current).padStart(2, '0')}`;
}

// ====== Trục thời gian ======
// Quy trình sử dụng máy chiếm đúng thời gian đã kéo; các trạm sau dịch theo.
const totalSeconds = computed(() => {
  let cursor = 0;
  for (const group of groups.value) {
    const duration = adjustedDuration(group);
    cursor += Math.max(0, duration || group.def);
  }
  return cursor;
});

function processKeyOf(process) {
  return String(
    process?.plan_process_id ?? process?.process_id ?? process?.id ?? ''
  );
}

const actualEndSeconds = computed(() => {
  if (!showActualBars.value) return 0;
  let max = 0;
  for (const group of groups.value) {
    const actual =
      props.actualMetrics?.byProcess?.[processKeyOf(group.process)] || null;
    const seconds = toNumber(actual?.actual_seconds, 0);
    if (!actual?.hasActual || seconds <= 0) continue;
    max = Math.max(max, group.start + seconds);
  }
  return max;
});

const AXIS_STEPS = [
  5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000,
];

// Khoảng cách tối thiểu giữa 2 nhãn trục (px) để chữ không chồng lên nhau.
// Nhãn trục rộng tối đa ~40px và được neo giữa → cần G ≥ 1.5 × W + lề an toàn.
const MIN_TICK_GAP = 72;

const scaleMax = computed(() => {
  const raw = Math.max(
    totalSeconds.value * 1.05,
    actualEndSeconds.value * 1.05,
    100
  );
  const steps = [50, 100, 200, 250, 500, 1000, 2000, 5000, 10000];
  const step = steps.find((item) => raw / item <= 12) || 10000;
  return Math.ceil(raw / step) * step;
});

// Bước trục: ưu tiên bước nhỏ nhất mà các nhãn vẫn không chồng nhau,
// đồng thời chia hết scaleMax để nhãn cuối luôn nằm đúng mép phải.
const stepSize = computed(() => {
  const total = scaleMax.value;
  const width = trackWidth.value;

  if (width <= 0) {
    const fallback = [50, 100, 200, 250, 500, 1000, 2000, 5000];
    return fallback.find((item) => total / item <= 12) || 1000;
  }

  const maxTicks = Math.max(2, Math.floor(width / MIN_TICK_GAP));
  const byGap = AXIS_STEPS.find((item) => total / item <= maxTicks) || 20000;

  // Bước phải chia hết scaleMax (nhãn cuối đúng mép phải)
  const divides = AXIS_STEPS.filter(
    (item) => item >= byGap && total % item === 0
  );
  const step = divides[0] || byGap;

  // Nhãn neo giữa (transform -30%) nên mép phải vượt 30% bề rộng nhãn.
  // Nếu chưa đủ lề, dời sang bước lớn hơn để không bị cắt/chồng.
  const needed = Math.ceil((width * 0.7) / total);
  let finalStep = step;
  while (finalStep < needed && AXIS_STEPS.includes(finalStep * 2)) {
    finalStep *= 2;
  }
  return finalStep;
});

const ticks = computed(() => {
  const step = stepSize.value;
  const result = [];
  for (let value = 0; value <= scaleMax.value; value += step) {
    result.push(value);
  }
  return result;
});

const gridSize = computed(
  () => `${(stepSize.value / scaleMax.value) * 100}% 100%`
);

// ====== Dựng thời gian, PCS và tăng ca theo từng công đoạn ======
const resolvedGroups = computed(() => {
  const list = groups.value.map((item) => ({
    ...item,
    people: item.people.map((person) => ({ ...person })),
  }));
  const target = toNumber(props.targetQuantity, 0);
  const netAvailable = toNumber(props.calculation?.net_available_seconds, 0);
  const efficiencyPercent = toNumber(props.plan?.efficiency_percent, 100);

  let cursor = 0;
  for (const group of list) {
    group.start = cursor;

    const layerTimes = group.process?.layer_times || null;
    const scope = String(
      layerTimes?.scope || group.process?.layer_scope || 'SINGLE'
    ).toUpperCase();
    const topSeconds = toNumber(layerTimes?.top_seconds, 0);
    const bottomSeconds = toNumber(layerTimes?.bottom_seconds, 0);
    const layerTotal = toNumber(
      layerTimes?.total_seconds,
      toNumber(group.station.planning_time_seconds, 0)
    );
    group.isBoth =
      !group.isPreparation && scope === 'BOTH' && topSeconds + bottomSeconds > 0;
    group.topPercent = group.isBoth
      ? (topSeconds / (topSeconds + bottomSeconds)) * 100
      : 100;
    if (group.isPreparation) {
      group.layerBadge = '';
      group.layerBadgeColor = 'grey';
    } else if (scope === 'BOTH' && layerTimes) {
      group.layerBadge = `2 mặt · TOP ${formatNumber(topSeconds, 0)}s · BOTTOM ${formatNumber(bottomSeconds, 0)}s`;
      group.layerBadgeColor = 'info';
    } else if (scope === 'TOP' || scope === 'BOTTOM') {
      group.layerBadge = `${scope} ${formatNumber(layerTotal, 0)}s`;
      group.layerBadgeColor = scope === 'TOP' ? 'primary' : 'secondary';
    } else if (scope === 'SINGLE') {
      group.layerBadge = `Toàn board ${formatNumber(layerTotal, 0)}s`;
      group.layerBadgeColor = 'grey';
    } else {
      group.layerBadge = '';
      group.layerBadgeColor = 'grey';
    }

    const duration = adjustedDuration(group);
    group.people.forEach((person) => {
      person.duration = duration;
      person.percent = Math.max(
        0,
        Math.min(100, (duration / scaleMax.value) * 100)
      );
      person.textSize = personSizeClass(person.percent);
      person.labelText = `${Math.round(duration)}s`;
      if (group.isBoth) {
        const topPart = duration * (group.topPercent / 100);
        person.topText = `${Math.round(topPart)}s`;
        person.bottomText = `${Math.round(duration - topPart)}s`;
      } else {
        person.topText = '';
        person.bottomText = '';
      }
    });

    const span = group.people.length
      ? Math.max(...group.people.map((person) => person.duration))
      : group.def;
    group.span = span;
    group.leftPercent = (group.start / scaleMax.value) * 100;
    group.widthPercent = Math.max(
      0.5,
      Math.min(100, (Math.max(span, 0) / scaleMax.value) * 100)
    );

    const hasShortage = toNumber(group.station.shortage_manpower) > 0;
    group.pcsCapacity = toNumber(group.station.actual_capacity_quantity, 0);
    group.pcsTarget = target;
    group.pcsOk = target <= 0 || group.pcsCapacity + 0.5 >= target;
    group.variant = group.isPreparation
      ? 'prep'
      : hasShortage || !group.pcsOk
        ? 'er'
        : 'ok';

    const processKey = processKeyOf(group.process);
    const actual = props.actualMetrics?.byProcess?.[processKey] || null;
    group.actualSeconds = toNumber(actual?.actual_seconds, 0);
    group.actualTopSeconds = toNumber(actual?.actual_top_seconds, 0);
    group.actualBottomSeconds = toNumber(actual?.actual_bottom_seconds, 0);
    group.actualGoodQuantity = toNumber(actual?.good_quantity, 0);
    group.hasActual = Boolean(actual?.hasActual) && group.actualSeconds > 0;
    group.actualIsBoth =
      scope === 'BOTH' &&
      group.hasActual &&
      group.actualTopSeconds + group.actualBottomSeconds > 0;
    group.actualTopPercent = group.actualIsBoth
      ? (group.actualTopSeconds /
          (group.actualTopSeconds + group.actualBottomSeconds)) *
        100
      : 100;

    const actualOverride = actualAdjustments.value[group.key];
    const actualSeconds =
      actualOverride != null
        ? Math.max(0.1, Number(actualOverride))
        : group.actualSeconds;
    group.actualProcessSeconds = actualSeconds;
    group.actualPercent = Math.max(
      0,
      Math.min(100, (actualSeconds / scaleMax.value) * 100)
    );
    group.actualTextSize = personSizeClass(group.actualPercent);
    group.actualLabelText = `${Math.round(actualSeconds)}s`;
    if (group.actualIsBoth) {
      const topPart = actualSeconds * (group.actualTopPercent / 100);
      group.actualTopLabel = `${Math.round(topPart)}s`;
      group.actualBottomLabel = `${Math.round(actualSeconds - topPart)}s`;
    } else {
      group.actualTopLabel = '';
      group.actualBottomLabel = '';
    }
    group.actualWarning = actual?.meets_target === false;
    group.actualWarningMessage = group.actualWarning
      ? buildActualWarningMessage(actual)
      : '';

    const allocated = toNumber(group.station.allocated_manpower, 0);
    const parallel = Math.max(
      1,
      Math.trunc(toNumber(group.station.parallel_capacity, 1)) || 1
    );
    const efficiency = group.isMachine ? 1 : efficiencyPercent / 100;
    const seconds = toNumber(group.station.planning_time_seconds, 0);
    const overtimeSeconds = Math.max(
      0,
      toNumber(group.station.overtime_seconds, 0)
    );
    const neededAvailable =
      target > 0 && allocated > 0 && seconds > 0 && efficiency > 0
        ? (target * seconds) / (allocated * parallel * efficiency)
        : 0;
    const overtimeNeeded = Math.max(
      0,
      Math.ceil((neededAvailable - netAvailable) / 300) * 300
    );

    group.overtimeSeconds = overtimeSeconds;
    group.hasOvertime = overtimeSeconds > 0;
    group.overtimeNeeded = overtimeNeeded;
    group.canApplyOvertime =
      !props.locked &&
      allocated > 0 &&
      !group.pcsOk &&
      overtimeNeeded > 0;

    cursor += span;
  }

  return list;
});

const chartGroups = computed(() => resolvedGroups.value);

const GROUP_TONES = [
  '#2563eb',
  '#0d9488',
  '#7c3aed',
  '#d97706',
  '#db2777',
  '#0891b2',
];

function groupToneStyle(index) {
  const color = GROUP_TONES[index % GROUP_TONES.length];
  return { '--lb-group-color': color, '--lb-group-bg': `${color}14` };
}

const chartCards = computed(() => {
  const cards = [];
  for (const group of chartGroups.value) {
    let card = cards[cards.length - 1];
    if (!card || card.groupName !== group.groupName) {
      card = {
        key: `card-${group.groupName}`,
        groupName: group.groupName,
        groups: [],
      };
      cards.push(card);
    }
    card.groups.push(group);
  }
  return cards;
});

const preparationSecondsTotal = computed(() =>
  Math.max(0, toNumber(props.calculation?.preparation_seconds_total, 0))
);

async function exportExcel() {
  if (!chartGroups.value.length) return;
  exportLoading.value = true;
  try {
    await exportLineBalanceExcel({
      plan: props.plan,
      groups: chartGroups.value,
      effectiveTakt: props.effectiveTakt,
      targetQuantity: props.targetQuantity,
      actualMetrics: props.actualMetrics,
    });
  } finally {
    exportLoading.value = false;
  }
}

const canAnalyzeActual = computed(
  () =>
    Boolean(props.actualMetrics?.complete) &&
    toNumber(props.targetQuantity, 0) > 0
);

watch(
  () => props.signature,
  () => {
    adjustments.value = {};
    actualAdjustments.value = {};
    overtimeMenu.value = {};
  }
);

watch(
  () => props.actualMetrics,
  () => {
    actualAdjustments.value = {};
  }
);

function openActual(group) {
  if (props.actualLocked) return;
  emit('edit-actual', {
    process: group.process,
    station: group.station,
  });
}

function adjustedDuration(group) {
  const override = adjustments.value[group.key];
  if (override != null) return Math.max(5, Number(override));
  return group.def;
}

function personClass(group, person) {
  if (group.isPreparation) return '';
  if (person.ghost) return 'gb--ghost';
  if (!group.pcsOk) return 'gb--ex';
  return '';
}

// Cỡ chữ theo bề rộng thanh (thanh càng hẹp chữ càng nhỏ)
function personSizeClass(percent) {
  if (percent >= 18) return 'md';
  if (percent >= 10) return 'sm';
  if (percent >= 6) return 'xs';
  return 'xxs';
}

function personTooltip(group, person) {
  if (person.ghost) {
    return person.placeholder
      ? 'Chưa mapping được nhân sự, giữ tên tạm'
      : 'Chưa phân bổ nhân lực cho công đoạn này';
  }
  const parts = [
    person.label,
    `Tổng ${formatNumber(person.duration, 1)}s`,
    `cần ${group.station.required_manpower} người`,
    `PCS ${formatNumber(group.pcsCapacity, 0)}/${formatNumber(
      group.pcsTarget,
      0
    )}`,
  ];
  const layerTimes = group.process?.layer_times;
  if (group.isBoth && layerTimes) {
    parts.push(
      `TOP ${formatNumber(layerTimes.top_seconds, 0)}s · BOTTOM ${formatNumber(layerTimes.bottom_seconds, 0)}s`
    );
  }
  return parts.join(' · ');
}

function buildActualWarningMessage(actual) {
  const target = toNumber(props.targetQuantity, 0);
  const ownCapacity = toNumber(actual?.own_actual_capacity, 0);
  if (actual?.use_machine) {
    return `Công đoạn máy chỉ đạt ${formatNumber(ownCapacity, 0)}/${formatNumber(target, 0)} pcs, không thể tăng người.`;
  }
  const missing = Math.max(
    0,
    toNumber(actual?.required_staff, 0) - toNumber(actual?.current_staff, 0)
  );
  return missing > 0
    ? `Cần thêm ${missing} người để đạt target (hiện ${formatNumber(ownCapacity, 0)}/${formatNumber(target, 0)} pcs).`
    : `Năng lực thực tế ${formatNumber(ownCapacity, 0)}/${formatNumber(target, 0)} pcs chưa đạt target.`;
}

function openActualWarning() {
  if (props.hasActualAnalysis) {
    emit('show-actual-analysis');
  } else if (canAnalyzeActual.value) {
    emit('analyze-actual');
  }
}

function actualTooltip(group) {
  const actual =
    props.actualMetrics?.byProcess?.[processKeyOf(group.process)] || null;
  const parts = [
    `Thực tế · Tổng ${formatNumber(group.actualProcessSeconds, 1)}s/pcs`,
  ];
  if (group.actualIsBoth) {
    parts.push(
      `TOP ${formatNumber(group.actualTopSeconds, 1)}s · BOTTOM ${formatNumber(
        group.actualBottomSeconds,
        1
      )}s`
    );
  }
  if (actual?.current_staff != null) {
    parts.push(`${actual.current_staff} người hiện tại`);
  }
  if (actual?.required_staff != null) {
    parts.push(`cần ${actual.required_staff} người`);
  }
  if (actual?.own_actual_capacity != null) {
    parts.push(`năng lực ${formatNumber(actual.own_actual_capacity, 0)} pcs`);
  }
  if (group.actualWarning) parts.push(group.actualWarningMessage);
  parts.push('kéo mép phải để so sánh');
  return parts.join(' · ');
}

function workTypeLabel(value) {
  const labels = {
    MACHINE: 'Sử dụng máy',
    PREPARATION: 'Chuẩn bị',
  };
  return labels[String(value || '').toUpperCase()] || 'Thủ công';
}

function workTypeColor(value) {
  const colors = {
    MACHINE: 'secondary',
    PREPARATION: 'warning',
  };
  return colors[String(value || '').toUpperCase()] || 'primary';
}

function formatTick(value) {
  if (value >= 60) return `${formatNumber(value / 60, 1)}m`;
  return `${formatNumber(value, 0)}s`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(toNumber(seconds, 0)));
  if (total >= 3600) {
    return `${formatNumber(total / 3600, total % 3600 === 0 ? 0 : 1)}h`;
  }
  if (total >= 60) return `${Math.ceil(total / 60)}m`;
  return `${total}s`;
}

function pcsColor(group) {
  if (!group.pcsTarget) return 'grey';
  if (group.pcsOk) return 'success';
  if (group.pcsCapacity >= group.pcsTarget * 0.9) return 'warning';
  return 'error';
}

function overtimeSelectedHours(group) {
  return overtimeSelection.value[group.key] || 1;
}

function setOvertimeMenu(group, value) {
  overtimeMenu.value = {
    ...overtimeMenu.value,
    [group.key]: Boolean(value),
  };
}

function chooseOvertime(group, hours) {
  overtimeSelection.value = {
    ...overtimeSelection.value,
    [group.key]: hours,
  };
}

function applyOvertime(group) {
  if (props.locked || !group) return;
  const hours = overtimeSelectedHours(group);
  if (hours < 1) return;
  setOvertimeMenu(group, false);
  emit('apply-overtime', {
    process: group.process,
    seconds: hours * 3600,
  });
}

function clearOvertime(group) {
  if (props.locked || !group) return;
  emit('clear-overtime', { process: group.process });
}

function setAdjustment(key, value) {
  adjustments.value = {
    ...adjustments.value,
    [key]: value,
  };
}

function setActualAdjustment(key, value) {
  actualAdjustments.value = {
    ...actualAdjustments.value,
    [key]: value,
  };
}

function startDrag(event, group, person) {
  if (props.locked || person.ghost) return;

  const track = event.currentTarget?.closest('.track');
  const trackWidth = track?.getBoundingClientRect().width || 1;
  const startX = event.clientX;
  const startDuration = person.duration;
  let latestDuration = startDuration;

  const onMove = (moveEvent) => {
    const delta = ((moveEvent.clientX - startX) / trackWidth) * scaleMax.value;
    const next = Math.max(
      5,
      Math.min(Math.round(startDuration + delta), scaleMax.value - group.start)
    );
    latestDuration = next;
    setAdjustment(group.key, next);
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (latestDuration === startDuration) return;
    emit('update-time', {
      process: group.process,
      seconds: latestDuration * Math.max(1, group.barStaffing || 1),
    });
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

function startActualDrag(event, group) {
  if (!group.hasActual) return;

  const track = event.currentTarget?.closest('.track');
  const trackWidth = track?.getBoundingClientRect().width || 1;
  const startX = event.clientX;
  const startDuration = group.actualProcessSeconds;
  const maxDuration = Math.max(0.1, scaleMax.value - group.start);

  const onMove = (moveEvent) => {
    const delta = ((moveEvent.clientX - startX) / trackWidth) * scaleMax.value;
    const next = Math.max(0.1, Math.min(startDuration + delta, maxDuration));
    setActualAdjustment(group.key, Math.round(next * 10) / 10);
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}
</script>

<style scoped>
.actual-switch {
  flex: 0 0 auto;
  margin-inline: 0;
}

.actual-switch :deep(.v-label) {
  font-size: 0.78rem;
  font-weight: 600;
}

.chart-shell {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  overflow: hidden;
}

/* Bảng màu thống nhất cho toàn bộ line balance chart */
.lb-chart {
  --lb-primary: #2563eb;
  --lb-top: #1d4ed8;
  --lb-bottom: #60a5fa;
  --lb-bottom-ink: #0f172a;
  --lb-actual: #7c3aed;
  --lb-actual-top: #6d28d9;
  --lb-actual-bottom: #a78bfa;
  --lb-actual-bottom-ink: #0f172a;
  --lb-error: #dc2626;
  --lb-error-top: #b91c1c;
  --lb-error-bottom: #f87171;
  --lb-warning: #d97706;
  --lb-success: #059669;
  --lb-muted: #64748b;
}

.gantt-scroll {
  overflow-x: hidden;
  padding: 10px 12px 12px;
}

.gantt-inner {
  display: block;
  width: 100%;
}

/* Hàng: cột trái = nhãn, cột phải = track thời gian */
.grow-row {
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  margin: 3px 0;
}

.axis-row {
  margin-bottom: 6px;
}

.actual-row {
  margin: 2px 0 7px;
}

.person-label--actual {
  color: var(--lb-actual);
  font-weight: 700;
}

.axis-spacer {
  display: block;
}

.axis {
  position: relative;
  height: 18px;
  font-size: 0.62rem;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.axis span {
  position: absolute;
  transform: translateX(-30%);
  white-space: nowrap;
}

.axis span:first-child {
  transform: none;
}

/* Nhãn cuối neo mép phải để không bị cắt khi khung vừa màn hình */
.axis .axis-tick--last {
  transform: translateX(-100%);
}

/* Track có nét lưới dọc theo bước thời gian */
.track {
  position: relative;
  height: 26px;
  background-image: linear-gradient(
    to right,
    rgba(var(--v-border-color), var(--v-border-opacity)) 1px,
    transparent 1px
  );
  background-size: var(--gs, 10% 100%);
  border-radius: 4px;
}

.win {
  position: absolute;
  top: 0;
  bottom: 0;
  background: rgba(37, 99, 235, 0.14);
  border-radius: 4px;
}

/* Thanh nhân viên */
.gb {
  position: absolute;
  top: 3px;
  height: 20px;
  border-radius: 5px;
  background: var(--lb-primary);
  color: #fff;
  font-size: 0.78rem;
  line-height: 20px;
  /* padding phải ≥ 6px để dành chỗ cho handle kéo mép phải (.hd) */
  padding: 0 7px 0 4px;
  overflow: hidden;
  white-space: nowrap;
  cursor: pointer;
  touch-action: none;
}

/* Thanh thời gian của nhân viên: nhấn để chọn nhân sự */
.gb:not(.gb--actual):hover {
  filter: brightness(1.06);
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
}

.gb-text {
  display: block;
  overflow: hidden;
  text-overflow: clip;
  pointer-events: none;
}

/* Thu nhỏ chữ khi thanh hẹp */
.gb--md {
  font-size: 0.78rem;
}

.gb--sm {
  font-size: 0.72rem;
  padding: 0 7px 0 3px;
}

.gb--xs {
  font-size: 0.64rem;
  padding: 0 7px 0 2px;
}

.gb--xxs {
  font-size: 0.56rem;
  padding: 0 7px 0 1px;
}

/* ===== Thanh tách TOP/BOTTOM: 2 đoạn flex, mỗi đoạn nền riêng ===== */
.gb--both,
.gb--actual-both {
  display: flex;
  padding: 0;
  background: transparent;
}

.gb-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  line-height: 20px;
  padding: 0 3px;
  pointer-events: none;
}

.gb-seg--top {
  flex: 0 0 auto;
}

.gb-seg--bottom {
  flex: 1 1 0;
  padding-right: 9px;
}

.gb-seg-text {
  display: block;
  overflow: hidden;
  text-overflow: clip;
  white-space: nowrap;
}

/* Định mức: họ xanh dương, TOP đậm - BOTTOM nhạt */
.gb--both .gb-seg--top {
  background: var(--lb-top);
}

.gb--both .gb-seg--bottom {
  background: var(--lb-bottom);
  color: var(--lb-bottom-ink);
}

/* Định mức lỗi: họ đỏ, vẫn tách mặt */
.gb--both.gb--ex .gb-seg--top {
  background: var(--lb-error-top);
}

.gb--both.gb--ex .gb-seg--bottom {
  background: var(--lb-error-bottom);
  color: var(--lb-bottom-ink);
}

.gb--ex {
  background: var(--lb-error);
}

.gb--prep {
  background: var(--lb-warning);
  color: #1f1300;
}

.gb--ghost {
  background: transparent;
  border: 2px dashed var(--lb-error);
  color: var(--lb-error);
  line-height: 18px;
  cursor: default;
}

/* Thực tế: họ tím, TOP đậm - BOTTOM nhạt */
.gb--actual {
  background: var(--lb-actual);
  box-shadow:
    0 0 0 1px rgba(124, 58, 237, 0.35),
    0 0 10px rgba(124, 58, 237, 0.45);
}

.gb--actual-both {
  background: transparent;
}

.gb--actual-both .gb-seg--top {
  background: var(--lb-actual-top);
}

.gb--actual-both .gb-seg--bottom {
  background: var(--lb-actual-bottom);
  color: var(--lb-actual-bottom-ink);
}

.gb--actual-both.gb--actual-warning .gb-seg--top {
  background: var(--lb-error-top);
}

.gb--actual-both.gb--actual-warning .gb-seg--bottom {
  background: var(--lb-error-bottom);
  color: var(--lb-bottom-ink);
}

.gb--actual-both.gb--actual-warning {
  box-shadow:
    0 0 0 1px rgba(220, 38, 38, 0.6),
    0 0 10px rgba(220, 38, 38, 0.5);
}

.gb--actual .hd {
  background: rgba(255, 255, 255, 0.4);
}

.gb--actual-warning .gb-text {
  padding-left: 14px;
}

.gb--actual-warning.gb--actual-both .gb-seg--top {
  padding-left: 18px;
}

/* Ghost: giữ viền nét đứt, không tô nền cho các đoạn */
.gb--ghost .gb-seg {
  background: transparent;
  color: var(--lb-error);
}

.actual-warning {
  position: absolute;
  left: 3px;
  top: 3px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  color: var(--lb-error);
  font-size: 0.62rem;
  font-weight: 900;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 0 0 1px rgba(220, 38, 38, 0.5);
}

/* Handle kéo mép phải: mỏng lại, nằm trong padding phải đã dành riêng */
.hd {
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 6px;
  cursor: ew-resize;
  background: rgba(0, 0, 0, 0.24);
  touch-action: none;
}

.hd:hover {
  background: rgba(0, 0, 0, 0.5);
}

.lb-group-card {
  margin: 12px 0 0;
  border: 1px solid var(--lb-group-color);
  border-radius: 10px;
  overflow: hidden;
}

.lb-group-card-title {
  padding: 6px 10px;
  background: var(--lb-group-bg);
  color: var(--lb-group-color);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-align: center;
}

.lb-group-card .shr:first-of-type {
  margin-top: 6px;
}

/* Banner trạm */
.shr {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding: 4px 8px;
  border-left: 4px solid var(--lb-success);
  border-radius: 0 6px 6px 0;
  background: rgba(var(--v-theme-on-surface), 0.03);
  font-size: 0.75rem;
  cursor: pointer;
}

.shr--er {
  border-left-color: var(--lb-error);
}

.shr--prep {
  border-left-color: var(--lb-warning);
  background: rgba(217, 119, 6, 0.1);
}

.shr b {
  font-size: 0.78rem;
}

/* Nhãn nhân viên */
.person-label {
  font-size: 0.68rem;
  color: rgba(var(--v-theme-on-surface), 0.65);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.person-label--ghost {
  color: var(--lb-error);
}

/* Legend */
.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
}

.legend-dot--primary {
  background: var(--lb-primary);
}

.legend-dot--top {
  background: linear-gradient(to right, var(--lb-top) 50%, var(--lb-bottom) 50%);
}

.legend-dot--error {
  background: var(--lb-error);
}

.legend-dot--warning {
  background: var(--lb-warning);
}

.legend-dot--actual {
  background: var(--lb-actual);
}

.legend-dot--actual-split {
  background: linear-gradient(
    to right,
    var(--lb-actual-top) 50%,
    var(--lb-actual-bottom) 50%
  );
}
</style>
