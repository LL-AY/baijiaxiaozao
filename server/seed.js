/* 百家小灶 · 种子数据 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const db = require("./db");

function loadFoodImages() {
  const candidates = [
    path.join(__dirname, "..", "foods_images.js"),
    path.join(__dirname, "..", "web", "foods_images.js"),
    path.join(process.env.BJ_STATIC_DIR || "", "foods_images.js")
  ];
  for (let i = 0; i < candidates.length; i++) {
    try {
      const code = fs.readFileSync(candidates[i], "utf8");
      const sandbox = { window: {} };
      vm.runInNewContext(code, sandbox);
      return sandbox.window.FOOD_IMG || {};
    } catch (e) { /* 尝试下一个位置 */ }
  }
  return {};
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(String(password), salt, 120000, 32, "sha256").toString("hex");
}

function newSalt() {
  return crypto.randomBytes(8).toString("hex");
}

function seedIfEmpty() {
  const row = db.one("SELECT COUNT(*) AS n FROM users");
  if (row && row.n > 0) return;

  const IMG = loadFoodImages();
  const now = Date.now();
  const H = 3600000, D = 86400000;

  const users = [
    { id: "u-demo", username: "demo", password: "123456", nickname: "阿圆", city: "武汉", taste: "清淡", avoid: "香菜", gear: "一口铁锅、一个电饭煲", bio: "在灶台边慢慢学做饭的人", demo: 1 },
    { id: "u-lin", username: "lin", nickname: "林小满", city: "武汉", taste: "清淡", avoid: "", gear: "砂锅", bio: "爱煲汤，也爱把汤渣吃掉", demo: 1 },
    { id: "u-mu", username: "mumu", nickname: "木木不加班", city: "武汉", taste: "标准", avoid: "", gear: "不粘锅", bio: "下班后做饭是唯一的运动", demo: 1 },
    { id: "u-kk", username: "keke", nickname: "咕咕鸽", city: "武汉", taste: "重口", avoid: "苦瓜", gear: "电磁炉", bio: "翻车次数比成功次数多，但还在做", demo: 1 },
    { id: "u-bao", username: "bao", nickname: "包子铺老板", city: "武汉", taste: "标准", avoid: "", gear: "大炒锅", bio: "开过小店，现在只给家人做", demo: 1 }
  ];

  users.forEach((u) => {
    const salt = newSalt();
    u.salt = salt;
    u.hash = hashPassword(u.password || crypto.randomBytes(8).toString("hex"), salt);
  });

  const recipes = [
    {
      id: "r-tomato", author: "u-demo", type: "image", title: "番茄炒蛋",
      intro: "鸡蛋嫩到会抖的关键：番茄先炒出沙，蛋液回锅只翻三下。",
      cover: IMG.fanqie || "", minutes: 10, difficulty: "简单", tags: ["家常菜", "快手菜", "清淡"], cuisine: "家常菜",
      ingredients: [["番茄", "2 个"], ["鸡蛋", "3 个"], ["盐", "2 g"], ["食用油", "1 汤勺"]],
      steps: [["番茄去皮切块。", IMG.fanqie || ""], ["鸡蛋加盐打散，热锅凉油炒凝固盛出。", IMG.jidan || ""], ["番茄炒出沙，倒回鸡蛋翻三下。", ""]],
      tips: "番茄不够熟可以加两勺水焖一分钟。", fire: "中火炒番茄，回锅后大火快翻。", pitfalls: "蛋液下锅别急着铲，容易碎。",
      created_at: now - 2 * D
    },
    {
      id: "r-yam", author: "u-lin", type: "image", title: "山药排骨汤",
      intro: "汤色清亮不油腻，喝完胃里暖暖的家常汤。",
      cover: IMG.shanyao || "", minutes: 70, difficulty: "适中", tags: ["食疗", "家常菜", "暖身"], cuisine: "粤菜",
      ingredients: [["山药", "300 g"], ["排骨", "400 g"], ["姜", "3 片"], ["盐", "3 g"]],
      steps: [["排骨冷水下锅焯水，撇沫冲净。", IMG.zhurou || ""], ["加姜片和热水，小火炖 40 分钟。", ""], ["山药切段下锅再炖 20 分钟，加盐。", ""]],
      tips: "山药后放才不会炖化。", fire: "全程小火，汤面微微冒泡。", pitfalls: "削山药不戴手套，手会痒。",
      created_at: now - 5 * D
    },
    {
      id: "r-broccoli", author: "u-mu", type: "image", title: "蒜蓉西兰花",
      intro: "焯水加一点盐和油，颜色能绿得很精神。",
      cover: IMG.xilanqie || "", minutes: 12, difficulty: "简单", tags: ["家常菜", "快手菜", "清淡"], cuisine: "家常菜",
      ingredients: [["西兰花", "1 颗"], ["蒜", "4 瓣"], ["盐", "2 g"]],
      steps: [["西兰花掰小朵，淡盐水泡 10 分钟。", IMG.xilanqie || ""], ["水开加盐和油，焯 60 秒。", ""], ["蒜末小火炒香，下西兰花大火翻匀。", ""]],
      tips: "焯水别超过一分半。", fire: "焯水大火，炒蒜小火，最后大火快炒。", pitfalls: "蒜末火大容易糊。",
      created_at: now - 9 * H
    },
    {
      id: "r-fishfail", author: "u-kk", type: "image", title: "香煎带鱼（翻车版）",
      intro: "第一次煎鱼，鱼皮全粘锅底；第二次终于完整出锅。",
      cover: IMG.daidaiyu || "", minutes: 25, difficulty: "有点挑战", tags: ["翻车现场", "家常菜"], cuisine: "浙菜",
      ingredients: [["带鱼", "500 g"], ["姜", "3 片"], ["料酒", "1 汤勺"]],
      steps: [["带鱼腌 15 分钟，擦干拍薄粉。", IMG.daidaiyu || ""], ["锅烧到微冒烟再放油。", ""], ["一面定型再翻面。", ""]],
      tips: "锅热、鱼干，是不粘的两个前提。", fire: "中大火定型，转中火煎透。", pitfalls: "下锅就铲必碎。",
      created_at: now - 1 * D
    },
    {
      id: "r-shrimp", author: "u-lin", type: "image", title: "冬瓜虾仁汤",
      intro: "夏天没胃口时的一碗清汤，虾仁最后两分钟下锅。",
      cover: IMG.donggua || "", minutes: 20, difficulty: "简单", tags: ["食疗", "家常菜", "清淡"], cuisine: "粤菜",
      ingredients: [["冬瓜", "300 g"], ["虾仁", "150 g"], ["姜丝", "少许"]],
      steps: [["冬瓜切薄片，虾仁去虾线。", IMG.donggua || ""], ["水开下冬瓜煮 8 分钟。", ""], ["下虾仁煮 2 分钟，加盐。", ""]],
      tips: "虾仁别久煮。", fire: "中火煮冬瓜，下虾仁转小火。", pitfalls: "冬瓜切太厚不容易熟。",
      created_at: now - 1 * D - 3 * H
    },
    {
      id: "r-tea", author: "u-lin", type: "image", title: "枸杞菊花茶",
      intro: "看屏幕久了泡一杯，八十度水，淡淡甜味。",
      cover: IMG.gouqi || "", minutes: 5, difficulty: "简单", tags: ["食疗", "快手菜", "清淡"], cuisine: "其他",
      ingredients: [["枸杞", "10 粒"], ["菊花", "5 朵"], ["热水", "300 ml"]],
      steps: [["枸杞菊花温水冲一遍。", IMG.gouqi || ""], ["八十度水冲泡。", ""], ["焖 3 分钟。", ""]],
      tips: "水温太高会发苦。", fire: "不用开火，注意水温。", pitfalls: "空腹别喝太多。",
      created_at: now - 2 * D
    },
    {
      id: "r-beef", author: "u-bao", type: "image", title: "红烧牛肉",
      intro: "牛腩焯净血沫再炒糖色，放两片山楂烂得更快。",
      cover: IMG.niurou || "", minutes: 90, difficulty: "适中", tags: ["家常菜", "暖身"], cuisine: "鲁菜",
      ingredients: [["牛腩", "600 g"], ["冰糖", "15 g"], ["生抽", "2 汤勺"], ["山楂片", "2 片"]],
      steps: [["牛腩焯水撇沫。", IMG.niurou || ""], ["小火炒糖色，下牛腩上色。", ""], ["加热水炖 70 分钟，收汁。", ""]],
      tips: "炒糖色火要小。", fire: "炒糖小火，炖煮小火。", pitfalls: "糖色炒过头会发苦。",
      created_at: now - 3 * D
    },
    {
      id: "r-cucumber", author: "u-mu", type: "image", title: "凉拌黄瓜",
      intro: "拍碎比切片更入味，冰箱镇十分钟更好吃。",
      cover: IMG.huanggua || "", minutes: 8, difficulty: "简单", tags: ["家常菜", "快手菜", "清淡"], cuisine: "家常菜",
      ingredients: [["黄瓜", "2 根"], ["蒜", "3 瓣"], ["香醋", "1 汤勺"]],
      steps: [["黄瓜拍裂切段，盐腌 5 分钟。", IMG.huanggua || ""], ["倒掉水，加蒜末醋香油。", ""], ["冷藏 10 分钟。", ""]],
      tips: "先腌再拌更脆。", fire: "全程不用开火。", pitfalls: "盐多会出水发咸。",
      created_at: now - 4 * D
    }
  ];

  const posts = [
    { id: "p-tomato", author: "u-demo", dish: "今天的番茄炒蛋", text: "番茄先炒出沙真的不一样，汤汁拌饭能吃两碗。", tags: ["家常菜"], cuisine: "家常菜", foods: ["fanqie", "jidan"], images: [IMG.fanqie, IMG.jidan].filter(Boolean), created_at: now - 3 * H },
    { id: "p-soup", author: "u-lin", dish: "山药排骨汤", text: "炖了一小时，汤是清的，山药是糯的。", tags: ["食疗"], cuisine: "粤菜", foods: ["shanyao", "zhurou"], images: [IMG.shanyao].filter(Boolean), created_at: now - 7 * H },
    { id: "p-fail", author: "u-kk", dish: "煎鱼又粘锅了", text: "锅不够热就下鱼，鱼皮全留在锅底。下次一定先烧热锅。", tags: ["翻车现场"], cuisine: "浙菜", foods: ["daidaiyu"], images: [IMG.daidaiyu].filter(Boolean), created_at: now - 1 * D },
    { id: "p-cucumber", author: "u-mu", dish: "凉拌黄瓜", text: "拍碎比切片入味，冰箱镇过更脆。", tags: ["家常菜", "快手菜"], cuisine: "家常菜", foods: ["huanggua"], images: [IMG.huanggua].filter(Boolean), created_at: now - 1 * D - 2 * H }
  ];

  const checkins = [
    { id: "c-demo-1", user: "u-demo", recipe: "r-tomato", dish: "番茄炒蛋", note: "今天的蛋特别嫩，番茄汁拌饭。", image: IMG.fanqie || "", tags: ["家常菜", "清淡"], created_at: now - 2 * 3600000 },
    { id: "c-demo-2", user: "u-demo", recipe: "r-yam", dish: "山药排骨汤", note: "炖了一个半小时，汤很清。", image: IMG.shanyao || "", tags: ["食疗", "清淡"], created_at: now - 1 * D },
    { id: "c-demo-3", user: "u-demo", recipe: "r-cucumber", dish: "凉拌黄瓜", note: "有点咸，下次少放半勺盐。", image: IMG.huanggua || "", tags: ["家常菜", "翻车现场"], created_at: now - 2 * D }
  ];

  db.transaction(() => {
    users.forEach((u) => {
      db.run(
        "INSERT INTO users (id,username,pass_hash,salt,nickname,city,taste,avoid,gear,bio,demo,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        [u.id, u.username, u.hash, u.salt, u.nickname, u.city, u.taste, u.avoid, u.gear, u.bio, u.demo || 0, now - 30 * D]
      );
    });
    recipes.forEach((r) => {
      db.run(
        "INSERT INTO recipes (id,author_id,type,title,intro,cover,minutes,difficulty,tags,ingredients,steps,tips,fire,pitfalls,draft,cuisine,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [r.id, r.author, r.type, r.title, r.intro, r.cover, r.minutes, r.difficulty,
          JSON.stringify(r.tags), JSON.stringify(r.ingredients.map((i) => ({ name: i[0], amount: i[1] }))),
          JSON.stringify(r.steps.map((s) => ({ text: s[0], image: s[1] }))),
          r.tips, r.fire, r.pitfalls, 0, r.cuisine || "家常菜", r.created_at, r.created_at]
      );
    });
    posts.forEach((p) => {
      db.run("INSERT INTO posts (id,author_id,dish,text,tags,foods,images,cuisine,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        [p.id, p.author, p.dish, p.text, JSON.stringify(p.tags), JSON.stringify(p.foods), JSON.stringify(p.images), p.cuisine || "家常菜", p.created_at]);
    });
    checkins.forEach((c) => {
      db.run("INSERT INTO checkins (id,user_id,recipe_id,dish,note,image,tags,created_at) VALUES (?,?,?,?,?,?,?,?)",
        [c.id, c.user, c.recipe, c.dish, c.note, c.image, JSON.stringify(c.tags), c.created_at]);
    });

    // 演示互动：点赞、收藏、关注、照着做
    const acts = [
      ["u-lin", "recipe", "r-tomato", "u-demo", "like", 26],
      ["u-mu", "recipe", "r-tomato", "u-demo", "like", 22],
      ["u-kk", "recipe", "r-tomato", "u-demo", "like", 18],
      ["u-bao", "recipe", "r-tomato", "u-demo", "fav", 16],
      ["u-demo", "recipe", "r-yam", "u-lin", "like", 14],
      ["u-mu", "recipe", "r-broccoli", "u-mu", "like", 9],
      ["u-demo", "recipe", "r-beef", "u-bao", "like", 6],
      ["u-lin", "user", "u-demo", "u-demo", "follow", 30],
      ["u-mu", "user", "u-demo", "u-demo", "follow", 28]
    ];
    acts.forEach((a, i) => {
      db.run("INSERT INTO interactions (id,user_id,target_type,target_id,target_author_id,kind,created_at) VALUES (?,?,?,?,?,?,?)",
        [a[0] + "|" + a[4] + "|" + a[2], a[0], a[1], a[2], a[3], a[4], now - (i + 1) * H]);
    });

    const cookAlongs = [
      ["u-lin", "recipe", "r-tomato", "u-demo", 12],
      ["u-mu", "recipe", "r-tomato", "u-demo", 10],
      ["u-kk", "recipe", "r-yam", "u-lin", 6],
      ["u-demo", "recipe", "r-fishfail", "u-kk", 4]
    ];
    cookAlongs.forEach((c) => {
      db.run("INSERT INTO cook_alongs (id,user_id,target_type,target_id,author_id,created_at) VALUES (?,?,?,?,?,?)",
        [c[0] + "|cook|" + c[2], c[0], c[1], c[2], c[3], now - 2 * H]);
    });

    const comments = [
      ["cm-1", "r-tomato", "u-lin", "", "看起来好嫩，明天照着做。", now - 1 * H],
      ["cm-2", "r-tomato", "u-demo", "cm-1", "记得番茄先炒出沙～", now - 50 * 60000],
      ["cm-3", "r-fishfail", "u-bao", "", "热锅凉油真的有用，下次一定行。", now - 20 * H],
      ["cm-4", "p-fail", "u-lin", "", "我上次也这样，锅烧热点就好了。", now - 18 * H]
    ];
    comments.forEach((c) => {
      db.run("INSERT INTO comments (id,target_id,user_id,parent_id,text,created_at) VALUES (?,?,?,?,?,?)", c);
    });

    const ntf = [
      ["sn-1", "u-demo", "like", "林小满 点赞了你的教程《番茄炒蛋》", "recipe", "r-tomato", 0, now - 3 * H],
      ["sn-2", "u-demo", "comment", "木木不加班 评论了你的教程：番茄出沙这步太关键了。", "recipe", "r-tomato", 0, now - 8 * H],
      ["sn-3", "u-demo", "cook", "咕咕鸽 照着你的《番茄炒蛋》做了一次", "recipe", "r-tomato", 1, now - 1 * D],
      ["sn-4", "u-demo", "follow", "咕咕鸽 关注了你", "user", "u-demo", 1, now - 2 * D]
    ];
    ntf.forEach((n) => {
      db.run("INSERT INTO notifications (id,user_id,type,text,target_type,target_id,read,created_at) VALUES (?,?,?,?,?,?,?,?)", n);
    });

    db.run("INSERT INTO activities (id,user_id,type,meta,created_at) VALUES (?,?,?,?,?)",
      ["a-seed-1", "u-demo", "cook", JSON.stringify({ dish: "番茄炒蛋" }), now - 2 * D]);
    db.run("INSERT INTO activities (id,user_id,type,meta,created_at) VALUES (?,?,?,?,?)",
      ["a-seed-2", "u-demo", "peicai", JSON.stringify({ foods: ["fanqie", "jidan"] }), now - 3 * D]);
  });
}

module.exports = { seedIfEmpty, hashPassword, newSalt, loadFoodImages };
