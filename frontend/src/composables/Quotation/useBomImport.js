import { computed, ref } from "vue";
import * as XLSX from "xlsx";

const EMPTY_MAPPING = {
  designator: "",
  mpn: "",
  mpn2: "",
  mpn3: "",
  description: "",
  quantity: "",
  package: "",
  pad_count: "",
  process: "",
  note: "",
  manufacturer: "",
  manufacturer2: "",
  manufacturer3: "",
};

function headerMatches(title, regex) {
  return regex.test(String(title || "").trim());
}

function findHeader(headers, regex, used) {
  const found = headers.find(
    (header) => !used.has(header.value) && headerMatches(header.title, regex),
  );
  return found ? found.value : "";
}

function sheetRows(worksheet) {
  return XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: "",
    blankrows: true,
    raw: false,
  });
}

function cell(row, index) {
  if (index === "" || index == null) return "";
  const value = row[index];
  if (value == null) return "";
  return String(value).trim();
}

export function useBomImport() {
  const fileName = ref("");
  let workbookData = null;
  const sheetName = ref("");
  const sheetNames = ref([]);
  const sheetConfigs = ref({});
  const rawRows = ref([]);
  const previewRows = ref([]);
  const headerRow = ref(0);
  const mapping = ref({ ...EMPTY_MAPPING });
  const error = ref("");

  function rowOptionsFor(name = sheetName.value) {
    const rows = sheetConfigs.value[name]?.rawRows || rawRows.value;
    const max = Math.max(0, Math.min(15, rows.length - 1));
    return Array.from({ length: max + 1 }, (_, index) => ({
      title: `Dòng ${index + 1}`,
      value: index,
    }));
  }

  const rowOptions = computed(() => rowOptionsFor());

  const sheetOptions = computed(() =>
    sheetNames.value.map((name) => ({
      title: name,
      value: name,
    })),
  );

  function columnOptionsFor(name = sheetName.value) {
    const config = sheetConfigs.value[name];
    const rows = config ? config.rawRows : rawRows.value;
    const index = config ? config.headerRow : headerRow.value;
    const row = rows[index] || [];
    return row.map((value, index) => ({
      title: value ? String(value) : `Cột ${index + 1}`,
      value: index,
    }));
  }

  const columnOptions = computed(() => columnOptionsFor());

  function autoMapConfig(name) {
    const config = sheetConfigs.value[name];
    if (!config) return { ...EMPTY_MAPPING };
    const options = columnOptionsFor(name);
    const used = new Set();
    const next = { ...EMPTY_MAPPING };

    const assign = (field, regex) => {
      const value = findHeader(options, regex, used);
      if (value !== "") {
        next[field] = value;
        used.add(value);
      }
    };

    assign("designator", /designator|reference|ref\b|vị trí|vi tri/i);
    assign("mpn2", /(mã|ma)\s*(tham\s*khảo|tham\s*khao)\s*2|mpn\W*2|part\s*(number|no|#)\W*2/i);
    assign("mpn3", /(mã|ma)\s*(tham\s*khảo|tham\s*khao)\s*3|mpn\W*3|part\s*(number|no|#)\W*3/i);
    assign("mpn", /(mã|ma)\s*(tham\s*khảo|tham\s*khao)\s*1|mpn\W*1|mpn|part\s*(number|no|#)|partnumber|comment/i);
    assign("description", /description|desc|mô tả|mo ta/i);
    assign("quantity", /qty|quantity|số lượng|so luong/i);
    assign("package", /package|footprint|case\b|vỏ|vo\b/i);
    assign("pad_count", /pad\s*(count|qty|số|so)|số\s*pad|so\s*pad/i);
    assign("process", /process|quy\s*trình|quy\s*trinh|mount\s*process/i);
    assign("note", /note|remark|ghi chú|ghi chu/i);
    assign("manufacturer2", /(nhà|nha)\s*(sản|san)\s*(xuất|xuat).*(tham\s*khảo|tham\s*khao)?\s*2|manufacturer\W*2|mfr\W*2|brand\W*2/i);
    assign("manufacturer3", /(nhà|nha)\s*(sản|san)\s*(xuất|xuat).*(tham\s*khảo|tham\s*khao)?\s*3|manufacturer\W*3|mfr\W*3|brand\W*3/i);
    assign("manufacturer", /(nhà|nha)\s*(sản|san)\s*(xuất|xuat).*(tham\s*khảo|tham\s*khao)?\s*1|^manufacturer$|^mfr$|^brand$|hãng|hang\b/i);

    if (next.mpn === "" && next.description === "") {
      if (options[0]) next.designator = 0;
      if (options[1]) next.mpn = 1;
      if (options[2]) next.description = 2;
      if (options[4]) next.quantity = 4;
    }

    config.mapping = next;
    if (name === sheetName.value) {
      mapping.value = next;
    }
    return next;
  }

  function autoMap() {
    return autoMapConfig(sheetName.value);
  }

  function buildLines(name = sheetName.value) {
    const config = sheetConfigs.value[name];
    const rows = config ? config.rawRows : rawRows.value;
    const start = Number(config ? config.headerRow : headerRow.value) + 1;
    const currentMapping = config ? config.mapping : mapping.value;
    const lines = [];
    for (let i = start; i < rows.length; i++) {
      const row = rows[i] || [];
      const line = {
        designator: cell(row, currentMapping.designator),
        mpn: cell(row, currentMapping.mpn),
        mpn2: cell(row, currentMapping.mpn2),
        mpn3: cell(row, currentMapping.mpn3),
        description: cell(row, currentMapping.description),
        quantity: cell(row, currentMapping.quantity),
        package: cell(row, currentMapping.package),
        pad_count: cell(row, currentMapping.pad_count),
        process_code: cell(row, currentMapping.process),
        note: cell(row, currentMapping.note),
        manufacturer: cell(row, currentMapping.manufacturer),
        manufacturer2: cell(row, currentMapping.manufacturer2),
        manufacturer3: cell(row, currentMapping.manufacturer3),
      };
      if (!line.designator && !line.mpn && !line.description) continue;
      lines.push(line);
    }
    return lines;
  }

  const mappedPreview = computed(() => buildLines().slice(0, 12));

  function sheetRowCount(name) {
    return buildLines(name).length;
  }

  function syncCurrent(name) {
    const config = sheetConfigs.value[name];
    rawRows.value = config?.rawRows || [];
    headerRow.value = config?.headerRow || 0;
    mapping.value = config?.mapping || { ...EMPTY_MAPPING };
    previewRows.value = rawRows.value.slice(0, 12);
  }

  function changeSheet(name) {
    if (!name || !workbookData?.Sheets?.[name]) return;
    error.value = "";
    sheetName.value = name;
    syncCurrent(name);
  }

  async function loadFile(file) {
    error.value = "";
    if (!file) {
      fileName.value = "";
      workbookData = null;
      sheetName.value = "";
      sheetNames.value = [];
      sheetConfigs.value = {};
      rawRows.value = [];
      previewRows.value = [];
      headerRow.value = 0;
      mapping.value = { ...EMPTY_MAPPING };
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      workbookData = XLSX.read(buffer, { type: "array" });
      sheetNames.value = workbookData.SheetNames || [];
      sheetConfigs.value = {};
      sheetNames.value.forEach((name) => {
        const rows = sheetRows(workbookData.Sheets[name]);
        sheetConfigs.value[name] = {
          rawRows: rows,
          headerRow: 0,
          mapping: { ...EMPTY_MAPPING },
        };
        autoMapConfig(name);
      });
      const selectedName = sheetNames.value[0] || "";
      sheetName.value = selectedName;
      fileName.value = file.name;
      syncCurrent(selectedName);
    } catch (err) {
      console.error("Đọc BOM lỗi:", err);
      workbookData = null;
      sheetName.value = "";
      sheetNames.value = [];
      sheetConfigs.value = {};
      rawRows.value = [];
      previewRows.value = [];
      headerRow.value = 0;
      mapping.value = { ...EMPTY_MAPPING };
      error.value = "Không đọc được file BOM. Vui lòng kiểm tra lại file Excel.";
    }
  }

  function changeHeaderRow(value, name = sheetName.value) {
    const config = sheetConfigs.value[name];
    if (!config) return;
    config.headerRow = Number(value) || 0;
    if (name === sheetName.value) headerRow.value = config.headerRow;
    autoMapConfig(name);
  }

  function reset() {
    fileName.value = "";
    workbookData = null;
    sheetName.value = "";
    sheetNames.value = [];
    sheetConfigs.value = {};
    rawRows.value = [];
    previewRows.value = [];
    headerRow.value = 0;
    mapping.value = { ...EMPTY_MAPPING };
    error.value = "";
  }

  return {
    fileName,
    sheetName,
    sheetNames,
    sheetOptions,
    sheetConfigs,
    rawRows,
    previewRows,
    headerRow,
    mapping,
    error,
    rowOptions,
    rowOptionsFor,
    columnOptions,
    columnOptionsFor,
    mappedPreview,
    loadFile,
    changeHeaderRow,
    changeSheet,
    buildLines,
    sheetRowCount,
    autoMap,
    reset,
  };
}
