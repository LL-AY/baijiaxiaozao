/* 百家小灶 · 我的灶台（首页） */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var data = null;

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return "夜深了，还开火吗";
    if (h < 11) return "早上好，今天想吃什么";
    if (h < 14) return "中午好，给自己做一顿";
    if (h < 18) return "下午好，晚饭有主意了吗";
    return "晚上好，今天开火了吗";
  }

  function loginView() {
    root.innerHTML =
      '<section class="kt-hero"><div class="kt-greet"><h1>先登录，才有你的灶台</h1></div>' +
        '<p class="kt-headline">每个人有自己的打卡、口味和月报；电脑和手机用同一个账号，内容会同步。</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="bj-btn bj-btn-primary" href="profile.html?next=index.html">登录 / 注册</a>' +
        '<a class="bj-btn bj-btn-ghost" href="explore.html">先逛逛食材库</a></div>' +
        '<p class="ck-tip">演示账号：demo / 123456</p></section>' +
      dailyScience() +
      '<section class="kt-section"><div class="kt-sec-head"><h2>这里是怎样的一个 App</h2></div>' +
        '<div class="kt-actions" style="grid-template-columns:1fr 1fr">' +
          '<div class="kt-action">' + Shell.icon("camera") + '<div>拍食材<small>属性 · 禁忌 · 三种做法</small></div></div>' +
          '<div class="kt-action">' + Shell.icon("fire") + '<div>拍成品<small>打卡进我的灶台</small></div></div>' +
          '<div class="kt-action">' + Shell.icon("home") + '<div>月度报告<small>饮食与口味总结</small></div></div>' +
          '<div class="kt-action">' + Shell.icon("bell") + '<div>照着做<small>别人会收到消息</small></div></div>' +
        "</div></section>";
  }

  function syncBanner() {
    if (!Repo.error()) return "";
    return '<div class="sync-banner"><span>服务器连接失败，暂时看不到最新数据。</span>' +
      '<button type="button" id="ktRetry">重试</button></div>';
  }

  function dishCard(d) {
    return '<a class="kt-dish" href="recipe.html?id=' + encodeURIComponent(d.id) + '">' +
      '<span class="kt-dish-cover" style="background-image:url(\'' + UIx.esc(d.cover || "") + '\')"></span>' +
      '<span class="kt-dish-body"><b>' + UIx.esc(d.title) + "</b>" +
        '<span class="kt-dish-reason">' + UIx.esc(d.reason || "") + "</span>" +
        '<span class="kt-dish-meta">' + (d.minutes || 0) + " 分钟 · " + UIx.esc(d.difficulty || "") + " · 点开看做法</span>" +
      "</span></a>";
  }

  /* 今天知道一点：把食材科普和图片带回首页 */
  function dailyScience() {
    var foods = window.FOODS || [];
    if (!foods.length) return "";
    var now = new Date();
    var start = new Date(now.getFullYear(), 0, 0);
    var day = Math.floor((now - start) / 86400000);
    var pool = foods.filter(function (f) {
      return f.category === "药食同源" || f.category === "蔬菜" || f.category === "水果";
    });
    var f = pool[day % pool.length] || foods[day % foods.length];
    if (!f) return "";
    var img = (window.FOOD_IMG && window.FOOD_IMG[f.id]) || "";
    var q = encodeURIComponent(f.name);
    return '<section class="kt-section kt-science">' +
      '<div class="kt-sec-head"><h2>今天知道一点</h2>' +
        '<a href="explore.html?q=' + q + '">看完整词条 →</a></div>' +
      '<div class="kt-sci-body">' +
        (img ? '<img class="kt-sci-img" src="' + UIx.esc(img) + '" alt="' + UIx.esc(f.name) + '" loading="lazy" onerror="this.style.display=\'none\'">' : "") +
        "<div>" +
          "<b>" + UIx.esc(f.name) + " · " + UIx.esc(f.tendency) + "</b>" +
          '<p class="kt-sci-text">' + UIx.esc(f.efficacy) + "</p>" +
          '<p class="kt-sci-taboo">这些人要少吃：' + UIx.esc(f.taboos || "无特殊禁忌，适量即可") + "</p>" +
          '<div class="kt-sci-links">' +
            '<a href="explore.html#plant-section">植物知识</a>' +
            '<a href="explore.html#pairing-section">搭配宜忌</a>' +
            '<a href="explore.html#food-grid-section">食材库</a>' +
            '<a href="recognize.html">拍食材</a>' +
          "</div>" +
        "</div>" +
      "</div></section>";
  }

  function checkinCard(c) {
    return '<div class="kt-checkin" data-ck="' + c.id + '">' +
      '<button type="button" class="ck-del" data-del="' + c.id + '" aria-label="删除打卡">✕</button>' +
      (c.image ? '<img src="' + UIx.esc(c.image) + '" alt="' + UIx.esc(c.dish) + '" loading="lazy">' : "") +
      '<div class="ck-body"><b>' + UIx.esc(c.dish) + "</b><span>" + UIx.fmtTime(c.createdAt) + "</span></div></div>";
  }

  function feedItem(r) {
    var isPost = !!r.dish && !r.title;
    var title = isPost ? r.dish : r.title;
    var desc = isPost ? r.text : r.intro;
    var cover = isPost ? (r.images || [])[0] : r.cover;
    var href = isPost ? "community.html?post=" + r.id : "recipe.html?id=" + r.id;
    return '<a class="kt-feed-item" href="' + href + '">' +
      '<span class="cover" style="background-image:url(\'' + UIx.esc(cover || "") + '\')"></span>' +
      "<span><b>" + UIx.esc(title) + "</b><p>" + UIx.esc(desc || "") + "</p></span></a>";
  }

  function aiPlanHTML(plan, opts) {
    opts = opts || {};
    if (opts.loading) {
      return '<div class="kt-ai-loading"><span class="ui-spinner"></span> AI 正在调用本地工具并规划今日菜单…</div>';
    }
    if (opts.error) {
      return '<div class="kt-ai-error"><b>AI 规划失败：</b>' + UIx.esc(opts.error) +
        ' <button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="ktAiRetry">重试</button>' +
        ' <a class="bj-btn bj-btn-ghost bj-btn-sm" href="profile.html?ai=1">检查 AI 配置</a></div>';
    }
    if (!plan) {
      return '<div class="kt-ai-empty">结合你的口味、忌口、天气和本地食材规则，AI 会先决定调用哪些工具（查食材 / 搭配规则 / 营养计算 / 社区菜谱），再给出今天的菜谱与营养提醒。<br><span>需要登录并配置 AI 模型；未配置时可先去「我的 → AI 模型」。</span></div>';
    }
    var tools = (plan.tools_used || []).map(function (t) { return t.tool; }).join(" → ");
    return '<div class="kt-ai-result">' +
      (plan.summary ? '<p class="kt-ai-summary">' + UIx.esc(plan.summary) + "</p>" : "") +
      '<div class="kt-ai-meals">' + (plan.meals || []).map(function (m) {
        return '<div class="kt-ai-meal">' +
          '<div class="kt-ai-meal-head"><b>' + UIx.esc(m.name) + "</b><span>" + UIx.esc(m.cuisine) + " · " + (m.minutes || 20) + " 分钟</span></div>" +
          (m.reason ? '<p class="kt-ai-reason">' + UIx.esc(m.reason) + "</p>" : "") +
          (m.ingredients && m.ingredients.length ? '<p class="kt-ai-ing"><b>食材：</b>' + UIx.esc(m.ingredients.join("、")) + "</p>" : "") +
          (m.steps && m.steps.length ? '<ol class="kt-ai-steps">' + m.steps.map(function (s) { return "<li>" + UIx.esc(s) + "</li>"; }).join("") + "</ol>" : "") +
        "</div>";
      }).join("") + "</div>" +
      (plan.nutrition_note ? '<p class="kt-ai-note"><b>营养提醒：</b>' + UIx.esc(plan.nutrition_note) + "</p>" : "") +
      (plan.cautions && plan.cautions.length ? '<p class="kt-ai-caution"><b>注意：</b>' + UIx.esc(plan.cautions.join("；")) + "</p>" : "") +
      '<p class="kt-ai-meta">工具调用：' + (tools ? UIx.esc(tools) : "模型直接生成（未调用工具）") +
        (plan.model ? " · 模型 " + UIx.esc(plan.model) : "") +
        (plan.created_at && UIx.fmtTime ? " · " + UIx.esc(UIx.fmtTime(plan.created_at)) : "") + "</p>" +
    "</div>";
  }

  function mainView(today, checkins, stats, hotRecipes, posts) {
    var uid = Auth.userId();
    var month = new Date().getMonth() + 1;
    var thisMonth = checkins.filter(function (c) {
      var d = new Date(c.createdAt);
      return d.getMonth() === new Date().getMonth() && d.getFullYear() === new Date().getFullYear();
    });
    var dishCount = {};
    checkins.forEach(function (c) { dishCount[c.dish] = (dishCount[c.dish] || 0) + 1; });
    var topDish = Object.keys(dishCount).sort(function (a, b) { return dishCount[b] - dishCount[a]; })[0] || "还没开火";

    var weather = today && today.weather ? today.weather : { ok: false, desc: "" };
    var weatherText = weather.ok && weather.temp != null
      ? UIx.esc(weather.city) + " " + weather.temp + "℃ · " + UIx.esc(weather.desc)
      : "天气暂时取不到";

    root.innerHTML =
      syncBanner() +
      '<section class="kt-hero">' +
        '<div class="kt-greet"><h1>' + UIx.esc(greeting()) + "</h1>" +
          '<span class="kt-weather">☁ ' + weatherText + "</span></div>" +
        '<p class="kt-headline">' + UIx.esc(today && today.headline ? today.headline : "今天也给自己开一锅小灶") + "</p>" +
        '<div class="kt-dish-grid">' +
          ((today && today.dishes && today.dishes.length)
            ? today.dishes.map(dishCard).join("")
            : '<div class="ui-empty" style="padding:10px"><p class="ui-empty-title">今天还没有建议</p><p class="ui-empty-sub">去食材库看看，或者发布你的第一道菜</p></div>') +
        "</div>" +
      "</section>" +

      '<div class="kt-actions">' +
        '<a class="kt-action" href="recognize.html">' + Shell.icon("camera") + "<div>拍食材<small>属性 · 禁忌 · 做法</small></div></a>" +
        '<button type="button" class="kt-action" id="ktCheckin">' + Shell.icon("fire") + "<div>拍成品<small>打卡进我的灶台</small></div></button>" +
        '<a class="kt-action" href="peicai.html">' + Shell.icon("search") + "<div>智能配菜<small>用手边食材配一道</small></div></a>" +
      "</div>" +

      '<section class="kt-section kt-ai-plan" id="ktAiPlan">' +
        '<div class="kt-sec-head"><h2>AI 今日膳食规划 <span class="ai-agent-badge">Agent</span></h2>' +
          '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="ktAiPlanBtn">让 AI 安排今天</button></div>' +
        '<div id="ktAiPlanBox" class="kt-ai-box">' +
          aiPlanHTML(Auth.isLoggedIn() && window.AIAgent ? AIAgent.getLastPlan() : null) +
        "</div>" +
      "</section>" +

      '<section class="kt-section">' +
        '<div class="kt-sec-head"><h2>我的灶台</h2><a href="report.html">本月报告 →</a></div>' +
        '<div class="kt-stats">' +
          '<div class="kt-stat"><b>' + stats.streak + "</b><span>连续开火天数</span></div>" +
          '<div class="kt-stat"><b>' + thisMonth.length + "</b><span>" + month + " 月打卡</span></div>" +
          '<div class="kt-stat"><b>' + stats.recipeCount + "</b><span>发布教程</span></div>" +
          '<div class="kt-stat"><b>' + UIx.esc(topDish) + "</b><span>最常做</span></div>" +
        "</div>" +
        (checkins.length
          ? '<div class="kt-checkins">' + checkins.slice(0, 6).map(checkinCard).join("") + "</div>"
          : '<div class="ui-empty" style="padding:18px 10px"><p class="ui-empty-title">还没有打卡</p><p class="ui-empty-sub">做完第一顿饭，拍张照片记下来</p>' +
            '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="ktCheckin2" style="margin-top:10px">拍成品打卡</button></div>') +
      "</section>" +

      dailyScience() +

      '<section class="kt-section">' +
        '<div class="kt-sec-head"><h2>社区正在做</h2><a href="community.html">去社区 →</a></div>' +
        '<div class="kt-feed-list">' +
          hotRecipes.map(feedItem).join("") + posts.map(feedItem).join("") +
        "</div></section>" +

      '<section class="kt-section">' +
        '<div class="kt-sec-head"><h2>按类找食材</h2><span style="font-size:12px;color:#a89080">分类退到二级，需要时再进</span></div>' +
        '<div class="kt-cats">' +
          '<a href="explore.html#search-section">食物查询</a>' +
          '<a href="explore.html#compare-section">食材对比</a>' +
          '<a href="explore.html#plant-section">植物知识</a>' +
          '<a href="explore.html#pairing-section">搭配知识</a>' +
          '<a href="explore.html#food-grid-section">食材库</a>' +
        "</div></section>";

    bind();
  }

  function bind() {
    var retry = document.getElementById("ktRetry");
    if (retry) retry.onclick = function () {
      UIx.toast("正在重连…");
      Repo.sync().then(function () { location.reload(); }).catch(function (e) { UIx.toast(e.message, "err"); });
    };
    var aiBtn = document.getElementById("ktAiPlanBtn");
    if (aiBtn) aiBtn.onclick = function () {
      if (!Auth.isLoggedIn()) {
        UIx.toast("请先登录后再使用 AI 膳食规划", "err");
        setTimeout(function () { location.href = "profile.html?next=index.html"; }, 600);
        return;
      }
      if (!window.AIAgent) { UIx.toast("AI 组件还没加载好，请刷新重试", "err"); return; }
      var box = document.getElementById("ktAiPlanBox");
      aiBtn.disabled = true;
      aiBtn.textContent = "规划中…";
      box.innerHTML = aiPlanHTML(null, { loading: true });
      AIAgent.planToday({ today: data && data.today }).then(function (plan) {
        box.innerHTML = aiPlanHTML(plan);
        UIx.toast("AI 已生成今日膳食规划", "ok");
        bindAiRetry();
      }).catch(function (e) {
        box.innerHTML = aiPlanHTML(null, { error: (e && e.message) || "AI 规划失败" });
        bindAiRetry();
      }).then(function () {
        aiBtn.disabled = false;
        aiBtn.textContent = "重新规划";
      });
    };
    bindAiRetry();
    ["ktCheckin", "ktCheckin2"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.onclick = function () {
        Checkin.open({
          dish: data && data.today && data.today.dishes[0] ? data.today.dishes[0].title : "",
          onDone: function () { load(); }
        });
      };
    });
    root.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) {
        e.preventDefault();
        if (!confirm("删除这条打卡？删除后月报数据会同步更新。")) return;
        Repo.checkins.remove(del.getAttribute("data-del")).then(function () {
          UIx.toast("已删除");
          load();
        }).catch(function (err) { UIx.toast(err.message, "err"); });
      }
    });
  }

  function bindAiRetry() {
    var r = document.getElementById("ktAiRetry");
    if (r) r.onclick = function () {
      var b = document.getElementById("ktAiPlanBtn");
      if (b) b.click();
    };
  }

  function load() {
    if (!Auth.isLoggedIn()) { loginView(); return; }
    root.innerHTML = UIx.loadingState("正在看看今天的灶台…");
    Repo.ready.then(function () {
      var uid = Auth.userId();
      return Promise.all([
        Repo.today().catch(function () { return null; }),
        Repo.checkins.list(uid),
        Repo.stats(uid),
        Repo.recipes.list({ sort: "hot", limit: 2, userId: uid }),
        Repo.posts.list({ limit: 2 })
      ]);
    }).then(function (r) {
      data = { today: r[0] };
      if (!data.today) data.today = { dishes: [], headline: "今天也给自己开一锅小灶" };
      mainView(r[0], r[1], r[2], r[3], r[4]);
    }).catch(function (e) {
      root.innerHTML = syncBanner() + UIx.emptyState("加载失败", e.message || "请稍后重试") +
        '<div style="text-align:center"><button class="bj-btn bj-btn-primary" id="ktReload">重新加载</button></div>';
      var b = document.getElementById("ktReload");
      if (b) b.onclick = function () { Repo.sync().then(load).catch(function (err) { UIx.toast(err.message, "err"); }); };
    });
  }

  function init() {
    root = document.getElementById("ktRoot");
    Auth.ready.then(load);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && Auth.isLoggedIn()) {
        Repo.sync().then(function () { load(); }).catch(function () {});
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
