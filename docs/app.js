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
  const localDemo = window.MHJ_STATIC === true;
  const localNote = "备用站 · 账号和复制记录仅保存在当前浏览器，与正式站不互通。";
  let navigation = 0;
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
        <button class="btn btn-ghost btn-sm" data-action="login">登录<span class="mobile-register-label"> / 注册</span></button>
        <button class="btn btn-primary btn-sm" data-action="register">免费注册</button>`;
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
            <span class="sc-no">NO. ${esc(no)}</span>
            <span class="sc-ind">${picHTML(s)}<span>${esc(s.industry)}</span></span>
          </div>
          <h3 class="sc-title">${esc(s.title)}</h3>
          ${artHTML(s)}
          <span class="sc-mark" aria-hidden="true">${esc(s.formulaNo)}</span>
          <span class="sc-time">${esc(s.duration)}</span>
        </div>
        <div class="sc-info">
          <p class="sc-tag">${esc(s.tagline)}</p>
          <div class="sc-meta">
            <span class="sc-formula">${esc(s.formula)}</span>
            <span class="sc-refs" title="被复制的次数">引用 ${fmtNum(s.copies || 0)}</span>
          </div>
        </div>
      </a>`;
  }

  function heroPropsHTML() {
    return `
      <div class="hero-set" aria-hidden="true">
        <svg class="flight" viewBox="0 0 1600 460" fill="none" preserveAspectRatio="none">
          <g stroke="#ff914a" stroke-width="2" stroke-dasharray="6 8" stroke-linecap="round">
            <path d="M-20 270C40 170 150 150 152 226C154 284 48 262 92 192C140 118 268 160 356 56"/>
            <path d="M1280 360C1292 312 1362 280 1420 316C1478 352 1392 380 1408 312C1424 236 1520 190 1610 220"/>
          </g>
        </svg>
        <svg class="prop prop-clap" viewBox="0 0 180 180" fill="none">
          <g transform="rotate(-7 90 96)">
            <rect x="26" y="70" width="128" height="86" rx="12" fill="#211d1a"/>
            <rect x="36" y="86" width="108" height="58" rx="8" fill="#fff6e9"/>
            <rect x="46" y="98" width="58" height="7" rx="3.5" fill="#ff5d10"/>
            <rect x="46" y="112" width="80" height="6" rx="3" fill="#e6ddd3"/>
            <rect x="46" y="126" width="66" height="6" rx="3" fill="#e6ddd3"/>
            <g transform="rotate(-14 26 70)">
              <rect x="14" y="48" width="132" height="26" rx="9" fill="#ff5d10"/>
              <path d="M26 48h18l-8 26H18zM56 48h18l-8 26H48zM86 48h18l-8 26H78zM116 48h18l-8 26h-18z" fill="#fff6e9"/>
            </g>
          </g>
        </svg>
        <svg class="prop prop-phone" viewBox="0 0 180 180" fill="none">
          <g transform="rotate(8 96 90)">
            <rect x="52" y="18" width="86" height="150" rx="18" fill="#211d1a"/>
            <rect x="59" y="26" width="72" height="134" rx="13" fill="#fff6e9"/>
            <rect x="78" y="31" width="34" height="7" rx="3.5" fill="#211d1a"/>
            <rect x="68" y="52" width="54" height="40" rx="8" fill="#ffe1c8"/>
            <path d="M88 61l16 11-16 11z" fill="#ff5d10"/>
            <rect x="68" y="102" width="54" height="6" rx="3" fill="#ffd6b8"/>
            <rect x="68" y="116" width="42" height="6" rx="3" fill="#e9e0d6"/>
            <rect x="68" y="134" width="54" height="18" rx="9" fill="#d14400"/>
            <rect x="80" y="140" width="30" height="6" rx="3" fill="#fff6e9"/>
            <circle cx="152" cy="46" r="17" fill="#ffb15c"/>
            <path d="M145 46h14M152 39v14" stroke="#fff6e9" stroke-width="3.4" stroke-linecap="round"/>
          </g>
        </svg>
        <span class="glint g1">✦</span>
        <span class="glint g2">✦</span>
        <span class="glint g3">✦</span>
      </div>`;
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    const c = state.catalog;
    if (!c) {
      view.innerHTML = `<div class="empty" style="margin:60px 24px"><b>内容加载失败</b>刷新页面再试一次。</div>`;
      return;
    }
    const featured = c.featured.slice(0, 4);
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
        ${heroPropsHTML()}
        <div class="hero-copy">
          <h1>好创意，<br><em>好生意<svg class="hero-underline" viewBox="0 0 274 20" fill="none" aria-hidden="true"><path d="M3 16Q94 -2 197 5Q240 7 270 17Q187 6 92 12L9 19Q-2 20 3 16" fill="#ffae57"/></svg></em>。</h1>
          <p class="hero-lead">从零售到服务，全行业的短视频卖货剧本，按九个创意公式写好。挑一条对味的，把关键词换成你的产品，整段粘给 AI 视频工具就能开拍。</p>
        </div>
        <form class="finder" id="finder-form" role="search" novalidate>
          <div class="finder-pad">
            <label class="sr-only" for="finder-q">搜剧本</label>
            <input id="finder-q" name="q" type="search" autocomplete="off" placeholder="想卖什么？比如女装、手机、零食" enterkeyhint="search" />
          </div>
          <div class="finder-tools">
            <label class="finder-select">
              <span>行业</span>
              <select id="finder-ind" name="ind">
                <option value="all">全部行业</option>
                ${c.industries.map((ind) => `<option value="${esc(ind.key)}">${esc(ind.name)}</option>`).join("")}
              </select>
            </label>
            <label class="finder-select">
              <span>创意</span>
              <select id="finder-formula" name="f">
                <option value="all">全部创意</option>
                ${(c.formulas || []).map((f) => `<option value="${esc(f.no)}">${esc(f.name)}</option>`).join("")}
              </select>
            </label>
            <button class="btn btn-primary finder-go" type="submit">找剧本</button>
          </div>
        </form>
        <p class="finder-note">${localDemo ? localNote : "免费注册 · 全部剧本都能复制 · 换掉关键词就能拍"}</p>
        <div class="hero-stats">
          <span><b>${c.industries.length}</b> 个行业</span>
          <span><b>${c.formulas.length}</b> 个创意公式</span>
          <span><b>3</b> 步开拍</span>
        </div>
      </section>

      <section class="section gallery" id="featured">
        <div class="section-head">
          <div>
            <h2 class="section-title">本季精选</h2>
            <p class="section-desc">从剧本库里挑出来的几条，先看看是什么成色。</p>
          </div>
          <a class="section-link" href="#/scripts">更多剧本 →</a>
        </div>
        <div class="cards cards-4">${featured.map(cardHTML).join("")}</div>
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
              <h3 class="step-title">把关键词换成你的货</h3>
              <p class="step-text">照着正文，把关键词换成你的产品、顾客、痛点和场景。价格和效果只填真实数字。</p>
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

      <section class="section faq">
        <h2 class="faq-title">常见问题</h2>
        <div class="questions">
          ${faqs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}
        </div>
        <div class="faq-cta"><a class="btn btn-primary" href="#/scripts">去挑剧本</a></div>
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
      s.hay = norm([s.title, s.formula, s.tagline, names, alias].join(" "));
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
    const slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    note.textContent = isNarrowed() ? `找到 ${fmtNum(list.length)} 条` : "";
    grid.innerHTML = slice.length
      ? `<div class="cards">${slice.map(cardHTML).join("")}</div>`
      : `<div class="empty"><b>没有找到这样的剧本</b>换个说法试试：写产品名、行业，或者买你货的是谁。同类的货也能搜出来。</div>`;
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
        <h1 class="page-title">剧本库</h1>
        <p class="page-sub">覆盖零售和服务全行业的卖货剧本，复制后把关键词换成你的真实信息就能开拍。</p>
      </div>
      <div class="library">
        <div class="toolbar">
          <div class="search">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            <input id="search-input" type="search" aria-label="搜索剧本" enterkeyhint="search" placeholder="搜你卖的货，比如 女装、手机、零食" value="${esc(state.q)}" />
            <button class="search-go" type="button" id="search-go">搜索</button>
          </div>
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
          <p class="auth-foot">${localDemo ? "首次使用请在此注册，请勿复用正式站密码。" : "请用能收信的常用邮箱注册，密码至少 6 位。"}</p>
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
    navigation++;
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
      state.formula = params.get("f") || "all";
      state.q = params.get("q") || "";
      state.page = 1;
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

    if (action === "retry") {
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
