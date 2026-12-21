/* 环境变量示例：复制为 env.js 并在页面中先于 app/ai.js 引入。
 * 注意：这是纯前端演示，密钥不应直接放前端；
 * 真正接入时请通过后端代理读取 AI_API_KEY，前端只持有代理地址。
 */
window.__ENV__ = {
  AI_BASE_URL: "",   // 例如 https://your-proxy.example.com/api/ai
  AI_API_KEY: "",    // 不要提交真实密钥到 Git
  AI_MODEL: ""       // 例如 your-model-name
};
