/* 百家小灶 · 视觉模型客户端
 * 只和本站服务端说话，密钥由服务端保管；页面里不会出现任何 API Key。
 */
(function () {
  "use strict";

  var cached = null;
  var cachedToken = null;
  var loading = null;
  var loadingToken = null;

  function config(force) {
    var tk = API.token();
    if (cached && !force && cachedToken === tk) return Promise.resolve(cached);
    if (loading && !force && loadingToken === tk) return loading;
    loadingToken = tk;
    loading = API.request("/api/ai/config").then(function (c) {
      cached = c;
      cachedToken = tk;
      loading = null;
      loadingToken = null;
      return c;
    }).catch(function (e) {
      loading = null;
      loadingToken = null;
      throw e;
    });
    return loading;
  }

  function available() {
    return config().then(function (c) {
      return !!(c.server && c.server.configured) || !!(c.mine && c.mine.hasKey);
    }).catch(function () { return false; });
  }

  function chat(messages, opts) {
    opts = opts || {};
    return API.request("/api/ai/chat", {
      method: "POST",
      timeout: opts.timeout || 120000,
      body: {
        messages: messages,
        model: opts.model || "",
        task: opts.task || "",
        temperature: opts.temperature,
        max_tokens: opts.maxTokens || 800
      }
    });
  }

  function vision(dataUrl, prompt, opts) {
    return chat([{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: dataUrl } }
      ]
    }], {
      task: "vision",
      timeout: opts && opts.timeout,
      model: opts && opts.model,
      temperature: opts && opts.temperature,
      maxTokens: opts && opts.maxTokens
    });
  }

  /* 模型偶尔会包 ```json ``` 或前后带解释，这里只取第一个 JSON 对象/数组 */
  function json(text) {
    var s = String(text || "").trim();
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    var start = s.search(/[\[{]/);
    if (start < 0) return null;
    var open = s[start];
    var close = open === "{" ? "}" : "]";
    var depth = 0;
    var inStr = false;
    var esc = false;
    for (var i = start; i < s.length; i++) {
      var ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (!depth) {
          try { return JSON.parse(s.slice(start, i + 1)); } catch (e) { return null; }
        }
      }
    }
    return null;
  }

  function errText(e) {
    if (!e) return "模型暂时不可用";
    if (e.code === "AI_NOT_CONFIGURED") return "还没有配置模型，可到「我的 → AI 模型」填写";
    return e.message || "模型暂时不可用";
  }

  /* 把模型返回的食材名对到本地食材库 */
  function foodByName(name) {
    var foods = window.FOODS || [];
    var n = String(name || "").replace(/[（(].*?[）)]/g, "").trim();
    if (!n) return null;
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

  /* 拍照前先粗看亮度和清晰度，给用户一个“为什么认不出”的提示 */
  function inspectImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var N = 64;
          var cv = document.createElement("canvas");
          cv.width = N; cv.height = N;
          var ctx = cv.getContext("2d");
          var side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          var sx = ((img.naturalWidth || img.width) - side) / 2;
          var sy = ((img.naturalHeight || img.height) - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, N, N);
          var data = ctx.getImageData(0, 0, N, N).data;
          var gray = new Array(N * N);
          var sum = 0;
          for (var i = 0; i < N * N; i++) {
            var g = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
            gray[i] = g;
            sum += g;
          }
          var brightness = sum / (N * N);
          var lapSum = 0, lapSq = 0, count = 0;
          for (var y = 1; y < N - 1; y++) {
            for (var x = 1; x < N - 1; x++) {
              var k = y * N + x;
              var lap = 4 * gray[k] - gray[k - 1] - gray[k + 1] - gray[k - N] - gray[k + N];
              lapSum += lap;
              lapSq += lap * lap;
              count++;
            }
          }
          var lapMean = lapSum / count;
          var sharpness = lapSq / count - lapMean * lapMean;
          resolve({
            ok: true,
            brightness: Math.round(brightness),
            sharpness: Math.round(sharpness),
            dark: brightness < 45,
            blurry: sharpness < 300
          });
        } catch (e) {
          resolve({ ok: false });
        }
      };
      img.onerror = function () { resolve({ ok: false }); };
      img.src = src;
    });
  }

  window.AIClient = {
    config: config,
    available: available,
    chat: chat,
    vision: vision,
    json: json,
    errText: errText,
    foodByName: foodByName,
    inspectImage: inspectImage,
    reset: function () { cached = null; loading = null; }
  };
})();
