import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Logo from '@/assets/avatar-ST.jpg';
import { formatNumber } from '@/utils/productionPlanning.js';

const BRAND = 'FF2563EB';
const BRAND_SOFT = 'FFEFF6FF';
const HEADER_FILL = 'FF1E293B';
const PANEL_FILL = 'FFF8FAFC';
const INK = 'FF0F172A';
const MUTED = 'FF64748B';
const WHITE = 'FFFFFFFF';
const BORDER_COLOR = 'FFCBD5E1';
const SUCCESS_FILL = 'FFECFDF5';
const SUCCESS = 'FF047857';
const WARNING_FILL = 'FFFFF7ED';
const WARNING = 'FFB45309';
const ERROR_FILL = 'FFFEF2F2';
const ERROR = 'FFB91C1C';

const border = {
  top: { style: 'thin', color: { argb: BORDER_COLOR } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
  right: { style: 'thin', color: { argb: BORDER_COLOR } },
};

const panelFill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: PANEL_FILL },
};

const labelFont = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: MUTED },
};

const valueFont = {
  name: 'Calibri',
  size: 10,
  color: { argb: INK },
};

const noteFont = {
  name: 'Calibri',
  size: 9,
  italic: true,
  color: { argb: MUTED },
};

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatPlanDate(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return text;
}

