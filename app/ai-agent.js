/* 百家小灶 · AI 膳食规划 Agent 与月报解读
 * 真实两步工具调用：模型先输出 tool_calls（查食材/搭配规则/营养计算/菜谱检索），
 * 前端在本地执行工具，再把工具结果交给模型生成结构化膳食方案。
 * 失败时明确报错与重试，不静默用规则结果冒充 AI。
 */
(function () {
  "use strict";

  var TOOL_NAMES = ["search_food", "check_rules", "calc_nutrition", "search_recipes"];

  function norm(s) { return String(s || "").trim().toLowerCase(); }

  function findFood(name) {
    var n = String(name || "").replace(/[（(].*?[）)]/g, "").trim();
    if (!n) return null;
    var foods = window.FOODS || [];
    var i, f, alias;
    for (i = 0; i < foods.length; i++) {
      f = foods[i];
      if (f.name === n) return f;
      alias = Array.isArray(f.alias) ? f.alias.join(",") : String(f.alias || "");
      if (alias.split(/[,，、]/).indexOf(n) >= 0) return f;
    }
    for (i = 0; i < foods.length; i++) {
      f = foods[i];
      if (f.name.indexOf(n) >= 0 || n.indexOf(f.name) >= 0) return f;
    }
    return null;
  }

  function toolSearchFood(args) {
    var f = findFood(args && args.name);
    if (!f) return { found: false, query: args && args.name, message: "本地食材库未收录该食材" };
    return {
      found: true,
      name: f.name,
      category: f.category,
      nature: f.nature,
      tendency: f.tendency,
      flavor: f.flavor,
      meridian: f.meridian,
      efficacy: f.efficacy,
      taboos: f.taboos || f.cons || [],
      nutrition: f.nutrition || null,
      match: (f.match || []).slice(0, 4),
      clash: (f.clash || []).slice(0, 4)
    };
  }

  function toolCheckRules(args) {
    var names = (args && (args.foods || args.ingredients)) || [];
    if (!Array.isArray(names)) names = [names];
    var ids = [];
    names.forEach(function (n) {
      var f = findFood(n);
      if (f && ids.indexOf(f.id) < 0) ids.push(f.id);
    });
    var out = [];
    var rules = window.PEICAI_RULES || [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (ids.indexOf(r.food_a) >= 0 && ids.indexOf(r.food_b) >= 0) {
        out.push({
          a: (findFood(r.food_a) || {}).name || r.food_a,
          b: (findFood(r.food_b) || {}).name || r.food_b,
          level: r.level,
          description: r.description,
          source: r.source || ""
        });
      }
    }
    if (!out.length && ids.length >= 2) {
      /* 规则库没有时用食材自身 match/clash 兜底 */
      ids.forEach(function (id) {
        var f = (window.FOODS || []).filter(function (x) { return x.id === id; })[0];
        if (!f) return;
        (f.match || []).forEach(function (m) {
          var other = findFood(m.food);
          if (other && ids.indexOf(other.id) >= 0) out.push({ a: f.name, b: other.name, level: "recommend", description: m.reason || "", source: "食材资料" });
        });
        (f.clash || []).forEach(function (m) {
          var other = findFood(typeof m === "string" ? m : m.food);
          if (other && ids.indexOf(other.id) >= 0) out.push({ a: f.name, b: other.name, level: "normal", description: (m && m.reason) || "不宜同食", source: "食材资料" });
        });
      });
    }
    var me = (window.Auth && Auth.current && Auth.current()) || null;
    var avoid = String((me && me.avoid) || "").split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean);
    var avoidHits = names.filter(function (n) { return avoid.some(function (a) { return a && String(n).indexOf(a) >= 0; }); });
    return { foods: names, rules: out.slice(0, 8), avoid: avoid, avoidHits: avoidHits };
  }

  function toolCalcNutrition(args) {
    var items = (args && (args.items || args.foods)) || [];
    if (!Array.isArray(items)) items = [];
    var totals = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
    var detail = [];
    items.forEach(function (it) {
      var name = typeof it === "string" ? it : (it && it.name);
      var grams = typeof it === "object" && it && it.grams ? Number(it.grams) : 100;
      if (!(grams > 0)) grams = 100;
      var f = findFood(name);
      if (!f || !f.nutrition) {
        detail.push({ name: name, grams: grams, found: false });
        return;
      }
      var n = f.nutrition;
      var row = { name: f.name, grams: grams, found: true };
      ["kcal", "protein", "fat", "carbs", "fiber"].forEach(function (k) {
        var v = Number(n[k] || 0) * grams / 100;
        totals[k] += v;
        row[k] = Math.round(v * 10) / 10;
      });
      detail.push(row);
    });
    ["kcal", "protein", "fat", "carbs", "fiber"].forEach(function (k) { totals[k] = Math.round(totals[k] * 10) / 10; });
    return { items: detail, totals: totals };
  }

  function toolSearchRecipes(args) {
    var kw = norm((args && (args.keyword || args.q || args.name)) || "");
    var recipes = (window.Repo && Repo.state && Repo.state().recipes) || [];
    var list = recipes.filter(function (r) { return r && !r.draft; });
    if (kw) {
      list = list.filter(function (r) {
        var hay = (r.title || "") + " " + (r.cuisine || "") + " " + (r.tags || []).join(" ") + " " +
          (r.ingredients || []).map(function (i) { return i.name || i; }).join(" ");
        return hay.toLowerCase().indexOf(kw) >= 0;
      });
    }
    return {
      keyword: kw,
      recipes: list.slice(0, 4).map(function (r) {
        return {
          id: r.id,
          title: r.title,
          cuisine: r.cuisine || "家常菜",
          minutes: r.minutes || null,
          ingredients: (r.ingredients || []).map(function (i) { return i.name || i; }).slice(0, 10),
          tags: (r.tags || []).slice(0, 6)
        };
      })
    };
  }

  function executeTool(name, args) {
    try {
      if (name === "search_food") return toolSearchFood(args || {});
      if (name === "check_rules") return toolCheckRules(args || {});
      if (name === "calc_nutrition") return toolCalcNutrition(args || {});
      if (name === "search_recipes") return toolSearchRecipes(args || {});
      return { error: "未知工具：" + name };
    } catch (e) {
      return { error: e.message || String(e) };
    }
  }

  function ensureAI() {
    if (!window.Auth || !Auth.isLoggedIn()) {
      var e = new Error("请先登录后再使用 AI 功能");
      e.code = "AI_LOGIN_REQUIRED";
      return Promise.reject(e);
    }
    if (!window.AIClient) return Promise.reject(new Error("AI 组件还没加载好，请刷新重试"));
    return AIClient.available().then(function (ok) {
      if (!ok) {
        var err = new Error("还没有配置 AI 模型，请到「我的 → AI 模型」配置（可测试文本与看图）");
        err.code = "AI_NOT_CONFIGURED";
        throw err;
      }
      return true;
    });
  }

  function parseJsonOrThrow(text, what) {
    var obj = (window.AIClient && AIClient.json) ? AIClient.json(text) : null;
    if (!obj) {
      var e = new Error("AI 返回的" + (what || "内容") + "不是有效 JSON，请重试");
      e.code = "AI_BAD_JSON";
      throw e;
    }
    return obj;
  }

  function buildTodayContext(extra) {
    var me = (window.Auth && Auth.current && Auth.current()) || {};
    var today = (extra && extra.today) || {};
    var weather = today.weather || {};
    var state = (window.Repo && Repo.state && Repo.state()) || {};
    var myCheckins = (state.checkins || []).filter(function (c) { return c.userId === me.id; });
    var dishCount = {};
    myCheckins.forEach(function (c) { if (c.dish) dishCount[c.dish] = (dishCount[c.dish] || 0) + 1; });
    var recent = Object.keys(dishCount).sort(function (a, b) { return dishCount[b] - dishCount[a]; }).slice(0, 3);
    return {
      nickname: me.nickname || "灶友",
      city: me.city || "武汉",
      taste: me.taste || "清淡",
      avoid: me.avoid || "",
      gear: me.gear || "",
      weather: weather.ok ? (weather.city + " " + weather.temp + "℃ " + weather.desc) : "天气暂时取不到",
      recentDishes: recent,
      baseSuggestion: (today.dishes || []).map(function (d) { return d.title || d.name || ""; }).filter(Boolean)
    };
  }

  /* ---------- Agent：今日膳食规划 ---------- */
  function planToday(extra) {
    return ensureAI().then(function () {
      var ctx = buildTodayContext(extra);
      var ctxText = "用户情况：\n" +
        "- 称呼：" + ctx.nickname + "；城市：" + ctx.city + "；天气：" + ctx.weather + "\n" +
        "- 口味偏好：" + ctx.taste + "；忌口：" + (ctx.avoid || "无") + "；常用灶具：" + (ctx.gear || "家常锅具") + "\n" +
        "- 最近常做：" + (ctx.recentDishes.length ? ctx.recentDishes.join("、") : "暂无记录") + "\n" +
        "- 首页基础规则建议：" + (ctx.baseSuggestion.length ? ctx.baseSuggestion.join("、") : "暂无") + "\n";
      var planPrompt = "你是百家小灶的膳食规划 Agent。你可以调用以下本地工具（只能从这四个里选）：\n" +
        '1. search_food {"name":"食材名"}：查食材性味、功效、禁忌、营养\n' +
        '2. check_rules {"foods":["食材1","食材2"]}：查搭配宜忌\n' +
        '3. calc_nutrition {"items":[{"name":"番茄","grams":200}]}：计算营养\n' +
        '4. search_recipes {"keyword":"关键词"}：检索社区菜谱\n\n' +
        ctxText + "\n" +
        "任务：为今天设计一顿简单可行的家常饭（1-2 道菜，20-30 分钟内能完成）。\n" +
        "第一步：先决定需要调用哪些工具（最多 4 个，最多查 2 个食材），只输出 JSON，不要 Markdown，不要解释：\n" +
        '{"tool_calls":[{"tool":"search_food","args":{"name":"番茄"}},{"tool":"check_rules","args":{"foods":["番茄","鸡蛋"]}}]}\n' +
        "如果不需要工具，输出 {\"tool_calls\":[]}。";
      var toolsUsed = [];
      var toolResults = [];
      return AIClient.chat([{ role: "user", content: planPrompt }], { task: "text", maxTokens: 420, temperature: 0.1 }).then(function (r1) {
        var planObj = null;
        try { planObj = AIClient.json(r1.content); } catch (e) { planObj = null; }
        var calls = (planObj && Array.isArray(planObj.tool_calls)) ? planObj.tool_calls.slice(0, 4) : [];
        calls.forEach(function (c) {
          if (!c || TOOL_NAMES.indexOf(c.tool) < 0) return;
          var result = executeTool(c.tool, c.args || {});
          toolsUsed.push({ tool: c.tool, args: c.args || {} });
          toolResults.push({ tool: c.tool, args: c.args || {}, result: result });
        });
        var finalPrompt = "你是百家小灶的膳食规划助手。请根据用户情况和本地工具结果，给出今天 1-2 道家常菜的规划。\n" +
          "只输出 JSON，不要 Markdown，不要解释：\n" +
          '{"summary":"一句话建议","meals":[{"name":"菜名","cuisine":"菜系","minutes":20,"reason":"为什么适合今天","ingredients":["食材 200g"],"steps":["步骤1","步骤2"]}],"nutrition_note":"营养提醒","cautions":["注意点"],"next_action":"下一步建议"}\n' +
          "要求：必须避开用户忌口；菜系只能从川菜、粤菜、湘菜、浙菜、鲁菜、徽菜、闽菜、苏菜、东北菜、云贵菜、西北菜、其他、家常菜里选；步骤要适合新手；不编造医疗结论；只输出 JSON。\n\n" +
          ctxText + "\n本地工具结果：" + JSON.stringify(toolResults) + "\n";
        return AIClient.chat([{ role: "user", content: finalPrompt }], { task: "text", maxTokens: 900, temperature: 0.3 }).then(function (r2) {
          var finalObj = parseJsonOrThrow(r2.content, "膳食规划");
          if (!finalObj.meals || !Array.isArray(finalObj.meals) || !finalObj.meals.length) {
            throw new Error("AI 没有给出可用的菜品规划，请重试");
          }
          var plan = {
            summary: String(finalObj.summary || "").slice(0, 200),
            meals: finalObj.meals.slice(0, 2).map(function (m) {
              return {
                name: String(m.name || "家常菜").slice(0, 40),
                cuisine: String(m.cuisine || "家常菜").slice(0, 12),
                minutes: Number(m.minutes) || 20,
                reason: String(m.reason || "").slice(0, 200),
                ingredients: (m.ingredients || []).slice(0, 12).map(function (x) { return String(x).slice(0, 40); }),
                steps: (m.steps || []).slice(0, 8).map(function (x) { return String(x).slice(0, 160); })
              };
            }),
            nutrition_note: String(finalObj.nutrition_note || "").slice(0, 200),
            cautions: (finalObj.cautions || []).slice(0, 5).map(function (x) { return String(x).slice(0, 160); }),
            next_action: String(finalObj.next_action || "").slice(0, 160),
            tools_used: toolsUsed,
            tool_results: toolResults,
            model: r2.model || "",
            created_at: Date.now()
          };
          saveLastPlan(plan);
          return plan;
        });
      });
    });
  }

  function saveLastPlan(plan) {
    try { localStorage.setItem("bj_ai_plan_v1", JSON.stringify(plan)); } catch (e) {}
    if (window.LocalDB && LocalDB.setSetting) LocalDB.setSetting("ai_plan_last", JSON.stringify(plan)).catch(function () {});
  }

  function getLastPlan() {
    try {
      var raw = localStorage.getItem("bj_ai_plan_v1");
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  /* ---------- AI 月报解读 ---------- */
  function interpretReport(rep) {
    return ensureAI().then(function () {
      var summary = {
        month: rep.month,
        checkinCount: rep.checkinCount,
        activeDays: rep.activeDays,
        streak: rep.streak,
        topDishes: (rep.topDishes || []).slice(0, 5),
        topTags: (rep.topTags || []).slice(0, 6),
        topCuisines: (rep.topCuisines || []).slice(0, 6),
        constitution: rep.constitution,
        ruleSuggestions: rep.suggestions || []
      };
      var prompt = "你是百家小灶的饮食复盘助手。根据下面的月度饮食数据，给出有依据、可执行的月度解读。\n" +
        "只输出 JSON，不要 Markdown，不要解释：\n" +
        '{"headline":"一句话总结","score":80,"highlights":["做得好的点"],"cautions":["需要注意的点"],"next_month":["下月可执行的建议"]}\n' +
        "要求：highlights / cautions / next_month 各 2-4 条；不编造医疗结论；饮食内容仅供科普参考；只输出 JSON。\n\n" +
        "月度数据：" + JSON.stringify(summary);
      return AIClient.chat([{ role: "user", content: prompt }], { task: "text", maxTokens: 700, temperature: 0.3 }).then(function (r) {
        var obj = parseJsonOrThrow(r.content, "月报解读");
        if (!obj.headline && !(obj.highlights || []).length && !(obj.next_month || []).length) {
          throw new Error("AI 没有给出有效的月报解读，请重试");
        }
        var result = {
          headline: String(obj.headline || "").slice(0, 120),
          score: Math.max(0, Math.min(100, Number(obj.score) || 0)),
          highlights: (obj.highlights || []).slice(0, 4).map(function (x) { return String(x).slice(0, 160); }),
          cautions: (obj.cautions || []).slice(0, 4).map(function (x) { return String(x).slice(0, 160); }),
          next_month: (obj.next_month || []).slice(0, 4).map(function (x) { return String(x).slice(0, 160); }),
          model: r.model || "",
          created_at: Date.now()
        };
        try { localStorage.setItem("bj_ai_report_" + rep.month, JSON.stringify(result)); } catch (e) {}
        if (window.LocalDB && LocalDB.setSetting) LocalDB.setSetting("ai_report_" + rep.month, JSON.stringify(result)).catch(function () {});
        return result;
      });
    });
  }

  function getReportAI(month) {
    try {
      var raw = localStorage.getItem("bj_ai_report_" + month);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  window.AIAgent = {
    tools: TOOL_NAMES.slice(),
    planToday: planToday,
    getLastPlan: getLastPlan,
    interpretReport: interpretReport,
    getReportAI: getReportAI,
    executeTool: executeTool
  };
})();
