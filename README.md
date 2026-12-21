# 百家小灶 · 一锅一灶，百家百味

一个“能撑住这是 App，不是网站”的做饭闭环：打开先给今天建议 → 在菜市场拍食材看属性与禁忌 → 做完拍成品打卡 → 月底生成饮食与体质报告 → 发布到社区，别人可以点“照着做”。

**公网访问地址**：<http://8.162.5.220:8787>（演示账号 `demo / 123456`）。网页端、Windows 便携版、Windows 启动器、Android App 均已默认直连该云端地址。

> 饮食内容仅供科普参考，不能替代专业医疗建议。

## 1. 五步闭环（对应首页与底部 Tab）

| 闭环 | 页面 | 说明 |
|---|---|---|
| ① 今天建议 | `index.html`（灶台） | 按所在城市天气 + 最近 7 天打卡口味，直接推两道菜，不先列分类 |
| ② 拍食材识别 | `recognize.html` | 拍照/相册 → 本机 8×8 灰度签名比对 → 候选确认 → 性味、禁忌、适合你的三种做法 |
| ③ 拍成品打卡 | 全站打卡弹层 `app/checkin.js` | 成品照 + 菜名 + 备注，写入数据库并进入“我的灶台” |
| ④ 月度报告 | `report.html` | 打卡次数、开火天数、连续天数、最常做、口味与体质小结、下月建议 |
| ⑤ 社区“照着做” | `community.html` / `recipe.html` | 点“照着做”写入 `cook_alongs`，作者收到消息；做完可打卡回传 |

底部 Tab 固定为：**灶台 / 社区 / 找食材 / 发布 / 消息 / 我的**。分类入口（食物查询、对比、食材库、植物知识、搭配宜忌）退到二级页 `explore.html`，不再占据首页骨架；灶台保留一张“今天知道一点”食材科普卡，游客也能看。除首页外，各二级页左上角都有“← 返回上一页”。

**菜系分类**：用户发布教程、用智能配菜发布动态时，`app/cuisine.js` 会按菜名/食材/标签/步骤里的关键词自动判断菜系（川菜、粤菜、湘菜、鲁菜、苏菜、浙菜、闽菜、徽菜、东北菜、西北菜、云贵菜、家常菜、其他），并说明判断理由；用户可以一键改成正确的菜系。社区支持按菜系筛选，月报会汇总“这个月吃的菜系”。

## 2. 技术栈

| 层 | 实现 |
|---|---|
| 前端 | 原生 HTML + CSS + ES5 JavaScript，无框架；PWA（manifest + Service Worker） |
| 服务端 | Node 20 + 原生 `http`，`sql.js`（WASM SQLite，无原生编译依赖） |
| 数据库 | 云端 SQLite 文件 `server/data/app.db`，12 张表（见下）；端侧本地 SQLite（sql.js WASM，5 张表 + outbox 同步队列） |
| 认证 | PBKDF2-SHA256（12 万次）+ 服务端 `sessions` 表，Bearer Token |
| 跨端 | 云端部署（`0.0.0.0:8787` + systemd 常驻/开机自启）；网页、Windows、Android 全部默认直连 `http://8.162.5.220:8787`，同一账号数据同步 |
| 拍照识别 | 浏览器本地 8×8 灰度结构相似度（134 种食材签名），不假装 AI，结果需用户确认 |
| 天气 | 服务端请求 `wttr.in`，缓存 30 分钟，取不到时用兜底文案 |
| 构建 | `scripts/build-web.mjs`（dist）、`build-desktop.mjs`（Electron）、`build-launcher.mjs`（Windows 启动器）、Capacitor（Android） |

## 3. 目录结构

