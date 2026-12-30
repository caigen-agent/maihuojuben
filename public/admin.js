const $ = (id) => document.getElementById(id);

const loginView = $("login-view");
const dashView = $("dash-view");
const logoutBtn = $("logout");
const loginForm = $("login-form");
const usernameInput = $("username");
const passwordInput = $("password");
const loginErr = $("login-err");
const accountForm = $("account-form");
const curPassInput = $("cur-pass");
const newUserInput = $("new-user");
const newPassInput = $("new-pass");
const newPass2Input = $("new-pass2");
const accountMsg = $("account-msg");
const usersBody = $("users");
const usersEmpty = $("users-empty");
const searchInput = $("search");
const userCount = $("user-count");
const drawer = $("drawer");
const drawerMask = $("drawer-mask");

let searchTimer = null;
let lastUsers = [];

function pad(n) {
  return String(n).padStart(2, "0");
}

function fmtTime(t) {
  if (!t) return "—";
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function relTime(t) {
  if (!t) return "从未";
  const diff = Date.now() - t;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  return fmtTime(t).slice(0, 10);
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("zh-CN");
}

async function api(path, options) {
  const res = await fetch(path, { credentials: "same-origin", ...options });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return { res, data };
}

function showLogin(message) {
  loginView.hidden = false;
  dashView.hidden = true;
  logoutBtn.hidden = true;
  closeDrawer();
  loginErr.textContent = message || "";
  passwordInput.value = "";
  if (!usernameInput.value.trim()) usernameInput.focus();
  else passwordInput.focus();
}

function showDash(username) {
  loginView.hidden = true;
  dashView.hidden = false;
  logoutBtn.hidden = false;
  loginErr.textContent = "";
  passwordInput.value = "";
  $("account-name").textContent = username ? `当前账号：${username}` : "";
  newUserInput.value = username || "";
  accountMsg.textContent = "";
  accountMsg.className = "form-msg";
  loadStats();
  loadUsers("");
}

async function loadStats() {
  const { res, data } = await api("/api/admin/stats");
  if (res.status === 401) return showLogin("登录已过期，请重新登录。");
  if (!res.ok) return;

  const t = data.totals;
  $("s-users").textContent = fmtNum(t.users);
  $("s-users-today").textContent = `今日 ${fmtNum(t.todayUsers)} 人`;
  $("s-new").textContent = fmtNum(t.todayUsers);
  $("s-copies").textContent = fmtNum(t.copies);
  $("s-copies-today").textContent = `今日 ${fmtNum(t.todayCopies)} 次`;
  $("s-active").textContent = fmtNum(t.activeUsers7d);

  renderChart(data.daily || []);
  renderRecent(data.recentUsers || []);
  renderTop(data.topScripts || []);
}

function renderChart(days) {
  const chart = $("chart");
  chart.textContent = "";
  const max = Math.max(1, ...days.map((d) => Math.max(d.users, d.copies)));
  const todayKey = days.length ? days[days.length - 1].day : "";
  for (const d of days) {
    const col = document.createElement("div");
    col.className = "chart-day";

    const bars = document.createElement("div");
    bars.className = "chart-bars";

    const u = document.createElement("i");
    u.className = "chart-bar users";
    u.style.height = d.users ? `${Math.max(2, (d.users / max) * 100)}%` : "0";
    u.title = `${d.day} 新增用户 ${d.users} 人`;

    const c = document.createElement("i");
    c.className = "chart-bar copies";
    c.style.height = d.copies ? `${Math.max(2, (d.copies / max) * 100)}%` : "0";
    c.title = `${d.day} 复制 ${d.copies} 次`;

    bars.append(u, c);

    const date = document.createElement("span");
    date.className = "chart-date";
    date.textContent = d.day === todayKey ? "今天" : d.day.slice(5);
    if (d.day === todayKey) date.style.color = "var(--red)";

    col.append(bars, date);
    chart.append(col);
  }
  const scroller = chart.parentElement;
  requestAnimationFrame(() => {
    scroller.scrollLeft = scroller.scrollWidth;
  });
}

function renderRecent(users) {
  const list = $("recent");
  list.textContent = "";
  if (!users.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "还没有人注册。";
    list.append(li);
    return;
  }
  for (const u of users) {
    const li = document.createElement("li");
    const who = document.createElement("div");
    who.className = "recent-who";
    const name = document.createElement("b");
    name.textContent = u.nickname;
    const mail = document.createElement("span");
    mail.textContent = u.email;
    who.append(name, mail);
    const time = document.createElement("span");
    time.className = "recent-time";
    time.textContent = relTime(u.createdAt);
    li.append(who, time);
    li.style.cursor = "pointer";
    li.addEventListener("click", () => openUser(u.id));
    list.append(li);
  }
}

function renderTop(items) {
  const list = $("top");
  list.textContent = "";
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "还没有复制记录。";
    list.append(li);
    return;
  }
  items.forEach((s, i) => {
    const li = document.createElement("li");
    const rank = document.createElement("span");
    rank.className = "top-rank";
    rank.textContent = String(i + 1).padStart(2, "0");

    const mid = document.createElement("div");
    const title = document.createElement("div");
    title.className = "top-title";
    title.textContent = s.title;
    const meta = document.createElement("div");
    meta.className = "top-meta";
    meta.textContent = [s.industry, s.formula].filter(Boolean).join(" · ");
    mid.append(title, meta);

    const n = document.createElement("span");
    n.className = "top-n";
    n.textContent = fmtNum(s.copies);
    const unit = document.createElement("small");
    unit.textContent = "次";
    n.append(unit);

    li.append(rank, mid, n);
    list.append(li);
  });
}

