/* 百家小灶 · 账号服务（服务端会话，跨设备同一账号） */
(function () {
  "use strict";

  var USER_KEY = "bj_user_v1";
  var listeners = [];
  var cachedUser = null;

  try {
    cachedUser = JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch (e) { cachedUser = null; }

  function saveUser(u) {
    cachedUser = u;
    try {
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
      else localStorage.removeItem(USER_KEY);
    } catch (e) {}
    listeners.forEach(function (fn) { try { fn(cachedUser); } catch (e) {} });
  }

  var ready = API.ping().then(function () {
    if (!API.token()) return null;
    return API.request("/api/me").then(function (r) {
      saveUser(r.user);
      return r.user;
    }).catch(function (err) {
      if (err.status === 401) {
        API.setToken("");
        saveUser(null);
      }
      return cachedUser;
    });
  }).catch(function () {
    // 服务器暂时不可达时保留本地缓存的用户，页面会给出重试提示
    return cachedUser;
  });

  window.Auth = {
    ready: ready,

    register: function (data) {
      return API.request("/api/register", {
        method: "POST",
        body: {
          username: String(data.username || "").trim(),
          password: String(data.password || ""),
          nickname: String(data.nickname || "").trim(),
          city: String(data.city || "武汉").trim()
        }
      }).then(function (r) {
        API.setToken(r.token);
        if (window.AIClient) AIClient.reset();
        saveUser(r.user);
        return r.user;
      });
    },

    login: function (username, password) {
      return API.request("/api/login", {
        method: "POST",
        body: { username: String(username || "").trim(), password: String(password || "") }
      }).then(function (r) {
        API.setToken(r.token);
        if (window.AIClient) AIClient.reset();
        saveUser(r.user);
        return r.user;
      });
    },

    logout: function () {
      return API.request("/api/logout", { method: "POST" }).catch(function () {}).then(function () {
        API.setToken("");
        if (window.AIClient) AIClient.reset();
        saveUser(null);
        try { localStorage.removeItem("bj_onboard_v1"); } catch (e) {}
      });
    },

    current: function () { return cachedUser; },
    userId: function () { return cachedUser ? cachedUser.id : ""; },
    isLoggedIn: function () { return !!cachedUser; },

    updateProfile: function (patch) {
      return API.request("/api/me", { method: "PATCH", body: patch }).then(function (r) {
        saveUser(r.user);
        return r.user;
      });
    },

    onChange: function (fn) {
      listeners.push(fn);
      return function () {};
    }
  };
})();