function fallbackDate() {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}/${String(
    now.getMonth() + 1
  ).padStart(2, '0')}/${now.getFullYear()}`;
}

function safeFileName(value, fallback = 'ke_hoach') {
  return (
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || fallback
  );
}

function rangeCells(sheet, range) {
  const [startAddress, endAddress] = range.split(':');
  const start = sheet.getCell(startAddress);
  const end = sheet.getCell(endAddress);
  const cells = [];
  for (let row = start.row; row <= end.row; row += 1) {
    for (let column = start.col; column <= end.col; column += 1) {
      cells.push(sheet.getCell(row, column));
    }
  }
  return cells;
}

function styleRange(sheet, range, style = {}) {
  for (const cell of rangeCells(sheet, range)) {
    if (style.fill) cell.fill = style.fill;
    if (style.border) cell.border = style.border;
    if (style.font) cell.font = style.font;
    if (style.alignment) cell.alignment = style.alignment;
    if (style.numFmt) cell.numFmt = style.numFmt;
  }
}

function writeMerged(sheet, range, value, style = {}) {
  sheet.mergeCells(range);
  sheet.getCell(range.split(':')[0]).value = value;
  styleRange(sheet, range, style);
}

function writeInfo(sheet, labelRange, valueRange, label, value) {
  writeMerged(sheet, labelRange, label, {
    fill: panelFill,
    border,
    font: labelFont,
    alignment: { vertical: 'middle' },
  });
  writeMerged(sheet, valueRange, value, {
    fill: panelFill,
    border,
    font: valueFont,
    alignment: { vertical: 'middle', wrapText: true },
  });
}

function mergeDepartmentCells(sheet, rows, startRow) {
  let groupStart = 0;
  for (let index = 1; index <= rows.length; index += 1) {
    if (
      index < rows.length &&
      rows[index].departmentName === rows[groupStart].departmentName
    ) {
      continue;
    }
    if (index - groupStart > 1) {
      const from = startRow + groupStart;
      const to = startRow + index - 1;
      const range = `B${from}:B${to}`;
      sheet.mergeCells(range);
      sheet.getCell(`B${from}`).alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
      styleRange(sheet, range, { border });
    }
    groupStart = index;
  }
}

function setValue(cell, value) {
  cell.value = value == null ? '' : value;
  cell.font = {
    name: 'Calibri',
    size: 10,
    color: { argb: INK },
  };
  cell.alignment = {
    vertical: 'middle',
    wrapText: true,
  };
}

function staffName(person) {
  if (person.ghost) return 'Chưa có người';
  const name = person.employeeName || person.label || '';
  const code = person.employeeCode || '';
  const label = code && name && name !== code ? `${name} (${code})` : name || code;
  if (person.placeholder) return `${label || 'NV'} · Chưa có người`;
  return label || 'Chưa có người';
}

function buildNotes(group) {
  const notes = [];
  const layerTimes = group.process?.layer_times || null;
  const scope = String(
    layerTimes?.scope || group.process?.layer_scope || 'SINGLE'
  ).toUpperCase();
  if (scope === 'BOTH' && layerTimes) {
    notes.push(
      `2 mặt · TOP ${formatNumber(layerTimes.top_seconds, 0)}s · BOTTOM ${formatNumber(layerTimes.bottom_seconds, 0)}s`,
    );
  } else if (scope === 'TOP' || scope === 'BOTTOM') {
    notes.push(
      `${scope} ${formatNumber(layerTimes?.total_seconds ?? group.station?.planning_time_seconds, 0)}s`,
    );
  }
  if (group.actualIsBoth) {
    notes.push(
      `Thực tế 2 mặt · TOP ${formatNumber(group.actualTopSeconds, 1)}s · BOTTOM ${formatNumber(group.actualBottomSeconds, 1)}s`,
    );
  }
  if (group.pcsCapacity != null) {
    notes.push(
      `PCS ${formatNumber(group.pcsCapacity, 0)}/${formatNumber(group.pcsTarget, 0)}`,
    );
  }
  for (const person of group.people || []) {
    if (person.warningText) notes.push(person.warningText);
    if (person.placeholder) notes.push(`${person.label} chưa phân bổ`);
    if (person.ghost) notes.push('Slot chưa có người');
  }
  return [...new Set(notes)].join('; ');
}

function buildRows({ groups, effectiveTakt, actualMetrics }) {
  const mapped = (groups || []).map((group, index) => {
    const process = group.process || {};
    const station = group.station || {};
    const processKey = String(
      process.plan_process_id ?? process.process_id ?? process.id ?? ''
    );
    const actual = actualMetrics?.byProcess?.[processKey] || null;
    const hasActual =
      (Boolean(group.hasActual) || Boolean(actual?.hasActual)) &&
      toNumber(group.actualProcessSeconds ?? actual?.actual_seconds, 0) > 0;
    const actualSeconds = hasActual
      ? toNumber(group.actualProcessSeconds ?? actual?.actual_seconds, 0)
      : null;
    const ownCapacity = hasActual ? actual?.own_actual_capacity : null;
    const required = Math.max(
      0,
      Math.floor(
        toNumber(
          station.required_manpower ??
            group.requiredCount ??
            process.required_manpower,
          0
        )
      )
    );
    const allocated = Math.max(
      0,
      Math.floor(
        toNumber(
          station.allocated_manpower ??
            group.peopleCount ??
            process.allocated_manpower,
          0
        )
      )
    );
    const shortage = Math.max(
      0,
      Math.floor(
        toNumber(station.shortage_manpower ?? process.shortage_manpower, 0)
      )
    );
    const personnel = (group.people || [])
      .map(
        (person) =>
          `${staffName(person)} · ${formatNumber(toNumber(person.duration, 0), 1)}s`
      )
      .join('\n');
    const statusParts = [];
    if (shortage > 0) statusParts.push(`Thiếu ${shortage} người`);
    if (group.variant === 'er') statusParts.push('Chưa đạt PCS/target');
    if (hasActual && group.actualWarning) statusParts.push('TG thực tế chưa đạt');
    if (!statusParts.length) statusParts.push('Đạt');

    return {
      index: index + 1,
      sequence: toNumber(process.sequence ?? station.sequence, index + 1),
      processName: process.process_name || station.station_name || '',
      departmentName: process.department_name || 'Chưa gán phòng ban',
      stationCount: Math.max(1, (process.stations || []).length),
      standardSeconds: toNumber(station.planning_time_seconds, 0),
      taktSeconds: toNumber(effectiveTakt, 0),
      required,
      allocated,
      overtimeHours: toNumber(group.overtimeSeconds, 0) / 3600,
      shortage,
      personnel,
      notes: buildNotes(group),
      actualSeconds,
      ownCapacity,
      status: statusParts.join(' · '),
      actualWarning: Boolean(hasActual && group.actualWarning),
      lineWarning: Boolean(shortage > 0 || group.variant === 'er'),
    };
  });

  const sorted = [...mapped].sort(
    (a, b) => a.sequence - b.sequence || a.index - b.index
  );

  return sorted.map((row, index) => ({ ...row, index: index + 1 }));
}

function buildDepartmentSummary(rows, targetQuantity) {
  const grouped = new Map();
  for (const row of rows || []) {
    const departmentName = row.departmentName || 'Chưa gán phòng ban';
    if (!grouped.has(departmentName)) {
      grouped.set(departmentName, {
        departmentName,
        processCount: 0,
        required: 0,
        allocated: 0,
        actualCapacities: [],
      });
    }
    const item = grouped.get(departmentName);
    item.processCount += 1;
    item.required += toNumber(row.required, 0);
    item.allocated += toNumber(row.allocated, 0);
    if (row.actualSeconds != null && row.ownCapacity != null) {
      item.actualCapacities.push(toNumber(row.ownCapacity, 0));
    }
  }

  const target = Math.max(0, toNumber(targetQuantity, 0));
  return [...grouped.values()].map((item) => {
    const shortage = Math.max(0, item.required - item.allocated);
    const actualCapacity = item.actualCapacities.length
      ? Math.min(...item.actualCapacities)
      : null;
    const belowTarget =
      actualCapacity != null && target > 0 && actualCapacity + 1e-9 < target;
    const statusParts = [];
    if (shortage > 0) statusParts.push(`Thiếu ${shortage} người`);
    if (belowTarget) statusParts.push('Chưa đạt target');
    if (!statusParts.length) {
      statusParts.push(actualCapacity == null ? 'Chưa có thực tế' : 'Đạt');
    }
    return {
      departmentName: item.departmentName,
      processCount: item.processCount,
      allocated: item.allocated,
      actualCapacity,
      status: statusParts.join(' · '),
      warning: shortage > 0 || belowTarget,
    };
  });
}

function addSummarySheet(workbook, { plan, logoId, rows, lineCapacity }) {
  const headerRow = 8;
  const lastColumn = 5;
  const sheet = workbook.addWorksheet('Tong hop phong ban', {
    properties: { tabColor: { argb: BRAND } },
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      showGridLines: false,
      printTitlesRow: `1:${headerRow}`,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
    views: [{ state: 'frozen', ySplit: headerRow, showGridLines: false }],
  });

  sheet.columns = [
    { width: 26 },
    { width: 16 },
    { width: 16 },
    { width: 22 },
    { width: 32 },
  ];
  sheet.properties.defaultRowHeight = 20;
  for (let row = 1; row <= 4; row += 1) {
    sheet.getRow(row).height = 18;
  }

  sheet.addImage(logoId, {
    tl: { col: 0.05, row: 0.05 },
    ext: { width: 56, height: 56 },
  });

  writeMerged(sheet, 'A1:E2', 'TỔNG HỢP NHÂN LỰC THEO PHÒNG BAN', {
    font: {
      name: 'Calibri',
      size: 18,
      bold: true,
      color: { argb: INK },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'A3:E3', 'TỔNG HỢP NHANH THEO TỪNG PHÒNG BAN', {
    font: {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: MUTED },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'A4:E4', '', {
    fill: {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: BRAND_SOFT },
    },
    border: {
      ...border,
      bottom: { style: 'medium', color: { argb: BRAND } },
    },
  });
  sheet.getRow(5).height = 6;

  const planCode = plan.plan_code || plan.planCode || '';
  const customerName = plan.customer_name || plan.customerName || '';
  const target = Math.max(0, Math.floor(toNumber(plan.target_quantity, 0)));
  const executionDate =
    formatPlanDate(plan.production_date || plan.productionDate) || fallbackDate();

  writeInfo(sheet, 'A6:A6', 'B6:C6', 'Khách hàng:', customerName);
  writeInfo(sheet, 'D6:D6', 'E6:E6', 'Mã kế hoạch:', planCode);
  writeInfo(sheet, 'A7:A7', 'B7:C7', 'Target:', `${target} pcs`);
  writeInfo(sheet, 'D7:D7', 'E7:E7', 'Ngày thực hiện:', executionDate);
  sheet.getRow(6).height = 22;
  sheet.getRow(7).height = 22;

  const headers = [
    'Phòng ban',
    'Số công đoạn',
    'NL phân bổ',
    'Năng lực thực tế (pcs)',
    'Trạng thái',
  ];
  headers.forEach((value, index) => {
    const cell = sheet.getRow(headerRow).getCell(index + 1);
    cell.value = value;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: HEADER_FILL },
    };
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: WHITE },
    };
    cell.alignment = {
      horizontal: index === 0 ? 'left' : index === 3 ? 'right' : 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = border;
  });
  sheet.getRow(headerRow).height = 32;

  rows.forEach((row, index) => {
    const line = headerRow + index + 1;
    const sheetRow = sheet.getRow(line);
    const values = [
      row.departmentName,
      row.processCount,
      row.allocated,
      row.actualCapacity,
      row.status,
    ];
    values.forEach((value, columnIndex) => {
      const cell = sheetRow.getCell(columnIndex + 1);
      setValue(cell, value);
      cell.border = border;
      if (columnIndex === 3) {
        cell.numFmt = '#,##0.0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (columnIndex === 1 || columnIndex === 2 || columnIndex === 4) {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      }
      if (columnIndex === 4) {
        const fill = row.warning
          ? ERROR_FILL
          : row.actualCapacity == null
            ? PANEL_FILL
            : SUCCESS_FILL;
        const color = row.warning ? ERROR : row.actualCapacity == null ? MUTED : SUCCESS;
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fill },
        };
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: color },
        };
      }
    });
    sheetRow.height = 26;
  });

  const lastDataRow = headerRow + rows.length;
  const totalsRow = sheet.getRow(lastDataRow + 1);
  totalsRow.values = [
    'TỔNG CỘNG',
    rows.reduce((sum, row) => sum + row.processCount, 0),
    rows.reduce((sum, row) => sum + row.allocated, 0),
    lineCapacity == null ? '' : lineCapacity,
    '',
  ];
  const totalsBorder = {
    ...border,
    top: { style: 'double', color: { argb: INK } },
  };
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = totalsRow.getCell(column);
    cell.fill = panelFill;
    cell.border = totalsBorder;
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: INK },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: column === 3 || column === 4 ? 'right' : 'left',
      wrapText: true,
    };
  }
  totalsRow.getCell(4).numFmt = '#,##0';
  totalsRow.height = 28;

  const noteRowNumber = totalsRow.number + 1;
  writeMerged(
    sheet,
    `A${noteRowNumber}:E${noteRowNumber}`,
    'Ghi chú: Năng lực thực tế của phòng ban là năng lực thấp nhất trong các công đoạn có số liệu thực tế.',
    {
      font: noteFont,
      alignment: { vertical: 'middle', wrapText: true },
    }
  );
  sheet.getRow(noteRowNumber).height = 28;

  sheet.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: lastDataRow, column: lastColumn },
  };
  sheet.printArea = `A1:E${noteRowNumber}`;
  sheet.headerFooter.oddFooter =
    '&LSuper Tec ERP · Tổng hợp phòng ban&C&RTrang &P/&N';
}

export async function exportLineBalanceExcel({
  plan = {},
  groups = [],
  effectiveTakt = 0,
  targetQuantity = 0,
  actualMetrics = {},
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Super Tec ERP';
  workbook.lastModifiedBy = 'Super Tec ERP';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.title = 'Bảng cân bằng chuyền theo công đoạn';
  workbook.subject = 'Cân bằng chuyền theo công đoạn và nhân viên';
  workbook.company = 'Super Tec';
  workbook.keywords = 'can bang chuyen, nhan su, ke hoach san xuat';

  const logoResponse = await fetch(Logo);
  if (!logoResponse.ok) {
    throw new Error('Không tải được logo ứng dụng');
  }
  const logoBuffer = await logoResponse.arrayBuffer();
  const logoId = workbook.addImage({
    buffer: logoBuffer,
    extension: 'jpeg',
  });

  const headerRow = 11;
  const lastColumn = 10;
  const sheet = workbook.addWorksheet('Can bang chuyen', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      verticalCentered: false,
      showGridLines: false,
      printTitlesRow: `1:${headerRow}`,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
    views: [
      {
        state: 'frozen',
        ySplit: headerRow,
        showGridLines: false,
      },
    ],
  });

  sheet.columns = [
    { width: 6 },
    { width: 20 },
    { width: 24 },
    { width: 16 },
    { width: 12 },
    { width: 14 },
    { width: 48 },
    { width: 34 },
    { width: 20 },
    { width: 26 },
  ];
  sheet.properties.defaultRowHeight = 20;

  for (let row = 1; row <= 4; row += 1) {
    sheet.getRow(row).height = 18;
  }

  sheet.addImage(logoId, {
    tl: { col: 0.05, row: 0.05 },
    ext: { width: 64, height: 64 },
  });

  writeMerged(sheet, 'A1:J2', 'BẢNG CÂN BẰNG CHUYỀN THEO CÔNG ĐOẠN', {
    font: {
      name: 'Calibri',
      size: 20,
      bold: true,
      color: { argb: INK },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'A3:J3', 'DANH SÁCH NHÂN VIÊN PHÂN BỔ THEO BIỂU ĐỒ', {
    font: {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: MUTED },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'A4:J4', '', {
    fill: {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: BRAND_SOFT },
    },
    border: {
      ...border,
      bottom: { style: 'medium', color: { argb: BRAND } },
    },
  });

  sheet.getRow(5).height = 6;

  const customerName = plan.customer_name || plan.customerName || '';
  const orderName =
    plan.order_name || plan.orderName || plan.product_name || '';
  const planCode = plan.plan_code || plan.planCode || '';
  const executionDate =
    formatPlanDate(plan.production_date || plan.productionDate) || fallbackDate();
  const netAvailable = Math.max(
    0,
    toNumber(plan.gross_available_seconds, 0) -
      toNumber(plan.break_seconds, 0) -
      toNumber(plan.planned_nonproduction_seconds, 0)
  );
  const rows = buildRows({ groups, effectiveTakt, actualMetrics });
  const totalRequired = rows.reduce((sum, row) => sum + row.required, 0);
  const totalAllocated = rows.reduce((sum, row) => sum + row.allocated, 0);
  const totalOvertimeHours = rows.reduce(
    (sum, row) => sum + toNumber(row.overtimeHours, 0),
    0
  );

  writeInfo(sheet, 'A6:A6', 'B6:E6', 'Khách hàng:', customerName);
  writeInfo(sheet, 'F6:F6', 'G6:J6', 'Đơn hàng:', orderName);
  writeInfo(sheet, 'A7:A7', 'B7:E7', 'Ngày thực hiện:', executionDate);
  writeInfo(sheet, 'F7:F7', 'G7:J7', 'Mã kế hoạch:', planCode);
  writeInfo(
    sheet,
    'A8:A8',
    'B8:E8',
    'Target:',
    `${Math.max(0, Math.floor(toNumber(targetQuantity, 0)))} pcs`
  );
  writeInfo(
    sheet,
    'F8:F8',
    'G8:J8',
    'Takt hiệu dụng:',
    `${formatNumber(toNumber(effectiveTakt, 0), 1)} s/pcs`
  );
  writeInfo(
    sheet,
    'A9:A9',
    'B9:E9',
    'Tổng nhân lực:',
    `${totalAllocated}/${totalRequired}`
  );
  writeInfo(
    sheet,
    'F9:F9',
    'G9:J9',
    'Thời gian khả dụng:',
    `${netAvailable.toLocaleString('vi-VN')} giây`
  );

  for (let row = 6; row <= 9; row += 1) {
    sheet.getRow(row).height = 22;
  }
  sheet.getRow(10).height = 22;

  writeMerged(sheet, 'A10:J10', 'CHI TIẾT CÂN BẰNG THEO CÔNG ĐOẠN', {
    fill: panelFill,
    font: {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: INK },
    },
    alignment: { vertical: 'middle' },
    border: {
      ...border,
      bottom: { style: 'medium', color: { argb: BORDER_COLOR } },
    },
  });
  sheet.getRow(headerRow).height = 34;

  const headers = [
    'STT',
    'Phòng ban',
    'Công đoạn',
    'CT chuẩn (s/pcs)',
    'NL phân bổ',
    'Giờ tăng ca',
    'Nhân viên · TG mỗi NV',
    'Ghi chú',
    'Năng lực thực tế (pcs)',
    'Trạng thái',
  ];

  headers.forEach((value, index) => {
    const cell = sheet.getRow(headerRow).getCell(index + 1);
    cell.value = value;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: HEADER_FILL },
    };
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: WHITE },
    };
    cell.alignment = {
      horizontal:
        index === 0 || index === 1 || index === 4 || index === 5 || index === 9
          ? 'center'
          : index === 3 || index === 8
            ? 'right'
            : 'left',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = border;
  });

  rows.forEach((row, index) => {
    const line = headerRow + index + 1;
    const sheetRow = sheet.getRow(line);
    const values = [
      row.index,
      row.departmentName,
      row.processName,
      row.standardSeconds,
      row.allocated,
      row.overtimeHours,
      row.personnel,
      row.notes,
      row.ownCapacity,
      row.status,
    ];

    values.forEach((value, columnIndex) => {
      const cell = sheetRow.getCell(columnIndex + 1);
      setValue(cell, value);
      cell.border = border;
      if (columnIndex === 3) {
        cell.numFmt = '0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (columnIndex === 5) {
        cell.numFmt = '0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (columnIndex === 8) {
        cell.numFmt = '#,##0.0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (columnIndex === 0 || columnIndex === 1 || columnIndex === 4) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      }
      if (columnIndex === 9) {
        const fill = row.lineWarning
          ? ERROR_FILL
          : row.actualWarning
            ? WARNING_FILL
            : SUCCESS_FILL;
        const color = row.lineWarning ? ERROR : row.actualWarning ? WARNING : SUCCESS;
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fill },
        };
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: color },
        };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      }
    });
    sheetRow.height = Math.min(120, Math.max(32, 15 * (row.personnel.split('\n').length + 1)));
  });

  mergeDepartmentCells(sheet, rows, headerRow + 1);

  const lastDataRow = headerRow + rows.length;
  const totalsRow = sheet.getRow(lastDataRow + 1);
  totalsRow.values = [
    '',
    'Tổng CT chuẩn',
    'TỔNG CỘNG',
    rows.reduce((sum, row) => sum + row.standardSeconds, 0),
    totalAllocated,
    totalOvertimeHours,
    '',
    '',
    actualMetrics.lineCapacity == null ? '' : actualMetrics.lineCapacity,
    '',
  ];

  const totalsBorder = {
    ...border,
    top: { style: 'double', color: { argb: INK } },
  };
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = totalsRow.getCell(column);
    cell.fill = panelFill;
    cell.border = totalsBorder;
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: INK },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal:
        column === 4 || column === 5 || column === 6 || column === 9
          ? 'right'
          : 'left',
      wrapText: true,
    };
  }
  totalsRow.getCell(4).numFmt = '0.00';
  totalsRow.getCell(6).numFmt = '0.##';
  totalsRow.getCell(9).numFmt = '#,##0';
  totalsRow.height = 28;

  const noteRowNumber = totalsRow.number + 1;
  writeMerged(
    sheet,
    `A${noteRowNumber}:J${noteRowNumber}`,
    'Ghi chú: Nhân sự được liệt kê theo đúng thứ tự hiển thị trên biểu đồ; ô trống hoặc “Chưa có người” là slot chưa phân bổ.',
    {
      font: noteFont,
      alignment: { vertical: 'middle', wrapText: true },
    }
  );
  sheet.getRow(noteRowNumber).height = 30;

  sheet.autoFilter = {
    from: {
      row: headerRow,
      column: 1,
    },
    to: {
      row: lastDataRow,
      column: lastColumn,
    },
  };
  sheet.printArea = `A1:J${noteRowNumber}`;
  sheet.headerFooter.oddFooter =
    '&LSuper Tec ERP · Cân bằng chuyền&C&RTrang &P/&N';

  addSummarySheet(workbook, {
    plan,
    logoId,
    rows: buildDepartmentSummary(rows, targetQuantity),
    lineCapacity: actualMetrics.lineCapacity,
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const datePart = String(
    plan.production_date || new Date().toISOString()
  ).replace(/-/g, '').slice(0, 8);
  const fileName = `Can_bang_chuyen_${safeFileName(
    planCode,
    'ke_hoach'
  )}_${datePart}.xlsx`;
  saveAs(new Blob([buffer]), fileName);
  return fileName;
}
