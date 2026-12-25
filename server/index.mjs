/* Zero-dependency Node.js 24 production server for IELTSLingo (Auth + Cloud Sync + Admin Console + Static SPA) */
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
const APP_VERSION = "2.9.0";

const SESSION_COOKIE = "ielts_sid";
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const ONLINE_WINDOW_MS = 2 * 60 * 1000; // Active within 2 minutes counts as "online"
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
    is_admin INTEGER NOT NULL DEFAULT 0,
    disabled INTEGER NOT NULL DEFAULT 0,
    last_seen_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL DEFAULT 0,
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

// Safe incremental migrations for existing v2.7.0 databases
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn("users", "is_admin", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "disabled", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("users", "last_seen_at", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("sessions", "last_seen_at", "INTEGER NOT NULL DEFAULT 0");

// Purge expired sessions on boot
db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());

// Optional explicit admin promotion via env var (zero hardcoded passwords)
if (process.env.ADMIN_USERNAME) {
  const target = String(process.env.ADMIN_USERNAME).trim();
  const row = db.prepare("SELECT id FROM users WHERE username = ?").get(target);
  if (row) {
    db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(row.id);
    console.log(`[ieltslingo] Ensured admin role for: ${target}`);
  }
}

// Zero-backdoor bootstrap: if users exist and none are admin, promote earliest registered account
const adminCountRow = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE is_admin = 1").get();
if (Number(adminCountRow?.cnt || 0) === 0) {
  const earliest = db.prepare("SELECT id, username FROM users ORDER BY created_at ASC LIMIT 1").get();
  if (earliest) {
    db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(earliest.id);
    console.log(`[ieltslingo] Promoted earliest account to admin: ${earliest.username}`);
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
    "INSERT INTO sessions (token_hash, user_id, expires_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(tokenHash, userId, now + SESSION_TTL_MS, now, now);
  db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").run(now, userId);
  return raw;
}

function touchPresence(userId, tokenHash) {
  const now = Date.now();
  db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").run(now, userId);
  if (tokenHash) {
    db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(now, tokenHash);
  }
  return now;
}

function getSessionUser(req) {
  const token = extractToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_admin, u.disabled, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON s.user_id = u.id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);
  if (!row) return null;
  if (row.expires_at < Date.now() || Number(row.disabled) === 1) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  touchPresence(row.id, tokenHash);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    isAdmin: Number(row.is_admin) === 1,
    createdAt: row.created_at,
    tokenHash,
  };
}

