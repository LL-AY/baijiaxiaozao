/* ===== 百家小灶 · 社区信息流 ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var state = {
    type: "all",
    tag: "",
    cuisine: "",
    q: "",
    items: [],
    users: {},
    openPost: null
  };

  var TAGS = ["家常菜", "食疗", "翻车现场", "一人食", "快手菜"];
  var listBox, tabsBox, chipsBox, cuisineBox;

  function requireLogin() {
    if (Auth.isLoggedIn()) return true;
    UIx.toast("先登录，才能点赞收藏哦");
    setTimeout(function () { location.href = "profile.html?next=community"; }, 700);
    return false;
  }

  function authorOf(id) { return state.users[id] || { nickname: "灶友", avatarMood: "cook" }; }

  function recipeRow(r) {
    var a = authorOf(r.authorId);
    return '<a class="recipe-row" href="recipe.html?id=' + encodeURIComponent(r.id) + '">' +
      '<div class="rr-cover" style="background-image:url(\'' + UIx.esc(r.cover || "") + '\')">' +
        '<span class="fc-badge">' + (r.type === "video" ? "▶ 视频" : "图文") + "</span></div>" +
      '<div class="rr-body">' +
        '<div class="rr-title">' + UIx.esc(r.title) +
          '<span class="cuisine-badge">' + UIx.esc(r.cuisine || "家常菜") + "</span></div>" +
        '<div class="rr-intro">' + UIx.esc(r.intro || "") + "</div>" +
        '<div class="rr-meta"><span>' + UIx.esc(a.nickname) + " · " + (r.minutes || 0) + " 分钟 · " + UIx.esc(r.difficulty || "") + "</span>" +
        "<span>♥ " + r.likeCount + " · ☆ " + r.favCount + " · 🍳 " + (r.cookCount || 0) + "</span></div>" +
      "</div></a>";
  }

  function postCard(p) {
    var a = authorOf(p.authorId);
    var imgs = (p.images || []).slice(0, 3);
    return '<article class="post-card" data-id="' + p.id + '">' +
      '<div class="pc-head"><span class="pc-ava">' +
        (a.avatar ? '<img src="' + UIx.esc(a.avatar) + '" alt="' + UIx.esc(a.nickname) + '">' : UIx.esc(a.nickname.slice(0, 1))) +
        "</span>" +
        '<div class="pc-who"><b>' + UIx.esc(a.nickname) + "</b><span>" + UIx.fmtTime(p.createdAt) + "</span></div></div>" +
      '<div class="pc-dish">' + UIx.esc(p.dish) +
        '<span class="cuisine-badge">' + UIx.esc(p.cuisine || "家常菜") + "</span></div>" +
      (imgs.length ? '<div class="pc-imgs">' + imgs.map(function (u) {
        return '<img src="' + UIx.esc(u) + '" alt="' + UIx.esc(p.dish) + '" loading="lazy">';
      }).join("") + "</div>" : "") +
      (p.text ? '<p class="pc-text">' + UIx.esc(p.text) + "</p>" : "") +
      '<div class="pc-foot">' +
        '<button type="button" data-act="like" class="' + (p.liked ? "on" : "") + '">♥ ' + p.likeCount + "</button>" +
        '<button type="button" data-act="comment">💬 ' + p.commentCount + "</button>" +
        '<button type="button" data-act="cook" class="' + (p.cooked ? "on" : "") + '">🍳 照着做 ' + (p.cookCount || 0) + "</button>" +
        '<button type="button" data-act="fav" class="' + (p.faved ? "on" : "") + '">' + (p.faved ? "★ 已收藏" : "☆ 收藏") + "</button>" +
        '<button type="button" data-act="share">↗ 分享</button>' +
        (p.mine ? '<button type="button" data-act="del">删除</button>' : "") +
      "</div></article>";
  }

  function decoratePost(p, uid) {
    return Promise.all([
      Repo.interactions.counts("post", p.id),
      Repo.interactions.state(uid, "post", p.id),
      Repo.comments.count(p.id),
      Repo.cookAlong.count(p.id),
      Repo.cookAlong.isOn(uid, p.id)
    ]).then(function (r) {
      return Object.assign({}, p, {
        likeCount: r[0].like, favCount: r[0].fav,
        liked: r[1].like, faved: r[1].fav, commentCount: r[2],
        cookCount: r[3], cooked: r[4]
      });
    });
  }

  function applyFilters(items) {
    return items.filter(function (it) {
      var d = it.data;
      if (state.type !== "all") {
        if (state.type === "post" && it.kind !== "post") return false;
        if (state.type !== "post" && (it.kind !== "recipe" || d.type !== state.type)) return false;
      }
      if (state.tag && (d.tags || []).indexOf(state.tag) < 0) return false;
      if (state.cuisine && (d.cuisine || "家常菜") !== state.cuisine) return false;
      if (state.q) {
        var a = authorOf(d.authorId).nickname;
        var hay = it.kind === "post"
          ? [d.dish, d.text, d.cuisine, (d.tags || []).join(" "), a].join(" ")
          : [d.title, d.intro, d.cuisine, (d.tags || []).join(" "), (d.ingredients || []).map(function (i) { return i.name; }).join(" "), a].join(" ");
        if (hay.toLowerCase().indexOf(state.q.toLowerCase()) < 0) return false;
      }
      return true;
    });
  }

  function render() {
    var items = applyFilters(state.items);
    var note = document.getElementById("cmSearchNote");
    if (state.q) {
      note.hidden = false;
      note.textContent = "搜索「" + state.q + "」，找到 " + items.length + " 条结果";
    } else {
      note.hidden = true;
    }

    if (!items.length) {
      listBox.className = "";
      listBox.innerHTML = state.q
        ? UIx.emptyState("没搜到相关的内容", "换一个菜名、食材或作者试试")
        : UIx.emptyState("这里还空着", "换个分类看看，或者去发布第一条内容");
      return;
    }

    listBox.className = "cm2-list";
    listBox.innerHTML = items.map(function (it) {
      return it.kind === "post" ? postCard(it.data) : recipeRow(it.data);
    }).join("");
  }

  function bindEvents() {
    listBox.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-act]");
      if (!btn) return;
      var card = e.target.closest(".post-card");
      if (!card) return;
      var id = card.getAttribute("data-id");
      var act = btn.getAttribute("data-act");

      if (!requireLogin()) return;

      if (act === "like" || act === "fav") {
        var post = findPost(id);
        if (!post) return;
        Repo.interactions.toggle(Auth.userId(), "post", id, post.authorId, act === "like" ? "like" : "fav").then(function (r) {
          return decoratePost(post, Auth.userId()).then(function (np) {
            replacePost(np);
          });
        }).catch(function (e) { UIx.toast(e.message, "err"); });
      } else if (act === "cook") {
        var p2 = findPost(id);
        Repo.cookAlong.toggle("post", id).then(function (r) {
          return decoratePost(p2, Auth.userId()).then(function (np) {
            replacePost(np);
            UIx.toast(r.on ? "已记下：这道菜你要照着做，作者会收到消息" : "已取消照着做", "ok");
          });
        }).catch(function (e) { UIx.toast(e.message, "err"); });
      } else if (act === "del") {
        if (!confirm("删除这条动态？删除后无法恢复。")) return;
        Repo.posts.remove(id).then(function () {
          UIx.toast("已删除");
          load();
        }).catch(function (e) { UIx.toast(e.message, "err"); });
      } else if (act === "comment") {
        openComments(id);
      } else if (act === "share") {
        UIx.copyText(location.origin + location.pathname + "?post=" + encodeURIComponent(id)).then(function (ok) {
          UIx.toast(ok ? "链接已复制" : "复制失败，可手动复制地址", ok ? "ok" : "err");
        });
      }
    });
  }

  function findPost(id) {
    var it = state.items.filter(function (x) { return x.kind === "post" && x.data.id === id; })[0];
    return it ? it.data : null;
  }

  function replacePost(np) {
    state.items.forEach(function (x, i) {
      if (x.kind === "post" && x.data.id === np.id) state.items[i].data = np;
    });
    var card = listBox.querySelector('.post-card[data-id="' + np.id + '"]');
    if (card) {
      var like = card.querySelector('[data-act=like]');
      var fav = card.querySelector('[data-act=fav]');
      var cm = card.querySelector('[data-act=comment]');
      var cook = card.querySelector('[data-act=cook]');
      if (like) { like.innerHTML = "♥ " + np.likeCount; like.classList.toggle("on", np.liked); }
      if (fav) { fav.innerHTML = np.faved ? "★ 已收藏" : "☆ 收藏"; fav.classList.toggle("on", np.faved); }
      if (cm) cm.innerHTML = "💬 " + np.commentCount;
      if (cook) { cook.innerHTML = "🍳 照着做 " + (np.cookCount || 0); cook.classList.toggle("on", np.cooked); }
    } else {
      render();
    }
  }

  function openComments(postId) {
    state.openPost = postId;
    document.getElementById("postCommentModal").hidden = false;
    document.body.style.overflow = "hidden";
    renderPostComments();
  }
  function closeComments() {
    document.getElementById("postCommentModal").hidden = true;
    document.body.style.overflow = "";
    state.openPost = null;
  }
  function renderPostComments() {
    var box = document.getElementById("postComments");
    UIx.loadingState && (box.innerHTML = UIx.loadingState("正在看评论…"));
    Repo.comments.list(state.openPost).then(function (arr) {
      if (!arr.length) {
        box.innerHTML = UIx.emptyState("还没有人评论", "来说第一句吧");
        return;
      }
      box.innerHTML = '<div class="cmt-list">' + arr.map(function (c) {
        var u = authorOf(c.userId);
        return '<div class="cmt"><span class="cmt-ava">' + UIx.esc(u.nickname.slice(0, 1)) + "</span>" +
          '<div class="cmt-body"><div class="cmt-name">' + UIx.esc(u.nickname) +
          '<span class="cmt-time">' + UIx.fmtTime(c.createdAt) + "</span></div>" +
          '<div class="cmt-text">' + UIx.esc(c.text) + "</div></div></div>";
      }).join("") + "</div>";
    });
  }

  function renderTags() {
    chipsBox.innerHTML = '<button type="button" data-tag="" class="' + (!state.tag ? "on" : "") + '">全部话题</button>' +
      TAGS.map(function (t) {
        return '<button type="button" data-tag="' + UIx.esc(t) + '" class="' + (state.tag === t ? "on" : "") + '">#' + UIx.esc(t) + "</button>";
      }).join("");
  }

  function renderCuisine() {
    if (!cuisineBox || !window.Cuisine) return;
    var present = {};
    state.items.forEach(function (it) {
      present[it.data.cuisine || "家常菜"] = 1;
    });
    var list = Cuisine.LIST.filter(function (c) { return present[c]; });
    if (!list.length) { cuisineBox.innerHTML = ""; return; }
    cuisineBox.innerHTML = '<button type="button" data-cuisine="" class="' + (!state.cuisine ? "on" : "") + '">全部菜系</button>' +
      list.map(function (c) {
        return '<button type="button" data-cuisine="' + UIx.esc(c) + '" class="' + (state.cuisine === c ? "on" : "") + '">' + UIx.esc(c) + "</button>";
      }).join("");
  }

  function load() {
    listBox.className = "";
    listBox.innerHTML = UIx.loadingState("正在端上来看…");
    var uid = Auth.userId();
    Promise.all([
      Repo.recipes.list({ userId: uid, limit: 100 }),
      Repo.posts.list({}),
      Repo.users.all()
    ]).then(function (r) {
      var users = {};
      r[2].forEach(function (u) { users[u.id] = u; });
      state.users = users;

      var recipeItems = r[0].map(function (x) { return { kind: "recipe", createdAt: x.createdAt, data: x }; });
      return Promise.all(r[1].map(function (p) { return decoratePost(p, uid); })).then(function (posts) {
        var postItems = posts.map(function (x) { return { kind: "post", createdAt: x.createdAt, data: x }; });
        state.items = recipeItems.concat(postItems).sort(function (a, b) { return b.createdAt - a.createdAt; });
        renderCuisine();
        render();
      });
    });
  }

  function bind() {
    tabsBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-type]");
      if (!b) return;
      state.type = b.getAttribute("data-type");
      Array.prototype.forEach.call(tabsBox.children, function (x) { x.classList.toggle("on", x === b); });
      render();
    });

    chipsBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tag]");
      if (!b) return;
      state.tag = b.getAttribute("data-tag") || "";
      renderTags();
      render();
    });

    if (cuisineBox) cuisineBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cuisine]");
      if (!b) return;
      state.cuisine = b.getAttribute("data-cuisine") || "";
      renderCuisine();
      render();
    });

    document.getElementById("postCommentModal").addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) closeComments();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !document.getElementById("postCommentModal").hidden) closeComments();
    });

    document.getElementById("postCommentForm").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!requireLogin() || !state.openPost) return;
      var input = document.getElementById("postCommentInput");
      var text = input.value.trim();
      if (!text) return;
      var pid = state.openPost;
      Repo.comments.add({
        id: UIx.uid("c-"), targetId: pid, userId: Auth.userId(),
        parentId: "", text: text, createdAt: Date.now()
      }).then(function () {
        var post = findPost(pid);
        if (post && post.authorId !== Auth.userId()) {
          Repo.notifications.add(post.authorId, "comment", "评论了你的动态", "post", pid);
        }
        input.value = "";
        renderPostComments();
        return decoratePost(post, Auth.userId()).then(replacePost);
      });
    });

    bindEvents();
  }

  function init() {
    listBox = document.getElementById("cmList");
    tabsBox = document.getElementById("cmTabs");
    chipsBox = document.getElementById("cmTags");
    cuisineBox = document.getElementById("cmCuisine");

    var q = /[?&]q=([^&]*)/.exec(location.search);
    if (q) state.q = decodeURIComponent(q[1].replace(/\+/g, " "));

    var post = /[?&]post=([^&]+)/.exec(location.search);
    renderTags();
    bind();
    Repo.ready.then(load).then(function () {
      if (post) {
        var id = decodeURIComponent(post[1]);
        setTimeout(function () {
          var el = listBox.querySelector('.post-card[data-id="' + id + '"]');
          if (!el) return;
          el.style.boxShadow = "0 0 0 3px rgba(226,88,43,.45)";
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 300);
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