```
/
├─ index.html / explore.html / recognize.html / messages.html / report.html
├─ community.html / recipe.html / publish.html / profile.html
├─ achievements.html / peicai.html / 404.html / offline.html
├─ app/
│  ├─ ui.js DOM 与媒体工具        api.js  API 客户端（服务器地址可配）
│  ├─ auth.js 账号会话            repo.js 服务端数据缓存与 CRUD
│  ├─ shell.js/css 全站外壳       checkin.js 打卡弹层
│  ├─ kitchen.js 灶台             recognize.js 拍食材
│  ├─ messages.js 消息            report.js 月报
│  ├─ community.js / recipe.js / publish.js / profile.js
│  ├─ cuisine.js 菜系自动识别    achievements.js 称号引擎    ai.js 本地规则
│  ├─ ai-client.js 模型配置与调用  assistant.js 小灶精灵浮窗
├─ server/
│  ├─ app.js HTTP API + 静态服务  db.js SQLite 初始化/持久化
│  ├─ seed.js 演示数据（5 用户、8 菜谱、4 动态、3 打卡…）
│  └─ data/app.db（首次启动自动创建）
├─ assets/recog/signatures.json 食材签名库；samples/ 示例图
├─ data.js / rules.js / dishes.js / foods_images.js 食材与配菜数据
├─ scripts/ build-web / build-desktop / build-launcher
├─ desktop/ Electron 独立桌面端（内置 web 界面 + app:// 协议，数据直连云端 API）
├─ windows-launcher/ Windows 安装版启动器（安装同一独立桌面 App，清理旧启动器残留）
└─ 安装包/ Windows 便携版 exe、启动器安装 zip、Android apk、安装说明、使用说明、作品说明
```

## 4. 运行

### 4.0 公网访问（云端直连）

- 地址：<http://8.162.5.220:8787>
- 演示账号：`demo / 123456`
- 后端由 systemd 服务 `baijia-xiaozao.service` 常驻，监听 `0.0.0.0:8787`，已开机自启；数据库在 `/root/server/data/app.db`。

### 4.1 开发 / 本地体验

```bash
cd /root/server
npm install          # 首次
cd ..
node scripts/build-web.mjs
node server/app.js   # http://127.0.0.1:8787
```

浏览器打开 <http://127.0.0.1:8787/index.html>。服务端同时提供 API 与 `dist/` 静态页面。

演示账号：**demo / 123456**（另有 林小满、木木、咕咕鸽、包子铺老板 等种子作者，用于展示社区内容；多用户测试请自行注册新账号）。

### 4.2 Windows

- `安装包/百家小灶-Windows便携版.exe`：Electron 独立桌面 App，界面资源内置在 exe，双击即出现应用窗口（无地址栏、不调用 Edge/浏览器、不启动本地 node），数据直连云端。
- `安装包/百家小灶-Windows启动器.zip`：安装版；解压后运行 `install.bat`，自动清理旧启动器残留（web/server/node/launch.vbs/profile），安装独立 App 到 `%LOCALAPPDATA%\BaiJiaXiaoZao\app`，快捷方式直接指向 `百家小灶.exe`。
- 若系统开启 Smart App Control，会对未签名 exe 拦截，可改用启动器安装版。
- 旧版快捷方式若指向 `wscript.exe` / `launch.vbs` / Edge / `127.0.0.1`，请删除并用新包替换。

### 4.3 Android

1. 先卸载手机上的旧版 APK（新版重新签名，无法覆盖）。
2. 安装 `安装包/百家小灶-Android.apk`（v1.6.2，versionCode 14，调试签名课程演示用）。
3. 打开 App，默认已连接 `http://8.162.5.220:8787`；旧版残留的 `127.0.0.1` / `10.x` / `192.168.x` 等地址会被自动清理，无需填写服务器地址。
4. 登录 `demo / 123456` 或注册新账号，打卡、发布、收藏、消息都会与网页/电脑端同步。

### 4.4 云端同步原理与运维

- 云端运行 `node /root/server/app.js`，监听 `0.0.0.0:8787`，`BJ_STATIC_DIR=/root/dist`，`BJ_DB_PATH=/root/server/data/app.db`。
- 桌面端通过 Electron `app://local` 加载内置界面资源，页面 `app/api.js` 直连云端 API；Android 通过 Capacitor WebView 加载内置资源并跨域访问云端 API；旧地址会被 `isOldLocalBase()` 自动清理，也可在「我的 → 服务器地址 → 恢复默认（云端）」一键重置。
- 登录成功返回 Token，之后所有请求带 `Authorization: Bearer`；写入后客户端调用 `/api/bootstrap` 重新拉取本人可见数据。
- 服务管理：`systemctl status/restart baijia-xiaozao`；日志：`journalctl -u baijia-xiaozao -f`。
- 管理员查看数据：`sqlite3 /root/server/data/app.db`（只读查询可直接执行；修改或恢复数据库前先 `systemctl stop baijia-xiaozao`）。
- 备份：`mkdir -p /root/backup && sqlite3 /root/server/data/app.db ".backup '/root/backup/app-$(date +%F).db'"`。

