const crypto = require("crypto");
const db = require("../../database.js");

const AI_SETTINGS_KEY = "ai.production-planning";

const all = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || []))),
  );

const get = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null))),
  );

const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    }),
  );

const nowIso = () => new Date().toISOString();

// Khóa mã hoá dùng chung với DigiKey để không thêm biến môi trường mới.
// Ưu tiên DIGIKEY_TOKEN_ENCRYPTION_KEY, fallback sang JWT_SECRET.
function encryptionKey() {
  const secret = String(
    process.env.DIGIKEY_TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET || "",
  ).trim();
  if (!secret) {
    throw new Error(
      "Thiếu DIGIKEY_TOKEN_ENCRYPTION_KEY hoặc JWT_SECRET trong backend/.env.secrets.",
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

function encrypt(value) {
  if (value == null || value === "") return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64")).join(".");
}

function decrypt(value) {
  if (!value) return "";
  const parts = String(value).split(".");
  if (parts.length !== 3) return "";
  try {
    const [ivRaw, tagRaw, encryptedRaw] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(ivRaw, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedRaw, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

async function readSettings(key) {
  const row = await get(`SELECT * FROM app_settings WHERE key = ?`, [key]);
  if (!row) return null;
  if (Number(row.is_encrypted) === 1) {
    return decrypt(row.value);
  }
  return row.value;
}

async function writeSetting(key, value, { encrypted = false, actor = "" } = {}) {
  const stored = encrypted ? encrypt(value) : value ?? "";
  await run(
    `INSERT INTO app_settings (key, value, is_encrypted, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       is_encrypted = excluded.is_encrypted,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`,
    [key, stored, encrypted ? 1 : 0, actor || "", nowIso()],
  );
}

async function deleteSetting(key) {
  await run(`DELETE FROM app_settings WHERE key = ?`, [key]);
}

// ====== AI cho Production Planning ======
const AI_FIELDS = ["provider", "base_url", "api_key", "model", "enabled"];

async function getAiSettings() {
  const raw = await readSettings(AI_SETTINGS_KEY);
  const parsed = raw ? safeParse(raw) : null;
  const settings = {
    provider: parsed?.provider || "groq",
    base_url: parsed?.base_url || "",
    api_key: parsed?.api_key || "",
    model: parsed?.model || "",
    enabled: parsed?.enabled === true,
  };
  return settings;
}

async function saveAiSettings(payload = {}, actor = "") {
  const current = await getAiSettings();
  const next = {
    provider: String(payload.provider || current.provider).trim().toLowerCase(),
    base_url: String(payload.base_url ?? current.base_url ?? "").trim(),
    model: String(payload.model ?? current.model ?? "").trim(),
    enabled:
      payload.enabled === undefined ? current.enabled : !!payload.enabled,
    api_key:
      payload.api_key === undefined || payload.api_key === ""
        ? current.api_key
        : String(payload.api_key).trim(),
  };

  await writeSetting(AI_SETTINGS_KEY, JSON.stringify(next), {
    encrypted: true,
    actor,
  });
  return next;
}

async function clearAiSettings() {
  await deleteSetting(AI_SETTINGS_KEY);
}

function safeParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = {
  AI_SETTINGS_KEY,
  getAiSettings,
  saveAiSettings,
  clearAiSettings,
  readSettings,
  writeSetting,
  deleteSetting,
  encrypt,
  decrypt,
  all,
  get,
  run,
};
