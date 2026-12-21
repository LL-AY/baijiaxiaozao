/* ===== 百家小灶 · IndexedDB 基础层 =====
 * 只提供最小读写能力；业务语义放在 repo.js。
 * 所有方法返回 Promise，可平移到服务端实现。
 */
(function () {
  "use strict";

  var DB_NAME = "baijia_xiaozao";
  var DB_VERSION = 1;
  var STORES = {
    users: { keyPath: "id", indexes: { username: "username" } },
    recipes: { keyPath: "id", indexes: { authorId: "authorId", type: "type", createdAt: "createdAt", draft: "draft" } },
    videos: { keyPath: "id", indexes: {} },
    posts: { keyPath: "id", indexes: { authorId: "authorId", createdAt: "createdAt" } },
    interactions: { keyPath: "id", indexes: { userId: "userId", targetId: "targetId", kind: "kind" } },
    comments: { keyPath: "id", indexes: { targetId: "targetId", userId: "userId" } },
    notifications: { keyPath: "id", indexes: { userId: "userId", createdAt: "createdAt" } },
    achievements: { keyPath: "id", indexes: { userId: "userId" } },
    activities: { keyPath: "id", indexes: { userId: "userId", type: "type" } },
    meta: { keyPath: "key", indexes: {} }
  };

  var dbPromise = null;
  var memory = null; // 降级：浏览器禁用 IndexedDB 时使用内存

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error("no-indexeddb"));
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        Object.keys(STORES).forEach(function (name) {
          var def = STORES[name];
          var store;
          if (!db.objectStoreNames.contains(name)) {
            store = db.createObjectStore(name, { keyPath: def.keyPath });
          } else {
            store = e.target.transaction.objectStore(name);
          }
          Object.keys(def.indexes || {}).forEach(function (idx) {
            if (!store.indexNames.contains(idx)) store.createIndex(idx, def.indexes[idx], { unique: false });
          });
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function memStore(name) {
    if (!memory) memory = {};
    if (!memory[name]) memory[name] = {};
    return memory[name];
  }

  function tx(name, mode) {
    return open().then(function (db) {
      return db.transaction(name, mode).objectStore(name);
    });
  }

  function reqPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function getAll(name) {
    return tx(name, "readonly").then(function (s) { return reqPromise(s.getAll()); })
      .catch(function () {
        var m = memStore(name);
        return Object.keys(m).map(function (k) { return m[k]; });
      });
  }

  function get(name, key) {
    return tx(name, "readonly").then(function (s) { return reqPromise(s.get(key)); })
      .catch(function () { return memStore(name)[key]; });
  }

  function put(name, value) {
    return tx(name, "readwrite").then(function (s) { return reqPromise(s.put(value)); })
      .catch(function () {
        var key = value[STORES[name].keyPath];
        memStore(name)[key] = value;
      }).then(function () { return value; });
  }

  function putMany(name, values) {
    return Promise.all(values.map(function (v) { return put(name, v); }));
  }

  function del(name, key) {
    return tx(name, "readwrite").then(function (s) { return reqPromise(s.delete(key)); })
      .catch(function () { delete memStore(name)[key]; });
  }

  function clear(name) {
    return tx(name, "readwrite").then(function (s) { return reqPromise(s.clear()); })
      .catch(function () { memory[name] = {}; });
  }

  function byIndex(name, index, value) {
    return tx(name, "readonly").then(function (s) {
      return reqPromise(s.index(index).getAll(value));
    }).catch(function () {
      var m = memStore(name);
      return Object.keys(m).map(function (k) { return m[k]; }).filter(function (r) {
        return r[index] === value;
      });
    });
  }

  function count(name) {
    return tx(name, "readonly").then(function (s) { return reqPromise(s.count()); })
      .catch(function () { return Object.keys(memStore(name)).length; });
  }

  window.DB = {
    open: open,
    getAll: getAll, get: get, put: put, putMany: putMany,
    del: del, clear: clear, byIndex: byIndex, count: count,
    stores: Object.keys(STORES)
  };
})();
