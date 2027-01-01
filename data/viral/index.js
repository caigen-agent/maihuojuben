const fs = require("node:fs");
const path = require("node:path");
const products = require("./products.json");
const sources = require("./sources.json");
const settings = require("../plots/industries");
const checks = require("../plots/checks");
const { demonstration } = require("../plots/render");
const { formulas } = require("../formulas");

// 每个案例四种起因、五种回收方式。前四个字符给出开场说话人，后五个给出结尾说话人。
// 1 / 2 是行首两位角色，0 代表入画的第三人或画外音。
const voices = [
  "2121 22112", "1121 01211", "1212 21111", "1112 21211", "1111 00212",
  "1212 22221", "1212 10121", "1211 12002", "1122 22222", "2121 02102",
  "2121 12121", "2222 12021", "2222 21211", "1212 22001", "1221 11111",
  "1211 12111", "1111 22002", "2222 11111", "2122 02122", "1111 22202",
  "1121 12111", "1211 12122", "1211 22121", "1111 22112", "2122 20210"
];
const bridges = [
  "舅舅递来一张没结的单子|侄女翻到家里最早的回访簿|柜台外有人要求当场重做|师傅发来一段交货时的录像|仓库送来一张补货便条",
  "伙计高声念出弹幕|一张客帖从屏风后递来|掌柜听见帘外有人砍价|搭档用毛笔圈出榜首留言|小二从后堂探出半个脑袋",
  "两人同时指向完全不同的选项|闺蜜在出门清单旁画了颗星|摄影师把手机镜头交给对方|一条聚会群语音打断争执|群里传来出发的催促",
  "接待员把两边的需求卡交换回来|陌生人把自己的那份让了出来|大厅广播又叫了一遍名字|客人翻出隔壁发来的备忘录|客人接过一张写错的台卡",
  "邻居进门指向桌边的东西|聚会群投票正好打平|主人拉开椅子请邻居帮忙|邻居把争论发起人叫到跟前|一圈朋友都把手指向来客",
  "丈夫点开家庭群里没读完的语音|妻子从抽屉翻出一叠小票|刚领到的任务被家人打回来|丈夫划掉随便两个字|丈夫盯着屏幕上的待办清单",
  "评委把一个老客户的问题投上墙|实习生拉住最后一位听众|组长开了客户免提|后排传来一句反问|组长在白板上写下最后一个问号",
  "两人把消息投到同一块屏上|搭档把小字放大才发现疑点|合伙人翻出昨天收到的图|屏幕里弹出最后一个问题|搭档从屏幕角落发现一行批注",
  "店员凭记忆写下上次的要求|熟客指向柜台后的留言墙|店员取出给熟客单留的卡片|两人同时说出上回没问完的话|柜台上多出一张折角小票",
  "弟弟想起老家打来的电话|姐姐拆开随礼附的字条|弟弟拍下礼物问家里人|年夜饭群弹出一条旧语音|弟弟凑近袋口又把手收回",
  "女儿布置第一道生活题|妈妈对照女儿的笔记找答案|两人交换练习册批改|女儿把母亲的错题投到白板上|妈妈把手放在抢答铃上",
  "女孩没争辩，指向一处旧记号|管事出了一道只有老客才问的题|女孩凭记忆复述第一张订单|女孩绕到柜台另一侧|管事递出上锁的旧册子",
  "歌手试了试麦，念出一张纸条|领班把一条投诉压在谱子下面|歌手悄悄切到工作频道|领班认出一位常客正在招手|领班从谱架后取出打分卡",
  "临时工把帽檐转向脑后|店长把客人最急的一条念出来|两个岗位同时递来同一个问题|临时工一手接电话一手翻记录|临时工按顺序排开几张意见卡",
  "助理把同行人发来的照片摊开|老板看了眼自己带的行李|同行人递来一张手绘路线图|助理把上回落下的需求念出来|助理摊开后排乘客的留言",
  "主管听见第一通催办电话|主管打开员工留下的交接视频|员工按下计时器|当班人碰到一个流程外的提问|主管第一次看见下班后的记录",
  "前任指着单子上特意圈出的那一行|物主拿出另一份同款记录|前任想起两人一起选东西的习惯|物主背过身重放一段留言|前任从旧相册里翻出同一个角落",
  "接待主管示意客人长话短说|客人没亮身份，先翻开随身小本|等候区里有人替客人开口|客人从样品边抽出一张意见卡|客人停在展示牌旁迟迟不肯走",
  "表姐把最华丽的一份也摆过来|小辈从袋里取出一张手绘图|表姐摘掉装饰重新掂量|小辈放出老家人的语音|小辈示意先把礼盒并排摆好",
  "学徒把师傅的术语翻成大白话|老师傅没笑，把东西往前挪了挪|学徒照着客人的留言念了一遍|学徒停在最容易被跳过的一步|老师傅把自己用的旧笔记递来",
  "员工把最后一份待办交给经理|接手的人站在原地不动|经理把椅子挪到空工位|原本该离开的人被叫住|经理拨通已经取消的内线",
  "两人把原始记录摊在同一束光下|经办人复述第一次见面的要求|委托人找到之前标过的重点|双方各写一份当初的顾虑|经办人抽出夹在文件里的小票",
  "妹妹念出自己一直没敢提的要求|姐姐第一次把笔递给妹妹|妹妹把别人的意见翻到背面|姐姐重新播放妹妹昨天的留言|妹妹指着被涂掉的备选项",
  "对方没有追问收入，先摊开清单|相亲客故意指向最便宜的一项|两人各写了一个不能省的条件|对方把价格遮住，让相亲客重新挑|相亲桌上摆出两张相同的便签",
  "姨妈卷起袖子要做示范|儿媳把亲戚群的问题递过去|婆婆按下免提让大家一起听|儿媳请姨妈重演上回选错的经过|婆婆把遥控器当作采访话筒",
];
const answers = fs.readFileSync(path.join(__dirname,"answers.txt"),"utf8").trim().split(/\r?\n/).map(line=>line.split("|"));
const close = {
  beauty:"核对包装用法，先看真实质地",womenswear:"对照尺码表，再量一件常穿的衣服",menswear:"把日常穿用的尺寸带到店里",baby:"认准适用阶段，先读使用限制",
  snacks:"下单前放大配料表",fresh:"挑这一批，先问清配送日期",drinks:"看清规格再选一份",home:"拿家里的摆放位置比一下",digital:"按完整型号核对配置",
  renovation:"拿尺寸图问一遍落地费用",auto:"带上车型和年款再查适配",pets:"按自家宠物的情况查使用说明",fitness:"先确认适用条件，再选规格",
  education:"先看一份实际练习",restaurant:"点单前确认当天的供应",salon:"预约前先看未修样片和项目清单",wellness:"先读产品标签里的限制",jewelry:"选款前核对材质标识",
  farm:"对照本批次产地信息",office:"先对照常用规格",realestate:"拿着这张表去现场复核",carsale:"按实际车辆核对配置明细",hotel:"选好日期再查可订房型",
  travel:"出发前查当天开放安排",wedding:"把交付明细写进预订单",franchise:"带走费用清单，逐项核实",factory:"索取与你的工况对应的技术资料",
  enterprise:"先看脱敏交付样例",legal:"请专业人员确认委托范围",finance:"查原始条款里的适用条件",hr:"先确认实际工作安排",training:"索取一份实训安排",
  clinic:"先向专业人员确认是否适合",furniture:"带门洞尺寸去看实物",knowledge:"从一段完整样例开始"
};
const views = ["俯拍两人手边", "从门边跟入", "肩后反打", "固定双人中景", "前景遮挡后拉焦", "低角度缓推", "半身近景", "侧拍两人交换眼神"];
const reactions = ["镜头跟着视线下移","停在欲言又止的嘴角","侧移露出另一人的表情","焦点从指尖移到眉眼","手势停住，切反面","越肩拍对方的目光","镜头绕到两人中间","切近景，背景虚化"];
const audio = ["衣料摩擦，留半拍空白","环境声渐弱，突出呼吸","远处人声，切近讲","停顿后保留现场底噪","脚步声停下，人物开口"];
const board = fs.readFileSync(path.join(__dirname,"stories.txt"),"utf8").trim().split(/\r?\n\s*\r?\n/).map(block => block.split(/\r?\n/).map(line=>line.split("|")));
const highlights = new Map(fs.readFileSync(path.join(__dirname,"leads.txt"),"utf8").trim().split(/\r?\n/).map(line=>{
  const [id,...story]=line.split("|");
  return [Number(id),story];
}));
const clock = n => n===60 ? "01:00" : "00:"+String(n).padStart(2,"0");
const question = s => s + (/^(我想|给我|侧面也)/.test(s) ? "。" : "？");

