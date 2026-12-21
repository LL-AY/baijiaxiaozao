/* 百家小灶 · API 服务
 * Node + SQLite（sql.js）。启动：node server/app.js
 * 环境变量：PORT / BJ_DB_PATH / BJ_STATIC_DIR
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const urlmod = require("url");
const db = require("./db");
const ai = require("./ai");
const { seedIfEmpty, hashPassword, newSalt } = require("./seed");

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const STATIC_DIR = process.env.BJ_STATIC_DIR || path.join(__dirname, "..", "dist");
const MAX_BODY = 16 * 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

/* ---------- 工具 ---------- */
const now = () => Date.now();
const uid = (p) => (p || "") + now().toString(36) + Math.random().toString(36).slice(2, 7);
const parse = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, username: u.username, nickname: u.nickname, city: u.city || "武汉",
    taste: u.taste || "标准", avoid: u.avoid || "", gear: u.gear || "",
    bio: u.bio || "", avatar: u.avatar || "", demo: !!u.demo, createdAt: u.created_at,
    aiBase: u.ai_base || "", aiModel: u.ai_model || "", hasAiKey: !!u.ai_key_enc,
    privacyLikes: u.privacy_likes || "friends", privacyFavs: u.privacy_favs || "private"
  };
}

function mapRecipe(r) {
  return {
    id: r.id, authorId: r.author_id, type: r.type, title: r.title, intro: r.intro,
    cover: r.cover, minutes: r.minutes, difficulty: r.difficulty,
    tags: parse(r.tags, []), ingredients: parse(r.ingredients, []), steps: parse(r.steps, []),
    tips: r.tips, fire: r.fire, pitfalls: r.pitfalls, videoId: r.video_id,
    draft: !!r.draft, source: r.source, cuisine: r.cuisine || "家常菜",
    createdAt: r.created_at, updatedAt: r.updated_at
  };
}

function mapPost(p) {
  return {
    id: p.id, authorId: p.author_id, dish: p.dish, text: p.text,
    tags: parse(p.tags, []), foods: parse(p.foods, []), images: parse(p.images, []),
    cuisine: p.cuisine || "家常菜", createdAt: p.created_at
  };
}

function mapCheckin(c) {
  return {
    id: c.id, userId: c.user_id, recipeId: c.recipe_id, dish: c.dish,
    note: c.note, image: c.image, tags: parse(c.tags, []), createdAt: c.created_at
  };
}

function mapComment(c) {
  return { id: c.id, targetId: c.target_id, userId: c.user_id, parentId: c.parent_id, text: c.text, createdAt: c.created_at };
}

/* ---------- 鉴权 ---------- */
const onlineSeen = new Map();

function tokenOf(req) {
  const h = req.headers["authorization"] || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

function authUser(req) {
  const token = tokenOf(req);
  if (!token) return null;
  const s = db.one("SELECT * FROM sessions WHERE token = ?", [token]);
  if (!s) return null;
  const u = db.one("SELECT * FROM users WHERE id = ?", [s.user_id]);
  if (u) onlineSeen.set(u.id, now());
  return u;
}

function createSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  db.run("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)", [token, userId, now()]);
  return token;
}

function notify(userId, type, text, targetType, targetId) {
  if (!userId) return;
  db.run("INSERT INTO notifications (id,user_id,type,text,target_type,target_id,read,created_at) VALUES (?,?,?,?,?,?,?,?)",
    [uid("n-"), userId, type, text, targetType || "", targetId || "", 0, now()]);
}

/* ---------- 模型调用限流（每个账号 10 分钟最多 40 次） ---------- */
const aiHits = new Map();
function aiAllowed(userId) {
  const t = now();
  const arr = (aiHits.get(userId) || []).filter((x) => t - x < 10 * 60000);
  if (arr.length >= 40) return false;
  arr.push(t);
  aiHits.set(userId, arr);
  return true;
}

/* ---------- HTTP ---------- */
function send(res, code, data, headers) {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === "string" ? data : JSON.stringify(data));
  res.writeHead(code, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Cache-Control": "no-store"
  }, headers || {}));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("请求体过大")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (e) { reject(new Error("JSON 格式错误")); }
    });
    req.on("error", reject);
  });
}

/* ---------- 天气 ---------- */
const weatherCache = {};
async function getWeather(city) {
  const key = city || "武汉";
  const c = weatherCache[key];
  if (c && now() - c.at < 30 * 60000) return c.data;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch("https://wttr.in/" + encodeURIComponent(key) + "?format=j1&lang=zh", { signal: ctrl.signal });
    clearTimeout(t);
    const j = await r.json();
    const cur = j.current_condition && j.current_condition[0];
    const today = j.weather && j.weather[0];
    const data = {
      ok: true, city: key,
      temp: cur ? Number(cur.temp_C) : null,
      desc: cur && cur.weatherDesc ? cur.weatherDesc[0].value : "多云",
      max: today ? Number(today.maxtempC) : null,
      min: today ? Number(today.mintempC) : null,
      at: now()
    };
    weatherCache[key] = { at: now(), data };
    return data;
  } catch (e) {
    const data = { ok: false, city: key, temp: null, desc: "天气暂时取不到", max: null, min: null, at: now() };
    weatherCache[key] = { at: now() - 25 * 60000, data };
    return data;
  }
}

