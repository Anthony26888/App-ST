const { getAiSettings } = require("./appSettings.service.js");

const TIMEOUT_MS = 45_000;

// ====== Provider presets ======
// base_url mặc định theo chuẩn OpenAI-compatible cho từng provider.
const PROVIDER_PRESETS = {
  groq: {
    base_url: "https://api.groq.com/openai/v1",
    model: "llama-3.1-8b-instant",
    auth_header: "Authorization",
    auth_prefix: "Bearer ",
  },
  openai: {
    base_url: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    auth_header: "Authorization",
    auth_prefix: "Bearer ",
  },
  gemini: {
    base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.0-flash",
    auth_header: "Authorization",
    auth_prefix: "Bearer ",
  },
  openrouter: {
    base_url: "https://openrouter.ai/api/v1",
    model: "meta-llama/llama-3.1-8b-instruct",
    auth_header: "Authorization",
    auth_prefix: "Bearer ",
  },
  ollama: {
    base_url: "http://localhost:11434/v1",
    model: "llama3:latest",
    auth_header: "Authorization",
    auth_prefix: "Bearer ",
  },
};

const PROVIDER_LABELS = {
  groq: "Groq",
  openai: "OpenAI",
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  ollama: "Ollama (self-host)",
};

// ====== Bảng định mức mặc định (fallback khi AI không dùng được) ======
// Đơn vị: giây / pcs cho 1 công đoạn đơn vị.
const DEFAULT_PROCESS_TIMES = [
  {
    match: ["solder", "smt", "kem han", "kem hàn", "reflow", "tin", "hàn"],
    standard_seconds: 600,
    stations: [
      { name: "In kem hàn", seconds: 120 },
      { name: "Gắn linh kiện", seconds: 300 },
      { name: "Reflow + AOI", seconds: 180 },
    ],
  },
  {
    match: ["lap rap", "lắp ráp", "assembly", "asm", "gắn hộp", "gắn antec"],
    standard_seconds: 420,
    stations: [
      { name: "Lắp cụm", seconds: 240 },
      { name: "Bắt vít", seconds: 180 },
    ],
  },
  {
    match: ["qc", "kiểm tra", "kiem tra", "test", "aoi", "inspection"],
    standard_seconds: 300,
    stations: [
      { name: "Kiểm tra chức năng", seconds: 180 },
      { name: "Kiểm tra ngoại quan", seconds: 120 },
    ],
  },
  {
    match: ["dong goi", "đóng gói", "packing", "pk", "dán nhãn"],
    standard_seconds: 200,
    stations: [{ name: "Đóng gói", seconds: 200 }],
  },
  {
    match: ["kiem tra", "kiểm tra", "vệ sinh", "ve sinh", "solder", "hàn"],
    standard_seconds: 240,
    stations: [{ name: "Công đoạn", seconds: 240 }],
  },
];

const FALLBACK_SECONDS = 240;

function singleStation(processName, seconds) {
  const name = String(processName || "").trim() || "Công đoạn";
  return [{ name, seconds: Math.max(0, Number(seconds) || 0) }];
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function fallbackEstimate(processName) {
  const name = normalize(processName);
  for (const item of DEFAULT_PROCESS_TIMES) {
    if (item.match.some((keyword) => name.includes(keyword))) {
      return {
        source: "default",
        standard_seconds: item.standard_seconds,
        reference_actual_seconds: Math.round(item.standard_seconds * 1.08),
        stations: singleStation(processName, item.standard_seconds),
        reasoning:
          "Dùng định mức mặc định theo nhóm công đoạn (AI không khả dụng).",
      };
    }
  }
  return {
    source: "default",
    standard_seconds: FALLBACK_SECONDS,
    reference_actual_seconds: FALLBACK_SECONDS,
    stations: singleStation(processName, FALLBACK_SECONDS),
    reasoning:
      "Dùng định mức mặc định chung (AI không khả dụng hoặc chưa cấu hình).",
  };
}

const SYSTEM_PROMPT = [
  "Bạn là chuyên gia lập kế hoạch sản xuất (SMT/Assembly/QC/Packing).",
  "Nhiệm vụ: ước tính TỔNG THỜI GIAN ĐỊNH MỨC (standard time) của một công đoạn sản xuất điện tử.",
  "Đơn vị: giây trên 1 sản phẩm (s/pcs), cho 1 nhân viên làm tay.",
  "Quy tắc:",
  "- Trả về DUY NHẤT một JSON hợp lệ, không thêm text, không dùng markdown.",
  '- JSON: {"standard_seconds": <số tổng>, "reference_actual_seconds": <số>, "reasoning": "<giải thích ngắn>"}',
  "- Chỉ trả về tổng thời gian cho cả công đoạn, KHÔNG chia thành nhiều trạm hoặc quy trình con.",
  "- reference_actual_seconds lớn hơn standard_seconds khoảng 5-10%.",
  "- Nếu tên công đoạn không rõ, dùng giá trị trung tính 240s và giải thích.",
].join("\n");

function buildUserPrompt(processName, departmentName) {
  return [
    "Tên công đoạn:",
    processName || "(chưa rõ)",
    "",
    "Phòng ban:",
    departmentName || "(chưa rõ)",
    "",
    'Trả về JSON theo đúng format đã nêu trong system prompt.',
  ].join("\n");
}

function parseJsonLoose(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;

  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;

  try {
    return JSON.parse(candidate);
  } catch {
    /* thử bóc object */
  }

  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(candidate.slice(start, end + 1));
    } catch {
      /* thử bóc array */
    }
  }

  const arrayStart = candidate.indexOf("[");
  const arrayEnd = candidate.lastIndexOf("]");
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    try {
      return JSON.parse(candidate.slice(arrayStart, arrayEnd + 1));
    } catch {
      return null;
    }
  }
  return null;
}

