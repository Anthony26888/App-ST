const fs = require("fs");
const path = require("path");

const HEADERS_FILE = path.join(__dirname, ".auth-headers.json");

/**
 * Header auth dùng chung cho các lệnh gọi API trực tiếp từ test.
 * Được sinh ở globalSetup (đăng nhập 1 lần duy nhất).
 */
function authHeaders() {
  if (!fs.existsSync(HEADERS_FILE)) return {};
  return JSON.parse(fs.readFileSync(HEADERS_FILE, "utf8"));
}

module.exports = { authHeaders };
