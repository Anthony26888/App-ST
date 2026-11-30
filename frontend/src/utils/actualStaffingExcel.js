import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import Logo from '@/assets/avatar-ST.jpg';

const BRAND = 'FFD500F9';
const BRAND_SOFT = 'FFFDF2FF';
const HEADER_FILL = 'FF1E293B';
const PANEL_FILL = 'FFF8FAFC';
const INK = 'FF0F172A';
const MUTED = 'FF64748B';
const WHITE = 'FFFFFFFF';
const BORDER_COLOR = 'FFCBD5E1';
const EDITED_FILL = 'FFE5E7EB';
const EDITED_ACCENT = 'FF6B7280';
const SUCCESS_FILL = 'FFECFDF5';
const SUCCESS = 'FF047857';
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

export async function exportActualStaffingExcel({
  plan = {},
  rows = [],
  target = 0,
  netAvailable = 0,
  proposedLineCapacity = 0,
  sourceLabel = () => '',
  rowCapacity = () => 0,
  rowIssue = () => '',
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Super Tec ERP';
  workbook.lastModifiedBy = 'Super Tec ERP';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.title = 'Bảng đề xuất nhân lực sản xuất';
  workbook.subject = 'Đề xuất nhân lực theo cycle time thực tế';
  workbook.company = 'Super Tec';
  workbook.keywords = 'nhan luc, cycle time, san xuat';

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
  const lastColumn = 9;
  const sheet = workbook.addWorksheet('AI de xuat nhan luc', {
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
        left: 0.3,
        right: 0.3,
        top: 0.45,
        bottom: 0.45,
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
    { width: 10 },
    { width: 30 },
    { width: 22 },
    { width: 16 },
    { width: 12 },
    { width: 26 },
    { width: 20 },
    { width: 20 },
  ];
  sheet.properties.defaultRowHeight = 20;

  for (let row = 1; row <= 4; row += 1) {
    sheet.getRow(row).height = 18;
  }

  sheet.addImage(logoId, {
    tl: { col: 0.05, row: 0.05 },
    ext: { width: 64, height: 64 },
  });

  writeMerged(sheet, 'B1:H2', 'BẢNG ĐỀ XUẤT NHÂN LỰC SẢN XUẤT', {
    font: {
      name: 'Calibri',
      size: 20,
      bold: true,
      color: { argb: INK },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'B3:H3', 'DỮ LIỆU THEO CYCLE TIME THỰC TẾ', {
    font: {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: MUTED },
    },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  writeMerged(sheet, 'B4:H4', '', {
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

  writeInfo(sheet, 'B6:B6', 'C6:E6', 'Khách hàng:', customerName);
  writeInfo(sheet, 'F6:F6', 'G6:I6', 'Đơn hàng:', orderName);
  writeInfo(sheet, 'B7:B7', 'C7:E7', 'Ngày thực hiện:', executionDate);
  writeInfo(sheet, 'F7:F7', 'G7:I7', 'Mã kế hoạch:', planCode);
  writeInfo(
    sheet,
    'B8:B8',
    'C8:E8',
    'Target:',
    `${Math.max(0, Number(target) || 0)} pcs`
  );
  writeInfo(
    sheet,
    'F8:F8',
    'G8:I8',
    'Thời gian khả dụng:',
    `${Math.max(0, Number(netAvailable) || 0).toLocaleString('vi-VN')} giây`
  );

  for (let row = 6; row <= 8; row += 1) {
    sheet.getRow(row).height = 22;
  }
  sheet.getRow(9).height = 6;

  writeMerged(sheet, 'B10:I10', 'DANH SÁCH CÔNG ĐOẠN', {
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
  sheet.getRow(10).height = 22;

  const headers = [
    'STT',
    'Công đoạn',
    'Phòng ban',
    'Cycle time',
    'Đề xuất',
    'Nguồn nhân lực',
    'Tiến độ sản xuất',
    'Năng lực thực tế dây chuyền',
    'Trạng thái',
  ];
  const header = sheet.getRow(headerRow);
  headers.forEach((value, index) => {
    const cell = header.getCell(index + 1);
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
        index === 0 || index === 8
          ? 'center'
          : index === 3 || index === 4 || index === 6 || index === 7
            ? 'right'
            : 'left',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = border;
  });
  header.height = 32;

  const sortedRows = [...rows].sort(
    (a, b) =>
      (Number(a.sequence) || 0) - (Number(b.sequence) || 0) ||
      (Number(a.plan_process_id) || 0) - (Number(b.plan_process_id) || 0)
  );

  let totalCycleTime = 0;
  let totalProposed = 0;

  sortedRows.forEach((row, index) => {
    const line = headerRow + index + 1;
    const cycleTime = Math.max(0, Number(row.actual_seconds) || 0);
    const capacity = rowCapacity(row);
    const lineCapacityCurrent = Math.max(
      0,
      Math.trunc(Number(row.line_capacity_current) || 0)
    );
    const proposed = Math.max(0, Math.trunc(Number(row.proposed_staff) || 0));
    const initialStaff = Math.trunc(
      Number(row._initialStaff ?? row.proposed_staff) || 0
    );
    const edited = proposed !== initialStaff;
    const meetsTarget = capacity >= target;

    totalCycleTime += cycleTime;
    totalProposed += proposed;

    const display = [
      index + 1,
      row.process_name || '',
      row.department_name || '',
      cycleTime,
      proposed,
      sourceLabel(row),
      capacity,
      lineCapacityCurrent,
      rowIssue(row) || (meetsTarget ? 'Đạt' : 'Chưa đạt'),
    ];

    const sheetRow = sheet.getRow(line);
    display.forEach((value, columnIndex) => {
      const cell = sheetRow.getCell(columnIndex + 1);
      setValue(cell, value);
      cell.border = border;

      if (columnIndex === 3) {
        cell.numFmt = '0.00" s/pcs"';
        cell.alignment = {
          horizontal: 'right',
          vertical: 'middle',
          wrapText: true,
        };
      }
      if (columnIndex === 4) {
        cell.numFmt = '0';
        cell.alignment = {
          horizontal: 'right',
          vertical: 'middle',
        };
      }
      if (columnIndex === 6) {
        cell.numFmt = '#,##0" pcs"';
        cell.alignment = {
          horizontal: 'right',
          vertical: 'middle',
          wrapText: true,
        };
      }
      if (columnIndex === 7) {
        cell.numFmt = '#,##0" pcs"';
        cell.alignment = {
          horizontal: 'right',
          vertical: 'middle',
          wrapText: true,
        };
      }
      if (columnIndex === 0 || columnIndex === 8) {
        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle',
          wrapText: true,
        };
      }

      if (edited) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: EDITED_FILL },
        };
        if (columnIndex === 0) {
          cell.border = {
            ...border,
            left: { style: 'medium', color: { argb: EDITED_ACCENT } },
          };
        }
        if (columnIndex === 4) {
          cell.font = {
            name: 'Calibri',
            size: 10,
            bold: true,
            color: { argb: INK },
          };
        }
      }

      if (columnIndex === 8) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: meetsTarget ? SUCCESS_FILL : ERROR_FILL },
        };
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: meetsTarget ? SUCCESS : ERROR },
        };
      }
    });
    sheetRow.height = 26;
  });

  const lastDataRow = headerRow + sortedRows.length;
  const totalsRow = sheet.getRow(lastDataRow + 1);
  totalsRow.values = [
    '',
    'TỔNG CỘNG',
    'Tổng cycle time',
    totalCycleTime,
    totalProposed,
    '',
    Math.max(0, Math.floor(proposedLineCapacity || 0)),
    '',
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
      horizontal: column === 4 || column === 5 || column === 7 ? 'right' : 'left',
      wrapText: true,
    };
  }
  totalsRow.getCell(4).numFmt = '0.00" s/pcs"';
  totalsRow.getCell(5).numFmt = '0';
  totalsRow.getCell(7).numFmt = '#,##0" pcs"';
  totalsRow.height = 28;

  const noteRowNumber = totalsRow.number + 1;
  writeMerged(
    sheet,
    `B${noteRowNumber}:I${noteRowNumber}`,
    'Ghi chú: Dòng nền xám là đề xuất đã được chỉnh sửa.',
    {
      font: noteFont,
      alignment: { vertical: 'middle' },
    }
  );
  sheet.getRow(noteRowNumber).height = 18;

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
  sheet.printArea = `A1:I${noteRowNumber}`;
  sheet.headerFooter.oddFooter =
    '&LSuper Tec ERP · Đề xuất nhân lực&C&RTrang &P/&N';

  const buffer = await workbook.xlsx.writeBuffer();
  const datePart = String(
    plan.production_date || new Date().toISOString()
  ).replace(/-/g, '').slice(0, 8);
  const fileName = `AI_De_xuat_nhan_luc_${safeFileName(
    planCode,
    'ke_hoach'
  )}_${datePart}.xlsx`;
  saveAs(new Blob([buffer]), fileName);
  return fileName;
}