## 5. 数据库设计（12 张表）

| 表 | 作用 | 关键字段 |
|---|---|---|
| `users` | 账号与偏好 | id, username, pass_hash, salt, nickname, avatar, city, taste, avoid, ai_base, ai_model, ai_key_enc, privacy_likes, privacy_favs |
| `sessions` | 登录会话 | token, user_id, created_at |
| `recipes` | 图文/视频教程、草稿 | id, author_id, title, ingredients, steps, tags, cuisine, draft |
| `checkins` | 成品打卡（月报数据源） | id, user_id, recipe_id, dish, image, tags, created_at |
| `posts` | 社区动态 | id, author_id, dish, text, foods, images |
| `interactions` | 点赞/收藏/关注 | id, user_id, target_type, target_id, kind |
| `cook_alongs` | “照着做” | id, user_id, target_type, target_id, author_id |
| `comments` | 评论与一层回复 | id, target_id, user_id, parent_id, text |
| `notifications` | 消息中心 | id, user_id, type, text, target_id, read |
| `achievements` | 称号 | id, user_id, key, title |
| `activities` | 行为流水（识别/配菜/举报等） | id, user_id, type, meta |
| `feedback` | 用户反馈意见 | id, user_id, kind, text, contact, page, status, created_at |

主要接口：`/api/register`、`/api/login`、`/api/me`、`/api/bootstrap`、`/api/today`、`/api/report?month=YYYY-MM`、`/api/weather`、`/api/checkins`、`/api/recipes`、`/api/posts`、`/api/interactions/toggle`、`/api/cook-along`、`/api/comments`、`/api/notifications/read-all`、`/api/server-info`、`/api/ai/config`、`/api/me/ai`、`/api/ai/chat`、`/api/feedback`。

## 6. AI 模型接入（v1.4）

### 6.1 用的模型
- 看图任务：`Qwen/Qwen3-VL-32B-Instruct`（SiliconFlow），用于拍菜品/食材识别、拍一堆食材自动加入配菜、发布封面判断菜系。
- 纯文字任务：默认 `Qwen/Qwen2.5-7B-Instruct`，用于智能配菜的辅料与做法建议，避免 32B 视觉模型生成长文时超时；可以在 `BJ_AI_TEXT_MODEL` 里换。

### 6.2 密钥怎么保存
- 站长默认 Key 只存在服务端：优先读环境变量 `SILICONFLOW_API_KEY`，否则读 `server/data/ai-secret.json` 里的 AES-256-GCM 密文。
- 加密主密钥自动生成在 `server/data/.ai-master`（32 字节随机数，权限 0600）；`server/data/` 已在 `.gitignore` 中，不会进仓库。
- 用户自己的 Key 存在 `users.ai_key_enc`，用同一把主密钥加密；`publicUser()` 只返回 `hasAiKey`，任何接口都不会把明文或密文回传给页面。
- 客户端代码、HTML、日志里都没有 Key；页面只和本站 `/api/ai/chat` 通信。

### 6.3 怎么配置
```bash
# 方式一：写进加密文件（推荐）
node server/set-ai-key.js sk-你的key

# 方式二：环境变量
set SILICONFLOW_API_KEY=sk-你的key
# 可选
set BJ_AI_BASE=https://api.siliconflow.cn/v1
set BJ_AI_MODEL=Qwen/Qwen3-VL-32B-Instruct
set BJ_AI_TEXT_MODEL=Qwen/Qwen2.5-7B-Instruct
```

用户也可以在「我的 → AI 模型」里填自己的 API 地址、模型名和 Key，保存后只用自己的配置；清空后回落到站长默认模型。测试连接会先保存再发一条最小请求。

