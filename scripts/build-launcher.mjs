/**
 * Windows 启动器（安装版）打包准备：把 electron-builder 生成的 win-unpacked
 * 复制到 windows-launcher/app，配合 install.bat 安装到用户目录并创建桌面快捷方式。
 * 启动器版与便携版同为独立 Electron 桌面应用，不再通过浏览器或本地服务打开。
 * 用法：先构建 desktop 便携版，再执行 node scripts/build-launcher.mjs。
 */
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const launcher = join(root, "windows-launcher");
const winUnpacked = join(root, "desktop", "release", "win-unpacked");

for (const f of ["install.bat", "uninstall.bat", "icon.ico"]) {
  if (!existsSync(join(launcher, f))) {
    console.error("缺少 windows-launcher/" + f);
    process.exit(1);
  }
}
if (!existsSync(winUnpacked)) {
  console.error("找不到 desktop/release/win-unpacked，请先构建 Windows 便携版");
  process.exit(1);
}

await rm(join(launcher, "app"), { recursive: true, force: true });
await cp(winUnpacked, join(launcher, "app"), { recursive: true });

console.log("✅ windows-launcher/app 已同步（独立桌面应用）；压缩 windows-launcher 目录即可得到安装包。");
