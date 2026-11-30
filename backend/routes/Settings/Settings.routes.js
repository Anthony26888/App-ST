const express = require("express");
const { requireAdmin, requireAuthStrict } = require("../../middleware/auth.js");
const mouser = require("../../services/mouser.service.js");
const {
  getAiSettings,
  saveAiSettings,
  clearAiSettings,
} = require("../../services/ProductionPlanning/appSettings.service.js");
const {
  PROVIDER_PRESETS,
  PROVIDER_LABELS,
  testAiConnection,
} = require("../../services/ProductionPlanning/aiEstimate.service.js");

const router = express.Router();

function actorFrom(req) {
  return String(req.headers["x-username"] || "").trim();
}

router.get("/AI", requireAdmin, async (req, res) => {
  try {
    const settings = await getAiSettings();
    res.json({
      provider: settings.provider,
      provider_label: PROVIDER_LABELS[settings.provider] || settings.provider,
      base_url: settings.base_url,
      model: settings.model,
      enabled: settings.enabled,
      has_api_key: !!settings.api_key,
      api_key_hint: settings.api_key
        ? `${settings.api_key.slice(0, 4)}…${settings.api_key.slice(-4)}`
        : "",
      presets: Object.entries(PROVIDER_PRESETS).map(([value, preset]) => ({
        value,
        label: PROVIDER_LABELS[value] || value,
        base_url: preset.base_url,
        model: preset.model,
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put("/AI", requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const settings = await saveAiSettings(body, actorFrom(req));
    res.json({
      message: "Đã lưu cấu hình AI",
      provider: settings.provider,
      base_url: settings.base_url,
      model: settings.model,
      enabled: settings.enabled,
      has_api_key: !!settings.api_key,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/AI", requireAdmin, async (req, res) => {
  try {
    await clearAiSettings();
    res.json({ message: "Đã xoá cấu hình AI" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/AI/Test", requireAdmin, async (req, res) => {
  try {
    const result = await testAiConnection();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/Mouser", requireAuthStrict, (req, res) => {
  res.json({
    configured: mouser.isConfigured(),
    api_key_hint: mouser.apiKeyHint(),
  });
});

router.post("/Mouser/Test", requireAuthStrict, async (req, res) => {
  try {
    const result = await mouser.testConnection();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
