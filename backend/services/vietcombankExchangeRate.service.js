const axios = require("axios");

const VCB_URL = "https://www.vietcombank.com.vn/api/exchangerates";
const CACHE_TTL_MS = 10 * 60 * 1000;

let cache = {
  rate: 0,
  date: "",
  fetchedAt: 0,
};

function todayIso() {
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

async function fetchRate() {
  const requestedDate = todayIso();
  const response = await axios.get(VCB_URL, {
    params: { date: requestedDate },
    timeout: 15000,
    headers: { "User-Agent": "ERP-ST/1.0" },
  });
  const rows = Array.isArray(response.data?.Data) ? response.data.Data : [];
  const usd = rows.find(
    (row) => String(row?.currencyCode || "").toUpperCase() === "USD",
  );
  const rate = Number(String(usd?.sell ?? "").replace(/,/g, ""));
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("Không đọc được tỷ giá USD bán của Vietcombank.");
  }
  const rawDate = String(response.data?.Date || requestedDate);
  return {
    rate,
    date: /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : requestedDate,
  };
}

async function getUsdSellRate({ force = false } = {}) {
  const now = Date.now();
  if (!force && cache.rate > 0 && now - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      rate: cache.rate,
      date: cache.date,
      source: "Vietcombank",
      rate_type: "sell",
      cached: true,
      stale: false,
    };
  }

  try {
    const fresh = await fetchRate();
    cache = { ...fresh, fetchedAt: now };
    return {
      rate: cache.rate,
      date: cache.date,
      source: "Vietcombank",
      rate_type: "sell",
      cached: false,
      stale: false,
    };
  } catch (error) {
    if (cache.rate > 0) {
      return {
        rate: cache.rate,
        date: cache.date,
        source: "Vietcombank",
        rate_type: "sell",
        cached: true,
        stale: true,
        warning: error.message,
      };
    }
    throw error;
  }
}

module.exports = { getUsdSellRate };
