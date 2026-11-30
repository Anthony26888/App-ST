# Production Planning & Line Balancing – Implementation Audit

## 1. Scope

Module mới: **Production Planning & Line Balancing** cho App-ST ERP.

- UI reference: `/Users/anthony/Downloads/production-board-2.html`
- Business reference: `/Users/anthony/Downloads/PRODUCTION-PLANNING-PLAN.md`
- Giao diện tiếng Việt, múi giờ `Asia/Ho_Chi_Minh`.
- Lập kế hoạch theo **ngày / ca**, không lập lịch theo từng giờ.
- Không thay thế `PlanManufacture`, `Summary`, `ManufactureCounting`.

## 2. Repository audit

### Backend

- Runtime: Node.js + Express 4.21.
- Database: SQLite qua `sqlite3`, callback style.
- File DB mặc định: `backend/database.db`, có thể override bằng `DB_PATH`.
- `PRAGMA foreign_keys = ON` đã được bật trong `backend/database.js`.
- Realtime: Socket.IO.
- Auth: session token qua headers `X-Username` + `X-Session-Token`.
- Middleware hiện có:
  - `requireAuthStrict`
  - `requireAdmin`
  - `requirePlanningWriter` (Phase 6): Admin + Quản lý tổng/sản xuất/kĩ thuật/QC + Nhân viên
  - `requirePlanningApprover` (Phase 6): Admin + Quản lý tổng/sản xuất/kĩ thuật/QC
- Phân quyền module-level: mọi API ghi (tạo/sửa/xoá/master data/duyệt) đi qua
  `requirePlanningWriter` hoặc `requirePlanningApprover`; API đọc dùng `requireAuthStrict`.
- Route pattern phổ biến:
  - `app.use("/api/<Domain>/<Module>", Routes(io))`
  - routes factory: `module.exports = (io) => { ... }`
  - controller factory: `module.exports = (io) => ({ ... })`
- Frontend gọi API bằng `VITE_API_URL`, ví dụ `http://localhost:3000/api`, nên URL thật là `/api/<Domain>/<Module>/...`.

### Frontend

- Vue 3 + Vuetify 3 + Vite.
- Router thủ công trong `frontend/src/router/index.js`.
- Menu và quyền hiển thị section nằm trong `frontend/src/composables/useMenuPermissions.js`.
- Theme light/dark đã có sẵn trong `frontend/src/plugins/vuetify.js`:
  - `primary: #2563EB`
  - `success`
  - `warning`
  - `error`
  - `surface`
  - `background`
- Component UI dùng chung:
  - `Page-Header.vue`
  - `Card-Statistic.vue`
  - `BaseDialog.vue`
  - `AppDataTable.vue`
  - `Input-Field.vue`
  - `Input-Select.vue`
  - `Button-*`
  - `Snackbar-*`
- Chart.js đã có sẵn, nhưng chart line balancing sẽ dùng custom CSS bar để hỗ trợ kéo chỉnh từng thanh.
- Frontend `.env`:
  - `VITE_API_URL=http://localhost:3000/api`
  - `VITE_SOCKET_URL=http://localhost:3000`

### Existing data mapping

> Lưu ý (cập nhật sau yêu cầu "nhập tay toàn bộ"): form Tạo kế hoạch **không** dùng
> dropdown đơn hàng nữa. `customer_name` và `order_name` được nhập tay và lưu
> trực tiếp vào `production_plans`. Các bảng `ProductDetails` / `Customers` /
> `PurchaseOrders` vẫn dùng cho module khác, nhưng kế hoạch sản xuất không bắt
> buộc gắn `order_id` (cột này nullable).

