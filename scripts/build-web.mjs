/**
 * 静态构建：把可部署文件复制到 dist/
 * 用法：node scripts/build-web.mjs
 * 说明：项目没有打包器，Web 端就是这些静态文件。
 */
import { cp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

const FILES = [
  "index.html", "explore.html", "community.html", "recipe.html", "publish.html",
  "profile.html", "achievements.html", "peicai.html",
  "recognize.html", "messages.html", "report.html", "history.html",
  "404.html", "offline.html",
  "styles.css", "peicai.css", "app.js", "peicai.js",
  "data.js", "foods_images.js", "rules.js", "dishes.js",
  "manifest.webmanifest", "sw.js", "favicon.svg",
  "env.example.js"
];

const DIRS = ["app", "assets"];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const f of FILES) {
  if (existsSync(join(root, f))) await cp(join(root, f), join(dist, f));
}
for (const d of DIRS) {
  if (existsSync(join(root, d))) await cp(join(root, d), join(dist, d), { recursive: true });
}

/* 给页面里的 JS/CSS 加版本参数：
 * 旧版 Service Worker 或浏览器缓存里存的是不带参数的地址，更新后不会命中旧缓存。 */
const BUILD_ID = Date.now().toString(36);
for (const f of FILES.filter((x) => x.endsWith(".html"))) {
  const p = join(dist, f);
  if (!existsSync(p)) continue;
  let html = await readFile(p, "utf8");
  html = html.replace(
    /(<(?:script|link)\b[^>]*?)(\s(?:src|href)=")([^"?:]+\.(?:js|css))(")/g,
    (m, pre, attr, url, quote) => pre + attr + url + "?v=" + BUILD_ID + quote
  );
  await writeFile(p, html, "utf8");
}

console.log("✅ dist/ 已生成（资源版本 " + BUILD_ID + "），可直接部署到 Netlify，或作为 Tauri / Capacitor 的 Web 目录。");
