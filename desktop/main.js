const { app, BrowserWindow, shell, Menu, protocol, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

app.setAppUserModelId("com.baijia.xiaozao");
app.setName("百家小灶");

/* 界面资源内置在客户端内，通过 app:// 协议加载（不使用本地 HTTP 服务，也不打开浏览器）；
 * 业务数据由页面里的 API 客户端直连云端 http://8.162.5.220:8787。
 * 使用自定义标准协议可保证本地 fetch（识别签名库/示例图）、canvas 与 localStorage 正常工作。 */
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

const WEB_ROOT = path.join(__dirname, "web");
const APP_URL = "app://local/index.html";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

let win = null;

function registerAppProtocol() {
  protocol.handle("app", async (request) => {
    let pathname = "/index.html";
    try {
      pathname = new URL(request.url).pathname || "/index.html";
    } catch (e) { /* ignore */ }
    if (pathname === "/" || pathname === "") pathname = "/index.html";
    let rel = pathname;
    try { rel = decodeURIComponent(pathname); } catch (e) { /* ignore */ }

    const filePath = path.normalize(path.join(WEB_ROOT, rel));
    if (filePath !== WEB_ROOT && !filePath.startsWith(WEB_ROOT + path.sep)) {
      return new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    try {
      const data = await fs.promises.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Cache-Control": "no-cache"
        }
      });
    } catch (e) {
      return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: "百家小灶 · 一锅一灶，百家百味",
    icon: path.join(__dirname, "icon.ico"),
    backgroundColor: "#faf4ea",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      allowRunningInsecureContent: true
    }
  });

  Menu.setApplicationMenu(null);
  win.loadURL(APP_URL);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!/^app:\/\//i.test(url)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  /* 页面崩溃或加载失败时自动恢复，避免白屏 */
  const reload = () => {
    setTimeout(() => {
      if (win && !win.isDestroyed()) win.loadURL(APP_URL);
    }, 800);
  };
  win.webContents.on("render-process-gone", reload);
  win.webContents.on("did-fail-load", (event, code, desc, url, isMainFrame) => {
    if (isMainFrame) reload();
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    /* 本地 SQLite 文件（sql.js 导出的 .db 字节）读写桥接：用户数据目录/baijia-local.db */
    const localDbPath = () => path.join(app.getPath("userData"), "baijia-local.db");
    ipcMain.handle("bj-localdb-read", async () => {
      try {
        const buf = await fs.promises.readFile(localDbPath());
        return buf.toString("base64");
      } catch (e) {
        return "";
      }
    });
    ipcMain.handle("bj-localdb-write", async (event, base64) => {
      try {
        const buf = Buffer.from(String(base64 || ""), "base64");
        const p = localDbPath();
        await fs.promises.mkdir(path.dirname(p), { recursive: true });
        const tmp = p + ".tmp";
        await fs.promises.writeFile(tmp, buf);
        await fs.promises.rename(tmp, p);
        return true;
      } catch (e) {
        return false;
      }
    });
    registerAppProtocol();
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
