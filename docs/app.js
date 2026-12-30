(() => {
  "use strict";

  const state = {
    user: null,
    catalog: null,
    scripts: null,
    filter: "all",
    formula: "all",
    q: "",
    sort: "default",
    page: 1,
    detail: null,
    pending: null,
  };

  const PAGE_SIZE = 24;
  const view = document.getElementById("view");
  const headActions = document.getElementById("head-actions");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("toast");
  let toastTimer;

  /* ---------- 基础工具 ---------- */
  async function api(path, opts = {}) {
    const init = { method: opts.method || "GET", headers: {} };
    if (opts.body) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "请求失败");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(n) {
    return Number(n).toLocaleString("zh-CN");
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function scrollTop() {
    window.scrollTo(0, 0);
  }

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [path, qs] = raw.split("?");
    return { path: path || "", params: new URLSearchParams(qs || "") };
  }

  function setNav(path) {
    const active = path === "scripts" || path.startsWith("s/") ? "scripts" : path;
    document.querySelectorAll("[data-nav]").forEach((a) => {
      a.classList.toggle("active", a.dataset.nav === active);
    });
  }

  /* ---------- 顶栏 ---------- */
  function renderHeader() {
    if (state.user) {
      headActions.innerHTML = `
        <a class="user-chip" href="#/account" title="我的账号">
          <span class="dot"></span><b class="name">${esc(state.user.nickname)}</b>
        </a>
        <button class="btn btn-ghost btn-sm" data-action="logout" data-head="1">退出</button>`;
    } else {
      headActions.innerHTML = `
        <button class="btn btn-ghost btn-sm" data-action="login">登录</button>
        <button class="btn btn-primary btn-sm" data-action="register">免费注册</button>`;
    }
  }

  /* ---------- 卡片 ---------- */
  function cardHTML(s) {
    const no = s.id.split("-").pop();
    return `
      <a class="script-card" href="#/s/${esc(s.id)}">
        <div class="sc-top">
          <span class="sc-no">NO. ${esc(no)}</span>
          <span class="sc-ind">${esc(s.industry)}</span>
        </div>
        <h3 class="sc-title">${esc(s.title)}</h3>
        <p class="sc-tag">${esc(s.tagline)}</p>
        <div class="sc-foot">
          <span class="sc-formula">${esc(s.formula)}</span>
          <span class="sc-refs" title="被复制的次数">引用 ${fmtNum(s.copies || 0)}</span>
          <span class="sc-time">${esc(s.duration)}</span>
        </div>
      </a>`;
  }

  function fanHTML(s) {
    const lines = [
      ["开场设定", "适用产品 · 主角 · 受众"],
      ["公式拆解", "每一镜为什么这么拍"],
      ["分镜表", "时间 · 画面 · 动作台词 · 声音 · 字幕"],
      ["制作与合规", "还原要求与平台红线"],
    ];
    return `
      <div class="fan" aria-hidden="true">
        <div class="fan-page fan-back-1"></div>
        <div class="fan-page fan-back-2"></div>
        <div class="fan-page fan-front">
          <div class="fan-no">NO. ${esc(s.id.split("-").pop())} · ${esc(s.industry)}</div>
          <h3 class="fan-title">${esc(s.title)}</h3>
          <div class="fan-sub">${esc(s.formula)} · ${esc(s.duration)} · ${esc(s.product)}</div>
          <div class="fan-lines">
            ${lines
              .map(
                ([k, v]) =>
                  `<div class="fan-line"><b>${k}</b>　${v}</div>`
              )
              .join("")}
          </div>
          <div class="fan-tail"><span>${esc(s.tagline)}</span></div>
          <div class="fan-stamp">可复制</div>
        </div>
      </div>`;
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    const c = state.catalog;
    if (!c) {
      view.innerHTML = `<div class="empty" style="margin:60px 24px"><b>内容加载失败</b>刷新页面再试一次。</div>`;
      return;
    }
    const sample = c.featured.find((s) => s.formulaNo === "05") || c.featured[0];
    const featured = c.featured.slice(0, 6);

    view.innerHTML = `
      <section class="hero">
        <div class="hero-copy">
          <div class="hero-kicker">短视频卖货剧本库</div>
          <h1>剧本写好了，<br>货才<em>卖得动</em>。</h1>
          <p class="hero-lead">${fmtNum(c.total)} 条按行业写好的短视频剧本。把【】里的关键词换成你的产品，整段粘给任意 AI 视频工具，就能开拍。</p>
          <div class="hero-cta">
            <a class="btn btn-primary" href="#/scripts">进剧本库</a>
            <a class="btn btn-ghost" href="#/formulas">先看九个公式</a>
          </div>
          <div class="hero-stats">
            <div class="stat"><span class="stat-num">${fmtNum(c.total)}</span><span class="stat-label">条剧本</span></div>
            <div class="stat"><span class="stat-num">${c.industries.length}</span><span class="stat-label">个行业</span></div>
            <div class="stat"><span class="stat-num">${c.formulas.length}</span><span class="stat-label">个公式</span></div>
          </div>
        </div>
        <div class="hero-art">${fanHTML(sample)}</div>
      </section>

      <section class="section" id="industries">
        <div class="section-head">
          <div>
            <h2 class="section-title">按行业挑剧本</h2>
            <p class="section-desc">二十个行业，每个五百条，都按同一套公式写。</p>
          </div>
          <a class="section-link" href="#/scripts">查看全部 ${fmtNum(c.total)} 条</a>
        </div>
        <div class="industry-index">
          ${c.industries
            .map(
              (ind) => `
            <a class="ind-row" href="#/scripts?ind=${esc(ind.key)}">
              <span class="ind-no">${esc(ind.index)}</span>
              <span class="ind-name">${esc(ind.name)}</span>
              <span class="ind-lead"></span>
              <span class="ind-count">${ind.count} 条</span>
            </a>`
            )
            .join("")}
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <div>
            <h2 class="section-title">本季精选</h2>
            <p class="section-desc">从一万条里挑出来的几条，先看看是什么成色。</p>
          </div>
          <a class="section-link" href="#/scripts">更多剧本</a>
        </div>
        <div class="cards">${featured.map(cardHTML).join("")}</div>
      </section>

      <section class="dark-band">
        <div class="dark-inner">
          <div class="section-head">
            <div>
              <h2 class="section-title">三步开拍</h2>
              <p class="section-desc">不用会写提示词，会改关键词就行。</p>
            </div>
          </div>
          <div class="steps">
            <div class="step">
              <div class="step-no">一</div>
              <h3 class="step-title">按行业找一条</h3>
              <p class="step-text">从你的行业里挑一条标题就对味的剧本。每条都标了公式、时长和要替换的关键词。</p>
            </div>
            <div class="step">
              <div class="step-no">二</div>
              <h3 class="step-title">把【】换成你的货</h3>
              <p class="step-text">照着正文，把【】里的产品、顾客、痛点和场景换成真实信息。价格和效果只填真实数字。</p>
            </div>
            <div class="step">
              <div class="step-no">三</div>
              <h3 class="step-title">整段粘给 AI 视频工具</h3>
              <p class="step-text">复制全文，粘进任意能生成视频的 AI 工具，附上你的形象照和声音样本，直接出片。</p>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <div>
            <h2 class="section-title">九个创意公式</h2>
            <p class="section-desc">所有剧本都从这九条里长出来。看懂一条，就能自己改。</p>
          </div>
          <a class="section-link" href="#/formulas">逐条看</a>
        </div>
        <div class="formula-grid">
          ${c.formulas
            .map(
              (f) => `
            <a class="formula-card" href="#/formulas">
              <div class="fc-no">${esc(f.no)}</div>
              <h3 class="fc-name">${esc(f.name)}</h3>
              <p class="fc-line">${esc(f.line)}</p>
            </a>`
            )
            .join("")}
        </div>
      </section>`;
  }

  /* ---------- 登录墙 ---------- */
  function renderLocked() {
    view.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">剧本库</h1>
        <p class="page-sub">登录后查看并复制全部剧本。</p>
      </div>
      <div class="library">
        <div class="empty">
          <b>先登录，再挑剧本</b>
          注册免费，注册完就能看全部 ${state.catalog ? fmtNum(state.catalog.total) : "10000"} 条剧本、复制全文。
          <div style="margin-top:20px"><button class="btn btn-primary" data-action="login">登录 / 注册</button></div>
        </div>
      </div>`;
  }

  /* ---------- 剧本库 ---------- */
  async function ensureScripts() {
    if (state.scripts) return true;
    try {
      const data = await api("/api/scripts");
      state.scripts = data.scripts;
      return true;
    } catch (err) {
      if (err.status === 401) {
        state.user = null;
        renderHeader();
        return false;
      }
      toast(err.message);
      return false;
    }
  }

  function filteredScripts() {
    if (!state.scripts) return [];
    const q = state.q.trim().toLowerCase();
    const list = state.scripts.filter((s) => {
      if (state.filter !== "all" && s.industryKey !== state.filter) return false;
      if (state.formula !== "all" && s.formulaNo !== state.formula) return false;
      if (!q) return true;
      return [s.title, s.product, s.industry, s.formula, s.tagline]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    if (state.sort === "hot") list.sort((a, b) => (b.copies || 0) - (a.copies || 0));
    return list;
  }

  function pagerHTML(total, pages) {
    if (pages <= 1) return "";
    const cur = state.page;
    const marks = [];
    for (let n = 1; n <= pages; n++) {
      if (n === 1 || n === pages || Math.abs(n - cur) <= 2) marks.push(n);
    }
    let numbers = "";
    let prev = 0;
    for (const n of marks) {
      if (prev && n - prev > 1) numbers += `<span class="page-gap">…</span>`;
      numbers += `<button class="page-btn ${n === cur ? "active" : ""}" data-action="page" data-page="${n}" ${n === cur ? 'aria-current="page"' : ""}>${n}</button>`;
      prev = n;
    }
    return `
      <nav class="pager" aria-label="剧本分页">
        <button class="page-btn page-step" data-action="page" data-page="${cur - 1}" ${cur === 1 ? "disabled" : ""}>上一页</button>
        ${numbers}
        <button class="page-btn page-step" data-action="page" data-page="${cur + 1}" ${cur === pages ? "disabled" : ""}>下一页</button>
        <span class="page-note">第 ${cur} / ${pages} 页</span>
      </nav>`;
  }

  function updateGrid() {
    const grid = document.getElementById("lib-grid");
    const note = document.getElementById("lib-count");
    if (!grid) return;
    const list = filteredScripts();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    const slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    note.textContent = `共 ${fmtNum(list.length)} 条`;
    grid.innerHTML = slice.length
      ? `<div class="cards">${slice.map(cardHTML).join("")}</div>`
      : `<div class="empty"><b>没有找到这样的剧本</b>换个关键词，或者切回全部行业。</div>`;
    const wrap = document.getElementById("pager-wrap");
    if (wrap) wrap.innerHTML = pagerHTML(list.length, pages);
  }

  function chipsHTML() {
    const c = state.catalog;
    return `
      <button class="chip ${state.filter === "all" ? "active" : ""}" data-action="filter" data-key="all">全部</button>
      ${c.industries
        .map(
          (ind) =>
            `<button class="chip ${state.filter === ind.key ? "active" : ""}" data-action="filter" data-key="${esc(ind.key)}">${esc(ind.name)}</button>`
        )
        .join("")}`;
  }

  async function renderLibrary() {
    const ok = await ensureScripts();
    if (!ok) {
      renderLocked();
      return;
    }
    if (!state.catalog) return;
    view.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">剧本库</h1>
        <p class="page-sub"><b>${fmtNum(state.catalog.total)}</b> 条剧本，覆盖二十个行业。复制后把【】换成你的真实信息就能开拍。</p>
      </div>
      <div class="library">
        <div class="toolbar">
          <label class="search">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            <input id="search-input" type="search" placeholder="搜标题、产品、行业或公式" value="${esc(state.q)}" />
          </label>
          <label class="sort-box">
            <span>创意</span>
            <select id="formula-select">
              <option value="all" ${state.formula === "all" ? "selected" : ""}>全部创意</option>
              ${(state.catalog.formulas || [])
                .map(
                  (f) =>
                    `<option value="${esc(f.no)}" ${state.formula === f.no ? "selected" : ""}>${esc(f.name)}</option>`
                )
                .join("")}
            </select>
          </label>
          <label class="sort-box">
            <span>排序</span>
            <select id="sort-select">
              <option value="default" ${state.sort === "default" ? "selected" : ""}>默认</option>
              <option value="hot" ${state.sort === "hot" ? "selected" : ""}>引用最多</option>
            </select>
          </label>
          <span class="count-note" id="lib-count"></span>
        </div>
        <div class="chips" id="lib-chips">${chipsHTML()}</div>
        <div id="lib-grid"></div>
        <div class="pager-wrap" id="pager-wrap"></div>
      </div>`;

    const input = document.getElementById("search-input");
    input.addEventListener("input", () => {
      state.q = input.value;
      state.page = 1;
      updateGrid();
    });
    const formulaSelect = document.getElementById("formula-select");
    formulaSelect.addEventListener("change", () => {
      state.formula = formulaSelect.value;
      state.page = 1;
      updateGrid();
    });
    const sortSelect = document.getElementById("sort-select");
    sortSelect.addEventListener("change", () => {
      state.sort = sortSelect.value;
      state.page = 1;
      updateGrid();
    });
    updateGrid();
  }

  function setIndustry(key) {
    state.filter = key;
    state.page = 1;
    const chips = document.getElementById("lib-chips");
    if (chips) chips.innerHTML = chipsHTML();
    updateGrid();
  }

  /* ---------- 详情 ---------- */
  function renderBody(body) {
    const lines = body
      .split("\n")
      .map((raw) => raw.replace(/\s+$/, ""))
      .filter((line) => line.trim());
    const withFills = (text) =>
      esc(text).replace(/【([^】]{1,80})】/g, '<span class="fill">【$1】</span>');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith("|")) {
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(lines[i].trim());
          i++;
        }
        const cells = rows.map((row) => row.split("|").slice(1, -1).map((c) => c.trim()));
        const head = cells[0] || [];
        const bodyRows = cells.slice(1).filter((row) => !row.every((c) => /^-+$/.test(c)));
        const shortLabel = {
          "景别与画面": "画面",
          "角色动作与台词": "动作与台词",
          "音效与 BGM": "音效",
          "花字与字幕重点": "花字与字幕"
        };
        out.push(
          `<div class="table-wrap"><table><thead><tr>${head
            .map((c) => `<th>${withFills(c)}</th>`)
            .join("")}</tr></thead><tbody>${bodyRows
            .map(
              (row) =>
                `<tr>${row
                  .map((c, idx) => {
                    const label = shortLabel[head[idx]] || head[idx] || "";
                    return `<td data-label="${esc(label)}">${withFills(c)}</td>`;
                  })
                  .join("")}</tr>`
            )
            .join("")}</tbody></table></div>`
        );
        continue;
      }
      const sec = trimmed.match(/^【([^】]+)】\s*(.*)$/);
      if (sec) {
        const hint = sec[2] ? `<p class="hint">${withFills(sec[2])}</p>` : "";
        out.push(`<h3>${esc(sec[1])}</h3>${hint}`);
      } else if (trimmed.startsWith("- ")) {
        out.push(`<p class="kv">${withFills(trimmed.slice(2))}</p>`);
      } else {
        const beat = trimmed.match(/^(\d+\s*[–-]\s*\d+\s*秒)\s*(.*)$/);
        if (beat) {
          out.push(`<p class="beat"><span class="time">${esc(beat[1])}</span>${withFills(beat[2])}</p>`);
        } else {
          out.push(`<p>${withFills(trimmed)}</p>`);
        }
      }
      i++;
    }
    return out.join("");
  }

  async function renderDetail(id) {
    view.innerHTML = `<div class="detail"><div class="empty" style="margin-top:40px">正在打开剧本…</div></div>`;
    let data;
    try {
      data = await api(`/api/scripts/${encodeURIComponent(id)}`);
    } catch (err) {
      if (err.status === 401) {
        state.user = null;
        renderHeader();
        state.pending = `#/s/${id}`;
        renderLocked();
        openAuth("login");
        return;
      }
      view.innerHTML = `<div class="detail"><div class="empty"><b>${esc(err.message)}</b><a class="section-link" href="#/scripts">回剧本库</a></div></div>`;
      return;
    }
    const s = data.script;
    state.detail = { id: s.id, title: s.title, body: data.body };
    const no = s.id.split("-").pop();

    view.innerHTML = `
      <div class="detail">
        <div class="crumbs">
          <a href="#/scripts">剧本库</a><span>/</span>
          <a href="#/scripts?ind=${esc(s.industryKey)}">${esc(s.industry)}</a><span>/</span>
          <span style="color:var(--ink-2)">NO. ${esc(no)}</span>
        </div>
        <div class="detail-wrap">
          <article class="sheet">
            <div class="sheet-no">NO. ${esc(no)} · ${esc(s.industry)} · ${esc(s.formula)}</div>
            <h1 class="sheet-title">${esc(s.title)}</h1>
            <div class="sheet-meta">
              <span>时长 <b>${esc(s.duration)}</b></span>
              <span>公式 <b>${esc(s.formula)}</b></span>
              <span>产品示例 <b>${esc(s.product)}</b></span>
              <span>引用 <b id="detail-copies">${fmtNum(s.copies || 0)}</b> 次</span>
            </div>
            <p class="sheet-tag">${esc(s.tagline)}</p>
            <div class="sheet-body">${renderBody(data.body)}</div>
          </article>
          <aside class="aside">
            <div class="aside-card">
              <h4>这条怎么用</h4>
              <dl class="aside-meta">
                <dt>编号</dt><dd>NO. ${esc(no)}</dd>
                <dt>行业</dt><dd>${esc(s.industry)}</dd>
                <dt>公式</dt><dd>${esc(s.formula)}</dd>
                <dt>时长</dt><dd>${esc(s.duration)}</dd>
              </dl>
              <button class="btn btn-primary btn-block" data-action="copy" data-id="${esc(s.id)}">复制全文</button>
              <p class="aside-note">复制后粘给任意 AI 视频工具，附上你的形象照和声音样本。价格与效果请只填真实数字。</p>
            </div>
            <div class="aside-card">
              <h4>开拍前三件事</h4>
              <ol class="howto">
                <li>把正文里【】的内容全部改成你的真实信息。</li>
                <li>确认封面第一行字，就是顾客最疼的那句话。</li>
                <li>成片记得加 AI 生成内容标识。</li>
              </ol>
            </div>
          </aside>
        </div>
      </div>
      <div class="mobile-copy">
        <span class="mc-title">${esc(s.title)}</span>
        <button class="btn btn-primary btn-sm" data-action="copy" data-id="${esc(s.id)}">复制全文</button>
      </div>`;
  }

  /* ---------- 公式页 ---------- */
  function renderFormulas() {
    const c = state.catalog;
    if (!c) return;
    view.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">创意公式</h1>
        <p class="page-sub">一万条剧本都从这九个公式里长出来。每条剧本页都会标出它用的是哪一条，照着公式改，比凭感觉写稳。</p>
      </div>
      <div class="library">
        <div class="formula-grid">
          ${c.formulas
            .map(
              (f) => `
            <div class="formula-card">
              <div class="fc-no">${esc(f.no)} · ${esc(f.duration)}</div>
              <h3 class="fc-name">${esc(f.name)}</h3>
              <p class="fc-line">${esc(f.line)}</p>
              <p class="fc-line" style="margin-top:10px;color:var(--muted)">${esc(f.tagline)}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>`;
  }

  /* ---------- 账号页 ---------- */
  async function renderAccount() {
    view.innerHTML = `<div class="account"><div class="empty" style="margin-top:40px">正在加载账号…</div></div>`;
    let copies = [];
    try {
      const data = await api("/api/me/copies");
      copies = data.copies;
    } catch (err) {
      if (err.status === 401) {
        state.user = null;
        renderHeader();
        state.pending = "#/account";
        renderLocked();
        openAuth("login");
        return;
      }
    }
    const u = state.user;
    const joined = new Date(u.createdAt).toLocaleDateString("zh-CN");
    view.innerHTML = `
      <div class="page-head"><h1 class="page-title">我的账号</h1></div>
      <div class="account">
        <div class="account-head">
          <div class="avatar">${esc(u.nickname.slice(0, 1))}</div>
          <div style="flex:1">
            <h2>${esc(u.nickname)}</h2>
            <p>${esc(u.email)} · ${joined} 注册</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-action="logout">退出登录</button>
        </div>
        <div class="account-grid">
          <div class="panel">
            <h3>账号信息</h3>
            <dl>
              <dt>昵称</dt><dd>${esc(u.nickname)}</dd>
              <dt>邮箱</dt><dd>${esc(u.email)}</dd>
              <dt>注册时间</dt><dd>${joined}</dd>
              <dt>使用权限</dt><dd>全部 ${state.catalog ? fmtNum(state.catalog.total) : "10000"} 条剧本</dd>
            </dl>
          </div>
          <div class="panel">
            <h3>最近复制</h3>
            ${
              copies.length
                ? `<ul class="copy-list">${copies
                    .map(
                      (s) => `
                  <li>
                    <a href="#/s/${esc(s.id)}">${esc(s.title)}</a>
                    <span>${esc(s.industry)} · ${new Date(s.copiedAt).toLocaleDateString("zh-CN")}</span>
                  </li>`
                    )
                    .join("")}</ul>`
                : `<p class="panel-empty">还没有复制过剧本。去剧本库挑一条，复制后会记在这里。</p>`
            }
          </div>
        </div>
      </div>`;
  }

  /* ---------- 登录弹窗 ---------- */
  function authFormHTML(mode) {
    return `
      <form id="auth-form" data-mode="${mode}" novalidate>
        ${
          mode === "register"
            ? `<div class="field"><label for="f-nick">昵称</label><input id="f-nick" name="nickname" maxlength="20" placeholder="怎么称呼你" required /></div>`
            : ""
        }
        <div class="field"><label for="f-email">邮箱</label><input id="f-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required /></div>
        <div class="field"><label for="f-pass">密码</label><input id="f-pass" name="password" type="password" autocomplete="${mode === "register" ? "new-password" : "current-password"}" placeholder="至少 6 位" required /></div>
        <div class="form-error" id="auth-error"></div>
        <button class="btn btn-primary btn-block" type="submit">${mode === "register" ? "注册并开始用" : "登录"}</button>
      </form>`;
  }

  function openAuth(mode = "login") {
    modalRoot.innerHTML = `
      <div class="modal-mask" data-close-mask>
        <div class="modal" role="dialog" aria-modal="true" aria-label="登录或注册">
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
          <h2 class="modal-title">${mode === "register" ? "注册账号" : "欢迎回来"}</h2>
          <p class="modal-sub">注册免费，注册完就能看全部剧本、复制全文。</p>
          <div class="auth-tabs">
            <button class="tab ${mode === "login" ? "active" : ""}" data-action="switch-tab" data-tab="login">登录</button>
            <button class="tab ${mode === "register" ? "active" : ""}" data-action="switch-tab" data-tab="register">注册</button>
          </div>
          <div id="auth-body">${authFormHTML(mode)}</div>
          <p class="auth-foot">演示版本，账号只保存在本机。密码至少 6 位。</p>
        </div>
      </div>`;
    const firstName = modalRoot.querySelector("input");
    if (firstName) setTimeout(() => firstName.focus(), 30);
  }

  function closeModal() {
    modalRoot.innerHTML = "";
  }

  function switchTab(mode) {
    const body = document.getElementById("auth-body");
    if (body) body.innerHTML = authFormHTML(mode);
    modalRoot.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.tab === mode);
    });
    const firstName = modalRoot.querySelector("input");
    if (firstName) firstName.focus();
  }

  async function submitAuth(form) {
    const mode = form.dataset.mode;
    const errorEl = document.getElementById("auth-error");
    const btn = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    const payload = {
      email: String(fd.get("email") || "").trim(),
      password: String(fd.get("password") || ""),
    };
    if (mode === "register") payload.nickname = String(fd.get("nickname") || "").trim();
    errorEl.textContent = "";
    btn.disabled = true;
    try {
      const data = await api(`/api/auth/${mode}`, { method: "POST", body: payload });
      state.user = data.user;
      closeModal();
      renderHeader();
      toast(mode === "register" ? "注册成功，剧本都解锁了" : "登录成功");
      if (state.pending) {
        const target = state.pending;
        state.pending = null;
        if (location.hash === target) route();
        else location.hash = target;
      } else {
        route();
      }
    } catch (err) {
      errorEl.textContent = err.message;
      btn.disabled = false;
    }
  }

  /* ---------- 复制 ---------- */
  async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await Promise.race([
          navigator.clipboard.writeText(text),
          new Promise((_, reject) => setTimeout(() => reject(new Error("clipboard timeout")), 1500))
        ]);
        return;
      } catch {}
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    ta.remove();
    if (!ok) throw new Error("浏览器不让自动复制");
  }

  function openManualCopy(title, text) {
    modalRoot.innerHTML = `
      <div class="modal-mask" data-close-mask>
        <div class="modal manual-copy" role="dialog" aria-modal="true" aria-label="手动复制">
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
          <h2 class="modal-title">手动复制</h2>
          <p class="modal-sub">浏览器没让自动复制。下面这段已经全选，按 ⌘C（Windows 按 Ctrl+C）复制。</p>
          <textarea readonly aria-label="剧本全文">${esc(text)}</textarea>
          <p class="auth-foot">${esc(title)}</p>
        </div>
      </div>`;
    const ta = modalRoot.querySelector("textarea");
    if (ta) {
      ta.focus();
      ta.select();
    }
  }

  async function copyScript(id) {
    let payload;
    try {
      payload = await api(`/api/scripts/${encodeURIComponent(id)}/copy`, { method: "POST" });
    } catch (err) {
      if (err.status === 401) {
        state.pending = location.hash;
        state.user = null;
        renderHeader();
        openAuth("login");
        return;
      }
      toast(err.message);
      return;
    }
    if (payload.copies != null) {
      const item = (state.scripts || []).find((x) => x.id === id);
      if (item) item.copies = payload.copies;
      if (state.catalog && state.catalog.featured) {
        const feat = state.catalog.featured.find((x) => x.id === id);
        if (feat) feat.copies = payload.copies;
      }
      const el = document.getElementById("detail-copies");
      if (el) el.textContent = fmtNum(payload.copies);
    }
    try {
      await writeClipboard(payload.body);
      toast("已复制，引用次数 +1");
    } catch {
      openManualCopy(payload.title, payload.body);
    }
  }

  /* ---------- 路由 ---------- */
  async function route() {
    const { path, params } = parseHash();
    setNav(path);
    if (!state.user) {
      document.body.classList.remove("is-detail");
    }
    if (!path) {
      renderHome();
      return;
    }
    if (path === "formulas") {
      renderFormulas();
      return;
    }
    if (path === "account") {
      if (!state.user) {
        state.pending = "#/account";
        renderLocked();
        openAuth("login");
        return;
      }
      renderAccount();
      return;
    }
    if (path === "scripts") {
      if (!state.user) {
        state.pending = "#/scripts" + (location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?")) : "");
        renderLocked();
        openAuth("login");
        return;
      }
      state.filter = params.get("ind") || "all";
      state.q = "";
      state.shown = 24;
      renderLibrary();
      return;
    }
    if (path.startsWith("s/")) {
      if (!state.user) {
        state.pending = location.hash;
        renderLocked();
        openAuth("login");
        return;
      }
      renderDetail(path.slice(2));
      return;
    }
    renderHome();
  }

  /* ---------- 事件 ---------- */
  document.addEventListener("click", async (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      const mask = event.target.closest("[data-close-mask]");
      if (mask && event.target === mask) closeModal();
      return;
    }
    const action = actionEl.dataset.action;

    if (action === "login") {
      if (event.target.closest(".empty")) state.pending = location.hash;
      openAuth("login");
    } else if (action === "register") {
      openAuth("register");
    } else if (action === "close-modal") {
      closeModal();
    } else if (action === "switch-tab") {
      switchTab(actionEl.dataset.tab);
    } else if (action === "logout") {
      try {
        await api("/api/auth/logout", { method: "POST" });
      } catch {}
      state.user = null;
      state.scripts = null;
      state.detail = null;
      renderHeader();
      toast("已退出登录");
      if (location.hash && location.hash !== "#/") location.hash = "#/";
      else route();
    } else if (action === "copy") {
      actionEl.disabled = true;
      try {
        await copyScript(actionEl.dataset.id);
      } finally {
        actionEl.disabled = false;
      }
    } else if (action === "page") {
      const n = Number(actionEl.dataset.page);
      if (n >= 1 && n !== state.page) {
        state.page = n;
        updateGrid();
        const lib = document.querySelector(".library");
        if (lib) lib.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } else if (action === "filter") {
      setIndustry(actionEl.dataset.key);
    }
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id === "auth-form") {
      event.preventDefault();
      submitAuth(event.target);
    }
  });

  window.addEventListener("hashchange", () => {
    closeModal();
    scrollTop();
    route();
  });

  /* ---------- 启动 ---------- */
  (async function init() {
    try {
      const [me, catalog] = await Promise.all([api("/api/me"), api("/api/catalog")]);
      state.user = me.user;
      state.catalog = catalog;
    } catch {
      toast("内容加载失败，刷新试试");
    }
    renderHeader();
    route();
  })();
})();
