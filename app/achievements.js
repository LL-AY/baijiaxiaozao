/* ===== 百家小灶 · 成就与成长 =====
 * 称号配置独立成表；所有进度来自真实操作统计。
 */
(function () {
  "use strict";

  var TABLE = [
    { key: "openfire", title: "开火许可证持有者", tier: "入门", desc: "完成第一次下厨记录", metric: "cookTimes", target: 1, hint: "记录 1 次下厨" },
    { key: "washer", title: "洗菜专员", tier: "入门", desc: "接触 5 种不同食材", metric: "newFoods", target: 5, hint: "再用 4 种食材" },
    { key: "cutter", title: "切墩练习生", tier: "入门", desc: "发布第 1 篇教程", metric: "recipeCount", target: 1, hint: "发布 1 篇教程" },
    { key: "salty", title: "盐放多了的人", tier: "进阶", desc: "累计发出 10 条评论", metric: "commentCount", target: 10, hint: "再评论 9 条" },
    { key: "observer", title: "火候观察员", tier: "进阶", desc: "连续 3 天记录下厨", metric: "streak", target: 3, hint: "连续记录 3 天" },
    { key: "onepot", title: "一锅端选手", tier: "熟练", desc: "完成 5 次智能配菜", metric: "peicaiDone", target: 5, hint: "再配菜 4 次" },
    { key: "leftover", title: "剩菜改造家", tier: "熟练", desc: "发布 5 篇教程", metric: "recipeCount", target: 5, hint: "再发布 4 篇" },
    { key: "fridge", title: "冰箱清道夫", tier: "熟练", desc: "接触 20 种不同食材", metric: "newFoods", target: 20, hint: "再用新食材" },
    { key: "wok", title: "锅气制造机", tier: "高阶", desc: "累计获得 50 个赞", metric: "likesReceived", target: 50, hint: "再获得一些赞" },
    { key: "feeder", title: "投喂达人", tier: "社交", desc: "累计获得 20 次收藏", metric: "favsReceived", target: 20, hint: "再被收藏几次" },
    { key: "guest", title: "云蹭饭常客", tier: "社交", desc: "点赞他人内容 20 次", metric: "likesGiven", target: 20, hint: "再点赞 19 次" },
    { key: "night", title: "深夜食堂守夜人", tier: "高阶", desc: "22 点后发布 3 次", metric: "nightPosts", target: 3, hint: "深夜再发 2 次" },
    { key: "restorer", title: "翻车现场复原师", tier: "特殊", desc: "发布 1 条翻车记录", metric: "failPosts", target: 1, hint: "记录 1 次翻车" },
    { key: "lamp", title: "菜谱传灯人", tier: "社交", desc: "发布 10 篇教程", metric: "recipeCount", target: 10, hint: "再发布 9 篇" }
  ];

  function progressOf(cfg, stats) {
    var val = stats[cfg.metric] || 0;
    var pct = Math.min(100, Math.round(val / cfg.target * 100));
    return { value: val, target: cfg.target, pct: pct, remaining: Math.max(0, cfg.target - val) };
  }

  var Achievements = {
    table: TABLE,

    refresh: function (userId) {
      if (!userId) return Promise.resolve({ list: TABLE.map(function (c) {
        return Object.assign({}, c, { unlocked: false, progress: progressOf(c, {}) });
      }), stats: {}, newly: [] });

      return Promise.all([Repo.stats(userId), Repo.achievements.unlocked(userId)]).then(function (r) {
        var stats = r[0], unlockedRows = r[1] || [];
        var map = {};
        unlockedRows.forEach(function (u) { map[u.key] = u; });

        var newly = [];
        var tasks = TABLE.map(function (cfg) {
          var p = progressOf(cfg, stats);
          var done = !!map[cfg.key] || p.value >= cfg.target;
          if (done && !map[cfg.key]) {
            newly.push(cfg.title);
            return Repo.achievements.unlock(userId, cfg.key, cfg.title).then(function (row) {
              map[cfg.key] = row;
            });
          }
          return null;
        });

        return Promise.all(tasks).then(function () {
          var list = TABLE.map(function (cfg) {
            return Object.assign({}, cfg, {
              unlocked: !!map[cfg.key],
              unlockedAt: map[cfg.key] ? map[cfg.key].unlockedAt : 0,
              progress: progressOf(cfg, stats)
            });
          });
          return { list: list, stats: stats, newly: newly };
        });
      });
    },

    unlockedCount: function (userId) {
      return Repo.achievements.unlocked(userId).then(function (arr) { return arr.length; });
    },

    /* 成长周报：最近 7 天真实数据 + 一句生活化点评 */
    weekly: function (userId) {
      if (!userId) return Promise.resolve(null);
      var since = Date.now() - 7 * 86400000;
      return Promise.all([
        Repo.recipes.list({ authorId: userId, limit: 200 }),
        Repo.posts.list({ authorId: userId }),
        Repo.activities.list(userId),
        Repo.comments.byUser(userId)
      ]).then(function (r) {
        var recipes = (r[0] || []).filter(function (x) { return x.createdAt >= since; });
        var posts = (r[1] || []).filter(function (x) { return x.createdAt >= since; });
        var acts = (r[2] || []).filter(function (x) { return x.createdAt >= since; });
        var comments = (r[3] || []).filter(function (x) { return x.createdAt >= since; });
        var cook = acts.filter(function (a) { return a.type === "cook"; }).length;
        var peicai = acts.filter(function (a) { return a.type === "peicai"; }).length;
        var total = cook + peicai + recipes.length + posts.length + comments.length;

        var comment;
        if (total === 0) comment = "这周灶台有点冷清，哪怕煮碗面也算开火。";
        else if (cook + peicai >= 10) comment = "这周开火很勤，锅都被你养出感情了。";
        else if (recipes.length >= 3) comment = "教程发得比吃饭还准时，厉害。";
        else if (comments.length >= 10) comment = "你在评论区比在灶台前还活跃。";
        else comment = "有在好好吃饭，就值得记一笔。";

        return {
          cook: cook, peicai: peicai, recipes: recipes.length,
          posts: posts.length, comments: comments.length, total: total, comment: comment
        };
      });
    }
  };

  window.Achievements = Achievements;
})();