### 6.4 用在哪些地方
- 拍食材：登录并配置模型后，识别页先走视觉模型，返回菜品/食材、菜系、置信度；模型不可用时自动退回本地 8×8 签名识别。
- 智能配菜：新增“📷 拍食材加入”，一张照片识别多种食材并自动放进画布；新增“让 AI 给辅料和做法”，按画布食材、人数、口味、忌口生成辅料用量与 2-3 道做法。
- 发布教程：上传封面后自动看图判断菜系，手动选过不会被覆盖；点“智能识别”会优先看图，失败再按文字规则判断。

### 6.5 AI 膳食规划 Agent 与月报解读（v1.6.0）
- 首页「AI 今日膳食规划 Agent」：模型先输出工具调用计划（`search_food` / `check_rules` / `calc_nutrition` / `search_recipes`），前端在本地食材库/规则库/营养数据/社区菜谱中执行工具，再把结果交给模型生成结构化菜单（菜名、菜系、时间、食材、步骤、营养提醒、注意点）。
- 月报「AI 月报解读」：根据本月打卡、口味、菜系数据生成亮点、注意点与下月建议。
- 失败处理：AI 未配置/失败会明确报错并可重试，不静默用规则结果冒充 AI；拍食材的本地 8×8 识别仅作为用户手动选择的「本地应急识别（非 AI）」。

## 7. 小灶精灵与隐私共享（v1.5）

### 7.1 小灶精灵（AI 小助手）
- 登录后，如果「我的 → AI 模型」里配置了自己的 Key，页面右下角会出现一个会眨眼、会轻微浮动的「小灶精灵」浮球；没配 Key 不显示，避免误以为随时可用。
- 点一下浮球展开聊天面板，可以直接问“今天吃什么”“番茄能做什么”“怎么拍照配菜”，也可以连续追问；回答由服务端 `/api/ai/chat` 的纯文字任务生成，限制 120 字以内，失败时显示具体原因。
- 浮球和面板在手机上会自动上移，避开底部 Tab；桌面端显示“小灶精灵”文字标签。

### 7.2 点赞 / 收藏的可见范围
- 个人中心 → 编辑资料里，可以分别设置「我点赞的」和「我的收藏」：公开 / 仅互关好友 / 仅自己。默认点赞仅好友、收藏仅自己。
- 好友 = 互相关注（A 关注 B 且 B 关注 A）；单向关注不算好友。
- 点赞数、收藏数仍然公开（和抖音一样，数字可见），但“谁点赞了/谁收藏了”按设置过滤；他人主页只显示有权限的 Tab，没有权限时给一句隐私提示。
- 过滤在服务端 `/api/bootstrap` 完成，不是前端隐藏；接口本身不会把无权查看的点赞/收藏下发给浏览器。

### 7.3 多用户交流
- 注册/登录、关注/粉丝、评论与回复、点赞/收藏、照着做、消息通知、在线人数都走同一个 SQLite；两个账号可同时在线，各自看到自己的打卡与消息。
- 社区内容公开可读，互动按上一条的隐私设置展示。

## 8. 版本说明

### v1.6.2（源码/客户端补全版，本次）
- 补回源码仓库中遗漏的 `assets/vendor/sql.js/sql-wasm.js` 与 `sql-wasm.wasm`，并恢复各页面 `app/localdb.js` 引用，保证从 GitHub 源码重新构建后本地 SQLite 仍可用。
- 重新构建 Windows 便携版/启动器、Android APK（v1.6.2 / versionCode 14）并部署云端。
- 源码仓库现含完整可构建文件，可直接推送 GitHub（保留多轮迭代提交历史）。

### v1.6.1（修复版）
- 修复退出登录后无法重新登录的问题：退出时重置登录/注册模式与页面状态，登录页默认回到“登录”标签（之前若停留在注册模式，退出后表单仍是注册，填已有账号会提示用户名已存在，只能重启 App）。
- 隐藏面向用户的“本地 SQLite”展示：个人中心不再显示本地库卡片；离线保存提示改为“已保存到本地，联网后自动同步”；登录页连接状态去掉 SQLite 字样。本地 SQLite 5 表与离线同步功能保留在后台，不影响数据与同步。
- 版本升级 v1.6.1；Windows 便携版/启动器/Android APK（versionCode 13）重新构建。

