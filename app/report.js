/* 百家小灶 · 月度饮食与体质报告 */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var month = "";
  var data = null;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function monthKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }

  function months(n) {
    var out = [], d = new Date();
    d.setDate(1);
    for (var i = 0; i < n; i++) {
      var key = monthKey(d);
      out.push({ value: key, label: (d.getMonth() + 1) + " 月" + (i === 0 ? "（本月）" : "") });
      d.setMonth(d.getMonth() - 1);
    }
    return out;
  }

  function checkinsOfMonth(list, key) {
    return list.filter(function (c) {
      var d = new Date(c.createdAt);
      return monthKey(d) === key;
    });
  }

  /* 折线图：本月每天的开火次数（纯 SVG，不引外部库） */
  function lineChart(daily) {
    if (!daily || !daily.length) return '<p class="rp-note">这个月还没有打卡数据。</p>';
    var W = 640, H = 170, P = 30;
    var max = 1;
    daily.forEach(function (d) { if (d.count > max) max = d.count; });
    var n = daily.length;
    var pts = daily.map(function (d, i) {
      var x = P + (W - 2 * P) * (n === 1 ? 0.5 : i / (n - 1));
      var y = H - P - (H - 2 * P) * (d.count / max);
      return [x, y];
    });
    var path = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
    var area = path + " L" + (W - P) + "," + (H - P) + " L" + P + "," + (H - P) + " Z";
    var dots = pts.map(function (p, i) {
      return daily[i].count ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2"></circle>' : "";
    }).join("");
    var labels = [1, Math.ceil(n / 2), n].filter(function (v, i, arr) { return arr.indexOf(v) === i; }).map(function (day) {
      var p = pts[day - 1];
      return '<text x="' + p[0].toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + day + "日</text>";
    }).join("");
    var grid = [0.25, 0.5, 0.75, 1].map(function (f) {
      var y = H - P - (H - 2 * P) * f;
      return '<line x1="' + P + '" y1="' + y + '" x2="' + (W - P) + '" y2="' + y + '" class="rp-grid-line"></line>';
    }).join("");
    return '<svg class="rp-line" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="本月每天开火次数折线图">' +
      grid +
      '<path d="' + area + '" class="rp-area"></path>' +
      '<path d="' + path + '" class="rp-path"></path>' +
      dots + labels +
      '<text x="' + P + '" y="' + (P - 8) + '" class="rp-axis">最多 ' + max + " 次/天</text>" +
      "</svg>";
  }

  /* 扇形图：菜系分布 */
  function donutChart(list) {
    if (!list || !list.length) return "";
    var colors = ["#e2582b", "#f0a04b", "#7ba05b", "#5b8fa8", "#b07aa1", "#c9b6a5"];
    var total = 0;
    list.forEach(function (x) { total += x.count; });
    if (!total) return "";
    var R = 54, C = 2 * Math.PI * R, offset = 0;
    var segs = list.map(function (x, i) {
      var dash = C * (x.count / total);
      var seg = '<circle cx="80" cy="80" r="' + R + '" fill="none" stroke="' + colors[i % colors.length] +
        '" stroke-width="22" stroke-dasharray="' + dash.toFixed(2) + " " + C.toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 80 80)"></circle>';
      offset += dash;
      return seg;
    }).join("");
    var legend = list.map(function (x, i) {
      var pct = Math.round((x.count / total) * 100);
      return '<li><i style="background:' + colors[i % colors.length] + '"></i>' +
        UIx.esc(x.name) + "<b>" + pct + "%</b><span>" + x.count + " 次</span></li>";
    }).join("");
    return '<div class="rp-donut-wrap"><svg class="rp-donut" viewBox="0 0 160 160" role="img" aria-label="菜系分布扇形图">' +
      '<circle cx="80" cy="80" r="' + R + '" fill="none" stroke="#f2e4d3" stroke-width="22"></circle>' + segs +
      '<text x="80" y="78" text-anchor="middle" class="rp-donut-num">' + total + "</text>" +
      '<text x="80" y="96" text-anchor="middle" class="rp-donut-cap">次打卡</text></svg>' +
      '<ul class="rp-legend">' + legend + "</ul></div>";
  }

  function photosHTML(list) {
    if (!list.length) return "";
    return '<div class="rp-photos">' + list.slice(0, 6).map(function (c) {
      return '<figure><img src="' + UIx.esc(c.image) + '" alt="' + UIx.esc(c.dish) + '" loading="lazy">' +
        "<figcaption>" + UIx.esc(c.dish) + "</figcaption></figure>";
    }).join("") + "</div>";
  }

  function reportAiHTML(data, opts) {
    opts = opts || {};
    if (opts.loading) return '<div class="kt-ai-loading"><span class="ui-spinner"></span> AI 正在解读本月饮食数据…</div>';
    if (opts.error) {
      return '<div class="kt-ai-error"><b>AI 解读失败：</b>' + UIx.esc(opts.error) +
        ' <button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rpAiRetry">重试</button>' +
        ' <a class="bj-btn bj-btn-ghost bj-btn-sm" href="profile.html?ai=1">检查 AI 配置</a></div>';
    }
    if (!data) {
      return '<div class="kt-ai-empty">让 AI 根据本月打卡、口味与菜系分布做一次解读，给出亮点、注意点与下月建议；需要登录并配置 AI 模型。</div>';
    }
    return '<div class="kt-ai-result">' +
      (data.headline ? '<p class="kt-ai-summary"><b>' + UIx.esc(data.headline) + "</b>" + (data.score ? " · " + data.score + " 分" : "") + "</p>" : "") +
      (data.highlights && data.highlights.length ? '<p class="kt-ai-note"><b>做得好的：</b></p><ul class="rp-list">' + data.highlights.map(function (x) { return "<li>" + UIx.esc(x) + "</li>"; }).join("") + "</ul>" : "") +
      (data.cautions && data.cautions.length ? '<p class="kt-ai-caution"><b>需要注意：</b></p><ul class="rp-list">' + data.cautions.map(function (x) { return "<li>" + UIx.esc(x) + "</li>"; }).join("") + "</ul>" : "") +
      (data.next_month && data.next_month.length ? '<p class="kt-ai-note"><b>下月建议：</b></p><ul class="rp-list">' + data.next_month.map(function (x) { return "<li>" + UIx.esc(x) + "</li>"; }).join("") + "</ul>" : "") +
      '<p class="kt-ai-meta">' + (data.model ? "模型 " + UIx.esc(data.model) + " · " : "") +
        (data.created_at && UIx.fmtTime ? UIx.esc(UIx.fmtTime(data.created_at)) : "") + "</p>" +
    "</div>";
  }

  function render(rep, checkins) {
    data = rep;
    var ms = months(6);
    var empty = !rep.checkinCount;
    var dish = rep.topDishes && rep.topDishes[0];

    root.innerHTML =
      '<div class="rp-head">' +
        '<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">' +
          "<div><h1>" + UIx.esc(rep.month.replace("-", " 年 ")) + " 月 · 饮食与体质报告</h1>" +
            "<p>" + (empty ? "这个月还没有打卡，先从一顿饭开始。" : "根据你本月的打卡与口味标签自动汇总。") + "</p></div>" +
          '<div style="display:flex;gap:8px">' +
            '<select class="bj-select" id="rpMonth" style="min-width:150px">' +
              ms.map(function (m) {
                return '<option value="' + m.value + '"' + (m.value === rep.month ? " selected" : "") + ">" + m.label + "</option>";
              }).join("") +
            "</select>" +
          "</div>" +
        "</div>" +
        (empty ? "" :
          '<div class="rp-grid">' +
            '<div class="rp-cell"><b>' + rep.checkinCount + "</b><span>打卡次数</span></div>" +
            '<div class="rp-cell"><b>' + rep.activeDays + "</b><span>开火天数</span></div>" +
            '<div class="rp-cell"><b>' + rep.streak + "</b><span>当前连续天数</span></div>" +
            '<div class="rp-cell"><b>' + UIx.esc(dish ? dish.name : "—") + "</b><span>最常做</span></div>" +
          "</div>") +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="rpCheckin">拍成品打卡</button>' +
          (empty ? "" : '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rpShare">复制月报文案</button>') +
          '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="index.html">回我的灶台</a>' +
        "</div>" +
      "</div>" +

      (empty
        ? '<section class="kt-section">' + UIx.emptyState("还没有足够记录", "打卡 1 次就能生成月报；打卡 3 次以上，口味判断会更准。") +
            '<div style="text-align:center;margin-top:-8px"><button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="rpCheckin2">现在打卡</button></div></section>'
        : '<section class="rp-block"><h2>每天开火次数</h2>' + lineChart(rep.daily) + "</section>" +
          '<section class="rp-block"><h2>这个月最常做的菜</h2>' +
            '<div class="rp-rank">' + rep.topDishes.map(function (d, i) {
              return '<div class="rp-rank-row"><span class="rp-rank-no">' + (i + 1) + "</span>" +
                "<b>" + UIx.esc(d.name) + "</b><span>" + d.count + " 次</span></div>";
            }).join("") + "</div>" +
          "</section>" +
          '<section class="rp-block"><h2>口味与体质小结</h2>' +
            '<p class="rp-note" style="font-size:14px;color:#5d4a3e"><b>' + UIx.esc(rep.constitution) + "</b></p>" +
            (rep.topTags.length
              ? '<div style="margin-top:8px">' + rep.topTags.map(function (t) {
                  return '<span class="rp-tag">' + UIx.esc(t.name) + " × " + t.count + "</span>";
                }).join("") + "</div>"
              : '<p class="rp-note">还没有口味标签，打卡时勾一下“清淡 / 重口”，月报会更贴合你。</p>') +
          "</section>" +
          (rep.topCuisines && rep.topCuisines.length
            ? '<section class="rp-block"><h2>这个月吃的菜系</h2>' +
                donutChart(rep.topCuisines) +
                '<p class="rp-note" style="margin-top:8px">菜系按你打卡所关联教程的菜系汇总；自己发布的菜可以在发布时改菜系。</p>' +
              "</section>"
            : "") +
          '<section class="rp-block"><h2>下个月的建议</h2><ul class="rp-list">' +
            rep.suggestions.map(function (s) { return "<li>" + UIx.esc(s) + "</li>"; }).join("") +
          "</ul></section>" +
          '<section class="rp-block" id="rpAiBlock">' +
            '<h2>AI 月报解读 <span class="ai-agent-badge">AI</span></h2>' +
            '<div id="rpAiBox" class="kt-ai-box">' +
              reportAiHTML(window.AIAgent ? AIAgent.getReportAI(rep.month) : null) +
            "</div>" +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
              '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="rpAiBtn">让 AI 解读本月饮食</button>' +
              '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="profile.html?ai=1">AI 模型设置</a>' +
            "</div>" +
          "</section>" +
          (checkins.length
            ? '<section class="rp-block"><h2>这个月的灶台</h2>' + photosHTML(checkins) + "</section>"
            : "")) +
      '<p class="rp-note" style="padding:0 4px 30px">' + UIx.esc(rep.note) + "</p>";

    var sel = document.getElementById("rpMonth");
    sel.onchange = function () {
      month = sel.value;
      load();
    };
    ["rpCheckin", "rpCheckin2"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.onclick = function () {
        Checkin.open({
          dish: dish ? dish.name : "",
          tags: rep.constitution && rep.constitution.indexOf("清淡") >= 0 ? ["清淡"] : [],
          onDone: function () { load(); }
        });
      };
    });
    var rpAiBtn = document.getElementById("rpAiBtn");
    if (rpAiBtn && !empty) {
      rpAiBtn.onclick = function () {
        if (!Auth.isLoggedIn()) {
          UIx.toast("请先登录后再使用 AI 月报解读", "err");
          setTimeout(function () { location.href = "profile.html?next=report.html"; }, 600);
          return;
        }
        if (!window.AIAgent) { UIx.toast("AI 组件还没加载好，请刷新重试", "err"); return; }
        var box = document.getElementById("rpAiBox");
        rpAiBtn.disabled = true;
        rpAiBtn.textContent = "解读中…";
        box.innerHTML = reportAiHTML(null, { loading: true });
        AIAgent.interpretReport(rep).then(function (data) {
          box.innerHTML = reportAiHTML(data);
          UIx.toast("AI 已生成月报解读", "ok");
          bindRpAiRetry();
        }).catch(function (e) {
          box.innerHTML = reportAiHTML(null, { error: (e && e.message) || "AI 解读失败" });
          bindRpAiRetry();
        }).then(function () {
          rpAiBtn.disabled = false;
          rpAiBtn.textContent = "重新解读";
        });
      };
      bindRpAiRetry();
    }
    var share = document.getElementById("rpShare");
    if (share) share.onclick = function () {
      var text = "【百家小灶 · " + rep.month + " 月报】\n" +
        "打卡 " + rep.checkinCount + " 次 · 开火 " + rep.activeDays + " 天 · 连续 " + rep.streak + " 天\n" +
        (dish ? "最常做：" + dish.name + "\n" : "") +
        (rep.topCuisines && rep.topCuisines.length ? "常吃菜系：" + rep.topCuisines.map(function (c) { return c.name; }).join("、") + "\n" : "") +
        rep.constitution + "\n" +
        rep.suggestions.map(function (s) { return "· " + s; }).join("\n");
      UIx.copyText(text).then(function (ok) {
        UIx.toast(ok ? "月报文案已复制，可以发到群里" : "复制失败，可手动截图", ok ? "ok" : "err");
      });
    };
  }

  function bindRpAiRetry() {
    var r = document.getElementById("rpAiRetry");
    if (r) r.onclick = function () {
      var b = document.getElementById("rpAiBtn");
      if (b) b.click();
    };
  }

  function load() {
    if (!Auth.isLoggedIn()) {
      root.innerHTML = '<div class="rp-head"><h1>月报是给有灶台的人的</h1>' +
        "<p>登录后，你的每一次打卡都会进月报；换设备用同一个账号也能看到。</p></div>" +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<a class="bj-btn bj-btn-primary" href="profile.html?next=report.html">登录 / 注册</a>' +
          '<a class="bj-btn bj-btn-ghost" href="explore.html">先逛逛食材库</a>' +
        "</div>";
      return;
    }
    root.innerHTML = UIx.loadingState("正在汇总这个月…");
    Repo.ready.then(function () {
      return Promise.all([Repo.report(month), Repo.checkins.list(Auth.userId())]);
    }).then(function (r) {
      render(r[0], checkinsOfMonth(r[1], r[0].month));
    }).catch(function (e) {
      root.innerHTML = UIx.emptyState("月报生成失败", e.message || "检查服务器连接后重试") +
        '<div style="text-align:center"><button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="rpRetry">重试</button></div>';
      var b = document.getElementById("rpRetry");
      if (b) b.onclick = function () { Repo.sync().then(load).catch(function (err) { UIx.toast(err.message, "err"); }); };
    });
  }

  function init() {
    root = document.getElementById("rpRoot");
    var m = /[?&]month=([^&]+)/.exec(location.search);
    month = m ? decodeURIComponent(m[1]) : monthKey(new Date());
    Auth.ready.then(load);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
