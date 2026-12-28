const { getCaller } = require("../../middleware/auth.js");
const oauth = require("../../services/digikeyOAuth.service.js");
const quota = require("../../services/digikeyQuota.service.js");

function redirectBase() {
  return String(process.env.APP_FRONTEND_URL || "https://erpst.io.vn").replace(
    /\/+$/,
    "",
  );
}

function redirectSettings(params, returnTo = "") {
  const query = new URLSearchParams(params).toString();
  const target = oauth.safeReturnTo(returnTo) || "/Cai-dat";
  const base = `${redirectBase()}${target}`;
  return `${base}${base.includes("?") ? "&" : "?"}${query}`;
}

module.exports = () => ({
  async start(req, res) {
    try {
      const username = getCaller(req).username;
      if (!username) {
        return res.status(401).json({ error: "Chưa đăng nhập" });
      }
      if (!oauth.isConfigured()) {
        return res.status(400).json({
          error:
            "Thiếu cấu hình DigiKey. Cần DIGIKEY_CLIENT_ID, DIGIKEY_CLIENT_SECRET và DIGIKEY_REDIRECT_URI.",
        });
      }
      const returnTo = oauth.safeReturnTo(
        req.query.return_to || req.body?.return_to,
      );
      const url = oauth.buildAuthorizeUrl(username, { returnTo });
      res.json({ url });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async callback(req, res) {
    const { code, state, error, error_description: errorDescription } = req.query;
    let payload = null;
    try {
      payload = state ? oauth.consumeState(state) : null;
    } catch {
      payload = null;
    }
    const caller = getCaller(req).username;
    const owner =
      String(payload?.owner || "").trim() ||
      (caller ? oauth.resolveTokenOwner(caller) : "");
    const returnTo = payload?.return_to || "";
    try {
      if (error) {
        return res.redirect(
          redirectSettings(
            { digikey: "error", message: String(errorDescription || error) },
            returnTo,
          ),
        );
      }
      if (!code) {
        return res.redirect(
          redirectSettings(
            { digikey: "error", message: "DigiKey không trả authorization code." },
            returnTo,
          ),
        );
      }
      if (!owner) throw new Error("State OAuth thiếu owner.");
      const config = oauth.getConfig();
      const tokenData = await oauth.exchangeCode(code, config.redirectUri);
      await oauth.saveTokens(owner, tokenData);
      return res.redirect(
        redirectSettings({ digikey: "connected" }, returnTo),
      );
    } catch (err) {
      console.error("[DigiKey OAuth] Callback lỗi:", err.message);
      return res.redirect(
        redirectSettings(
          {
            digikey: "error",
            message: err.message || "Kết nối DigiKey thất bại.",
          },
          returnTo,
        ),
      );
    }
  },

  async status(req, res) {
    try {
      const username = getCaller(req).username;
      if (!username) {
        return res.status(401).json({ error: "Chưa đăng nhập" });
      }
      const status = await oauth.getStatus(username);
      res.json({
        ...status,
        quota: quota.getSummary(),
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  async disconnect(req, res) {
    try {
      const username = getCaller(req).username;
      if (!username) {
        return res.status(401).json({ error: "Chưa đăng nhập" });
      }
      await oauth.disconnect(username);
      res.json({ message: "Đã ngắt kết nối DigiKey", connected: false });
    } catch (error) {
      res
        .status(error.code === "DIGIKEY_SHARED_TOKEN" ? 403 : 500)
        .json({ error: error.message });
    }
  },
});