/* ---------- 今日建议 ---------- */
function buildToday(user) {
  const city = user.city || "武汉";
  return getWeather(city).then((w) => {
    const since = now() - 7 * 86400000;
    const recent = db.all("SELECT * FROM checkins WHERE user_id = ? AND created_at >= ? ORDER BY created_at DESC", [user.id, since]).map(mapCheckin);
    const recentDishes = recent.map((c) => c.dish);
    const tagCount = {};
    recent.forEach((c) => (c.tags || []).forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; }));
    const spicy = (tagCount["重口"] || 0) + (tagCount["辣"] || 0);
    const light = tagCount["清淡"] || 0;

    let headline = "今天也给自己开一锅小灶";
    if (w.ok && w.temp != null) {
      if (w.temp <= 10) headline = city + "今天 " + w.temp + "℃，外面冷，来点热乎的";
      else if (w.temp >= 30) headline = city + "今天 " + w.temp + "℃，清爽一点更舒服";
      else headline = city + "今天 " + w.desc + "，" + w.temp + "℃，适合做道家常菜";
    } else {
      headline = "今天" + (w.desc || "天气不错") + "，适合给自己做顿饭";
    }
    if (spicy > light && spicy >= 2) headline += "；你上周吃得偏辣，今天换清淡一点";

    let rows = db.all("SELECT * FROM recipes WHERE draft = 0").map(mapRecipe);
    if (!rows.length) return { weather: w, headline, reason: "", dishes: [], source: "empty" };

    const cold = w.ok && w.temp != null && w.temp <= 12;
    const avoid = String(user.avoid || "").split(/[,，、]/).map((s) => s.trim()).filter(Boolean);

    function score(r) {
      let s = 0;
      const tags = r.tags || [];
      if (recentDishes.indexOf(r.title) >= 0) s -= 50;
      if (avoid.length) {
        const names = (r.ingredients || []).map((i) => i.name).join(",");
        avoid.forEach((a) => { if (a && names.indexOf(a) >= 0) s -= 100; });
      }
      if (cold) { if (tags.indexOf("暖身") >= 0 || tags.indexOf("食疗") >= 0) s += 6; }
      else { if (tags.indexOf("清淡") >= 0 || tags.indexOf("快手菜") >= 0) s += 4; }
      if (user.taste === "清淡" && tags.indexOf("清淡") >= 0) s += 4;
      if (user.taste === "重口" && tags.indexOf("暖身") >= 0) s += 2;
      if (r.minutes <= 15) s += 2;
      if (r.difficulty === "简单") s += 1;
      return s;
    }

    const dishes = rows.map((r) => ({ r, s: score(r) }))
      .sort((a, b) => b.s - a.s || b.r.createdAt - a.r.createdAt)
      .slice(0, 2)
      .map((x) => ({
        id: x.r.id, title: x.r.title, cover: x.r.cover, minutes: x.r.minutes,
        difficulty: x.r.difficulty, tags: x.r.tags,
        reason: x.r.tags.indexOf("暖身") >= 0 ? "天冷，适合吃点热的" :
          x.r.tags.indexOf("清淡") >= 0 ? "换换口味，清淡不寡淡" : "食材好找，十几分钟能上桌"
      }));

    return { weather: w, headline, reason: spicy > light ? "根据你最近的打卡口味调整" : "根据今天的天气和你的口味偏好", dishes, source: "rule" };
  });
}

