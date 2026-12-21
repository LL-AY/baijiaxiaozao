/* 百家小灶 · AI 小助手（小灶精灵）
 * 只有用户在自己的模型配置里填了 Key 才出现；对话走本站 /api/ai/chat。
 */
(function () {
  "use strict";

  if (window.__bjBuddyLoaded) return;
  window.__bjBuddyLoaded = true;

  var root = null;
  var panel = null;
  var msgsEl = null;
  var inputEl = null;
  var history = [];
  var busy = false;
  var visible = false;

  var SYSTEM_PROMPT =
    "你是「百家小灶」里的 AI 小助手，名字叫小灶精灵。性格活泼、回答简短、像个会做饭的朋友。\n" +
    "你熟悉这些功能：首页今天建议、拍照识别食材/菜品、智能配菜（可以拍一堆食材自动加入）、AI 辅料与做法建议、拍成品打卡、月度报告、社区发教程/动态、照着做、消息、浏览历史、AI 模型设置、反馈意见。\n" +
    "回答规则：中文；最多 120 字；需要步骤时用 1.2.3.；不编造食材功效和医疗结论；不知道就直说。";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function linkify(text) {
    return esc(text).replace(/\n/g, "<br>");
  }

  function greeting() {
    var me = window.Auth && Auth.current ? Auth.current() : null;
    var name = me && me.nickname ? me.nickname : "灶友";
    return "嗨，" + name + "！我是小灶精灵。今天想吃什么，或者想让我帮你看看冰箱里的食材？";
  }

  function loadAI() {
    if (window.AIClient) return Promise.resolve(window.AIClient);
    return new Promise(function (resolve, reject) {
      var existed = document.getElementById("bjAssistantAIClient");
      if (existed) {
        existed.addEventListener("load", function () { resolve(window.AIClient); });
        existed.addEventListener("error", reject);
        return;
      }
      var s = document.createElement("script");
      s.id = "bjAssistantAIClient";
      s.src = "app/ai-client.js";
      s.onload = function () { resolve(window.AIClient); };
      s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  function build() {
    if (root) return;
    root = document.createElement("div");
    root.className = "bj-buddy";
    root.innerHTML =
      '<button type="button" class="buddy-ball" id="buddyBall" aria-label="打开 AI 小助手">' +
        '<span class="buddy-orb"><i class="eye l"></i><i class="eye r"></i><i class="mouth"></i></span>' +
        '<span class="buddy-label">小灶精灵</span>' +
      "</button>" +
      '<div class="buddy-panel" id="buddyPanel" hidden>' +
        '<div class="buddy-head">' +
          '<button type="button" class="buddy-back" id="buddyBack" aria-label="返回">← 返回</button>' +
          '<span class="buddy-mini"><i class="eye l"></i><i class="eye r"></i></span>' +
          '<div><b>小灶精灵</b><span>用你自己的模型回答</span></div>' +
          '<button type="button" class="buddy-close" id="buddyClose" aria-label="收起">✕</button>' +
        "</div>" +
        '<div class="buddy-msgs" id="buddyMsgs"></div>' +
        '<div class="buddy-chips" id="buddyChips">' +
          '<button type="button">今天吃什么</button>' +
          '<button type="button">番茄能做什么</button>' +
          '<button type="button">怎么拍照配菜</button>' +
          '<button type="button">月报怎么看</button>' +
        "</div>" +
        '<form class="buddy-form" id="buddyForm">' +
          '<input id="buddyInput" maxlength="300" placeholder="问小灶精灵，比如：鸡蛋和番茄怎么配？" autocomplete="off">' +
          '<button type="submit">发送</button>' +
        "</form>" +
        '<p class="buddy-tip">回答由你的模型生成，仅供参考；饮食禁忌仍以本地规则为准。</p>' +
      "</div>";
    document.body.appendChild(root);
    panel = document.getElementById("buddyPanel");
    msgsEl = document.getElementById("buddyMsgs");
    inputEl = document.getElementById("buddyInput");

    document.getElementById("buddyBall").onclick = toggle;
    document.getElementById("buddyBack").onclick = closePanel;
    document.getElementById("buddyClose").onclick = closePanel;
    document.getElementById("buddyForm").onsubmit = function (e) {
      e.preventDefault();
      send(inputEl.value);
    };
    document.getElementById("buddyChips").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      send(b.textContent);
    });
    addMsg("ai", greeting());
  }

  function toggle() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (root) root.classList.toggle("open", !panel.hidden);
    if (!panel.hidden && inputEl) setTimeout(function () { inputEl.focus(); }, 60);
  }

  function closePanel() {
    if (!panel) return;
    panel.hidden = true;
    if (root) root.classList.remove("open");
    if (inputEl) inputEl.blur();
  }

  function addMsg(role, text) {
    if (!msgsEl) return;
    var d = document.createElement("div");
    d.className = "buddy-msg " + (role === "user" ? "me" : "ai");
    d.innerHTML = linkify(text);
    msgsEl.appendChild(d);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function typing(on) {
    var old = document.getElementById("buddyTyping");
    if (old) old.remove();
    if (!on || !msgsEl) return;
    var d = document.createElement("div");
    d.className = "buddy-msg ai buddy-typing";
    d.id = "buddyTyping";
    d.innerHTML = "<i></i><i></i><i></i>";
    msgsEl.appendChild(d);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function send(text) {
    text = String(text || "").trim();
    if (!text || busy) return;
    if (!window.AIClient) return;
    busy = true;
    inputEl.value = "";
    addMsg("user", text);
    history.push({ role: "user", content: text });
    typing(true);
    var me = window.Auth && Auth.current ? Auth.current() : null;
    var ctx = me ? ("用户昵称：" + me.nickname + (me.taste ? "；口味：" + me.taste : "") + (me.avoid ? "；忌口：" + me.avoid : "")) : "";
    var messages = [{ role: "system", content: SYSTEM_PROMPT + (ctx ? "\n" + ctx : "") }]
      .concat(history.slice(-10));
    AIClient.chat(messages, { task: "text", maxTokens: 500, temperature: 0.7 }).then(function (r) {
      typing(false);
      var answer = String(r.content || "").trim() || "我刚刚走神了，再说一遍？";
      addMsg("ai", answer);
      history.push({ role: "assistant", content: answer });
    }).catch(function (e) {
      typing(false);
      addMsg("ai", "哎呀，模型没连上：" + (window.AIClient.errText ? AIClient.errText(e) : (e.message || "请稍后再试")));
    }).then(function () {
      busy = false;
    });
  }

  function refresh() {
    if (!window.Auth || !Auth.isLoggedIn()) { hide(); return; }
    loadAI().then(function (ai) {
      if (!ai) { hide(); return; }
      return ai.config().then(function (cfg) {
        if (cfg && cfg.mine && cfg.mine.hasKey) show();
        else hide();
      });
    }).catch(function () { hide(); });
  }

  function show() {
    if (!root) build();
    root.hidden = false;
    visible = true;
  }

  function hide() {
    if (root) root.hidden = true;
    visible = false;
  }

  function init() {
    if (!window.Auth) return;
    refresh();
    Auth.onChange(refresh);
    window.addEventListener("bj-ai-config-changed", function () {
      if (window.AIClient) AIClient.reset();
      refresh();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
