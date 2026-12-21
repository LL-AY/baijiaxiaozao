/* 百家小灶 · 浏览历史
 * 合并：浏览记录（activities.view）、点赞/收藏（interactions）、照着做（cook_alongs）、打卡（checkins）
 */
(function () {
  "use strict";

  var UIx = window.UI;
  var tab = "all";
  var items = [];
  var listEl, countEl, clearBtn;

  var LABEL = {
    view: "看过", like: "赞过", fav: "收藏", cook: "照着做",
    checkin: "打卡", recognize: "拍食材", peicai: "智能配菜"
  };

  function collect() {
    var s = Repo.state();
    var uid = Auth.userId();
    var recipeMap = {}, postMap = {};
    (s.recipes || []).forEach(function (r) { recipeMap[r.id] = r; });
    (s.posts || []).forEach(function (p) { postMap[p.id] = p; });
    var out = [];

    (s.activities || []).forEach(function (a) {
      var m = a.meta || {};
      if (a.type === "view") {
        var isPost = m.targetType === "post";
        out.push({
          kind: "view", at: a.createdAt,
          title: m.title || (isPost ? "看过的动态" : "看过的教程"),
          cover: m.cover || "",
          href: isPost ? "community.html?post=" + encodeURIComponent(m.targetId || "") : "recipe.html?id=" + encodeURIComponent(m.targetId || "")
        });
      } else if (a.type === "recognize") {
        out.push({
          kind: "recognize", at: a.createdAt,
          title: "识别了 " + (m.food || "一种食材"),
          cover: "",
          href: "explore.html?q=" + encodeURIComponent(m.food || "")
        });
      } else if (a.type === "peicai") {
        var n = (m.foods || []).length;
        out.push({
          kind: "peicai", at: a.createdAt,
          title: "智能配菜" + (n ? "（" + n + " 种食材）" : ""),
          cover: "",
          href: "peicai.html"
        });
      }
    });

    (s.interactions || []).forEach(function (x) {
      if (x.userId !== uid) return;
      if (x.kind !== "like" && x.kind !== "fav") return;
      var isPost = x.targetType === "post";
      var t = isPost ? postMap[x.targetId] : recipeMap[x.targetId];
      out.push({
        kind: x.kind, at: x.createdAt,
        title: t ? (t.title || t.dish) : "已删除的内容",
        cover: t ? (t.cover || (t.images || [])[0] || "") : "",
        href: isPost ? "community.html?post=" + encodeURIComponent(x.targetId) : "recipe.html?id=" + encodeURIComponent(x.targetId)
      });
    });

    (s.cookAlongs || []).forEach(function (x) {
      if (x.userId !== uid) return;
      var isPost = x.targetType === "post";
      var t = isPost ? postMap[x.targetId] : recipeMap[x.targetId];
      out.push({
        kind: "cook", at: x.createdAt,
        title: t ? (t.title || t.dish) : "已删除的内容",
        cover: t ? (t.cover || (t.images || [])[0] || "") : "",
        href: isPost ? "community.html?post=" + encodeURIComponent(x.targetId) : "recipe.html?id=" + encodeURIComponent(x.targetId)
      });
    });

    (s.checkins || []).forEach(function (c) {
      out.push({
        kind: "checkin", at: c.createdAt,
        title: c.dish, cover: c.image, href: "index.html"
      });
    });

    return out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, 120);
  }

  function render() {
    var list = tab === "all" ? items : items.filter(function (x) { return x.kind === tab; });
    countEl.textContent = items.length ? "共 " + items.length + " 条足迹，当前显示 " + list.length + " 条" : "";
    clearBtn.disabled = !items.some(function (x) { return x.kind === "view"; });

    if (!items.length) {
      listEl.innerHTML = UIx.emptyState("还没有足迹", "去社区逛一圈，看过的教程会自动记在这里") +
        '<div style="text-align:center;margin-top:-6px"><a class="bj-btn bj-btn-primary bj-btn-sm" href="community.html">去社区</a></div>';
      return;
    }
    if (!list.length) {
      listEl.innerHTML = UIx.emptyState("这个分类还没有记录", "换个分类看看");
      return;
    }

    listEl.innerHTML = '<div class="his-list">' + list.map(function (x) {
      var label = LABEL[x.kind] || "记录";
      var cover = x.cover
        ? '<span class="his-cover" style="background-image:url(\'' + UIx.esc(x.cover) + '\')"></span>'
        : '<span class="his-cover his-cover-empty">' + (x.kind === "recognize" ? "🥬" : x.kind === "peicai" ? "🍳" : "🍲") + "</span>";
      return '<a class="his-item" href="' + UIx.esc(x.href) + '">' + cover +
        '<span class="his-body"><b>' + UIx.esc(x.title) + "</b>" +
          '<span class="his-meta"><i class="his-tag k-' + x.kind + '">' + label + "</i>" + UIx.fmtTime(x.at) + "</span>" +
        "</span><span class=\"his-go\">›</span></a>";
    }).join("") + "</div>";
  }

  function load() {
    if (!Auth.isLoggedIn()) {
      listEl.innerHTML = UIx.emptyState("登录后才能看历史", "登录后，看过的教程、点过的赞和收藏都会记下来") +
        '<div style="text-align:center;margin-top:-6px"><a class="bj-btn bj-btn-primary bj-btn-sm" href="profile.html?next=history.html">去登录 / 注册</a></div>';
      countEl.textContent = "";
      clearBtn.disabled = true;
      return;
    }
    listEl.innerHTML = UIx.loadingState("正在翻你的足迹…");
    Repo.ready.then(function () {
      return Repo.sync();
    }).then(function () {
      items = collect();
      render();
    }).catch(function (e) {
      listEl.innerHTML = UIx.emptyState("历史没拉下来", e.message || "检查服务器连接") +
        '<div style="text-align:center"><button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="hisRetry">重试</button></div>';
      var b = document.getElementById("hisRetry");
      if (b) b.onclick = function () { load(); };
    });
  }

  function init() {
    listEl = document.getElementById("hisList");
    countEl = document.getElementById("hisCount");
    clearBtn = document.getElementById("hisClear");

    document.getElementById("hisTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (!b) return;
      tab = b.getAttribute("data-tab");
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      render();
    });

    clearBtn.addEventListener("click", function () {
      if (!Auth.isLoggedIn()) return;
      if (!confirm("清空浏览记录？点赞、收藏、打卡记录不会删除。")) return;
      clearBtn.disabled = true;
      API.request("/api/activities?type=view", { method: "DELETE" }).then(function () {
        UIx.toast("浏览记录已清空", "ok");
        return Repo.sync();
      }).then(function () {
        items = collect();
        render();
      }).catch(function (e) {
        UIx.toast(e.message, "err");
        clearBtn.disabled = false;
      });
    });

    load();
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && Auth.isLoggedIn()) load();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
