/* 百家小灶 · 端侧本地 SQLite 数据库（sql.js WASM）
 * - Electron：通过 preload 桥接写入用户数据目录的 baijia-local.db 文件
 * - Android / Web：数据库文件字节持久化到 IndexedDB
 * - 表：local_recipes / local_checkins / local_posts / sync_outbox / local_settings（≥3 张）
 * - 云端 SQLite 仍是多端同步事实源；本库负责离线缓存、离线读写与待同步队列
 */
(function () {
  "use strict";

  var SQL = null;
  var db = null;
  var initPromise = null;
  var persistTimer = null;
  var ready = false;
  var lastError = "";
  var flushing = false;

  var IDB_NAME = "baijia_local_store";
  var IDB_STORE = "kv";
  var IDB_KEY = "sqlite_bytes";

  var SCHEMA = [
    "CREATE TABLE IF NOT EXISTS local_recipes (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL, dirty INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS local_checkins (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL, dirty INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS local_posts (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL, dirty INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS sync_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, method TEXT NOT NULL, path TEXT NOT NULL, body TEXT, entity TEXT, entity_id TEXT, created_at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS local_settings (key TEXT PRIMARY KEY, value TEXT)"
  ];

  function bridge() {
    return (typeof window !== "undefined" && window.BJLocalBridge) ? window.BJLocalBridge : null;
  }

  function bytesToB64(u8) {
    var s = "";
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s);
  }

  function b64ToBytes(b64) {
    var bin = atob(String(b64 || ""));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error("当前环境不支持 IndexedDB"));
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains(IDB_STORE)) d.createObjectStore(IDB_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("IndexedDB 打开失败")); };
    });
  }

  function idbGet() {
    return idbOpen().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction(IDB_STORE, "readonly");
        var req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function idbPut(u8) {
    return idbOpen().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(u8, IDB_KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function readBytes() {
    var b = bridge();
    if (b && b.read) {
      return Promise.resolve(b.read()).then(function (b64) {
        return b64 ? b64ToBytes(b64) : null;
      });
    }
    return idbGet().then(function (v) {
      if (!v) return null;
      if (v instanceof Uint8Array) return v;
      if (v instanceof ArrayBuffer) return new Uint8Array(v);
      return null;
    });
  }

  function writeBytes(u8) {
    var b = bridge();
    if (b && b.write) return Promise.resolve(b.write(bytesToB64(u8)));
    return idbPut(u8);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.initSqlJs) return resolve();
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("本地数据库引擎加载失败")); };
      document.head.appendChild(s);
    });
  }

  function schedulePersist(delay) {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      persistTimer = null;
      persistNow().catch(function () {});
    }, typeof delay === "number" ? delay : 140);
  }

  function persistNow() {
    if (!ready || !db) return Promise.resolve(false);
    var bytes;
    try { bytes = db.export(); } catch (e) { lastError = e.message || String(e); return Promise.resolve(false); }
    return writeBytes(bytes).catch(function (e) {
      lastError = e.message || String(e);
      return false;
    });
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = loadScript("assets/vendor/sql.js/sql-wasm.js")
      .then(function () {
        if (!window.initSqlJs) throw new Error("本地数据库引擎不可用");
        return window.initSqlJs({
          locateFile: function (f) { return "assets/vendor/sql.js/" + f; }
        });
      })
      .then(function (SQLJS) {
        SQL = SQLJS;
        return readBytes();
      })
      .then(function (bytes) {
        db = (bytes && bytes.length) ? new SQL.Database(bytes) : new SQL.Database();
        SCHEMA.forEach(function (s) { db.run(s); });
        ready = true;
        lastError = "";
        schedulePersist(80);
        return true;
      })
      .catch(function (e) {
        lastError = e.message || String(e);
        ready = false;
        return false;
      });
    return initPromise;
  }

  function rows(sql, params) {
    if (!ready || !db) return [];
    var stmt = db.prepare(sql);
    try {
      if (params && params.length) stmt.bind(params);
      var out = [];
      while (stmt.step()) out.push(stmt.getAsObject());
      return out;
    } finally {
      stmt.free();
    }
  }

  function run(sql, params) {
    if (!ready || !db) return false;
    db.run(sql, params || []);
    return true;
  }

  function getSetting(key) {
    var r = rows("SELECT value FROM local_settings WHERE key = ?", [key]);
    return r.length ? r[0].value : null;
  }

  function setSetting(key, value) {
    if (!ready) return false;
    run("INSERT OR REPLACE INTO local_settings(key,value) VALUES (?,?)", [key, String(value)]);
    schedulePersist();
    return true;
  }

  function mutateSnapshot(fn) {
    if (!ready) return;
    var raw = getSetting("last_bootstrap");
    var snap = null;
    try { snap = raw ? JSON.parse(raw) : null; } catch (e) { snap = null; }
    if (!snap) snap = { recipes: [], checkins: [], posts: [] };
    fn(snap);
    setSetting("last_bootstrap", JSON.stringify(snap));
  }

  function cacheBootstrap(data) {
    return init().then(function (ok) {
      if (!ok || !data) return false;
      try {
        db.run("BEGIN");
        db.run("DELETE FROM local_recipes");
        db.run("DELETE FROM local_checkins");
        db.run("DELETE FROM local_posts");
        (data.recipes || []).forEach(function (r) {
          if (!r || !r.id) return;
          db.run("INSERT OR REPLACE INTO local_recipes(id,data,updated_at,dirty) VALUES (?,?,?,0)",
            [r.id, JSON.stringify(r), r.createdAt || Date.now()]);
        });
        (data.checkins || []).forEach(function (c) {
          if (!c || !c.id) return;
          db.run("INSERT OR REPLACE INTO local_checkins(id,data,updated_at,dirty) VALUES (?,?,?,0)",
            [c.id, JSON.stringify(c), c.createdAt || Date.now()]);
        });
        (data.posts || []).forEach(function (p) {
          if (!p || !p.id) return;
          db.run("INSERT OR REPLACE INTO local_posts(id,data,updated_at,dirty) VALUES (?,?,?,0)",
            [p.id, JSON.stringify(p), p.createdAt || Date.now()]);
        });
        db.run("INSERT OR REPLACE INTO local_settings(key,value) VALUES ('last_bootstrap', ?)", [JSON.stringify(data)]);
        db.run("INSERT OR REPLACE INTO local_settings(key,value) VALUES ('last_sync_at', ?)", [String(Date.now())]);
        db.run("COMMIT");
        schedulePersist(120);
        return true;
      } catch (e) {
        try { db.run("ROLLBACK"); } catch (_) {}
        lastError = e.message || String(e);
        return false;
      }
    });
  }

  function getCachedBootstrap() {
    return init().then(function (ok) {
      if (!ok) return null;
      var raw = getSetting("last_bootstrap");
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (e) { return null; }
    });
  }

  function upsertLocal(table, item) {
    var t = table === "recipes" ? "local_recipes" : table === "checkins" ? "local_checkins" : table === "posts" ? "local_posts" : "";
    if (!t || !item || !item.id) return Promise.resolve(false);
    return init().then(function (ok) {
      if (!ok) return false;
      run("INSERT OR REPLACE INTO " + t + "(id,data,updated_at,dirty) VALUES (?,?,?,1)",
        [item.id, JSON.stringify(item), item.createdAt || Date.now()]);
      schedulePersist();
      return true;
    });
  }

  function deleteLocal(table, id) {
    var t = table === "recipes" ? "local_recipes" : table === "checkins" ? "local_checkins" : table === "posts" ? "local_posts" : "";
    if (!t || !id) return Promise.resolve(false);
    return init().then(function (ok) {
      if (!ok) return false;
      run("DELETE FROM " + t + " WHERE id = ?", [id]);
      schedulePersist();
      return true;
    });
  }

  function upsertCheckin(c) {
    return upsertLocal("checkins", c).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.checkins = snap.checkins || [];
        var i = snap.checkins.findIndex(function (x) { return x.id === c.id; });
        if (i >= 0) snap.checkins[i] = c; else snap.checkins.unshift(c);
      });
      return ok;
    });
  }

  function deleteCheckin(id) {
    return deleteLocal("checkins", id).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.checkins = (snap.checkins || []).filter(function (x) { return x.id !== id; });
      });
      return ok;
    });
  }

  function upsertRecipe(r) {
    return upsertLocal("recipes", r).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.recipes = snap.recipes || [];
        var i = snap.recipes.findIndex(function (x) { return x.id === r.id; });
        if (i >= 0) snap.recipes[i] = r; else snap.recipes.unshift(r);
      });
      return ok;
    });
  }

  function deleteRecipe(id) {
    return deleteLocal("recipes", id).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.recipes = (snap.recipes || []).filter(function (x) { return x.id !== id; });
      });
      return ok;
    });
  }

  function upsertPost(p) {
    return upsertLocal("posts", p).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.posts = snap.posts || [];
        var i = snap.posts.findIndex(function (x) { return x.id === p.id; });
        if (i >= 0) snap.posts[i] = p; else snap.posts.unshift(p);
      });
      return ok;
    });
  }

  function deletePost(id) {
    return deleteLocal("posts", id).then(function (ok) {
      if (ok) mutateSnapshot(function (snap) {
        snap.posts = (snap.posts || []).filter(function (x) { return x.id !== id; });
      });
      return ok;
    });
  }

  function queue(method, path, body, entity, entityId) {
    return init().then(function (ok) {
      if (!ok) return 0;
      run("INSERT INTO sync_outbox(method,path,body,entity,entity_id,created_at) VALUES (?,?,?,?,?,?)",
        [String(method || "POST").toUpperCase(), String(path || ""), body === undefined ? null : JSON.stringify(body),
          entity || "", entityId || "", Date.now()]);
      var idRows = rows("SELECT last_insert_rowid() AS id");
      schedulePersist(80);
      return idRows.length ? idRows[0].id : 1;
    });
  }

  function updateQueued(entity, entityId, body) {
    return init().then(function (ok) {
      if (!ok) return false;
      run("UPDATE sync_outbox SET body = ? WHERE entity = ? AND entity_id = ? AND method IN ('POST','PATCH')",
        [JSON.stringify(body), entity || "", entityId || ""]);
      schedulePersist(80);
      return true;
    });
  }

  function cancelQueued(entity, entityId) {
    return init().then(function (ok) {
      if (!ok) return false;
      run("DELETE FROM sync_outbox WHERE entity = ? AND entity_id = ?", [entity || "", entityId || ""]);
      schedulePersist(80);
      return true;
    });
  }

  function pendingCount() {
    if (!ready) return Promise.resolve(0);
    var r = rows("SELECT count(*) AS n FROM sync_outbox");
    return Promise.resolve(r.length ? r[0].n : 0);
  }

  function listLocal(table, limit) {
    var t = table === "recipes" ? "local_recipes" : table === "checkins" ? "local_checkins" : table === "posts" ? "local_posts" : "";
    if (!t) return Promise.resolve([]);
    return init().then(function (ok) {
      if (!ok) return [];
      var sql = "SELECT id, data, updated_at, dirty FROM " + t + " ORDER BY updated_at DESC";
      if (limit) sql += " LIMIT " + parseInt(limit, 10);
      return rows(sql).map(function (r) {
        var obj = {};
        try { obj = JSON.parse(r.data); } catch (e) { obj = { id: r.id }; }
        obj._local = { updatedAt: r.updated_at, dirty: !!r.dirty };
        return obj;
      });
    });
  }

  function stats() {
    return init().then(function (ok) {
      if (!ok) return { ok: false, tables: 0, recipes: 0, checkins: 0, posts: 0, pending: 0, lastSyncAt: 0, error: lastError || "本地数据库不可用" };
      var tables = rows("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('local_recipes','local_checkins','local_posts','sync_outbox','local_settings')");
      return {
        ok: true,
        tables: tables.length ? tables[0].n : 0,
        recipes: (rows("SELECT count(*) AS n FROM local_recipes")[0] || {}).n || 0,
        checkins: (rows("SELECT count(*) AS n FROM local_checkins")[0] || {}).n || 0,
        posts: (rows("SELECT count(*) AS n FROM local_posts")[0] || {}).n || 0,
        pending: (rows("SELECT count(*) AS n FROM sync_outbox")[0] || {}).n || 0,
        lastSyncAt: Number(getSetting("last_sync_at") || 0),
        error: lastError || ""
      };
    });
  }

  function clearUserData() {
    return init().then(function (ok) {
      if (!ok) return false;
      try {
        run("DELETE FROM local_recipes");
        run("DELETE FROM local_checkins");
        run("DELETE FROM local_posts");
        run("DELETE FROM sync_outbox");
        run("DELETE FROM local_settings WHERE key IN ('last_bootstrap','last_sync_at')");
        schedulePersist(60);
        return true;
      } catch (e) {
        lastError = e.message || String(e);
        return false;
      }
    });
  }

  /* 顺序处理待同步队列：成功删除；4xx 丢弃避免卡死；网络错误保留等待重试 */
  function flush() {
    if (flushing) return Promise.resolve({ processed: 0, remaining: -1, busy: true });
    flushing = true;
    return init().then(function (ok) {
      if (!ok) { flushing = false; return { processed: 0, remaining: 0, error: lastError }; }
      var items = rows("SELECT id, method, path, body FROM sync_outbox ORDER BY id ASC");
      if (!items.length) { flushing = false; return { processed: 0, remaining: 0 }; }
      var processed = 0;
      function step(i) {
        if (i >= items.length) return Promise.resolve();
        var it = items[i];
        var body = null;
        try { body = it.body ? JSON.parse(it.body) : undefined; } catch (e) { body = undefined; }
        return API.request(it.path, { method: it.method, body: body, timeout: 20000 }).then(function () {
          run("DELETE FROM sync_outbox WHERE id = ?", [it.id]);
          processed++;
          return step(i + 1);
        }).catch(function (e) {
          if (e && e.status && e.status >= 400 && e.status < 500) {
            run("DELETE FROM sync_outbox WHERE id = ?", [it.id]);
            processed++;
            return step(i + 1);
          }
          return Promise.reject(e);
        });
      }
      return step(0).then(function () {
        schedulePersist(60);
        return pendingCount().then(function (n) {
          flushing = false;
          return { processed: processed, remaining: n };
        });
      }).catch(function (e) {
        schedulePersist(60);
        return pendingCount().then(function (n) {
          flushing = false;
          return { processed: processed, remaining: n, error: e.message || "同步失败" };
        });
      });
    });
  }

  window.LocalDB = {
    init: init,
    isReady: function () { return ready; },
    error: function () { return lastError; },
    cacheBootstrap: cacheBootstrap,
    getCachedBootstrap: getCachedBootstrap,
    getSetting: function (k) { return init().then(function () { return getSetting(k); }); },
    setSetting: function (k, v) { return init().then(function (ok) { return ok ? setSetting(k, v) : false; }); },
    upsertCheckin: upsertCheckin,
    deleteCheckin: deleteCheckin,
    upsertRecipe: upsertRecipe,
    deleteRecipe: deleteRecipe,
    upsertPost: upsertPost,
    deletePost: deletePost,
    queue: queue,
    updateQueued: updateQueued,
    cancelQueued: cancelQueued,
    pendingCount: pendingCount,
    listLocal: listLocal,
    stats: stats,
    clearUserData: clearUserData,
    flush: flush,
    persist: persistNow
  };
})();