### v1.6.0（P0 核心升级版）
- **端侧本地 SQLite**：引入 `sql.js`（SQLite WASM）+ `app/localdb.js`，5 张表（`local_recipes` / `local_checkins` / `local_posts` / `sync_outbox` / `local_settings`）；Electron 通过 `preload.js` 落盘到用户数据目录 `baijia-local.db`，Android/Web 以数据库字节持久化到 IndexedDB；离线新增/删除进入待同步队列，联网自动同步；个人中心显示本地库表数、缓存条数与“立即同步”
- **AI 核心化 / Agent**：首页新增「AI 今日膳食规划 Agent」——模型先输出工具调用计划（`search_food` / `check_rules` / `calc_nutrition` / `search_recipes`），前端在本地执行工具后再交给模型生成结构化菜单；月报新增「AI 月报解读」；拍食材 AI 失败不再静默回退本地，改为明确错误 + 重试 / 手动「本地应急识别（非 AI）」，本地 8×8 仅作离线应急参考
- **手机端布局修复**：智能配菜食材库改为 3 列紧凑卡片（图片 48px、分类横向滚动、整卡可点、可见卡片更多）；`explore.html` 食材库改为 3 列紧凑卡片（图片 62px），不再出现大图裁切、难以点击的问题
- 桌面端 `main.js` 新增本地数据库 IPC 桥接与 `.wasm` MIME；服务端静态服务支持 `.wasm`
- 版本升级 v1.6.0；Windows 便携版/启动器/Android APK 重新构建（versionCode 12）

### v1.5.4（新应用图标版）
- 全新应用图标：以可爱做饭小厨娘为主题（手拿锅铲翻炒番茄炒蛋、猫咪与兔子陪伴），无文字无水印，替换 Windows 桌面图标/快捷方式、Android 启动图标与启动页、网页 PWA 图标
- Windows exe 通过 rcedit 写入自定义图标与版本信息，启动器快捷方式也指向新 `icon.ico`
- Android APK 升级 v1.5.4 / versionCode 11：替换自适应图标前景/背景、圆形与方形启动图标、各密度启动页 splash
- 云端地址与 AI 功能保持不变，仍为 `http://8.162.5.220:8787`

### v1.5.3（纯云端独立 App 版）
- 全客户端默认服务器地址固定为云端 `http://8.162.5.220:8787`，桌面端与 Android 自动清理旧的本机/局域网地址，服务器地址弹窗提供「恢复默认（云端）」
- 「我的 → AI 模型 → 测试连接」同时校验文本模型与看图模型，避免“显示已连接但无法分析图片”；修复 AI 配置缓存在切换账号后未刷新的问题
- 清理离线提示中残留的“电脑端服务 / 同一 Wi-Fi”文案，全部改为云端服务说明
- Windows 便携版 exe、Windows 启动器 zip、Android APK（v1.5.3 / versionCode 10）全部重新构建并校验

### v1.5.2（云端独立 App 版）
- Windows 桌面端改为真正的独立 Electron 应用：界面资源内置在 exe，通过 `app://` 协议加载，不启本地 node、不连 127.0.0.1、不调用 Edge/浏览器；数据直连云端 API
- Windows 启动器改为安装版：`install.bat` 自动清理旧启动器残留并安装独立 App，快捷方式直接指向 `百家小灶.exe`
- Android APK 升级到 v1.5.2 / versionCode 9：同步最新界面资源与云端地址；新增旧服务器地址自动清理（`127.0.0.1` / `localhost` / `10.x` / `192.168.x` / `172.16-31.x`）
- 「我的 → 服务器地址」新增「恢复默认（云端）」按钮，一键重置为 `http://8.162.5.220:8787`
- 云端服务继续由 systemd 常驻（`0.0.0.0:8787`，开机自启），数据库仍在 `/root/server/data/app.db`

### v1.5.1（云端直连版）
- 后端部署到公网 `http://8.162.5.220:8787`：Node 20 + 项目依赖 + systemd 常驻与开机自启，监听 `0.0.0.0:8787`
- SQLite 数据库保留在 `/root/server/data/app.db`，重启服务/重启服务器数据不丢失
- Android APK、Windows 便携版 exe、Windows 启动器 zip 全部重构为云端直连版，默认服务器地址统一为 `http://8.162.5.220:8787`
- 更新安装说明、使用说明、AI 使用说明、作品说明与 README，补充公网地址、安装步骤、数据存储与管理员查看方式