function requireAdmin(req, res) {
  const user = getSessionUser(req);
  if (!user) {
    sendJson(res, 401, { error: "请先登录管理员账号" });
    return null;
  }
  if (!user.isAdmin) {
    sendJson(res, 403, { error: "无权访问管理后台" });
    return null;
  }
  return user;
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

function summarizeProgressJson(raw) {
  if (!raw) {
    return {
      xp: 0,
      streak: 0,
      completedLessons: 0,
      wordsPracticed: 0,
      mistakesCount: 0,
      resolvedMistakesCount: 0,
    };
  }
  try {
    const p = JSON.parse(raw);
    return {
      xp: Number(p?.xp || 0),
      streak: Number(p?.streak || 0),
      completedLessons: p?.completedLessons && typeof p.completedLessons === "object" ? Object.keys(p.completedLessons).length : 0,
      wordsPracticed: p?.wordProgress && typeof p.wordProgress === "object" ? Object.keys(p.wordProgress).length : 0,
      mistakesCount: Array.isArray(p?.mistakes) ? p.mistakes.length : 0,
      resolvedMistakesCount: Array.isArray(p?.resolvedMistakes) ? p.resolvedMistakes.length : 0,
    };
  } catch {
    return {
      xp: 0,
      streak: 0,
      completedLessons: 0,
      wordsPracticed: 0,
      mistakesCount: 0,
      resolvedMistakesCount: 0,
    };
  }
}

function countAdmins() {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE is_admin = 1 AND disabled = 0").get();
  return Number(row?.cnt || 0);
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
  } else if (
    safePath.includes(`${path.sep}assets${path.sep}`) ||
    safePath.startsWith("/assets/") ||
    safePath.includes(`${path.sep}audio${path.sep}`) ||
    safePath.startsWith("/audio/")
  ) {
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

    if (BASE_PATH && pathname === BASE_PATH) {
      res.writeHead(301, { Location: `${BASE_PATH}/` });
      return res.end();
    }
    if (BASE_PATH && pathname.startsWith(`${BASE_PATH}/`)) {
      pathname = pathname.slice(BASE_PATH.length) || "/";
    }

    // ---- Health & Presence ----
    if (pathname === "/api/health" && req.method === "GET") {
      const now = Date.now();
      const onlineThreshold = now - ONLINE_WINDOW_MS;
      const stats = db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM users) AS users,
             (SELECT COUNT(*) FROM users WHERE disabled = 0 AND last_seen_at >= ?) AS online`
        )
        .get(onlineThreshold);
      return sendJson(res, 200, {
        ok: true,
        service: "ieltslingo",
        version: APP_VERSION,
        users: Number(stats?.users || 0),
        online: Number(stats?.online || 0),
        basePath: BASE_PATH || "/",
      });
    }

    if (pathname === "/api/heartbeat" && req.method === "POST") {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: "未登录" });
      return sendJson(res, 200, { ok: true, ts: Date.now() });
    }

    // ---- Auth Routes ----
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
      // First registered account automatically receives admin privileges (zero hardcoded passwords)
      const isFirstAdmin = Number(db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE is_admin = 1").get()?.cnt || 0) === 0 ? 1 : 0;
      db.prepare(
        "INSERT INTO users (id, username, display_name, password_salt, password_hash, is_admin, disabled, last_seen_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)"
      ).run(id, username, displayName, saltHex, hashHex, isFirstAdmin, now, now, now);
      const token = createSession(id);
      return sendJson(
        res,
        201,
        { user: { id, username, displayName, isAdmin: isFirstAdmin === 1, createdAt: now } },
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
          "SELECT id, username, display_name, password_salt, password_hash, is_admin, disabled, created_at FROM users WHERE username = ?"
        )
        .get(username);
      if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
        return sendJson(res, 401, { error: "用户名或密码不正确" });
      }
      if (Number(user.disabled) === 1) {
        return sendJson(res, 403, { error: "该账号已被管理员停用" });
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
            isAdmin: Number(user.is_admin) === 1,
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
          isAdmin: user.isAdmin,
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

    // ---- Progress Sync Routes ----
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

    // ---- Admin Console APIs (strictly requires is_admin = 1) ----
    if (pathname === "/api/admin/backup" && req.method === "GET") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const tmpPath = path.join(path.dirname(DB_PATH), `backup-${Date.now()}.sqlite`);
      try {
        const escaped = tmpPath.replace(/'/g, "''");
        db.exec(`VACUUM INTO '${escaped}'`);
        const buf = fs.readFileSync(tmpPath);
        const dateTag = new Date().toISOString().slice(0, 10);
        res.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="ieltslingo-backup-${dateTag}.sqlite"`,
          "Content-Length": buf.length,
          "Cache-Control": "no-store",
        });
        return res.end(buf);
      } finally {
        try {
          fs.rmSync(tmpPath, { force: true });
        } catch {
          // ignore cleanup failure
        }
      }
    }

    if (pathname === "/api/admin/overview" && req.method === "GET") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const now = Date.now();
      const dayAgo = now - 24 * 60 * 60 * 1000;
      const onlineThreshold = now - ONLINE_WINDOW_MS;
      const counts = db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM users) AS total_users,
             (SELECT COUNT(*) FROM users WHERE disabled = 1) AS disabled_users,
             (SELECT COUNT(*) FROM users WHERE is_admin = 1) AS admin_users,
             (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS new_users_24h,
             (SELECT COUNT(*) FROM users WHERE disabled = 0 AND last_seen_at >= ?) AS online_users,
             (SELECT COUNT(*) FROM users WHERE last_seen_at >= ?) AS active_users_24h,
             (SELECT COUNT(*) FROM sessions WHERE expires_at >= ?) AS active_sessions`
        )
        .get(dayAgo, onlineThreshold, dayAgo, now);

      const progRows = db.prepare("SELECT data_json FROM user_progress").all();
      let totalSyncedXp = 0;
      let totalCompletedLessons = 0;
      let totalSyncedWords = 0;
      for (const r of progRows) {
        const s = summarizeProgressJson(r.data_json);
        totalSyncedXp += s.xp;
        totalCompletedLessons += s.completedLessons;
        totalSyncedWords += s.wordsPracticed;
      }

      return sendJson(res, 200, {
        me: { id: admin.id, username: admin.username, displayName: admin.displayName },
        onlineWindowSeconds: ONLINE_WINDOW_MS / 1000,
        serverTime: now,
        stats: {
          totalUsers: Number(counts?.total_users || 0),
          disabledUsers: Number(counts?.disabled_users || 0),
          adminUsers: Number(counts?.admin_users || 0),
          newUsers24h: Number(counts?.new_users_24h || 0),
          onlineUsers: Number(counts?.online_users || 0),
          activeUsers24h: Number(counts?.active_users_24h || 0),
          activeSessions: Number(counts?.active_sessions || 0),
          totalSyncedXp,
          totalCompletedLessons,
          totalSyncedWords,
        },
      });
    }

    if (pathname === "/api/admin/users" && req.method === "GET") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const q = (urlObj.searchParams.get("q") || "").trim().slice(0, 32);
      const now = Date.now();
      const onlineThreshold = now - ONLINE_WINDOW_MS;
      const baseSql = `
        SELECT u.id, u.username, u.display_name, u.is_admin, u.disabled, u.last_seen_at, u.created_at,
               (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at >= ?) AS active_sessions,
               p.data_json, p.updated_at AS progress_updated_at
        FROM users u
        LEFT JOIN user_progress p ON p.user_id = u.id
      `;
      let rows;
      if (q) {
        const like = `%${q}%`;
        rows = db
          .prepare(`${baseSql} WHERE u.username LIKE ? OR u.display_name LIKE ? ORDER BY u.last_seen_at DESC, u.created_at DESC LIMIT 200`)
          .all(now, like, like);
      } else {
        rows = db
          .prepare(`${baseSql} ORDER BY u.last_seen_at DESC, u.created_at DESC LIMIT 200`)
          .all(now);
      }
      const list = rows.map((r) => {
        const summary = summarizeProgressJson(r.data_json);
        const disabled = Number(r.disabled) === 1;
        const lastSeenAt = Number(r.last_seen_at || 0);
        const isOnline = !disabled && lastSeenAt >= onlineThreshold;
        return {
          id: r.id,
          username: r.username,
          displayName: r.display_name,
          isAdmin: Number(r.is_admin) === 1,
          disabled,
          isOnline,
          lastSeenAt,
          createdAt: Number(r.created_at || 0),
          activeSessions: Number(r.active_sessions || 0),
          progressUpdatedAt: Number(r.progress_updated_at || 0),
          ...summary,
        };
      });
      return sendJson(res, 200, { list, serverTime: now });
    }

    const adminActionMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/(reset-password|revoke-sessions|toggle-admin|toggle-disabled)$/);
    if (adminActionMatch && req.method === "POST") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const targetId = decodeURIComponent(adminActionMatch[1]);
      const action = adminActionMatch[2];
      const target = db
        .prepare("SELECT id, username, is_admin, disabled FROM users WHERE id = ?")
        .get(targetId);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });

      if (action === "reset-password") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { error: "请求体格式不正确" });
        }
        const newPassword = String(body.newPassword || "");
        if (newPassword.length < 6 || newPassword.length > 128) {
          return sendJson(res, 400, { error: "新密码长度需为 6–128 位" });
        }
        const { saltHex, hashHex } = hashPassword(newPassword);
        db.prepare("UPDATE users SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?").run(
          saltHex,
          hashHex,
          Date.now(),
          targetId
        );
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetId);
        return sendJson(res, 200, { ok: true, username: target.username });
      }

      if (action === "revoke-sessions") {
        const resDel = db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetId);
        db.prepare("UPDATE users SET last_seen_at = 0 WHERE id = ?").run(targetId);
        return sendJson(res, 200, { ok: true, revoked: Number(resDel.changes || 0) });
      }

      if (action === "toggle-admin") {
        const currentlyAdmin = Number(target.is_admin) === 1;
        if (currentlyAdmin && targetId === admin.id) {
          return sendJson(res, 400, { error: "不能取消自己的管理员权限" });
        }
        if (currentlyAdmin && countAdmins() <= 1) {
          return sendJson(res, 400, { error: "至少需保留一名管理员" });
        }
        const nextVal = currentlyAdmin ? 0 : 1;
        db.prepare("UPDATE users SET is_admin = ?, updated_at = ? WHERE id = ?").run(
          nextVal,
          Date.now(),
          targetId
        );
        return sendJson(res, 200, { ok: true, isAdmin: nextVal === 1 });
      }

      if (action === "toggle-disabled") {
        const currentlyDisabled = Number(target.disabled) === 1;
        if (!currentlyDisabled && targetId === admin.id) {
          return sendJson(res, 400, { error: "不能停用当前登录的管理员账号" });
        }
        if (!currentlyDisabled && Number(target.is_admin) === 1 && countAdmins() <= 1) {
          return sendJson(res, 400, { error: "不能停用最后一名管理员" });
        }
        const nextVal = currentlyDisabled ? 0 : 1;
        db.prepare("UPDATE users SET disabled = ?, updated_at = ? WHERE id = ?").run(
          nextVal,
          Date.now(),
          targetId
        );
        if (nextVal === 1) {
          db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetId);
          db.prepare("UPDATE users SET last_seen_at = 0 WHERE id = ?").run(targetId);
        }
        return sendJson(res, 200, { ok: true, disabled: nextVal === 1 });
      }
    }

    const adminDeleteMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (adminDeleteMatch && req.method === "DELETE") {
      const admin = requireAdmin(req, res);
      if (!admin) return;
      const targetId = decodeURIComponent(adminDeleteMatch[1]);
      if (targetId === admin.id) {
        return sendJson(res, 400, { error: "不能删除当前登录的管理员账号" });
      }
      const target = db.prepare("SELECT id, is_admin FROM users WHERE id = ?").get(targetId);
      if (!target) return sendJson(res, 404, { error: "用户不存在" });
      if (Number(target.is_admin) === 1 && countAdmins() <= 1) {
        return sendJson(res, 400, { error: "至少需保留一名管理员" });
      }
      db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
      return sendJson(res, 200, { ok: true });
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
