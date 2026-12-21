# 迭代五（v1.6.2 源码/客户端补全版）

日期：2026-12-21

## 修复内容

1. **补全源码仓库遗漏的本地 SQLite 引擎**
   - 问题：源码仓库中 `assets/vendor/sql.js/sql-wasm.js` 与 `sql-wasm.wasm` 被遗漏/删除，且各页面 `app/localdb.js` 引用缺失，导致从 GitHub 源码重新构建后本地 SQLite 不可用。
   - 修复：恢复 `assets/vendor/sql.js/` 两个文件（63KB JS + 673KB WASM），在 12 个页面恢复 `app/localdb.js` 引用（位于 `app/repo.js` 之前）。
   - 验证：`node scripts/build-web.mjs` 后 dist 含 vendor；测试服务器 `LocalDB.stats()` 返回 `ok:true, tables:5, recipes:11, checkins:3, posts:4, pending:0`；登录/退出/重新登录正常；个人中心无本地 SQLite 展示。

2. **三端重新打包与部署**
   - 版本 v1.6.2；Android APK v1.6.2 / versionCode 14（v1/v2/v3 签名与 zipalign 通过，包内含 vendor 与 localdb 引用）。
   - Windows 便携版/启动器 v1.6.2（asar 内含 `preload.js`、`web/app/localdb.js`、`web/assets/vendor/sql.js/sql-wasm.wasm`，`web/index.html` 含 localdb 引用）。
   - 云端部署 v1.6.2，公网 `sql-wasm.wasm` 返回 200 / `application/wasm`；公网 `LocalDB.stats()` 正常；原有数据保持不变。

## 源码可上传性

- 源码仓库包含完整可构建文件（102+ 文件），无 `node_modules`、`dist`、`server/data`、密钥；提供 `baijia-xiaozao.bundle` 与一键上传脚本。
- 本地 Git 历史：基线 + 五轮迭代提交，共 6 个提交；推送后 GitHub 可直接看到多轮迭代记录。
