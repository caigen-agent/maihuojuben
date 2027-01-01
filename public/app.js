(() => {
  "use strict";

  const state = {
    user: null,
    catalog: null,
    scripts: null,
    viral: false,
    platform: "all",
    reference: "all",
    filter: "all",
    formula: "all",
    q: "",
    sort: "default",
    page: 1,
    detail: null,
    pending: null,
  };

  const PAGE_SIZE = 24;
  const localDemo = window.MHJ_STATIC === true;
  const localNote = "备用站 · 账号和复制记录仅保存在当前浏览器，与正式站不互通。";
  let navigation = 0;
  const view = document.getElementById("view");
  const headActions = document.getElementById("head-actions");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("toast");
  let toastTimer;

  /* ---------- 登录态存取 ---------- */
  const TOKEN_KEY = "mhj_token";
  let memoryToken = "";
  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY) || memoryToken; } catch { return memoryToken; }
  }
  function writeToken(token) {
    memoryToken = token;
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
  }
  function clearToken() {
    memoryToken = "";
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
  }
  function storageWorks() {
    try {
      localStorage.setItem("__mhj_probe", "1");
      localStorage.removeItem("__mhj_probe");
      return true;
    } catch {
      return false;
    }
  }

  /* ---------- 基础工具 ---------- */
  async function api(path, opts = {}) {
    const init = { method: opts.method || "GET", headers: {} };
    if (opts.body) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    const token = readToken();
    if (token) init.headers.Authorization = `Bearer ${token}`;
    let res;
    try {
      res = await fetch(path, init);
    } catch {
      throw new Error("网络连接失败，请检查网络后重试");
    }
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
    const active = path.startsWith("s/viral-") ? "viral" : path === "scripts" || path.startsWith("s/") ? "scripts" : path;
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const selected = a.dataset.nav === active;
      a.classList.toggle("active", selected);
      if (selected) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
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
        <button class="btn btn-primary btn-sm" data-action="register">注册</button>`;
    }
  }

  /* ---------- 卡片主题图 ---------- */
  const PIC_BY_IND = {
    beauty: "sparkles",
    womenswear: "shirt",
    menswear: "shirt",
    baby: "baby",
    snacks: "croissant",
    fresh: "apple",
    drinks: "cup-soda",
    home: "house",
    digital: "smartphone",
    renovation: "hammer",
    auto: "car",
    pets: "paw-print",
    fitness: "dumbbell",
    education: "graduation-cap",
    restaurant: "utensils",
    salon: "scissors",
    wellness: "pill",
    jewelry: "gem",
    farm: "wheat",
    office: "pen-line",
    realestate: "house",
    carsale: "car",
    hotel: "bed-double",
    travel: "ticket",
    wedding: "heart",
    franchise: "store",
    factory: "cog",
    enterprise: "briefcase",
    legal: "scale",
    finance: "shield",
    hr: "user-round",
    training: "presentation",
    clinic: "stethoscope",
    furniture: "armchair",
    knowledge: "book-open"
  };
  const PIC_RULES = {
    beauty: [
      [/香水|喷雾/, "spray-can"],
      [/洗发|护发|发膜|育发|头皮/, "droplets"],
      [/祛痘/, "cross"],
      [/面膜|眼膜|泥膜|导出贴/, "smile"],
      [/精华|霜|乳|洗面奶|爽肤|卸妆|磨砂|颈/, "droplets"],
      [/口红|唇釉|唇膏|粉底|遮瑕|气垫|散粉|腮红|眼影|眉|眼线|睫毛|美妆蛋|妆前/, "sparkles"],
      [/棉|巾|贴|套装/, "package"]
    ],
    womenswear: [[/包|行李箱/, "shopping-bag"], [/鞋|丝袜|光腿/, "footprints"], [/睡衣|家居服|睡裙/, "bed-double"]],
    menswear: [[/包|钱包|行李箱|双肩/, "shopping-bag"], [/鞋|拖鞋|袜/, "footprints"], [/睡衣/, "bed-double"]],
    baby: [
      [/奶粉|奶瓶|储奶/, "milk"],
      [/米粉|果泥|辅食/, "apple"],
      [/水壶|保温杯|水杯/, "cup-soda"],
      [/牙膏|牙刷/, "smile"],
      [/指甲剪/, "scissors"],
      [/早教机/, "presentation"],
      [/床|枕|爬行垫|睡袋/, "bed-double"],
      [/餐椅|安全座椅|门栏/, "armchair"],
      [/鞋|袜/, "footprints"],
      [/卫衣|外套|连衣裙|内裤|长裤|家居服|连体衣|帽子|书包|围兜|衣服/, "shirt"],
      [/泳|浴|洗头|马桶|湿巾|洗衣|抚触|面霜|洗护/, "droplets"],
      [/防晒|驱蚊/, "spray-can"],
      [/积木|公仔|玩具|滑板车/, "sparkles"]
    ],
    snacks: [
      [/咖啡/, "coffee"],
      [/卤蛋|鸡蛋/, "egg"],
      [/火锅|方便面|螺蛳粉|速食|粥|卤味|肉干|肉脯|鸭脖|鸡爪|火腿|午餐肉/, "cooking-pot"],
      [/蜂蜜|酱|辣椒/, "droplets"],
      [/坚果|瓜子|果干|海苔|薯片|饼干|果冻|话梅|山楂|米饼|麻薯|枣|桃酥|沙琪玛|蛋卷|麻花|爆米花|巧克力|奶糖|冰淇淋|月饼|礼盒|礼包|代餐/, "package"]
    ],
    fresh: [
      [/牛油果/, "apple"],
      [/蛋/, "egg"],
      [/奶/, "milk"],
      [/鱼|虾|蟹|贝|海鲜/, "fish"],
      [/牛|猪|鸡|肉|排骨/, "beef"],
      [/米/, "wheat"]
    ],
    drinks: [
      [/咖啡/, "coffee"],
      [/酒|啤|黄酒|米酒|梅酒|威士忌/, "wine"],
      [/奶/, "milk"],
      [/茶|普洱|龙井|白茶|乌龙|碧螺春|铁观音|大红袍/, "cup-soda"]
    ],
    home: [
      [/锅/, "cooking-pot"],
      [/刀|铲/, "utensils"],
      [/床|被|枕|四件套|凉席/, "bed-double"],
      [/灯/, "lamp"],
      [/桌椅|沙发|凳|衣柜|书架/, "sofa"],
      [/拖把|扫把|簸箕|抹布|洗碗布/, "brush"],
      [/马桶/, "droplets"],
      [/酱油|调味|酱|醋/, "droplets"],
      [/收纳|置物架|箱|袋|篮|桶/, "package"],
      [/洗|洁厕|沐浴|香皂|柔顺|凝珠|消毒/, "droplets"]
    ],
    digital: [
      [/手机|稳定器|充电|数据线|钢化膜|屏幕/, "smartphone"],
      [/耳机|音箱/, "headphones"],
      [/电脑|平板|显示器|硬盘|U盘|U 盘|鼠标|键盘|打印机|路由器|扩展坞|摄像头|门铃|插座/, "laptop"],
      [/电视|投影/, "tv"],
      [/洗衣机|洗碗机|烘干/, "washing-machine"],
      [/冰箱/, "refrigerator"],
      [/扫地|扫拖|洗地|吸尘/, "bot"],
      [/净水|饮水/, "droplets"],
      [/空调|扇|取暖|净化|加湿|除湿/, "fan"],
      [/微波|烤箱|炸锅|电饭煲|电磁炉|破壁|水壶/, "microwave"],
      [/椅|按摩/, "armchair"],
      [/毯/, "bed-double"],
      [/牙刷|剃须|冲牙|吹风|卷发/, "sparkles"]
    ],
    renovation: [
      [/灯/, "lamp"],
      [/漆|涂料|腻子|胶|美缝|修补膏|刷/, "paint-roller"],
      [/电|开关|插座/, "zap"],
      [/水|龙头|花洒|地漏|马桶|盆|卫浴/, "droplets"]
    ],
    auto: [
      [/充气|启动电源|胎压|车充|充电/, "zap"],
      [/洗车|玻璃水|防冻液|清洗/, "droplets"],
      [/坐垫|脚垫|座套|头枕|靠垫/, "armchair"],
      [/急救|灭火|警示/, "shield"],
      [/冰箱/, "refrigerator"],
      [/保温箱|水杯/, "cup-soda"],
      [/吸尘|拖把|炭包|清洁/, "brush"],
      [/手机支架|蓝牙/, "smartphone"],
      [/儿童|增高垫|安全座椅/, "baby"],
      [/贴膜|贴纸|车蜡|镀晶|补漆/, "sparkles"],
      [/轮胎|链条|雨刷/, "cog"]
    ],
    pets: [
      [/鱼缸|鱼食/, "fish"],
      [/奶粉/, "milk"],
      [/粮|罐|冻干|零食|猫条|肉条|骨|猫薄荷/, "package"],
      [/窝|垫|毯|床/, "bed-double"],
      [/沐浴|饮水|洗澡盆|水杯/, "droplets"],
      [/玩具|逗猫棒|抓板|球/, "sparkles"],
      [/剃毛|毛刷|剪|梳|吸毛/, "brush"],
      [/益生菌|钙/, "pill"],
      [/尿垫|尿不湿/, "baby"]
    ],
    fitness: [[/鞋|袜/, "footprints"], [/衣|服|T恤/, "shirt"]],
    education: [
      [/钢琴|声乐|古筝|舞蹈|街舞|美术|绘画|书法|口才|播音|乐高/, "presentation"],
      [/英语|阅读|语文|作文|识字|绘本|读书|资料|教辅/, "book-open"],
      [/编程|科学实验|机器人/, "cog"],
      [/AI|学习机|办公软件|剪辑|电商|提示词|打印|点读笔/, "laptop"],
      [/体育|体适能/, "dumbbell"],
      [/研学|留学/, "plane"],
      [/家庭|亲子|家长/, "baby"]
    ],
    restaurant: [[/蛋糕|甜品|烘焙|糕|面包|饼/, "croissant"], [/咖啡|奶茶/, "coffee"]],
    jewelry: [
      [/眼镜|墨镜/, "glasses"],
      [/首饰盒/, "package"],
      [/皮带|丝巾|帽子|围巾/, "shirt"],
      [/发箍|发夹|发簪|胸针|袖扣/, "sparkles"]
    ],
    farm: [
      [/油|辣椒面|花椒|八角|酱|醋/, "droplets"],
      [/米|面|糁|绿豆|黄豆|薏米|燕麦|杂粮|粉条|荞麦|小米/, "wheat"],
      [/苹果|橙|南瓜|蜜薯|土豆|芋头|葡萄干|红枣/, "apple"],
      [/蛋/, "egg"]
    ],
    office: [[/灯/, "lamp"], [/键盘|鼠标|打印|扩展坞|显示器/, "laptop"], [/杯|保温/, "cup-soda"]],
    furniture: [[/茶几|电视柜/, "tv"], [/床/, "bed-double"], [/沙发/, "sofa"], [/柜|架/, "package"]],
    wellness: [
      [/泡脚|足|蒸汽|热敷|暖|盐袋/, "droplets"],
      [/按摩|筋膜|靠垫|刮痧|拔罐|梳/, "heart"],
      [/血压计/, "stethoscope"],
      [/奶粉/, "milk"],
      [/茶|原浆|蜂蜜/, "cup-soda"],
      [/香薰|喷雾/, "spray-can"],
      [/片|胶囊|维生素|鱼油|褪黑素|叶黄素|益生菌|氨糖|钙|辅酶|蜂胶|灵芝|石斛/, "pill"],
      [/干|丸|燕窝|桃胶|银耳|阿胶|枸杞|桑葚|桂圆|芝麻/, "package"]
    ],
    clinic: [[/牙|口腔|洁牙/, "smile"]],
    salon: [
      [/美甲|甲片|卸甲|修甲|脱毛/, "sparkles"],
      [/肩颈|开背|精油|采耳/, "heart"],
      [/皮肤|补水|小气泡|毛孔|美白|紧致|祛痘/, "droplets"],
      [/妆|写真|舞台|眉|唇|眼线|睫毛|美瞳|修面/, "smile"],
      [/发|剪|烫|染|造型|刘海|焗油/, "scissors"]
    ],
    realestate: [[/商铺|写字楼|临街/, "store"], [/车位/, "car"]],
    carsale: [[/充电桩/, "zap"]],
    hotel: [
      [/帐篷|树屋|小院|庭院|露台|民宿|公寓|两居/, "house"],
      [/早餐/, "croissant"],
      [/会议|团建/, "presentation"],
      [/温泉|浴缸/, "droplets"],
      [/电竞|影音/, "tv"],
      [/亲子|家庭/, "baby"]
    ],
    travel: [
      [/温泉/, "droplets"],
      [/露营|营地/, "house"],
      [/采摘/, "apple"],
      [/动物园|海洋馆/, "paw-print"],
      [/研学/, "graduation-cap"],
      [/演出/, "presentation"],
      [/农家乐/, "utensils"],
      [/旅拍/, "sparkles"],
      [/一日游|两日游|跟团|定制/, "plane"]
    ],
    wedding: [
      [/婚车/, "car"],
      [/喜糖|伴手礼|礼盒/, "package"],
      [/主持|策划/, "presentation"],
      [/场地|布置/, "store"],
      [/跟妆|妆/, "sparkles"],
      [/请柬/, "pen-line"]
    ],
    franchise: [
      [/汽修|洗车/, "car"],
      [/美甲|采耳/, "scissors"],
      [/快递|驿站/, "package"],
      [/教培/, "graduation-cap"],
      [/宠物/, "paw-print"],
      [/选址|费用|明细/, "pen-line"]
    ],
    factory: [
      [/风扇|空压机/, "fan"],
      [/五金|阀门|轴承|模具|冲压|管件/, "hammer"],
      [/传感器|激光|电机/, "zap"],
      [/胶水/, "droplets"]
    ],
    enterprise: [
      [/云服务|CRM|小程序|网站|数据/, "laptop"],
      [/商标|财税/, "scale"],
      [/设计|广告|品牌|包装/, "pen-line"],
      [/招聘|客服/, "user-round"],
      [/短视频|拍摄|直播|展会/, "presentation"],
      [/礼品/, "package"]
    ],
    legal: [
      [/合同|协议|审查|模板/, "book-open"],
      [/注册|记账|税务|筹划/, "pen-line"],
      [/商标|知识产权/, "shield"],
      [/顾问/, "briefcase"]
    ],
    finance: [
      [/车险/, "car"],
      [/宠物/, "paw-print"],
      [/少儿|教育年金/, "graduation-cap"],
      [/家财|财产/, "house"],
      [/养老|寿险/, "heart"],
      [/知识|手册/, "book-open"],
      [/旅行/, "plane"]
    ],
    hr: [
      [/骑手|快递|分拣/, "package"],
      [/司机/, "car"],
      [/保安/, "shield"],
      [/电工|焊工/, "zap"],
      [/厨师/, "utensils"],
      [/月嫂|育儿|家政|保洁|小时工/, "house"],
      [/校招|实习|学历/, "graduation-cap"],
      [/劳务派遣|蓝领/, "briefcase"],
      [/普工|工厂/, "cog"]
    ],
    training: [
      [/电工证|焊工证|叉车证/, "zap"],
      [/消防|安全生产|应急/, "shield"],
      [/AI|数字化办公|办公/, "laptop"],
      [/客服|销售话术/, "user-round"],
      [/团建|拓展/, "heart"],
      [/参访/, "store"],
      [/认证|管理培训|内训师/, "graduation-cap"],
      [/食品安全/, "utensils"]
    ],
    knowledge: [
      [/写作|公众号/, "pen-line"],
      [/短视频|直播|小红书|IP/, "presentation"],
      [/面试|简历|职场|咨询/, "user-round"],
      [/理财/, "gem"],
      [/训练营|陪跑|考证/, "graduation-cap"],
      [/社群|会员|读书会/, "user-round"],
      [/选品/, "package"]
    ]
  };

  function picKeyFor(s) {
    const rules = PIC_RULES[s.industryKey];
    if (rules) {
      const name = s.product || "";
      for (const [re, key] of rules) if (re.test(name)) return key;
    }
    return PIC_BY_IND[s.industryKey] || "clapperboard";
  }

  function picHTML(s) {
    const inner = (window.MHJ_PIC || {})[picKeyFor(s)];
    if (!inner) return "";
    return `<i class="sc-pic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></i>`;
  }

  function hashStr(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  const ART_ACCENTS = ["#ffb15c", "#ff8a3d", "#ffd28a", "#f2a06b"];

  function artHTML(s) {
    const inner = (window.MHJ_PIC || {})[picKeyFor(s)];
    if (!inner) return "";
    const h = hashStr(s.id);
    const v = h % 4;
    const accent = ART_ACCENTS[(h >> 3) % ART_ACCENTS.length];
    let bg = "";
    if (v === 0) {
      bg = `<circle cx="60" cy="56" r="41" fill="#fff" opacity=".55"/>
        <path d="M18 76c8-26 32-42 62-40" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
        <circle cx="97" cy="22" r="6" fill="${accent}" opacity=".75"/>`;
    } else if (v === 1) {
      bg = `<g transform="rotate(-6 60 58)">
          <rect x="21" y="19" width="78" height="78" rx="20" fill="#fff" opacity=".6"/>
          <rect x="21.8" y="19.8" width="76.4" height="76.4" rx="19" fill="none" stroke="${accent}" stroke-width="1.8" opacity=".55"/>
        </g>
        <circle cx="101" cy="98" r="5.5" fill="${accent}" opacity=".8"/>
        <circle cx="16" cy="24" r="3.5" fill="${accent}" opacity=".6"/>`;
    } else if (v === 2) {
      bg = `<circle cx="60" cy="58" r="34" fill="#fff" opacity=".4"/>
        <g stroke="var(--burnt)" stroke-width="2.6" stroke-linecap="round" opacity=".55">
          <path d="M22 34V24h12M86 24h12v10M98 82v10H86M34 92H22V82"/>
        </g>
        <circle cx="96" cy="30" r="5" fill="${accent}" opacity=".8"/>`;
    } else {
      bg = `<path d="M14 104a46 46 0 0 1 92 0z" fill="#fff" opacity=".5"/>
        <path d="M20 96a40 40 0 0 1 80 0" stroke="${accent}" stroke-width="2.2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".7"/>
        <circle cx="99" cy="30" r="6" fill="${accent}" opacity=".75"/>`;
    }
    return `<svg class="sc-art" viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke="var(--burnt)" stroke-linecap="round" stroke-linejoin="round">${bg}<g transform="translate(28 24) scale(2.7)" stroke-width="0.85">${inner}</g></svg>`;
  }

  /* ---------- 卡片 ---------- */
  function cardHTML(s) {
    const no = s.id.split("-").pop();
    return `
      <a class="script-card" href="#/s/${esc(s.id)}">
        <div class="sc-poster">
          <div class="sc-top">
            <span class="sc-no">${s.source ? "爆款改编 · "+esc(s.source.platform) : "NO. "+esc(no)}</span>
            <span class="sc-ind">${picHTML(s)}<span>${esc(s.industry)}</span></span>
          </div>
          <h3 class="sc-title">${esc(s.title)}</h3>
          ${artHTML(s)}
          <span class="sc-mark" aria-hidden="true">${esc(s.formulaNo)}</span>
          <span class="sc-time">${esc(s.duration)}</span>
        </div>
        <div class="sc-info">
          <p class="sc-tag">${s.source ? esc(s.product)+" · "+esc(s.source.name) : esc(s.tagline)}</p>
          <div class="sc-meta">
            <span class="sc-formula">${esc(s.formula)}</span>
            <span class="sc-refs" title="被复制的次数">引用 ${fmtNum(s.copies || 0)}</span>
          </div>
        </div>
      </a>`;
  }

  function icon(name) {
    return `<svg class="ico" aria-hidden="true"><use href="studio/icons.svg#${name}"/></svg>`;
  }

  const picks = {
    "beauty-590": ["这瓶香水凭什么贵", "美妆穿搭"],
    "pets-500": ["一根猫条的考验", "宠物日常"],
    "digital-209": ["借了三天的耳机", "数码好物"],
    "drinks-287": ["配送员的零糖气泡水", "餐饮美食"],
    "jewelry-098": ["珍珠手链转正记", "珠宝配饰"],
    "restaurant-360": ["拆开一碗重庆小面", "餐饮美食"],
    "womenswear-246": ["这条衬衫裙找谁", "美妆穿搭"],
    "travel-318": ["改造现场的海洋馆门票", "文旅体验"]
  };

  function featuredCard(s) {
    const item = picks[s.id];
    if (!item) return cardHTML(s);
    const title = esc(item[0]);
    const seconds = Number.parseInt(s.duration, 10);
    const duration = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
    return `<article class="pick">
      <a href="#/s/${s.id}" title="${esc(s.title)}">
        <div class="still">
          <img src="studio/${s.id}.webp" alt="" loading="lazy" width="468" height="260">
          <span>${duration}</span>
        </div>
        <h3>${title}</h3>
        <p>${esc(s.industry)} · ${esc(s.product)}</p>
      </a>
      <button type="button" data-action="copy" data-id="${s.id}" aria-label="复制《${title}》全文">一键复制</button>
    </article>`;
  }

  function setupGallery(featured) {
    const q = document.getElementById("finder-q");
    const tabs = document.querySelectorAll("[data-category]");
    const grid = document.getElementById("picks");
    let category = "全部";
    function refresh() {
      const keyword = norm(q.value);
      const matches = featured.filter((s) => {
        const [title, group] = picks[s.id] || [s.title, s.industry];
        return (category === "全部" || category === group) &&
          norm([title, group, s.industry, s.product, s.title, s.formula].join(" ")).includes(keyword);
      });
      grid.innerHTML = matches.map(featuredCard).join("") || `<div class="no-picks">
        暂无匹配的精选剧本 <button type="submit" form="finder-form">在全部剧本中搜索</button>
      </div>`;
    }
    tabs.forEach((button) => button.addEventListener("click", () => {
      category = button.dataset.category;
      tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab === button)));
      button.scrollIntoView({ block: "nearest", inline: "nearest" });
      refresh();
    }));
    q.addEventListener("input", refresh);
    refresh();
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    const c = state.catalog;
    if (!c) {
      view.innerHTML = `<div class="empty" style="margin:60px 24px"><b>内容加载失败</b>刷新页面再试一次。</div>`;
      return;
    }
    const featured = c.featured;
    const categories = ["全部", ...new Set(featured.map((s) => (picks[s.id] || [null, s.industry])[1]))];
    const faqs = [
      ["这些剧本能直接拿去拍吗", "能。每条都写好了时长、分镜、动作台词、音效和字幕重点，把关键词换成你的真实产品、顾客和场景，就可以照着拍。"],
      ["复制以后怎么用", "在剧本页点「复制全文」，整段粘给任意能生成视频的 AI 工具，附上你的形象照和声音样本；也可以直接照着分镜自己拍。"],
      ["不会写提示词怎么办", "不用写。剧本本身就是提示词，结构、镜头和台词都已经排好，你只改关键词。"],
      ["为什么每条都标了创意公式", "所有剧本都按九个创意公式、从零售到服务的高频货品写出来。知道公式，你就能自己判断哪条适合你的货，也能照着改。"],
      ["注册收费吗", "免费。注册后能看全部剧本、复制全文，复制记录会留在「我的账号」里。"],
      ["引用次数是什么意思", "每被复制一次，这条剧本的引用次数加一。按「引用最多」排序，能看到别人最常拿走的剧本。"]
    ];

    view.innerHTML = `
      <section class="hero">
        <div class="hero-copy">
          <h1>好创意，<em>好生意</em></h1>
          <p>选一条卖货剧本，<span>换上你的产品就能拍。</span></p>
          <a class="btn btn-primary hero-go" href="#/scripts">${icon("Sparkles")}开始选剧本 ${icon("ArrowRight")}</a>
        </div>
        <img class="hero-art" src="studio/cinema.webp" width="1060" height="451" fetchpriority="high" alt="">
      </section>
      <nav class="shortcuts" aria-label="快捷入口">
        ${[
          ["script", "剧本库", "按产品搜剧本", "scripts"],
          ["shop", "按行业找", `覆盖 ${c.industries.length} 个行业`, "?section=industries"],
          ["clapper", "创意公式", "拆解九种写法", "formulas"],
          ["copies", "复制记录", "找回用过的剧本", "account"],
        ].map(([art, label, sub, path]) => `<a href="#/${path}">
          <img src="studio/${art}.webp" width="54" height="54" alt="">
          <span><strong>${label}</strong><small>${sub}</small></span></a>`).join("")}
      </nav>
      <section class="gallery" id="featured">
        <form class="gallery-bar" id="finder-form" role="search">
          <h2>剧本精选</h2>
          <button class="filter-switch" type="button" aria-expanded="false" aria-controls="finder-tools" data-action="advanced">${icon("SlidersHorizontal")}筛选剧本</button>
          <div class="gallery-search">
            <button class="finder-go" aria-label="搜索全部剧本" type="submit">${icon("Search")}</button>
            <input id="finder-q" type="search" name="q" aria-label="搜索剧本" enterkeyhint="search" placeholder="搜产品、场景或剧本" autocomplete="off">
          </div>
          <div id="finder-tools" hidden>
            <select id="finder-ind" aria-label="行业"><option value="all">全部行业</option>${c.industries.map((ind) => `<option value="${esc(ind.key)}">${esc(ind.name)}</option>`).join("")}</select>
            <select id="finder-formula" aria-label="创意公式"><option value="all">全部创意</option>${c.formulas.map((f) => `<option value="${esc(f.no)}">${esc(f.name)}</option>`).join("")}</select>
            <button class="btn btn-primary" type="submit">查找剧本</button>
          </div>
        </form>
        <div class="categories" role="group" aria-label="筛选精选剧本">
          ${categories.map((label, i) => `<button data-category="${esc(label)}" aria-pressed="${i === 0}">${esc(label)}</button>`).join("")}
        </div>
        <div id="picks"></div>
        ${localDemo ? `<p class="finder-note">${localNote}</p>` : ""}
      </section>
      <section class="section" id="industries">
        <div class="section-head">
          <div>
            <h2 class="section-title">按行业挑剧本</h2>
            <p class="section-desc">从零售到服务，都按同一套公式写。</p>
          </div>
          <a class="section-link" href="#/scripts">查看全部剧本 →</a>
        </div>
        <div class="industry-index">
          ${c.industries
            .map(
              (ind) => `
            <a class="ind-row" href="#/scripts?ind=${esc(ind.key)}">
              <span class="ind-no">${esc(ind.index)}</span>
              <span class="ind-name">${esc(ind.name)}</span>
              <span class="ind-lead"></span>
              <span class="ind-count">${esc((ind.aliases || []).slice(0, 2).join(" · "))}</span>
            </a>`
            )
            .join("")}
        </div>
      </section>

      <section class="dark-band" id="guide">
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
              <h3 class="step-title">把关键词换成你的货</h3>
              <p class="step-text">照着正文，把关键词换成你的产品、顾客、痛点和场景。价格和效果只填真实数字。</p>
            </div>
            <div class="step">
              <div class="step-no">三</div>
              <h3 class="step-title">整段粘给Filmme</h3>
              <p class="step-text">复制全文，在 Filmme 官网 <a href="https://51tokens.com" target="_blank" rel="noopener noreferrer">https://51tokens.com</a> 粘贴剧本，附上你的形象照和声音样本，直接出片。</p>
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
          <a class="section-link" href="#/formulas">逐条看 →</a>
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
      </section>

      <section class="section faq" id="faq">
        <h2 class="faq-title">常见问题</h2>
        <div class="questions">
          ${faqs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}
        </div>
        <div class="faq-cta"><a class="btn btn-primary" href="#/scripts">去挑剧本</a></div>
      </section>`;
    setupGallery(featured);
  }

  /* ---------- 登录墙 ---------- */
  function renderLocked() {
    view.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">${state.viral?"爆款剧本":"剧本库"}</h1>
        <p class="page-sub">登录后查看并复制全部剧本。</p>
      </div>
      <div class="library">
        <div class="empty">
          <b>先登录，再挑剧本</b>
          注册免费，注册完就能看全部剧本、复制全文。
          <div style="margin-top:20px"><button class="btn btn-primary" data-action="login">登录 / 注册</button></div>
        </div>
      </div>`;
  }

  /* ---------- 剧本库 ---------- */
  function renderRetry(message) {
    view.innerHTML = `<div class="library"><div class="empty" role="alert">
      <b>${esc(message)}</b>请检查网络连接后再试。
      <div style="margin-top:20px"><button class="btn btn-primary" data-action="retry">重新加载</button></div>
    </div></div>`;
  }

  /* ---------- 模糊搜索 ---------- */
  // 用户在不同平台叫法不一样，先按同类词扩展，再按命中位置打分。
  const NOISE = /[\s，,。.、·\-—_/|（）()【】\[\]「」“”"'’!！?？:：;；+&]+/g;
  const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(NOISE, "");

  function buildSearchIndex() {
    const list = state.scripts || [];
    if (!list.length || list[0].hay != null) return;
    const extra = (state.catalog && state.catalog.search) || {};
    const products = extra.products || {};
    const aliases = extra.aliases || {};
    for (const s of list) {
      const names = (products[s.product] || []).join(" ");
      const alias = (aliases[s.industryKey] || []).join(" ");
      s.prod = norm(`${s.product} ${names}`);
      s.alias = norm(`${s.industry} ${alias}`);
      s.hay = norm([s.title, s.formula, s.tagline, names, alias, s.source?.platform, s.source?.name, s.source?.brand, s.source?.method, s.source ? "爆款剧本 爆款改编" : ""].join(" "));
    }
  }

  function expandQuery(raw) {
    const base = norm(raw);
    if (!base) return [];
    const terms = [base];
    const groups = (state.catalog && state.catalog.search && state.catalog.search.groups) || [];
    for (const group of groups) {
      const words = group.map(norm);
      if (!words.some((w) => base.includes(w) || w.includes(base))) continue;
      for (const w of words) if (!terms.includes(w)) terms.push(w);
    }
    return terms;
  }

  // 货品和行业命中排在前面；标题是通用桥段，只作弱信号。
  function scoreScript(s, terms) {
    const base = terms[0];
    let score = 0;
    if (s.prod.includes(base)) score += 220;
    else if (s.alias.includes(base)) score += 160;
    else if (s.hay.includes(base)) score += 40;
    if (score === 0) return 0;
    for (let i = 1; i < terms.length; i++) {
      const t = terms[i];
      if (s.prod.includes(t)) score += 14;
      else if (s.alias.includes(t)) score += 8;
      else if (s.hay.includes(t)) score += 3;
    }
    return score;
  }

  function filteredScripts() {
    if (!state.scripts) return [];
    const terms = expandQuery(state.q);
    if (terms.length) buildSearchIndex();
    const picked = [];
    for (const s of state.scripts) {
      if (state.viral && (!s.source ||
          (state.platform !== "all" && s.source.platform !== state.platform) ||
          (state.reference !== "all" && s.source.name !== state.reference))) continue;
      if (state.filter !== "all" && s.industryKey !== state.filter) continue;
      if (state.formula !== "all" && s.formulaNo !== state.formula) continue;
      if (!terms.length) {
        picked.push({ s, score: 0 });
        continue;
      }
      const score = scoreScript(s, terms);
      if (score) picked.push({ s, score });
    }
    if (terms.length) {
      picked.sort((a, b) => b.score - a.score || (b.s.copies || 0) - (a.s.copies || 0));
    } else if (state.sort === "hot") {
      picked.sort((a, b) => (b.s.copies || 0) - (a.s.copies || 0));
    }
    if (!terms.length && state.sort === "default" && (state.viral || state.filter !== "all")) {
      picked.sort((a,b) => {
        if (!a.s.source || !b.s.source) return Number(!!b.s.source) - Number(!!a.s.source);
        // 不同来源交错展示，避免一页连续呈现同一个故事。
        const position = s => (Number(s.id.slice(6)) - 1) % 20;
        return position(a.s) - position(b.s) || a.s.id.localeCompare(b.s.id);
      });
    }
    return picked.map((x) => x.s);
  }

  function isNarrowed() {
    return Boolean(state.q.trim()) || state.filter !== "all" || state.formula !== "all";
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
    if (state.viral) {
      const query = new URLSearchParams();
      for (const [key, val] of Object.entries({platform:state.platform, ref:state.reference, ind:state.filter,
          f:state.formula, q:state.q, page:state.page, sort:state.sort})) {
        if (val && (key==="q" || (val !== "all" && val !== "default" && val !== 1))) query.set(key,val);
      }
      const url = "#/viral" + (query.size ? "?"+query : "");
      if (url !== location.hash) history.replaceState(null, "", url);
    }
    const slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    note.textContent = state.viral || isNarrowed() ? `找到 ${fmtNum(list.length)} 条` : "";
    grid.innerHTML = slice.length
      ? `<div class="cards">${slice.map(cardHTML).join("")}</div>`
      : `<div class="empty"><b>没有找到这样的剧本</b>换个说法试试：写产品名、行业，或者买你货的是谁。同类的货也能搜出来。</div>`;
    const wrap = document.getElementById("pager-wrap");
    if (wrap) wrap.innerHTML = pagerHTML(list.length, pages);
  }

  function chipsHTML() {
    const c = state.catalog;
    const available = state.viral ? new Set(state.scripts.filter(s => s.source &&
      (state.platform === "all" || state.platform === s.source.platform) &&
      (state.reference === "all" || state.reference === s.source.name)).map(s=>s.industryKey)) : null;
    return `
      <button class="chip ${state.filter === "all" ? "active" : ""}" data-action="filter" data-key="all">全部</button>
      ${c.industries.filter(ind=>!available || available.has(ind.key) || state.filter===ind.key)
        .map(
          (ind) =>
            `<button class="chip ${state.filter === ind.key ? "active" : ""}" data-action="filter" data-key="${esc(ind.key)}">${esc(ind.name)}</button>`
        )
        .join("")}`;
  }

  function showActiveIndustry() {
    const chips = document.getElementById("lib-chips");
    if (!chips || chips.scrollWidth <= chips.clientWidth) return;
    const active = chips.querySelector(".active");
    if (!active) return;
    const tab = active.getBoundingClientRect();
    const box = chips.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) {
      chips.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
    }
  }

  function sourceControls() {
    const cases = new Map();
    for (const {source} of state.scripts) if (source) cases.set(source.name, source);
    const sources = [...cases.values()].filter(x=> state.platform === "all" || x.platform === state.platform);
    return `<div class="case-filter">
      <div class="networks" aria-label="按案例平台筛选">
        ${["all","抖音","快手","TikTok","视频号","小红书"].map(net=>
          `<button type="button" data-network="${net}" aria-pressed="${state.platform===net}">${net==="all"?"全部平台":net}</button>`).join("")}
      </div>
      <label>参考案例 <select id="case-select"><option value="all">全部案例</option>
        ${sources.map(x=>`<option value="${esc(x.name)}" ${x.name===state.reference?"selected":""}>${esc(x.name)} · ${esc(x.brand)}</option>`).join("")}
      </select></label>
    </div>`;
  }

  function sourceCard(x) {
    return `<section class="case-info">
      <div><b>${esc(x.platform)} · ${esc(x.name)}</b> ${x.basis?"<small>编辑拟题</small>":""}</div>
      <p>${esc(x.brand)} · ${esc(x.metric)}${x.duration ? " · 原视频 "+esc(x.duration) : ""}</p>
      <p><strong>原作线索</strong> ${esc(x.fact)}</p>
      <p><strong>改编方法</strong> ${esc(x.method)}</p>
      <small>${esc(x.basis || "公开报道与案例资料")}。热度按来源披露口径记录，与本站改编稿的播放和销量无关。</small>
      <div class="case-links">${x.links.map(([label,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`).join("")}
      <a href="#/viral?ref=${encodeURIComponent(x.name)}">同案例改编 →</a></div>
    </section>`;
  }

  async function renderLibrary() {
    const current = navigation;
    if (!state.scripts) {
      view.innerHTML = `<div class="boot" role="status"><span class="boot-spin" aria-hidden="true"></span>正在打开剧本库…</div>`;
      try {
        const data = await api("/api/scripts");
        if (current !== navigation) return;
        if (!Array.isArray(data.scripts)) throw new Error("列表加载失败");
        if (data.search) state.catalog.search = data.search;
        state.scripts = data.scripts;
      } catch (err) {
        if (current !== navigation) return;
        if (err.status === 401) {
          state.user = null;
          renderHeader();
          renderLocked();
        } else {
          renderRetry("剧本库暂时没能打开");
        }
        return;
      }
    }
    if (!state.catalog) return;
    view.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">${state.viral?"爆款剧本":"剧本库"}</h1>
        <p class="page-sub">${state.viral ? "从品牌短剧和剧情带货视频中拆解创意，再写成不同行业可拍的分镜。详情可查原作、热度和改编方法。" : "覆盖零售和服务全行业的卖货剧本，复制后把关键词换成你的真实信息就能开拍。"}</p>
        ${state.viral ? `<details class="case-note"><summary>收录标准与数据口径</summary>首批参考 25 个案例，每个衍生 20 条，共 500 条。入选依据为公开播放量达百万，或点赞、预估互动达一万。包括品牌定制、冠名、植入和商品话题短片。平台指案例发布渠道，部分热度为系列或跨平台合计。数据以链接中披露的历史值为准，不代表成交量。依据公开剧情、标题与报道拆解，台词与镜头为新写。</details>` : ""}
      </div>
      <div class="library">
        ${state.viral ? sourceControls() : ""}
        <div class="toolbar">
          <div class="search">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            <input id="search-input" type="search" aria-label="搜索剧本" enterkeyhint="search" placeholder="${state.viral ? "搜商品、参考剧名或品牌" : "搜你卖的货，比如 女装、手机、零食"}" value="${esc(state.q)}" />
            <button class="search-go" type="button" id="search-go">搜索</button>
          </div>
          <label class="sort-box">
            <span>创意</span>
            <select id="formula-select">
              <option value="all" ${state.formula === "all" ? "selected" : ""}>全部创意</option>
              ${(state.catalog.formulas || []).filter(f=>!state.viral || state.scripts.some(s=>s.source && s.formulaNo===f.no))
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

    if (state.viral) {
      view.querySelectorAll("[data-network]").forEach(button=>button.addEventListener("click",()=>{
        state.platform=button.dataset.network;
        state.reference="all";
        state.filter="all";
        state.page=1;
        renderLibrary();
      }));
      document.getElementById("case-select").addEventListener("change",event=>{
        state.reference=event.target.value;
        setIndustry("all");
      });
    }
    const input = document.getElementById("search-input");
    input.addEventListener("input", () => {
      state.q = input.value;
      state.page = 1;
      updateGrid();
    });
    const searchGo = document.getElementById("search-go");
    const runSearch = () => {
      state.q = input.value.trim();
      state.page = 1;
      updateGrid();
      document.getElementById("lib-grid").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    searchGo.addEventListener("click", runSearch);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runSearch();
      }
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
    showActiveIndustry();
  }

  function setIndustry(key) {
    state.filter = key;
    state.page = 1;
    const chips = document.getElementById("lib-chips");
    if (chips) chips.innerHTML = chipsHTML();
    showActiveIndustry();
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
    const current = navigation;
    view.innerHTML = `<div class="detail"><div class="empty" style="margin-top:40px">正在打开剧本…</div></div>`;
    let data;
    try {
      data = await api(`/api/scripts/${encodeURIComponent(id)}`);
      if (current !== navigation) return;
    } catch (err) {
      if (current !== navigation) return;
      if (err.status === 401) {
        state.user = null;
        renderHeader();
        state.pending = `#/s/${id}`;
        renderLocked();
        openAuth("login");
        return;
      }
      if (err.status !== 404) return renderRetry("这条剧本暂时没能打开");
      view.innerHTML = `<div class="detail"><div class="empty"><b>${esc(err.message)}</b><a class="section-link" href="#/scripts">回剧本库</a></div></div>`;
      return;
    }
    const s = data.script;
    state.detail = { id: s.id, title: s.title, body: data.body };
    const no = s.id.split("-").pop();

    view.innerHTML = `
      <div class="detail">
        <div class="crumbs">
          <a href="${s.source?"#/viral":"#/scripts"}">${s.source?"爆款剧本":"剧本库"}</a><span>/</span>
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
            ${s.source ? sourceCard(s.source) : `<p class="sheet-tag">${esc(s.tagline)}</p>`}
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
                <li>把正文里的关键词改成你的真实信息。</li>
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
        <p class="page-sub">所有剧本都从这九个公式里长出来。每条剧本页都会标出它用的是哪一条，照着公式改，比凭感觉写稳。</p>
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
    const current = navigation;
    view.innerHTML = `<div class="account"><div class="empty" style="margin-top:40px">正在加载账号…</div></div>`;
    let copies = [];
    try {
      const data = await api("/api/me/copies");
      if (current !== navigation) return;
      copies = data.copies;
    } catch (err) {
      if (current !== navigation) return;
      if (err.status === 401) {
        state.user = null;
        renderHeader();
        state.pending = "#/account";
        renderLocked();
        openAuth("login");
        return;
      }
      return renderRetry("账号记录暂时没能打开");
    }
    const u = state.user;
    const joined = new Date(u.createdAt).toLocaleDateString("zh-CN");
    view.innerHTML = `
      <div class="page-head"><h1 class="page-title">我的账号</h1></div>
      <div class="account">
        <div class="account-head">
          <div class="avatar">${esc(u.nickname.slice(0, 1))}</div>
          <div class="account-id">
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
              <dt>使用权限</dt><dd>全部剧本</dd>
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

  const isNarrow = () => window.matchMedia("(max-width: 760px)").matches;

  function openAuth(mode = "login") {
    const blockedNote = storageWorks()
      ? ""
      : "当前浏览器不允许保存数据，注册的账号只在这次浏览有效，关闭页面后需要重新登录。";
    const foot = localDemo
      ? blockedNote || "首次使用请在此注册，请勿复用正式站密码。"
      : "请用能收信的常用邮箱注册，密码至少 6 位。";
    modalRoot.innerHTML = `
      <div class="modal-mask" data-close-mask>
        <div class="modal" role="dialog" aria-modal="true" aria-label="登录或注册">
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
          <h2 class="modal-title">${mode === "register" ? "注册账号" : "欢迎回来"}</h2>
          <p class="modal-sub">${localDemo ? localNote : "注册免费，注册完就能看全部剧本、复制全文。"}</p>
          <div class="auth-tabs">
            <button class="tab ${mode === "login" ? "active" : ""}" data-action="switch-tab" data-tab="login">登录</button>
            <button class="tab ${mode === "register" ? "active" : ""}" data-action="switch-tab" data-tab="register">注册</button>
          </div>
          <div id="auth-body">${authFormHTML(mode)}</div>
          <p class="auth-foot">${foot}</p>
        </div>
      </div>`;
    const firstName = modalRoot.querySelector("input");
    if (firstName && !isNarrow()) setTimeout(() => firstName.focus(), 30);
  }

  function closeModal() {
    modalRoot.innerHTML = "";
  }

  function switchTab(mode) {
    const body = document.getElementById("auth-body");
    if (body) body.innerHTML = authFormHTML(mode);
    const title = modalRoot.querySelector(".modal-title");
    if (title) title.textContent = mode === "register" ? "注册账号" : "欢迎回来";
    modalRoot.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.tab === mode);
    });
    const firstName = modalRoot.querySelector("input");
    if (firstName && !isNarrow()) firstName.focus();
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
      if (data.token) writeToken(data.token);
      closeModal();
      renderHeader();
      if (localDemo && !storageWorks()) {
        toast("已登录，但当前浏览器不允许保存数据，关闭页面后需要重新登录");
      } else {
        toast(mode === "register" ? "注册成功，剧本都解锁了" : "登录成功");
      }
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
    navigation++;
    const { path, params } = parseHash();
    const section = params.get("section");
    state.viral = path === "viral" || path.startsWith("s/viral-");
    setNav(path || section || "home");
    if (!state.user) {
      document.body.classList.remove("is-detail");
    }
    if (!path) {
      if (!section || !document.getElementById("featured")) renderHome();
      if (["featured", "industries", "guide", "faq"].includes(section)) {
        document.getElementById(section).scrollIntoView({ block: "start" });
      }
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
    if (path === "scripts" || path === "viral") {
      if (!state.user) {
        state.pending = location.hash;
        renderLocked();
        openAuth("login");
        return;
      }
      state.filter = params.get("ind") || "all";
      state.formula = params.get("f") || "all";
      state.q = params.get("q") || "";
      state.platform = params.get("platform") || "all";
      state.reference = params.get("ref") || "all";
      state.sort = params.get("sort")==="hot" ? "hot" : "default";
      state.page = Math.max(1, parseInt(params.get("page"),10) || 1);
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

  const drawer = document.getElementById("navigation");
  const opener = document.getElementById("open-menu");
  const shade = document.querySelector(".menu-shade");
  function menu(open) {
    const wasOpen = !shade.hidden;
    drawer.classList.toggle("open", open);
    shade.hidden = !open;
    opener.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
    if (open) document.getElementById("close-menu").focus();
    else if (wasOpen) opener.focus({ preventScroll: true });
  }
  opener.addEventListener("click", () => menu(true));
  shade.addEventListener("click", () => menu(false));
  document.getElementById("close-menu").addEventListener("click", () => menu(false));
  drawer.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    menu(false);
    if (a.hash === location.hash) {
      e.preventDefault();
      scrollTop();
      route();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !shade.hidden) menu(false);
    if (e.key !== "Tab" || shade.hidden) return;
    const first = drawer.querySelector("button");
    const last = drawer.lastElementChild;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  window.addEventListener("resize", () => {
    if (!shade.hidden && window.innerWidth > 960) menu(false);
  });

  /* ---------- 事件 ---------- */
  document.addEventListener("click", async (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      const mask = event.target.closest("[data-close-mask]");
      if (mask && event.target === mask) closeModal();
      return;
    }
    const action = actionEl.dataset.action;

    if (action === "advanced") {
      const tools = document.getElementById("finder-tools");
      tools.hidden = !tools.hidden;
      actionEl.setAttribute("aria-expanded", String(!tools.hidden));
    } else if (action === "retry") {
      route();
    } else if (action === "login") {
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
      clearToken();
      state.user = null;
      state.scripts = null;
      state.detail = null;
      renderHeader();
      toast("已退出登录");
      if (location.hash && location.hash !== "#/") location.hash = "#/";
      else route();
    } else if (action === "copy") {
      if (!state.user) {
        state.pending = `#/s/${actionEl.dataset.id}`;
        openAuth("login");
        return;
      }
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
    } else if (event.target.id === "finder-form") {
      event.preventDefault();
      const q = document.getElementById("finder-q").value.trim();
      const ind = document.getElementById("finder-ind").value;
      const f = document.getElementById("finder-formula").value;
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (ind !== "all") params.set("ind", ind);
      if (f !== "all") params.set("f", f);
      const qs = params.toString();
      location.hash = "#/scripts" + (qs ? `?${qs}` : "");
    }
  });

  window.addEventListener("hashchange", () => {
    menu(false);
    state.pending = null;
    closeModal();
    if (!parseHash().params.has("section")) scrollTop();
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
