/* 百家小灶桌面端 preload：仅暴露本地 SQLite 文件读写桥接，不开放 Node 能力给页面 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("BJLocalBridge", {
  isElectron: true,
  read: () => ipcRenderer.invoke("bj-localdb-read"),
  write: (base64) => ipcRenderer.invoke("bj-localdb-write", base64)
});