/* ---------- 月报 ---------- */
function monthlyReport(user, month) {
  const m = /^\d{4}-\d{2}$/.test(month || "") ? month : new Date().toISOString().slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  const start = new Date(y, mo - 1, 1).getTime();
  const end = new Date(y, mo, 1).getTime();
  const all = db.all("SELECT * FROM checkins WHERE user_id = ? ORDER BY created_at DESC", [user.id]).map(mapCheckin);
  const list = all.filter((c) => c.createdAt >= start && c.createdAt < end);

  const days = {};
  const dishes = {};
  const tags = {};
  list.forEach((c) => {
    days[new Date(c.createdAt).toDateString()] = 1;
    dishes[c.dish] = (dishes[c.dish] || 0) + 1;
    (c.tags || []).forEach((t) => { tags[t] = (tags[t] || 0) + 1; });
  });

  function streakOf(rows) {
    const set = {};
    rows.forEach((c) => { set[new Date(c.createdAt).toDateString()] = 1; });
    let n = 0;
    const cur = new Date(); cur.setHours(0, 0, 0, 0);
    if (!set[cur.toDateString()]) cur.setDate(cur.getDate() - 1);
    while (set[cur.toDateString()]) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }

  const topDishes = Object.keys(dishes).map((k) => ({ name: k, count: dishes[k] })).sort((a, b) => b.count - a.count).slice(0, 3);
  const topTags = Object.keys(tags).map((k) => ({ name: k, count: tags[k] })).sort((a, b) => b.count - a.count).slice(0, 4);

  // 折线图数据：本月每天的打卡次数
  const dayCount = new Date(y, mo, 0).getDate();
  const daily = [];
  for (let d = 1; d <= dayCount; d++) daily.push({ day: d, count: 0 });
  list.forEach((c) => {
    const d = new Date(c.createdAt).getDate();
    if (daily[d - 1]) daily[d - 1].count++;
  });

  const recipeCuisine = {};
  db.all("SELECT id, cuisine FROM recipes").forEach((r) => { recipeCuisine[r.id] = r.cuisine || "家常菜"; });
  const cuisineCount = {};
  list.forEach((c) => {
    const cu = recipeCuisine[c.recipeId] || "其他";
    cuisineCount[cu] = (cuisineCount[cu] || 0) + 1;
  });
  const topCuisines = Object.keys(cuisineCount).map((k) => ({ name: k, count: cuisineCount[k] }))
    .sort((a, b) => b.count - a.count).slice(0, 4);

  const light = tags["清淡"] || 0;
  const spicy = (tags["重口"] || 0) + (tags["辣"] || 0);
  const constitution = light > spicy ? "近期口味偏清淡" : spicy > light ? "近期口味偏重、偏辣" : "口味比较均衡";

  const suggestions = [];
  if (spicy > light) suggestions.push("下周可以安排两天清淡汤菜，给肠胃留点余地。");
  if (list.length < 3) suggestions.push("这个月开火次数不多，先从 10 分钟的快手菜开始。");
  if (topTags.some((t) => t.name === "翻车现场")) suggestions.push("翻车记录也是经验，下次先把锅烧热。");
  if (!suggestions.length) suggestions.push("保持现在的节奏，可以试试没做过的新食材。");

  return {
    month: m,
    checkinCount: list.length,
    activeDays: Object.keys(days).length,
    streak: streakOf(all),
    topDishes, topTags,
    topCuisines,
    daily,
    constitution,
    suggestions,
    note: "报告基于你本月的打卡记录与口味标签生成，仅作生活记录，不构成医疗建议。"
  };
}

/* ---------- Bootstrap ---------- */
function bootstrap(user) {
  const uid = user ? user.id : "";
  const recipes = user
    ? db.all("SELECT * FROM recipes WHERE draft = 0 OR author_id = ?", [uid]).map(mapRecipe)
    : db.all("SELECT * FROM recipes WHERE draft = 0").map(mapRecipe);
  const users = db.all("SELECT * FROM users").map(publicUser);
  const posts = db.all("SELECT * FROM posts ORDER BY created_at DESC").map(mapPost);
  const checkins = user
    ? db.all("SELECT * FROM checkins WHERE user_id = ? ORDER BY created_at DESC", [uid]).map(mapCheckin)
    : [];
  const allInteractions = db.all("SELECT * FROM interactions");
  const viewerId = user ? user.id : "";
  const followSet = new Set();
  allInteractions.forEach((x) => {
    if (x.kind === "follow") followSet.add(x.user_id + "|" + x.target_id);
  });
  const privacyMap = {};
  db.all("SELECT id, privacy_likes, privacy_favs FROM users").forEach((u) => {
    privacyMap[u.id] = { likes: u.privacy_likes || "friends", favs: u.privacy_favs || "private" };
  });
  function isFriend(a, b) {
    return !!a && !!b && followSet.has(a + "|" + b) && followSet.has(b + "|" + a);
  }
  function canSeeCollection(ownerId, kind) {
    if (!ownerId || ownerId === viewerId) return true;
    if (kind !== "like" && kind !== "fav") return true;
    const p = privacyMap[ownerId] || {};
    const mode = kind === "like" ? p.likes : p.favs;
    if (mode === "public") return true;
    if (mode === "friends" && isFriend(viewerId, ownerId)) return true;
    return false;
  }
  /* 点赞/收藏的“数量”仍然公开，但“谁点的/谁收藏的”按用户隐私设置过滤 */
  const interactionCounts = {};
  allInteractions.forEach((x) => {
    if (x.kind !== "like" && x.kind !== "fav") return;
    const c = interactionCounts[x.target_id] || (interactionCounts[x.target_id] = { like: 0, fav: 0 });
    c[x.kind]++;
  });
  const interactions = allInteractions.filter((x) => canSeeCollection(x.user_id, x.kind)).map((x) => ({
    id: x.id, userId: x.user_id, targetType: x.target_type, targetId: x.target_id,
    targetAuthorId: x.target_author_id, kind: x.kind, createdAt: x.created_at
  }));
  const cookCounts = {};
  db.all("SELECT target_id, COUNT(*) AS c FROM cook_alongs GROUP BY target_id").forEach((r) => {
    cookCounts[r.target_id] = r.c;
  });
  const comments = db.all("SELECT * FROM comments").map(mapComment);
  const notifications = user
    ? db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC", [uid])
      .map((n) => ({ id: n.id, userId: n.user_id, type: n.type, text: n.text, targetType: n.target_type, targetId: n.target_id, read: !!n.read, createdAt: n.created_at }))
    : [];
  const achievements = user
    ? db.all("SELECT * FROM achievements WHERE user_id = ?", [uid])
      .map((a) => ({ id: a.id, userId: a.user_id, key: a.key, title: a.title, unlockedAt: a.unlocked_at }))
    : [];
  const activities = user
    ? db.all("SELECT * FROM activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 300", [uid])
      .map((a) => ({ id: a.id, userId: a.user_id, type: a.type, meta: parse(a.meta, {}), createdAt: a.created_at }))
    : [];
  const cookAlongs = db.all("SELECT * FROM cook_alongs").map((c) => ({
    id: c.id, userId: c.user_id, targetType: c.target_type, targetId: c.target_id, authorId: c.author_id, createdAt: c.created_at
  }));
  return { users, recipes, posts, checkins, interactions, interactionCounts, cookCounts, comments, notifications, achievements, activities, cookAlongs, serverTime: now() };
}

