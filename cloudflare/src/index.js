const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 50000;
const TZ_OFFSET = 8 * 60 * 60 * 1000;
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "maihuo2026";
const ADMIN_USERNAME_MIN = 3;
const ADMIN_USERNAME_MAX = 24;
const ADMIN_PASSWORD_MIN = 6;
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

const encoder = new TextEncoder();
const domainCache = new Map();
const bodyCache = new Map();
let metaCache = null;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function parseCookies(request) {
  const out = {};
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

function setCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; Secure`;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: encoder.encode(salt), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return toHex(bits);
}

async function ensureAdminUser(env) {
  let row = await env.DB.prepare("SELECT * FROM admin_user WHERE id = 1").first();
  if (row) return row;
  const salt = randomHex(16);
  const passHash = await hashPassword(DEFAULT_ADMIN_PASSWORD, salt);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO admin_user (id, username, salt, pass_hash, updated_at) VALUES (1, ?, ?, ?, ?)"
  )
    .bind(DEFAULT_ADMIN_USERNAME, salt, passHash, Date.now())
    .run();
  row = await env.DB.prepare("SELECT * FROM admin_user WHERE id = 1").first();
  return row;
}

async function checkEmailDomain(email) {
  const domain = String(email).split("@").pop().toLowerCase();
  if (BLOCKED_DOMAINS.has(domain) || /\.(test|example|invalid|local)$/.test(domain)) {
    return { ok: false, error: "不支持临时或测试邮箱，请用常用邮箱" };
  }
  const cached = domainCache.get(domain);
  if (cached && cached.expires > Date.now()) return cached.result;
  let result;
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`,
      { headers: { accept: "application/dns-json" } }
    );
    const data = await res.json();
    const usable = (data.Answer || []).some(
      (a) => a.type === 15 && a.data && a.data.trim() !== "0 ." && a.data.trim() !== "."
    );
    result = usable
      ? { ok: true }
      : { ok: false, error: "这个邮箱域名收不了信，请换一个常用邮箱" };
  } catch {
    result = { ok: false, error: "邮箱域名暂时验证不了，请稍后再试" };
  }
  domainCache.set(domain, {
    result,
    expires: Date.now() + (result.ok ? 24 * 3600_000 : 3600_000),
  });
  return result;
}

async function getMeta(env, url) {
  if (metaCache) return metaCache;
  const res = await env.ASSETS.fetch(new Request(new URL("/data.js", url.origin)));
  if (!res.ok) throw new Error("剧本数据没找到");
  const text = await res.text();
  const payload = JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
  payload.byId = new Map(payload.scripts.map((s) => [s.id, s]));
  metaCache = payload;
  return payload;
}

// 正文按行业打成一个包，一次取一整个行业，缓存也按行业算。
async function getBody(env, url, s) {
  const key = s.industryKey;
  let pack = bodyCache.get(key);
  if (!pack) {
    const res = await env.ASSETS.fetch(
      new Request(new URL(`/script-bodies/${key}.json`, url.origin))
    );
    if (!res.ok) return null;
    pack = await res.json();
    bodyCache.set(key, pack);
    if (bodyCache.size > 20) bodyCache.delete(bodyCache.keys().next().value);
  }
  return pack[s.id] == null ? null : pack[s.id];
}

function bearerToken(request) {
  const header = request.headers.get("Authorization") || "";
  const m = header.match(/^Bearer\s+([a-f0-9]{16,128})$/i);
  return m ? m[1] : "";
}

async function currentUser(request, env) {
  const token = parseCookies(request).sid || bearerToken(request);
  if (!token) return null;
  return (
    (await env.DB.prepare(
      "SELECT u.id, u.email, u.nickname, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?"
    )
      .bind(token, Date.now())
      .first()) || null
  );
}

function publicUser(u) {
  return { id: u.id, email: u.email, nickname: u.nickname, createdAt: u.created_at };
}

function scriptMeta(s, copies) {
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
    copies: copies || 0,
  };
}