| Logical entity | Hiện có trong App-ST | Quyết định |
|---|---|---|
| Orders | `PurchaseOrders`, `ProductDetails` | Tái sử dụng làm nguồn đơn hàng. |
| Product | `ProductDetails.ProductDetail` | Không tạo bảng product mới trong phase này. |
| Customer | `Customers` | Tái sử dụng. |
| Machine | `Machine` | Tái sử dụng. |
| User | `Users` | Tái sử dụng cho audit/created_by. |
| Department | Không có bảng phòng ban | Tạo bảng module riêng. |
| Employee | Không có bảng nhân viên | Phase đầu dùng allocation slot; bảng nhân viên để phase sau. |
| Shift | Không có bảng ca | `shift_id` nullable, phase sau mở rộng. |
| Legacy production | `PlanManufacture`, `ManufactureCounting`, `Summary` | Không dùng làm master data của module mới. |

## 3. UI mapping – production-board-2.html

File HTML sẽ được dịch sang Vuetify, không copy CSS thuần.

| HTML | App-ST UI |
|---|---|
| `card` | `v-card rounded-xl border elevation="0" color="surface"` |
| `badge` | `v-chip variant="tonal" size="small"` |
| numeric input | `v-text-field type="number"` |
| segmented control | `v-btn-toggle` |
| table | `v-table density="comfortable"` |
| workforce bar | `v-progress-linear rounded` |
| status ok / warning / error | `success` / `warning` / `error` |

Layout màn chi tiết:

1. Header kế hoạch.
2. Config panel.
3. KPI cards.
4. Dòng chảy sản xuất.
5. Process detail panel.
6. Line balancing chart.
7. So sánh kịch bản số giờ.
8. Nhân lực theo phòng ban.
9. Ghi chú demo/cảnh báo.

## 4. Data model đề xuất

Các bảng mới, dùng `CREATE TABLE IF NOT EXISTS`.

### `production_departments`

- `id`
- `code`
- `name`
- `is_active`
- `created_at`
- `updated_at`

### `production_processes`

- `id`
- `code`
- `name`
- `description`
- `department_id` nullable
- `is_active`
- `created_at`
- `updated_at`

### `production_stations`

- `id`
- `process_id`
- `code`
- `name`
- `sequence`
- `standard_time_seconds`
- `reference_actual_seconds`
- `manual_time_seconds`
- `machine_time_seconds`
- `setup_time_seconds`
- `batch_size` nullable
- `measurement_mode` (`PER_PCS`, `BATCH`)
- `machine_id` nullable
- `parallel_capacity`
- `is_active`
- `created_at`
- `updated_at`

### `production_plans`

- `id`
- `plan_code`
- `order_id` nullable, tham chiếu `ProductDetails.id` (kế hoạch nhập tay để null)
- `order_code`
- `product_name`
- `customer_name` — tên khách hàng nhập tay
- `order_name` — tên đơn hàng nhập tay
- `shift_name` — ca làm việc (nhập tay, liên kết `production_shifts` qua `shift_id`)
- `is_demo` — đánh dấu dữ liệu demo (UI hiện nhãn `Demo`)
- `order_quantity`
- `period_type` (`DAY`, `SHIFT`)
- `production_date`
- `shift_id` nullable
- `target_quantity`
- `basis_mode` (`STANDARD`, `ACTUAL`)
- `gross_available_seconds`
- `break_seconds`
- `planned_nonproduction_seconds`
- `net_available_seconds`
- `efficiency_percent`
- `takt_time_seconds`
- `effective_takt_seconds`
- `capacity_quantity`
- `status`
- `feasibility_status`
- `created_by`
- `approved_by` nullable
- `approved_at` nullable
- `created_at`
- `updated_at`

### `production_plan_departments`

Snapshot nhân lực khả dụng theo plan:

- `id`
- `plan_id`
- `department_id`
- `available_manpower`
- `created_at`
- `updated_at`

### `production_plan_processes`

Snapshot process trong plan:

- `id`
- `plan_id`
- `process_id`
- `department_id` nullable
- `sequence`
- `planned_quantity`
- `planned_manpower`
- `manual_manpower` nullable
- `actual_total_seconds_per_pcs` nullable
- `capacity_quantity`
- `status`
- `notes`
- `created_at`
- `updated_at`

### `production_plan_stations`

