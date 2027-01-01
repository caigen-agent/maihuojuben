const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const dns = require("node:dns").promises;
const { DatabaseSync } = require("node:sqlite");
const { industries, formulas, scripts, scriptById, featured, search } = require("./data/library");

const PORT = Number(process.env.PORT || 4399);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "app.db");
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "maihuo2026";
const ADMIN_USERNAME_MIN = 3;
const ADMIN_USERNAME_MAX = 24;
const ADMIN_PASSWORD_MIN = 6;
const adminSessions = new Map();
const adminLoginFails = new Map();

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
  CREATE TABLE IF NOT EXISTS admin_user (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL,
    salt TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL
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
  adminTotalUsers: db.prepare("SELECT COUNT(*) AS n FROM users"),
  adminTotalCopies: db.prepare("SELECT COUNT(*) AS n FROM copies"),
  adminUsersSince: db.prepare("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?"),
  adminCopiesSince: db.prepare("SELECT COUNT(*) AS n FROM copies WHERE created_at >= ?"),
  adminActiveSince: db.prepare(
    "SELECT COUNT(DISTINCT user_id) AS n FROM copies WHERE created_at >= ?"
  ),
  adminUsers: db.prepare(`
    SELECT u.id, u.email, u.nickname, u.created_at,
      (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies,
      (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at
    FROM users u
    ORDER BY u.created_at DESC
  `),
  adminUsersLike: db.prepare(`
    SELECT u.id, u.email, u.nickname, u.created_at,
      (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies,
      (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at
    FROM users u
    WHERE u.email LIKE ? OR u.nickname LIKE ?
    ORDER BY u.created_at DESC
  `),
  adminUserById: db.prepare(`
    SELECT u.id, u.email, u.nickname, u.created_at,
      (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies,
      (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at
    FROM users u WHERE u.id = ?
  `),
  adminUserCopies: db.prepare(`
    SELECT script_id, COUNT(*) AS n, MAX(created_at) AS last_at
    FROM copies WHERE user_id = ?
    GROUP BY script_id ORDER BY last_at DESC LIMIT 200
  `),
  adminDailyUsers: db.prepare(`
    SELECT date(created_at / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS n
    FROM users GROUP BY day ORDER BY day DESC LIMIT 14
  `),
  adminDailyCopies: db.prepare(`
    SELECT date(created_at / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS n
    FROM copies GROUP BY day ORDER BY day DESC LIMIT 14
  `),
  adminTopScripts: db.prepare(
    "SELECT script_id, COUNT(*) AS n FROM copies GROUP BY script_id ORDER BY n DESC LIMIT 10"
  ),
  adminUser: db.prepare("SELECT * FROM admin_user WHERE id = 1"),
  insertAdminUser: db.prepare(
    "INSERT INTO admin_user (id, username, salt, pass_hash, updated_at) VALUES (1, ?, ?, ?, ?)"
  ),
  updateAdminUser: db.prepare(
    "UPDATE admin_user SET username = ?, salt = ?, pass_hash = ?, updated_at = ? WHERE id = 1"
  ),
};

function copyCountMap() {
  return new Map(q.copyCounts.all().map((row) => [row.script_id, row.n]));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function ensureAdminUser() {
  if (q.adminUser.get()) return false;
  const salt = crypto.randomBytes(16).toString("hex");
  q.insertAdminUser.run(
    DEFAULT_ADMIN_USERNAME,
    salt,
    hashPassword(DEFAULT_ADMIN_PASSWORD, salt),
    Date.now()
  );
  return true;
}

const adminSeeded = ensureAdminUser();

async function checkEmailDomain(email) {
  const domain = String(email).split("@").pop().toLowerCase();
  if (BLOCKED_DOMAINS.has(domain) || /\.(test|example|invalid|local)$/.test(domain)) {
    return { ok: false, error: "不支持临时或测试邮箱，请用常用邮箱" };
  }
  const cached = mailDomainCache.get(domain);
  if (cached && cached.expires > Date.now()) return cached.result;
  let result;
  try {
    const mx = await dns.resolveMx(domain);
    const usable = mx.some((r) => r.exchange && r.exchange !== ".");
    result = usable
      ? { ok: true }
      : { ok: false, error: "这个邮箱域名收不了信，请换一个常用邮箱" };
  } catch {
    result = { ok: false, error: "这个邮箱域名收不了信，请换一个常用邮箱" };
  }
  mailDomainCache.set(domain, {
    result,
    expires: Date.now() + (result.ok ? 24 * 3600_000 : 3600_000),
  });
  return result;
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
    if (idx > -1) {
      const value = part.slice(idx + 1).trim();
      try {
        out[part.slice(0, idx).trim()] = decodeURIComponent(value);
      } catch {
        out[part.slice(0, idx).trim()] = value;
      }
    }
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
  const token = parseCookies(req).sid || bearerToken(req);
  if (!token) return null;
  const session = q.sessionByToken.get(token);
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    q.deleteSession.run(token);
    return null;
  }
  return q.userById.get(session.user_id) || null;
}