function create(industries, profiles) {
  const used = new Set();
  const scripts = [];
  for (let c=0; c<board.length; c++) {
    const source = sources[c];
    const [[no,lead,partner,keys], ...parts] = board[c];
    const roles = ["画外音",lead,partner];
    const cast = voices[c].replace(" ","");
    const f = formulas.find(x=>x.no===no);
    const times = f.duration==="60 秒" ? [0,6,14,25,36,45,55,60] : [0,5,11,19,26,33,41,45];
    for (const [j,key] of keys.split(" ").entries()) {
      const ind = industries.find(x=>x.key===key);
      const [places,questions] = settings[key].map(line=>line.split("|"));
      for (let i=0; i<4; i++) {
        const n = 20*c+4*j+i;
        const e = (i+j)%5;
        const [hook,scene,first] = parts[i];
        const [twist,reveal,last] = parts[4+e];
        const id = "viral-"+String(n+1).padStart(3,"0");
        const highlight=highlights.get(n+1);
        const title = highlight ? highlight[0] : hook+"，"+twist;
        const p = ind.products.find(x=>x.n===products[id]);
        if (!p || used.has(p.n)) throw Error("商品缺失或重复 "+id);
        used.add(p.n);
        const concern = key==="wellness" ? ["这行使用限制我没看清","家里已经有类似的了","说明书上没找到我要的规格","我担心买回来才发现不适合"][i] : p.p;
        const [action] = demonstration(ind,p);
        const k=(Math.floor(c/4)+c+3*j+5*i)%8;
        const query=question(questions[k]);
        const check=checks[key].split("|")[k];
        const place=places[(k+e)%8];
        const turn=(2*j+i)%5;
        const bridge=bridges[c].split("|")[turn];
        const response=answers[c][turn];
        const a=roles[cast[i]], b=roles[cast[4+e]];
        const ask = "2121121121222221221211222"[c] === "1" ? lead : partner;
        const show = ask===lead ? partner : lead;
        const pitch = close[key];
        const cut = ["切实拍","手机回放","插叙","画中画","演示片段"][(c+i+2*j)%5];
        const hand = ["特写跟手","俯拍演示全程","一镜到底","微距移焦","镜头从全貌推近","慢推到操作处","侧逆光拍轮廓","从实物切到对应资料","平视固定机位","原速近景","过肩对焦","以指尖为前景","拉远交代使用环境"][(c*7+j*5+i*3)%13];
        const focus = ["动作停下，抬眼","视线移向画外","反打提问人","回到双人半身","目光追向镜头","反应特写","前景人物侧身","拉焦到说话人","沿着视线横移","对切两人神态","镜前人回头"][(n+e)%11];
        const shots=[
          [views[(c+e)%8]+"，"+scene, a+"：“"+first+"”",audio[e],hook],
          [reactions[(n+c)%8]+"，"+bridge,ask+"指向"+p.n+"：“"+concern+"。”","人声压过环境音",concern],
          [cut+" · "+p.s+"，"+hand,show+"：“"+response+"。”演示画面："+action+"。","收实物原声",p.n],
          [focus,ask+"：“"+query+"”","留一拍等回答",questions[k]],
          [place+"实拍",check+"。"+show+"与"+ask+"对照记录。","保留现场答复",p.n+" · 现场核对"],
          [reveal,b+"：“"+last+"”","环境声回到开场",twist],
          [["余光扫过","最后推近","浅景深突出","手指轻点","俯视定格","转焦回到","背景留白，右侧放","收尾回看","居中展示"][(j+3*i+c)%9]+p.n,"旁白：“"+pitch+"。”","同期声收尾",pitch]
        ];
        if (highlight) {
          const [,start,line1,problem,line2,detail,challenge,line3,proof,line4,finish,line5] = highlight;
          const beats=[
            [start,line1,title],[problem,line2,p.n],[detail,"",p.n+" · 实拍"],
            [challenge,line3,line3],[proof,line4,"现场核对"],[finish,line5,line5]
          ];
          beats.forEach(([visual,line,caption],index)=>{
            shots[index][0]=["中景","反打","特写","近景","过肩","拉远"][index]+" · "+visual;
            shots[index][1]=line?"“"+line+"”":detail+"。";
            shots[index][3]=caption;
          });
          shots[2][0]="细节特写 · "+p.n;
        }
        const table=shots.map((row,t)=>"| "+[clock(times[t])+"–"+clock(times[t+1]),...row].join(" | ")+" |").join("\n");
        const words=shots.flatMap(row=>row[1].match(/“[^”]+”/g)||[]).join("").replace(/[^\p{L}\p{N}]/gu,"").length;
        const body = [
          "《"+title+"》—— "+f.duration+"竖屏带货短剧 · 原创改编",
          "适用产品：【"+p.n+"】（按实物或真实服务替换）",
          "核心主角：【"+lead+"】与【"+partner+"】。其他声音可由画外出演。",
          "目标受众："+p.c+"。台词约 "+words+" 字。",
          "【改编思路】",
          "- 参考"+source.platform+"「"+source.name+"」"+(source.basis?"（编辑拟题）":"")+"的叙事结构。人物、台词与时间轴为本站新写。",
          highlight ? "- 起因与分歧："+highlight[1]+"，对方回应“"+highlight[4]+"”" : "- 开场用“"+first+"”引出「"+hook+"」，把选购分歧落到「"+concern+"」。",
          highlight ? "- 商品入戏："+highlight[5]+"。让“"+highlight[7]+"”推动选择，结尾用“"+highlight[11]+"”收住。" : "- 用"+p.n+"回应「"+questions[k]+"」，通过「"+twist+"」交代人物关系的变化。",
          "【分镜脚本】",
          "| 时间 | 景别与画面 | 角色动作与台词 | 音效与 BGM | 花字与字幕重点 |",
          "| --- | --- | --- | --- | --- |",table,
          "【制作与合规卡】",
          "- 演示和核对镜头用实拍插入，人物回到开场地点收尾。证据不足的演示、台词或效果删去。个人资料用虚构样表，专业操作仅使用授权实拍。",
          "- "+profiles[key].compliance,
          "- 使用自有或已获授权的素材。按实际制作方式标注剧情演绎、广告及 AI 生成内容。"
        ].join("\n");
        scripts.push({id,title,source,industry:ind.name,industryKey:key,industryIndex:ind.index,
          formula:f.name,formulaNo:no,duration:f.duration,tagline:f.tagline,product:p.n,frame:title,body});
      }
    }
  }
  return scripts;
}
module.exports = {create};
