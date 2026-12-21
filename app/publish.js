/* ===== 百家小灶 · 发布器（图文 / 视频） ===== */
(function () {
  "use strict";

  var UIx = window.UI;
  var root;
  var draft = null;
  var editingId = "";
  var saveTimer = null;
  var videoPoster = "";
  var saving = false;
  var cuisineTimer = null;
  var cuisineManual = false;
  var cuisineFromVision = false;

  var TAGS = ["家常菜", "食疗", "翻车现场", "一人食", "快手菜", "深夜食堂"];
  var DIFFS = ["简单", "适中", "有点挑战"];

  function blank() {
    return {
      id: "", type: "image", title: "", intro: "", cover: "",
      minutes: 30, difficulty: "简单", tags: [], ingredients: [{ name: "", amount: "" }],
      steps: [{ text: "", image: "" }], videoId: "", videoPlaceholder: false,
      cuisine: "家常菜", draft: true, createdAt: 0, updatedAt: 0
    };
  }

  function requireLogin() {
    if (Auth.isLoggedIn()) return true;
    root.innerHTML = '<div class="auth-wrap">' +
      '<h2 style="font-size:20px;font-weight:800;margin-bottom:8px">登录后才能发布</h2>' +
      '<p style="font-size:13px;color:var(--bj-ink-soft);line-height:1.7;margin-bottom:16px">演示账号：demo / 123456，也可以自己注册一个。</p>' +
      '<a class="bj-btn bj-btn-primary" href="profile.html?next=publish">去登录 / 注册</a>' +
      "</div>";
    return false;
  }

  function shellHTML() {
    return '<a class="rd-back" href="community.html">← 回社区</a>' +
      '<div class="bj-page-head"><span class="bj-eyebrow">开火记录</span>' +
        "<h1 style=\"margin-top:8px\">" + (editingId ? "编辑教程" : "发布我的小灶") + "</h1>" +
        "<p>不用写得像菜谱书，写清楚你怎么做的、哪里翻了车，就很有用。</p></div>" +

      '<div class="pub-type" id="pvType">' +
        '<button type="button" data-type="image" class="' + (draft.type === "image" ? "on" : "") + '">' +
          "<b>图文教程</b><span>封面 + 食材 + 分步图文</span></button>" +
        '<button type="button" data-type="video" class="' + (draft.type === "video" ? "on" : "") + '">' +
          "<b>视频教程</b><span>上传视频 + 文字步骤</span></button>" +
      "</div>" +

      '<div class="pub-block">' +
        '<h3>基本信息</h3>' +
        '<div class="bj-field"><label for="pvTitle">菜名 <span style="color:#c0392b">*</span></label>' +
          '<input class="bj-input" id="pvTitle" maxlength="24" placeholder="例如：番茄炒蛋" value="' + UIx.esc(draft.title) + '"></div>' +
        '<div class="bj-field"><label for="pvIntro">一句话简介 <small>最多 80 字</small></label>' +
          '<textarea class="bj-textarea" id="pvIntro" maxlength="80" style="min-height:70px" placeholder="这道菜最关键的一步是什么？">' + UIx.esc(draft.intro) + "</textarea></div>" +
        '<div class="pub-row">' +
          '<div class="bj-field"><label for="pvMinutes">预计用时（分钟）</label><input class="bj-input" id="pvMinutes" type="number" min="1" max="600" value="' + draft.minutes + '"></div>' +
          '<div class="bj-field"><label for="pvDifficulty">难度</label><select class="bj-select" id="pvDifficulty">' +
            DIFFS.map(function (d) { return '<option value="' + d + '" ' + (draft.difficulty === d ? "selected" : "") + ">" + d + "</option>"; }).join("") +
          "</select></div>" +
        "</div>" +
        '<div class="bj-field"><label>话题标签</label><div class="cm2-chips" id="pvTags" style="margin:0"></div></div>' +
        '<div class="bj-field"><div class="cuisine-head"><label>菜系</label>' +
          '<button type="button" class="cuisine-detect" id="pvCuisineDetect">智能识别</button></div>' +
          '<div class="cuisine-chips" id="pvCuisine"></div>' +
          '<p class="cuisine-hint" id="pvCuisineHint"></p>' +
        "</div>" +
      "</div>" +

      '<div class="pub-block">' +
        '<h3>封面</h3>' +
        '<div class="pub-cover-pick">' +
          '<label class="pub-thumb ' + (draft.cover ? "has" : "") + '" id="pvCoverPick" for="pvCoverFile"' +
            (draft.cover ? ' style="background-image:url(\'' + UIx.esc(draft.cover) + '\')"' : "") + ">" +
            (draft.cover ? "" : "＋ 选择封面图") + "</label>" +
          '<input type="file" id="pvCoverFile" accept="image/jpeg,image/png,image/webp" hidden>' +
          '<div style="flex:1;min-width:180px;font-size:12.5px;color:var(--bj-ink-soft);line-height:1.8">' +
            "建议横图，会自动压缩为 WebP（最长边 1600px）。<br>没有封面也可以发布，会用灶火插画兜底。" +
          "</div>" +
        "</div>" +
      "</div>" +

      '<div class="pub-block" id="pvVideoBlock" ' + (draft.type === "video" ? "" : "hidden") + ">" +
        "<h3>视频 <small>mp4 / webm / mov，≤ 5 分钟、≤ 200MB</small></h3>" +
        '<div id="pvVideoState" style="font-size:13px;color:var(--bj-ink-soft);line-height:1.8">' +
          (draft.videoId ? "已上传视频，可重新选择替换。" : "选择本地视频，自动截取第一帧作封面。视频只存在本机浏览器。") +
        "</div>" +
        '<label class="bj-btn bj-btn-ghost bj-btn-sm" for="pvVideoFile" style="margin-top:10px;display:inline-flex">＋ 选择视频</label>' +
        '<input type="file" id="pvVideoFile" accept="video/mp4,video/webm,video/quicktime" hidden>' +
      "</div>" +

      '<div class="pub-block">' +
        '<h3>食材清单</h3><div id="pvIng"></div>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pvAddIng" style="margin-top:10px">＋ 添加食材</button>' +
      "</div>" +

      '<div class="pub-block">' +
        '<h3>分步做法 <small>每一步都可以配一张图</small></h3><div class="pub-steps" id="pvSteps"></div>' +
        '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" id="pvAddStep" style="margin-top:10px">＋ 添加一步</button>' +
      "</div>" +

      '<p class="pub-draft-tip" id="pvSaveState">草稿会在输入后自动保存</p>' +
      '<div class="pub-submit">' +
        '<button type="button" class="bj-btn bj-btn-ghost" id="pvDelete" style="margin-right:auto">删除草稿</button>' +
        '<button type="button" class="bj-btn bj-btn-ghost" id="pvPreview">预览</button>' +
        '<button type="button" class="bj-btn bj-btn-primary" id="pvPublish">发布</button>' +
      "</div>";
  }

  function renderTags() {
    document.getElementById("pvTags").innerHTML = TAGS.map(function (t) {
      return '<button type="button" data-tag="' + t + '" class="' + (draft.tags.indexOf(t) >= 0 ? "on" : "") + '">#' + t + "</button>";
    }).join("");
  }

  /* ---------- 菜系：先自动猜，用户可改 ---------- */
  function renderCuisine() {
    var box = document.getElementById("pvCuisine");
    if (!box || !window.Cuisine) return;
    box.innerHTML = Cuisine.LIST.map(function (c) {
      return '<button type="button" data-cuisine="' + c + '" class="' + (draft.cuisine === c ? "on" : "") + '">' + c + "</button>";
    }).join("");
  }

  function autoCuisine() {
    if (!window.Cuisine || cuisineManual || cuisineFromVision) return;
    collect();
    var names = draft.ingredients.map(function (i) { return i.name; }).filter(Boolean);
    if (!draft.title && !names.length) return;
    var res = Cuisine.classify(draft.title, names, draft.tags, draft.steps.map(function (s) { return s.text; }));
    draft.cuisine = res.cuisine;
    renderCuisine();
    var hint = document.getElementById("pvCuisineHint");
    if (hint) hint.textContent = "系统判断：" + res.cuisine + "（" + res.reason + "），不对就点上面的按钮改";
  }

  function scheduleCuisine() {
    clearTimeout(cuisineTimer);
    cuisineTimer = setTimeout(autoCuisine, 500);
  }

  /* ---------- 菜系：AI 看封面图 ---------- */
  var visionTimer = null;
  var AI_CUISINE_PROMPT =
    "你是中餐菜系识别助手。看这张菜品或食材照片，判断最可能的菜系。只输出 JSON，不要解释：" +
    '{"cuisine":"川菜","dish":"菜名或空","confidence":0.0,"reason":"一句话依据"}\n' +
    "菜系只能从：川菜、粤菜、湘菜、浙菜、鲁菜、徽菜、闽菜、苏菜、东北菜、云贵菜、西北菜、其他、家常菜 里选一个。";

  function cuisineHint(text) {
    var hint = document.getElementById("pvCuisineHint");
    if (hint) hint.textContent = text;
  }

  function aiCuisineFromImage(data) {
    if (!data || !window.AIClient || !window.Auth || !Auth.isLoggedIn()) return Promise.resolve(false);
    return AIClient.available().then(function (ok) {
      if (!ok) return false;
      cuisineHint("AI 正在看封面图判断菜系…");
      return AIClient.vision(data, AI_CUISINE_PROMPT, { maxTokens: 300, temperature: 0.1 }).then(function (r) {
        var res = AIClient.json(r.content);
        var c = res && res.cuisine;
        if (!c || !window.Cuisine || Cuisine.LIST.indexOf(c) < 0) return false;
        if (cuisineManual) {
          cuisineHint("AI 看图觉得像 " + c + "，但你已经手动选过，保留「" + draft.cuisine + "」");
          return true;
        }
        draft.cuisine = c;
        cuisineFromVision = true;
        renderCuisine();
        cuisineHint("AI 看图判断：" + c + (res.dish ? "（" + res.dish + "）" : "") +
          (res.reason ? "，" + res.reason : "") + "；不对就点上面的按钮改");
        scheduleSave();
        return true;
      }).catch(function (e) {
        cuisineHint("AI 看图失败：" + AIClient.errText(e) + "，可以点「智能识别」按文字判断");
        return false;
      });
    }).catch(function () { return false; });
  }

  function scheduleVisionCuisine() {
    clearTimeout(visionTimer);
    visionTimer = setTimeout(function () {
      if (draft.cover) aiCuisineFromImage(draft.cover);
    }, 700);
  }

  function renderIng() {
    document.getElementById("pvIng").innerHTML = draft.ingredients.map(function (it, i) {
      return '<div class="pub-step" style="margin-bottom:8px">' +
        '<span class="pub-step-no">' + (i + 1) + "</span>" +
        '<div class="pub-step-body" style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<input class="bj-input" style="flex:2;min-width:120px" data-ing="name" data-i="' + i + '" placeholder="食材名，如：番茄" value="' + UIx.esc(it.name) + '">' +
          '<input class="bj-input" style="flex:1;min-width:80px" data-ing="amount" data-i="' + i + '" placeholder="用量，如：2 个" value="' + UIx.esc(it.amount) + '">' +
          '<button type="button" class="bj-btn bj-btn-ghost bj-btn-sm" data-del-ing="' + i + '">删除</button>' +
        "</div></div>";
    }).join("");
  }

  function renderSteps() {
    document.getElementById("pvSteps").innerHTML = draft.steps.map(function (s, i) {
      return '<div class="pub-step" data-step="' + i + '">' +
        '<span class="pub-step-no">' + (i + 1) + "</span>" +
        '<div class="pub-step-body">' +
          '<textarea data-step-text="' + i + '" placeholder="第 ' + (i + 1) + ' 步：火多大、放什么、看到什么状态">' + UIx.esc(s.text) + "</textarea>" +
          (s.image ? '<img class="pub-step-img" src="' + UIx.esc(s.image) + '" alt="步骤图">' : "") +
          '<div class="pub-step-ops">' +
            '<label for="pvStepImg' + i + '" style="border:1px solid var(--bj-line);border-radius:10px;padding:4px 10px;font-size:11.5px;cursor:pointer;background:#fff">' + (s.image ? "换图" : "配图") + "</label>" +
            '<input type="file" id="pvStepImg' + i + '" data-step-img="' + i + '" accept="image/jpeg,image/png,image/webp" hidden>' +
            (s.image ? '<button type="button" data-rm-step-img="' + i + '">去掉图</button>' : "") +
            (i > 0 ? '<button type="button" data-move-up="' + i + '">上移</button>' : "") +
            (i < draft.steps.length - 1 ? '<button type="button" data-move-down="' + i + '">下移</button>' : "") +
            '<button type="button" data-del-step="' + i + '">删除</button>' +
          "</div>" +
        "</div></div>";
    }).join("");
  }

  function refreshCover() {
    var el = document.getElementById("pvCoverPick");
    if (!el) return;
    if (draft.cover) {
      el.classList.add("has");
      el.style.backgroundImage = "url('" + draft.cover + "')";
      el.textContent = "";
    } else {
      el.classList.remove("has");
      el.style.backgroundImage = "";
      el.textContent = "＋ 选择封面图";
    }
  }

  function setSaveState(text) {
    var el = document.getElementById("pvSaveState");
    if (el) el.textContent = text;
  }

  function ensureDraft() {
    if (draft.id) return Promise.resolve(draft);
    draft.id = UIx.uid("r-");
    draft.authorId = Auth.userId();
    draft.createdAt = Date.now();
    return Repo.recipes.create(draft).then(function () { return draft; });
  }

  function scheduleSave() {
    if (!draft || !Auth.isLoggedIn()) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 800);
  }

  function save(silent) {
    if (!draft) return Promise.resolve();
    return ensureDraft().then(function () {
      draft.updatedAt = Date.now();
      return Repo.recipes.update(draft);
    }).then(function () {
      var t = new Date();
      setSaveState("已自动保存 " + ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2));
      if (!silent) {/* 静默 */}
    }).catch(function () {
      setSaveState("自动保存失败，可能是本地空间不足");
    });
  }

  function collect() {
    draft.title = document.getElementById("pvTitle").value.trim();
    draft.intro = document.getElementById("pvIntro").value.trim();
    draft.minutes = Math.max(1, parseInt(document.getElementById("pvMinutes").value, 10) || 1);
    draft.difficulty = document.getElementById("pvDifficulty").value;
    tutorial_steps_collect();
    return draft;
  }

  function tutorial_steps_collect() {
    draft.steps.forEach(function (s, i) {
      var ta = document.querySelector('[data-step-text="' + i + '"]');
      if (ta) s.text = ta.value;
    });
    draft.ingredients.forEach(function (it, i) {
      var n = document.querySelector('[data-ing="name"][data-i="' + i + '"]');
      var a = document.querySelector('[data-ing="amount"][data-i="' + i + '"]');
      if (n) it.name = n.value;
      if (a) it.amount = a.value;
    });
  }

  function valid() {
    collect();
    if (!draft.title) { UIx.toast("先给这道菜起个名字", "err"); return false; }
    if (draft.title.length > 24) { UIx.toast("菜名最多 24 个字", "err"); return false; }
    var steps = draft.steps.filter(function (s) { return s.text.trim(); });
    if (!steps.length) { UIx.toast("至少写一步做法", "err"); return false; }
    var ings = draft.ingredients.filter(function (i) { return i.name.trim(); });
    if (!ings.length) { UIx.toast("至少写一样食材", "err"); return false; }
    return true;
  }

  function preview() {
    if (!valid()) return;
    var body = document.getElementById("previewBody");
    var img = draft.cover ? '<img src="' + UIx.esc(draft.cover) + '" style="width:100%;border-radius:12px;margin-bottom:12px" alt="">' : "";
    body.innerHTML = img +
      '<h2 style="font-size:20px;font-weight:800">' + UIx.esc(draft.title) + "</h2>" +
      '<p style="font-size:13px;color:var(--bj-ink-soft);margin:6px 0 12px">' + UIx.esc(draft.intro) + "</p>" +
      '<p style="font-size:12.5px;color:var(--bj-ink-soft)">' + draft.minutes + " 分钟 · " + UIx.esc(draft.difficulty) + " · " + UIx.esc(draft.cuisine || "家常菜") + " · " +
        draft.tags.map(function (t) { return "#" + UIx.esc(t); }).join(" ") + "</p>" +
      '<h3 style="font-size:15px;font-weight:800;margin:14px 0 6px">食材</h3>' +
      draft.ingredients.filter(function (i) { return i.name; }).map(function (i) {
        return '<div style="font-size:13px;display:flex;justify-content:space-between;padding:4px 0"><span>' + UIx.esc(i.name) + "</span><span style=\"color:#a89080\">" + UIx.esc(i.amount) + "</span></div>";
      }).join("") +
      '<h3 style="font-size:15px;font-weight:800;margin:14px 0 6px">步骤</h3>' +
      draft.steps.filter(function (s) { return s.text.trim(); }).map(function (s, i) {
        return '<div style="margin-bottom:10px"><b style="font-size:13px">' + (i + 1) + ". </b><span style=\"font-size:13px;line-height:1.7\">" + UIx.esc(s.text) + "</span>" +
          (s.image ? '<img src="' + UIx.esc(s.image) + '" style="width:100%;border-radius:10px;margin-top:6px" alt="">' : "") + "</div>";
      }).join("");
    document.getElementById("previewModal").hidden = false;
  }

  function publish() {
    if (!valid()) return;
    var btn = document.getElementById("pvPublish");
    btn.disabled = true;
    btn.textContent = "发布中…";

    AIProvider.checkContent(draft.title + " " + draft.intro + " " + draft.steps.map(function (s) { return s.text; }).join(" "))
      .then(function (res) {
        if (!res.data.ok) {
          var ok = confirm("内容检查提示：\n- " + res.data.issues.join("\n- ") + "\n\n仍要继续发布吗？");
          if (!ok) {
            btn.disabled = false;
            btn.textContent = "发布";
            return null;
          }
        }
        return save(true).then(function () {
          draft.draft = false;
          draft.updatedAt = Date.now();
          return Repo.recipes.update(draft);
        }).then(function () {
          return Repo.activities.add(Auth.userId(), "cook", { recipeId: draft.id });
        }).then(function () {
          return Achievements.refresh(Auth.userId());
        }).then(function (ach) {
          if (ach.newly && ach.newly.length) UIx.toast("解锁称号：" + ach.newly.join("、"), "ok");
          UIx.toast("发布成功", "ok");
          setTimeout(function () { location.href = "recipe.html?id=" + encodeURIComponent(draft.id); }, 700);
        });
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = "发布";
        UIx.toast(err.message || "发布失败", "err");
      });
  }

  function handleCover(file) {
    UIx.compressImage(file, { max: 1600, maxChars: 700 * 1024 }).then(function (data) {
      draft.cover = data;
      cuisineFromVision = false;
      refreshCover();
      scheduleSave();
      UIx.toast("封面已更新", "ok");
      if (!cuisineManual) scheduleVisionCuisine();
    }).catch(function (e) { UIx.toast(e.message, "err"); });
  }

  function handleVideo(file) {
    if (!file) return;
    var okTypes = ["video/mp4", "video/webm", "video/quicktime"];
    if (okTypes.indexOf(file.type) < 0) { UIx.toast("只支持 mp4 / webm / mov", "err"); return; }
    if (file.size > 200 * 1024 * 1024) { UIx.toast("视频请小于 200MB", "err"); return; }
    if (file.size > 50 * 1024 * 1024) UIx.toast("视频较大，建议先压缩再上传", "err");

    var stateEl = document.getElementById("pvVideoState");
    stateEl.textContent = "正在读取视频信息…";
    UIx.grabVideo(file, 0.1).then(function (info) {
      var dur = (info.duration && isFinite(info.duration)) ? info.duration : 0;
      if (dur > 300) throw new Error("视频超过 5 分钟，请剪辑后再传");
      var vid = {
        id: UIx.uid("v-"), blob: file, mime: file.type,
        duration: dur, poster: info.poster, createdAt: Date.now()
      };
      return Repo.videos.put(vid).then(function () { return vid; });
    }).then(function (vid) {
      draft.videoId = vid.id;
      videoPoster = vid.poster;
      if (!draft.cover) {
        draft.cover = vid.poster;
        cuisineFromVision = false;
        refreshCover();
        if (!cuisineManual) scheduleVisionCuisine();
      }
      stateEl.innerHTML = "已选择视频：约 " + UIx.fmtDuration(vid.duration) + "，封面已自动截取。";
      scheduleSave();
    }).catch(function (e) {
      stateEl.textContent = e.message || "视频读取失败";
      UIx.toast(e.message || "视频读取失败", "err");
    });
  }

  function handleStepImage(index, file) {
    UIx.compressImage(file, { max: 1200 }).then(function (data) {
      draft.steps[index].image = data;
      renderSteps();
      scheduleSave();
    }).catch(function (e) { UIx.toast(e.message, "err"); });
  }

  function bind() {
    document.getElementById("pvType").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-type]");
      if (!b) return;
      collect();
      draft.type = b.getAttribute("data-type");
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
      document.getElementById("pvVideoBlock").hidden = draft.type !== "video";
      scheduleSave();
    });

    ["pvTitle", "pvIntro", "pvMinutes", "pvDifficulty"].forEach(function (id) {
      var el = document.getElementById(id);
      el.addEventListener("input", function () { collect(); scheduleSave(); if (id === "pvTitle") scheduleCuisine(); });
      el.addEventListener("change", function () { collect(); scheduleSave(); if (id === "pvTitle") scheduleCuisine(); });
    });

    document.getElementById("pvTags").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tag]");
      if (!b) return;
      var t = b.getAttribute("data-tag");
      var i = draft.tags.indexOf(t);
      if (i >= 0) draft.tags.splice(i, 1); else draft.tags.push(t);
      renderTags();
      scheduleCuisine();
      scheduleSave();
    });

    document.getElementById("pvCuisine").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cuisine]");
      if (!b) return;
      cuisineManual = true;
      cuisineFromVision = false;
      draft.cuisine = b.getAttribute("data-cuisine");
      renderCuisine();
      var hint = document.getElementById("pvCuisineHint");
      if (hint) hint.textContent = "已手动选择：" + draft.cuisine + "（之后不会再自动改）";
      scheduleSave();
    });

    var detect = document.getElementById("pvCuisineDetect");
    if (detect) detect.onclick = function () {
      var hasInput = draft.title || draft.ingredients.some(function (i) { return i.name; });
      if (!hasInput && !draft.cover) {
        cuisineHint("先写菜名、食材，或上传一张封面图，才能识别菜系");
        return;
      }
      cuisineManual = false;
      cuisineFromVision = false;
      if (draft.cover && window.AIClient && Auth.isLoggedIn()) {
        AIClient.available().then(function (ok) {
          if (!ok) { autoCuisine(); return; }
          cuisineHint("AI 正在看封面图判断菜系…");
          aiCuisineFromImage(draft.cover).then(function (used) {
            if (!used) autoCuisine();
          });
        }).catch(function () { autoCuisine(); });
        return;
      }
      autoCuisine();
    };

    document.getElementById("pvCoverFile").addEventListener("change", function (e) {
      if (e.target.files[0]) handleCover(e.target.files[0]);
      e.target.value = "";
    });

    document.getElementById("pvVideoFile").addEventListener("change", function (e) {
      if (e.target.files[0]) handleVideo(e.target.files[0]);
      e.target.value = "";
    });

    document.getElementById("pvIng").addEventListener("input", function (e) {
      var el = e.target;
      if (!el.dataset.ing) return;
      var i = Number(el.dataset.i);
      if (!draft.ingredients[i]) return;
      draft.ingredients[i][el.dataset.ing] = el.value;
      scheduleCuisine();
      scheduleSave();
    });
    document.getElementById("pvIng").addEventListener("click", function (e) {
      var b = e.target.closest("[data-del-ing]");
      if (!b) return;
      if (draft.ingredients.length <= 1) { UIx.toast("至少保留一样食材", "err"); return; }
      collect();
      draft.ingredients.splice(Number(b.getAttribute("data-del-ing")), 1);
      renderIng();
      scheduleCuisine();
      scheduleSave();
    });
    document.getElementById("pvAddIng").addEventListener("click", function () {
      collect();
      draft.ingredients.push({ name: "", amount: "" });
      renderIng();
      scheduleSave();
    });

    document.getElementById("pvSteps").addEventListener("input", function (e) {
      var i = Number(e.target.getAttribute("data-step-text"));
      if (isNaN(i)) return;
      draft.steps[i].text = e.target.value;
      scheduleSave();
    });
    document.getElementById("pvSteps").addEventListener("change", function (e) {
      var i = e.target.getAttribute("data-step-img");
      if (i == null) return;
      if (e.target.files[0]) handleStepImage(Number(i), e.target.files[0]);
      e.target.value = "";
    });
    document.getElementById("pvSteps").addEventListener("click", function (e) {
      var up = e.target.closest("[data-move-up]");
      var down = e.target.closest("[data-move-down]");
      var del = e.target.closest("[data-del-step]");
      var rm = e.target.closest("[data-rm-step-img]");
      if (up) {
        collect();
        var i = Number(up.getAttribute("data-move-up"));
        var t = draft.steps[i - 1]; draft.steps[i - 1] = draft.steps[i]; draft.steps[i] = t;
        renderSteps(); scheduleSave();
      } else if (down) {
        collect();
        var j = Number(down.getAttribute("data-move-down"));
        var t2 = draft.steps[j + 1]; draft.steps[j + 1] = draft.steps[j]; draft.steps[j] = t2;
        renderSteps(); scheduleSave();
      } else if (del) {
        if (draft.steps.length <= 1) { UIx.toast("至少保留一步", "err"); return; }
        collect();
        draft.steps.splice(Number(del.getAttribute("data-del-step")), 1);
        renderSteps(); scheduleSave();
      } else if (rm) {
        draft.steps[Number(rm.getAttribute("data-rm-step-img"))].image = "";
        renderSteps(); scheduleSave();
      }
    });
    document.getElementById("pvAddStep").addEventListener("click", function () {
      collect();
      draft.steps.push({ text: "", image: "" });
      renderSteps();
      scheduleSave();
    });

    document.getElementById("pvPreview").addEventListener("click", preview);
    document.getElementById("pvPublish").addEventListener("click", publish);
    document.getElementById("pvDelete").addEventListener("click", function () {
      if (!draft || !draft.id) { location.href = "profile.html"; return; }
      if (!confirm("删除这份草稿？删除后无法恢复。")) return;
      Repo.recipes.remove(draft.id).then(function () {
        UIx.toast("草稿已删除");
        setTimeout(function () { location.href = "profile.html"; }, 500);
      });
    });

    document.getElementById("previewModal").addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) this.hidden = true;
    });

    window.addEventListener("beforeunload", function () {
      if (draft && Auth.isLoggedIn() && saveTimer) { save(true); }
    });
  }

  function init() {
    root = document.getElementById("pubRoot");

    Auth.ready.then(function () {
      if (!requireLogin()) return;

      var m = /[?&]id=([^&]+)/.exec(location.search);
      if (m) editingId = decodeURIComponent(m[1]);

      return Repo.ready.then(function () {
        if (!editingId) {
          draft = blank();
          return null;
        }
        return Repo.recipes.get(editingId, Auth.userId()).then(function (r) {
          if (!r || r.authorId !== Auth.userId()) throw new Error("只能编辑自己的教程");
          draft = Object.assign(blank(), r);
          draft.ingredients = r.ingredients && r.ingredients.length ? r.ingredients : [{ name: "", amount: "" }];
          draft.steps = r.steps && r.steps.length ? r.steps : [{ text: "", image: "" }];
          draft.cuisine = r.cuisine || "家常菜";
          cuisineManual = true;
          draft.draft = false;
          return r;
        });
      }).then(function () {
        root.innerHTML = shellHTML();
        renderTags();
        renderCuisine();
        var ch = document.getElementById("pvCuisineHint");
        if (ch) ch.textContent = editingId
          ? "当前菜系：" + draft.cuisine + "，可点上面的按钮修改"
          : "输入菜名和食材后，会自动判断菜系；也可以直接点按钮选。";
        renderIng();
        renderSteps();
        bind();
        if (editingId) setSaveState("正在编辑已发布内容，修改后点发布保存");
      }).catch(function (e) {
        root.innerHTML = UIx.emptyState("打不开编辑器", e.message || "请稍后再试");
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
