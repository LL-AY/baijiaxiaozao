/* ===== 百家小灶 · 成就墙与周报 ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var filter = "all";

  function iconFor(key) {
    var map = {
      openfire: "🔥", washer: "🥬", cutter: "🔪", salty: "🧂", observer: "👀",
      onepot: "🍲", leftover: "🍚", fridge: "🧊", wok: "🥘", feeder: "🍽",
      guest: "🛰", night: "🌙", restorer: "🩹", lamp: "🪔"
    };
    return map[key] || "🍳";
  }

  function cardHTML(a) {
    return '<div class="ach-card ' + (a.unlocked ? "" : "locked") + '">' +
      '<span class="ach-tier">' + UIx.esc(a.tier) + "</span>" +
      '<div class="ach-title">' + iconFor(a.key) + " " + UIx.esc(a.title) + "</div>" +
      '<div class="ach-desc">' + UIx.esc(a.desc) + "</div>" +
      '<div class="ach-bar"><i style="width:' + a.progress.pct + '%"></i></div>' +
      '<div class="ach-progress"><span>' + a.progress.value + " / " + a.progress.target + "</span><span>" +
        (a.unlocked ? "已获得" : "还差 " + a.progress.remaining) + "</span></div>" +
      (a.unlocked ? '<div class="ach-got">✓ ' + UIx.fmtDate(a.unlockedAt) + " 获得</div>" : "") +
    "</div>";
  }

  function render(data, weekly) {
    var s = data.stats || {};
    var got = data.list.filter(function (a) { return a.unlocked; }).length;

    var weekHTML = "";
    if (weekly) {
      weekHTML = '<section class="ach-week">' +
        "<h2>这周的小灶</h2>" +
        '<div class="ach-week-grid">' +
          '<div class="ach-week-item"><b>' + weekly.cook + "</b><span>开火记录</span></div>" +
          '<div class="ach-week-item"><b>' + weekly.peicai + "</b><span>智能配菜</span></div>" +
          '<div class="ach-week-item"><b>' + weekly.recipes + "</b><span>发布教程</span></div>" +
          '<div class="ach-week-item"><b>' + weekly.posts + "</b><span>晒饭动态</span></div>" +
          '<div class="ach-week-item"><b>' + weekly.comments + "</b><span>评论互动</span></div>" +
        "</div><p>" + UIx.esc(weekly.comment) + "</p></section>";
    }

    root.innerHTML =
      '<div class="bj-page-head"><span class="bj-eyebrow">成长记录</span>' +
        '<h1 style="margin-top:8px">你已经在灶台边待了多久</h1>' +
        "<p>所有数字都来自你真实的操作，没有凭空造出来的战绩。</p></div>" +

      weekHTML +

      '<div class="ach-summary">' +
        '<div class="ach-sum"><b>' + (s.cookTimes || 0) + "</b><span>下厨次数</span></div>" +
        '<div class="ach-sum"><b>' + (s.streak || 0) + "</b><span>连续开火天数</span></div>" +
        '<div class="ach-sum"><b>' + (s.recipeCount || 0) + "</b><span>发布教程</span></div>" +
        '<div class="ach-sum"><b>' + (s.likesReceived || 0) + "</b><span>获得点赞</span></div>" +
      "</div>" +

      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px">' +
        "<h2 style=\"font-size:19px;font-weight:800\">称号墙 <span style=\"font-size:13px;color:#a89080\">" + got + " / " + data.list.length + "</span></h2>" +
        '<div class="ach-filter" id="achFilter">' +
          '<button type="button" data-f="all" class="' + (filter === "all" ? "on" : "") + '">全部</button>' +
          '<button type="button" data-f="got" class="' + (filter === "got" ? "on" : "") + '">已获得</button>' +
          '<button type="button" data-f="todo" class="' + (filter === "todo" ? "on" : "") + '">未获得</button>' +
        "</div>" +
      "</div>" +
      '<div class="ach-grid" id="achGrid"></div>';

    paintGrid(data.list);
    document.getElementById("achFilter").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-f]");
      if (!b) return;
      filter = b.getAttribute("data-f");
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      paintGrid(data.list);
    });
  }

  function paintGrid(list) {
    var arr = list.filter(function (a) {
      if (filter === "got") return a.unlocked;
      if (filter === "todo") return !a.unlocked;
      return true;
    });
    var grid = document.getElementById("achGrid");
    grid.innerHTML = arr.length ? arr.map(cardHTML).join("") : UIx.emptyState("这个分类还没有内容", "换个筛选看看");
  }

  function init() {
    root = document.getElementById("achRoot");
    Auth.ready.then(function () {
      if (!Auth.isLoggedIn()) {
        root.innerHTML = '<div class="auth-wrap" style="max-width:480px">' +
          '<h2 style="font-size:20px;font-weight:800;margin-bottom:8px">登录后查看成长记录</h2>' +
          '<p style="font-size:13px;color:var(--bj-ink-soft);line-height:1.8;margin-bottom:16px">下厨、发布、互动都会记录成进度，不是一个空空的成就页。</p>' +
          '<a class="bj-btn bj-btn-primary" href="profile.html?next=achievements.html">去登录</a></div>';
        return;
      }
      var uid = Auth.userId();
      Promise.all([Achievements.refresh(uid), Achievements.weekly(uid)]).then(function (r) {
        render(r[0], r[1]);
        if (r[0].newly && r[0].newly.length) {
          UIx.toast("新称号：" + r[0].newly.join("、"), "ok");
        }
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
