/* ===== 百家小灶 · 通用 UI 工具 ===== */
(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function uid(prefix) {
    return (prefix || "id") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function fmtTime(ts) {
    var d = Date.now() - ts;
    if (d < 60000) return "刚刚";
    if (d < 3600000) return Math.floor(d / 60000) + " 分钟前";
    if (d < 86400000) return Math.floor(d / 3600000) + " 小时前";
    if (d < 7 * 86400000) return Math.floor(d / 86400000) + " 天前";
    var dt = new Date(ts);
    return (dt.getMonth() + 1) + "月" + dt.getDate() + "日";
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  function toast(msg, type) {
    var el = document.getElementById("appToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "appToast";
      el.className = "app-toast";
      document.body.appendChild(el);
    }
    el.className = "app-toast show" + (type ? " t-" + type : "");
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = "app-toast"; }, 2400);
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).then(function () { return true; }, function () { return legacyCopy(txt); });
    }
    return Promise.resolve(legacyCopy(txt));
  }
  function legacyCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  /* 图片压缩：最长边 1600，WebP，目标 < 700KB */
  function compressImage(file, opts) {
    opts = opts || {};
    var max = opts.max || 1600;
    var maxChars = opts.maxChars || 720 * 1024;
    return new Promise(function (resolve, reject) {
      var okTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
      if (okTypes.indexOf(file.type) < 0) return reject(new Error("只支持 JPG / PNG / WebP / GIF"));
      if (file.size > 20 * 1024 * 1024) return reject(new Error("单张原图请小于 20MB"));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.width * scale));
        cv.height = Math.max(1, Math.round(img.height * scale));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        var q = 0.85, data = cv.toDataURL("image/webp", q);
        while (data.length > maxChars && q > 0.4) {
          q -= 0.1;
          data = cv.toDataURL("image/webp", q);
        }
        if (data.indexOf("data:image/webp") !== 0) data = cv.toDataURL("image/jpeg", 0.82);
        resolve(data);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("图片解码失败")); };
      img.src = url;
    });
  }

  /* 截取视频封面与时长 */
  function grabVideo(file, atSec) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.playsInline = true;
      v.src = url;
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        try {
          var t = Math.min(atSec || 0.1, (v.duration || 1) * 0.9);
          v.currentTime = t;
        } catch (e) { reject(e); }
      }
      v.onloadedmetadata = finish;
      v.onseeked = function () {
        try {
          var cv = document.createElement("canvas");
          var scale = Math.min(1, 900 / Math.max(v.videoWidth || 640, v.videoHeight || 360));
          cv.width = Math.round((v.videoWidth || 640) * scale);
          cv.height = Math.round((v.videoHeight || 360) * scale);
          cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
          var poster = cv.toDataURL("image/webp", 0.8);
          var dur = v.duration || 0;
          URL.revokeObjectURL(url);
          resolve({ poster: poster, duration: dur });
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      v.onerror = function () { URL.revokeObjectURL(url); reject(new Error("视频读取失败，请换 mp4/webm 格式")); };
      setTimeout(function () { URL.revokeObjectURL(url); reject(new Error("视频读取超时")); }, 20000);
    });
  }

  function dataset(el, key, val) { el.setAttribute("data-" + key, val); }

  function emptyState(title, sub, art) {
    return '<div class="ui-empty">' + (art || "") +
      '<p class="ui-empty-title">' + esc(title) + "</p>" +
      (sub ? '<p class="ui-empty-sub">' + esc(sub) + "</p>" : "") + "</div>";
  }

  function loadingState(text) {
    return '<div class="ui-loading"><span class="ui-spinner"></span><p>' + esc(text || "正在生火…") + "</p></div>";
  }

  window.UI = {
    $: $, qs: qs, qsa: qsa, esc: esc, uid: uid,
    fmtTime: fmtTime, fmtDuration: fmtDuration, fmtDate: fmtDate,
    toast: toast, copyText: copyText, compressImage: compressImage, grabVideo: grabVideo,
    emptyState: emptyState, loadingState: loadingState
  };
})();
