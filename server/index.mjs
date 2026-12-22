/* Zero-dependency Node.js 24 production server for IELTSLingo (Auth + Cloud Progress Sync + Static SPA) */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const PORT = Number(process.env.PORT || 8788);
const HOST = process.env.HOST || "127.0.0.1";
const DB_PATH = process.env.DB_PATH || path.join(ROOT, "data", "ieltslingo.sqlite");
const RAW_BASE = (process.env.BASE_PATH || "").trim();
const BASE_PATH = RAW_BASE && RAW_BASE !== "/" ? "/" + RAW_BASE.replace(/^\/+|\/+$/g, "") : "";
const APP_VERSION = "2.7.0";

const SESSION_COOKIE = "ielts_sid";
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERS = 100_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap for UserProgress JSON

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS user_progress (
    user_id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Purge expired sessions on boot
db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());

// Optional one-time seed account via environment variables (never hardcoded in git)
if (process.env.SEED_USERNAME && process.env.SEED_PASSWORD) {
  const seedUser = String(process.env.SEED_USERNAME).trim();
  const seedPass = String(process.env.SEED_PASSWORD);
  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(seedUser);
  if (!existing && seedPass.length >= 6) {
    const now = Date.now();
    const { saltHex, hashHex } = hashPassword(seedPass);
    db.prepare(
      "INSERT INTO users (id, username, display_name, password_salt, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(crypto.randomUUID(), seedUser, process.env.SEED_DISPLAY_NAME || seedUser, saltHex, hashHex, now, now);
    console.log(`[ieltslingo] Seeded initial account: ${seedUser}`);
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

function hashPassword(password, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(String(password), salt, PBKDF2_ITERS, 32, "sha256");
  return { saltHex: salt.toString("hex"), hashHex: hash.toString("hex") };
}

function verifyPassword(password, saltHex, expectedHashHex) {
  const { hashHex } = hashPassword(password, saltHex);
  const a = Buffer.from(hashHex, "hex");
  const b = Buffer.from(expectedHashHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sha256Hex(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex");
}

function parseCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return parseCookie(req.headers.cookie, SESSION_COOKIE);
}

function isSecureRequest(req) {
  return req.headers["x-forwarded-proto"] === "https";
}

function buildCookie(token, req, clear = false) {
  const maxAge = clear ? 0 : Math.floor(SESSION_TTL_MS / 1000);
  const val = clear ? "" : encodeURIComponent(token);
  const secure = isSecureRequest(req) ? "; Secure" : "";
  const cookiePath = BASE_PATH || "/";
  return `${SESSION_COOKIE}=${val}; Path=${cookiePath}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function createSession(userId) {
  const raw = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256Hex(raw);
  const now = Date.now();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, now + SESSION_TTL_MS, now);
  return raw;
}

function getSessionUser(req) {
  const token = extractToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON s.user_id = u.id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt: row.created_at,
    tokenHash,
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function validateUsername(u) {
  const s = String(u || "").trim();
  if (s.length < 2 || s.length > 24) return null;
  if (!/^[a-zA-Z0-9_\-\u4e00-\u9fa5]+$/.test(s)) return null;
  return s;
}

function cleanDisplayName(name, fallback) {
  const s = String(name || "").replace(/[<>&"'`]/g, "").trim().slice(0, 24);
  return s || fallback;
}

function serveStatic(req, res, relPath) {
  if (!fs.existsSync(DIST_DIR)) {
    return sendJson(res, 503, { error: "Frontend bundle not found. Run npm run build first." });
  }
  let target = relPath === "/" ? "/index.html" : relPath;
  try {
    target = decodeURIComponent(target);
  } catch {
    return sendJson(res, 400, { error: "Bad path" });
  }
  const safePath = path.normalize(target).replace(/^(\.\.(\/|\\|$))+/, "");
  let fullPath = path.join(DIST_DIR, safePath);
  if (!fullPath.startsWith(DIST_DIR)) {
    return sendJson(res, 403, { error: "Forbidden" });
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    // SPA fallback for client routes
    if (path.extname(safePath)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }
    fullPath = path.join(DIST_DIR, "index.html");
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const baseName = path.basename(fullPath);
  let cacheControl = "public, max-age=3600";
  if (baseName === "index.html" || baseName === "sw.js" || baseName === "manifest.webmanifest") {
    cacheControl = "no-cache, no-store, must-revalidate";
  } else if (safePath.includes(`${path.sep}assets${path.sep}`) || safePath.startsWith("/assets/") || safePath.includes(`${path.sep}audio${path.sep}`) || safePath.startsWith("/audio/")) {
    cacheControl = "public, max-age=31536000, immutable";
  }
  const stat = fs.statSync(fullPath);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    let pathname = urlObj.pathname;

    // Support both direct "/" and BASE_PATH (e.g. "/ielts") seamlessly
    if (BASE_PATH && pathname === BASE_PATH) {
      res.writeHead(301, { Location: `${BASE_PATH}/` });
      return res.end();
    }
    if (BASE_PATH && pathname.startsWith(`${BASE_PATH}/`)) {
      pathname = pathname.slice(BASE_PATH.length) || "/";
    }

    // ---- API Routes ----
    if (pathname === "/api/health" && req.method === "GET") {
      const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM users").get();
      return sendJson(res, 200, {
        ok: true,
        service: "ieltslingo",
        version: APP_VERSION,
        users: Number(countRow?.cnt || 0),
        basePath: BASE_PATH || "/",
      });
    }

    if (pathname === "/api/auth/register" && req.method === "POST") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, { error: "请求体格式不正确" });
      }
      const username = validateUsername(body.username);
      const password = String(body.password || "");
      if (!username) {
        return sendJson(res, 400, { error: "用户名需为 2–24 位中英文、数字、下划线或短横线" });
      }
      if (password.length < 6 || password.length > 128) {
        return sendJson(res, 400, { error: "密码长度需为 6–128 位" });
      }
      const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
      if (existing) {
        return sendJson(res, 409, { error: "该用户名已被注册，请直接登录或更换用户名" });
      }
      const id = crypto.randomUUID();
      const displayName = cleanDisplayName(body.displayName, username);
      const { saltHex, hashHex } = hashPassword(password);
      const now = Date.now();
      db.prepare(
        "INSERT INTO users (id, username, display_name, password_salt, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(id, username, displayName, saltHex, hashHex, now, now);
      const token = createSession(id);
      return sendJson(
        res,
        201,
        { user: { id, username, displayName, createdAt: now } },
        { "Set-Cookie": buildCookie(token, req) }
      );
    }

    if (pathname === "/api/auth/login" && req.method === "POST") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, { error: "请求体格式不正确" });
      }
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      if (!username || !password) {
        return sendJson(res, 400, { error: "请输入用户名和密码" });
      }
      const user = db
        .prepare(
          "SELECT id, username, display_name, password_salt, password_hash, created_at FROM users WHERE username = ?"
        )
        .get(username);
      if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
        return sendJson(res, 401, { error: "用户名或密码不正确" });
      }
      const token = createSession(user.id);
      const progRow = db
        .prepare("SELECT updated_at FROM user_progress WHERE user_id = ?")
        .get(user.id);
      return sendJson(
        res,
        200,
        {
          user: {
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            createdAt: user.created_at,
          },
          progressUpdatedAt: Number(progRow?.updated_at || 0),
        },
        { "Set-Cookie": buildCookie(token, req) }
      );
    }

    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const token = extractToken(req);
      if (token) {
        db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256Hex(token));
      }
      return sendJson(res, 200, { ok: true }, { "Set-Cookie": buildCookie("", req, true) });
    }

    if (pathname === "/api/auth/me" && req.method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      const progRow = db
        .prepare("SELECT updated_at, version FROM user_progress WHERE user_id = ?")
        .get(user.id);
      return sendJson(res, 200, {
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          createdAt: user.createdAt,
        },
        progressUpdatedAt: Number(progRow?.updated_at || 0),
        progressVersion: Number(progRow?.version || 0),
      });
    }

    if (pathname === "/api/auth/password" && req.method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return sendJson(res, 400, { error: "请求体格式不正确" });
      }
      const oldPassword = String(body.oldPassword || "");
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 6 || newPassword.length > 128) {
        return sendJson(res, 400, { error: "新密码长度需为 6–128 位" });
      }
      const row = db
        .prepare("SELECT password_salt, password_hash FROM users WHERE id = ?")
        .get(user.id);
      if (!row || !verifyPassword(oldPassword, row.password_salt, row.password_hash)) {
        return sendJson(res, 400, { error: "当前密码不正确" });
      }
      const { saltHex, hashHex } = hashPassword(newPassword);
      db.prepare("UPDATE users SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?").run(
        saltHex,
        hashHex,
        Date.now(),
        user.id
      );
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/progress" && req.method === "GET") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      const row = db
        .prepare("SELECT data_json, version, updated_at FROM user_progress WHERE user_id = ?")
        .get(user.id);
      if (!row) {
        return sendJson(res, 200, { progress: null, version: 0, updatedAt: 0 });
      }
      let parsed = null;
      try {
        parsed = JSON.parse(row.data_json);
      } catch {
        parsed = null;
      }
      return sendJson(res, 200, {
        progress: parsed,
        version: Number(row.version || 1),
        updatedAt: Number(row.updated_at || 0),
      });
    }

    if (pathname === "/api/progress" && req.method === "PUT") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "请先登录" });
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.message === "BODY_TOO_LARGE" ? 413 : 400, {
          error: err.message === "BODY_TOO_LARGE" ? "存档体积超过限制（2MB）" : "请求体格式不正确",
        });
      }
      const progress = body?.progress;
      if (!progress || typeof progress !== "object" || typeof progress.xp !== "number") {
        return sendJson(res, 400, { error: "学习进度数据格式不正确" });
      }
      const now = Date.now();
      const serialized = JSON.stringify({ ...progress, lastSavedAt: now });
      const existing = db
        .prepare("SELECT version FROM user_progress WHERE user_id = ?")
        .get(user.id);
      const nextVersion = Number(existing?.version || 0) + 1;
      db.prepare(
        `INSERT INTO user_progress (user_id, data_json, version, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           data_json = excluded.data_json,
           version = excluded.version,
           updated_at = excluded.updated_at`
      ).run(user.id, serialized, nextVersion, now);
      return sendJson(res, 200, { ok: true, version: nextVersion, updatedAt: now });
    }

    if (pathname.startsWith("/api/")) {
      return sendJson(res, 404, { error: "API route not found" });
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error("[ieltslingo] server error:", err);
    return sendJson(res, 500, { error: "服务器内部错误" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `[ieltslingo] v${APP_VERSION} listening on http://${HOST}:${PORT}${BASE_PATH || "/"} (db: ${DB_PATH})`
  );
});
