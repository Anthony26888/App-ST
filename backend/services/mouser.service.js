const axios = require("axios");
const { toNumber, normalizeMpn } = require("../utils/digikeyComponentPricing.js");

const DEFAULT_BASE = "https://api.mouser.com/api/v2/search";

function apiKey() {
  return String(process.env.MOUSER_API_KEY || "").trim();
}

function isConfigured() {
  return Boolean(apiKey());
}

function apiKeyHint() {
  const key = apiKey();
  if (!key) return "";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

function baseUrl() {
  return String(process.env.MOUSER_SEARCH_BASE || DEFAULT_BASE).replace(/\/+$/, "");
}

function batchSize() {
  return Math.max(1, Math.min(50, Number(process.env.MOUSER_BATCH_SIZE || 10)));
}

function maxRetries() {
  return Math.max(0, Number(process.env.MOUSER_MAX_RETRIES || 3));
}

function timeout() {
  return Number(process.env.MOUSER_HTTP_TIMEOUT_MS || 30000);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function text(value) {
  return String(value ?? "").trim();
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function chunk(values, size) {
  const list = Array.isArray(values) ? values : [];
  const batch = Math.max(1, Number(size) || 10);
  const result = [];
  for (let index = 0; index < list.length; index += batch) {
    result.push(list.slice(index, index + batch));
  }
  return result;
}

function parseMoney(value) {
  return toNumber(String(value ?? "").replace(/[^\d.,-]/g, ""));
}

function complianceValue(part, pattern) {
  const list = Array.isArray(part?.ProductCompliance) ? part.ProductCompliance : [];
  const match = list.find((item) =>
    pattern.test(String(item?.ComplianceName || "")),
  );
  return text(match?.ComplianceValue);
}

async function request(path, payload) {
  const url = `${baseUrl()}/${path}`;
  let attempt = 0;
  while (true) {
    try {
      const response = await axios.post(url, payload, {
        params: { apiKey: apiKey() },
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        timeout: timeout(),
      });
      return response.data || {};
    } catch (error) {
      const status = error.response?.status;
      const retryable = status === 429 || (status >= 500 && status <= 599) || !status;
      if (!retryable || attempt >= maxRetries()) throw error;
      const retryAfter = Number(error.response?.headers?.["retry-after"]);
      const backoff = Number.isFinite(retryAfter)
        ? Math.max(0, retryAfter * 1000)
        : Math.min(30000, 1000 * 2 ** attempt);
      await sleep(backoff + Math.floor(Math.random() * 250));
      attempt += 1;
    }
  }
}

function selectPrice(part, quantityRequested) {
  const rawBreaks = Array.isArray(part?.PriceBreaks) ? part.PriceBreaks : [];
  const breaks = rawBreaks
    .map((item) => ({
      quantity: toNumber(item?.Quantity),
      price:
        toNumber(item?.RawPrice) > 0
          ? toNumber(item.RawPrice)
          : parseMoney(item?.Price),
      currency: text(item?.Currency || "USD").toUpperCase() || "USD",
    }))
    .filter((item) => item.price > 0)
    .sort((a, b) => a.quantity - b.quantity);

  const usdBreaks = breaks.filter((item) => item.currency === "USD");
  if (!usdBreaks.length) return null;

  const quantity = Math.max(1, Math.ceil(toNumber(quantityRequested, 1)));
  const moq = toNumber(part?.Min);
  const quantityPurchased = Math.max(quantity, moq);

  let selected = usdBreaks[0];
  for (const item of usdBreaks) {
    if (item.quantity <= quantityPurchased) selected = item;
  }

  return {
    quantity,
    quantityPurchased,
    moq,
    unitPrice: selected.price,
    extendedPrice: round2(selected.price * quantityPurchased),
  };
}

function normalizePart(part, requestedMpn, quantityRequested) {
  const price = selectPrice(part, quantityRequested);
  if (!price) return null;

  const warnings = [];
  let matchStatus = "MATCHED";
  if (price.moq > 0 && price.quantity < price.moq) {
    matchStatus = "MOQ_APPLIED";
    warnings.push(`Áp dụng MOQ ${price.moq}`);
  }

  const lifecycle = text(part?.LifecycleStatus);
  if (/obsolete|end of life/i.test(lifecycle)) {
    warnings.push("Linh kiện Obsolete (Mouser)");
  }
  const stockQty = toNumber(part?.AvailabilityInStock, null);
  if (stockQty != null && stockQty <= 0) {
    warnings.push("Mouser: hết hàng");
  }

  const imageUrl = text(part?.ImagePath);
  const leadTime = text(part?.LeadTime);
  const leadWeeksMatch = leadTime.match(/(\d+(?:\.\d+)?)\s*(day|week)/i);
  let leadWeeks = "";
  if (leadWeeksMatch) {
    const amount = Number(leadWeeksMatch[1]);
    leadWeeks = String(
      /day/i.test(leadWeeksMatch[2]) ? round2(amount / 7) : amount,
    );
  }

  return {
    mpn: text(part?.ManufacturerPartNumber) || requestedMpn,
    requested_mpn: requestedMpn,
    original_mpn: requestedMpn,
    manufacturer: text(part?.Manufacturer) || text(part?.ActualMfrName),
    description: text(part?.Description),
    mouser_pn: text(part?.MouserPartNumber),
    quantity_requested: price.quantity,
    quantity_purchased: price.quantityPurchased,
    moq: price.moq,
    unit_price_usd: price.unitPrice,
    extended_price_usd: price.extendedPrice,
    availability: stockQty,
    quantity_available: stockQty,
    stock_status: lifecycle || text(part?.Availability),
    lead_time: leadTime,
    lead_weeks: leadWeeks,
    part_status: lifecycle,
    rohs_status: text(part?.ROHSStatus),
    country_of_origin: complianceValue(part, /country|origin/i),
    us_tariff: complianceValue(part, /hts|tariff/i),
    image_url: imageUrl,
    thumbnail_url: imageUrl,
    match_status: matchStatus,
    warnings,
    price_source: "mouser",
  };
}

function collectParts(data) {
  const parts = data?.SearchResults?.Parts;
  return Array.isArray(parts) ? parts : [];
}

function responseErrors(data) {
  const errors = data?.Errors;
  return Array.isArray(errors) ? errors : [];
}

async function searchBatch(items, manufacturerName) {
  const partNumber = items.map((item) => text(item.mpn)).filter(Boolean).join("|");
  if (!partNumber) return { data: null, calls: 0 };

  const payload = {
    SearchByPartMfrNameRequest: {
      mouserPartNumber: partNumber,
      manufacturerName: manufacturerName || "",
      partSearchOptions: "Exact",
    },
  };

  let calls = 1;
  let data = await request("partnumberandmanufacturer", payload);
  if (
    !collectParts(data).length &&
    (responseErrors(data).length || manufacturerName)
  ) {
    calls += 1;
    data = await request("partnumber", {
      SearchByPartRequest: {
        mouserPartNumber: partNumber,
        partSearchOptions: "Exact",
      },
    });
  }
  return { data, calls };
}

async function searchParts(requests) {
  const list = (Array.isArray(requests) ? requests : []).filter((item) =>
    normalizeMpn(item?.mpn),
  );
  const results = new Map();
  const errors = [];
  let calls = 0;
  if (!list.length || !isConfigured()) return { results, calls, errors };

  for (const batch of chunk(list, batchSize())) {
    const names = new Set(
      batch.map((item) => text(item.manufacturer).toUpperCase()).filter(Boolean),
    );
    const manufacturerName =
      names.size === 1
        ? text(batch.find((item) => text(item.manufacturer))?.manufacturer)
        : "";

    let response;
    try {
      response = await searchBatch(batch, manufacturerName);
    } catch (error) {
      errors.push(
        error?.response?.data?.Errors?.[0]?.Message ||
          error?.message ||
          "Lỗi gọi Mouser",
      );
      const status = error.response?.status;
      if (status === 401 || status === 403) break;
      continue;
    }

    calls += response.calls;
    const parts = collectParts(response.data);
    if (!parts.length) {
      for (const item of responseErrors(response.data)) {
        if (item?.Message) errors.push(item.Message);
      }
      continue;
    }

    const byMpn = new Map();
    for (const part of parts) {
      const key = normalizeMpn(
        text(part?.ManufacturerPartNumber) || text(part?.MouserPartNumber),
      );
      if (key && !byMpn.has(key)) byMpn.set(key, part);
    }

    for (const item of batch) {
      const key = normalizeMpn(item.mpn);
      const part = byMpn.get(key);
      if (!part) continue;
      const normalized = normalizePart(part, text(item.mpn), item.quantity);
      if (normalized) results.set(key, normalized);
    }
  }

  if (errors.length) {
    console.warn("[Mouser] Lỗi khi lấy giá:", errors.slice(0, 3));
  }

  return { results, calls, errors };
}

async function testConnection() {
  if (!isConfigured()) {
    return {
      ok: false,
      configured: false,
      message: "Chưa cấu hình MOUSER_API_KEY trong backend/.env.secrets.",
    };
  }

  try {
    const response = await axios.get(`${baseUrl()}/manufacturerlist`, {
      params: { apiKey: apiKey() },
      headers: { Accept: "application/json" },
      timeout: timeout(),
    });
    const data = response.data || {};
    const errors = responseErrors(data);
    if (errors.length) {
      return {
        ok: false,
        configured: true,
        message: errors[0]?.Message || "Mouser trả về lỗi.",
        errors,
      };
    }

    const list = data.MouserManufacturerList;
    const count =
      Number(list?.Count) ||
      (Array.isArray(list?.ManufacturerList)
        ? list.ManufacturerList.length
        : 0);
    return {
      ok: true,
      configured: true,
      message: `Kết nối Mouser thành công (${count} nhà sản xuất).`,
      manufacturer_count: count,
    };
  } catch (error) {
    const message =
      error?.response?.data?.Errors?.[0]?.Message ||
      error?.message ||
      "Không kết nối được Mouser.";
    return { ok: false, configured: true, message };
  }
}

module.exports = {
  isConfigured,
  apiKeyHint,
  testConnection,
  searchParts,
  normalizePart,
};
