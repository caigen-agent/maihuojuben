const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { industries, formulas, scripts, scriptById, featured } = require("./data/library");

const PORT = Number(process.env.PORT || 4399);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "app.db");
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);
const oldCopies = db.prepare("PRAGMA table_info(copies)").all();
if (oldCopies.length && !oldCopies.some((c) => c.name === "script_id")) {
  db.exec("ALTER TABLE copies RENAME TO copies_legacy");
}
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL,
    salt TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS copies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    script_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);

const q = {
  userByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
  userById: db.prepare("SELECT * FROM users WHERE id = ?"),
  insertUser: db.prepare(
    "INSERT INTO users (email, nickname, salt, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)"
  ),
  insertSession: db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"),
  sessionByToken: db.prepare("SELECT * FROM sessions WHERE token = ?"),
  deleteSession: db.prepare("DELETE FROM sessions WHERE token = ?"),
  deleteExpiredSessions: db.prepare("DELETE FROM sessions WHERE expires_at < ?"),
  insertCopy: db.prepare("INSERT INTO copies (user_id, script_id, created_at) VALUES (?, ?, ?)"),
  copiesByUser: db.prepare(
    "SELECT script_id, MAX(created_at) AS created_at FROM copies WHERE user_id = ? GROUP BY script_id ORDER BY created_at DESC LIMIT 20"
  ),
  copyCounts: db.prepare("SELECT script_id, COUNT(*) AS n FROM copies GROUP BY script_id"),
  copyCountByScript: db.prepare("SELECT COUNT(*) AS n FROM copies WHERE script_id = ?"),
};

function copyCountMap() {
  return new Map(q.copyCounts.all().map((row) => [row.script_id, row.n]));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function json(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) {
        reject(new Error("body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("invalid json"));
      }
    });
    req.on("error", reject);
  });
}

function publicUser(u) {
  return { id: u.id, email: u.email, nickname: u.nickname, createdAt: u.created_at };
}

function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const session = q.sessionByToken.get(token);
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    q.deleteSession.run(token);
    return null;
  }
  return q.userById.get(session.user_id) || null;
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = Date.now() + SESSION_MS;
  q.insertSession.run(token, userId, expires);
  res.setHeader(
    "Set-Cookie",
    `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}`
  );
}

function clearSession(req, res) {
  const token = parseCookies(req).sid;
  if (token) q.deleteSession.run(token);
  res.setHeader("Set-Cookie", "sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function meta(s) {
  return {
    id: s.id,
    title: s.title,
    industry: s.industry,
    industryKey: s.industryKey,
    industryIndex: s.industryIndex,
    formula: s.formula,
    formulaNo: s.formulaNo,
    duration: s.duration,
    tagline: s.tagline,
    product: s.product,
  };
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function serveStatic(res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("forbidden");
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }
  const ext = path.extname(filePath);
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res, pathname) {
  const user = currentUser(req);
  const method = req.method;

  if (pathname === "/api/auth/register" && method === "POST") {
    const { email, password, nickname } = await readBody(req);
    if (!EMAIL_RE.test(String(email || ""))) return json(res, 400, { error: "邮箱格式不对" });
    if (String(password || "").length < 6) return json(res, 400, { error: "密码至少 6 位" });
    const name = String(nickname || "").trim();
    if (name.length < 1 || name.length > 20) return json(res, 400, { error: "昵称 1–20 个字" });
    if (q.userByEmail.get(email)) return json(res, 409, { error: "这个邮箱已经注册过，直接登录" });
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = hashPassword(password, salt);
    const info = q.insertUser.run(email, name, salt, hash, Date.now());
    const created = q.userById.get(info.lastInsertRowid);
    createSession(res, created.id);
    return json(res, 200, { user: publicUser(created) });
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const { email, password } = await readBody(req);
    const u = q.userByEmail.get(String(email || "").trim());
    if (!u) return json(res, 401, { error: "邮箱或密码不对" });
    if (!safeEqual(hashPassword(String(password || ""), u.salt), u.pass_hash)) {
      return json(res, 401, { error: "邮箱或密码不对" });
    }
    q.deleteExpiredSessions.run(Date.now());
    createSession(res, u.id);
    return json(res, 200, { user: publicUser(u) });
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    clearSession(req, res);
    return json(res, 200, { ok: true });
  }

  if (pathname === "/api/me" && method === "GET") {
    return json(res, 200, { user: user ? publicUser(user) : null });
  }

  if (pathname === "/api/catalog" && method === "GET") {
    const counts = copyCountMap();
    return json(res, 200, {
      industries,
      formulas,
      total: scripts.length,
      featured: featured.map((s) => ({ ...meta(s), copies: counts.get(s.id) || 0 })),
    });
  }

  if (!user) return json(res, 401, { error: "请先登录" });

  if (pathname === "/api/scripts" && method === "GET") {
    const counts = copyCountMap();
    return json(res, 200, {
      scripts: scripts.map((s) => ({ ...meta(s), copies: counts.get(s.id) || 0 })),
    });
  }

  const one = pathname.match(/^\/api\/scripts\/([\w-]+)$/);
  if (one && method === "GET") {
    const s = scriptById.get(one[1]);
    if (!s) return json(res, 404, { error: "没有这条剧本" });
    return json(res, 200, {
      script: { ...meta(s), copies: q.copyCountByScript.get(s.id).n },
      body: s.body,
      replaces: s.replaces,
    });
  }

  const copy = pathname.match(/^\/api\/scripts\/([\w-]+)\/copy$/);
  if (copy && method === "POST") {
    const s = scriptById.get(copy[1]);
    if (!s) return json(res, 404, { error: "没有这条剧本" });
    q.insertCopy.run(user.id, s.id, Date.now());
    return json(res, 200, {
      title: s.title,
      body: s.body,
      copies: q.copyCountByScript.get(s.id).n,
    });
  }

  if (pathname === "/api/me/copies" && method === "GET") {
    const rows = q.copiesByUser.all(user.id);
    return json(res, 200, {
      copies: rows
        .map((row) => {
          const s = scriptById.get(row.script_id);
          if (!s) return null;
          return { ...meta(s), copiedAt: row.created_at };
        })
        .filter(Boolean),
    });
  }

  return json(res, 404, { error: "接口不存在" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url.pathname);
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      return res.end();
    }
    serveStatic(res, decodeURIComponent(url.pathname));
  } catch (err) {
    if (!res.headersSent) json(res, 500, { error: err.message || "服务器开小差了" });
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log(`卖货剧本已启动：http://localhost:${PORT}（${scripts.length} 条剧本）`);
});
