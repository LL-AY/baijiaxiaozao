/* 百家小灶 · 模型密钥与配置（服务端专用）
 * 密钥只保存在服务端：优先读环境变量，否则读加密文件；
 * 用户自带的密钥也用同一把本机主密钥加密后存进数据库，接口永远不回传明文。
 */
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const db = require("./db");

const DEFAULT_BASE = process.env.BJ_AI_BASE || "https://api.siliconflow.cn/v1";
const DEFAULT_MODEL = process.env.BJ_AI_MODEL || "Qwen/Qwen3-VL-32B-Instruct";
/* 看图用视觉模型；纯文字（辅料/做法）用更快的文本模型，避免 32B 视觉模型生成长文超时 */
const DEFAULT_TEXT_MODEL = process.env.BJ_AI_TEXT_MODEL || "Qwen/Qwen2.5-7B-Instruct";
const MASTER_FILE = ".ai-master";
const SECRET_FILE = "ai-secret.json";

function dataDir() {
  return path.dirname(db.DB_PATH || path.join(__dirname, "data", "app.db"));
}

function ensureDir() {
  const dir = dataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function masterKey() {
  if (process.env.BJ_AI_MASTER_KEY) {
    const raw = Buffer.from(process.env.BJ_AI_MASTER_KEY, "base64");
    if (raw.length === 32) return raw;
  }
  const file = path.join(ensureDir(), MASTER_FILE);
  try {
    if (fs.existsSync(file)) {
      const raw = Buffer.from(fs.readFileSync(file, "utf8").trim(), "base64");
      if (raw.length === 32) return raw;
    }
  } catch (e) { /* ignore */ }
  const key = crypto.randomBytes(32);
  try { fs.writeFileSync(file, key.toString("base64"), { mode: 0o600 }); } catch (e) { /* ignore */ }
  return key;
}

function encrypt(plain) {
  const text = String(plain || "");
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return "v1:" + iv.toString("base64") + ":" + tag.toString("base64") + ":" + enc.toString("base64");
}

function decrypt(token) {
  const raw = String(token || "");
  if (!raw) return "";
  const parts = raw.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return "";
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(parts[1], "base64"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64"));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64")), decipher.final()]).toString("utf8");
  } catch (e) {
    return "";
  }
}

function readServerKey() {
  if (process.env.SILICONFLOW_API_KEY) return String(process.env.SILICONFLOW_API_KEY);
  if (process.env.BJ_AI_API_KEY) return String(process.env.BJ_AI_API_KEY);
  try {
    const file = path.join(dataDir(), SECRET_FILE);
    if (!fs.existsSync(file)) return "";
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    return decrypt(json.cipher);
  } catch (e) {
    return "";
  }
}

function serverConfig() {
  const apiKey = readServerKey();
  return {
    base: DEFAULT_BASE.replace(/\/+$/, ""),
    model: DEFAULT_MODEL,
    textModel: DEFAULT_TEXT_MODEL,
    apiKey,
    configured: !!apiKey
  };
}

function saveServerKey(key) {
  const text = String(key || "").trim();
  if (!text) throw new Error("API Key 不能为空");
  const file = path.join(ensureDir(), SECRET_FILE);
  fs.writeFileSync(file, JSON.stringify({
    cipher: encrypt(text),
    model: DEFAULT_MODEL,
    updatedAt: Date.now()
  }, null, 2), { mode: 0o600 });
  return true;
}

/* 用户自定义配置：有 key 用自己的；没有 key 就完全用站长的，避免把站长 key 发到任意地址 */
function resolve(user) {
  const server = serverConfig();
  const mineKey = decrypt(user && user.ai_key_enc);
  if (mineKey) {
    const base = String((user && user.ai_base) || server.base).replace(/\/+$/, "");
    return {
      source: "user",
      base: base,
      model: String((user && user.ai_model) || server.model),
      textModel: String((user && user.ai_model) || server.textModel),
      apiKey: mineKey,
      server
    };
  }
  return { source: "server", base: server.base, model: server.model, textModel: server.textModel, apiKey: server.apiKey, server };
}

function endpointOf(base) {
  const b = String(base || "").replace(/\/+$/, "");
  return /\/chat\/completions$/i.test(b) ? b : b + "/chat/completions";
}

async function chat(opts) {
  const base = String((opts && opts.base) || "").replace(/\/+$/, "");
  const apiKey = String((opts && opts.apiKey) || "");
  const model = String((opts && opts.model) || DEFAULT_MODEL);
  const messages = (opts && opts.messages) || [];
  if (!base || !apiKey) {
    const e = new Error("AI 未配置");
    e.code = "AI_NOT_CONFIGURED";
    e.status = 400;
    throw e;
  }
  if (!/^https?:\/\//i.test(base)) {
    const e = new Error("模型地址必须是 http(s) 开头");
    e.code = "AI_BAD_BASE";
    e.status = 400;
    throw e;
  }

  const body = {
    model: model,
    messages: messages,
    temperature: typeof opts.temperature === "number" ? Math.max(0, Math.min(1.5, opts.temperature)) : 0.3,
    max_tokens: typeof opts.maxTokens === "number" ? Math.max(16, Math.min(2000, opts.maxTokens)) : 800,
    stream: false
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 90000);
  let res;
  try {
    res = await fetch(endpointOf(base), {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
  } catch (err) {
    clearTimeout(timer);
    const e = new Error(err.name === "AbortError" ? "模型响应超时，请稍后再试" : "连接模型服务失败");
    e.code = err.name === "AbortError" ? "AI_TIMEOUT" : "AI_NETWORK";
    e.status = 504;
    throw e;
  }
  clearTimeout(timer);

  let json = null;
  try { json = await res.json(); } catch (e) { json = null; }
  if (!res.ok) {
    const e = new Error(res.status === 401 || res.status === 403
      ? "模型密钥无效或没有权限"
      : res.status === 429 ? "模型服务繁忙，请稍后重试" : "模型服务返回错误（" + res.status + "）");
    e.code = "AI_UPSTREAM";
    e.status = res.status === 429 ? 429 : 502;
    throw e;
  }
  const choice = json && json.choices && json.choices[0];
  const content = choice && choice.message && choice.message.content;
  if (!content) {
    const e = new Error("模型没有返回内容");
    e.code = "AI_EMPTY";
    e.status = 502;
    throw e;
  }
  return {
    content: typeof content === "string" ? content : content.map((c) => c.text || "").join(""),
    model: json.model || model,
    usage: json.usage || null
  };
}

module.exports = {
  DEFAULT_BASE, DEFAULT_MODEL, DEFAULT_TEXT_MODEL,
  encrypt, decrypt,
  serverConfig, saveServerKey, resolve, chat
};
