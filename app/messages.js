/* 百家小灶 · 消息中心 */
(function () {
  "use strict";

  var UIx = window.UI;
  var root, listEl;
  var tab = "all";
  var items = [];

  var TYPE = {
    like: { icon: "♥", label: "赞" },
    fav: { icon: "★", label: "收藏" },
    comment: { icon: "💬", label: "评论" },
    cook: { icon: "🍳", label: "照着做" },
    follow: { icon: "＋", label: "关注" }
  };

  function hrefOf(n) {
    if (n.targetType === "recipe" && n.targetId) return "recipe.html?id=" + encodeURIComponent(n.targetId);
    if (n.targetType === "post" && n.targetId) return "community.html?post=" + encodeURIComponent(n.targetId);
    if (n.targetType === "user" && n.targetId) return "profile.html?user=" + encodeURIComponent(n.targetId);
    return "";
  }

  function filtered() {
    if (tab === "unread") return items.filter(function (n) { return !n.read; });
    if (tab === "interact") return items.filter(function (n) { return n.type === "like" || n.type === "fav" || n.type === "follow"; });
    if (tab === "comment") return items.filter(function (n) { return n.type === "comment"; });
    if (tab === "cook") return items.filter(function (n) { return n.type === "cook"; });
    return items;
  }

  function render() {
    var list = filtered();
    var unread = items.filter(function (n) { return !n.read; }).length;
    document.getElementById("msgCount").textContent =
      items.length ? "共 " + items.length + " 条，未读 " + unread + " 条" : "";
    document.getElementById("msgReadAll").disabled = !unread;

    if (!items.length) {
      listEl.innerHTML = UIx.emptyState("还没有消息", "发一条动态或教程，有人互动就会出现在这里") +
        '<div style="text-align:center;margin-top:-6px"><a class="bj-btn bj-btn-primary bj-btn-sm" href="publish.html">去发布</a></div>';
      return;
    }
    if (!list.length) {
      listEl.innerHTML = UIx.emptyState("这个分类下没有消息", "换个分类看看");
      return;
    }

    listEl.innerHTML = list.map(function (n) {
      var t = TYPE[n.type] || { icon: "•", label: "通知" };
      var href = hrefOf(n);
      var inner =
        '<span class="ico">' + t.icon + "</span>" +
        '<div style="min-width:0"><b>' + t.label + "</b><p>" + UIx.esc(n.text) + "</p>" +
          "<time>" + UIx.fmtTime(n.createdAt) + "</time></div>";
      return href
        ? '<a class="msg-item ' + (n.read ? "" : "unread") + '" href="' + href + '" data-id="' + n.id + '">' + inner + "</a>"
        : '<div class="msg-item ' + (n.read ? "" : "unread") + '">' + inner + "</div>";
    }).join("");
  }

  function load() {
    if (!Auth.isLoggedIn()) {
      listEl.innerHTML = UIx.emptyState("登录后才能收消息", "别人点赞、评论、照着做时，会在这里提醒你") +
        '<div style="text-align:center;margin-top:-6px"><a class="bj-btn bj-btn-primary bj-btn-sm" href="profile.html?next=messages">去登录 / 注册</a></div>';
      document.getElementById("msgCount").textContent = "";
      document.getElementById("msgReadAll").disabled = true;
      return;
    }
    listEl.innerHTML = UIx.loadingState("正在收消息…");
    Repo.ready.then(function () { return Repo.notifications.list(Auth.userId()); })
      .then(function (arr) {
        items = arr;
        render();
      })
      .catch(function (e) {
        listEl.innerHTML = UIx.emptyState("消息没拉下来", e.message || "检查一下服务器连接") +
          '<div style="text-align:center"><button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="msgRetry">重试</button></div>';
        var b = document.getElementById("msgRetry");
        if (b) b.onclick = function () { Repo.sync().then(load).catch(function (err) { UIx.toast(err.message, "err"); }); };
      });
  }

  function init() {
    root = document.getElementById("msgRoot");
    listEl = document.getElementById("msgList");

    document.getElementById("msgTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (!b) return;
      tab = b.getAttribute("data-tab");
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      render();
    });

    document.getElementById("msgReadAll").addEventListener("click", function () {
      if (!Auth.isLoggedIn()) return;
      this.disabled = true;
      Repo.notifications.markAllRead().then(function () {
        items.forEach(function (n) { n.read = true; });
        render();
        Shell.refresh();
        UIx.toast("都标为已读了", "ok");
      }).catch(function (e) {
        UIx.toast(e.message, "err");
      });
    });

    load();
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && Auth.isLoggedIn()) {
        Repo.sync().then(load).catch(function () {});
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
