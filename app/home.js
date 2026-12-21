/* ===== 百家小灶 · 首页信息流 ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var mode = "hot";
  var box;

  function coverStyle(url) {
    return url
      ? 'style="background-image:url(\'' + UIx.esc(url) + '\')"'
      : "";
  }

  function cardHTML(r, author) {
    var cover = r.cover
      ? '<div class="fc-cover" ' + coverStyle(r.cover) + ">" + badges(r) + "</div>"
      : '<div class="fc-cover fc-cover-empty">' + badges(r) + '<span class="fc-fire">' + Shell.icon("fire") + "</span></div>";
    return '<a class="feed-card" href="recipe.html?id=' + encodeURIComponent(r.id) + '">' + cover +
      '<div class="fc-body">' +
        '<h3 class="fc-title">' + UIx.esc(r.title) + "</h3>" +
        '<p class="fc-intro">' + UIx.esc(r.intro || "") + "</p>" +
        '<div class="fc-meta">' +
          '<span class="fc-author"><span class="fc-ava">' + UIx.esc((author ? author.nickname : "灶").slice(0, 1)) + "</span>" +
            UIx.esc(author ? author.nickname : "未知作者") + "</span>" +
          '<span class="fc-stats">♥ ' + r.likeCount + " · ☆ " + r.favCount + "</span>" +
        "</div>" +
      "</div></a>";
  }

  function badges(r) {
    return '<span class="fc-badge">' + (r.type === "video" ? "▶ 视频" : "图文") + "</span>" +
      '<span class="fc-time">' + (r.minutes || 0) + " 分钟</span>" +
      '<span class="fc-level">' + UIx.esc(r.difficulty || "") + "</span>";
  }

  function render(list) {
    if (!list.length) {
      box.innerHTML = UIx.emptyState("这一栏还空着", mode === "following" ? "关注几位会做饭的人，这里就有内容了" : "换个栏目看看，或者去发布第一篇教程");
      return;
    }
    Promise.all(list.map(function (r) {
      return Repo.users.get(r.authorId);
    })).then(function (authors) {
      box.innerHTML = list.map(function (r, i) { return cardHTML(r, authors[i]); }).join("");
    });
  }

  function load() {
    box.innerHTML = UIx.loadingState("正在看看大家做了什么…");
    Repo.ready.then(function () {
      var uid = Auth.userId();
      if (mode === "following") {
        if (!uid) {
          box.innerHTML = UIx.emptyState("登录后才能看关注", "关注的人一更新，这里就会出现") +
            '<div class="feed-login"><a class="bj-btn bj-btn-primary" href="profile.html">去登录</a></div>';
          return;
        }
        return Repo.interactions.mine(uid, "follow").then(function (rows) {
          var ids = rows.map(function (r) { return r.targetId; });
          if (!ids.length) return render([]);
          return Repo.recipes.list({ authorIds: ids, userId: uid, limit: 8 }).then(render);
        });
      }
      var opts = { userId: uid, limit: 8 };
      if (mode === "hot") opts.sort = "hot";
      Repo.recipes.list(opts).then(render);
    });
  }

  function init() {
    box = document.getElementById("homeFeedList");
    var tabs = document.getElementById("homeTabs");
    if (!box || !tabs) return;
    tabs.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-feed]");
      if (!b) return;
      mode = b.getAttribute("data-feed");
      Array.prototype.forEach.call(tabs.children, function (x) {
        x.classList.toggle("on", x === b);
      });
      load();
    });
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