Snapshot station trong plan:

- `id`
- `plan_id`
- `plan_process_id`
- `station_id`
- `sequence`
- `standard_time_seconds`
- `reference_actual_seconds`
- `parallel_capacity` (số máy song song tại trạm)
- `measurement_mode` (`PER_PCS` | `BATCH`)
- `batch_size` nullable (chỉ dùng khi `BATCH`)
- `planned_time_seconds`
- `planned_quantity`
- `required_manpower`
- `planned_manpower`
- `capacity_quantity`
- `cycle_per_person_seconds`
- `status`
- `created_at`
- `updated_at`

### Các bảng phase sau

Đã triển khai đầy đủ ở Phase 4/5:

- `production_plan_versions` — snapshot mỗi lần gửi duyệt / mở lại
- `production_plan_approvals` — nhật ký duyệt / từ chối
- `production_simulations` — kịch bản mô phỏng đã lưu
- `production_actuals` — sản lượng thực tế theo trạm
- `production_downtime` — thời gian dừng máy theo trạm

Bổ sung Phase 4:

- `production_shifts` — danh mục ca làm việc
- `production_plan_allocations` — phân công nhân viên theo trạm
- `production_plan_processes.standard_time_seconds` — TG nhập tay của công đoạn
- `production_plan_stations.name`, `is_derived`, `derived_from_station_id` — truy vết trạm

Bổ sung Phase 7 (cân bằng chuyền + AI):

- `app_settings` — cấu hình AI (mã hoá API key)

## 5. Calculation rules

- `Net Available Time = gross_available_seconds - break_seconds - planned_nonproduction_seconds`
- `Takt Time = net_available_seconds / target_quantity`
- `Effective Takt = takt_time_seconds * efficiency_percent / 100`
- Mode `STANDARD`: dùng `standard_time_seconds`.
- Mode `ACTUAL`:
  - nếu không nhập tổng thời gian thực tế của process: dùng `reference_actual_seconds` từng trạm;
  - nếu nhập tổng thời gian thực tế: chia tổng theo tỷ trọng thời gian tham chiếu của các trạm.
- Chế độ đo trạm (`measurement_mode`):
  - `PER_PCS` (mặc định): TG khai báo là giây/pcs.
  - `BATCH`: TG khai báo cho cả lô → quy đổi `seconds / batch_size` trước khi tính.
- Không nhập manual manpower:
  - `required_manpower = ceil(planned_time_seconds / effective_takt)`
  - giới hạn theo `available_manpower`.
- Có manual manpower:
  - ưu tiên gán người vào trạm có thời gian tính toán lớn nhất;
  - sau đó phân bổ thêm vào trạm có `cycle_time / current_people` lớn nhất;
  - không vượt `available_manpower`.
- `Station Capacity = planned_manpower * parallel_capacity * net_available_seconds * efficiency / planned_time_seconds`
- `Process Capacity = min(station capacity)`
- `Plan Capacity = min(process capacity)`
- Status:
  - `capacity >= target` → `OK`
  - `capacity >= 90% target` → `WARNING`
  - `capacity < 90% target` → `ERROR`
- Bottleneck là station có capacity thấp nhất, không phải station có cycle time lớn nhất.
- Không tự thêm người để cho kế hoạch khả thi.
- Không ghi đè Standard Time bằng Actual Time.

### 5.1 Tự chia trạm theo Takt (1 người / trạm)

Áp dụng cho mọi công đoạn, thực hiện **động** trong calculation engine nên đổi
Target hoặc thời gian khả dụng sẽ chia lại ngay:

- Với mỗi trạm có TG `ct` (giây/pcs) và Takt hiệu dụng `E`:
  - `k = ceil(ct / E)` → số trạm con cần để mỗi trạm ≤ 1 Takt.
  - `parts = min(k, số người khả dụng của phòng)`:
    - **Không tạo trạm không có người** (trạm không người thì không chạy được và
      làm capacity vô nghĩa).
    - Phần TG dư được báo rõ qua `required_manpower > 1` và `shortage_manpower`
      → UI hiện badge "thiếu N" ở trạm và ở card công đoạn.
  - TG mỗi trạm con = `ct / parts` (chia đều), `reference_actual_seconds` chia tương ứng.
