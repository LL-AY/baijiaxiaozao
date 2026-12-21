# 迭代三验收记录 · 百家小灶 v1.6.0

日期：2026-12-20　版本：v1.6.0（Android versionCode 12）　云端：`http://8.162.5.220:8787`

## 1. 云端部署与数据保持

- `systemctl is-active baijia-xiaozao` → `active`；`/api/health` → `{"ok":true,...}`。
- 公网 `profile.html` 显示 `v1.6.0`；`/assets/vendor/sql.js/sql-wasm.wasm` 返回 `200`、`Content-Type: application/wasm`。
- 云端数据库未改结构、未覆盖：`users=10`、`recipes=11`、`checkins=3`、`posts=4`（验收测试打卡已清理，恢复到原数量）。
- 默认服务器地址仍为 `http://8.162.5.220:8787`；原有页面/功能保留。

## 2. 端侧本地 SQLite 与离线同步

- 本地库 `LocalDB.stats()`：`ok=true, tables=5, recipes=11, checkins=3, posts=4, pending=0`。
- 5 张表：`local_recipes` / `local_checkins` / `local_posts` / `sync_outbox` / `local_settings`。
- 离线写入：断网后 `Repo.checkins.create(...)` 返回 `local-ck-...`，`pending=1`，本地快照包含“P0验收测试菜”，`local_checkins` 中出现 dirty=1 记录。
- 关闭页面 → 恢复网络 → 重新打开：`pending=0`，云端同步成功（`SYNCED TO CLOUD: True`），随后删除测试打卡，云端 checkins 恢复 3 条。
- 个人中心显示：`本地 SQLite · 5 张表 · 菜谱 11 / 打卡 3 / 动态 4 · 待同步 0 条`。
- Electron：`main.js` 新增 `preload.js` 与 IPC `bj-localdb-read/write`，写入用户数据目录 `baijia-local.db`；asar 内含 `preload.js`、`web/app/localdb.js`、`web/assets/vendor/sql.js/sql-wasm.wasm`。

## 3. AI 核心化（Agent + 月报解读 + 失败不冒充）

- 首页「AI 今日膳食规划 Agent」真实运行：模型先输出工具调用计划，前端执行 `search_food → check_rules`，再生成番茄炒蛋、冬瓜虾仁汤、营养提醒与注意点；页面显示工具调用与模型 `Qwen/Qwen3-VL-32B-Instruct`。
- 月报「AI 月报解读」真实运行：输出 headline、80 分、亮点、注意点、下月建议。
- 拍食材失败路径（拦截 `/api/ai/chat` 返回 502）：显示“AI 看图·调用失败 / 重试 AI 识别 / 用本地应急识别（非 AI）”，**自动本地候选数=0**；手动点击本地应急识别后出现 4 个候选，并标注“本地应急识别（非 AI）”。

## 4. 手机端智能配菜与食材库布局（用户反馈修复）

- 视口 390×844：
  - 智能配菜：3 列紧凑卡片，卡片约 `114.7×90.2px`，图片高 `48px`，列表内完整可见 `6` 张卡片（修复前仅 1 行 2 张且被裁切）；分类栏横向滚动；整卡可点加食材。
  - 食材库（explore）：3 列卡片，卡片约 `112.7×169.7px`，图片高 `62px`，`scrollWidth=390 = innerWidth=390` 无横向溢出。
- 已截 v1.6.0 桌面/手机页面图（20 张）并更新到作品说明。

## 5. 安装包构建与校验

- Windows 便携版：`百家小灶-便携版-1.6.0-x64.exe`（88MB）→ `安装包/百家小灶-Windows便携版.exe`；asar 80 个文件，含 `main.js`/`preload.js`/`localdb.js`/`ai-agent.js`/`sql-wasm.wasm`/`icon.ico`，`main.js` 含 preload/IPC/`application/wasm`，`web/profile.html` 为 v1.6.0。
- Windows 启动器：`install.bat` 安装同一独立应用并指向新 `icon.ico`；zip 内 `app/resources/app.asar` 与便携版一致。
- Android APK：`v1.6.0 / versionCode 12`；`apksigner verify` v1/v2/v3 通过，`zipalign -c 4` 通过；包内新增 `assets/public/app/localdb.js`、`ai-agent.js`、`assets/vendor/sql.js/sql-wasm.wasm`；保留 `cordova.js` 与 v1.5.4 小厨娘图标/启动页；默认云端地址未变。

## 6. 仍待完成（如实）

1. GitHub 仓库推送与链接填写（本地 Git 已有基线 + 三轮真实提交）。
2. 本人录制 3 分钟演示视频并填链接。
3. Windows 未签名 → Smart App Control 提示（已附说明与 `.bat`）；建议干净设备安装计时。
4. P1：真实用户反馈（≥3）、提示词评测集、通知/反馈/账号注销删除入口、HTTPS/对象存储等。