async function copyCountMap(env) {
  const rows = await env.DB.prepare(
    "SELECT script_id, COUNT(*) AS n FROM copies GROUP BY script_id"
  ).all();
  return new Map(rows.results.map((row) => [row.script_id, row.n]));
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function adminAuthed(request, env) {
  const token = parseCookies(request).asid;
  if (!token) return false;
  const row = await env.DB.prepare(
    "SELECT expires_at FROM admin_sessions WHERE token = ?"
  )
    .bind(token)
    .first();
  if (!row) return false;
  if (row.expires_at < Date.now()) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
    return false;
  }
  return true;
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

function chinaDayKey(ts) {
  return new Date(ts + TZ_OFFSET).toISOString().slice(0, 10);
}

async function handleApi(request, env, url) {
  const pathname = url.pathname;
  const method = request.method;
  const user = await currentUser(request, env);

  if (pathname === "/api/auth/register" && method === "POST") {
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = body.password;
    const nickname = body.nickname;
    if (!EMAIL_RE.test(email)) return json({ error: "邮箱格式不对" }, 400);
    if (String(password || "").length < 6) return json({ error: "密码至少 6 位" }, 400);
    const name = String(nickname || "").trim();
    if (name.length < 1 || name.length > 20) {
      return json({ error: "昵称 1–20 个字" }, 400);
    }
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?")
      .bind(email)
      .first();
    if (existing) return json({ error: "这个邮箱已经注册过，直接登录" }, 409);
    const emailCheck = await checkEmailDomain(email);
    if (!emailCheck.ok) return json({ error: emailCheck.error }, 400);

    const salt = randomHex(16);
    const passHash = await hashPassword(String(password), salt);
    const created = Date.now();
    const info = await env.DB.prepare(
      "INSERT INTO users (email, nickname, salt, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)"
    )
      .bind(email, name, salt, passHash, created)
      .run();
    const userId = info.meta.last_row_id;
    const token = randomHex(32);
    await env.DB.prepare(
      "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
    )
      .bind(token, userId, created + SESSION_MS)
      .run();
    return json(
      { user: { id: userId, email, nickname: name, createdAt: created }, token },
      200,
      { "Set-Cookie": setCookie("sid", token, SESSION_MS / 1000) }
    );
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const u = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
    if (!u) return json({ error: "邮箱或密码不对" }, 401);
    const hash = await hashPassword(String(body.password || ""), u.salt);
    if (!safeEqual(hash, u.pass_hash)) return json({ error: "邮箱或密码不对" }, 401);
    await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
    const token = randomHex(32);
    await env.DB.prepare(
      "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
    )
      .bind(token, u.id, Date.now() + SESSION_MS)
      .run();
    return json({ user: publicUser(u), token }, 200, {
      "Set-Cookie": setCookie("sid", token, SESSION_MS / 1000),
    });
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    const token = parseCookies(request).sid || bearerToken(request);
    if (token) {
      await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    }
    return json({ ok: true }, 200, { "Set-Cookie": setCookie("sid", "", 0) });
  }

  if (pathname === "/api/me" && method === "GET") {
    return json({ user: user ? publicUser(user) : null });
  }

  if (pathname.startsWith("/api/admin/")) {
    if (pathname === "/api/admin/login" && method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const now = Date.now();
      const fail = await env.DB.prepare("SELECT * FROM admin_attempts WHERE ip = ?")
        .bind(ip)
        .first();
      if (fail && fail.until > now) {
        return json({ error: "尝试次数过多，10 分钟后再试" }, 429);
      }
      const recent = fail && now - fail.last < 10 * 60 * 1000 ? fail : null;
      const body = await readBody(request);
      const admin = await ensureAdminUser(env);
      if (!admin) return json({ error: "后台账号还没初始化" }, 500);
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      const passHash = await hashPassword(password, admin.salt);
      const good =
        safeEqual(username, admin.username) && safeEqual(passHash, admin.pass_hash);
      if (!good) {
        const count = (recent ? recent.count : 0) + 1;
        const until = count >= 8 ? now + 10 * 60 * 1000 : 0;
        await env.DB.prepare(
          "INSERT INTO admin_attempts (ip, count, last, until) VALUES (?, ?, ?, ?) ON CONFLICT(ip) DO UPDATE SET count = excluded.count, last = excluded.last, until = excluded.until"
        )
          .bind(ip, count, now, until)
          .run();
        return json({ error: "账号或密码不对" }, 401);
      }
      await env.DB.prepare("DELETE FROM admin_attempts WHERE ip = ?").bind(ip).run();
      await env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(now).run();
      const token = randomHex(32);
      await env.DB.prepare(
        "INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)"
      )
        .bind(token, now + ADMIN_SESSION_MS)
        .run();
      return json({ ok: true, username: admin.username }, 200, {
        "Set-Cookie": setCookie("asid", token, ADMIN_SESSION_MS / 1000),
      });
    }

    if (pathname === "/api/admin/logout" && method === "POST") {
      const token = parseCookies(request).asid;
      if (token) {
        await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
      }
      return json({ ok: true }, 200, { "Set-Cookie": setCookie("asid", "", 0) });
    }

    if (pathname === "/api/admin/session" && method === "GET") {
      const authed = await adminAuthed(request, env);
      let username = null;
      if (authed) {
        const admin = await ensureAdminUser(env);
        username = admin ? admin.username : null;
      }
      return json({ authed, username });
    }

    if (!(await adminAuthed(request, env))) {
      return json({ error: "请先登录后台" }, 401);
    }

    if (pathname === "/api/admin/credentials" && method === "POST") {
      const body = await readBody(request);
      const admin = await ensureAdminUser(env);
      if (!admin) return json({ error: "后台账号还没初始化" }, 500);
      const currentHash = await hashPassword(
        String(body.currentPassword || ""),
        admin.salt
      );
      if (!safeEqual(currentHash, admin.pass_hash)) {
        return json({ error: "当前密码不对" }, 401);
      }
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      const confirmPassword = String(body.confirmPassword || "");
      if (
        username.length < ADMIN_USERNAME_MIN ||
        username.length > ADMIN_USERNAME_MAX ||
        /\s/.test(username)
      ) {
        return json(
          { error: `账号 ${ADMIN_USERNAME_MIN}–${ADMIN_USERNAME_MAX} 个字，不能有空格` },
          400
        );
      }
      if (password.length < ADMIN_PASSWORD_MIN) {
        return json({ error: `新密码至少 ${ADMIN_PASSWORD_MIN} 位` }, 400);
      }
      if (password !== confirmPassword) {
        return json({ error: "两次输入的新密码不一致" }, 400);
      }
      const salt = randomHex(16);
      const passHash = await hashPassword(password, salt);
      await env.DB.prepare(
        "UPDATE admin_user SET username = ?, salt = ?, pass_hash = ?, updated_at = ? WHERE id = 1"
      )
        .bind(username, salt, passHash, Date.now())
        .run();
      await env.DB.prepare("DELETE FROM admin_sessions").run();
      const token = randomHex(32);
      await env.DB.prepare(
        "INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)"
      )
        .bind(token, Date.now() + ADMIN_SESSION_MS)
        .run();
      return json({ ok: true, username }, 200, {
        "Set-Cookie": setCookie("asid", token, ADMIN_SESSION_MS / 1000),
      });
    }

    if (pathname === "/api/admin/stats" && method === "GET") {
      const now = Date.now();
      const startToday = Math.floor((now + TZ_OFFSET) / 86400000) * 86400000 - TZ_OFFSET;
      const weekAgo = now - 7 * 86400000;
      const totals = await env.DB.batch([
        env.DB.prepare("SELECT COUNT(*) AS n FROM users"),
        env.DB.prepare("SELECT COUNT(*) AS n FROM copies"),
        env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?").bind(startToday),
        env.DB.prepare("SELECT COUNT(*) AS n FROM copies WHERE created_at >= ?").bind(startToday),
        env.DB.prepare(
          "SELECT COUNT(DISTINCT user_id) AS n FROM copies WHERE created_at >= ?"
        ).bind(weekAgo),
      ]);
      const daily = await env.DB.batch([
        env.DB.prepare(
          "SELECT date((created_at + 28800000) / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users GROUP BY day ORDER BY day DESC LIMIT 14"
        ),
        env.DB.prepare(
          "SELECT date((created_at + 28800000) / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM copies GROUP BY day ORDER BY day DESC LIMIT 14"
        ),
      ]);
      const userDays = new Map(daily[0].results.map((r) => [r.day, r.n]));
      const copyDays = new Map(daily[1].results.map((r) => [r.day, r.n]));
      const series = [];
      for (let i = 13; i >= 0; i--) {
        const key = chinaDayKey(startToday - i * 86400000);
        series.push({ day: key, users: userDays.get(key) || 0, copies: copyDays.get(key) || 0 });
      }
      const meta = await getMeta(env, url);
      const top = await env.DB.prepare(
        "SELECT script_id, COUNT(*) AS n FROM copies GROUP BY script_id ORDER BY n DESC LIMIT 10"
      ).all();
      const recent = await env.DB.prepare(
        "SELECT u.id, u.email, u.nickname, u.created_at, (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies, (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at FROM users u ORDER BY u.created_at DESC LIMIT 8"
      ).all();
      return json({
        totals: {
          users: totals[0].results[0].n,
          copies: totals[1].results[0].n,
          todayUsers: totals[2].results[0].n,
          todayCopies: totals[3].results[0].n,
          activeUsers7d: totals[4].results[0].n,
        },
        daily: series,
        topScripts: top.results.map((row) => {
          const s = meta.byId.get(row.script_id);
          return {
            id: row.script_id,
            title: s ? s.title : row.script_id,
            industry: s ? s.industry : "",
            formula: s ? s.formula : "",
            copies: row.n,
          };
        }),
        recentUsers: recent.results.map(adminUserRow),
      });
    }

    if (pathname === "/api/admin/users" && method === "GET") {
      const keyword = String(url.searchParams.get("q") || "").trim();
      const sql = `SELECT u.id, u.email, u.nickname, u.created_at, (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies, (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at FROM users u ${
        keyword ? "WHERE u.email LIKE ? OR u.nickname LIKE ?" : ""
      } ORDER BY u.created_at DESC`;
      const stmt = env.DB.prepare(sql);
      const rows = keyword
        ? await stmt.bind(`%${keyword}%`, `%${keyword}%`).all()
        : await stmt.all();
      return json({ users: rows.results.map(adminUserRow) });
    }

    const adminUser = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUser && method === "GET") {
      const row = await env.DB.prepare(
        "SELECT u.id, u.email, u.nickname, u.created_at, (SELECT COUNT(*) FROM copies c WHERE c.user_id = u.id) AS copies, (SELECT MAX(c.created_at) FROM copies c WHERE c.user_id = u.id) AS last_copy_at FROM users u WHERE u.id = ?"
      )
        .bind(Number(adminUser[1]))
        .first();
      if (!row) return json({ error: "没有这个用户" }, 404);
      const meta = await getMeta(env, url);
      const copies = await env.DB.prepare(
        "SELECT script_id, COUNT(*) AS n, MAX(created_at) AS last_at FROM copies WHERE user_id = ? GROUP BY script_id ORDER BY last_at DESC LIMIT 200"
      )
        .bind(row.id)
        .all();
      return json({
        user: adminUserRow(row),
        copies: copies.results.map((c) => {
          const s = meta.byId.get(c.script_id);
          return {
            id: c.script_id,
            title: s ? s.title : c.script_id,
            industry: s ? s.industry : "",
            formula: s ? s.formula : "",
            count: c.n,
            lastAt: c.last_at,
          };
        }),
      });
    }

    return json({ error: "后台接口不存在" }, 404);
  }

  if (pathname === "/api/catalog" && method === "GET") {
    const meta = await getMeta(env, url);
    const counts = await copyCountMap(env);
    return json({
      industries: meta.catalog.industries,
      formulas: meta.catalog.formulas,
      total: meta.catalog.total,
      search: meta.catalog.search,
      featured: meta.catalog.featured.map((s) => scriptMeta(s, counts.get(s.id))),
    });
  }

  if (!user) return json({ error: "请先登录" }, 401);

  if (pathname === "/api/scripts" && method === "GET") {
    const meta = await getMeta(env, url);
    const counts = await copyCountMap(env);
    return json({ scripts: meta.scripts.map((s) => scriptMeta(s, counts.get(s.id))) });
  }

  const one = pathname.match(/^\/api\/scripts\/([\w-]+)$/);
  if (one && method === "GET") {
    const meta = await getMeta(env, url);
    const s = meta.byId.get(decodeURIComponent(one[1]));
    if (!s) return json({ error: "没有这条剧本" }, 404);
    const body = await getBody(env, url, s);
    if (body == null) return json({ error: "没有这条剧本" }, 404);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM copies WHERE script_id = ?")
      .bind(s.id)
      .first();
    return json({ script: scriptMeta(s, count.n), body });
  }

  const copy = pathname.match(/^\/api\/scripts\/([\w-]+)\/copy$/);
  if (copy && method === "POST") {
    const meta = await getMeta(env, url);
    const s = meta.byId.get(decodeURIComponent(copy[1]));
    if (!s) return json({ error: "没有这条剧本" }, 404);
    await env.DB.prepare(
      "INSERT INTO copies (user_id, script_id, created_at) VALUES (?, ?, ?)"
    )
      .bind(user.id, s.id, Date.now())
      .run();
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM copies WHERE script_id = ?")
      .bind(s.id)
      .first();
    const body = await getBody(env, url, s);
    return json({ title: s.title, body, copies: count.n });
  }

  if (pathname === "/api/me/copies" && method === "GET") {
    const meta = await getMeta(env, url);
    const rows = await env.DB.prepare(
      "SELECT script_id, MAX(created_at) AS created_at FROM copies WHERE user_id = ? GROUP BY script_id ORDER BY created_at DESC LIMIT 20"
    )
      .bind(user.id)
      .all();
    return json({
      copies: rows.results
        .map((row) => {
          const s = meta.byId.get(row.script_id);
          if (!s) return null;
          return { ...scriptMeta(s), copiedAt: row.created_at };
        })
        .filter(Boolean),
    });
  }

  return json({ error: "接口不存在" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      if (url.pathname === "/data.js" || url.pathname.startsWith("/script-bodies/")) {
        if (!(await currentUser(request, env))) {
          return json({ error: "请先登录" }, 401);
        }
        return env.ASSETS.fetch(request);
      }
      if (url.pathname === "/admin" || url.pathname === "/admin/") {
        return env.ASSETS.fetch(new Request(new URL("/admin.html", url.origin), request));
      }
      return env.ASSETS.fetch(request);
    } catch (err) {
      return json({ error: (err && err.message) || "服务器开小差了" }, 500);
    }
  },
};