- Trạm con là **trạm ảo** (tính lúc chạy), không ghi thêm row trong DB:
  - `production_plan_stations` chỉ lưu trạm master (1 row / trạm master).
  - Engine gắn `is_derived`, `derived_index`, `derived_total`, `derived_from_station_id`.
  - Khi ghi nhận thực tế / phân công, dùng `source_plan_station_id` (trạm master gốc).
- Công đoạn **chưa có trạm master** → tự sinh trạm:
  1. TG nhập tay ở form Tạo mới.
  2. Nếu không có → gọi AI ước tính (nhiều trạm nếu AI gợi ý nhiều trạm).
  3. Nếu AI lỗi/chưa cấu hình → dùng **định mức mặc định** theo nhóm công đoạn.
- `production_plan_processes.standard_time_seconds` lưu TG nhập tay của công đoạn để
  có thể tái tạo trạm cho kế hoạch cũ.
- `production_plan_processes.overtime_seconds` lưu TG tăng ca đã áp dụng cho công đoạn;
  cộng vào `net_available_seconds` khi tính năng lực thực tế.

### 5.1.1 Biểu đồ cân bằng chuyền (hàng dọc)

`LineBalanceChart.vue` dựng theo đúng `drawGantt()` của `production-board-2.html`:

- **Hàng dọc**: mỗi nhân viên = 1 dòng `grid 132px | 1fr`
  (cột trái = nhãn, cột phải = track thời gian).
- Đơn vị trục là **giây/người**: `def = CT / số người`, `offset` tích luỹ theo `def`.
  `T = ceil(offset * 1.05 / 100) * 100`, bước trục sao cho `T / step <= 12`.
- Sắp xếp **theo từng công đoạn**: mỗi trạm có 1 banner (tên trạm · công đoạn ·
  phòng ban · CT · n/need người + badge "thiếu N" / "PCS thực tế / target"),
  các dòng nhân viên của trạm đó nằm ngay bên dưới.
- Màu thanh nhân viên:
  - primary → đạt.
  - **error** → thiếu người hoặc PCS thực tế chưa đạt target (không còn dùng
    `duration > takt` để tô đỏ sau khi đã tăng ca đủ).
  - **ghost** (viền đứt) → trạm chưa có người.
  - Không còn trạng thái "NV kiêm sang trạm dưới"; mọi trạm trong cùng công đoạn
    chạy đồng thời theo `span = max(duration)`.
- Nhãn nhân viên: `NV {MÃ-CÔNG-ĐOẠN}-{NN}` đánh số tăng dần trong từng công đoạn.
- Kéo mép phải thanh để tăng thời gian công đoạn:
  - `CT mới = duration mới × số người đang hiển thị của trạm`.
  - Các công đoạn sau chỉ dời `left`, giữ nguyên `duration`.
  - Thay đổi được lưu vào `processOverrides` và gửi lên DB khi bấm "Lưu nháp"
    (không ghi đè trạm master).
- Badge **PCS** dùng `actual_capacity_quantity` (năng lực thực tế theo NL hiện có),
  không dùng `target_quantity`/`planned_quantity`.
