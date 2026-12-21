/* 百家小灶 · SQLite 数据层（sql.js，无原生依赖） */
"use strict";

const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");

const DB_PATH = process.env.BJ_DB_PATH || path.join(__dirname, "data", "app.db");
let db = null;
let dirty = false;
let timer = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  nickname TEXT NOT NULL,
  city TEXT DEFAULT '武汉',
  taste TEXT DEFAULT '标准',
  avoid TEXT DEFAULT '',
  gear TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  ai_base TEXT DEFAULT '',
  ai_model TEXT DEFAULT '',
  ai_key_enc TEXT DEFAULT '',
  privacy_likes TEXT DEFAULT 'friends',
  privacy_favs TEXT DEFAULT 'private',
  demo INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  type TEXT DEFAULT 'image',
  title TEXT NOT NULL,
  intro TEXT DEFAULT '',
  cover TEXT DEFAULT '',
  minutes INTEGER DEFAULT 30,
  difficulty TEXT DEFAULT '简单',
  tags TEXT DEFAULT '[]',
  ingredients TEXT DEFAULT '[]',
  steps TEXT DEFAULT '[]',
  tips TEXT DEFAULT '',
  fire TEXT DEFAULT '',
  pitfalls TEXT DEFAULT '',
  video_id TEXT DEFAULT '',
  draft INTEGER DEFAULT 0,
  source TEXT DEFAULT '',
  cuisine TEXT DEFAULT '家常菜',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS checkins (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  recipe_id TEXT DEFAULT '',
  dish TEXT NOT NULL,
  note TEXT DEFAULT '',
  image TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  dish TEXT NOT NULL,
  text TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  foods TEXT DEFAULT '[]',
  images TEXT DEFAULT '[]',
  cuisine TEXT DEFAULT '家常菜',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_author_id TEXT DEFAULT '',
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  parent_id TEXT DEFAULT '',
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  target_type TEXT DEFAULT '',
  target_id TEXT DEFAULT '',
  read INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cook_alongs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  author_id TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  title TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  meta TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT DEFAULT '',
  kind TEXT DEFAULT '建议',
  text TEXT NOT NULL,
  contact TEXT DEFAULT '',
  page TEXT DEFAULT '',
  status TEXT DEFAULT 'new',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_recipes_author ON recipes(author_id, created_at);
CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
CREATE INDEX IF NOT EXISTS idx_interactions_target ON interactions(target_id);
CREATE INDEX IF NOT EXISTS idx_cook_target ON cook_alongs(target_id);
CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activities_user ON activities(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at);
`;

function scheduleSave() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(flush, 400);
}

function flush() {
  if (!db || !dirty) return;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
  dirty = false;
  timer = null;
}

/* 定位 sql-wasm.wasm：
 * - 开发时在 server/node_modules/sql.js/dist
 * - 桌面端打包后在 app.asar 内的 node_modules，wasm 被解包到 app.asar.unpacked
 */
function sqlWasmDir() {
  const unpacked = (p) => p.replace(/([\\/])app\.asar([\\/])/, "$1app.asar.unpacked$2");
  const bases = [
    path.join(__dirname, "node_modules", "sql.js", "dist"),
    path.join(__dirname, "..", "node_modules", "sql.js", "dist")
  ];
  try { bases.push(path.join(path.dirname(require.resolve("sql.js")), "sql-wasm.wasm")); } catch (e) { /* ignore */ }
  for (let i = 0; i < bases.length; i++) {
    const dirs = [bases[i], unpacked(bases[i])];
    for (let j = 0; j < dirs.length; j++) {
      const file = dirs[j].endsWith(".wasm") ? dirs[j] : path.join(dirs[j], "sql-wasm.wasm");
      if (fs.existsSync(file)) return path.dirname(file);
    }
  }
  return path.join(__dirname, "node_modules", "sql.js", "dist");
}

/* 兼容旧数据库：补 cuisine 列并为已有种子内容回填菜系 */
function migrateCuisine() {
  function hasColumn(table, col) {
    return all("PRAGMA table_info(" + table + ")").some(function (c) { return c.name === col; });
  }
  if (!hasColumn("recipes", "cuisine")) db.run("ALTER TABLE recipes ADD COLUMN cuisine TEXT DEFAULT '家常菜'");
  if (!hasColumn("posts", "cuisine")) db.run("ALTER TABLE posts ADD COLUMN cuisine TEXT DEFAULT '家常菜'");

  const seedRecipes = {
    "r-tomato": "家常菜", "r-yam": "粤菜", "r-broccoli": "家常菜",
    "r-fishfail": "浙菜", "r-shrimp": "粤菜", "r-tea": "其他",
    "r-beef": "鲁菜", "r-cucumber": "家常菜"
  };
  Object.keys(seedRecipes).forEach(function (id) {
    db.run("UPDATE recipes SET cuisine = ? WHERE id = ? AND (cuisine IS NULL OR cuisine = '' OR cuisine = '家常菜')", [seedRecipes[id], id]);
  });

  const seedPosts = { "p-tomato": "家常菜", "p-soup": "粤菜", "p-fail": "浙菜", "p-cucumber": "家常菜" };
  Object.keys(seedPosts).forEach(function (id) {
    db.run("UPDATE posts SET cuisine = ? WHERE id = ? AND (cuisine IS NULL OR cuisine = '' OR cuisine = '家常菜')", [seedPosts[id], id]);
  });
}

/* 兼容旧数据库：补用户自定义模型配置列 */
function migrateAI() {
  function hasColumn(table, col) {
    return all("PRAGMA table_info(" + table + ")").some(function (c) { return c.name === col; });
  }
  if (!hasColumn("users", "ai_base")) db.run("ALTER TABLE users ADD COLUMN ai_base TEXT DEFAULT ''");
  if (!hasColumn("users", "ai_model")) db.run("ALTER TABLE users ADD COLUMN ai_model TEXT DEFAULT ''");
  if (!hasColumn("users", "ai_key_enc")) db.run("ALTER TABLE users ADD COLUMN ai_key_enc TEXT DEFAULT ''");
  if (!hasColumn("users", "privacy_likes")) db.run("ALTER TABLE users ADD COLUMN privacy_likes TEXT DEFAULT 'friends'");
  if (!hasColumn("users", "privacy_favs")) db.run("ALTER TABLE users ADD COLUMN privacy_favs TEXT DEFAULT 'private'");
}

async function open() {
  const wasmDir = sqlWasmDir();
  const SQL = await initSqlJs({
    locateFile: (f) => path.join(wasmDir, f)
  });
  let data = null;
  try {
    if (fs.existsSync(DB_PATH)) data = new Uint8Array(fs.readFileSync(DB_PATH));
  } catch (e) {
    data = null;
  }
  db = data ? new SQL.Database(data) : new SQL.Database();
  db.run(SCHEMA);
  migrateCuisine();
  migrateAI();
  scheduleSave();
  return db;
}

function all(sql, params) {
  const stmt = db.prepare(sql);
  if (params) stmt.bind(params);
  const out = [];
  while (stmt.step()) out.push(stmt.getAsObject());
  stmt.free();
  return out;
}

function one(sql, params) {
  const rows = all(sql, params);
  return rows[0] || null;
}

function run(sql, params) {
  db.run(sql, params || []);
  scheduleSave();
  return true;
}

function transaction(fn) {
  db.run("BEGIN");
  try {
    const r = fn();
    db.run("COMMIT");
    scheduleSave();
    return r;
  } catch (e) {
    db.run("ROLLBACK");
    throw e;
  }
}

process.on("exit", flush);
process.on("SIGINT", () => { flush(); process.exit(0); });
process.on("SIGTERM", () => { flush(); process.exit(0); });

module.exports = { open, all, one, run, transaction, flush, DB_PATH };
