/* 百家小灶 · 新用户功能引导
 * 首次登录后逐页介绍底部 6 个入口，每台设备每个账号只自动弹一次。
 */
(function () {
  "use strict";

  var KEY = "bj_tour_v1_";
  var STEPS = [
    { icon: "🔥", title: "灶台", text: "打开先看“今天建议”：按天气和你最近的口味推两道菜；做完拍成品打卡，月底在这里看月报。" },
    { icon: "🍲", title: "社区", text: "看别人家的灶台：图文教程、晒饭动态、菜系筛选都在这里。点“照着做”，作者会收到消息。" },
    { icon: "🥬", title: "找食材", text: "查食材的性味、禁忌和搭配；也可以拍一张识别。下面还有植物知识和搭配宜忌。" },
    { icon: "📷", title: "发布", text: "发图文/视频教程或晒饭；系统会自动判断菜系（川菜、粤菜…），不确定可以自己改。" },
    { icon: "🔔", title: "消息", text: "谁点赞、谁收藏、谁评论、谁照着你的做法做了一次，都会在这里提醒。" },
    { icon: "👤", title: "我的", text: "改头像和资料、看浏览历史、查看服务器地址，也可以重新打开这个引导。" }
  ];

  var modal = null, idx = 0, uid = "", busy = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function build() {
    if (modal) return;
    modal = document.createElement("div");
    modal.className = "bj-modal tour-modal";
    modal.hidden = true;
    modal.innerHTML =
      '<div class="bj-modal-mask" data-tour-close></div>' +
      '<div class="bj-modal-box tour-box" role="dialog" aria-modal="true" aria-labelledby="tourTitle">' +
        '<div class="tour-head">' +
          '<span class="tour-icon" id="tourIcon">🔥</span>' +
          '<span class="tour-step" id="tourStep">1 / 6</span>' +
        "</div>" +
        '<h3 class="tour-title" id="tourTitle">灶台</h3>' +
        '<p class="tour-text" id="tourText"></p>' +
        '<div class="tour-dots" id="tourDots"></div>' +
        '<div class="tour-ops">' +
          '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="tourSkip">跳过</button>' +
          '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="tourPrev" hidden>上一步</button>' +
          '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="tourNext">下一步</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(modal);

    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-tour-close")) finish(true);
    });
    document.getElementById("tourSkip").onclick = function () { finish(true); };
    document.getElementById("tourPrev").onclick = function () { if (idx > 0) { idx--; render(); } };
    document.getElementById("tourNext").onclick = function () {
      if (idx >= STEPS.length - 1) { finish(true); return; }
      idx++; render();
    };
  }

  function render() {
    var s = STEPS[idx];
    document.getElementById("tourIcon").textContent = s.icon;
    document.getElementById("tourTitle").textContent = s.title;
    document.getElementById("tourText").textContent = s.text;
    document.getElementById("tourStep").textContent = (idx + 1) + " / " + STEPS.length;
    document.getElementById("tourDots").innerHTML = STEPS.map(function (x, i) {
      return '<i class="' + (i === idx ? "on" : "") + '"></i>';
    }).join("");
    document.getElementById("tourPrev").hidden = idx === 0;
    document.getElementById("tourNext").textContent = idx === STEPS.length - 1 ? "开始使用" : "下一步";
  }

  function finish(save) {
    if (save && uid) {
      try { localStorage.setItem(KEY + uid, "1"); } catch (e) {}
    }
    if (modal) modal.hidden = true;
    document.body.style.overflow = "";
  }

  function open() {
    build();
    idx = 0;
    render();
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function maybeShow(user) {
    if (!user || busy) return;
    uid = user.id;
    var seen = false;
    try { seen = !!localStorage.getItem(KEY + uid); } catch (e) {}
    if (seen) return;
    busy = true;
    setTimeout(function () { open(); busy = false; }, 700);
  }

  function init() {
    if (!window.Auth) return;
    Auth.ready.then(function () {
      maybeShow(Auth.current());
    });
    Auth.onChange(function (u) {
      if (u) maybeShow(u);
    });
  }

  window.Tour = { open: open };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