async function loadUsers(keyword) {
  const query = keyword ? `?q=${encodeURIComponent(keyword)}` : "";
  const { res, data } = await api(`/api/admin/users${query}`);
  if (res.status === 401) return showLogin("登录已过期，请重新登录。");
  if (!res.ok) return;
  lastUsers = data.users || [];
  userCount.textContent = `共 ${fmtNum(lastUsers.length)} 位`;
  renderUsers(lastUsers);
}

function renderUsers(users) {
  usersBody.textContent = "";
  usersEmpty.hidden = users.length > 0;
  for (const u of users) {
    const tr = document.createElement("tr");
    tr.addEventListener("click", () => openUser(u.id));

    const created = document.createElement("td");
    created.className = "when";
    created.textContent = fmtTime(u.createdAt);

    const name = document.createElement("td");
    name.className = "name";
    name.textContent = u.nickname;

    const mail = document.createElement("td");
    mail.className = "mail";
    mail.textContent = u.email;

    const copies = document.createElement("td");
    copies.className = "num";
    copies.textContent = fmtNum(u.copies);

    const last = document.createElement("td");
    last.className = "when";
    last.textContent = relTime(u.lastCopyAt);

    const action = document.createElement("td");
    const btn = document.createElement("button");
    btn.className = "row-open";
    btn.type = "button";
    btn.textContent = "详情";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openUser(u.id);
    });
    action.append(btn);

    tr.append(created, name, mail, copies, last, action);
    usersBody.append(tr);
  }
}

async function openUser(id) {
  const { res, data } = await api(`/api/admin/users/${id}`);
  if (res.status === 401) return showLogin("登录已过期，请重新登录。");
  if (!res.ok) return;

  const u = data.user;
  $("d-name").textContent = u.nickname;
  $("d-email").textContent = u.email;
  $("d-created").textContent = fmtTime(u.createdAt);
  $("d-copies").textContent = `${fmtNum(u.copies)} 次`;

  const list = $("d-list");
  list.textContent = "";
  const copies = data.copies || [];
  $("d-empty").hidden = copies.length > 0;
  for (const c of copies) {
    const li = document.createElement("li");
    const title = document.createElement("div");
    title.className = "detail-title";
    title.textContent = c.title;
    const meta = document.createElement("div");
    meta.className = "detail-meta";
    const ind = document.createElement("span");
    ind.textContent = [c.industry, c.formula].filter(Boolean).join(" · ");
    const times = document.createElement("span");
    times.className = "times";
    times.textContent = `${c.count} 次 · 最近 ${fmtTime(c.lastAt)}`;
    meta.append(ind, times);
    li.append(title, meta);
    list.append(li);
  }

  drawerMask.hidden = false;
  drawer.hidden = false;
  requestAnimationFrame(() => drawer.classList.add("open"));
}

function closeDrawer() {
  if (drawer.hidden) return;
  drawer.classList.remove("open");
  drawerMask.hidden = true;
  setTimeout(() => {
    if (!drawer.classList.contains("open")) drawer.hidden = true;
  }, 220);
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErr.textContent = "";
  const btn = loginForm.querySelector("button");
  btn.disabled = true;
  const { res, data } = await api("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: usernameInput.value.trim(),
      password: passwordInput.value,
    }),
  });
  btn.disabled = false;
  if (!res.ok) {
    loginErr.textContent = data.error || "登录失败，稍后再试。";
    return;
  }
  showDash(data.username);
});

accountForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  accountMsg.textContent = "";
  accountMsg.className = "form-msg";
  const btn = accountForm.querySelector("button");
  btn.disabled = true;
  const { res, data } = await api("/api/admin/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      currentPassword: curPassInput.value,
      username: newUserInput.value.trim(),
      password: newPassInput.value,
      confirmPassword: newPass2Input.value,
    }),
  });
  btn.disabled = false;
  if (res.status === 401 && data.error === "请先登录后台") {
    return showLogin("登录已过期，请重新登录。");
  }
  if (!res.ok) {
    accountMsg.textContent = data.error || "修改失败，稍后再试。";
    accountMsg.classList.add("err");
    return;
  }
  accountMsg.textContent = "已保存，下次请用新账号和密码登录。";
  accountMsg.classList.add("ok");
  $("account-name").textContent = `当前账号：${data.username}`;
  curPassInput.value = "";
  newPassInput.value = "";
  newPass2Input.value = "";
});

logoutBtn.addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  showLogin("");
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadUsers(searchInput.value.trim()), 250);
});

$("d-close").addEventListener("click", closeDrawer);
drawerMask.addEventListener("click", closeDrawer);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});

(async function boot() {
  const { res, data } = await api("/api/admin/session");
  if (res.ok && data.authed) showDash(data.username);
  else showLogin("");
})();