- Khi thiếu người, chip **"Đề xuất tăng ca"** mở dropdown chọn **1–8 giờ**
  (mặc định 1 giờ), sau đó bấm **Áp dụng**:
  - `overtime_seconds = số giờ × 3600`, lưu kế hoạch ngay.
  - `required_manpower = ceil(CT × target / (available × parallel × hiệu suất))`
    với `available = net_available + overtime_seconds`; `shortage_manpower` và
    capacity/PCS được tính lại theo `available` mới.
  - Tự chạy lại phân công nhân sự **chỉ cho công đoạn vừa sửa**: giữ NV chỉ định
    tay, cắt bớt NV tự động nếu vượt `required`, bổ sung NV nếu còn thiếu.
  - Chip đề xuất bị ẩn, thay bằng **"Tăng ca Xh"**; bỏ tăng ca thì chạy lại phân
    công ngược lại.
  - Phân tích nhân lực thực tế/AI dùng `available_seconds` theo từng công đoạn
    (đã gồm tăng ca) thay vì chỉ `net_available_seconds` toàn kế hoạch.
  - Đề xuất AI bị vô hiệu khi đổi target/net/efficiency hoặc nhập/xoá actual;
    mở lại sẽ phân tích lại theo thông số hiện tại.
  - Áp dụng AI actual **không gán NV từ Danh mục nhân sự**: chỉ lưu thời gian
    thực tế và nhân lực đề xuất vào kế hoạch; `production_plan_allocations` và
    `production_employees` không bị ghi.
  - Xuất Excel thêm cột **Giờ tăng ca** (số giờ) sau **NL phân bổ**; dòng tổng
    cộng gồm tổng giờ tăng ca. Sheet tổng hợp phòng ban giữ nguyên.
- Card chiếm `cols=12`; "Nhân lực theo phòng ban" nằm ở hàng dưới (cũng `cols=12`).

#### Khung thời gian vừa màn hình (không cuộn ngang)

- Bỏ ép `min-width` cố định (HTML gốc chỉ có `min-width:760px`), track co theo
  bề rộng card: `.gantt-inner { width: 100% }`, `.gantt-scroll { overflow-x: hidden }`.
- Grid hàng: `132px minmax(0, 1fr)` → cột nhãn giữ nguyên 132px, phần track co lại được.
- Bước trục **động theo bề rộng thực** (đo bằng `ResizeObserver` trên khung):
  - Chọn bước lớn hơn khi khung hẹp để các nhãn trục không chồng lên nhau
    (`MIN_TICK_GAP = 72px`), đồng thời bước phải chia hết `scaleMax` để nhãn cuối
    luôn nằm đúng mép phải.
  - Nét lưới dọc của track (`.track`) dùng cùng bước → nét lưới khớp nhãn trục.
- Nhãn trục cuối neo mép phải (`translateX(-100%)`) → không bị cắt khi `overflow-x: hidden`.
- **Số giây hiển thị trong thanh bar ở mọi trạm** (không ẩn theo bề rộng thanh):
  - `.gb-text` luôn render; cỡ chữ thu theo bề rộng thanh:
    `≥ 18%` → 0.66rem · `10–18%` → 0.58rem · `6–10%` → 0.5rem · `< 6%` → 0.44rem.
  - Thanh hẹp dùng `formatCompactSeconds(duration, compact)` → bỏ đơn vị khi quá hẹp
    (ví dụ `30s` → `30`, `2m` → `2`) để chữ vẫn nằm trọn trong thanh.
  - `.gb` dùng `padding: 0 7px 0 4px` (dành 7px phải cho handle kéo `.hd`),
    `.gb-text` `overflow: hidden` để chữ không bị cắt vỡ layout.


### 5.2 AI ước tính thời gian định mức

- Cấu hình do **Admin** nhập tại `/Cai-dat/` → card "AI ước tính thời gian định mức":
  - Provider: Groq / [OI] / Gemini / OpenRouter / Ollama / tự chọn Base URL.
  - Base URL, API key (mã hoá AES-256-GCM), Model, bật/tắt.
- Lưu ở bảng `app_settings` (key `ai.production-planning`), API key **không** lưu plaintext.
- Backend: `backend/services/ProductionPlanning/aiEstimate.service.js`
  - Gọi API chat-completions theo chuẩn [OI]-compatible, yêu cầu AI trả JSON
    `{ standard_seconds, reference_actual_seconds, stations[], reasoning }`.
  - Parse JSON có fallback (bóc object từ text).
