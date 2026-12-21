/* ===== 百家小灶 · 个人中心 ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var tab = "posts";
  var mode = "login";
  var viewingUser = "";
  var pendingAvatar = null;
  var wantAI = false;

  var TAB_DEF = [
    { key: "posts", label: "我的发布" },
    { key: "drafts", label: "草稿箱" },
    { key: "favs", label: "我的收藏" },
    { key: "likes", label: "我点赞的" },
    { key: "following", label: "关注" },
    { key: "fans", label: "粉丝" },
    { key: "notifications", label: "通知" }
  ];

  var currentProfile = null;

  function isFriend(a, b) {
    if (!a || !b || a === b) return false;
    var list = (Repo.state().interactions || []);
    var ab = list.some(function (x) { return x.kind === "follow" && x.userId === a && x.targetId === b; });
    var ba = list.some(function (x) { return x.kind === "follow" && x.userId === b && x.targetId === a; });
    return ab && ba;
  }

  function canViewCollection(user, kind, me) {
    if (!user || !me) return false;
    if (user.id === me.id) return true;
    var mode = kind === "like" ? (user.privacyLikes || "friends") : (user.privacyFavs || "private");
    if (mode === "public") return true;
    if (mode === "friends") return isFriend(me.id, user.id);
    return false;
  }

  function visibleTabs(user, isSelf, me) {
    if (isSelf) return TAB_DEF;
    var out = [{ key: "posts", label: "TA 的发布" }];
    if (canViewCollection(user, "like", me)) out.push({ key: "likes", label: "TA 点赞的" });
    if (canViewCollection(user, "fav", me)) out.push({ key: "favs", label: "TA 的收藏" });
    return out;
  }

  function nextUrl() {
    var m = /[?&]next=([^&]+)/.exec(location.search);
    if (!m) return "community.html";
    var n = decodeURIComponent(m[1]);
    if (/^[a-z0-9_-]+\.html/i.test(n)) return n;
    return "community.html";
  }

  /* ---------- 未登录 ---------- */
  function renderAuth() {
    root.innerHTML = '<div class="auth-wrap">' +
      '<h2 style="font-size:22px;font-weight:800;text-align:center">欢迎回到小灶</h2>' +
      '<p style="text-align:center;font-size:12.5px;color:var(--bj-ink-soft);margin:6px 0 18px">账号存在服务器上，电脑和手机用同一个账号登录，打卡和发布都会同步</p>' +
      '<div class="auth-tabs" id="authTabs">' +
        '<button type="button" data-mode="login" class="' + (mode === "login" ? "on" : "") + '">登录</button>' +
        '<button type="button" data-mode="reg" class="' + (mode === "reg" ? "on" : "") + '">注册</button>' +
      "</div>" +
      '<form id="authForm">' +
        '<div class="bj-field"><label for="auName">账号</label><input class="bj-input" id="auName" autocomplete="username" placeholder="3-20 位字母、数字或下划线"></div>' +
        '<div class="bj-field" id="nickField" ' + (mode === "reg" ? "" : "hidden") + '><label for="auNick">昵称</label><input class="bj-input" id="auNick" maxlength="12" placeholder="别人怎么称呼你"></div>' +
        '<div class="bj-field" id="cityField" ' + (mode === "reg" ? "" : "hidden") + '><label for="auCity">所在城市 <small>用来看天气，给今天建议</small></label><input class="bj-input" id="auCity" maxlength="12" placeholder="如：武汉"></div>' +
        '<div class="bj-field"><label for="auPass">密码</label><input class="bj-input" id="auPass" type="password" autocomplete="current-password" placeholder="至少 6 位"></div>' +
        '<p class="auth-err" id="authErr"></p>' +
        '<button class="bj-btn bj-btn-primary" type="submit" style="width:100%">' + (mode === "login" ? "登录" : "注册并登录") + "</button>" +
      "</form>" +
      '<div class="auth-demo">演示账号：<b>demo</b> / <b>123456</b><br>' +
        '<button type="button" class="auth-link" id="auServer">连不上服务器？点这里设置地址</button></div>' +
      '<div class="auth-net" id="auNetStatus">正在检查服务器连接…</div>' +
      (API.isNative()
        ? '<div class="auth-net">当前服务器：<b>' + UIx.esc(API.base) + "</b>" +
          '<button type="button" class="auth-link" id="auServer2">改地址</button></div>'
        : "") +
    "</div>";

    document.getElementById("authTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-mode]");
      if (!b) return;
      mode = b.getAttribute("data-mode");
      renderAuth();
    });

    document.getElementById("authForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = document.getElementById("auName").value.trim();
      var pass = document.getElementById("auPass").value;
      var nick = document.getElementById("auNick") ? document.getElementById("auNick").value.trim() : "";
      var cityEl = document.getElementById("auCity");
      var city = cityEl ? cityEl.value.trim() : "";
      var errEl = document.getElementById("authErr");
      errEl.textContent = "";
      if (!name || !pass) { errEl.textContent = "账号和密码都要填"; return; }
      var btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = "连接中…";
      var p = mode === "login"
        ? Auth.login(name, pass)
        : Auth.register({ username: name, password: pass, nickname: nick, city: city || "武汉" });
      p.then(function (u) {
        mode = "login";
        UIx.toast("欢迎，" + u.nickname, "ok");
        return Repo.sync().catch(function () { return null; }).then(function () {
          render();
          if (wantAI && !/[?&]next=/.test(location.search)) setTimeout(openAI, 500);
          if (/[?&]next=/.test(location.search)) {
            setTimeout(function () { location.href = nextUrl(); }, 400);
          }
        });
      }).catch(function (err) {
        errEl.textContent = err.message;
        updateAuthNet();
        btn.disabled = false;
        btn.textContent = mode === "login" ? "登录" : "注册并登录";
      });
    });

    var sv = document.getElementById("auServer");
    if (sv) sv.onclick = openServer;
    var sv2 = document.getElementById("auServer2");
    if (sv2) sv2.onclick = openServer;
    updateAuthNet();
    Auth.ready.then(updateAuthNet);
  }

  function updateAuthNet() {
    var el = document.getElementById("auNetStatus");
    if (!el) return;
    var st = API.status();
    if (st.online === false) {
      el.innerHTML = "<b>连不上服务器</b>：云端服务可能正在重启，或当前网络无法访问服务器。" +
        "登录/注册需要联网；已登录用户会先显示本机上次同步的内容。" +
        '<button type="button" class="auth-link" id="auRetry">重试连接</button>';
      var r = document.getElementById("auRetry");
      if (r) r.onclick = function () {
        el.textContent = "正在重试…";
        API.ping().then(updateAuthNet).catch(updateAuthNet);
      };
      return;
    }
    if (st.online === true) {
      el.innerHTML = "服务器已连接。账号数据保存在云端，电脑端和手机端可用同一账号同时在线。";
      return;
    }
    el.textContent = "正在检查服务器连接…";
  }

  /* ---------- 已登录：资料头 ---------- */
  function headHTML(me, stats, isSelf) {
    return '<div class="pf-head">' +
      '<span class="pf-ava">' + (me.avatar
        ? '<img src="' + UIx.esc(me.avatar) + '" alt="' + UIx.esc(me.nickname) + '">'
        : UIx.esc((me.nickname || "我").slice(0, 1))) + "</span>" +
      "<div><div class=\"pf-name\">" + UIx.esc(me.nickname) + "</div>" +
        '<div class="pf-bio">' + UIx.esc(me.bio || "还没写简介，先去做顿饭吧") + "</div>" +
        '<div class="pf-chips">' +
          (me.taste ? '<span class="bj-tag">口味 · ' + UIx.esc(me.taste) + "</span>" : "") +
          (me.avoid ? '<span class="bj-tag">忌口 · ' + UIx.esc(me.avoid) + "</span>" : "") +
          (me.gear ? '<span class="bj-tag bj-tag-green">灶具 · ' + UIx.esc(me.gear) + "</span>" : "") +
        "</div>" +
      "</div>" +
      '<div class="pf-stats">' +
        '<div class="pf-stat"><b>' + stats.recipeCount + "</b><span>发布</span></div>" +
        '<div class="pf-stat"><b>' + stats.likesReceived + "</b><span>获赞</span></div>" +
        '<div class="pf-stat"><b>' + stats.favsReceived + "</b><span>被收藏</span></div>" +
        '<div class="pf-stat"><b>' + stats.streak + "</b><span>连续下厨</span></div>" +
      "</div>" +
      (isSelf ? '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="pfAI">AI 模型</button>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pfEdit">编辑资料</button>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pfServer">服务器地址</button>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pfLogout">退出</button>' +
      "</div>" : "") +
      (isSelf ? '<div class="pf-quick">' +
        '<a href="index.html">我的灶台</a>' +
        '<a href="history.html">浏览历史</a>' +
        '<a href="report.html">月度报告</a>' +
        '<a href="messages.html">消息</a>' +
        '<a href="achievements.html">我的称号</a>' +
        '<a href="recognize.html">拍食材</a>' +
        '<button type="button" id="pfFeedback">反馈意见</button>' +
        '<button type="button" id="pfTour">新手指南</button>' +
      "</div>" : "") +
    "</div>";
  }

  /* ---------- 列表项 ---------- */
  function recipeItem(r, ops) {
    return '<div class="pf-item" data-rid="' + r.id + '">' +
      '<div class="pf-item-cover" style="background-image:url(\'' + UIx.esc(r.cover || "") + '\')"></div>' +
      '<div class="pf-item-body"><b>' + UIx.esc(r.title) + "</b>" +
        "<span>" + (r.type === "video" ? "视频 · " : "图文 · ") + (r.draft ? "草稿" : UIx.fmtTime(r.createdAt)) +
        " · ♥ " + (r.likeCount || 0) + "</span></div>" +
      '<div class="pf-item-ops">' + ops + "</div></div>";
  }

  function userItem(u, followed) {
    return '<div class="pf-item" data-uid="' + u.id + '">' +
      '<span class="pc-ava" style="width:42px;height:42px;flex:0 0 42px;font-size:16px">' + UIx.esc(u.nickname.slice(0, 1)) + "</span>" +
      '<div class="pf-item-body"><b>' + UIx.esc(u.nickname) + "</b><span>" + UIx.esc(u.bio || "灶友") + "</span></div>" +
      '<div class="pf-item-ops"><a href="profile.html?user=' + encodeURIComponent(u.id) + '">主页</a>' +
      '<button type="button" data-follow="' + u.id + '" data-followed="' + (followed ? "1" : "0") + '">' + (followed ? "取关" : "回关") + "</button></div></div>";
  }

  function emptyByTab() {
    var map = {
      posts: ["还没有发布过内容", "发布第一篇教程，让大家看看你的火候"],
      drafts: ["草稿箱空的", "写了一半也没关系，会自动存到这里"],
      favs: ["收藏夹空的", "看到想学的菜，点一下收藏"],
      likes: ["还没点过赞", "遇到合口味的就点个赞"],
      following: ["还没关注谁", "去社区看看，遇到会做饭的就关注"],
      fans: ["还没有粉丝", "多发几篇，慢慢就有人来了"],
      notifications: ["没有新通知", "有人点赞评论时会出现在这里"]
    };
    return map[tab] || ["这里空着", ""];
  }

  /* ---------- 列表渲染 ---------- */
  function renderTab() {
    var box = document.getElementById("pfList");
    box.innerHTML = UIx.loadingState("正在翻你的小灶…");
    var me = Auth.current();
    var isSelf = !viewingUser || viewingUser === me.id;
    var uid = viewingUser || me.id;

    if (tab === "posts") {
      return Repo.recipes.list({ authorId: uid, userId: me.id }).then(function (arr) {
        if (!arr.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        box.innerHTML = arr.map(function (r) {
          return recipeItem(r, '<a href="recipe.html?id=' + encodeURIComponent(r.id) + '">查看</a>' +
            (r.mine ? '<a href="publish.html?id=' + encodeURIComponent(r.id) + '">编辑</a>' : ""));
        }).join("");
      });
    }

    if (tab === "drafts") {
      return Repo.recipes.drafts(me.id).then(function (arr) {
        if (!arr.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        box.innerHTML = arr.map(function (r) {
          return recipeItem(Object.assign({ likeCount: 0 }, r),
            '<a href="publish.html?id=' + encodeURIComponent(r.id) + '">继续编辑</a>' +
            '<button type="button" data-del-recipe="' + r.id + '">删除</button>');
        }).join("");
      });
    }

    if (tab === "favs" || tab === "likes") {
      var kind = tab === "favs" ? "fav" : "like";
      if (!isSelf && currentProfile && !canViewCollection(currentProfile, kind, me)) {
        box.innerHTML = UIx.emptyState("这部分没有公开", "TA 设置了仅互关好友或自己可见");
        return;
      }
      return Repo.interactions.mine(uid, kind).then(function (rows) {
        var ids = rows.map(function (x) { return x.targetId; });
        if (!ids.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        return Promise.all(ids.map(function (id) { return Repo.recipes.get(id, me.id); })).then(function (list) {
          var valid = list.filter(function (x) { return !!x; });
          if (!valid.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
          box.innerHTML = valid.map(function (r) {
            return recipeItem(r, '<a href="recipe.html?id=' + encodeURIComponent(r.id) + '">查看</a>' +
              '<button type="button" data-untoggle="' + kind + '" data-target="' + r.id + '">' +
              (kind === "fav" ? "取消收藏" : "取消点赞") + "</button>");
          }).join("");
        });
      });
    }

    if (tab === "following") {
      return Repo.interactions.mine(me.id, "follow").then(function (rows) {
        if (!rows.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        return Promise.all(rows.map(function (r) { return Repo.users.get(r.targetId); })).then(function (users) {
          box.innerHTML = users.filter(Boolean).map(function (u) { return userItem(u, true); }).join("");
        });
      });
    }

    if (tab === "fans") {
      return Repo.interactions.received(me.id, "follow").then(function (rows) {
        if (!rows.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        return Promise.all(rows.map(function (r) {
          return Promise.all([Repo.users.get(r.userId), Repo.interactions.isOn(me.id, "follow", r.userId)]);
        })).then(function (pairs) {
          box.innerHTML = pairs.filter(function (p) { return p[0]; }).map(function (p) { return userItem(p[0], p[1]); }).join("");
        });
      });
    }

    if (tab === "notifications") {
      return Repo.notifications.list(me.id).then(function (arr) {
        if (!arr.length) return (box.innerHTML = UIx.emptyState(emptyByTab()[0], emptyByTab()[1]));
        box.innerHTML = '<div style="display:flex;justify-content:flex-end;margin-bottom:8px">' +
          '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pfReadAll">全部标为已读</button></div>' +
          arr.map(function (n) {
            return '<div class="notif ' + (n.read ? "" : "unread") + '">' +
              '<span class="notif-dot" ' + (n.read ? "hidden" : "") + "></span>" +
              '<div class="notif-body">' + UIx.esc(n.text) +
              '<div class="notif-time">' + UIx.fmtTime(n.createdAt) + "</div></div></div>";
          }).join("");
        var btn = document.getElementById("pfReadAll");
        if (btn) btn.onclick = function () {
          Repo.notifications.markAllRead(me.id).then(function () { renderTab(); Shell.refresh(); });
        };
      });
    }
  }

  /* ---------- 主渲染 ---------- */
  function render() {
    var me = Auth.current();
    if (!me) {
      mode = "login";
      viewingUser = "";
      renderAuth();
      return;
    }

    if (!viewingUser && /[#]notifications/.test(location.hash)) tab = "notifications";

    if (viewingUser) {
      Repo.users.get(viewingUser).then(function (u) {
        if (!u) {
          root.innerHTML = UIx.emptyState("没有找到这位灶友", "可能链接不对");
          return;
        }
        paint(u, false);
      });
      return;
    }
    paint(me, true);
  }

  function paint(user, isSelf) {
    var me = Auth.current();
    currentProfile = user;
    var tabs = visibleTabs(user, isSelf, me);
    if (!tabs.some(function (t) { return t.key === tab; })) tab = "posts";
    var hiddenNote = !isSelf && (!canViewCollection(user, "like", me) || !canViewCollection(user, "fav", me))
      ? '<p class="pf-privacy-note">TA 设置了部分点赞 / 收藏仅互关好友或自己可见</p>' : "";
    root.innerHTML = headHTML(user, { recipeCount: 0, likesReceived: 0, favsReceived: 0, streak: 0 }, isSelf) +
      '<div class="pf-tabs" id="pfTabs">' + tabs.map(function (t) {
        return '<button type="button" data-tab="' + t.key + '" class="' + (tab === t.key ? "on" : "") + '">' + t.label + "</button>";
      }).join("") + "</div>" + hiddenNote +
      '<div class="pf-list" id="pfList"></div>';

    document.getElementById("pfTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (!b) return;
      tab = b.getAttribute("data-tab");
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      renderTab();
    });

    bindHead(isSelf);
    Repo.stats(user.id).then(function (s) {
      var wrap = root.querySelector(".pf-head");
      if (wrap) wrap.outerHTML = headHTML(user, s, isSelf);
      bindHead(isSelf);
      bindList();
      renderTab();
    });
  }

  function bindHead(isSelf) {
    if (!isSelf) return;
    var e = document.getElementById("pfEdit");
    var l = document.getElementById("pfLogout");
    var s = document.getElementById("pfServer");
    var a = document.getElementById("pfAI");
    var fb = document.getElementById("pfFeedback");
    if (e) e.onclick = openEdit;
    if (s) s.onclick = openServer;
    if (a) a.onclick = openAI;
    if (fb) fb.onclick = function () {
      if (window.Shell && Shell.openFeedback) Shell.openFeedback();
      else UIx.toast("反馈窗口还没加载好，刷新再试");
    };
    var t = document.getElementById("pfTour");
    if (t) t.onclick = function () {
      if (window.Tour) Tour.open();
      else UIx.toast("引导还没加载好，刷新一下再试");
    };
    if (l) l.onclick = function () {
      if (!confirm("确定退出登录吗？")) return;
      Auth.logout().then(function () {
        mode = "login";
        viewingUser = "";
        tab = "posts";
        ["editModal", "serverModal", "aiModal"].forEach(function (id) {
          var m = document.getElementById(id);
          if (m) m.hidden = true;
        });
        UIx.toast("已退出", "ok");
        render();
      });
    };
  }

  function bindList() {
    var box = document.getElementById("pfList");
    box.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del-recipe]");
      var unt = e.target.closest("[data-untoggle]");
      var fol = e.target.closest("[data-follow]");

      if (del) {
        if (!confirm("删除后无法恢复，确定删除吗？")) return;
        Repo.recipes.remove(del.getAttribute("data-del-recipe")).then(function () {
          UIx.toast("已删除");
          render();
        });
      }

      if (unt) {
        var kind = unt.getAttribute("data-untoggle");
        var target = unt.getAttribute("data-target");
        Repo.recipes.get(target, Auth.userId()).then(function (r) {
          Repo.interactions.toggle(Auth.userId(), "recipe", target, r ? r.authorId : "", kind).then(function () {
            renderTab();
          });
        });
      }

      if (fol) {
        var uid = fol.getAttribute("data-follow");
        Repo.interactions.toggle(Auth.userId(), "user", uid, uid, "follow").then(function (r) {
          fol.textContent = r.on ? "取关" : "回关";
          fol.setAttribute("data-followed", r.on ? "1" : "0");
          if (tab === "following") renderTab();
        });
      }
    });
  }

  /* ---------- 服务器地址（默认已指向云端） ---------- */
  function openServer() {
    var m = document.getElementById("serverModal");
    if (!m) return;
    document.getElementById("svBase").value = API.base || "";
    document.getElementById("svMsg").textContent = "";
    m.hidden = false;
    API.serverInfo().then(function (info) {
      var online = info.online ? "。当前有 " + info.online + " 位灶友在线" : "";
      document.getElementById("svHint").textContent =
        "当前为云端版 v1.6.2：默认已连接云端服务器 http://8.162.5.220:8787，无需手动填写；如连不上可点「恢复默认（云端）」" + online;
    }).catch(function () {
      document.getElementById("svHint").textContent = "当前连不上云端服务器，可点「恢复默认（云端）」后重试";
    });
  }

  function bindServer() {
    var m = document.getElementById("serverModal");
    if (!m) return;
    m.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) m.hidden = true;
    });
    document.getElementById("svSave").onclick = function () {
      var v = document.getElementById("svBase").value.trim();
      var msg = document.getElementById("svMsg");
      if (!/^https?:\/\//.test(v)) { msg.textContent = "要以 http:// 或 https:// 开头"; return; }
      API.setBase(v);
      msg.textContent = "正在测试连接…";
      var btn = this;
      btn.disabled = true;
      API.ping().then(function () {
        msg.textContent = "连接成功，正在重新加载…";
        setTimeout(function () { location.reload(); }, 600);
      }).catch(function (e) {
        msg.textContent = "连不上：" + e.message + "（请检查网络或服务器地址）";
        btn.disabled = false;
      });
    };
    var resetBtn = document.getElementById("svReset");
    if (resetBtn) resetBtn.onclick = function () {
      var msg = document.getElementById("svMsg");
      API.resetBase();
      document.getElementById("svBase").value = API.base || "";
      msg.textContent = "已恢复默认云端地址，正在测试连接…";
      API.ping().then(function () {
        msg.textContent = "连接成功，正在重新加载…";
        setTimeout(function () { location.reload(); }, 600);
      }).catch(function (e) {
        msg.textContent = "已恢复默认地址，但暂时连不上：" + e.message;
      });
    };
  }

  /* ---------- 编辑资料 ---------- */
  function cropSquare(file, size) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var side = Math.min(img.width, img.height);
          var sx = (img.width - side) / 2;
          var sy = (img.height - side) / 2;
          var cv = document.createElement("canvas");
          cv.width = size; cv.height = size;
          cv.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, size, size);
          URL.revokeObjectURL(url);
          var q = 0.86, data = cv.toDataURL("image/webp", q);
          while (data.length > 120 * 1024 && q > 0.5) {
            q -= 0.1;
            data = cv.toDataURL("image/webp", q);
          }
          resolve(data);
        } catch (e) { reject(new Error("图片处理失败，换一张试试")); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("图片读取失败，换一张试试")); };
      img.src = url;
    });
  }

  function previewAvatar() {
    var el = document.getElementById("edAvaPreview");
    if (!el) return;
    if (pendingAvatar) {
      el.innerHTML = '<img src="' + UIx.esc(pendingAvatar) + '" alt="头像">';
      el.classList.add("has");
    } else {
      el.textContent = "无";
      el.classList.remove("has");
    }
  }

  function openEdit() {
    var me = Auth.current();
    pendingAvatar = me.avatar || null;
    previewAvatar();
    document.getElementById("edNick").value = me.nickname || "";
    document.getElementById("edBio").value = me.bio || "";
    document.getElementById("edTaste").value = me.taste || "标准";
    document.getElementById("edGear").value = me.gear || "";
    document.getElementById("edAvoid").value = me.avoid || "";
    document.getElementById("edPrivLikes").value = me.privacyLikes || "friends";
    document.getElementById("edPrivFavs").value = me.privacyFavs || "private";
    document.getElementById("edErr").textContent = "";
    document.getElementById("editModal").hidden = false;
  }

  function bindEdit() {
    var modal = document.getElementById("editModal");
    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) modal.hidden = true;
    });
    document.getElementById("edAvaFile").addEventListener("change", function (e) {
      var f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      document.getElementById("edErr").textContent = "正在处理头像…";
      cropSquare(f, 240).then(function (data) {
        pendingAvatar = data;
        previewAvatar();
        document.getElementById("edErr").textContent = "";
      }).catch(function (err) {
        document.getElementById("edErr").textContent = err.message;
      });
    });
    var edAI = document.getElementById("edAI");
    if (edAI) edAI.onclick = function () {
      modal.hidden = true;
      openAI();
    };
    document.getElementById("edSave").onclick = function () {
      Auth.updateProfile({
        nickname: document.getElementById("edNick").value.trim(),
        bio: document.getElementById("edBio").value.trim(),
        taste: document.getElementById("edTaste").value,
        gear: document.getElementById("edGear").value.trim(),
        avoid: document.getElementById("edAvoid").value.trim(),
        privacyLikes: document.getElementById("edPrivLikes").value,
        privacyFavs: document.getElementById("edPrivFavs").value,
        avatar: pendingAvatar || ""
      }).then(function () {
        modal.hidden = true;
        UIx.toast("资料已保存", "ok");
        render();
        Shell.refresh();
      }).catch(function (e) {
        document.getElementById("edErr").textContent = e.message;
      });
    };
  }

  /* ---------- AI 模型设置 ---------- */
  /* 64×64 纯色测试图：用于「测试连接」同时验证看图模型是否可用 */
  var AI_TEST_IMG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAeklEQVR4nO3PUQkAIBTAwBfMJCY2liH8OITBAtzm7PV1wwUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWPHYB3o3hPCteissAAAAASUVORK5CYII=";

  function aiMsg(text, ok) {
    var el = document.getElementById("aiMsg");
    if (!el) return;
    el.textContent = text || "";
    el.style.color = ok ? "#4c7a3f" : "#b3372a";
  }

  function openAI() {
    var modal = document.getElementById("aiModal");
    if (!modal) return;
    modal.hidden = false;
    document.getElementById("aiKey").value = "";
    aiMsg("", true);
    document.getElementById("aiNow").textContent = "正在读取模型配置…";
    if (!window.AIClient) { document.getElementById("aiNow").textContent = "AI 组件还没加载好，刷新再试"; return; }
    AIClient.config(true).then(function (c) {
      var mine = c.mine || {};
      var server = c.server || {};
      document.getElementById("aiBase").value = mine.base || server.base || "";
      document.getElementById("aiModel").value = mine.model || server.model || "";
      var text;
      if (mine.hasKey) {
        text = "当前使用：我自己的模型" + (mine.model ? "（" + mine.model + "）" : "") +
          "；建议使用支持看图的模型（如 Qwen/Qwen3-VL-32B-Instruct），否则看图会回退本地识别";
      } else if (server.configured) {
        text = "当前使用：站长提供的默认模型（看图 " + (server.model || "") +
          "，文字 " + (server.textModel || server.model || "") + "）；填自己的 Key 可换成自己的模型";
      } else {
        text = "还没有可用的模型，请填写自己的 API 地址、模型和 Key";
      }
      document.getElementById("aiNow").textContent = text;
    }).catch(function (e) {
      document.getElementById("aiNow").textContent = e.message || "读取失败";
    });
  }

  function saveAI(silent) {
    var base = document.getElementById("aiBase").value.trim();
    var model = document.getElementById("aiModel").value.trim();
    var key = document.getElementById("aiKey").value.trim();
    if (!base && !model && !key) {
      aiMsg("至少填写 API 地址、模型或 Key 中的一项");
      return Promise.reject(new Error("没有可保存的内容"));
    }
    var body = { base: base, model: model };
    if (key) body.apiKey = key;
    return API.request("/api/me/ai", { method: "PATCH", body: body }).then(function (r) {
      if (window.AIClient) AIClient.reset();
      document.getElementById("aiKey").value = "";
      if (window.CustomEvent) window.dispatchEvent(new CustomEvent("bj-ai-config-changed"));
      if (!silent) UIx.toast("AI 配置已加密保存", "ok");
      aiMsg("已保存。Key 只存在服务端，不会回传到页面。", true);
      if (r && r.mine) {
        document.getElementById("aiBase").value = r.mine.base || base;
        document.getElementById("aiModel").value = r.mine.model || model;
      }
      return r;
    }).catch(function (e) {
      if (!silent) aiMsg(e.message || "保存失败");
      throw e;
    });
  }

  function bindAI() {
    var modal = document.getElementById("aiModal");
    if (!modal) return;
    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) modal.hidden = true;
    });
    document.getElementById("aiSave").onclick = function () {
      saveAI(false).catch(function () {});
    };
    document.getElementById("aiClear").onclick = function () {
      if (!confirm("清除后，如果站长没有配置默认模型，AI 功能会暂时不可用。确定清除吗？")) return;
      API.request("/api/me/ai", { method: "PATCH", body: { clear: true, base: "", model: "" } }).then(function () {
        if (window.AIClient) AIClient.reset();
        if (window.CustomEvent) window.dispatchEvent(new CustomEvent("bj-ai-config-changed"));
        document.getElementById("aiKey").value = "";
        document.getElementById("aiBase").value = "";
        document.getElementById("aiModel").value = "";
        aiMsg("已清除我的配置", true);
        openAI();
      }).catch(function (e) { aiMsg(e.message || "清除失败"); });
    };
    document.getElementById("aiTest").onclick = function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = "连接中…";
      aiMsg("正在保存并测试文本模型…", true);
      var textOk = false;
      saveAI(true).then(function () {
        return AIClient.chat([{ role: "user", content: "只回复四个字：连接成功" }], { maxTokens: 30, temperature: 0 });
      }).then(function () {
        textOk = true;
        aiMsg("文本模型已连接，正在测试看图分析…", true);
        return AIClient.vision(AI_TEST_IMG, "只回复四个字：识别正常", { maxTokens: 20, temperature: 0, timeout: 90000 });
      }).then(function (r) {
        aiMsg("连接成功：文本与看图分析均可用（" + String(r.content || "").slice(0, 20) + "）", true);
        UIx.toast("模型连接成功（文本 + 看图）", "ok");
      }).catch(function (e) {
        if (textOk) {
          aiMsg("文本模型可用，但看图分析不可用：" + (e.message || "请检查模型是否支持图片") +
            "。请把模型名称改为支持看图的模型（如 Qwen/Qwen3-VL-32B-Instruct），或检查 Key 权限。");
        } else {
          aiMsg("连接失败：" + (e.message || "请检查地址、模型名和 Key"));
        }
      }).then(function () {
        btn.disabled = false;
        btn.textContent = "测试连接";
      });
    };
  }

  function init() {
    root = document.getElementById("pfRoot");
    wantAI = /[?&]ai=1/.test(location.search);
    var u = /[?&]user=([^&]+)/.exec(location.search);
    if (u) viewingUser = decodeURIComponent(u[1]);
    bindEdit();
    bindServer();
    bindAI();
    Auth.ready.then(function () {
      render();
      if (wantAI && Auth.isLoggedIn()) setTimeout(openAI, 600);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
