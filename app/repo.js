/* 百家小灶 · 数据仓库（服务端 SQLite + 本地缓存）
 * 所有方法返回 Promise；组件不直接访问数据库。
 */
(function () {
  "use strict";

  var state = {
    users: [], recipes: [], posts: [], checkins: [],
    interactions: [], interactionCounts: {}, cookCounts: {},
    comments: [], notifications: [],
    achievements: [], activities: [], cookAlongs: [], serverTime: 0
  };
  var error = "";
  var syncing = false;
  var listeners = [];
  var CACHE_KEY = "bj_cache_v1";
  var cacheAt = 0;
  var flushing = false;

  function isOfflineError(e) { return !e || !e.status; }
  function cacheLocal(d) {
    if (window.LocalDB && LocalDB.cacheBootstrap) LocalDB.cacheBootstrap(d).catch(function () {});
  }
  function queueLocal(method, path, body, entity, entityId) {
    if (!window.LocalDB || !LocalDB.queue) return Promise.resolve(false);
    return LocalDB.queue(method, path, body, entity, entityId).then(function () { return true; }).catch(function () { return false; });
  }
  function flushOutbox() {
    if (flushing || !window.LocalDB || !LocalDB.flush) return Promise.resolve({ processed: 0, remaining: 0 });
    if (navigator.onLine === false) return Promise.resolve({ processed: 0, remaining: -1 });
    flushing = true;
    return LocalDB.flush().then(function (r) {
      flushing = false;
      if (r && r.processed > 0 && r.remaining === 0) {
        return sync().then(function () { return r; }).catch(function () { return r; });
      }
      return r;
    }).catch(function (e) {
      flushing = false;
      throw e;
    });
  }
  window.addEventListener("online", function () {
    flushOutbox().then(function (r) {
      if (r && r.processed > 0) sync().catch(function () {});
    }).catch(function () {});
  });

  /* 上次同步的内容留在本机：断网时至少还能看社区、教程和上次的打卡 */
  try {
    var cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (cached && cached.state) {
      state = Object.assign(state, cached.state);
      cacheAt = cached.at || 0;
    }
  } catch (e) { /* ignore */ }

  function saveCache(d) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), state: d }));
      cacheAt = Date.now();
    } catch (e) {
      try {
        var lite = JSON.parse(JSON.stringify(d));
        (lite.recipes || []).forEach(function (r) { if (String(r.cover || "").length > 5000) r.cover = ""; });
        (lite.posts || []).forEach(function (p) { p.images = (p.images || []).filter(function (x) { return String(x).length < 5000; }); });
        (lite.checkins || []).forEach(function (c) { if (String(c.image || "").length > 5000) c.image = ""; });
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), state: lite }));
        cacheAt = Date.now();
      } catch (e2) { /* 空间不足就不缓存，页面仍会提示离线 */ }
    }
  }

  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) {} });
  }

  function sync() {
    syncing = true;
    return API.request("/api/bootstrap").then(function (d) {
      state = Object.assign(state, d);
      error = "";
      syncing = false;
      cacheLocal(d);
      saveCache(d);
      emit();
      return state;
    }).catch(function (e) {
      syncing = false;
      error = e.message;
      if (window.LocalDB && LocalDB.getCachedBootstrap) {
        return LocalDB.getCachedBootstrap().then(function (d) {
          if (d) {
            state = Object.assign(state, d);
            saveCache(d);
          }
          emit();
          throw e;
        }).catch(function () {
          emit();
          throw e;
        });
      }
      emit();
      throw e;
    });
  }

  var ready = Auth.ready.then(function () {
    // 未登录也拉取公开内容：社区、教程、菜系筛选游客可看
    return sync().catch(function () { return state; });
  });

  ready.then(function () {
    if (navigator.onLine !== false) {
      flushOutbox().then(function (r) {
        if (r && r.processed > 0) sync().catch(function () {});
      }).catch(function () {});
    }
  });

  /* 退出登录时清掉本机缓存，避免下一位用户看到上一位的打卡与消息 */
  if (window.Auth && Auth.onChange) {
    Auth.onChange(function (u) {
      if (u) return;
      try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
      if (window.LocalDB && LocalDB.clearUserData) LocalDB.clearUserData().catch(function () {});
      cacheAt = 0;
      state = {
        users: [], recipes: [], posts: [], checkins: [],
        interactions: [], interactionCounts: {}, cookCounts: {},
        comments: [], notifications: [],
        achievements: [], activities: [], cookAlongs: [], serverTime: 0
      };
    });
  }

  /* ---------- 装饰 ---------- */
  function counts(targetId) {
    var c = { like: 0, fav: 0, cook: 0 };
    var agg = state.interactionCounts && state.interactionCounts[targetId];
    if (agg) {
      c.like = agg.like || 0;
      c.fav = agg.fav || 0;
    } else {
      state.interactions.forEach(function (x) {
        if (x.targetId !== targetId) return;
        if (x.kind === "like") c.like++;
        if (x.kind === "fav") c.fav++;
      });
    }
    if (state.cookCounts && state.cookCounts[targetId] != null) c.cook = state.cookCounts[targetId];
    else state.cookAlongs.forEach(function (x) { if (x.targetId === targetId) c.cook++; });
    return c;
  }

  function myOn(targetId, kind, userId) {
    if (!userId) return false;
    return state.interactions.some(function (x) {
      return x.userId === userId && x.targetId === targetId && x.kind === kind;
    });
  }

  function decorateRecipe(r, userId) {
    var c = counts(r.id);
    return Object.assign({}, r, {
      likeCount: c.like, favCount: c.fav, cookCount: c.cook,
      liked: myOn(r.id, "like", userId), faved: myOn(r.id, "fav", userId),
      cooked: state.cookAlongs.some(function (x) { return x.userId === userId && x.targetId === r.id; }),
      commentCount: state.comments.filter(function (x) { return x.targetId === r.id; }).length,
      mine: r.authorId === userId
    });
  }

  function byNewest(a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }

  /* ---------- Users ---------- */
  var users = {
    all: function () { return Promise.resolve(state.users.slice()); },
    get: function (id) {
      return Promise.resolve(state.users.filter(function (u) { return u.id === id; })[0] || null);
    },
    byUsername: function (name) {
      return Promise.resolve(state.users.filter(function (u) { return u.username === String(name).toLowerCase(); })[0] || null);
    },
    create: function () { return Promise.reject(new Error("请通过注册接口创建账号")); },
    update: function (u) {
      return API.request("/api/me", { method: "PATCH", body: u }).then(function (r) {
        var i = state.users.findIndex(function (x) { return x.id === r.user.id; });
        if (i >= 0) state.users[i] = r.user;
        return r.user;
      });
    }
  };

  /* ---------- Recipes ---------- */
  var recipes = {
    list: function (opts) {
      opts = opts || {};
      var uid = opts.userId || Auth.userId();
      var arr = state.recipes.filter(function (r) {
        if (!opts.includeDrafts && r.draft) return false;
        return true;
      });
      if (opts.type) arr = arr.filter(function (r) { return r.type === opts.type; });
      if (opts.tag) arr = arr.filter(function (r) { return (r.tags || []).indexOf(opts.tag) >= 0; });
      if (opts.authorId) arr = arr.filter(function (r) { return r.authorId === opts.authorId; });
      if (opts.authorIds) arr = arr.filter(function (r) { return opts.authorIds.indexOf(r.authorId) >= 0; });
      if (opts.q) {
        var q = String(opts.q).toLowerCase();
        arr = arr.filter(function (r) {
          return (r.title + " " + r.intro + " " + (r.tags || []).join(" ") + " " +
            (r.ingredients || []).map(function (i) { return i.name; }).join(" ")).toLowerCase().indexOf(q) >= 0;
        });
      }
      var list = arr.map(function (r) { return decorateRecipe(r, uid); });
      if (opts.sort === "hot") {
        list.sort(function (a, b) {
          return (b.likeCount + b.favCount * 2 + b.commentCount * 2 + b.cookCount * 2) -
            (a.likeCount + a.favCount * 2 + a.commentCount * 2 + a.cookCount * 2);
        });
      } else {
        list.sort(byNewest);
      }
      return Promise.resolve(list.slice(0, opts.limit || 50));
    },
    get: function (id, userId) {
      var r = state.recipes.filter(function (x) { return x.id === id; })[0];
      return Promise.resolve(r ? decorateRecipe(r, userId || Auth.userId()) : null);
    },
    create: function (r) {
      return API.request("/api/recipes", { method: "POST", body: r }).then(function (res) {
        return sync().then(function () { return res.id; });
      }).catch(function (e) {
        if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
        var lid = "local-rec-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        var item = Object.assign({}, r, { id: lid, authorId: Auth.userId(), createdAt: Date.now(), localOnly: true });
        state.recipes = [item].concat(state.recipes);
        saveCache(state);
        if (window.LocalDB) LocalDB.upsertRecipe(item).catch(function () {});
        emit();
        return queueLocal("POST", "/api/recipes", r, "recipes", lid).then(function (ok) {
          if (!ok) throw e;
          return lid;
        });
      });
    },
    update: function (r) {
      var isLocal = String(r.id || "").indexOf("local-") === 0;
      if (isLocal) {
        var idx = state.recipes.findIndex(function (x) { return x.id === r.id; });
        if (idx >= 0) state.recipes[idx] = Object.assign({}, state.recipes[idx], r);
        saveCache(state);
        if (window.LocalDB) {
          if (idx >= 0) LocalDB.upsertRecipe(state.recipes[idx]).catch(function () {});
          var body = Object.assign({}, r);
          delete body.id;
          LocalDB.updateQueued("recipes", r.id, body).catch(function () {});
        }
        emit();
        return Promise.resolve(r);
      }
      return API.request("/api/recipes/" + encodeURIComponent(r.id), { method: "PATCH", body: r })
        .then(function () { return sync(); }).then(function () { return r; })
        .catch(function (e) {
          if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
          var i = state.recipes.findIndex(function (x) { return x.id === r.id; });
          if (i >= 0) state.recipes[i] = Object.assign({}, state.recipes[i], r);
          saveCache(state);
          if (window.LocalDB && i >= 0) LocalDB.upsertRecipe(state.recipes[i]).catch(function () {});
          emit();
          return queueLocal("PATCH", "/api/recipes/" + encodeURIComponent(r.id), r, "recipes", r.id).then(function (ok) {
            if (!ok) throw e;
            return r;
          });
        });
    },
    remove: function (id) {
      if (String(id).indexOf("local-") === 0) {
        state.recipes = state.recipes.filter(function (x) { return x.id !== id; });
        saveCache(state);
        if (window.LocalDB) {
          LocalDB.deleteRecipe(id).catch(function () {});
          LocalDB.cancelQueued("recipes", id).catch(function () {});
        }
        emit();
        return Promise.resolve();
      }
      return API.request("/api/recipes/" + encodeURIComponent(id), { method: "DELETE" })
        .then(function () { return sync(); })
        .catch(function (e) {
          if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
          state.recipes = state.recipes.filter(function (x) { return x.id !== id; });
          saveCache(state);
          if (window.LocalDB) LocalDB.deleteRecipe(id).catch(function () {});
          emit();
          return queueLocal("DELETE", "/api/recipes/" + encodeURIComponent(id), null, "recipes", id).then(function (ok) {
            if (!ok) throw e;
          });
        });
    },
    drafts: function (userId) {
      return Promise.resolve(state.recipes.filter(function (r) {
        return r.draft && r.authorId === userId;
      }).sort(byNewest));
    }
  };

  /* ---------- Posts ---------- */
  var posts = {
    list: function (opts) {
      opts = opts || {};
      var arr = state.posts.slice();
      if (opts.authorId) arr = arr.filter(function (p) { return p.authorId === opts.authorId; });
      if (opts.tag) arr = arr.filter(function (p) { return (p.tags || []).indexOf(opts.tag) >= 0; });
      arr.sort(byNewest);
      var uid = Auth.userId();
      return Promise.resolve(arr.map(function (p) {
        var c = counts(p.id);
        return Object.assign({}, p, {
          likeCount: c.like, favCount: c.fav,
          liked: myOn(p.id, "like", uid), faved: myOn(p.id, "fav", uid),
          commentCount: state.comments.filter(function (x) { return x.targetId === p.id; }).length,
          mine: p.authorId === uid
        });
      }).slice(0, opts.limit || 100));
    },
    get: function (id) {
      return Promise.resolve(state.posts.filter(function (p) { return p.id === id; })[0] || null);
    },
    create: function (p) {
      return API.request("/api/posts", { method: "POST", body: p }).then(function (res) {
        return sync().then(function () { return res.id; });
      }).catch(function (e) {
        if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
        var lid = "local-post-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        var item = Object.assign({}, p, { id: lid, authorId: Auth.userId(), createdAt: Date.now(), localOnly: true });
        state.posts = [item].concat(state.posts);
        saveCache(state);
        if (window.LocalDB) LocalDB.upsertPost(item).catch(function () {});
        emit();
        return queueLocal("POST", "/api/posts", p, "posts", lid).then(function (ok) {
          if (!ok) throw e;
          return lid;
        });
      });
    },
    remove: function (id) {
      if (String(id).indexOf("local-") === 0) {
        state.posts = state.posts.filter(function (x) { return x.id !== id; });
        saveCache(state);
        if (window.LocalDB) {
          LocalDB.deletePost(id).catch(function () {});
          LocalDB.cancelQueued("posts", id).catch(function () {});
        }
        emit();
        return Promise.resolve();
      }
      return API.request("/api/posts/" + encodeURIComponent(id), { method: "DELETE" })
        .then(function () { return sync(); })
        .catch(function (e) {
          if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
          state.posts = state.posts.filter(function (x) { return x.id !== id; });
          saveCache(state);
          if (window.LocalDB) LocalDB.deletePost(id).catch(function () {});
          emit();
          return queueLocal("DELETE", "/api/posts/" + encodeURIComponent(id), null, "posts", id).then(function (ok) {
            if (!ok) throw e;
          });
        });
    }
  };

  /* ---------- Checkins ---------- */
  var checkins = {
    list: function (userId) {
      var arr = state.checkins.filter(function (c) { return c.userId === (userId || Auth.userId()); });
      return Promise.resolve(arr.sort(byNewest));
    },
    create: function (c) {
      return API.request("/api/checkins", { method: "POST", body: c }).then(function (res) {
        return sync().then(function () { return res.id; });
      }).catch(function (e) {
        if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
        var lid = "local-ck-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        var item = Object.assign({}, c, { id: lid, userId: Auth.userId(), createdAt: Date.now(), localOnly: true });
        state.checkins = [item].concat(state.checkins);
        saveCache(state);
        if (window.LocalDB) LocalDB.upsertCheckin(item).catch(function () {});
        emit();
        return queueLocal("POST", "/api/checkins", c, "checkins", lid).then(function (ok) {
          if (!ok) throw e;
          return lid;
        });
      });
    },
    remove: function (id) {
      if (String(id).indexOf("local-") === 0) {
        state.checkins = state.checkins.filter(function (x) { return x.id !== id; });
        saveCache(state);
        if (window.LocalDB) {
          LocalDB.deleteCheckin(id).catch(function () {});
          LocalDB.cancelQueued("checkins", id).catch(function () {});
        }
        emit();
        return Promise.resolve();
      }
      return API.request("/api/checkins/" + encodeURIComponent(id), { method: "DELETE" })
        .then(function () { return sync(); })
        .catch(function (e) {
          if (!isOfflineError(e) || !Auth.isLoggedIn()) throw e;
          state.checkins = state.checkins.filter(function (x) { return x.id !== id; });
          saveCache(state);
          if (window.LocalDB) LocalDB.deleteCheckin(id).catch(function () {});
          emit();
          return queueLocal("DELETE", "/api/checkins/" + encodeURIComponent(id), null, "checkins", id).then(function (ok) {
            if (!ok) throw e;
          });
        });
    }
  };

  /* ---------- Interactions ---------- */
  var interactions = {
    toggle: function (userId, targetType, targetId, targetAuthorId, kind) {
      return API.request("/api/interactions/toggle", {
        method: "POST",
        body: { targetType: targetType, targetId: targetId, targetAuthorId: targetAuthorId, kind: kind }
      }).then(function (r) {
        return sync().then(function () { return { on: r.on }; });
      });
    },
    state: function (userId, targetType, targetId) {
      return Promise.resolve({ like: myOn(targetId, "like", userId), fav: myOn(targetId, "fav", userId) });
    },
    counts: function (targetType, targetId) {
      var c = counts(targetId);
      return Promise.resolve({ like: c.like, fav: c.fav });
    },
    mine: function (userId, kind) {
      return Promise.resolve(state.interactions.filter(function (x) {
        return x.userId === userId && x.kind === kind;
      }));
    },
    isOn: function (userId, kind, targetId) {
      return Promise.resolve(myOn(targetId, kind, userId));
    },
    received: function (userId, kind) {
      return Promise.resolve(state.interactions.filter(function (x) {
        return x.targetAuthorId === userId && x.kind === kind;
      }));
    }
  };

  /* ---------- Cook along（照着做） ---------- */
  var cookAlong = {
    toggle: function (targetType, targetId) {
      return API.request("/api/cook-along", { method: "POST", body: { targetType: targetType, targetId: targetId } })
        .then(function (r) { return sync().then(function () { return r; }); });
    },
    count: function (targetId) {
      return Promise.resolve(state.cookAlongs.filter(function (x) { return x.targetId === targetId; }).length);
    },
    isOn: function (userId, targetId) {
      return Promise.resolve(state.cookAlongs.some(function (x) {
        return x.userId === userId && x.targetId === targetId;
      }));
    }
  };

  /* ---------- Comments ---------- */
  var comments = {
    list: function (targetId) {
      return Promise.resolve(state.comments.filter(function (c) { return c.targetId === targetId; })
        .sort(function (a, b) { return a.createdAt - b.createdAt; }));
    },
    add: function (c) {
      return API.request("/api/comments", { method: "POST", body: c }).then(function (res) {
        return sync().then(function () {
          return state.comments.filter(function (x) { return x.id === res.id; })[0] || c;
        });
      });
    },
    remove: function (id) {
      return API.request("/api/comments/" + encodeURIComponent(id), { method: "DELETE" })
        .then(function () { return sync(); });
    },
    count: function (targetId) {
      return Promise.resolve(state.comments.filter(function (c) { return c.targetId === targetId; }).length);
    },
    byUser: function (userId) {
      return Promise.resolve(state.comments.filter(function (c) { return c.userId === userId; }));
    }
  };

  /* ---------- Notifications ---------- */
  var notifications = {
    // 服务端会在互动/评论时自动生成通知，这里保持接口兼容，避免重复插入
    add: function () { return Promise.resolve(null); },
    list: function (userId) {
      return Promise.resolve(state.notifications.slice().sort(byNewest));
    },
    unread: function () {
      return Promise.resolve(state.notifications.filter(function (n) { return !n.read; }).length);
    },
    markAllRead: function () {
      return API.request("/api/notifications/read-all", { method: "POST" }).then(function () {
        state.notifications.forEach(function (n) { n.read = true; });
        return true;
      });
    }
  };

  /* ---------- Activities ---------- */
  var activities = {
    add: function (userId, type, meta) {
      return API.request("/api/activities", { method: "POST", body: { type: type, meta: meta || {} } })
        .then(function () { return sync(); });
    },
    list: function () { return Promise.resolve(state.activities.slice()); }
  };

  /* ---------- Achievements ---------- */
  var achievements = {
    unlocked: function () { return Promise.resolve(state.achievements.slice()); },
    unlock: function (userId, key, title) {
      return API.request("/api/achievements", { method: "POST", body: { key: key, title: title } })
        .then(function () {
          return { id: userId + "|" + key, userId: userId, key: key, title: title, unlockedAt: Date.now() };
        });
    }
  };

  /* ---------- Stats ---------- */
  function stats(userId) {
    return Promise.resolve().then(function () {
      var myRecipes = state.recipes.filter(function (x) { return x.authorId === userId; });
      var published = myRecipes.filter(function (x) { return !x.draft; });
      var myPosts = state.posts.filter(function (x) { return x.authorId === userId; });
      var myComments = state.comments.filter(function (x) { return x.userId === userId; });
      var myCheckins = state.checkins.filter(function (x) { return x.userId === userId; });
      var acts = state.activities;
      var cookActs = acts.filter(function (a) { return a.type === "cook"; });

      var daySet = {};
      cookActs.forEach(function (a) { daySet[new Date(a.createdAt).toDateString()] = 1; });
      myCheckins.forEach(function (c) { daySet[new Date(c.createdAt).toDateString()] = 1; });
      var dayList = Object.keys(daySet).map(function (d) { return new Date(d).getTime(); }).sort(function (a, b) { return b - a; });

      var streak = 0;
      if (dayList.length) {
        var cursor = new Date(); cursor.setHours(0, 0, 0, 0);
        var has = function (t) {
          return dayList.some(function (d) { return new Date(d).toDateString() === new Date(t).toDateString(); });
        };
        if (!has(cursor.getTime())) cursor.setTime(cursor.getTime() - 86400000);
        while (has(cursor.getTime())) { streak++; cursor.setTime(cursor.getTime() - 86400000); }
      }

      var foodSet = {};
      published.forEach(function (rec) {
        (rec.ingredients || []).forEach(function (i) { if (i.name) foodSet[i.name] = 1; });
      });
      myPosts.forEach(function (p) { (p.foods || []).forEach(function (f) { foodSet[f] = 1; }); });
      acts.forEach(function (a) {
        if (a.type === "peicai" && a.meta && a.meta.foods) a.meta.foods.forEach(function (f) { foodSet[f] = 1; });
      });

      var myTargets = published.map(function (x) { return x.id; }).concat(myPosts.map(function (x) { return x.id; }));
      var recv = { like: 0, fav: 0 };
      myTargets.forEach(function (id) {
        var c = state.interactionCounts && state.interactionCounts[id];
        if (c) { recv.like += c.like || 0; recv.fav += c.fav || 0; }
      });
      var likesReceived = recv.like || state.interactions.filter(function (x) { return x.targetAuthorId === userId && x.kind === "like"; }).length;
      var favsReceived = recv.fav || state.interactions.filter(function (x) { return x.targetAuthorId === userId && x.kind === "fav"; }).length;
      var likesGiven = state.interactions.filter(function (x) { return x.userId === userId && x.kind === "like"; }).length;
      var favsGiven = state.interactions.filter(function (x) { return x.userId === userId && x.kind === "fav"; }).length;

      return {
        cookTimes: cookActs.length + myCheckins.length,
        cookDays: dayList.length,
        streak: streak,
        recipeCount: published.length,
        postCount: myPosts.length,
        draftCount: myRecipes.filter(function (x) { return x.draft; }).length,
        checkinCount: myCheckins.length,
        likesReceived: likesReceived,
        favsReceived: favsReceived,
        likesGiven: likesGiven,
        favsGiven: favsGiven,
        commentCount: myComments.length,
        newFoods: Object.keys(foodSet).length,
        peicaiDone: acts.filter(function (a) { return a.type === "peicai"; }).length,
        nightPosts: published.concat(myPosts).filter(function (x) {
          var h = new Date(x.createdAt).getHours();
          return h >= 22 || h < 5;
        }).length,
        failPosts: published.concat(myPosts).filter(function (x) {
          return (x.tags || []).indexOf("翻车现场") >= 0;
        }).length
      };
    });
  }

  /* ---------- 本机视频（视频文件较大，只存本机 IndexedDB，不参与跨端同步） ---------- */
  var videos = {
    get: function (id) {
      if (!window.DB) return Promise.resolve(null);
      return DB.get("videos", id).catch(function () { return null; });
    },
    put: function (v) {
      if (!window.DB) return Promise.reject(new Error("当前环境不支持本地视频存储"));
      return DB.put("videos", v);
    }
  };

  window.Repo = {
    ready: ready,
    sync: sync,
    flushOutbox: flushOutbox,
    error: function () { return error; },
    isSyncing: function () { return syncing; },
    cacheAt: function () { return cacheAt; },
    state: function () { return state; },
    onChange: function (fn) { listeners.push(fn); return function () {}; },
    users: users, recipes: recipes, posts: posts, checkins: checkins,
    interactions: interactions, comments: comments, notifications: notifications,
    activities: activities, achievements: achievements, stats: stats, cookAlong: cookAlong,
    videos: videos,
    today: function () { return API.request("/api/today"); },
    report: function (month) { return API.request("/api/report" + (month ? "?month=" + encodeURIComponent(month) : "")); }
  };
})();