- API: `POST /api/Manufacture/ProductionPlanning/Processes/Estimate` (writer).
- **Luôn có fallback**: AI lỗi / hết hạn key / chưa cấu hình → dùng định mức mặc định
  theo nhóm (SMT / Lắp ráp / QC / Đóng gói / chung), không chặn tạo kế hoạch.


## 6. API mapping

Prefix:

```text
/api/Manufacture/ProductionPlanning
```

Phase 1:

- `GET /Plans`
- `GET /Orders`
- `POST /Plans/Add`
- `GET /Plans/Detail/:id`
- `PUT /Plans/Edit/:id`
- `DELETE /Plans/Delete/:id`
- `POST /Plans/Calculate/:id`

Master process/station:

- `GET /Departments`
- `POST /Departments/Add`
- `PUT /Departments/Edit/:id`
- `DELETE /Departments/Delete/:id`
- `GET /Processes`
- `POST /Processes/Add`
- `PUT /Processes/Edit/:id`
- `DELETE /Processes/Delete/:id`
- `GET /Processes/:id/Stations`
- `POST /Processes/:id/Stations/Add`
- `PUT /Stations/Edit/:id`
- `DELETE /Stations/Delete/:id`

Phase 4/5 (đã triển khai):

- `POST /Plans/Submit/:id` — Draft → PendingApproval
- `GET /Plans/PendingApprovals` — danh sách chờ duyệt (approver)
- `POST /Plans/:id/Transition` — APPROVE / REJECT / START / COMPLETE / REOPEN
- `GET /Plans/:id/Approvals` — lịch sử duyệt
- `GET /Plans/:id/Versions` — danh sách phiên bản
- `GET /Plans/:id/Versions/:versionId` — chi tiết phiên bản
- `GET|POST|DELETE /Plans/:id/Simulations[/:simulationId]` — kịch bản mô phỏng
- `GET|POST|DELETE /Plans/:id/Actuals[/:actualId]` — số liệu thực tế
- `GET|POST|DELETE /Plans/:id/Downtime[/:downtimeId]` — thời gian dừng
- `GET|POST|DELETE /Plans/:id/Allocations[/:allocationId]` — phân công nhân viên
- `GET|POST|PUT|DELETE /Shifts[/:id]` — danh mục ca làm việc

Cân bằng chuyền + AI:

- `POST /Processes/Estimate` — AI ước tính TG định mức (writer)
- `GET|PUT|DELETE /api/Settings/AI` — cấu hình AI (admin)
- `POST /api/Settings/AI/Test` — kiểm tra kết nối AI (admin)

## 7. Frontend file plan

```text
frontend/src/pages/Page-ProductionPlanning/
  Page-ProductionPlanList.vue
  Page-ProductionPlanCreate.vue
  Page-ProductionPlanDetail.vue
  Page-ProductionPlanApprovals.vue
  Page-ProductionMasterData.vue

frontend/src/components/ProductionPlanning/
  PlanHeader.vue
  PlanControls.vue
  PlanKpiCards.vue
  PlanApprovalPanel.vue
  ApprovalDialog.vue
  ProductionFlowBoard.vue
  ProcessDetailPanel.vue
  LineBalanceChart.vue
  ScenarioComparisonTable.vue
  SimulationPanel.vue
  ActualProductionPanel.vue
  WorkforceAllocationPanel.vue
  ShiftPanel.vue
  VersionHistoryPanel.vue
  WorkforceByDepartment.vue

frontend/src/utils/productionPlanning.js
frontend/src/composables/ProductionPlanning/useProductionPlanningApi.js
frontend/e2e/
  global-setup.js
  auth.js
  production-planning.spec.js
  line-balance.spec.js
  line-balance-chart.spec.js
```

Routes:

```text
/Ke-hoach-san-xuat
/Ke-hoach-san-xuat/Tao-moi
/Ke-hoach-san-xuat/Duyet
/Ke-hoach-san-xuat/Danh-muc
/Ke-hoach-san-xuat/:id
```

Menu:

