const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-digikey-shared-token-test.db",
);
process.env.DB_PATH = tempDbPath;
process.env.DIGIKEY_OAUTH_OWNER = "admin";

try {
  fs.unlinkSync(tempDbPath);
} catch {
  // ignore missing file
}

const db = require("../database.js");
const oauth = require("../services/digikeyOAuth.service.js");

const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    }),
  );

describe("DigiKey shared token owner", () => {
  afterAll(async () => {
    await new Promise((resolve) => db.close(resolve));
    try {
      fs.unlinkSync(tempDbPath);
    } catch {
      // ignore
    }
  });

  test("getStatus resolves token owner from DIGIKEY_OAUTH_OWNER", async () => {
    await run(
      `INSERT INTO DigiKeyOAuthTokens
        (username, access_token_enc, refresh_token_enc, token_type,
         expires_at, needs_reconnect, created_at, updated_at)
       VALUES (?, ?, ?, 'Bearer', ?, 0, ?, ?)`,
      ["admin", "enc-access", "enc-refresh", Date.now() + 3600000, "now", "now"],
    );

    expect(oauth.resolveTokenOwner("kd")).toBe("admin");
    const status = await oauth.getStatus("kd");
    expect(status.connected).toBe(true);
    expect(status.token_owner).toBe("admin");
    expect(status.shared).toBe(true);

    const ownerStatus = await oauth.getStatus("admin");
    expect(ownerStatus.connected).toBe(true);
    expect(ownerStatus.shared).toBe(false);
  });
});
