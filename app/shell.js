/* ===== 百家小灶 · 全站外壳 =====
 * 顶部栏、桌面左侧导航、移动端底部 5 个 Tab、同步状态、背景装饰。
 */
(function () {
  "use strict";

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.8 12 3l9 7.8V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5S20 17 20 21"/></svg>',
    fire: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2c1 3.4-1.6 4.6-1.6 6.7 0 1.3 1 2.3 2.3 2.3 1.7 0 2.4-1.5 2.2-3.1 2 1.7 3.4 4.1 3.4 6.7A6.3 6.3 0 0 1 5.7 14C5.7 9 10.1 7 12 2z" fill="#e2582b"/><path d="M12 21.5a3 3 0 0 0 3-3c0-1.8-2-2.8-3-5.2-1 2.4-3 3.4-3 5.2a3 3 0 0 0 3 3z" fill="#f9b04e"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
    community: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v3.5A5.5 5.5 0 0 1 14.5 19h-5A5.5 5.5 0 0 1 4 13.5z"/><path d="M2.5 10h19"/><path d="M9 6.5c0-1 .9-1.3.9-2.3M13 6.5c0-1 .9-1.3.9-2.3"/></svg>'
  };

  var NAV = [
    { key: "kitchen", href: "index.html", label: "灶台", icon: "home" },
    { key: "community", href: "community.html", label: "社区", icon: "community" },
    { key: "explore", href: "explore.html", label: "找食材", icon: "search" },
    { key: "publish", href: "publish.html", label: "发布", icon: "plus" },
    { key: "messages", href: "messages.html", label: "消息", icon: "bell" },
    { key: "profile", href: "profile.html", label: "我的", icon: "user" }
  ];

  function icon(name) { return ICONS[name] || ""; }

  function activeKey() {
    var k = document.body.getAttribute("data-shell") || "kitchen";
    if (k === "recipe") return "community";
    if (k === "report") return "kitchen";
    return k;
  }

  function backHTML() {
    var key = document.body.getAttribute("data-shell") || "kitchen";
    if (key === "kitchen") return "";
    return '<button type="button" class="nb-back" id="nbBack" aria-label="返回上一页" title="返回上一页">←</button>';
  }

  function topHTML() {
    return '<header class="nb-top">' +
      backHTML() +
      '<a class="nb-brand" href="index.html">' +
        '<span class="nb-flame">' + icon("fire") + "</span>" +
        "<span><b>百家小灶</b><small>一锅一灶 · 百家百味</small></span>" +
      "</a>" +
      '<form class="nb-search" id="nbSearchForm" role="search">' +
        '<input id="nbSearchInput" type="search" placeholder="搜食材 / 菜名 / 标签" aria-label="搜索">' +
        '<button type="submit">搜一搜</button>' +
      "</form>" +
      '<div class="nb-actions" id="nbActions"></div>' +
    "</header>";
  }

  function railHTML() {
    var key = activeKey();
    return '<nav class="nb-rail" aria-label="主导航">' +
      '<a class="rail-logo" href="index.html" aria-label="百家小灶">' + icon("fire") + "</a>" +
      NAV.map(function (n) {
        return '<a href="' + n.href + '"' + (n.key === key ? ' class="on" aria-current="page"' : "") + ">" +
          icon(n.icon) + "<span>" + n.label + "</span></a>";
      }).join("") +
    "</nav>";
  }

  function bottomHTML() {
    var key = activeKey();
    function tab(n) {
      if (n.key === "publish") {
        return '<a href="publish.html" class="tab-publish' + (key === "publish" ? " on" : "") + '" aria-label="发布">' +
          icon("plus") + "<span>发布</span></a>";
      }
      return '<a href="' + n.href + '"' + (n.key === key ? ' class="on" aria-current="page"' : "") + ">" +
        icon(n.icon) + "<span>" + n.label + "</span></a>";
    }
    return '<nav class="nb-bottom" aria-label="底部导航">' +
      NAV.map(tab).join("") +
    "</nav>";
  }

  function decorHTML() {
    var fire = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2c1 3.4-1.6 4.6-1.6 6.7 0 1.3 1 2.3 2.3 2.3 1.7 0 2.4-1.5 2.2-3.1 2 1.7 3.4 4.1 3.4 6.7A6.3 6.3 0 0 1 5.7 14C5.7 9 10.1 7 12 2z" fill="currentColor"/><path d="M12 21.5a3 3 0 0 0 3-3c0-1.8-2-2.8-3-5.2-1 2.4-3 3.4-3 5.2a3 3 0 0 0 3 3z" fill="#f9b04e"/></svg>';
    var chili = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M5 14c0 4 3 7 7 7 5 0 8-4 8-9-4 0-9 1-12 4"/><path d="M17 12c0-2 1-3 2-4"/></svg>';
    var scallion = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M12 21V8"/><path d="M12 8c-3 0-5-2-5-5 3 0 5 2 5 5zM12 8c3 0 5-2 5-5-3 0-5 2-5 5z"/><path d="M9 21h6"/></svg>';
    return '<div class="bj-decor" aria-hidden="true">' +
      '<span class="d d1">' + fire + '</span><span class="d d2">' + chili + '</span>' +
      '<span class="d d3">' + scallion + '</span><span class="d d4">' + fire + '</span>' +
      '<span class="d d5">' + scallion + '</span></div>';
  }

  function renderActions() {
    var box = document.getElementById("nbActions");
    if (!box) return;
    var me = window.Auth ? Auth.current() : null;
    var sync = window.API ? API.status() : { online: null };
    var syncText = sync.online === false ? "离线" : (window.Repo && Repo.isSyncing && Repo.isSyncing() ? "同步中" : "已同步");
    var syncClass = sync.online === false ? "off" : (window.Repo && Repo.isSyncing && Repo.isSyncing() ? "ing" : "on");

    if (!me) {
      box.innerHTML = '<a class="nb-ai" href="profile.html?ai=1" title="AI 模型设置">AI 模型</a>' +
        '<button type="button" class="nb-fb-link" id="nbFeedback">反馈</button>' +
        '<a class="nb-login" href="profile.html">登录 / 注册</a>';
      bindFeedbackBtn();
      return;
    }
    box.innerHTML =
      '<a class="nb-ai" href="profile.html?ai=1" title="AI 模型设置">AI 模型</a>' +
      '<button type="button" class="nb-fb-link" id="nbFeedback">反馈</button>' +
      '<button type="button" class="nb-sync ' + syncClass + '" id="nbSync" title="点击重新同步"><i></i>' + syncText + "</button>" +
      '<a class="nb-icon-btn" href="messages.html" aria-label="消息" id="nbBell">' +
        icon("bell") + '<span class="nb-dot" id="nbBellDot" hidden></span></a>' +
      '<a class="nb-me" href="profile.html" title="我的">' +
        '<span class="nb-avatar">' +
          (me.avatar
            ? '<img src="' + UI.esc(me.avatar) + '" alt="' + UI.esc(me.nickname) + '">'
            : UI.esc((me.nickname || "我").slice(0, 1))) +
        "</span>" +
        "<span>" + UI.esc(me.nickname) + "</span></a>";

    bindFeedbackBtn();

    var btn = document.getElementById("nbSync");
    if (btn) btn.onclick = function () {
      if (!window.Repo) return;
      UI.toast("正在同步…");
      Repo.sync().then(function () { UI.toast("已同步", "ok"); renderActions(); })
        .catch(function (e) { UI.toast(e.message, "err"); renderActions(); });
    };

    if (window.Repo) {
      Repo.notifications.unread().then(function (n) {
        var dot = document.getElementById("nbBellDot");
        if (dot) dot.hidden = n <= 0;
      });
    }
  }

  /* ---------- 反馈意见 ---------- */
  var FB_QUEUE = "bj_feedback_queue";

  function feedbackHTML() {
    return '<div class="nb-fb-mask" id="fbMask" hidden>' +
      '<div class="nb-fb-box" role="dialog" aria-modal="true" aria-labelledby="fbTitle">' +
        '<div class="nb-fb-head"><h3 id="fbTitle">给百家小灶提个意见</h3><button type="button" id="fbClose" aria-label="关闭">✕</button></div>' +
        '<p class="nb-fb-sub">遇到报错、图片识别不出来、页面加载慢，或者想要什么功能，都可以写在这里。</p>' +
        '<div class="nb-fb-kinds" id="fbKinds">' +
          '<button type="button" data-kind="问题" class="on">问题</button>' +
          '<button type="button" data-kind="建议">建议</button>' +
          '<button type="button" data-kind="表扬">表扬</button>' +
          '<button type="button" data-kind="其他">其他</button>' +
        "</div>" +
        '<textarea id="fbText" maxlength="1000" placeholder="例如：照片有点糊时，希望直接告诉我重拍；或者某个页面一直转圈"></textarea>' +
        '<input class="nb-fb-input" id="fbContact" maxlength="100" placeholder="联系方式（选填，方便回复你）">' +
        '<p class="nb-fb-msg" id="fbMsg"></p>' +
        '<div class="nb-fb-ops"><button type="button" class="nb-fb-submit" id="fbSubmit">提交反馈</button></div>' +
      "</div></div>";
  }

  function readQueue() {
    try { return JSON.parse(localStorage.getItem(FB_QUEUE) || "[]") || []; } catch (e) { return []; }
  }
  function writeQueue(arr) {
    try { localStorage.setItem(FB_QUEUE, JSON.stringify(arr)); } catch (e) {}
  }
  function queueFeedback(body) {
    var q = readQueue();
    q.push(Object.assign({ at: Date.now() }, body));
    writeQueue(q);
  }
  function flushFeedback() {
    var q = readQueue();
    if (!q.length || !window.API) return;
    if (API.status().online === false) return;
    q.slice(0, 5).forEach(function (item) {
      API.request("/api/feedback", { method: "POST", body: item, timeout: 8000 }).then(function () {
        var rest = readQueue().filter(function (x) { return x.at !== item.at; });
        writeQueue(rest);
      }).catch(function (e) {
        if (e && e.status) {
          var rest = readQueue().filter(function (x) { return x.at !== item.at; });
          writeQueue(rest);
        }
      });
    });
  }

  function openFeedback() {
    buildFeedback();
    var mask = document.getElementById("fbMask");
    if (!mask) return;
    document.getElementById("fbMsg").textContent = "";
    mask.hidden = false;
    var ta = document.getElementById("fbText");
    if (ta) setTimeout(function () { ta.focus(); }, 50);
  }

  function bindFeedbackBtn() {
    var b = document.getElementById("nbFeedback");
    if (b) b.onclick = openFeedback;
  }

  function buildFeedback() {
    if (document.getElementById("fbMask")) return;
    var frag = document.createElement("div");
    frag.innerHTML = feedbackHTML();
    while (frag.firstChild) document.body.appendChild(frag.firstChild);
    var mask = document.getElementById("fbMask");
    mask.addEventListener("click", function (e) {
      if (e.target === mask || e.target.id === "fbClose") mask.hidden = true;
    });
    document.getElementById("fbKinds").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-kind]");
      if (!b) return;
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
    });
    document.getElementById("fbSubmit").onclick = function () {
      var btn = this;
      var text = document.getElementById("fbText").value.trim();
      var contact = document.getElementById("fbContact").value.trim();
      var kindBtn = document.querySelector("#fbKinds button.on");
      var msg = document.getElementById("fbMsg");
      if (text.length < 2) { msg.textContent = "请至少写两个字，方便我们定位问题"; return; }
      var body = {
        kind: kindBtn ? kindBtn.getAttribute("data-kind") : "建议",
        text: text,
        contact: contact,
        page: location.pathname + location.search
      };
      btn.disabled = true;
      btn.textContent = "提交中…";
      API.request("/api/feedback", { method: "POST", body: body, timeout: 10000 }).then(function () {
        msg.textContent = "已经收到，谢谢你的反馈！";
        document.getElementById("fbText").value = "";
        setTimeout(function () { mask.hidden = true; }, 1200);
      }).catch(function (e) {
        if (e && e.status) {
          msg.textContent = e.message || "提交失败，请稍后再试";
        } else {
          queueFeedback(body);
          msg.textContent = "现在连不上服务器，反馈已存到本机，联网后会自动发送。";
          document.getElementById("fbText").value = "";
        }
      }).then(function () {
        btn.disabled = false;
        btn.textContent = "提交反馈";
      });
    };
  }

  /* ---------- 离线提醒 ---------- */
  function offlineHTML() {
    return '<div class="nb-offline" id="nbOffline" hidden>' +
      '<span class="nb-offline-dot"></span>' +
      '<div class="nb-offline-body"><b>连不上服务器</b><span id="nbOfflineText"></span></div>' +
      '<button type="button" id="nbOfflineRetry">重试</button></div>';
  }

  function updateOffline() {
    var el = document.getElementById("nbOffline");
    if (!el) return;
    var st = window.API ? API.status() : { online: null };
    var repoErr = window.Repo && Repo.error ? Repo.error() : "";
    var off = st.online === false || (!!repoErr && st.online === null);
    if (!off) { el.hidden = true; return; }
    var cacheAt = window.Repo && Repo.cacheAt ? Repo.cacheAt() : 0;
    var text;
    if (cacheAt) {
      var d = new Date(cacheAt);
      text = "正在显示上次同步的内容（" + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) +
        "）。登录/注册需要联网，请检查网络后重试。";
    } else {
      text = "云端服务暂时连不上，请检查网络后重试。登录/注册需要联网。";
    }
    document.getElementById("nbOfflineText").textContent = text;
    el.hidden = false;
    if (window.LocalDB && LocalDB.pendingCount) {
      LocalDB.pendingCount().then(function (n) {
        if (n > 0 && !el.hidden) {
          document.getElementById("nbOfflineText").textContent = text + " 有 " + n + " 条内容待同步，联网后自动同步。";
        }
      }).catch(function () {});
    }
  }

  /* ---------- 页面切换加载提示 ---------- */
  function loadingHTML() {
    return '<div class="nb-loading" id="nbLoading" hidden><i></i><span>加载中…</span></div>';
  }
  function showPageLoading() {
    var el = document.getElementById("nbLoading");
    if (el) el.hidden = false;
  }
  function hidePageLoading() {
    var el = document.getElementById("nbLoading");
    if (el) el.hidden = true;
  }
  function bindNavigationLoading() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      var href = a.getAttribute("href") || "";
      if (!href || href.charAt(0) === "#" || /^(https?:|mailto:|tel:|javascript:)/i.test(href)) return;
      setTimeout(showPageLoading, 150);
    });
    window.addEventListener("pageshow", hidePageLoading);
    setTimeout(hidePageLoading, 8000);
  }

  function loadAssistant() {
    if (window.__bjBuddyLoaded || document.getElementById("bjAssistantScript")) return;
    var s = document.createElement("script");
    s.id = "bjAssistantScript";
    s.src = "app/assistant.js";
    s.defer = true;
    document.body.appendChild(s);
  }

  function bindSearch() {
    var form = document.getElementById("nbSearchForm");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = document.getElementById("nbSearchInput").value.trim();
      showPageLoading();
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    });
  }

  function mount() {
    if (document.querySelector(".nb-top")) return;
    document.documentElement.classList.add("has-shell");
    var frag = document.createElement("div");
    frag.innerHTML = topHTML() + railHTML() + bottomHTML() + decorHTML() + offlineHTML() + loadingHTML();
    while (frag.firstChild) document.body.insertBefore(frag.firstChild, document.body.firstChild);
    bindSearch();
    bindNavigationLoading();
    renderActions();
    updateOffline();
    flushFeedback();
    loadAssistant();
    var offRetry = document.getElementById("nbOfflineRetry");
    if (offRetry) offRetry.onclick = function () {
      offRetry.disabled = true;
      var p = (window.Repo && Repo.flushOutbox) ? Repo.flushOutbox() : Promise.resolve({ processed: 0, remaining: 0 });
      p.then(function () { return window.Repo ? Repo.sync() : null; }).then(function () {
        updateOffline();
        if (window.UI && UI.toast) UI.toast("已重新连接云端", "ok");
      }).catch(function (e) {
        if (window.UI && UI.toast) UI.toast((e && e.message) || "仍然连不上云端", "err");
        updateOffline();
      }).then(function () { offRetry.disabled = false; });
    };

    var back = document.getElementById("nbBack");
    if (back) back.onclick = function () {
      var ref = document.referrer || "";
      if (ref && ref.indexOf(location.origin) === 0) history.back();
      else location.href = "index.html";
    };

    if (window.Auth) {
      Auth.ready.then(renderActions);
      Auth.onChange(renderActions);
    }
    if (window.API) API.onStatus(function () {
      renderActions();
      updateOffline();
      if (API.status().online) flushFeedback();
    });
    if (window.Repo) Repo.onChange(function () { renderActions(); updateOffline(); });
    window.addEventListener("online", function () { updateOffline(); flushFeedback(); });
    window.addEventListener("offline", updateOffline);

    if ("serviceWorker" in navigator) {
      /* 本地开发服务走 127.0.0.1 时不需要 Service Worker，并清理旧缓存；
       * 公网 / 云端页面正常注册 Service Worker。 */
      var isLocal = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
      if (isLocal) {
        navigator.serviceWorker.getRegistrations().then(function (rs) {
          rs.forEach(function (r) { r.unregister(); });
        }).catch(function () {});
        if (window.caches) {
          caches.keys().then(function (keys) {
            keys.forEach(function (k) { caches.delete(k); });
          }).catch(function () {});
        }
      } else if (/^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register("./sw.js").catch(function () {});
      }
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        var input = document.getElementById("nbSearchInput");
        if (input) { e.preventDefault(); input.focus(); }
      }
    });
  }

  window.Shell = { mount: mount, refresh: renderActions, icon: icon, openFeedback: openFeedback };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
