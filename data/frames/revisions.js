// 只更新同行业内重复使用的旧桥段。保留编号、商品、首次出现的桥段及首页选片。
const { S, T30, T45, T60 } = require("./helpers");
const spotlights = require("./spotlights");
const scenes = require("./scenes");

const cuts = {
  "01": [T45, "现场中景", "当事人", "保留环境声", "你问的@，我把这一步拍给你。"],
  "02": [T60, "微缩舞台全景", "画外音", "节奏轻快，拟音入拍", "让今天的主角自己上场。"],
  "03": [T30, "第一帧直接特写", "画外音", "单点重音，随即留白", "先看全貌。"],
  "04": [T45, "侧面近景，暂时藏住动机", "当事人", "低音轻入，问话处停顿", "先看一遍@，待会儿再猜。"],
  "06": [T45, "顾客视角，开口就问", "顾客", "人声起，先不配乐", "好，就拿@来试。"],
  "07": [T30, "跟拍人物的小动作", "当事人", "动作原声，轻柔铺底", "你替大家想着，我来拍@。"]
};

// 用可观察的演示代替高温、带电、驾驶等现场操作及不能当场验证的功效。
const alternatives = new Map(Object.entries({
  "保温壶": ["用常温水少量试倒后合盖", "壶口和密封圈的贴合处"],
  "电热水壶": ["展示冷壶内壁，再指向水位刻度", "壶内材质标识与水位线"],
  "炒锅": ["用锅铲轻轻划过冷锅内壁", "锅底弧度与铲面的接触位置"],
  "防滑地垫": ["将样片翻过来对比两面", "底面纹路与接触面"],
  "恒温泡脚桶": ["在断电展示机上指向温控面板", "设置范围及说明书限制"],
  "小型微耕机": ["在停机展台指向铭牌和尺寸图", "标注的作业宽度"],
  "三相电机样品": ["对照停机样品铭牌和出厂资料", "型号与技术参数是否一致"],
  "叉车样品": ["把车身转弯示意图叠在仓库平面图上", "通道尺寸和设备规格"],
  "上下铺": ["在地面拍摄上铺护栏连接处", "护栏高度标注与安装要求"],
  "开口椰青": ["转动已开盖的展示样品", "开口与果肉断面"],
  "跑步机": ["对照说明书展示停机状态的操作面板", "安全装置与操作标记"],
  "全合成机油": ["把车型手册要求和瓶身背标放在一起", "对应的规格和适用条件"],
  "眼霜": ["在手背涂开少量试用装", "涂开前后的质地"],
  "电蚊香液": ["展示未接电的样品和包装说明", "适用场所与使用限制"],
  "颈椎按摩仪": ["对照说明书指向控制键", "模式标记和适用限制"],
  "筋膜枪": ["展示未开机的配件和说明书", "配件用途及注意事项"]
}));

const closeLines = [
  "把你最在意的那一处，指给我看。", "下次再挑，就从这个问题问起。",
  "想复核哪一步？把画面停在那儿。", "把刚才那一格，留给一起选的人。",
  "拿你自己的情况，照着对一遍。", "看不清的地方，别急着点头。",
  "换成你，会先问哪一句？", "下次去现场，记得亲眼看一遍。",
  "没拍到的，记得再问一句。", "这段留给你，按自己的节奏看。",
  "说说看，你还缺哪一条信息？", "先写下你的要求，再看合不合适。"
];
const focus = [
  "主角把动作拆开，停在变化的瞬间", "主角示意摄影机靠近，焦点从手部移向细节",
  "主角用手势示意观察位置，移开手留足时间", "主角先走一遍全程，再回到关键位置",
  "主角把刚才的近景放到全景旁边", "主角让镜头代替自己的视线，完整记录一次"
];