- group: `Sản xuất`
- value: `ProductionPlanning`
- title: `Kế hoạch sản xuất`
- to: `/Ke-hoach-san-xuat`

Không dùng prefix `/San-xuat/...` để tránh conflict với route động hiện có.

## 8. Permission

Đã áp dụng từ Phase 6:

- API đọc: `requireAuthStrict`.
- API ghi (tạo/sửa/xoá kế hoạch, master data, actuals, downtime, allocation, simulation):
  `requirePlanningWriter`.
- API duyệt (`PendingApprovals`, `Transition`): `requirePlanningApprover`.
- Cấp được phép duyệt: `Admin`, `Quản lý tổng`, `Quản lý sản xuất`, `Quản lý kĩ thuật`, `Quản lý QC`.
- Cấp được phép ghi: các cấp trên cộng `Nhân viên`.
- Frontend kiểm tra `LevelUser` để ẩn/hiện nút Duyệt / Từ chối / Mở lại.

## 9. Verification plan

- Backend:
  - `npm run dev`
  - kiểm tra startup không lỗi.
- Frontend:
  - `npm run lint` (đã chuyển config sang `eslint.config.mjs` vì project dùng CommonJS)
  - `npm run build`
- Unit test: `npx jest tests --runInBand` trong `backend/`
  - `productionPlanning.calculation.test.js` — Takt, capacity, bottleneck, manual manpower,
    tách trạm theo Takt, giới hạn theo nhân lực, parallel_capacity, chế độ BATCH
  - `productionPlanning.manualPlan.test.js` — tạo kế hoạch nhập tay
  - `productionPlanning.phase45.test.js` — approval, versions, simulations, actuals,
    downtime, allocations, shifts, validation master data
- E2E: `npm run test:e2e` trong `frontend/` (Playwright, cần backend + `vite preview` port 8080)
  - `frontend/e2e/production-planning.spec.js`
  - `frontend/e2e/line-balance.spec.js`
  - `frontend/e2e/line-balance-chart.spec.js` — kiểm tra chart dọc (banner trạm,
    dòng nhân viên, col 12, thanh không tràn, kéo mép phải, khung vừa màn hình
    không cuộn ngang ở desktop + mobile, số giây luôn hiện trong thanh bar)
  - Đăng nhập 1 lần ở `globalSetup` (session single-session), lưu `storageState`.
- Migration:
  - chỉ tạo bảng/index mới.
  - không sửa hoặc xóa dữ liệu cũ.
- Dữ liệu demo:
  - chỉ dùng trong UI khi có nhãn `Demo`.
  - không seed vào production DB.

## 10. Rollout phases

- Phase 1: schema + CRUD cơ bản + calculation backend. ✅
- Phase 2: Visual Production Board theo `production-board-2.html`. ✅
- Phase 3: calculation engine hoàn chỉnh và tests. ✅
- Phase 4: workforce nâng cao, simulation. ✅
  - Ca làm việc (`production_shifts`), phân công nhân viên theo trạm
    (`production_plan_allocations`), lưu kịch bản mô phỏng
    (`production_simulations`), `parallel_capacity` áp dụng vào capacity.
- Phase 5: approval, versions, actuals. ✅
  - Vòng đời Draft → PendingApproval → Approved/Rejected → Running → Completed,
    có thể mở lại về Draft; snapshot version, lịch sử duyệt, ghi nhận sản lượng
    thực tế và thời gian dừng máy.
- Phase 6: hardening, regression, security. ✅
  - Phân quyền module-level, validation master data (mã trùng / ký tự lạ / độ dài),
    ESLint config sửa để chạy được, bộ test E2E chính thức.
- Phase 7: cân bằng chuyền + tự chia trạm + AI ước tính TG định mức. ✅
  - Tự sinh trạm cho công đoạn thiếu trạm, tách trạm theo Takt hiệu dụng
    (1 người/trạm), sửa trục biểu đồ cân chuyền, thêm marker Takt,
    cấu hình AI trong Cài đặt (admin) + nút AI ước tính ở form Tạo mới.
