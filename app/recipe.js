/* ===== 百家小灶 · 教程详情 ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var recipe = null;
  var author = null;
  var videoUrl = null;
  var replyTo = null;
  var viewLogged = false;

  function idFromQuery() {
    var m = /[?&]id=([^&]+)/.exec(location.search);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function coverHTML(r) {
    if (r.cover) return '<div class="rd-cover" style="background-image:url(\'' + UIx.esc(r.cover) + '\')"></div>';
    return '<div class="rd-cover rd-cover-empty"><span style="width:64px;height:64px;opacity:.5">' + Shell.icon("fire") + "</span></div>";
  }

  function videoHTML(r, video) {
    if (r.type !== "video") return "";
    if (video && video.blob) {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoUrl = URL.createObjectURL(video.blob);
      return '<div class="video-wrap"><video controls preload="metadata" poster="' + UIx.esc(r.cover || "") + '" playsinline>' +
        '<source src="' + videoUrl + '" type="' + UIx.esc(video.mime || "video/mp4") + '"></video></div>';
    }
    return '<div class="video-placeholder" style="background-image:url(\'' + UIx.esc(r.cover || "") + '\')">' +
      "<strong>▶ 示例视频占位</strong><span>作者还没有上传视频文件，可先看下方文字步骤</span></div>";
  }

  function stepsHTML(r) {
    return (r.steps || []).map(function (s, i) {
      return '<div class="rd-step"><span class="rd-step-no">' + (i + 1) + "</span>" +
        '<div class="rd-step-body"><p>' + UIx.esc(s.text) + "</p>" +
        (s.image ? '<img src="' + UIx.esc(s.image) + '" alt="步骤 ' + (i + 1) + '" loading="lazy">' : "") +
        "</div></div>";
    }).join("");
  }

  function ingHTML(r) {
    return '<div class="rd-ing">' + (r.ingredients || []).map(function (i) {
      return "<div><span>" + UIx.esc(i.name) + "</span><span>" + UIx.esc(i.amount || "适量") + "</span></div>";
    }).join("") + "</div>";
  }

  function actionHTML(r, followed) {
    return '<div class="rd-actions">' +
      '<button type="button" class="bj-btn bj-btn-primary" data-act="checkin">📷 做完了，打卡</button>' +
      '<button type="button" class="bj-btn ' + (r.cooked ? "bj-btn-primary" : "bj-btn-ghost") + '" data-act="cook">🍳 ' +
        (r.cooked ? "已记下照着做" : "照着做") + " " + (r.cookCount || 0) + "</button>" +
      '<button type="button" class="bj-btn ' + (r.liked ? "bj-btn-primary" : "bj-btn-ghost") + '" data-act="like">♥ ' + r.likeCount + " 赞</button>" +
      '<button type="button" class="bj-btn ' + (r.faved ? "bj-btn-primary" : "bj-btn-ghost") + '" data-act="fav">' + (r.faved ? "★ 已收藏" : "☆ 收藏") + "</button>" +
      '<button type="button" class="bj-btn bj-btn-ghost" data-act="share">↗ 分享</button>' +
      (r.mine
        ? '<a class="bj-btn bj-btn-ghost" href="publish.html?id=' + encodeURIComponent(r.id) + '">编辑</a>' +
          '<button type="button" class="bj-btn bj-btn-danger" data-act="delete">删除</button>'
        : '<button type="button" class="bj-btn bj-btn-ghost" data-act="report">举报</button>') +
      "</div>";
  }

  function sideHTML(r) {
    var a = author || { nickname: "灶友", bio: "", id: r.authorId };
    return '<div class="rd-side-card">' +
      '<h3>这道菜是谁做的</h3>' +
      '<div class="rd-author"><span class="rd-author-ava">' +
        (a.avatar ? '<img src="' + UIx.esc(a.avatar) + '" alt="' + UIx.esc(a.nickname) + '">' : UIx.esc(a.nickname.slice(0, 1))) +
        "</span>" +
        '<div><b>' + UIx.esc(a.nickname) + "</b><span>" + UIx.esc(a.bio || "正在认真吃饭") + "</span></div></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" data-act="follow" id="followBtn">+ 关注</button>' +
        '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="profile.html?user=' + encodeURIComponent(r.authorId) + '">看 TA 的主页</a>' +
      "</div></div>" +
      '<div class="rd-side-card"><h3>小灶提示</h3>' +
        '<p style="font-size:12.5px;color:var(--bj-ink-soft);line-height:1.75">食谱来自用户分享，口味与火候因灶具而异。饮食禁忌仅供参考，身体不适请就医。</p>' +
      "</div>";
  }

  function commentsHTML(list) {
    var tops = list.filter(function (c) { return !c.parentId; });
    var byParent = {};
    list.forEach(function (c) { if (c.parentId) (byParent[c.parentId] = byParent[c.parentId] || []).push(c); });

    function row(c, isReply) {
      var a = window.__users && window.__users[c.userId];
      var name = a ? a.nickname : "灶友";
      return '<div class="cmt ' + (isReply ? "cmt-reply" : "") + '">' +
        '<span class="cmt-ava">' + UIx.esc(name.slice(0, 1)) + "</span>" +
        '<div class="cmt-body"><div class="cmt-name">' + UIx.esc(name) +
        '<span class="cmt-time">' + UIx.fmtTime(c.createdAt) + "</span></div>" +
        '<div class="cmt-text">' + UIx.esc(c.text) + "</div>" +
        '<div class="cmt-ops"><button type="button" data-reply="' + c.id + '" data-name="' + UIx.esc(name) + '">回复</button>' +
        (c.userId === Auth.userId() ? '<button type="button" data-del="' + c.id + '">删除</button>' : "") +
        "</div></div></div>";
    }

    if (!tops.length) return UIx.emptyState("还没有人说话", "来当第一个试吃员");
    return '<div class="cmt-list">' + tops.map(function (c) {
      return row(c, false) + (byParent[c.id] || []).map(function (rc) { return row(rc, true); }).join("");
    }).join("") + "</div>";
  }

  function render(allComments) {
    var r = recipe;
    root.innerHTML =
      '<a class="rd-back" href="community.html">← 回社区</a>' +
      '<div class="rd-layout">' +
        "<div>" +
          '<article class="rd-card">' +
            (r.type === "video" ? "" : coverHTML(r)) +
            (r.type === "video" ? videoHTML(r, window.__video) : "") +
            '<div class="rd-body">' +
              '<h1 class="rd-title">' + UIx.esc(r.title) + "</h1>" +
              '<p class="rd-intro">' + UIx.esc(r.intro || "") + "</p>" +
              '<div class="rd-meta"><span>⏱ ' + (r.minutes || 0) + " 分钟</span><span>🔥 " + UIx.esc(r.difficulty || "") + "</span>" +
                '<span class="cuisine-badge" style="margin-left:0">' + UIx.esc(r.cuisine || "家常菜") + "</span>" +
                "<span>🍳 " + (r.cookCount || 0) + " 人照着做过</span>" +
                "<span>👀 " + (r.type === "video" ? "视频教程" : "图文教程") + "</span></div>" +
              '<div class="rd-actions" id="rdActions"></div>' +
              '<div class="rd-section"><h2>食材清单</h2>' + ingHTML(r) + "</div>" +
              '<div class="rd-section"><h2>分步做法</h2>' + stepsHTML(r) + "</div>" +
              (r.fire ? '<div class="rd-section"><h2>火候要点</h2><div class="rd-note tip">' + UIx.esc(r.fire) + "</div></div>" : "") +
              (r.tips ? '<div class="rd-section"><h2>小贴士</h2><div class="rd-note tip">' + UIx.esc(r.tips) + "</div></div>" : "") +
              (r.pitfalls ? '<div class="rd-section"><h2>常见翻车点</h2><div class="rd-note warn">' + UIx.esc(r.pitfalls) + "</div></div>" : "") +
            "</div>" +
          "</article>" +

          '<section class="rd-card" style="margin-top:16px;padding:18px 20px">' +
            '<h2 style="font-size:18px;margin-bottom:8px">评论 <span style="font-size:13px;color:#a89080">' + allComments.length + "</span></h2>" +
            '<div id="rdComments">' + commentsHTML(allComments) + "</div>" +
            '<form class="cmt-form" id="rdCommentForm">' +
              '<input class="bj-input" id="rdCommentInput" maxlength="120" placeholder="说点什么，或者问个做法…" autocomplete="off">' +
              '<button type="submit" class="bj-btn bj-btn-primary bj-btn-sm">发送</button>' +
            "</form>" +
            '<p id="replyHint" style="font-size:12px;color:#a89080;margin-top:6px" hidden></p>' +
          "</section>" +
        "</div>" +
        '<aside>' + sideHTML(r) + "</aside>" +
      "</div>";

    document.getElementById("rdActions").innerHTML = actionHTML(r, false);
    bind();
  }

  function bind() {
    if (root._bound) return;
    root._bound = true;
    root.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-act]");
      var replyBtn = e.target.closest("[data-reply]");
      var delBtn = e.target.closest("[data-del]");

      if (replyBtn) {
        replyTo = { id: replyBtn.getAttribute("data-reply"), name: replyBtn.getAttribute("data-name") };
        var hint = document.getElementById("replyHint");
        hint.hidden = false;
        hint.textContent = "正在回复 " + replyTo.name + "（点这里取消）";
        hint.onclick = function () { replyTo = null; hint.hidden = true; };
        document.getElementById("rdCommentInput").focus();
        return;
      }

      if (delBtn) {
        if (!confirm("删除这条评论？")) return;
        Repo.comments.remove(delBtn.getAttribute("data-del")).then(load);
        return;
      }

      if (!btn) return;
      var act = btn.getAttribute("data-act");

      if (act === "checkin") {
        Checkin.open({
          dish: recipe.title,
          recipeId: recipe.id,
          tags: recipe.tags || [],
          onDone: function () {
            UIx.toast("已进我的灶台", "ok");
            setTimeout(function () { location.href = "index.html"; }, 700);
          }
        });
      } else if (act === "cook") {
        if (!requireLogin()) return;
        Repo.cookAlong.toggle("recipe", recipe.id).then(function (r) {
          UIx.toast(r.on ? "已记下：做完记得打卡，作者会收到消息" : "已取消照着做", "ok");
          load();
        }).catch(function (err) { UIx.toast(err.message, "err"); });
      } else if (act === "like" || act === "fav") {
        if (!requireLogin()) return;
        Repo.interactions.toggle(Auth.userId(), "recipe", recipe.id, recipe.authorId, act === "like" ? "like" : "fav")
          .then(function () { load(); });
      } else if (act === "share") {
        UIx.copyText(location.origin + location.pathname + "?id=" + encodeURIComponent(recipe.id)).then(function (ok) {
          UIx.toast(ok ? "链接已复制" : "复制失败，可手动复制地址", ok ? "ok" : "err");
        });
      } else if (act === "delete") {
        if (!confirm("删除后无法恢复，确定删除这篇教程吗？")) return;
        Repo.recipes.remove(recipe.id).then(function () {
          UIx.toast("已删除");
          setTimeout(function () { location.href = "community.html"; }, 600);
        });
      } else if (act === "report") {
        if (!requireLogin()) return;
        var reason = prompt("简单说明举报原因（会记录在本地，仅用于演示）", "内容不实或不当");
        if (reason == null) return;
        Repo.activities.add(Auth.userId(), "report", { targetType: "recipe", targetId: recipe.id, reason: reason }).then(function () {
          UIx.toast("已记录举报，感谢反馈", "ok");
        });
      } else if (act === "follow") {
        if (!requireLogin()) return;
        Repo.interactions.toggle(Auth.userId(), "user", recipe.authorId, recipe.authorId, "follow").then(function (r) {
          btn.textContent = r.on ? "已关注" : "+ 关注";
          UIx.toast(r.on ? "关注成功" : "已取消关注");
        });
      }
    });

    var form = document.getElementById("rdCommentForm");
    if (form) {
      root.addEventListener("submit", function (e) {
        if (e.target.id !== "rdCommentForm") return;
        e.preventDefault();
        if (!requireLogin()) return;
        var input = document.getElementById("rdCommentInput");
        var text = input.value.trim();
        if (!text) return;
        Repo.comments.add({
          id: UIx.uid("c-"), targetId: recipe.id, userId: Auth.userId(),
          parentId: replyTo ? replyTo.id : "", text: text, createdAt: Date.now()
        }).then(function () {
          if (recipe.authorId !== Auth.userId()) {
            Repo.notifications.add(recipe.authorId, "comment", "评论了你的教程", "recipe", recipe.id);
          }
          input.value = "";
          replyTo = null;
          var hint = document.getElementById("replyHint");
          if (hint) hint.hidden = true;
          load();
        });
      });
    }
  }

  function requireLogin() {
    if (Auth.isLoggedIn()) return true;
    UIx.toast("先登录，才能互动哦");
    setTimeout(function () { location.href = "profile.html?next=" + encodeURIComponent(location.pathname + location.search); }, 700);
    return false;
  }

  function load() {
    var id = idFromQuery();
    if (!id) {
      root.innerHTML = UIx.emptyState("没有找到这篇教程", "可能链接不完整");
      return;
    }
    Repo.ready.then(function () {
      return Promise.all([
        Repo.recipes.get(id, Auth.userId()),
        Repo.users.all(),
        Repo.comments.list(id)
      ]);
    }).then(function (r) {
      recipe = r[0];
      window.__users = {};
      r[1].forEach(function (u) { window.__users[u.id] = u; });
      if (!recipe) {
        root.innerHTML = UIx.emptyState("这篇教程不存在", "可能已经被作者删除了");
        return;
      }
      author = window.__users[recipe.authorId] || null;
      document.title = recipe.title + " · 百家小灶";
      if (Auth.isLoggedIn() && !viewLogged) {
        viewLogged = true;
        Repo.activities.add(Auth.userId(), "view", {
          targetType: "recipe", targetId: recipe.id, title: recipe.title, cover: recipe.cover || ""
        }).catch(function () {});
      }
      var p = recipe.videoId ? Repo.videos.get(recipe.videoId) : Promise.resolve(null);
      return p.then(function (v) {
        window.__video = v;
        render(r[2]);
        if (recipe.videoId) {
          AIProvider.summarizeVideo({ duration: v && v.duration }).then(function (res) {
            var box = root.querySelector(".video-wrap, .video-placeholder");
            if (!box) return;
            var note = document.createElement("p");
            note.style.cssText = "font-size:12px;color:#a89080;margin:8px 0 0";
            note.textContent = "本地建议：" + res.data.summary;
            box.parentNode.insertBefore(note, box.nextSibling);
          });
        }
      });
    }).catch(function (err) {
      root.innerHTML = UIx.emptyState("加载失败", err && err.message ? err.message : "稍后再试");
    });
  }

  function init() {
    root = document.getElementById("rdRoot");
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
