const fs = require("fs");
const path = require("path");
const PizZip = require("pizzip");
const Docxtemplater = require("docxtemplater");
const db = require("../database.js");

const TEMPLATE_PATH = path.join(__dirname, "../templates/MachineHistory.docx");

const get = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))),
  );

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

function formatDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return text;
}

function formatMonthYear(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const iso = text.match(/^(\d{4})-(\d{2})/);
  if (iso) return `${iso[2]}/${iso[1]}`;
  return text;
}

function parseAccessories(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseMachineSpecs(moTa) {
  const lines = String(moTa || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const specs = {
    CongSuat: "",
    KichThuoc: "",
    TrongLuong: "",
    ModelMay: "",
    SN: "",
    MoTaConLai: "",
  };
  const keys = {
    CongSuat: /^công\s*suất\s*:/i,
    KichThuoc: /^kích\s*thước\s*:/i,
    TrongLuong: /^trọng\s*lượng\s*:/i,
    ModelMay: /^model\s*:/i,
    SN: /^s\/?n\s*:/i,
  };
  const rest = [];
  for (const line of lines) {
    let matched = false;
    for (const [field, pattern] of Object.entries(keys)) {
      const m = line.match(pattern);
      if (m) {
        specs[field] = line.slice(m[0].length).trim();
        matched = true;
        break;
      }
    }
    if (!matched) rest.push(line);
  }
  specs.MoTaConLai = rest.join("\n");
  return specs;
}

function buildAccessoryRows(maintenanceRows) {
  const seen = new Map();
  for (const row of maintenanceRows) {
    for (const part of parseAccessories(row.Accessories)) {
      if (!part) continue;
      const name = String(part.TenPhuTung || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const current = seen.get(key);
      if (current) {
        current.SoLuong += Number(part.SoLuongSuDung) || 0;
      } else {
        seen.set(key, {
          TenPhuTung: name,
          QuyCach: "",
          SoLuong: Number(part.SoLuongSuDung) || 0,
          DonVi: String(part.DonVi || "").trim(),
          GhiChu: String(part.GhiChu || "").trim(),
        });
      }
    }
  }
  return Array.from(seen.values()).map((part, index) => ({
    STT: index + 1,
    TenPhuTung: part.TenPhuTung,
    QuyCach: part.QuyCach,
    SoLuong: part.SoLuong,
    GhiChu: [part.DonVi, part.GhiChu].filter(Boolean).join(" · "),
  }));
}

function buildHistoryRows(maintenanceRows) {
  return maintenanceRows.map((row, index) => {
    const parts = parseAccessories(row.Accessories)
      .map((part) => {
        const name = String(part?.TenPhuTung || "").trim();
        if (!name) return "";
        const qty = Number(part?.SoLuongSuDung) || 0;
        return `${name}${qty ? ` (${qty})` : ""}`;
      })
      .filter(Boolean);
    const notes = [
      String(row.PhuongAn || "").trim(),
      parts.length ? `Phụ tùng: ${parts.join(", ")}` : "",
      Number(row.ChiPhi) ? `Chi phí: ${Number(row.ChiPhi).toLocaleString("vi-VN")} đ` : "",
    ].filter(Boolean);
    return {
      STT: index + 1,
      NgayThang: formatDate(row.NgayBaoTriConvert || row.NgayBaoTri),
      MoTa: String(row.MoTaLoi || "").trim(),
      HuongGiaiQuyet: String(row.BienPhapKhacPhuc || "").trim(),
      NguoiThucHien: String(row.NguoiThucHien || "").trim(),
      NguoiQuanLy: String(row.NguoiTao || "").trim(),
      GhiChu: notes.join(" · "),
    };
  });
}

async function buildMachineHistoryDocx(machineId) {
  const machine = await get(`SELECT * FROM Machine WHERE MaThietBi = ?`, [
    machineId,
  ]);
  if (!machine) return null;

  const maintenanceRows = await all(
    `SELECT m.*,
            CASE WHEN typeof(m.NgayBaoTri) IN ('integer', 'real')
              THEN strftime('%Y-%m-%d', m.NgayBaoTri, 'unixepoch', 'localtime')
              ELSE strftime('%Y-%m-%d', m.NgayBaoTri)
            END AS NgayBaoTriConvert,
            COALESCE(
              '[' || GROUP_CONCAT(
                CASE WHEN s.MaSuDung IS NOT NULL THEN
                  json_object(
                    'id', s.MaSuDung,
                    'TenPhuTung', s.TenPhuTung,
                    'SoLuongSuDung', s.SoLuongSuDung,
                    'DonVi', s.DonVi,
                    'GhiChu', s.GhiChu
                  )
                END
              ) || ']',
              '[]'
            ) AS Accessories
     FROM Maintenance m
     LEFT JOIN SparePartUsage s ON m.MaBaoTri = s.MaBaoTri
     WHERE m.MaThietBi = ?
     GROUP BY m.MaBaoTri
     ORDER BY m.NgayBaoTri ASC, m.MaBaoTri ASC`,
    [machineId],
  );

  const template = fs.readFileSync(TEMPLATE_PATH);
  const zip = new PizZip(template);
  const specs = parseMachineSpecs(machine.MoTa);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
  });

  doc.render({
    TenThietBi: machine.TenThietBi || "",
    MaSo: machine.MachineCode || "",
    NamSX: "",
    NgayNhanMay: "",
    NgayDuaVaoSuDung: formatDate(machine.NgayMua),
    NhanHieu: machine.NhaSanXuat || "",
    NuocSX: machine.NhaSanXuat || "",
    CongSuat: specs.CongSuat,
    ViTri: machine.ViTri || "",
    NguonCap: "",
    PhuKien: [specs.KichThuoc, specs.TrongLuong, specs.ModelMay, specs.SN, specs.MoTaConLai]
      .filter(Boolean)
      .join("\n"),
    PhuTungs: buildAccessoryRows(maintenanceRows),
    LichSu: buildHistoryRows(maintenanceRows),
  });

  return {
    buffer: doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" }),
    filename: `LyLichThietBi_${String(machine.MachineCode || machine.MaThietBi).replace(/[^\w-]/g, "_")}.docx`,
  };
}

module.exports = { buildMachineHistoryDocx };