function bearerToken(req) {
  const header = req.headers.authorization || "";
  const m = header.match(/^Bearer\s+([a-f0-9]{16,128})$/i);
  return m ? m[1] : "";
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = Date.now() + SESSION_MS;
  q.insertSession.run(token, userId, expires);
  res.setHeader(
    "Set-Cookie",
    `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}`
  );
  return token;
}

function clearSession(req, res) {
  const token = parseCookies(req).sid || bearerToken(req);
  if (token) q.deleteSession.run(token);
  res.setHeader("Set-Cookie", "sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function adminAuthed(req) {
  const token = parseCookies(req).asid;
  if (!token) return false;
  const expires = adminSessions.get(token);
  if (!expires) return false;
  if (expires < Date.now()) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function createAdminSession(req, res, clear = false) {
  const now = Date.now();
  if (clear) adminSessions.clear();
  for (const [token, expires] of adminSessions) {
    if (expires < now) adminSessions.delete(token);
  }
  const token = crypto.randomBytes(32).toString("hex");
  adminSessions.set(token, now + ADMIN_SESSION_MS);
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `asid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ADMIN_SESSION_MS / 1000}${secure}`
  );
}

function clearAdminSession(req, res) {
  const token = parseCookies(req).asid;
  if (token) adminSessions.delete(token);
  res.setHeader("Set-Cookie", "asid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function adminUserRow(row) {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    createdAt: row.created_at,
    copies: row.copies,
    lastCopyAt: row.last_copy_at || null,
  };
}

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLOCKED_DOMAINS = new Set([
  "example.com", "example.net", "example.org", "example.edu",
  "test.com", "test.cn", "test.local", "localhost", "invalid",
  "10minutemail.com", "10minutemail.net", "20minutemail.com", "10mail.org",
  "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz",
  "guerrillamail.de", "guerrillamailblock.com", "grr.la", "sharklasers.com",
  "mailinator.com", "mailinator.net", "mailinator2.com", "maildrop.cc",
  "yopmail.com", "yopmail.fr", "yopmail.net", "cool.fr.nf",
  "temp-mail.org", "temp-mail.io", "tempmail.com", "tempmail.net", "tempmail.org",
  "tempr.email", "throwawaymail.com", "throwaway.email", "trashmail.com",
  "trashmail.net", "trash-mail.com", "fakeinbox.com", "getnada.com", "nada.email",
  "dispostable.com", "mailnesia.com", "spamgourmet.com", "mohmal.com",
  "emailondeck.com", "burnermail.io", "mailcatch.com", "mail-temp.com",
  "minuteinbox.com", "inboxkitten.com", "mintemail.com", "mytemp.email",
  "discard.email", "discardmail.com", "mailnull.com", "spam4.me", "e4ward.com",
  "mailsac.com", "harakirimail.com", "mailforspam.com", "antichef.com",
  "spamfree24.org", "sogetthis.com", "tempinbox.com", "mailmetrash.com",
  "wegwerfmail.de", "wegwerfmail.net", "wegwerfmail.org", "mvrht.com",
  "1secmail.com", "1secmail.net", "1secmail.org", "moakt.com", "tmpmail.org",
  "tmpmail.net", "tempail.com", "emailfake.com", "generator.email",
  "mailpoof.com", "tempmailo.com", "luxusmail.org", "inboxbear.com",
  "mail.tm", "mail.gw", "dropmail.me", "mail7.io", "linshiyouxiang.net",
  "24mail.chacuo.net", "snapmail.cc", "freundin.ru", "mailbox.org.de",
]);
const mailDomainCache = new Map();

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
    source: s.source,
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
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = body.password;
    const nickname = body.nickname;
    if (!EMAIL_RE.test(email)) return json(res, 400, { error: "邮箱格式不对" });
    if (String(password || "").length < 6) return json(res, 400, { error: "密码至少 6 位" });
    const name = String(nickname || "").trim();
    if (name.length < 1 || name.length > 20) return json(res, 400, { error: "昵称 1–20 个字" });
    if (q.userByEmail.get(email)) return json(res, 409, { error: "这个邮箱已经注册过，直接登录" });
    const emailCheck = await checkEmailDomain(email);
    if (!emailCheck.ok) return json(res, 400, { error: emailCheck.error });
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = hashPassword(password, salt);
    const info = q.insertUser.run(email, name, salt, hash, Date.now());
    const created = q.userById.get(info.lastInsertRowid);
    const token = createSession(res, created.id);
    return json(res, 200, { user: publicUser(created), token });
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const { email, password } = await readBody(req);
    const u = q.userByEmail.get(String(email || "").trim().toLowerCase());
    if (!u) return json(res, 401, { error: "邮箱或密码不对" });
    if (!safeEqual(hashPassword(String(password || ""), u.salt), u.pass_hash)) {
      return json(res, 401, { error: "邮箱或密码不对" });
    }
    q.deleteExpiredSessions.run(Date.now());
    const token = createSession(res, u.id);
    return json(res, 200, { user: publicUser(u), token });
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    clearSession(req, res);
    return json(res, 200, { ok: true });
  }

  if (pathname === "/api/me" && method === "GET") {
    return json(res, 200, { user: user ? publicUser(user) : null });
  }

  if (pathname.startsWith("/api/admin/")) {
    if (pathname === "/api/admin/login" && method === "POST") {
      const ip = req.socket.remoteAddress || "unknown";
      const now = Date.now();
      const fail = adminLoginFails.get(ip);
      if (fail && fail.until > now) {
        return json(res, 429, { error: "尝试次数过多，10 分钟后再试" });
      }
      const recent = fail && now - fail.last < 10 * 60 * 1000 ? fail : null;
      const body = await readBody(req);
      const admin = q.adminUser.get();
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      const passHash = admin ? hashPassword(password, admin.salt) : "";
      const good =
        Boolean(admin) &&
        safeEqual(username, admin.username) &&
        safeEqual(passHash, admin.pass_hash);
      if (!good) {
        const count = (recent ? recent.count : 0) + 1;
        adminLoginFails.set(ip, {
          count,
          last: now,
          until: count >= 8 ? now + 10 * 60 * 1000 : 0,
        });
        return json(res, 401, { error: "账号或密码不对" });
      }
      adminLoginFails.delete(ip);
      createAdminSession(req, res);
      return json(res, 200, { ok: true, username: admin.username });
    }

    if (pathname === "/api/admin/logout" && method === "POST") {
      clearAdminSession(req, res);
      return json(res, 200, { ok: true });
    }

    if (pathname === "/api/admin/session" && method === "GET") {
      const authed = adminAuthed(req);
      const admin = q.adminUser.get();
      return json(res, 200, {
        authed,
        username: authed && admin ? admin.username : null,
      });
    }

    if (!adminAuthed(req)) return json(res, 401, { error: "请先登录后台" });

    if (pathname === "/api/admin/credentials" && method === "POST") {
      const body = await readBody(req);
      const admin = q.adminUser.get();
      const currentPassword = String(body.currentPassword || "");
      if (
        !admin ||
        !safeEqual(hashPassword(currentPassword, admin.salt), admin.pass_hash)
      ) {
        return json(res, 401, { error: "当前密码不对" });
      }
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      const confirmPassword = String(body.confirmPassword || "");
      if (
        username.length < ADMIN_USERNAME_MIN ||
        username.length > ADMIN_USERNAME_MAX ||
        /\s/.test(username)
      ) {
        return json(res, 400, {
          error: `账号 ${ADMIN_USERNAME_MIN}–${ADMIN_USERNAME_MAX} 个字，不能有空格`,
        });
      }
      if (password.length < ADMIN_PASSWORD_MIN) {
        return json(res, 400, { error: `新密码至少 ${ADMIN_PASSWORD_MIN} 位` });
      }
      if (password !== confirmPassword) {
        return json(res, 400, { error: "两次输入的新密码不一致" });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      q.updateAdminUser.run(
        username,
        salt,
        hashPassword(password, salt),
        Date.now()
      );
      createAdminSession(req, res, true);
      return json(res, 200, { ok: true, username });
    }

    if (pathname === "/api/admin/stats" && method === "GET") {
      const startToday = new Date();
      startToday.setHours(0, 0, 0, 0);
      const today = startToday.getTime();
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const userDays = new Map(q.adminDailyUsers.all().map((r) => [r.day, r.n]));
      const copyDays = new Map(q.adminDailyCopies.all().map((r) => [r.day, r.n]));
      const daily = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(startToday);
        d.setDate(d.getDate() - i);
        const key = dayKey(d);
        daily.push({ day: key, users: userDays.get(key) || 0, copies: copyDays.get(key) || 0 });
      }
      return json(res, 200, {
        totals: {
          users: q.adminTotalUsers.get().n,
          todayUsers: q.adminUsersSince.get(today).n,
          copies: q.adminTotalCopies.get().n,
          todayCopies: q.adminCopiesSince.get(today).n,
          activeUsers7d: q.adminActiveSince.get(weekAgo).n,
        },
        daily,
        topScripts: q.adminTopScripts.all().map((row) => {
          const s = scriptById.get(row.script_id);
          return {
            id: row.script_id,
            title: s ? s.title : row.script_id,
            industry: s ? s.industry : "",
            formula: s ? s.formula : "",
            copies: row.n,
          };
        }),
        recentUsers: q.adminUsers.all().slice(0, 8).map(adminUserRow),
      });
    }

    if (pathname === "/api/admin/users" && method === "GET") {
      const qs = new URL(req.url, "http://localhost").searchParams.get("q");
      const keyword = String(qs || "").trim();
      const rows = keyword
        ? q.adminUsersLike.all(`%${keyword}%`, `%${keyword}%`)
        : q.adminUsers.all();
      return json(res, 200, { users: rows.map(adminUserRow) });
    }

    const adminUser = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUser && method === "GET") {
      const row = q.adminUserById.get(Number(adminUser[1]));
      if (!row) return json(res, 404, { error: "没有这个用户" });
      const copies = q.adminUserCopies.all(row.id).map((c) => {
        const s = scriptById.get(c.script_id);
        return {
          id: c.script_id,
          title: s ? s.title : c.script_id,
          industry: s ? s.industry : "",
          formula: s ? s.formula : "",
          count: c.n,
          lastAt: c.last_at,
        };
      });
      return json(res, 200, { user: adminUserRow(row), copies });
    }

    return json(res, 404, { error: "后台接口不存在" });
  }

  if (pathname === "/api/catalog" && method === "GET") {
    const counts = copyCountMap();
    return json(res, 200, {
      industries,
      formulas,
      total: scripts.length,
      search,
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
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === "/admin" || pathname === "/admin/") {
      serveStatic(res, "/admin.html");
      return;
    }
    serveStatic(res, pathname);
  } catch (err) {
    if (!res.headersSent) json(res, 500, { error: err.message || "服务器开小差了" });
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log(`卖货剧本已启动：http://localhost:${PORT}（${scripts.length} 条剧本）`);
  console.log(`运营后台：http://localhost:${PORT}/admin（默认账号 ${DEFAULT_ADMIN_USERNAME}）`);
  if (adminSeeded) {
    console.log(
      `已创建默认后台账号：${DEFAULT_ADMIN_USERNAME} / ${DEFAULT_ADMIN_PASSWORD}，登录后请修改`
    );
  }
});
