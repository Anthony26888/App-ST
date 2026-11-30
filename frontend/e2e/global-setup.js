const fs = require("fs");
const path = require("path");

const API = process.env.E2E_API_URL || "http://localhost:3100/api";
const BASE = process.env.E2E_BASE_URL || "http://localhost:8080";
const USER = process.env.E2E_USER || "admin";
const PASSWORD = process.env.E2E_PASSWORD || "admin123";

const STORAGE_FILE = path.join(__dirname, ".auth.json");
const HEADERS_FILE = path.join(__dirname, ".auth-headers.json");

/**
 * Phiên đăng nhập là single-session (mỗi lần login sẽ đá phiên cũ).
 * Vì vậy đăng nhập đúng 1 lần ở globalSetup và lưu storageState
 * để mọi spec file dùng chung phiên này.
 */
module.exports = async () => {
  const res = await fetch(`${API}/Users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ Username: USER, Password: PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(
      `Không đăng nhập được E2E (${res.status}): ${await res.text()}`,
    );
  }
  const body = await res.json();

  const state = {
    cookies: [],
    origins: [
      {
        origin: BASE,
        localStorage: [
          { name: "token", value: body.token },
          { name: "Username", value: USER },
          { name: "SessionId", value: body.sessionId },
          { name: "LevelUser", value: "Admin" },
          { name: "User", value: USER },
        ],
      },
    ],
  };

  fs.writeFileSync(STORAGE_FILE, JSON.stringify(state), "utf8");
  fs.writeFileSync(
    HEADERS_FILE,
    JSON.stringify({
      "X-Username": USER,
      "X-Session-Token": body.sessionId,
      "Content-Type": "application/json",
    }),
    "utf8",
  );
};
