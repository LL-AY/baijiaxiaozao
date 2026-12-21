/**
 * 桌面端打包准备：把 dist 同步到 desktop/web，作为 Electron 内置界面资源；
 * 业务数据由页面里的 API 客户端直连云端 http://8.162.5.220:8787。
 * 用法：node scripts/build-web.mjs && node scripts/build-desktop.mjs
 *      然后在 desktop/ 执行 electron-builder --win portable。
 */
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const desktop = join(root, "desktop");

if (!existsSync(dist)) {
  console.error("dist/ 不存在，请先运行 node scripts/build-web.mjs");
  process.exit(1);
}

await rm(join(desktop, "web"), { recursive: true, force: true });
await cp(dist, join(desktop, "web"), { recursive: true });

console.log("✅ desktop/web 已同步（内置界面 + 云端 API）；接着在 desktop/ 运行 npx electron-builder --win portable");
