/* ===== 百家小灶 · AI 能力预留 =====
 * 统一 AIProvider 接口；本期只有本地规则实现，界面必须标注「本地建议」。
 * 配置只从 window.__ENV__ 读取（见 env.example.js），代码不硬编码任何密钥。
 */
(function () {
  "use strict";

  var DISHES = window.PEICAI_DISHES || [];

  function localSuggest(foodIds) {
    var ids = foodIds || [];
    var scored = DISHES.map(function (d) {
      var all = (d.mains || []).concat(d.core || []);
      var hit = ids.filter(function (id) { return all.indexOf(id) >= 0; }).length;
      return { dish: d, hit: hit };
    }).filter(function (x) { return x.hit > 0; })
      .sort(function (a, b) { return b.hit - a.hit; })
      .slice(0, 3)
      .map(function (x) {
        return {
          name: x.dish.name,
          reason: "你的食材里有 " + x.hit + " 种能对上这道菜",
          minutes: x.dish.time,
          level: x.dish.level
        };
      });
    return scored;
  }

  function localCheck(text) {
    var issues = [];
    var rules = [
      { re: /包治|根治|治愈|药到病除/, msg: "出现绝对化疗效表述，建议改为个人体验描述" },
      { re: /必须吃|一定要吃|绝对不能吃/, msg: "出现绝对化饮食指令，建议加上「因人而异」" },
      { re: /降血糖|降血压|抗癌|排毒/, msg: "涉及疾病治疗/功效承诺，科普内容需谨慎" }
    ];
    rules.forEach(function (r) {
      if (r.re.test(String(text || ""))) issues.push(r.msg);
    });
    return { ok: issues.length === 0, issues: issues };
  }

  var env = window.__ENV__ || {};
  var configured = !!(env.AI_BASE_URL && env.AI_API_KEY && env.AI_MODEL);

  window.AIProvider = {
    /* 当前实现：local（本地规则）；remote 需配置环境变量后由后端代理调用 */
    provider: "local",
    isRemote: false,
    configured: configured,

    suggestDishes: function (payload) {
      var data = localSuggest(payload && payload.foodIds);
      return Promise.resolve({
        ok: true, provider: "local",
        data: data,
        note: "本地规则建议，未接入云端模型"
      });
    },

    generateSteps: function (payload) {
      return Promise.resolve({
        ok: true, provider: "local",
        data: { steps: (payload && payload.steps) || [], note: "沿用菜谱现有步骤" },
        note: "本地建议"
      });
    },

    summarizeVideo: function (payload) {
      var dur = payload && payload.duration ? Math.round(payload.duration) : 0;
      return Promise.resolve({
        ok: true, provider: "local",
        data: { summary: "时长约 " + Math.max(1, Math.round(dur / 60)) + " 分钟，建议按步骤分段观看。" },
        note: "本地建议"
      });
    },

    checkContent: function (text) {
      return Promise.resolve({ ok: true, provider: "local", data: localCheck(text), note: "本地规则检查" });
    }
  };
})();