function sceneFrame(formulaNo, text, index) {
  const parts = text.split("|");
  if (parts.length !== 3 || parts.some(s => !s)) throw new Error(text);
  const [name, question, callback] = parts;
  const [timing, shot, speaker, sound, line] = cuts[formulaNo];
  const t = formulaNo === "06" ? [[0, 6], [6, 10], ...timing.slice(2)] : timing;
  return {
    name, formulaNo,
    make({ p, ind, k }) {
      const [action, evidence] = alternatives.get(p.n) || [p.a, p.e];
      const lead = line.replace("@", p.n);
      const close = closeLines[(index + k) % closeLines.length];
      const target = focus[(index + Number(ind.index)) % focus.length];
      const challenge = formulaNo === "06";
      const proof = "核实「" + evidence + "」。按实际结果拍，无法当场确认的只标待核实。";
      const request = "「" + p.p + "」";
      const context = p.s + "，" + p.n;
      const opening = challenge ? "顾客：“" + question + "”" : "镜头从动作开始，不提前交代原因。";
      const second = challenge ? "主角：“" + lead + "”" : speaker + "：“" + question + "”";
      const rows = [
        S(t[0], shot + "，" + name, opening, sound, challenge ? question : name),
        S(t[1], "切近景，留出反应", second, "对白清晰，背景声压低", challenge ? lead : question)
      ];
      // 不同公式分别采用求助、道具拟人、动作揭晓、反转、回应质疑和人物跟拍。
      const beat = (visual, act, audio, caption) => rows.push(S(t[rows.length], visual, act, audio, caption));
      switch (formulaNo) {
        case "01":
          beat(context + "进入画面", "主角：“" + lead + "”当事人指向自己的留言" + request + "。", "提示音，转现场声", p.p);
          beat("沿当事人的视线跟拍", "主角" + action + "，请对方在看不清的地方喊停。", "动作原声", p.n);
          beat("当事人视角，原速再来一遍", target + "。" + proof, "停顿，保留回应声", "现场能确认什么？");
          break;
        case "02":
          beat("舞台上出现" + p.n + "的角色剪影", "主角：“" + lead + "”剪影接过写有" + request + "的任务卡。", "换幕声", p.p);
          beat(context + "实景替换剪影", "主角" + action + "。拟人旁白：“我是" + p.n + "，这一关你看仔细了。”", "配合动作节拍", p.n);
          beat("画面退回到小舞台", "主角把实拍投在布景上：“刚才哪一步，能回答开场的问题？”" + target + "。", "节奏放缓", "请观众找线索");
          beat("舞台和原始画面并排", "镜头越过舞台边缘，回到实景。" + proof, "现场原声", "标清实拍条件");
          break;
        case "03":
          beat(context + "局部先入画", "主角" + action + "。画外音：“看" + p.n + "，猜猜我在找什么？”", "动作放大收音", p.n);
          beat("拉远，露出动作全貌", "主角翻出观众的问题" + request + "，让手势和刚才的特写对上。", "短促提示音", p.p);
          beat("局部和全景同屏", target + "。" + proof, "两画面动作同步", "停在关键帧");
          break;
        case "04":
          beat("切到" + context + "，暂不揭晓", "主角：“" + lead + "”镜头绕开人物表情，只跟着手。主角" + action + "。", "悬念停顿", p.n);
          beat("反打首镜人物，拍下真实反应", target + "。" + proof, "音乐抽离", "只标现场观察");
          beat("插入开场前的一刻", "当事人在备忘录里写下" + request + "。主角：“原来，你早就知道要看什么了。”", "轻声落笔", p.p);
          break;
        case "06":
          beat(context + "，不剪切", "主角不再解释，当着顾客的面" + action + "。", "现场原声", p.n);
          beat("让出机位，顾客选取观察点", "顾客摊开写着" + request + "的纸条，亲手把回放停在最关心的地方。", "回放声停", p.p);
          beat("正反打，对照原片", target + "。" + proof + "主角：“看得见的就记下来，剩下的咱们再查。”", "人声靠前", "能确认的先记下");
          break;
        case "07":
          beat("镜头跟到" + p.s + "，带出" + p.n, "主角：“" + lead + "”画面闪回他人提到的困扰" + request + "。", "轻声旁白", p.p);
          beat("从主人公肩后跟拍", "主角" + action + "。画外音：“你怕别人多走弯路，自己多看了好几遍。”", "动作原声", p.n);
          beat("镜头停在人物看向的细节上", target + "。" + proof, "音乐轻起", "把这段留给关心的人");
          break;
      }
      beat("回到开场，动作接回首镜", callback + "。主角画外音：“" + close + "”", "呼应开头，音乐收束", close);
      const detail = p.n + "的镜头放在" + p.s + "，主角" + action + "。";
      const analysis = {
        "01": [name, question, "顾客关心的是" + request + "，把它单独写出来。", detail + proof, callback],
        "02": [name, "让" + p.n + "接下这个问题：“" + question + "”", proof, detail, callback],
        "03": [name, question, detail, "全景交代条件，局部" + proof, close],
        "04": [name + "。先让人猜：“" + question + "”", detail, callback, proof, close],
        "06": [question, detail, proof, name + "，回应顾客担心的" + request + "。", callback],
        "07": ["值得被看到的心意藏在这一句：“" + question + "”", name, detail, callback, close]
      };
      return { title: name + "｜" + p.n, rows, analysis: analysis[formulaNo] };
    }
  };
}

const additions = Object.entries(scenes).flatMap(([no, text]) =>
  text.trim().split("\n").map((line, i) => sceneFrame(no, line, i))
);
if (new Set(additions.map(f => f.name)).size !== additions.length) throw new Error("补写桥段重名");

function revise(ind, chosen, featuredIds, hash) {
  // 不把新桥段加入旧池重新洗牌，否则旧链接和复制记录会指向其他商品。
  const deck = additions.map((frame, index) => ({
    frame, order: hash(ind.key + ":rewrite:" + index + ":" + frame.name)
  })).sort((a, b) => a.order - b.order);
  const kept = new Map();
  const ids = chosen.map((_, i) => ind.key + "-" + String(i + 1).padStart(3, "0"));
  chosen.forEach(({ frame }, i) => {
    if (!kept.has(frame.id) || featuredIds.has(ids[i])) kept.set(frame.id, i);
  });
  let cursor = 0;
  return chosen.map(({ frame, p }, i) => {
    const keep = kept.get(frame.id);
    if (keep === i) return { frame, p };
    const replacement = spotlights.get(ids[i]) || deck[cursor++]?.frame;
    if (!replacement) throw new Error(ind.key + " 的补写桥段不足");
    return { frame: replacement, p, revisedFrom: ids[keep] };
  });
}

module.exports = { revise, alternatives };
