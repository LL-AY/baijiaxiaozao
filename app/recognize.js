/* 百家小灶 · 拍食材识别
 * 流程：拍照/相册 → 8×8 灰度签名 → 与本机食材签名库比对 → 候选确认 → 属性/禁忌/三种做法
 * 说明：识别全部在浏览器本机完成，照片不上传；算法是可解释的颜色结构相似度，不冒充 AI。
 */
(function () {
  "use strict";

  var UIx = window.UI;
  var SIG = null;              // { foodId: [64 numbers] }
  var sigError = "";
  var state = { foodId: "", candidates: [], recorded: {}, busy: false };
  var root, camEl, resultEl, detailEl;

  /* ---------- 1. 签名与相似度 ---------- */
  function loadSignatures() {
    return fetch("assets/recog/signatures.json", { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("识别库读取失败（" + r.status + "）");
        return r.json();
      })
      .then(function (json) { SIG = json; return json; })
      .catch(function (e) {
        sigError = e.message || "识别库读取失败";
        return null;
      });
  }

  /* 取图片中心正方形，缩放成 8×8 灰度（与签名库生成方式一致） */
  function signatureOf(img) {
    var cv = document.createElement("canvas");
    cv.width = 8; cv.height = 8;
    var ctx = cv.getContext("2d");
    var side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    var sx = ((img.naturalWidth || img.width) - side) / 2;
    var sy = ((img.naturalHeight || img.height) - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, 8, 8);
    var d = ctx.getImageData(0, 0, 8, 8).data;
    var out = [];
    for (var i = 0; i < 64; i++) out.push((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3 / 255);
    return out;
  }

  /* 去均值归一化相关：只看明暗结构，不受整体亮度影响 */
  function similarity(a, b) {
    var ma = 0, mb = 0, i;
    for (i = 0; i < 64; i++) { ma += a[i]; mb += b[i]; }
    ma /= 64; mb /= 64;
    var num = 0, da = 0, db = 0, x, y;
    for (i = 0; i < 64; i++) {
      x = a[i] - ma; y = b[i] - mb;
      num += x * y; da += x * x; db += y * y;
    }
    if (!da || !db) return 0;
    return num / Math.sqrt(da * db);
  }

  function matchTop(sig, n) {
    var list = [];
    Object.keys(SIG || {}).forEach(function (id) {
      var corr = similarity(sig, SIG[id]);
      list.push({ id: id, pct: Math.round(Math.max(0, corr) * 100) });
    });
    list.sort(function (a, b) { return b.pct - a.pct; });
    return list.slice(0, n || 4);
  }

  function foodOf(id) {
    for (var i = 0; i < FOODS.length; i++) if (FOODS[i].id === id) return FOODS[i];
    return null;
  }
  function imgOf(id) { return (window.FOOD_IMG && window.FOOD_IMG[id]) || ""; }

  function showPhoto(data) {
    var old = camEl.querySelector("img");
    if (old) old.remove();
    var img = document.createElement("img");
    img.src = data;
    img.alt = "刚拍的食材";
    camEl.appendChild(img);
    camEl.classList.add("has");
    document.getElementById("rcRetake").hidden = false;
  }

  /* ---------- 2. 拍照 ---------- */
  function handleFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { UIx.toast("请选择图片文件", "err"); return; }
    UIx.toast("正在看图…");
    UIx.compressImage(file, { max: 1000, maxChars: 520 * 1024 }).then(function (data) {
      showPhoto(data);
      var q = (window.AIClient && AIClient.inspectImage) ? AIClient.inspectImage(data) : Promise.resolve(null);
      q.then(function (quality) {
        state.quality = quality;
        return aiRecognize(data);
      }).then(function (handled) {
        if (!handled) renderAISetup(data);
      });
    }).catch(function (e) {
      renderError(e.message || "图片读取失败，换一张试试");
    });
  }

  /* ---------- AI 视觉识别（菜品 / 食材） ---------- */
  var AI_PROMPT =
    "你是中餐食材与菜品识别助手。只输出 JSON，不要 Markdown，不要解释。格式：" +
    '{"kind":"dish|ingredients|unknown","dish":"菜名或空字符串","cuisine":"菜系","ingredients":["食材1","食材2"],"confidence":0.0,"note":"一句话说明"}\n' +
    "判断规则：\n" +
    "1. 如果拍的是做好的菜，kind=dish，给出菜名、菜系和主要食材；\n" +
    "2. 如果拍的是生的食材或一堆食材，kind=ingredients，dish 留空，尽量列全看到的食材；\n" +
    "3. 看不清就 kind=unknown。\n" +
    "菜系只能从：川菜、粤菜、湘菜、浙菜、鲁菜、徽菜、闽菜、苏菜、东北菜、云贵菜、西北菜、其他、家常菜 里选一个。\n" +
    "confidence 是 0 到 1 的小数。不要输出 JSON 以外的任何文字。";

  function foodByName(name) {
    var n = String(name || "").replace(/[（(].*?[）)]/g, "").trim();
    if (!n) return null;
    var i, f, alias;
    for (i = 0; i < FOODS.length; i++) {
      f = FOODS[i];
      if (f.name === n) return f;
      alias = Array.isArray(f.alias) ? f.alias.join(",") : String(f.alias || "");
      if (alias.split(/[,，、]/).indexOf(n) >= 0) return f;
    }
    for (i = 0; i < FOODS.length; i++) {
      f = FOODS[i];
      if (f.name.indexOf(n) >= 0 || n.indexOf(f.name) >= 0) return f;
    }
    return null;
  }

  function cuisineOf(name) {
    var list = (window.Cuisine && Cuisine.LIST) || ["家常菜", "川菜", "粤菜", "湘菜", "浙菜", "鲁菜", "徽菜", "闽菜", "苏菜", "东北菜", "云贵菜", "西北菜", "其他"];
    return list.indexOf(name) >= 0 ? name : "家常菜";
  }

  function aiRecognize(data) {
    if (!Auth.isLoggedIn() || !window.AIClient) {
      renderAISetup(data, "请先登录并配置 AI 模型，再使用 AI 看图识别。");
      return Promise.resolve(true);
    }
    return AIClient.available().then(function (ok) {
      if (!ok) {
        renderAISetup(data, "还没有配置 AI 模型，请先到「我的 → AI 模型」配置（可测试文本与看图）。");
        return true;
      }
      var q = state.quality;
      var loadingText = q && q.dark ? "照片有点暗，AI 正在尽量看清…" :
        q && q.blurry ? "照片有点模糊，AI 正在尽量看清…" : "AI 正在看这张图，认菜名和食材…";
      resultEl.innerHTML = UIx.loadingState(loadingText);
      return AIClient.vision(data, AI_PROMPT, { maxTokens: 600, temperature: 0.1 }).then(function (r) {
        var res = AIClient.json(r.content);
        if (!res) {
          renderAIFailure(data, "AI 返回的不是有效 JSON，请重试");
          return true;
        }
        if (res.kind === "unknown" || (!res.dish && !(res.ingredients || []).length)) {
          renderAIUnclear(res, data);
          return true;
        }
        renderAI(res, data);
        return true;
      }).catch(function (e) {
        renderAIFailure(data, AIClient.errText(e));
        return true;
      });
    }).catch(function (e) {
      renderAIFailure(data, (e && e.message) || "AI 识别失败");
      return true;
    });
  }

  function bindFallbackActions(data) {
    var retry = document.getElementById("rcAiRetry");
    if (retry) retry.onclick = function () { aiRecognize(data); };
    var local = document.getElementById("rcAiLocal2");
    if (local) local.onclick = function () {
      UIx.toast("改用本地 8×8 应急识别（非 AI）…");
      recognize(data);
    };
    var form = document.getElementById("rcSearchForm");
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      var q = document.getElementById("rcSearchInput").value.trim();
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    };
  }

  function renderAISetup(data, reason) {
    resultEl.innerHTML =
      '<div class="rc-ai-head"><span class="rc-ai-badge">AI 看图</span><span class="rc-ai-model">未就绪</span></div>' +
      '<div class="rc-ai-dish"><b>先配置 AI 模型，再用 AI 识别</b></div>' +
      '<p class="rc-sub">' + UIx.esc(reason || "登录并配置 AI 模型后，AI 会识别菜品/食材、菜系和置信度；也可以先用本地应急识别。") + "</p>" +
      '<div class="rc-ai-ops">' +
        '<a class="bj-btn bj-btn-primary bj-btn-sm" href="profile.html?ai=1">去配置 AI 模型</a>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rcAiLocal2">用本地应急识别（非 AI）</button>' +
      "</div>" +
      '<form id="rcSearchForm" style="display:flex;gap:8px;margin-top:12px">' +
        '<input class="bj-input" id="rcSearchInput" placeholder="也可以直接搜，如：山药" autocomplete="off">' +
        '<button type="submit" class="bj-btn bj-btn-ghost bj-btn-sm">去查</button>' +
      "</form>";
    bindFallbackActions(data);
  }

  function renderAIFailure(data, message) {
    resultEl.innerHTML =
      '<div class="rc-ai-head"><span class="rc-ai-badge">AI 看图</span><span class="rc-ai-model">调用失败</span></div>' +
      '<div class="rc-ai-dish"><b>AI 这次没看清</b></div>' +
      '<p class="rc-ai-warn">' + UIx.esc(message || "模型暂时不可用，请稍后重试") + "</p>" +
      '<p class="rc-sub">没有自动切换成规则识别，避免把本地结果当成 AI 结果。可以重试 AI，或手动选择本地应急识别。</p>' +
      '<div class="rc-ai-ops">' +
        '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" id="rcAiRetry">重试 AI 识别</button>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rcAiLocal2">用本地应急识别（非 AI）</button>' +
        '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="profile.html?ai=1">检查 AI 配置</a>' +
      "</div>" +
      '<form id="rcSearchForm" style="display:flex;gap:8px;margin-top:12px">' +
        '<input class="bj-input" id="rcSearchInput" placeholder="也可以直接搜，如：山药" autocomplete="off">' +
        '<button type="submit" class="bj-btn bj-btn-ghost bj-btn-sm">去查</button>' +
      "</form>";
    bindFallbackActions(data);
  }

  function qualityText() {
    var q = state.quality;
    if (!q || !q.ok) return "";
    var parts = [];
    if (q.dark) parts.push("照片偏暗（亮度 " + q.brightness + "/255）");
    if (q.blurry) parts.push("照片偏糊（清晰度 " + q.sharpness + "）");
    return parts.length ? parts.join("，") + "，识别可能不准。建议靠近一点、光线足一些再拍。" : "";
  }

  function renderAIUnclear(res, data) {
    var reason = qualityText() || (res && res.note ? res.note : "");
    resultEl.innerHTML =
      '<div class="rc-ai-head"><span class="rc-ai-badge">AI 看图</span><span class="rc-ai-model">这张没看清</span></div>' +
      '<div class="rc-ai-dish"><b>换一张更清楚的试试</b></div>' +
      '<p class="rc-sub">可能原因：图片太模糊、光线太暗、离得太远，或者主体被遮挡。</p>' +
      (reason ? '<p class="rc-ai-warn">' + UIx.esc(reason) + "</p>" : "") +
      '<div class="rc-ai-ops">' +
        '<label class="bj-btn bj-btn-primary bj-btn-sm" for="rcFile">重拍一张</label>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rcAiLocal2">用本地应急识别（非 AI）</button>' +
      "</div>" +
      '<form id="rcSearchForm" style="display:flex;gap:8px;margin-top:12px">' +
        '<input class="bj-input" id="rcSearchInput" placeholder="也可以直接搜，如：山药" autocomplete="off">' +
        '<button type="submit" class="bj-btn bj-btn-ghost bj-btn-sm">去查</button>' +
      "</form>";
    var local = document.getElementById("rcAiLocal2");
    if (local) local.onclick = function () {
      UIx.toast("改用本地 8×8 应急识别（非 AI）…");
      recognize(data);
    };
    var form = document.getElementById("rcSearchForm");
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      var q = document.getElementById("rcSearchInput").value.trim();
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    };
  }

  function renderAI(res, data) {
    var ingredients = (res.ingredients || []).slice(0, 12).map(function (x) { return String(x).trim(); }).filter(Boolean);
    var matched = [];
    var unmatched = [];
    ingredients.forEach(function (name) {
      var f = foodByName(name);
      if (f) {
        if (matched.map(function (x) { return x.id; }).indexOf(f.id) < 0) matched.push(f);
      } else {
        unmatched.push(name);
      }
    });
    var conf = Math.round((Number(res.confidence) || 0) * 100);
    var kind = res.kind === "dish" ? "dish" : res.kind === "ingredients" ? "ingredients" : "unknown";
    var cuisine = cuisineOf(res.cuisine);
    var dish = String(res.dish || "").trim();
    var idList = matched.map(function (f) { return f.id; });
    var warn = qualityText();
    if (!warn && conf > 0 && conf < 35) warn = "AI 也只有 " + conf + "% 的把握，可能是光线、角度或同类食材混淆。";

    resultEl.innerHTML =
      '<div class="rc-ai-head"><span class="rc-ai-badge">AI 看图</span>' +
        '<span class="rc-ai-model">Qwen3-VL' + (conf ? " · 置信度 " + conf + "%" : "") + "</span></div>" +
      (warn ? '<p class="rc-ai-warn">' + UIx.esc(warn) + "</p>" : "") +
      (kind === "dish" && dish
        ? '<div class="rc-ai-dish"><b>' + UIx.esc(dish) + "</b>" +
            '<span class="cuisine-badge">' + UIx.esc(cuisine) + "</span></div>"
        : '<div class="rc-ai-dish"><b>' + (kind === "ingredients" ? "看出一堆食材" : "看得不太确定") + "</b></div>") +
      (res.note ? '<p class="rc-sub">' + UIx.esc(res.note) + "</p>" : "") +
      (matched.length
        ? '<div class="rc-ai-chips">' + matched.map(function (f) {
            return '<button type="button" class="rc-ai-chip" data-food="' + f.id + '">' + UIx.esc(f.name) + "</button>";
          }).join("") + "</div>"
        : '<p class="rc-sub">这些食材在本地食材库里还没收录，可以用下面的搜索查一下。</p>') +
      (unmatched.length
        ? '<p class="rc-sub">没收录：' + unmatched.map(function (x) { return UIx.esc(x); }).join("、") + "</p>"
        : "") +
      '<div class="rc-ai-ops">' +
        (matched.length >= 2
          ? '<a class="bj-btn bj-btn-primary bj-btn-sm" href="peicai.html?foods=' + encodeURIComponent(idList.join(",")) + '">直接去智能配菜</a>'
          : "") +
        (matched.length === 1
          ? '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="peicai.html?foods=' + encodeURIComponent(idList[0]) + '">拿它去配菜</a>'
          : "") +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="rcAiLocal">本地应急识别（非 AI）</button>' +
      "</div>" +
      '<p class="rc-sub" style="margin-top:10px">AI 会看整张图；点上面的食材可以看性味、禁忌和做法。</p>';

    resultEl.querySelectorAll("[data-food]").forEach(function (el) {
      el.addEventListener("click", function () {
        selectFood(el.getAttribute("data-food"), true);
      });
    });
    var local = document.getElementById("rcAiLocal");
    if (local) local.onclick = function () {
      UIx.toast("改用本地 8×8 应急识别（非 AI）…");
      recognize(data);
    };
    if (matched.length) selectFood(matched[0].id, false);
    else if (window.Cuisine) {
      Repo.activities.add(Auth.userId(), "recognize", { dish: dish || "", cuisine: cuisine, source: "ai" }).catch(function () {});
    }
  }

  function recognize(data) {
    if (!SIG) {
      renderError(sigError || "识别库还没加载好，可以直接手动搜索");
      return;
    }
    resultEl.innerHTML = UIx.loadingState("正在认这是什么东西…");
    var img = new Image();
    img.onload = function () {
      try {
        var sig = signatureOf(img);
        state.candidates = matchTop(sig, 4);
        renderCandidates();
        if (state.candidates.length) selectFood(state.candidates[0].id, false);
      } catch (e) {
        renderError("这张图读不出结构，换一张更清楚的");
      }
    };
    img.onerror = function () { renderError("图片解码失败，换一张试试"); };
    img.src = data;
  }

  /* ---------- 3. 候选与详情 ---------- */
  function levelOf(pct) {
    if (pct >= 55) return { text: "比较像", cls: "ok" };
    if (pct >= 35) return { text: "有点像", cls: "mid" };
    return { text: "不太确定", cls: "low" };
  }

  function renderCandidates() {
    var low = state.candidates.length && state.candidates[0].pct < 35;
    resultEl.innerHTML =
      '<p class="rc-sub" style="margin:0 0 6px"><span class="rc-ai-badge">本地应急识别</span> 颜色结构相似度，不冒充 AI；AI 失败时可作为应急参考。</p>' +
      '<h3 style="font-size:16px;font-weight:800;margin-bottom:4px">' + (low ? "我不太确定，帮我确认一下" : "看着像这几种") + "</h3>" +
      '<p class="rc-sub" style="margin-top:0">点一下确认；不是它就在下面手动搜。</p>' +
      state.candidates.map(function (c) {
        var f = foodOf(c.id);
        var lv = levelOf(c.pct);
        return '<div class="rc-cand ' + (c.id === state.foodId ? "on" : "") + '" data-food="' + c.id + '">' +
          '<span class="thumb" style="background-image:url(\'' + UIx.esc(imgOf(c.id)) + '\')"></span>' +
          "<div><b>" + UIx.esc(f ? f.name : c.id) + "</b><br><span>" +
            UIx.esc(f ? f.category + " · " + f.tendency : "") + " · " + lv.text + "</span></div>" +
          '<span class="pct">' + c.pct + "%</span></div>";
      }).join("") +
      '<div class="rc-manual">' +
        '<form id="rcSearchForm" style="display:flex;gap:8px">' +
          '<input class="bj-input" id="rcSearchInput" placeholder="不是它？输入食材名，如：山药" autocomplete="off">' +
          '<button type="submit" class="bj-btn bj-btn-ghost bj-btn-sm">去查</button>' +
        "</form>" +
        '<p class="rc-sub">识别靠颜色和明暗结构，深色酱料、切开的水果容易认错，确认一下更稳。</p>' +
      "</div>";

    resultEl.querySelectorAll("[data-food]").forEach(function (el) {
      el.addEventListener("click", function () { selectFood(el.getAttribute("data-food"), true); });
    });
    var form = document.getElementById("rcSearchForm");
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      var q = document.getElementById("rcSearchInput").value.trim();
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    };
  }

  function selectFood(id, scroll) {
    var f = foodOf(id);
    if (!f) return;
    state.foodId = id;
    resultEl.querySelectorAll("[data-food]").forEach(function (el) {
      el.classList.toggle("on", el.getAttribute("data-food") === id);
    });
    renderDetail(f);
    if (scroll && detailEl) {
      try { detailEl.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
    }
    record(f);
  }

  function record(f) {
    if (!Auth.isLoggedIn() || state.recorded[f.id]) return;
    state.recorded[f.id] = 1;
    Repo.activities.add(Auth.userId(), "recognize", { foodId: f.id, food: f.name }).catch(function () {});
  }

  function tagOf(f) {
    if (f.nature === "温" || f.nature === "热") return "暖身";
    if (f.nature === "寒" || f.nature === "凉") return "清淡";
    return "家常菜";
  }

  /* ---------- 4. 三种做法 ---------- */
  function avoidList() {
    var me = Auth.current();
    return String((me && me.avoid) || "").split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function pickDishes(f) {
    var avoid = avoidList();
    var picked = [];
    var used = {};

    function blocked(name, lines) {
      var hay = name + " " + (lines || []).join(" ");
      return avoid.some(function (a) { return a && hay.indexOf(a) >= 0; });
    }

    var recipes = (Repo.state().recipes || []).filter(function (r) {
      if (r.draft) return false;
      var hay = (r.title || "") + " " + (r.ingredients || []).map(function (i) { return i.name; }).join(" ");
      return hay.indexOf(f.name) >= 0 || (f.alias && hay.indexOf(f.alias) >= 0);
    });
    recipes.forEach(function (r) {
      if (picked.length >= 3) return;
      if (used[r.title] || blocked(r.title, (r.ingredients || []).map(function (i) { return i.name; }))) return;
      used[r.title] = 1;
      picked.push({
        kind: "recipe", id: r.id, name: r.title, minutes: r.minutes,
        level: r.difficulty, tags: r.tags || [], cover: r.cover || "", intro: r.intro || "",
        steps: (r.steps || []).map(function (s) { return s.text; })
      });
    });

    (window.PEICAI_DISHES || []).forEach(function (d) {
      if (picked.length >= 3) return;
      if ((d.mains || []).indexOf(f.id) < 0) return;
      if (used[d.name] || blocked(d.name, d.mains.map(function (id) { return (foodOf(id) || {}).name || ""; }))) return;
      used[d.name] = 1;
      picked.push({
        kind: "peicai", id: d.id, name: d.name, minutes: d.time, level: d.level,
        tags: [d.tag, tagOf(f)], cover: imgOf(d.img), intro: d.aux || "", steps: d.steps || [], tips: d.tips
      });
    });

    (window.PEICAI_FREEFORM || []).forEach(function (ff) {
      if (picked.length >= 3 || used[ff.name]) return;
      used[ff.name] = 1;
      picked.push({
        kind: "freeform", id: ff.name, name: ff.name, minutes: 15, level: "简单",
        tags: [tagOf(f)], cover: "", intro: ff.desc || "", steps: ff.steps || []
      });
    });

    return picked.slice(0, 3);
  }

  function dishCard(d, f) {
    var cover = d.cover ? ' style="background-image:url(\'' + UIx.esc(d.cover) + '\')"' : "";
    var steps = (d.steps || []).map(function (s, i) {
      return "<li>" + UIx.esc(s) + "</li>";
    }).join("");
    return '<div class="rc-dish-card">' +
      '<div class="rc-dish-head">' +
        '<span class="rc-dish-cover"' + cover + ">" + (d.cover ? "" : "🍳") + "</span>" +
        "<div><b>" + UIx.esc(d.name) + "</b>" +
          '<span class="rc-dish-meta">' + (d.minutes || 0) + " 分钟 · " + UIx.esc(d.level || "简单") +
          (d.tags && d.tags.length ? " · " + UIx.esc(d.tags.slice(0, 2).join(" / ")) : "") + "</span></div>" +
      "</div>" +
      (d.intro ? '<p class="rc-dish-intro">' + UIx.esc(d.intro) + "</p>" : "") +
      (steps ? "<ol class=\"rc-dish-steps\">" + steps + "</ol>" : "") +
      '<div class="rc-dish-ops">' +
        '<button type="button" class="bj-btn bj-btn-primary bj-btn-sm" data-cook="' + UIx.esc(d.name) + '" data-tag="' + UIx.esc(tagOf(f)) + '">做完了，打卡</button>' +
        (d.kind === "recipe"
          ? '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="recipe.html?id=' + encodeURIComponent(d.id) + '">看完整教程</a>'
          : '<a class="bj-btn bj-btn-ghost bj-btn-sm" href="peicai.html">去配菜</a>') +
      "</div></div>";
  }

  function renderDetail(f) {
    var dishes = pickDishes(f);
    var clash = (f.clash || []).map(function (c) {
      return "<li><b>" + UIx.esc(c.food) + "</b> —— " + UIx.esc(c.reason) + "</li>";
    }).join("") || "<li>暂未收录明确禁忌，任何食材都别过量。</li>";
    var match = (f.match || []).slice(0, 3).map(function (m) {
      return '<span class="rp-tag">' + UIx.esc(m.food) + "</span>";
    }).join("") || '<span class="rp-tag">按家常做法搭配</span>';

    detailEl.innerHTML =
      '<section class="kt-section">' +
        '<div class="kt-sec-head"><h2>' + UIx.esc(f.name) + " · " + UIx.esc(f.tendency) + "</h2>" +
          '<a href="explore.html?q=' + encodeURIComponent(f.name) + '">看完整词条 →</a></div>' +
        '<div class="rc-info">' +
          '<p><b>性味归经</b>：' + UIx.esc(f.nature) + " / " + UIx.esc(f.flavor) + " / " + UIx.esc(f.meridian) + "</p>" +
          '<p><b>能做什么</b>：' + UIx.esc(f.efficacy) + "</p>" +
          '<p><b>不能和什么同吃</b>：</p><ul class="rc-clash">' + clash + "</ul>" +
          '<p><b>这些人要少吃</b>：' + UIx.esc(f.taboos || "无特殊禁忌，适量即可") + "</p>" +
          '<p><b>适合搭配</b>：' + match + "</p>" +
        "</div>" +
      "</section>" +
      '<section class="kt-section">' +
        '<div class="kt-sec-head"><h2>适合你的三种做法</h2>' +
          '<span style="font-size:12px;color:#a89080">已避开你的忌口' + (avoidList().length ? "（" + UIx.esc(avoidList().join("、")) + "）" : "") + "</span></div>" +
        (dishes.length
          ? '<div class="rc-dish-grid">' + dishes.map(function (d) { return dishCard(d, f); }).join("") + "</div>"
          : UIx.emptyState("暂时没有合适的做法", "去食材库看看别的搭配")) +
      "</section>" +
      '<p class="rc-sub" style="margin-bottom:24px">饮食禁忌来自公开食疗资料，仅供参考，不能替代医生建议。身体不适请及时就医。</p>';

    detailEl.querySelectorAll("[data-cook]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        Checkin.open({
          dish: btn.getAttribute("data-cook"),
          tags: [btn.getAttribute("data-tag"), "拍食材"],
          onDone: function () {
            UIx.toast("已进我的灶台", "ok");
            setTimeout(function () { location.href = "index.html"; }, 800);
          }
        });
      });
    });
  }

  function renderError(msg) {
    resultEl.innerHTML =
      '<h3 style="font-size:16px;font-weight:800">这张没认出来</h3>' +
      '<p class="rc-sub">' + UIx.esc(msg) + "</p>" +
      '<p class="rc-sub">可以换个角度、离近一点再拍，或者直接手动查：</p>' +
      '<form id="rcSearchForm" style="display:flex;gap:8px;margin-top:8px">' +
        '<input class="bj-input" id="rcSearchInput" placeholder="输入食材名，如：山药" autocomplete="off">' +
        '<button type="submit" class="bj-btn bj-btn-primary bj-btn-sm">去查</button>' +
      "</form>";
    var form = document.getElementById("rcSearchForm");
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      var q = document.getElementById("rcSearchInput").value.trim();
      if (!q) { UIx.toast("先写个食材名", "err"); return; }
      location.href = "explore.html?q=" + encodeURIComponent(q);
    };
  }

  function renderIdle() {
    resultEl.innerHTML =
      '<h3 style="font-size:16px;font-weight:800">等你拍一张</h3>' +
      '<p class="rc-sub">拍完会先给你 3-4 个候选，你确认哪个是；确认后才显示属性、禁忌和三种做法。</p>' +
      '<p class="rc-sub">为什么先确认：颜色相近的食材（土豆 / 山药 / 莲藕）机器容易混，确认一下比直接猜更靠谱。</p>' +
      '<form id="rcSearchForm" style="display:flex;gap:8px;margin-top:10px">' +
        '<input class="bj-input" id="rcSearchInput" placeholder="也可以直接搜，如：山药" autocomplete="off">' +
        '<button type="submit" class="bj-btn bj-btn-ghost bj-btn-sm">去查</button>' +
      "</form>";
    var form = document.getElementById("rcSearchForm");
    if (form) form.onsubmit = function (e) {
      e.preventDefault();
      var q = document.getElementById("rcSearchInput").value.trim();
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    };
  }

  /* ---------- 5. 启动 ---------- */
  function init() {
    root = document.getElementById("rcRoot");
    camEl = document.getElementById("rcCam");
    resultEl = document.getElementById("rcResult");
    detailEl = document.getElementById("rcDetail");

    document.getElementById("rcFile").addEventListener("change", function (e) {
      if (e.target.files[0]) handleFile(e.target.files[0]);
      e.target.value = "";
    });
    document.getElementById("rcRetake").addEventListener("click", function () {
      var img = camEl.querySelector("img");
      if (img) img.remove();
      camEl.classList.remove("has");
      this.hidden = true;
      detailEl.innerHTML = "";
      renderIdle();
    });
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sample]");
      if (!b) return;
      var url = b.getAttribute("data-sample");
      UIx.toast("正在加载示例…");
      fetch(url).then(function (r) { return r.blob(); }).then(function (blob) {
        handleFile(new File([blob], "sample.jpg", { type: blob.type || "image/jpeg" }));
      }).catch(function () { renderError("示例图没加载出来，直接拍照吧"); });
    });

    renderIdle();
    loadSignatures().then(function (sig) {
      if (!sig) {
        renderError(sigError + "，可以手动搜索");
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