### v1.5.1（原功能版）
- 手机端小灶精灵聊天框改为浮窗尺寸，不再接近铺满全屏；底部停在 Tab 栏上方，保留圆角与留白
- 聊天框头部新增「← 返回」按钮，点击收起聊天并回到页面；收起后浮球重新出现
- 手机端展开聊天时隐藏浮球，避免浮球和输入框、底部导航重叠

### v1.5.0
- 新增「小灶精灵」AI 小助手浮球：配置自己的模型 Key 后出现，可展开聊天、连续追问，手机上自动避开底部 Tab
- 新增点赞/收藏隐私设置：公开 / 仅互关好友 / 仅自己，他人主页按权限显示或隐藏 Tab，服务端过滤而非前端遮挡
- 服务端 `/api/bootstrap` 新增互动聚合计数与按用户隐私过滤；`users` 增加 `privacy_likes`、`privacy_favs`
- 重新审计 Android APK 的页面、脚本、样式、食材签名与图片资源，并核对评论、关注、消息、照着做、隐私互动等多人功能
- 版本号升级到 1.5.0（Windows 便携版 / 启动器 / Android versionCode 7）

### v1.4.1
- AI 模型入口提到首页顶栏、个人中心头部和编辑资料弹窗，不再藏在快捷入口里
- 新增全局反馈意见：顶栏「反馈」、个人中心快捷入口，支持问题/建议/表扬；离线时先存本机，联网后自动发送
- 拍照识别前检查亮度与清晰度：偏暗/偏糊会明确提示“照片偏糊/偏暗，识别可能不准”，AI 看不清时给出原因、重拍与手动搜索入口
- 页面切换增加“加载中…”提示；各列表保留加载态
- 断网时用 localStorage 缓存上次内容，并在顶部/登录页说明“连不上服务器”的原因与重试；登录页提示多用户可同时在线
- 服务端新增 feedback 表与在线人数统计；实测两个账号可同时在线

### v1.4
- 接入 SiliconFlow 视觉模型 `Qwen/Qwen3-VL-32B-Instruct`，用于拍菜品/食材、拍一堆食材、封面判断菜系
- 纯文字配菜建议使用更快的 `Qwen/Qwen2.5-7B-Instruct`，避免长文生成超时
- 模型密钥服务端 AES-256-GCM 加密保存，客户端与接口都不回传；支持用户在「我的 → AI 模型」接入自己的地址/模型/Key
- 拍食材页新增 AI 结果卡（菜品、菜系、食材、置信度），不可用时自动回退本地识别
- 智能配菜新增“拍食材加入”和“AI 辅料与做法建议”，支持一张照片批量识别食材
- 发布页上传封面后自动看图判断菜系，手动选择优先，不会被文字规则覆盖
- 修复多个 HTML 里误写入的 PowerShell 转义字面量，清理脚本加载顺序

### v1.3
- 月报新增“每天开火次数”折线图与“这个月吃的菜系”扇形图（纯 SVG，无外部图表库）
- 菜系同时支持智能识别与手动选择：发布时自动判断，可一键“智能识别”重判，也可自己改
- 社区从灶台里独立出来，成为底部/左侧第 2 个入口（灶台 / 社区 / 找食材 / 发布 / 消息 / 我的）
- 除首页外所有二级页左上角统一加“← 返回上一页”；月报页也保留返回
- 新注册/首次登录自动弹 6 步新手引导，介绍每个入口；个人中心可重新打开
- 个人中心支持上传照片自定义头像（中心裁方 + WebP 压缩，服务端保存）
- 服务端记录浏览、识别、配菜、照着做等行为；新增“浏览历史”页，可分类查看看过/赞过/收藏/照着做/打卡，并可清空浏览记录
- 静态资源改为 `no-store`，构建时自动给 JS/CSS 加版本参数；桌面端与本地服务不再注册 Service Worker，并主动清理旧注册与缓存，避免更新后仍显示旧 Tab 与旧样式
- 新手引导卡片重新排版：更小的遮罩、更宽的行距与留白，居中显示不再贴边