async function callProvider(
  settings,
  userPrompt,
  systemPrompt = SYSTEM_PROMPT,
  options = {},
) {
  const { maxTokens = 800, temperature = 0.2 } = options || {};
  const preset = PROVIDER_PRESETS[settings.provider] || PROVIDER_PRESETS.groq;
  const baseUrl = String(settings.base_url || preset.base_url)
    .trim()
    .replace(/\/+$/, "");
  const model = String(settings.model || preset.model).trim();
  const apiKey = String(settings.api_key || "").trim();
  const authHeader = preset.auth_header || "Authorization";
  const authPrefix = apiKey ? preset.auth_prefix || "Bearer " : "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [authHeader]: `${authPrefix}${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `AI provider trả về ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      );
    }

    const payload = await response.json();
    const content =
      payload?.choices?.[0]?.message?.content ??
      payload?.choices?.[0]?.text ??
      "";
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ước tính TG định mức của công đoạn.
 * Luôn trả về kết quả hợp lệ: nếu AI lỗi/chưa cấu hình → fallback định mức mặc định.
 */
async function estimateProcessTime({ processName, departmentName } = {}) {
  const settings = await getAiSettings();
  const userPrompt = buildUserPrompt(processName, departmentName);

  if (!settings.enabled || !settings.api_key) {
    const fallback = fallbackEstimate(processName);
    return {
      ...fallback,
      provider: settings.provider || null,
      warning: settings.enabled
        ? "Chưa cấu hình API key AI, dùng định mức mặc định."
        : "Tính năng AI đang tắt, dùng định mức mặc định.",
    };
  }

  try {
    const content = await callProvider(settings, userPrompt);
    const parsed = parseJsonLoose(content);
    if (!parsed) throw new Error("AI không trả về JSON hợp lệ");

    const standard = Math.max(0, Number(parsed.standard_seconds) || 0);
    if (standard <= 0) throw new Error("AI không trả về thời gian định mức hợp lệ");

    const reference = Math.max(0, Number(parsed.reference_actual_seconds) || standard);

    return {
      source: "ai",
      provider: settings.provider,
      model: settings.model,
      standard_seconds: standard,
      reference_actual_seconds: reference,
      stations: singleStation(processName, standard),
      reasoning: String(parsed.reasoning || "").slice(0, 500),
    };
  } catch (error) {
    const fallback = fallbackEstimate(processName);
    return {
      ...fallback,
      provider: settings.provider,
      warning: `AI không khả dụng (${error.message}). Đã dùng định mức mặc định.`,
    };
  }
}

async function testAiConnection() {
  const settings = await getAiSettings();
  if (!settings.api_key) {
    return {
      ok: false,
      message: "Chưa cấu hình API key.",
      provider: settings.provider,
    };
  }

  try {
    const content = await callProvider(
      settings,
      'Trả về DUY NHẤT JSON: {"ok":true,"message":"ket_noi_thanh_cong"}',
    );
    return {
      ok: true,
      message: `Kết nối thành công. Phản hồi: ${String(content).slice(0, 120)}`,
      provider: settings.provider,
      model: settings.model,
    };
  } catch (error) {
    return {
      ok: false,
      message: `Kết nối thất bại: ${error.message}`,
      provider: settings.provider,
    };
  }
}

module.exports = {
  PROVIDER_PRESETS,
  PROVIDER_LABELS,
  DEFAULT_PROCESS_TIMES,
  estimateProcessTime,
  fallbackEstimate,
  testAiConnection,
  callProvider,
  parseJsonLoose,
};
