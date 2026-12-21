/* 百家小灶 · 菜系识别
 * 根据菜名、食材、话题标签与步骤里的关键词，给用户上传/分享的菜一个菜系建议。
 * 这是可解释的规则打分，不是云端模型；用户可以手动改。
 */
(function () {
  "use strict";

  var RULES = {
    "川菜": ["花椒", "麻椒", "豆瓣酱", "泡椒", "水煮", "回锅", "麻婆", "宫保", "鱼香", "口水", "毛血旺", "麻辣", "酸辣", "四川", "成都", "重庆", "干锅", "辣子", "干辣椒", "红油", "藤椒", "钵钵"],
    "湘菜": ["剁椒", "小米椒", "小米辣", "腊肉", "腊肠", "擂椒", "小炒肉", "辣椒炒肉", "外婆菜", "烟笋", "湖南", "湘西", "长沙", "口味虾", "白辣椒"],
    "粤菜": ["煲汤", "老火", "清蒸", "白灼", "叉烧", "烧鹅", "虾饺", "肠粉", "蚝油", "瑶柱", "陈皮", "砂锅", "炖汤", "汤", "蒸", "广东", "广式", "艇仔", "煲仔", "烧腊", "白切"],
    "鲁菜": ["葱烧", "糖醋", "九转", "把子肉", "酱爆", "大葱", "红烧", "山东", "鲁菜", "扒"],
    "苏菜": ["松鼠", "狮子头", "清炖", "蟹粉", "扬州", "苏式", "无锡", "南京", "淮扬"],
    "浙菜": ["西湖", "东坡", "龙井", "梅干菜", "醉虾", "醋溜", "宁波", "杭州", "浙江", "糟"],
    "闽菜": ["佛跳墙", "沙茶", "荔枝肉", "海蛎", "福建", "福州", "厦门", "闽南"],
    "徽菜": ["臭鳜鱼", "毛豆腐", "徽州", "安徽", "徽菜"],
    "东北菜": ["酸菜", "猪肉炖粉条", "锅包肉", "地三鲜", "东北", "大拉皮", "小鸡炖蘑菇", "蘸酱"],
    "西北菜": ["羊肉", "孜然", "拉面", "肉夹馍", "兰州", "新疆", "手抓", "大盘鸡", "陕西", "甘肃", "烤馕"],
    "云贵菜": ["米线", "酸汤", "折耳根", "菌子", "云南", "贵州", "汽锅鸡", "饵块", "香茅"],
    "其他": ["茶", "饮品", "果盘", "沙拉", "甜品", "糖水", "粥"],
    "家常菜": ["家常", "快手", "下饭", "番茄", "土豆", "鸡蛋", "青椒", "炒蛋", "凉拌", "一人食"]
  };

  var LIST = ["家常菜", "川菜", "粤菜", "湘菜", "鲁菜", "苏菜", "浙菜", "闽菜", "徽菜", "东北菜", "西北菜", "云贵菜", "其他"];

  function norm(v) {
    if (!v) return "";
    if (Array.isArray(v)) return v.map(norm).join(" ");
    if (typeof v === "object") return Object.keys(v).map(function (k) { return v[k]; }).map(norm).join(" ");
    return String(v);
  }

  function hitCount(text, kw) {
    if (!text || !kw) return 0;
    var n = 0, idx = 0;
    while (true) {
      var p = text.indexOf(kw, idx);
      if (p < 0) break;
      n++;
      idx = p + kw.length;
      if (n > 3) break; // 同一个词最多算 3 次，避免刷分
    }
    return n;
  }

  /* name: 菜名；ingredients: 字符串或 [{name}]；tags: 数组；steps: 字符串或 [{text}] */
  function classify(name, ingredients, tags, steps) {
    var nameText = norm(name);
    var ingText = norm(ingredients);
    var tagText = norm(tags);
    var stepText = norm(steps);

    var scored = LIST.map(function (cu) {
      var words = RULES[cu] || [];
      var score = 0;
      var matched = [];
      words.forEach(function (w) {
        // 单字关键词（汤、蒸、茶）区分度低，权重打折，避免抢走酸汤、煲仔等更具体的判断
        var weight = w.length <= 1 ? 0.6 : 1;
        var s = (hitCount(nameText, w) * 4 + hitCount(tagText, w) * 2 + hitCount(ingText, w) * 2 + hitCount(stepText, w)) * weight;
        if (s > 0) {
          score += s;
          if (matched.indexOf(w) < 0) matched.push(w);
        }
      });
      return { name: cu, score: score, matched: matched };
    }).sort(function (a, b) { return b.score - a.score; });

    var best = scored[0];
    if (!best || best.score < 2) {
      return {
        cuisine: "家常菜",
        score: best ? best.score : 0,
        reason: "没有明显的地方菜特征，先归为家常菜",
        candidates: scored.filter(function (x) { return x.score > 0; }).slice(0, 3)
      };
    }
    var kw = best.matched.slice(0, 3).join("、");
    return {
      cuisine: best.name,
      score: best.score,
      reason: kw ? "因为出现了「" + kw + "」" : "根据菜名与食材判断",
      candidates: scored.filter(function (x) { return x.score > 0; }).slice(0, 3)
    };
  }

  window.Cuisine = { LIST: LIST, RULES: RULES, classify: classify };
})();