/* ---------- 路由 ---------- */
async function handleApi(req, res, pathname, query) {
  const user = authUser(req);

  if (pathname === "/api/health") return send(res, 200, { ok: true, service: "baijia-xiaozao", time: now() });
  if (pathname === "/api/weather") return send(res, 200, await getWeather(query.get("city") || "武汉"));

  if (pathname === "/api/register" && req.method === "POST") {
    const b = await readBody(req);
    const username = String(b.username || "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return send(res, 400, { error: "账号需 3-20 位字母、数字或下划线" });
    if (String(b.password || "").length < 6) return send(res, 400, { error: "密码至少 6 位" });
    if (!String(b.nickname || "").trim()) return send(res, 400, { error: "请填写昵称" });
    if (db.one("SELECT id FROM users WHERE username = ?", [username])) return send(res, 409, { error: "这个账号已经被占用了" });
    const salt = newSalt();
    const id = uid("u-");
    db.run("INSERT INTO users (id,username,pass_hash,salt,nickname,city,taste,avoid,gear,bio,demo,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, username, hashPassword(b.password, salt), salt, String(b.nickname).slice(0, 12), String(b.city || "武汉"), "标准", "", "", "", 0, now()]);
    const u = db.one("SELECT * FROM users WHERE id = ?", [id]);
    onlineSeen.set(id, now());
    return send(res, 200, { token: createSession(id), user: publicUser(u) });
  }

  if (pathname === "/api/login" && req.method === "POST") {
    const b = await readBody(req);
    const u = db.one("SELECT * FROM users WHERE username = ?", [String(b.username || "").trim().toLowerCase()]);
    if (!u) return send(res, 401, { error: "账号不存在" });
    if (hashPassword(b.password, u.salt) !== u.pass_hash) return send(res, 401, { error: "密码不对" });
    onlineSeen.set(u.id, now());
    return send(res, 200, { token: createSession(u.id), user: publicUser(u) });
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    const t = tokenOf(req);
    if (t) db.run("DELETE FROM sessions WHERE token = ?", [t]);
    return send(res, 200, { ok: true });
  }

  if (pathname === "/api/me") {
    if (!user) return send(res, 401, { error: "未登录" });
    if (req.method === "GET") return send(res, 200, { user: publicUser(user) });
    if (req.method === "PATCH") {
      const b = await readBody(req);
      const fields = { nickname: b.nickname, city: b.city, taste: b.taste, avoid: b.avoid, gear: b.gear, bio: b.bio, avatar: b.avatar };
      ["privacyLikes", "privacyFavs"].forEach((k) => {
        if (b[k] === undefined) return;
        const v = String(b[k]);
        if (["public", "friends", "private"].indexOf(v) < 0) return;
        fields[k] = v;
      });
      const sets = [], vals = [];
      const colMap = { privacyLikes: "privacy_likes", privacyFavs: "privacy_favs" };
      Object.keys(fields).forEach((k) => {
        if (fields[k] === undefined) return;
        const v = String(fields[k]);
        sets.push((colMap[k] || k) + " = ?");
        // 头像是压缩后的 data URI，不能按普通字段截断
        vals.push(k === "avatar" ? v.slice(0, 300000) : v.slice(0, 80));
      });
      if (sets.length) { vals.push(user.id); db.run("UPDATE users SET " + sets.join(",") + " WHERE id = ?", vals); }
      return send(res, 200, { user: publicUser(db.one("SELECT * FROM users WHERE id = ?", [user.id])) });
    }
  }

  /* 局域网地址：登录前也要能查看，方便手机填写服务器地址 */
  if (pathname === "/api/server-info") {
    const nets = os.networkInterfaces();
    const ips = [];
    Object.keys(nets).forEach((k) => nets[k].forEach((n) => {
      if (n.family === "IPv4" && !n.internal) ips.push(n.address);
    }));
    let online = 0;
    onlineSeen.forEach((t) => { if (now() - t < 5 * 60000) online++; });
    return send(res, 200, { port: PORT, ips, urls: ips.map((ip) => "http://" + ip + ":" + PORT), online });
  }

  /* 反馈意见：登录与否都能提交，方便反馈登录/联网问题 */
  if (pathname === "/api/feedback" && req.method === "POST") {
    const b = await readBody(req);
    const text = String(b.text || "").trim();
    if (text.length < 2) return send(res, 400, { error: "请至少写两个字，方便我们定位问题" });
    const kinds = ["问题", "建议", "表扬", "其他"];
    const kind = kinds.indexOf(b.kind) >= 0 ? b.kind : "建议";
    const id = uid("f-");
    db.run("INSERT INTO feedback (id,user_id,kind,text,contact,page,status,created_at) VALUES (?,?,?,?,?,?,?,?)",
      [id, user ? user.id : "", kind, text.slice(0, 1000), String(b.contact || "").slice(0, 100), String(b.page || "").slice(0, 120), "new", now()]);
    return send(res, 200, { ok: true, id });
  }

  if (pathname === "/api/feedback" && req.method === "GET") {
    if (!user) return send(res, 401, { error: "未登录" });
    const rows = db.all("SELECT * FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [user.id])
      .map((f) => ({ id: f.id, kind: f.kind, text: f.text, contact: f.contact, page: f.page, status: f.status, createdAt: f.created_at }));
    return send(res, 200, { ok: true, list: rows });
  }

  /* 公开数据：未登录也能逛社区、看教程（不含任何人的打卡/消息） */
  if (pathname === "/api/bootstrap" && req.method === "GET") return send(res, 200, bootstrap(user));

  if (!user) return send(res, 401, { error: "未登录" });

  /* --- AI 模型：状态 / 我的配置 / 代理调用 --- */
  if (pathname === "/api/ai/config" && req.method === "GET") {
    const server = ai.serverConfig();
    return send(res, 200, {
      ok: true,
      server: { configured: server.configured, base: server.base, model: server.model, textModel: server.textModel },
      mine: {
        base: user.ai_base || "",
        model: user.ai_model || "",
        hasKey: !!ai.decrypt(user.ai_key_enc)
      }
    });
  }

  if (pathname === "/api/me/ai" && req.method === "PATCH") {
    const b = await readBody(req);
    const sets = [];
    const vals = [];
    if (b.base !== undefined) {
      const base = String(b.base || "").trim().replace(/\/+$/, "");
      if (base && !/^https?:\/\//i.test(base)) return send(res, 400, { error: "模型地址必须是 http(s) 开头" });
      sets.push("ai_base = ?");
      vals.push(base.slice(0, 300));
    }
    if (b.model !== undefined) {
      sets.push("ai_model = ?");
      vals.push(String(b.model || "").trim().slice(0, 120));
    }
    if (b.clear) {
      sets.push("ai_key_enc = ?");
      vals.push("");
    } else if (b.apiKey) {
      const key = String(b.apiKey).trim();
      if (key.length < 8) return send(res, 400, { error: "API Key 看起来太短了" });
      sets.push("ai_key_enc = ?");
      vals.push(ai.encrypt(key));
    }
    if (sets.length) {
      vals.push(user.id);
      db.run("UPDATE users SET " + sets.join(",") + " WHERE id = ?", vals);
    }
    const fresh = db.one("SELECT * FROM users WHERE id = ?", [user.id]);
    return send(res, 200, {
      ok: true,
      user: publicUser(fresh),
      mine: {
        base: fresh.ai_base || "",
        model: fresh.ai_model || "",
        hasKey: !!ai.decrypt(fresh.ai_key_enc)
      }
    });
  }

  if (pathname === "/api/ai/chat" && req.method === "POST") {
    if (!aiAllowed(user.id)) return send(res, 429, { error: "今天问得有点多，休息一会儿再试", code: "AI_RATE" });
    const b = await readBody(req);
    const messages = Array.isArray(b.messages) ? b.messages.slice(0, 20) : [];
    if (!messages.length) return send(res, 400, { error: "缺少 messages" });
    const clean = [];
    for (const m of messages) {
      if (!m || !m.role || m.content === undefined) continue;
      const role = ["system", "user", "assistant"].indexOf(m.role) >= 0 ? m.role : "user";
      const content = typeof m.content === "string" ? m.content.slice(0, 12000) : m.content;
      if (typeof content !== "string" && !Array.isArray(content)) continue;
      clean.push({ role, content });
    }
    if (!clean.length) return send(res, 400, { error: "messages 格式不对" });
    const cfg = ai.resolve(user);
    if (!cfg.apiKey) {
      return send(res, 400, {
        error: "还没有配置模型密钥。可以到「我的 → AI 模型」填自己的 Key，或让站长配置默认模型。",
        code: "AI_NOT_CONFIGURED"
      });
    }
    const hasImage = clean.some((m) => Array.isArray(m.content) && m.content.some((c) => c && c.type === "image_url"));
    const isText = b.task === "text" || !hasImage;
    const model = cfg.source === "user" && b.model
      ? String(b.model).slice(0, 120)
      : isText ? cfg.textModel : cfg.model;
    try {
      const r = await ai.chat({
        base: cfg.base,
        apiKey: cfg.apiKey,
        model: model,
        messages: clean,
        temperature: b.temperature,
        maxTokens: b.max_tokens,
        timeout: isText ? 60000 : 90000
      });
      return send(res, 200, { ok: true, content: r.content, model: r.model, usage: r.usage, source: cfg.source });
    } catch (e) {
      return send(res, e.status || 502, { error: e.message || "模型调用失败", code: e.code || "AI_ERROR" });
    }
  }

  if (pathname === "/api/today" && req.method === "GET") return send(res, 200, await buildToday(user));
  if (pathname === "/api/report" && req.method === "GET") return send(res, 200, monthlyReport(user, query.get("month")));

  /* --- 菜谱 --- */
  if (pathname === "/api/recipes" && req.method === "POST") {
    const b = await readBody(req);
    const id = b.id || uid("r-");
    db.run("INSERT INTO recipes (id,author_id,type,title,intro,cover,minutes,difficulty,tags,ingredients,steps,tips,fire,pitfalls,video_id,draft,source,cuisine,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, user.id, b.type || "image", String(b.title || "未命名").slice(0, 40), b.intro || "", b.cover || "",
        Number(b.minutes) || 30, b.difficulty || "简单", JSON.stringify(b.tags || []), JSON.stringify(b.ingredients || []),
        JSON.stringify(b.steps || []), b.tips || "", b.fire || "", b.pitfalls || "", b.videoId || "",
        b.draft ? 1 : 0, b.source || "", b.cuisine || "家常菜", Number(b.createdAt) || now(), now()]);
    return send(res, 200, { id });
  }

  const rm = /^\/api\/recipes\/([^/]+)$/.exec(pathname);
  if (rm) {
    const id = decodeURIComponent(rm[1]);
    const r = db.one("SELECT * FROM recipes WHERE id = ?", [id]);
    if (!r) return send(res, 404, { error: "菜谱不存在" });
    if (r.author_id !== user.id) return send(res, 403, { error: "只能修改自己的内容" });
    if (req.method === "PATCH") {
      const b = await readBody(req);
      db.run("UPDATE recipes SET title=?,intro=?,cover=?,minutes=?,difficulty=?,tags=?,ingredients=?,steps=?,tips=?,fire=?,pitfalls=?,draft=?,type=?,cuisine=?,updated_at=? WHERE id=?",
        [b.title || r.title, b.intro || "", b.cover || "", Number(b.minutes) || 30, b.difficulty || "简单",
          JSON.stringify(b.tags || []), JSON.stringify(b.ingredients || []), JSON.stringify(b.steps || []),
          b.tips || "", b.fire || "", b.pitfalls || "", b.draft ? 1 : 0, b.type || r.type, b.cuisine || r.cuisine || "家常菜", now(), id]);
      return send(res, 200, { ok: true });
    }
    if (req.method === "DELETE") {
      db.run("DELETE FROM recipes WHERE id = ?", [id]);
      db.run("DELETE FROM comments WHERE target_id = ?", [id]);
      db.run("DELETE FROM interactions WHERE target_id = ?", [id]);
      db.run("DELETE FROM cook_alongs WHERE target_id = ?", [id]);
      return send(res, 200, { ok: true });
    }
  }

  /* --- 动态 --- */
  if (pathname === "/api/posts" && req.method === "POST") {
    const b = await readBody(req);
    const id = b.id || uid("p-");
    db.run("INSERT INTO posts (id,author_id,dish,text,tags,foods,images,cuisine,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      [id, user.id, String(b.dish || "小灶日常").slice(0, 30), b.text || "", JSON.stringify(b.tags || []),
        JSON.stringify(b.foods || []), JSON.stringify(b.images || []), b.cuisine || "家常菜", Number(b.createdAt) || now()]);
    return send(res, 200, { id });
  }

  const pm = /^\/api\/posts\/([^/]+)$/.exec(pathname);
  if (pm && req.method === "DELETE") {
    const id = decodeURIComponent(pm[1]);
    const p = db.one("SELECT author_id FROM posts WHERE id = ?", [id]);
    if (!p) return send(res, 404, { error: "不存在" });
    if (p.author_id !== user.id) return send(res, 403, { error: "只能删除自己的内容" });
    db.run("DELETE FROM posts WHERE id = ?", [id]);
    db.run("DELETE FROM comments WHERE target_id = ?", [id]);
    db.run("DELETE FROM interactions WHERE target_id = ?", [id]);
    return send(res, 200, { ok: true });
  }

  /* --- 打卡 --- */
  if (pathname === "/api/checkins" && req.method === "POST") {
    const b = await readBody(req);
    if (!String(b.dish || "").trim()) return send(res, 400, { error: "先填菜名" });
    if (!b.image) return send(res, 400, { error: "请先拍一张成品照" });
    const id = b.id || uid("ck-");
    db.run("INSERT INTO checkins (id,user_id,recipe_id,dish,note,image,tags,created_at) VALUES (?,?,?,?,?,?,?,?)",
      [id, user.id, b.recipeId || "", String(b.dish).slice(0, 30), String(b.note || "").slice(0, 200), b.image,
        JSON.stringify(b.tags || []), now()]);
    db.run("INSERT INTO activities (id,user_id,type,meta,created_at) VALUES (?,?,?,?,?)",
      [uid("a-"), user.id, "cook", JSON.stringify({ dish: b.dish, recipeId: b.recipeId || "" }), now()]);
    if (b.recipeId) {
      const r = db.one("SELECT author_id,title FROM recipes WHERE id = ?", [b.recipeId]);
      if (r && r.author_id !== user.id) notify(r.author_id, "cook", user.nickname + " 照着你的《" + r.title + "》做了一次", "recipe", b.recipeId);
    }
    return send(res, 200, { id });
  }

  if (pathname === "/api/checkins" && req.method === "GET") {
    const rows = db.all("SELECT * FROM checkins WHERE user_id = ? ORDER BY created_at DESC LIMIT 200", [user.id]).map(mapCheckin);
    return send(res, 200, { checkins: rows });
  }

  const cm = /^\/api\/checkins\/([^/]+)$/.exec(pathname);
  if (cm && req.method === "DELETE") {
    const id = decodeURIComponent(cm[1]);
    const c = db.one("SELECT user_id FROM checkins WHERE id = ?", [id]);
    if (!c) return send(res, 404, { error: "不存在" });
    if (c.user_id !== user.id) return send(res, 403, { error: "只能删除自己的打卡" });
    db.run("DELETE FROM checkins WHERE id = ?", [id]);
    return send(res, 200, { ok: true });
  }

  /* --- 互动 --- */
  if (pathname === "/api/interactions/toggle" && req.method === "POST") {
    const b = await readBody(req);
    const kind = b.kind, targetType = b.targetType, targetId = b.targetId;
    if (["like", "fav", "follow"].indexOf(kind) < 0) return send(res, 400, { error: "类型不支持" });
    const id = user.id + "|" + kind + "|" + targetId;
    const exists = db.one("SELECT id FROM interactions WHERE id = ?", [id]);
    if (exists) {
      db.run("DELETE FROM interactions WHERE id = ?", [id]);
      return send(res, 200, { on: false });
    }
    let author = b.targetAuthorId || "";
    let text = "";
    if (targetType === "recipe") {
      const r = db.one("SELECT author_id,title FROM recipes WHERE id = ?", [targetId]);
      if (r) author = r.author_id;
      text = user.nickname + (kind === "like" ? " 点赞了你的教程《" : " 收藏了你的教程《") + (r ? r.title : "") + "》";
    } else if (targetType === "post") {
      const p = db.one("SELECT author_id,dish FROM posts WHERE id = ?", [targetId]);
      if (p) author = p.author_id;
      text = user.nickname + (kind === "like" ? " 点赞了你的动态《" : " 收藏了你的动态《") + (p ? p.dish : "") + "》";
    } else if (targetType === "user") {
      author = targetId;
      text = user.nickname + " 关注了你";
    }
    db.run("INSERT INTO interactions (id,user_id,target_type,target_id,target_author_id,kind,created_at) VALUES (?,?,?,?,?,?,?)",
      [id, user.id, targetType, targetId, author, kind, now()]);
    if (author && author !== user.id) notify(author, kind === "follow" ? "follow" : kind, text, targetType, targetId);
    return send(res, 200, { on: true });
  }

  /* --- 评论 --- */
  if (pathname === "/api/comments" && req.method === "POST") {
    const b = await readBody(req);
    if (!String(b.text || "").trim()) return send(res, 400, { error: "评论不能为空" });
    if (String(b.text).length > 120) return send(res, 400, { error: "评论最多 120 字" });
    const id = b.id || uid("c-");
    db.run("INSERT INTO comments (id,target_id,user_id,parent_id,text,created_at) VALUES (?,?,?,?,?,?)",
      [id, b.targetId, user.id, b.parentId || "", String(b.text), now()]);
    let owner = "";
    const r = db.one("SELECT author_id,title FROM recipes WHERE id = ?", [b.targetId]);
    if (r) { owner = r.author_id; notify(owner, "comment", user.nickname + " 评论了你的教程《" + r.title + "》： " + b.text.slice(0, 30), "recipe", b.targetId); }
    else {
      const p = db.one("SELECT author_id,dish FROM posts WHERE id = ?", [b.targetId]);
      if (p) { owner = p.author_id; notify(owner, "comment", user.nickname + " 评论了你的动态《" + p.dish + "》： " + b.text.slice(0, 30), "post", b.targetId); }
    }
    return send(res, 200, { id: id });
  }

  const cmt = /^\/api\/comments\/([^/]+)$/.exec(pathname);
  if (cmt && req.method === "DELETE") {
    const id = decodeURIComponent(cmt[1]);
    const c = db.one("SELECT user_id FROM comments WHERE id = ?", [id]);
    if (!c) return send(res, 404, { error: "不存在" });
    if (c.user_id !== user.id) return send(res, 403, { error: "只能删除自己的评论" });
    db.run("DELETE FROM comments WHERE id = ?", [id]);
    return send(res, 200, { ok: true });
  }

  /* --- 通知 --- */
  if (pathname === "/api/notifications/read-all" && req.method === "POST") {
    db.run("UPDATE notifications SET read = 1 WHERE user_id = ?", [user.id]);
    return send(res, 200, { ok: true });
  }

  /* --- 照着做 --- */
  if (pathname === "/api/cook-along" && req.method === "POST") {
    const b = await readBody(req);
    const id = user.id + "|cook|" + b.targetId;
    const exists = db.one("SELECT id FROM cook_alongs WHERE id = ?", [id]);
    if (exists) {
      db.run("DELETE FROM cook_alongs WHERE id = ?", [id]);
      return send(res, 200, { on: false });
    }
    let author = "";
    let title = "";
    if (b.targetType === "recipe") {
      const r = db.one("SELECT author_id,title FROM recipes WHERE id = ?", [b.targetId]);
      if (r) { author = r.author_id; title = r.title; }
    } else {
      const p = db.one("SELECT author_id,dish FROM posts WHERE id = ?", [b.targetId]);
      if (p) { author = p.author_id; title = p.dish; }
    }
    db.run("INSERT INTO cook_alongs (id,user_id,target_type,target_id,author_id,created_at) VALUES (?,?,?,?,?,?)",
      [id, user.id, b.targetType || "recipe", b.targetId, author, now()]);
    if (author && author !== user.id) notify(author, "cook", user.nickname + " 收藏了你的做法《" + title + "》，准备照着做", b.targetType, b.targetId);
    return send(res, 200, { on: true });
  }

  /* --- 成就 --- */
  if (pathname === "/api/achievements" && req.method === "POST") {
    const b = await readBody(req);
    const id = user.id + "|" + b.key;
    if (!db.one("SELECT id FROM achievements WHERE id = ?", [id])) {
      db.run("INSERT INTO achievements (id,user_id,key,title,unlocked_at) VALUES (?,?,?,?,?)",
        [id, user.id, String(b.key), String(b.title || b.key), now()]);
    }
    return send(res, 200, { ok: true });
  }

  /* --- 活动 --- */
  if (pathname === "/api/activities" && req.method === "POST") {
    const b = await readBody(req);
    db.run("INSERT INTO activities (id,user_id,type,meta,created_at) VALUES (?,?,?,?,?)",
      [uid("a-"), user.id, b.type || "cook", JSON.stringify(b.meta || {}), now()]);
    return send(res, 200, { ok: true });
  }

  /* 清空浏览历史（只删 view 类型，不影响打卡/发布/称号流水） */
  if (pathname === "/api/activities" && req.method === "DELETE") {
    const type = query.get("type") || "view";
    db.run("DELETE FROM activities WHERE user_id = ? AND type = ?", [user.id, type]);
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: "接口不存在" });
}

/* ---------- 静态文件 ---------- */
function serveStatic(req, res, pathname) {
  let p = decodeURIComponent(pathname);
  if (p === "/") p = "/index.html";
  const file = path.normalize(path.join(STATIC_DIR, p));
  if (!file.startsWith(path.normalize(STATIC_DIR))) return send(res, 403, "Forbidden");
  fs.readFile(file, (err, data) => {
    if (err) {
      fs.readFile(path.join(STATIC_DIR, "404.html"), (e2, d2) => {
        if (e2) return send(res, 404, "Not Found");
        send(res, 404, d2, { "Content-Type": "text/html; charset=utf-8" });
      });
      return;
    }
    const ext = path.extname(file).toLowerCase();
    /* 页面、脚本、样式、Service Worker 每次都回源，避免旧版本被缓存后 Tab 数量、返回按钮对不上 */
    const noStore = [".html", ".js", ".css", ".json", ".webmanifest"].indexOf(ext) >= 0;
    send(res, 200, data, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": noStore ? "no-store" : "public, max-age=3600"
    });
  });
}