### v1.2
- 修复 `dist/` 漏打包 `explore.html` 导致“找食材/科普/食材图片”打开是 404 的问题
- 游客无需登录也能浏览社区、教程与食材科普（`/api/bootstrap` 公开只读数据，不含任何人的打卡与消息）
- 首页新增“今天知道一点”食材科普卡（图片、性味、功效、忌口），并保留植物知识/搭配宜忌入口
- 新增菜系自动识别：发布教程、智能配菜发布动态时自动判断菜系，可手动修改
- 社区新增菜系筛选与菜系徽标；教程详情展示菜系；月报新增“这个月吃的菜系”
- 手机端登录页显示当前服务器地址并可一键修改

### v1.1
- 新增“今天建议”首页（天气 + 近 7 天口味）与二级分类页 `explore.html`
- 新增拍食材识别（134 种签名，候选确认，属性/禁忌/三种做法，失败兜底手动搜索）
- 新增拍成品打卡、我的灶台统计、月度饮食与体质报告
- 新增消息中心与未读数、社区“照着做”及作者通知
- 新增服务端 Node + SQLite（11 张表），账号与会话迁移到服务端，支持同账号跨设备同步
- 新增 Windows 启动器（内置 Node 运行时）与内嵌服务的 Electron 桌面端
- 修复：手机端无法使用智能配菜（补齐 API 依赖、加“＋”按钮与匹配结果快捷条、允许 WebView 明文访问局域网）
- 修复：页面脚本加载顺序导致 `Auth` / `Repo` 未定义；底部 5 个 Tab 在移动端不显示

### v1.0
- 静态 Web + PWA，IndexedDB 本地存储，食物查询/对比/食材库/智能配菜/社区/称号

## 8. 已知限制

1. 当前云端使用 HTTP 明文访问（尚未配置域名与 HTTPS 证书），用于课程演示；长期公网使用建议升级 HTTPS。
2. AI 识别依赖外网与 SiliconFlow，网络差或模型排队时会超时；页面会明确提示错误并可重试，用户可手动选择「本地应急识别（非 AI）」，不会静默把本地结果当成 AI。
3. 默认模型密钥配置在云端服务端 `server/data/ai-secret.json`，安装包不包含 Key；更换 Key 需在服务器运行 `node server/set-ai-key.js` 并重启服务。
4. 断网时只能看本机上次同步的内容，图片可能不完整；新登录/注册必须联网。
5. 拍照识别基于颜色与明暗结构，同类食材（土豆/山药/莲藕）可能混淆，所以必须让用户确认；深色酱料、切开的水果识别率更低。
6. 视频文件不参与跨端同步：视频教程只保留封面与文字步骤，视频 Blob 存在上传设备的 IndexedDB 中。
7. 图片以 data URI 存 SQLite，数据量增大后 `/api/bootstrap` 会变慢，后续应改为文件上传 + URL。
8. 天气来自 `wttr.in`，网络不通时首页使用兜底文案。
9. APK 为调试签名（重新签名后旧版需先卸载），未上架应用商店；Windows exe 未做代码签名，可能触发 SmartScreen / Smart App Control。
10. 端侧 SQLite 使用 sql.js WASM：Electron 落盘为 `userData/baijia-local.db`，Android/Web 以数据库字节存 IndexedDB；本地库与云端以 outbox 队列同步，冲突以云端刷新结果为准。

## 9. 下一步

1. 为公网服务配置域名与 HTTPS 证书，替换当前 HTTP 明文访问。
2. 图片改为对象存储 + URL，`bootstrap` 分页，减少首屏流量。
3. 识别增加端侧模型（MobileNet 或 TFLite）与用户纠错回流，形成自己的食材数据集。
4. 月报增加体重/睡眠等手动记录，体质判断与节气建议联动。
5. 社区增加“跟着做”的成品对比图与步骤打卡，形成更强的回流。

## 10. 声明

食材性味、禁忌与搭配内容来自公开食疗资料与课程数据，仅用于科普展示；身体不适请及时就医。
