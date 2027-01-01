// 静态版接口层：没有后端时，用浏览器本地存储模拟注册、登录、复制记录。
// 只用于 GitHub Pages 演示，不是安全实现。
(function () {
  "use strict";

  window.MHJ_STATIC = true;
  const home = JSON.parse(document.getElementById("home-catalog").textContent);
  const version = new URL(document.currentScript.src).search;
  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const chunkPromises = {};
  let indexPromise;
  let metaById;

  function loadFile(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      const timer = setTimeout(() => finish(false), 30000);
      function finish(ok) {
        clearTimeout(timer);
        el.remove();
        if (ok) resolve();
        else reject(new Error("网络连接中断，请重试"));
      }
      el.src = src + version;
      el.onload = () => finish(true);
      el.onerror = () => finish(false);
      document.head.appendChild(el);
    });
  }

  function loadIndex() {
    if (!indexPromise) {
      indexPromise = loadFile("data.js").then(() => {
        const { catalog, rows } = window.MHJ;
        const industries = new Map(catalog.industries.map((i) => [i.key, i]));
        const formulas = new Map(catalog.formulas.map((f) => [f.no, f]));
        const scripts = rows.map(([id, title, industryKey, formulaNo, product, source]) => {
          const ind = industries.get(industryKey);
          const f = formulas.get(formulaNo);
          return { id, title, industryKey, formulaNo, product, source, industry: ind.name,
            industryIndex: ind.index, formula: f.name, duration: f.duration, tagline: f.tagline };
        });
        metaById = new Map(scripts.map((s) => [s.id, s]));
        window.MHJ = null;
        return { scripts, search: catalog.search };
      }).catch((err) => {
        indexPromise = null;
        throw err;
      });
    }
    return indexPromise;
  }

  function loadBodies(id) {
    const meta = metaById.get(id);
    if (!meta) return Promise.reject(new Error("没有这条剧本"));
    if (window.MHJ_BODIES && window.MHJ_BODIES[id]) return Promise.resolve(window.MHJ_BODIES);
    const key = meta.industryKey;
    if (!chunkPromises[key]) {
      chunkPromises[key] = loadFile(`bodies/${key}.js`)
        .then(() => window.MHJ_BODIES || {})
        .catch((err) => {
          delete chunkPromises[key];
          throw err;
        });
    }
    return chunkPromises[key].then((bodies) => {
      if (!bodies[id]) {
        delete chunkPromises[key];
        throw new Error("正文加载失败，请重试");
      }
      return bodies;
    });
  }

  const memStore = {};
  function rawGet(key) {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v;
    } catch {}
    return key in memStore ? memStore[key] : null;
  }
  function rawSet(key, value) {
    memStore[key] = value;
    try { localStorage.setItem(key, value); } catch {}
  }
  function rawRemove(key) {
    delete memStore[key];
    try { localStorage.removeItem(key); } catch {}
  }

  function read(key, fallback) {
    try {
      const raw = rawGet(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function write(key, value) {
    rawSet(key, JSON.stringify(value));
  }
  function users() {
    return read("mhj_users", []);
  }
  function copies() {
    return read("mhj_copies", []);
  }
  function copyCounts() {
    const counts = new Map();
    for (const row of copies()) counts.set(row.id, (counts.get(row.id) || 0) + 1);
    return counts;
  }
  function withCopies(list, counts) {
    return list.map((s) => ({ ...s, copies: counts.get(s.id) || 0 }));
  }
  function sessionEmail() {
    return rawGet("mhj_session") || "";
  }
  function currentUser() {
    const email = sessionEmail();
    return users().find((u) => u.email === email) || null;
  }
  function publicUser(u) {
    return { id: u.id, email: u.email, nickname: u.nickname, createdAt: u.createdAt };
  }
  async function hash(text) {
    if (!window.crypto || !window.crypto.subtle) return "plain:" + text;
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    } catch {
      return "plain:" + text;
    }
  }
  function json(status, payload) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  function bodyOf(init) {
    if (!init || !init.body) return {};
    try {
      return JSON.parse(init.body);
    } catch {
      return {};
    }
  }
  function recentCopies(email) {
    const seen = new Set();
    return copies()
      .filter((row) => row.email === email)
      .sort((a, b) => b.at - a.at)
      .filter((row) => (seen.has(row.id) ? false : seen.add(row.id)))
      .slice(0, 20)
      .map((row) => {
        const s = metaById.get(row.id);
        return s ? { ...s, copiedAt: row.at } : null;
      })
      .filter(Boolean);
  }

  window.fetch = async function (input, init = {}) {
    const url = typeof input === "string" ? input : input.url;
    const pathname = new URL(url, location.href).pathname;
    if (!pathname.startsWith("/api/")) {
      if (realFetch) return realFetch(input, init);
      throw new Error("网络不可用");
    }
    const method = (init.method || "GET").toUpperCase();
    const user = currentUser();

    if (pathname === "/api/auth/register" && method === "POST") {
      const body = bodyOf(init);
      const email = String(body.email || "").trim();
      const password = String(body.password || "");
      const nickname = String(body.nickname || "").trim();
      if (!EMAIL_RE.test(email)) return json(400, { error: "邮箱格式不对" });
      if (password.length < 6) return json(400, { error: "密码至少 6 位" });
      if (nickname.length < 1 || nickname.length > 20) return json(400, { error: "昵称 1–20 个字" });
      const list = users();
      if (list.some((u) => u.email === email)) return json(409, { error: "这个邮箱已经注册过，直接登录" });
      const salt = Math.random().toString(16).slice(2, 10);
      const record = {
        id: list.reduce((max, u) => Math.max(max, u.id), 0) + 1,
        email,
        nickname,
        salt,
        hash: await hash(salt + password),
        createdAt: Date.now(),
      };
      list.push(record);
      write("mhj_users", list);
      rawSet("mhj_session", email);
      return json(200, { user: publicUser(record) });
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const body = bodyOf(init);
      const email = String(body.email || "").trim();
      const record = users().find((u) => u.email === email);
      if (!record) return json(401, { error: "邮箱或密码不对" });
      const digest = await hash(record.salt + String(body.password || ""));
      if (digest !== record.hash) return json(401, { error: "邮箱或密码不对" });
      rawSet("mhj_session", email);
      return json(200, { user: publicUser(record) });
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      rawRemove("mhj_session");
      return json(200, { ok: true });
    }

    if (pathname === "/api/me" && method === "GET") {
      return json(200, { user: user ? publicUser(user) : null });
    }

    if (pathname === "/api/catalog" && method === "GET") {
      const counts = copyCounts();
      return json(200, {
        ...home,
        featured: withCopies(home.featured || [], counts),
      });
    }

    if (!user) return json(401, { error: "请先登录" });

    if (pathname === "/api/me/copies" && !copies().some((row) => row.email === user.email)) {
      return json(200, { copies: [] });
    }
    const { scripts, search } = await loadIndex();
    if (pathname === "/api/scripts" && method === "GET") {
      return json(200, { scripts: withCopies(scripts, copyCounts()), search });
    }

    const one = pathname.match(/^\/api\/scripts\/([\w-]+)$/);
    if (one && method === "GET") {
      const s = metaById.get(one[1]);
      if (!s) return json(404, { error: "没有这条剧本" });
      try {
        const bodies = await loadBodies(s.id);
        return json(200, {
          script: { ...s, copies: copyCounts().get(s.id) || 0 },
          body: bodies[s.id],
        });
      } catch (err) {
        return json(500, { error: err.message });
      }
    }

    const copy = pathname.match(/^\/api\/scripts\/([\w-]+)\/copy$/);
    if (copy && method === "POST") {
      const s = metaById.get(copy[1]);
      if (!s) return json(404, { error: "没有这条剧本" });
      let bodies;
      try {
        bodies = await loadBodies(s.id);
      } catch (err) {
        return json(500, { error: err.message });
      }
      const list = copies();
      list.push({ email: user.email, id: s.id, at: Date.now() });
      write("mhj_copies", list);
      const counts = copyCounts();
      return json(200, {
        title: s.title,
        body: bodies[s.id],
        copies: counts.get(s.id) || 0,
      });
    }

    if (pathname === "/api/me/copies" && method === "GET") {
      return json(200, { copies: recentCopies(user.email) });
    }

    return json(404, { error: "接口不存在" });
  };
})();