/* ---------- 启动 ---------- */
async function start(opts) {
  opts = opts || {};
  if (opts.dbPath) process.env.BJ_DB_PATH = opts.dbPath;
  await db.open();
  seedIfEmpty();
  const port = opts.port || PORT;
  const host = opts.host || HOST;

  const server = http.createServer((req, res) => {
    const u = urlmod.parse(req.url, true);
    const pathname = u.pathname || "/";
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (pathname.startsWith("/api/")) {
      handleApi(req, res, pathname, new URLSearchParams(u.query || {})).catch((e) => {
        console.error("[api]", pathname, e);
        send(res, 500, { error: e.message || "服务器错误" });
      });
      return;
    }
    serveStatic(req, res, pathname);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });

  const nets = os.networkInterfaces();
  const ips = [];
  Object.keys(nets).forEach((k) => nets[k].forEach((n) => {
    if (n.family === "IPv4" && !n.internal) ips.push(n.address);
  }));
  console.log("百家小灶服务已启动: http://127.0.0.1:" + port);
  ips.forEach((ip) => console.log("  局域网: http://" + ip + ":" + port));
  console.log("  数据库: " + db.DB_PATH);
  return { server, port, ips };
}

module.exports = { start };

if (require.main === module) {
  start().catch((e) => { console.error(e); process.exit(1); });
}
