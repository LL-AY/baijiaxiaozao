/* 设置站长默认模型密钥（加密写入 server/data/ai-secret.json）
 * 用法：node server/set-ai-key.js sk-xxxx
 * 也可以先设置环境变量 SILICONFLOW_API_KEY，再运行 node server/set-ai-key.js
 */
"use strict";

const ai = require("./ai");

const key = process.argv[2] || process.env.SILICONFLOW_API_KEY || "";
if (!key) {
  console.error("用法: node server/set-ai-key.js <API_KEY>");
  process.exit(1);
}
ai.saveServerKey(key);
const cfg = ai.serverConfig();
console.log("已加密保存模型密钥；模型: " + cfg.model + "；地址: " + cfg.base);
