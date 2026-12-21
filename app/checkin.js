/* 百家小灶 · 拍成品打卡弹层（全站共用） */
(function () {
  "use strict";

  var modal = null;
  var state = { image: "", dish: "", recipeId: "", tags: [], onDone: null, busy: false };
  var els = {};

  function build() {
    if (modal) return;
    modal = document.createElement("div");
    modal.className = "bj-modal";
    modal.id = "checkinModal";
    modal.hidden = true;
    modal.innerHTML =
      '<div class="bj-modal-mask" data-close></div>' +
      '<div class="bj-modal-box ck-box" role="dialog" aria-modal="true" aria-labelledby="ckTitle">' +
        '<div class="bj-modal-head"><h3 id="ckTitle">拍一张，记下这次开火</h3><button type="button" class="bj-x" data-close>✕</button></div>' +
        '<div class="bj-modal-body">' +
          '<label class="ck-photo" id="ckPhoto" for="ckFile">' +
            Shell.icon("camera") +
            '<span class="hint">点这里拍照或从相册选择<br><small>照片只存到你的账号里</small></span>' +
          "</label>" +
          '<input type="file" id="ckFile" accept="image/*" capture="environment" hidden>' +
          '<div class="ck-row">' +
            '<div class="bj-field"><label for="ckDish">这道菜叫什么</label><input class="bj-input" id="ckDish" maxlength="30" placeholder="例如：番茄炒蛋"></div>' +
          "</div>" +
          '<div class="bj-field"><label for="ckNote">记一句 <small>可不填</small></label><textarea class="bj-textarea" id="ckNote" maxlength="200" style="min-height:70px" placeholder="今天火候怎么样？哪里可以改进？"></textarea></div>' +
          '<p class="ck-err" id="ckErr"></p>' +
          '<p class="ck-tip">打卡会进入「我的灶台」，并汇总到月度饮食报告。</p>' +
          '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px">' +
            '<button type="button" class="bj-btn bj-btn-ghost" data-close>取消</button>' +
            '<button type="button" class="bj-btn bj-btn-primary" id="ckSubmit">保存打卡</button>' +
          "</div>" +
        "</div>" +
      "</div>";
    document.body.appendChild(modal);

    els.photo = modal.querySelector("#ckPhoto");
    els.file = modal.querySelector("#ckFile");
    els.dish = modal.querySelector("#ckDish");
    els.note = modal.querySelector("#ckNote");
    els.err = modal.querySelector("#ckErr");
    els.submit = modal.querySelector("#ckSubmit");

    modal.addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) close();
    });
    els.file.addEventListener("change", function (e) {
      var f = e.target.files[0];
      if (f) handleFile(f);
      e.target.value = "";
    });
    els.submit.addEventListener("click", submit);
  }

  function open(opts) {
    build();
    opts = opts || {};
    if (!Auth.isLoggedIn()) {
      UI.toast("先登录才能打卡");
      setTimeout(function () { location.href = "profile.html?next=" + encodeURIComponent(location.pathname + location.search); }, 700);
      return;
    }
    state = {
      image: "", dish: opts.dish || "", recipeId: opts.recipeId || "",
      tags: opts.tags || [], onDone: opts.onDone || null, busy: false
    };
    els.dish.value = state.dish;
    els.note.value = "";
    els.err.textContent = "";
    els.photo.classList.remove("has");
    els.photo.style.backgroundImage = "";
    els.submit.disabled = false;
    els.submit.textContent = "保存打卡";
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function handleFile(file) {
    els.err.textContent = "正在处理照片…";
    UI.compressImage(file, { max: 1400, maxChars: 620 * 1024 }).then(function (data) {
      state.image = data;
      els.photo.classList.add("has");
      els.photo.style.backgroundImage = "url('" + data + "')";
      els.err.textContent = "";
    }).catch(function (e) {
      els.err.textContent = e.message || "照片读取失败，换一张试试";
    });
  }

  function submit() {
    var dish = els.dish.value.trim();
    if (!state.image) { els.err.textContent = "先拍一张成品照吧"; return; }
    if (!dish) { els.err.textContent = "给这道菜起个名字"; return; }
    if (state.busy) return;
    state.busy = true;
    els.submit.disabled = true;
    els.submit.textContent = "保存中…";
    Repo.checkins.create({
      dish: dish, note: els.note.value.trim(), image: state.image,
      recipeId: state.recipeId, tags: state.tags
    }).then(function (id) {
      var localOnly = String(id || "").indexOf("local-") === 0;
      UI.toast(localOnly ? "已保存到本地，联网后自动同步" : "打卡成功，已进我的灶台", "ok");
      close();
      if (state.onDone) state.onDone();
    }).catch(function (e) {
      els.err.textContent = e.message || "保存失败，请重试";
      els.submit.disabled = false;
      els.submit.textContent = "保存打卡";
      state.busy = false;
    });
  }

  window.Checkin = { open: open, close: close };
})();
