/* 百家小灶 · API 客户端与同步状态 */
(function () {
  "use strict";

  var TOKEN_KEY = "bj_token_v1";
  var BASE_KEY = "bj_api_base";
  var listeners = [];
  var status = { online: null, syncing: false, lastSync: 0, error: "" };

  function isNative() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  var CLOUD_BASE = "http://8.162.5.220:8787";

  /* 旧版客户端可能把局域网 / 本机地址写进了 localStorage，桌面端与手机端自动忽略并清理 */
  function isOldLocalBase(v) {
    var m = /^https?:\/\/([^\/:?#]+)/i.exec(String(v || "").trim());
    if (!m) return false;
    var h = m[1].toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "::1" ||
      /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  }

  function defaultBase() {
    if (window.__DEFAULT_API__) return window.__DEFAULT_API__;
    if (isNative()) return CLOUD_BASE;
    if (location.protocol === "file:" || location.protocol === "app:") return CLOUD_BASE;
    if (/^https?:$/.test(location.protocol)) {
      if (location.port === "8787") return location.origin;
      return CLOUD_BASE;
    }
    return CLOUD_BASE;
  }

  var base = "";
  try { base = localStorage.getItem(BASE_KEY) || ""; } catch (e) { base = ""; }
  var isClientShell = location.protocol === "file:" || location.protocol === "app:" || isNative();
  if (base && isClientShell && isOldLocalBase(base)) {
    try { localStorage.removeItem(BASE_KEY); } catch (e) {}
    base = "";
  }
  if (!base) base = defaultBase();

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }
  function setToken(t) {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  function emit() {
    listeners.forEach(function (fn) { try { fn(status); } catch (e) {} });
  }

  function setStatus(patch) {
    Object.assign(status, patch);
    emit();
  }

  function url(path) {
    return base.replace(/\/+$/, "") + path;
  }

  function request(path, opts) {
    opts = opts || {};
    var headers = { "Content-Type": "application/json" };
    if (token()) headers.Authorization = "Bearer " + token();
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, opts.timeout || 12000);
    var p = fetch(url(path), {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal
    }).then(function (res) {
      clearTimeout(timer);
      setStatus({ online: true, error: "" });
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || ("请求失败 " + res.status));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }).catch(function (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") {
        setStatus({ online: false, error: "连接超时" });
        throw new Error("连接服务器超时，请检查网络或服务器地址");
      }
      if (!err.status) {
        setStatus({ online: false, error: "无法连接服务器" });
        throw new Error("无法连接服务器，请确认服务已启动");
      }
      throw err;
    });
    return p;
  }

  window.API = {
    get base() { return base; },
    cloudBase: CLOUD_BASE,
    token: token,
    setToken: setToken,
    isNative: isNative,
    isOldLocalBase: isOldLocalBase,
    url: url,
    request: request,
    onStatus: function (fn) { listeners.push(fn); return function () {}; },
    status: function () { return status; },
    setBase: function (b) {
      base = String(b || "").replace(/\/+$/, "");
      try { localStorage.setItem(BASE_KEY, base); } catch (e) {}
      emit();
      return base;
    },
    resetBase: function () {
      try { localStorage.removeItem(BASE_KEY); } catch (e) {}
      base = CLOUD_BASE;
      emit();
      return base;
    },
    ping: function () { return request("/api/health", { timeout: 4000 }).then(function (r) { return r.ok; }); },
    serverInfo: function () { return request("/api/server-info"); }
  };
})();
