/* 三國立志傳 第一階段引擎：五維、特技、官階與升遷、錢、功績、名望德望、兵力、年表。
   數值一律由面板計算，AI 只負責敘事並送 lizhi/v1 事件。 */
window.XX = window.XX || {};
XX.engine = (function () {
  var HURT = ['無', '輕傷', '重傷', '瀕死'];
  var STATS = function () { return XX.STATS; };
  function clamp(v, lo, hi) { v = Number(v) || 0; return Math.max(lo, Math.min(hi, v)); }
  function rnd() { return Math.random(); }
  function near(a, b) { a = String(a || ''); b = String(b || ''); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); }

  /* ---------- 年號與時間 ---------- */
  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  function cn(n) {
    if (n <= 10) return CN[n];
    if (n < 20) return '十' + CN[n - 10];
    return CN[Math.floor(n / 10)] + '十' + CN[n % 10];
  }
  function era(y, m) {
    var abs = y * 12 + m, e = XX.ERAS[0];
    XX.ERAS.forEach(function (x) { if (abs >= x[0] * 12 + x[1]) e = x; });
    if (!e[2]) return { name: '', label: '西元' + y + '年', year: y };
    var n = y - e[3] + 1;
    return { name: e[2], label: e[2] + (n === 1 ? '元' : cn(n)) + '年', year: n };
  }
  function monthName(m) { return m === 1 ? '正月' : XX.NUM[m] + '月'; }
  function dayLabel(d) {
    d = d || 1;
    if (d <= 10) return '初' + CN[d];
    if (d < 20) return '十' + CN[d - 10];
    if (d === 20) return '二十';
    if (d < 30) return '廿' + CN[d - 20];
    return '三十';
  }
  function dateLabel(y, m) { var e = era(y, m); return e.label + monthName(m) + (e.name ? '（' + y + '）' : ''); }
  function timeLabel(s) {
    var t = s.time, e = era(t.year, t.month);
    return e.label + monthName(t.month) + dayLabel(t.day) + '・' + t.shi + '時' + (e.name ? '（' + t.year + '）' : '');
  }
  function stamp(s) { return dateLabel(s.time.year, s.time.month); }
  function log(s, text) { s.log.push({ t: stamp(s), s: text }); if (s.log.length > 200) s.log = s.log.slice(-200); }

  /* ---------- 官階、五維、特技 ---------- */
  function rankName(i) { return (XX.RANKS[i] || XX.RANKS[0]).name; }
  function rankLabel(s) { return s.office || rankName(s.rank); }
  function postTier(post) {
    post = String(post || '').replace(/（.*?）|\(.*?\)/g, '');
    var best = -1, end = -1;
    XX.POSTS.forEach(function (p) {
      var g = new RegExp(p[1].source, 'g'), m;
      while ((m = g.exec(post))) {
        var e = m.index + m[0].length;
        if (e > end || (e === end && p[0] > best)) { best = p[0]; end = e; }
        if (!m[0].length) g.lastIndex++;
      }
    });
    if (best < 0) return -1;
    /* 上司官名後面掛著「府屬官、帳下親兵」這類：比上司低兩階；部將、副手低一階 */
    var rest = post.slice(end);
    if (/部將|別將|副/.test(rest)) return Math.max(1, best - 1);
    if (/屬|僚|吏|賓客|親兵|親衛|侍從|佐|幕|帳下|麾下/.test(rest)) return Math.max(1, best - 2);
    return best;
  }
  function isMil(s) {
    if (s.office) return !XX.CIVX.test(s.office) && XX.MIL.test(s.office);
    var st = s.player.stats;
    return Math.max(st['武力'], st['統率']) > Math.max(st['政治'], st['智力']);
  }
  function traitFx(s) {
    var t = XX.TRAITS.filter(function (x) { return x.name === s.player.trait; })[0];
    return (t && t.fx) || {};
  }
  function statWord(v) { for (var i = 0; i < XX.STAT_SCALE.length; i++) if (v >= XX.STAT_SCALE[i][0]) return XX.STAT_SCALE[i][1]; return ''; }
  function needMerit(s) { return (XX.RANKS[s.rank] || {}).need || 0; }
  function canPromote(s) { return s.rank < XX.RANKS.length - 1 && s.merit >= needMerit(s); }
  function cashCap(s) { var c = (XX.RANKS[s.rank] || XX.RANKS[0]).cash; return traitFx(s).money ? Math.round(c * 1.5) : c; }
  function troopCap(s) { return Math.round((XX.RANKS[s.rank] || XX.RANKS[0]).troops * (traitFx(s).cap || 1)); }
  function npcAge(s, v) { return v && v.age ? v.age + Math.max(0, s.time.year - (v.ageAt || s.time.year)) : 0; }

  function nextEvent(s) {
    var fired = s.world.fired, now = s.time.year * 12 + s.time.month;
    var list = XX.TIMELINE.filter(function (e) { return fired.indexOf(e.id) < 0 && e.y * 12 + e.m >= now; })
      .sort(function (a, b) { return (a.y * 12 + a.m) - (b.y * 12 + b.m); });
    if (!list.length) return null;
    var e = list[0], d = e.y * 12 + e.m - now;
    return { ev: e, months: d, broken: isBroken(s, e), label: d >= 12 ? Math.floor(d / 12) + ' 年' : d > 0 ? d + ' 個月' : '本月' };
  }
  function isBroken(s, e) { return (s.world.broken || []).indexOf(e.id) >= 0; }
  function setBroken(s, id, on) {
    var b = s.world.broken = s.world.broken || [], i = b.indexOf(id);
    if (on && i < 0) b.push(id); else if (!on && i >= 0) b.splice(i, 1);
  }

  /* ---------- 存檔整理 ---------- */
  var COIN = /^(五銖錢|五銖|銅錢|錢幣|錢|錢財|錢串|銅板)$/, GOLD = /^(金餅|黃金|金子|金錠|金)$/;
  function coinMult(name) {
    var n = String(name || '').replace(/[\s《》「」]/g, '');
    if (COIN.test(n)) return 1;
    if (GOLD.test(n)) return 10000;
    return 0;
  }
  /* 一次性補救：舊版接受比現職低的招攬會降級、主公還可能變成玩家自己。
     照紀事重播一遍（接受招攬不降級），算出應有的官階與官職；比現在高就恢復。只跑一次。 */
  function fixDemote(s) {
    if (s.fixDemote || !s.log || !s.player) return;
    s.fixDemote = 1;
    var idx = function (nm) { for (var i = 0; i < XX.RANKS.length; i++) if (XX.RANKS[i].name === nm || XX.RANK_OLD[i] === nm) return i; return -1; };
    var cur = -1, off = '', lord = '', hit = false, me = s.player.name;
    s.log.forEach(function (x) {
      var t = String(x && x.s || ''), m;
      if ((m = t.match(/^升遷成功，晉為(.+?)（(.+?)）！/))) { var r = idx(m[1]); if (r >= 0) { cur = r; off = m[2]; } }
      else if ((m = t.match(/^接受(.+?)的(招攬|授官|舉孝廉|投效)，出任(.+?)（(.+?)）。/))) {
        var r2 = idx(m[4]);
        if ((m[2] === '招攬' || m[2] === '投效') && m[1] !== me) lord = m[1];
        if (r2 < 0) return;
        if (cur >= 0 && r2 < cur) hit = true; else { cur = r2; off = m[3]; }
      }
    });
    var notes = [];
    if (hit && cur > s.rank) { notes.push('官階恢復為' + rankName(cur) + '（' + off + '）'); s.rank = cur; s.office = off; }
    if (s.lord && s.lord === me) { notes.push('主公由自己改回' + (lord || '無')); s.lord = lord; }
    if (notes.length) {
      log(s, '（面板更正：舊版接受招攬時的錯誤已修正，' + notes.join('；') + '。）');
      addFix(s, '面板修正了先前的錯誤：' + notes.join('；') + '，請照現在的官職與主公接著寫');
    }
  }
  /* 一次性補救：舊版把「某人來投效玩家」當成玩家去投效對方，接受後主公變成來投的人、官職也被改掉。
     照紀事重播（不算投效），把主公與官職改回去，來投的人改記成部屬。只跑一次。 */
  function fixJoin(s) {
    if (s.fixJoin || !s.log || !s.player) return;
    s.fixJoin = 1;
    var joins = {}, any = false;
    s.log.forEach(function (x) { var m = String(x && x.s || '').match(/^接受(.+?)的投效/); if (m) { joins[m[1]] = 1; any = true; } });
    if (!any) return;
    var idx = function (nm) { for (var i = 0; i < XX.RANKS.length; i++) if (XX.RANKS[i].name === nm || XX.RANK_OLD[i] === nm) return i; return -1; };
    var cur = -1, off = '', lord = '', me = s.player.name, changed = false;
    s.log.forEach(function (x) {
      var t = String(x && x.s || ''), m;
      if ((m = t.match(/^升遷成功，晉為(.+?)（(.+?)）！/))) { var r = idx(m[1]); if (r >= 0) { cur = r; off = m[2]; } }
      else if ((m = t.match(/^接受(.+?)的(招攬|授官|舉孝廉)，出任(.+?)（(.+?)）。/))) {
        if (m[2] === '招攬' && m[1] !== me) lord = m[1];
        var r2 = idx(m[4]); if (r2 >= 0) { cur = r2; off = m[3]; }
      }
      else if ((m = t.match(/^接受(.+?)的投效，出任(.+?)（/))) changed = true;
    });
    /* 預設出身開局沒有官職；進階創角的開局官職沒有記下來，查不到就不動官職 */
    if (cur < 0 && s.player.origin !== 'adv') { cur = 0; off = ''; }
    var notes = [];
    if (s.lord && joins[s.lord]) { notes.push('主公由' + s.lord + '改回' + (lord || '無')); s.lord = lord; }
    if (changed && cur >= 0 && (s.rank !== cur || s.office !== off)) { notes.push('官職改回' + (off || '白身') + '（' + rankName(cur) + '）'); s.rank = cur; s.office = off; }
    Object.keys(joins).forEach(function (n) {
      var q = s.npcs && s.npcs[n]; if (!q) return;
      if (q.rel === '主從') q.rel = '部屬';
      if (!q.who || q.who === '玩家的主公') q.who = me + '麾下部屬';
      notes.push(n + '改記為你的部屬');
    });
    if (notes.length) {
      log(s, '（面板更正：舊版把來投效你的人當成了你的主公，' + notes.join('；') + '。）');
      addFix(s, '面板修正了先前的錯誤：' + Object.keys(joins).join('、') + '是來投效玩家的部屬，不是玩家的主公；' + notes.join('；') + '，請照現在的主公與官職接著寫');
    }
  }
  function migrate(s) {
    if (!s.time.day) s.time.day = 1;
    if (!s.world) s.world = { fired: [] };
    if (s.log && s.player && !s.fixDemote) fixDemote(s);
    if (s.log && s.player && !s.fixJoin) fixJoin(s);
    /* 舊存檔：出身擅長的項目，天賦上限補 5（新版本業的成長空間比較大）。只補一次，不回收已有的數值 */
    if (s.player && s.player.pot && !s.potFix) { s.potFix = 1; if (s.player.origin && s.player.origin !== 'adv') orgGood(s.player.origin).forEach(function (k) { s.player.pot[k] = Math.min(100, (s.player.pot[k] || 0) + 5); }); }
    if (s.player && XX.TRAIT_OLD && s.player.traitDesc && XX.TRAIT_OLD[s.player.trait] === s.player.traitDesc) s.player.traitDesc = traitDesc(s.player.trait);
    if (!s.world.news) s.world.news = [];
    if (!s.world.broken) s.world.broken = [];
    if (!s.world.warRes) s.world.warRes = {};
    if (typeof s.morale !== 'number') s.morale = 60;
    if (!s.world.uniq) s.world.uniq = {};
    if (!s.pending) s.pending = [];
    if (!s.opt) s.opt = { art: true };
    if (!s.sprog) s.sprog = {};
    if (s.dead === undefined) s.dead = false;
    if (s.tn == null) s.tn = 0;
    ['merit', 'money', 'troops', 'fame', 'virtue', 'rank', 'fails'].forEach(function (k) { if (typeof s[k] !== 'number') s[k] = 0; });
    if (s.office == null) s.office = '';
    if (s.lord == null) s.lord = '';
    /* 錢誤記成物品（例如「五銖錢×3000」）：併回錢，不留在物品欄 */
    if (s.items) s.items = s.items.filter(function (i) {
      var m = coinMult(i.name); if (!m) return true;
      var v = (i.n || 1) * m; s.money += v;
      log(s, '物品欄的' + i.name + '×' + (i.n || 1) + '換算成' + v + '錢。');
      return false;
    });
    (s.items || []).forEach(function (i) { if (i.n > 1 && isUniq(i.name, i.cat)) { log(s, '（' + i.name + '重複入帳，已收回成 1 個）'); i.n = 1; } });
    return s;
  }

  /* ---------- 創角 ---------- */
  function rollStats(origin) {
    var o = XX.ORIGINS.filter(function (x) { return x.id === origin; })[0] || XX.ORIGINS[0], st = {}, pot = {};
    STATS().forEach(function (k) {
      var a = XX.ROLL.lo + Math.floor(rnd() * (XX.ROLL.hi - XX.ROLL.lo + 1));
      var b = XX.ROLL.lo + Math.floor(rnd() * (XX.ROLL.hi - XX.ROLL.lo + 1));
      var v = Math.round((a + b) / 2) + (o.bias[k] || 0) + Math.floor(rnd() * 7) - 3;
      st[k] = clamp(v, 15, 85);
      pot[k] = clamp(st[k] + potAdd(o.id, k) - 8 + Math.floor(rnd() * 11), st[k], 100);
    });
    return { stats: st, pot: pot };
  }
  /* 出身決定五維的起點與成長空間：本業（加成 6 以上）上限多 25，沾邊的 20，其他 15 */
  function orgBias(id, k) { var o = XX.ORIGINS.filter(function (x) { return x.id === id; })[0]; return (o && o.bias[k]) || 0; }
  function potAdd(id, k) { var b = orgBias(id, k); return b >= 6 ? 25 : b > 0 ? 20 : 15; }
  function advStats(id, sp) {
    var st = {}, pot = {};
    STATS().forEach(function (k) { st[k] = XX.ADV.STAT_BASE + orgBias(id, k) + XX.ADV.STAT_STEP * ((sp && sp[k]) | 0); pot[k] = Math.min(100, st[k] + potAdd(id, k)); });
    return { stats: st, pot: pot };
  }
  function orgGood(id) { return STATS().filter(function (k) { return orgBias(id, k) >= 6; }); }
  function baseState(c, conv) {
    return {
      ver: 1, conv: conv || '', created: Date.now(),
      player: {
        name: c.name, gender: c.gender, origin: c.origin || 'adv', ident: '', avatar: c.avatar || '',
        look: c.look || '', outfit: c.outfit || '', stats: c.stats, pot: c.pot,
        trait: c.trait || '無', traitDesc: ''
      },
      rank: 0, office: '', lord: '', merit: 0, fails: 0, money: 0, troops: 0, fame: 0, virtue: 0,
      life: { age: 18 }, hurt: '無',
      time: { year: XX.START.year, month: XX.START.month, day: 1, shi: XX.START.shi },
      place: '', arts: [], items: [], npcs: {}, quests: [], lore: [], log: [], sprog: {},
      world: { fired: [], broken: [], news: [], uniq: {} }, pending: [], dead: false, potFix: 1, opt: { art: true }
    };
  }
  function traitDesc(name) { var t = XX.TRAITS.filter(function (x) { return x.name === name; })[0]; return t ? t.desc : ''; }
  function artRec(x) { return { name: x[0], kind: x[1] || '學問', lv: x[3] || 0, prog: 0, desc: x[2] || '', from: '出身' }; }
  function itemRec(it) { return { name: it[0], cat: it[1], n: 1, desc: it[2], from: '出身', look: it[3] || '' }; }
  function create(c, conv) {
    if (c.adv) return createAdv(c, conv);
    var o = XX.ORIGINS.filter(function (x) { return x.id === c.origin; })[0] || XX.ORIGINS[0];
    var s = baseState(c, conv);
    s.player.origin = o.id; s.player.ident = o.name; s.player.traitDesc = traitDesc(s.player.trait);
    s.life.age = o.age; s.place = o.place; s.money = o.money;
    s.arts = (o.arts || []).map(artRec);
    s.items = (o.items || []).map(itemRec);
    (o.npcs || []).forEach(function (x) {
      var p = npc(s, x[0]); if (!p) return;
      p.who = x[1]; p.age = x[2]; p.ageAt = s.time.year; p.sex = x[3]; p.rel = x[4]; p.favor = x[5]; p.desc = x[6]; p.where = o.place;
    });
    log(s, '以「' + o.name + '」的身分踏入亂世。');
    applyBg(s, c.bg);
    addRels(s, c.rels);
    return s;
  }
  /* ---------- 創角背景（資料在 js/data/bg.js）---------- */
  function clanOf(id) { return (XX.CLANS || []).filter(function (x) { return x.id === id; })[0] || null; }
  /* 家世對起始錢的影響，創角確認畫面也用 */
  function bgMoney(money, clan) { var c = clanOf(clan); return Math.round((money || 0) * (c ? c.money : 1)); }
  /* 傳家物名稱檢查：回傳錯誤訊息或空字串 */
  function heirErr(name) {
    var n = String(name || '').trim();
    if (!n) return '';
    if (WUNIQ.test(n)) return '「' + n + '」是天下唯一之物，不能當傳家物';
    if (XX.HEIR_BAN && XX.HEIR_BAN.test(n)) return '御賜、印綬、詔書這類東西不能當傳家物';
    return '';
  }
  /* 進階創角的起始錢：出身的一半，勢力有下限的照下限（豪族商家家財萬貫），再加點數換的錢 */
  function advMoney(originMoney, fac, mpt) {
    var f = (XX.ADV.F || {})[fac] || {};
    return Math.max(f.minMoney || 0, Math.round((originMoney || 0) / 2)) + (mpt | 0) * XX.ADV.MONEY_PT;
  }
  /* 進階創角可選的開局事件 [{ i 原序號, t 文字 }]：出身已帶著密信，就不再給勢力的送密信事件 */
  function advEvents(origin, fac) {
    var f = (XX.ADV.F || {})[fac], o = XX.ORIGINS.filter(function (x) { return x.id === origin; })[0];
    if (!f) return [];
    var hasLetter = !!(o && (o.items || []).some(function (it) { return /密信/.test(it[0]); }));
    return f.events.map(function (t, i) { return { i: i, t: t }; }).filter(function (x) { return !(hasLetter && /密信/.test(x.t)); });
  }
  /* 目前模型（平台顯示的名字，例如「Claude Sonnet 4.5 凌波」）對到哪一筆推薦；對不到回傳 null */
  function modelRec(cur) {
    cur = String(cur || '').trim(); if (!cur) return null;
    return (XX.MODEL_REC || []).filter(function (r) { return cur.indexOf(r.family) === 0 && cur.indexOf(r.line, r.family.length) > 0; })[0] ||
      (XX.MODEL_REC || []).filter(function (r) { return cur.indexOf(r.family) === 0; })[0] || null;
  }
  /* 開始畫面對目前模型的一句提醒 */
  function modelTip(cur) {
    if (!String(cur || '').trim()) return '還讀不到目前的模型，可以按上面的按鈕自己選。';
    var r = modelRec(cur);
    if (r && r.cheap) return '這是推薦的省點數模型，可以直接開始。';
    if (String(cur).indexOf(XX.MODEL_DEFAULT || '\u0000') === 0) return '這是 LunaTalk 的預設模型，點數偏高；長時間遊玩建議換成下面標「省點數」的模型。';
    if (r) return '這是推薦模型之一（' + r.note + '）。';
    return '這個模型沒有實測過，記帳可能不穩；建議換成下面推薦的模型。';
  }
  /* 出身與勢力相不相符（勢力頁標「建議」用） */
  function facFit(origin, fac) { var f = (XX.FAC_FIT || {})[fac]; return f === '*' || (Array.isArray(f) && f.indexOf(origin) >= 0); }
  /* 不相符時預填的「來歷銜接」 */
  function bridgeHint(origin, fac) {
    var o = XX.ORIGINS.filter(function (x) { return x.id === origin; })[0];
    if (!o || !fac || facFit(origin, fac)) return '';
    if (origin === 'taiping' && ['盧植門下', '皇甫嵩部曲', '郡縣官府', '幽州義勇'].indexOf(fac) >= 0) return '原是鉅鹿的太平道信徒，奉方中之命混進' + fac + '，表面替官家做事';
    return '原是' + o.place + '的' + o.name + '，後來' + ((XX.FAC_VERB || {})[fac] || '投了' + fac);
  }
  /* 不能選的家世：{ 家世 id: 原因 }。a＝{ o 出身 id, f 勢力, r 地位序號, e 開局事件序號 }；快速創角只給 o */
  function clanBans(a) {
    var out = {};
    (XX.CLAN_BAN || []).forEach(function (b) {
      var c = b[0];
      if (c.o && c.o !== a.o) return;
      if (c.f && c.f !== a.f) return;
      if (c.r != null && c.r !== a.r) return;
      if (c.e != null && c.e !== a.e) return;
      if (!out[b[1]]) out[b[1]] = b[2];
    });
    return out;
  }
  /* b＝{ zi, hao, bio, aim, clan, home, heir:{ name, cat, desc }, bridge }；home 是地圖上的城 id */
  function applyBg(s, b) {
    if (!b) return;
    var p = s.player, cut = function (v, n) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, n); };
    p.zi = cut(b.zi, 4); p.hao = cut(b.hao, 8); p.bio = cut(b.bio, 200); p.aim = cut(b.aim, 20); p.bridge = cut(b.bridge, 60);
    var hc = b.home && cityById(b.home); p.home = hc ? hc.id : '';
    var c = clanOf(b.clan);
    if (c) {
      p.clan = c.id;
      s.money = bgMoney(s.money, c.id); s.fame += c.fame; s.virtue += c.virtue;
      if (c.pot) STATS().forEach(function (k) { p.pot[k] = Math.min(100, (p.pot[k] || 0) + c.pot); });
    }
    var h = b.heir || {}, hn = cut(h.name, 10).replace(/[【】「」]/g, '');
    if (hn && !heirErr(hn) && !findItem(s, hn)) {
      s.items.push({ name: hn, cat: (XX.HEIR_CATS || []).indexOf(h.cat) >= 0 ? h.cat : '雜物', n: 1, desc: cut(h.desc, 30) || '家傳之物', from: '傳家', look: '' });
    }
    if (p.zi) log(s, '字' + p.zi + '。');
    if (c && c.id !== 'ping') log(s, '出身' + c.name + '。');
  }
  /* 開局親友：[{ name, tie, note, age }]，依 XX.TIES 給初始好感與關係 */
  function addRels(s, rels) {
    (rels || []).forEach(function (r) {
      var t = XX.TIES[r.tie]; if (!r.name || !t || s.npcs[r.name]) return;
      var p = npc(s, r.name); if (!p) return;
      p.tie = r.tie; p.favor = t[0]; p.rel = t[1]; p.who = '玩家的' + r.tie; p.desc = r.note || ''; p.where = s.place || '';
      if (r.age) { p.age = r.age; p.ageAt = s.time.year; }
    });
  }
  /* 進階創角：c.adv＝{ ident, idName, fac, rank, office, lord, mentor:{name,who,age,stat}, enemy, debt, hurt, ill, event, age, money, place, items, arts } */
  function createAdv(c, conv) {
    var a = c.adv, s = baseState(c, conv);
    s.player.ident = a.title || a.idName || ''; s.player.faction = a.fac || ''; s.player.traitDesc = traitDesc(s.player.trait);
    s.life.age = a.age || 20; s.place = a.place || ''; s.money = a.money || 0;
    s.rank = a.rank | 0; s.office = a.office || ''; s.lord = a.lord || '';
    s.hurt = a.hurt ? '重傷' : '無';
    if (a.ill) s.illness = true;
    s.arts = (a.arts || []).map(artRec);
    s.items = (a.items || []).map(itemRec);
    log(s, '以「' + s.player.ident + '」的身分踏入亂世。');
    applyBg(s, c.bg);
    if (a.mentor) {
      var p = npc(s, a.mentor.name);
      if (p) { p.who = a.mentor.who; p.rel = '師徒'; p.favor = 30; p.where = s.place; if (a.mentor.age) { p.age = a.mentor.age; p.ageAt = s.time.year; } }
    }
    if (a.lord && !s.npcs[a.lord]) { var q = npc(s, a.lord); if (q) { q.who = '玩家的主公'; q.rel = '主從'; q.favor = 20; } }
    addRels(s, c.rels);
    if (a.enemy) s.quests.push({ name: '仇家：' + a.enemy, stage: '追殺中', note: a.enemy + '正在找你，遲早會找上門', done: false });
    if (a.debt) s.quests.push({ name: '欠債：' + a.debt, stage: '未還', note: '欠' + a.debt + '一筆債，債主會上門', done: false });
    if (a.ill) log(s, '身有舊疾，五十歲前就要擔心壽數。');
    if (a.hurt) log(s, '開局身負重傷。');
    return s;
  }

  /* ---------- 死亡與老化 ---------- */
  function die(s, why) {
    if (s.dead) return;
    s.dead = { why: why, at: timeLabel(s), rank: rankLabel(s), age: s.life.age };
    s.hurt = '死亡';
    log(s, '身死：' + why);
  }
  /* 每過一年：年齡＋1；五十歲後武力衰退；自然老死的機率逐年升高（舊疾提早十年） */
  function deathP(s) {
    var a = s.life.age + (s.illness ? 10 : 0);
    if (a <= 50) return 0;
    return (a - 50) * 0.004 + (a > 65 ? (a - 65) * 0.01 : 0);
  }
  function ageYear(s) {
    s.life.age++;
    var st = s.player.stats, a = s.life.age;
    if (a > 50) { var d = a > 60 ? 2 : 1, old = st['武力']; st['武力'] = Math.max(10, st['武力'] - d); if (st['武力'] < old) log(s, '年過五十，武力衰退（' + old + '→' + st['武力'] + '）。'); }
    if (rnd() < deathP(s)) die(s, '壽終於' + (s.place || '家中') + '，享年' + a + '歲');
  }

  /* ---------- 時間 ---------- */
  function fireTimeline(s, fromAbs, toAbs) {
    var out = [];
    XX.TIMELINE.forEach(function (e) {
      var a = e.y * 12 + e.m;
      if (s.world.fired.indexOf(e.id) < 0 && a > fromAbs && a <= toAbs) {
        s.world.fired.push(e.id);
        var br = isBroken(s, e), wr = br && s.world.warRes && s.world.warRes[e.id];
        /* 先前已有大事不照演義發生：之後照常觸發的事件，文字可能建立在舊結果上（如黃巾敗了才「黃巾既平」），提醒 AI 以當下局勢為準 */
        var prior = br ? [] : XX.TIMELINE.filter(function (p) { return p.y * 12 + p.m < a && s.world.fired.indexOf(p.id) >= 0 && isBroken(s, p); }).map(function (p) { return p.name; });
        var x = { id: e.id, y: e.y, m: e.m, name: e.name, where: e.where, text: e.text, broken: br, res: wr || '', prior: prior.slice(-2) };
        out.push(x);
        var line = dateLabel(e.y, e.m) + ' ' + e.name + '（' + e.where + '）：' + (br ? '前提「' + e.pre + '」已破，這件事沒有照演義發生' + (wr ? '（玩家參戰，' + wr + '）' : '') + '，請依當下局勢推演它的後續。' :
          e.text + (prior.length ? '（先前「' + prior.slice(-2).join('」「') + '」沒有照演義發生，這件事若與那個結果衝突，以當下局勢為準改寫細節）' : ''));
        s.world.news.push(line);
        log(s, '天下大勢：' + e.name + (br ? '（前提已破）' : '') + '（' + e.where + '）');
      }
    });
    if (s.world.news.length > 12) s.world.news = s.world.news.slice(-12);
    return out;
  }
  /* 推進時間；回傳期間觸發的年表事件 */
  function advance(s, unit, n) {
    var t = s.time, before = t.year * 12 + t.month, y0 = t.year;
    if (unit === 'shi') {
      var i = XX.SHICHEN.indexOf(t.shi) + n;
      t.day += Math.floor(i / 12); t.shi = XX.SHICHEN[((i % 12) + 12) % 12];
    } else if (unit === 'day') t.day += n;
    else if (unit === 'month') t.month += n;
    while (t.day > 30) { t.day -= 30; t.month++; }
    while (t.month > 12) { t.month -= 12; t.year++; }
    var fired = fireTimeline(s, before, t.year * 12 + t.month);
    /* 士氣每月往 60 回一點點 */
    var mb = traitFx(s).drill || 60;
    for (var k = before; k < t.year * 12 + t.month; k++) { var mo = typeof s.morale === 'number' ? s.morale : 60; s.morale = mo > mb ? Math.max(mb, mo - 3) : Math.min(mb, mo + 3); }
    /* 傷勢隨時間自然好轉：每三個月降一級（醫術兩個月）；隱居靜養另外算，比較快 */
    if (!s.noSal && !s.dead && s.hurt && s.hurt !== '無') {
      s.hurtMo = (s.hurtMo || 0) + (t.year * 12 + t.month - before);
      var hstep = traitFx(s).heal ? 2 : 3, h0 = s.hurt;
      while (s.hurtMo >= hstep && s.hurt !== '無') { healSteps(s, 1); s.hurtMo -= hstep; }
      if (s.hurt === '無') s.hurtMo = 0;
      if (s.hurt !== h0) { log(s, '傷勢好轉：' + h0 + '→' + s.hurt + '。'); addFix(s, '玩家的傷勢隨時間好轉為「' + s.hurt + '」，照面板寫'); }
    } else if (s.hurt === '無') s.hurtMo = 0;
    for (var y = y0; y < t.year && !s.dead; y++) ageYear(s);
    var mos = t.year * 12 + t.month - before, sal = Math.round(((XX.SALARY || [])[s.rank] || 0) * (traitFx(s).sal || 1));
    if (mos > 0 && sal && s.office && !s.dead && !s.noSal && !s.noPay && !XX.NOSAL.test(s.office)) { s.money += sal * mos; log(s, '俸祿+' + sal * mos + '錢（' + s.office + '，' + mos + '個月）。'); }
    /* 軍餉：每月扣；發不出來就掉士氣、逃兵 */
    var paid = 0, desert = 0;
    for (var q = 0; q < mos && !s.dead && s.troops > 0; q++) {
      var pay = troopPay(s);
      if (s.money >= pay) { s.money -= pay; paid += pay; }
      else { paid += s.money; s.money = 0; var dz = Math.max(1, Math.round(s.troops * 0.05)); s.troops -= dz; desert += dz; s.morale = clamp(morale(s) - 8, 10, 100); }
    }
    if (paid || desert) log(s, '軍餉-' + paid + '錢' + (desert ? '，發不出餉，逃了' + desert + '人，剩' + s.troops + '，士氣跌到' + morale(s) : '') + '。');
    if (desert) addFix(s, '玩家的軍餉發不出來，部下逃了' + desert + '人、剩' + s.troops + '人，士氣低落；請在劇情裡交代，錢的數字照面板');
    return fired;
  }
  /* 手動校正時間：只能往後調；期間的天下大事照常發生，傷勢照常好轉、照常變老，軍餉照扣，但不發俸祿、不算研習成長（免得拿來刷） */
  function fixTime(s, unit, n) {
    n = Math.floor(Number(n) || 0);
    var max = { shi: 11, day: 29, month: 12 }[unit];
    if (!max || n < 1) return null;
    n = Math.min(n, max);
    var from = timeLabel(s), f;
    s.noPay = 1;
    try { f = advance(s, unit, n); } finally { delete s.noPay; }
    log(s, '（手動修正）時間：' + from + '→' + timeLabel(s) + '。');
    addFix(s, '玩家手動把時間往後校正為' + timeLabel(s) + (f.length ? '，期間發生了：' + f.map(function (x) { return x.name; }).join('、') : '') + '；時空列照面板的時間寫，劇情從這個時間接著寫');
    return f;
  }
  /* 每月軍餉（自己要出的部分）：沒有官職養私兵，每兵 15 錢；有官職大部分由公家出，自己貼 15×√兵數 */
  function troopPay(s) {
    var n = s.troops | 0; if (n < 1) return 0;
    var base = s.office && s.rank > 0 ? XX.PAY_PRIV * Math.sqrt(n) : XX.PAY_PRIV * n;
    return Math.round(base * (traitFx(s).farm || 1));
  }
  function parseTime(str) {
    var m = String(str || '').match(/(\d+)\s*(個)?\s*(時辰|日|天|月|年)/);
    if (!m) return null;
    var n = Math.max(1, parseInt(m[1], 10)), u = m[3];
    if (u === '時辰') return ['shi', Math.min(n, 24)];
    if (u === '日' || u === '天') return ['day', Math.min(n, 360)];
    if (u === '月') return ['month', Math.min(n, 12)];
    return ['month', 12]; /* 超過一年要走隱居 */
  }

  /* ---------- 物品、人物 ---------- */
  var UNIQ = /(令牌|印綬|印信|印鑑|官印|兵符|虎符|腰牌|信物|身分|鑰匙|地圖|書信|密信|遺書|名帖|請帖|契約|借據|地契|詔|鎧|甲|冠|袍)/;
  function isUniq(name, cat) { return cat === '兵器' || cat === '坐騎' || UNIQ.test(String(name || '')); }
  /* 天下唯一之物：名器名馬、玉璽、奇書。AI 標 uniq:true 也算 */
  var WUNIQ = /(赤兔|的盧|絕影|爪黃飛電|青釭|倚天劍|方天畫戟|青龍偃月|丈八蛇矛|傳國玉璽|玉璽|孟德新書|太平要術|青囊書|遁甲天書)/;
  function isWorldUniq(e) { return e.uniq === true || e.uniq === 'true' || WUNIQ.test(String(e.name || '')); }
  var UQ_ST = { hold: '在玩家身上', used: '已毀去，世上不復存在', gave: '交給', lost: '遺失，下落不明' };
  function uniqMove(s, it, how, to) {
    if (!it || !it.uq) return;
    s.world.uniq[it.name] = { st: how, to: to ? String(to).slice(0, 20) : '', t: stamp(s) };
    log(s, '天下唯一之物「' + it.name + '」' + (how === 'gave' ? '交給' + (to || '他人') : UQ_ST[how]) + '。');
  }
  function addItem(s, e) {
    var name = String(e.name || '').trim(); if (!name) return null;
    var cat = XX.ITEM_CATS.indexOf(e.cat) >= 0 ? e.cat : '雜物';
    var n = Math.max(1, Math.min(10, parseInt(e.n, 10) || 1));
    var it = s.items.filter(function (x) { return x.name === name; })[0];
    var wu = isWorldUniq(e) || (it && it.uq);
    if (wu) {
      var rec = s.world.uniq[name];
      if (it || (rec && rec.st === 'hold')) { log(s, '（天下唯一的' + name + '已在身上，不會有第二份）'); return null; }
      if (rec && rec.st === 'used') { log(s, '（天下唯一的' + name + '已經毀去，不入帳）'); return null; }
      s.world.uniq[name] = { st: 'hold', to: '', t: stamp(s) };
      s.items.push({ name: name, cat: cat, n: 1, uq: true, desc: e.desc || '', from: e.from || '', look: e.look ? String(e.look).slice(0, 200) : '' });
      log(s, '得到天下唯一之物「' + name + '」' + (e.from ? '（' + e.from + '）' : '') + '。');
      return name;
    }
    if (it && isUniq(name, it.cat)) { log(s, '（已有' + name + '，不重複入帳）'); return null; }
    if (!it && isUniq(name, cat)) n = 1;
    if (it) { it.n += n; if (e.desc && !it.desc) it.desc = e.desc; }
    else s.items.push({ name: name, cat: cat, n: n, desc: e.desc || '', from: e.from || '', look: e.look ? String(e.look).slice(0, 200) : '' });
    log(s, '得到' + name + (n > 1 ? '×' + n : '') + (e.from ? '（' + e.from + '）' : '') + '。');
    return name;
  }
  function addArt(s, e) {
    var name = String(e.name || '').replace(/[《》]/g, '').trim(); if (!name) return null;
    if (s.arts.some(function (a) { return a.name === name; })) return null;
    var kind = XX.ART_KINDS.indexOf(e.kind) >= 0 ? e.kind : '學問';
    s.arts.push({ name: name, kind: kind, lv: 0, prog: 0, desc: String(e.desc || '').slice(0, 80), from: e.from || '' });
    log(s, '學到' + kind + '「' + name + '」。');
    return name;
  }
  function npc(s, name) {
    name = String(name || '').trim(); if (!name || name === s.player.name) return null;
    if (!s.npcs[name]) name = akaOf(s, name) || name;
    if (!s.npcs[name]) { s.npcs[name] = { who: '', where: '', favor: 0, rel: '陌生', avatar: '', desc: '', met: stamp(s) }; log(s, '結識' + name + '。'); }
    var p = s.npcs[name]; p.seen = s.tn || 0; delete p.extra;
    return p;
  }
  function akaOf(s, name) {
    var ks = Object.keys(s.npcs || {});
    for (var i = 0; i < ks.length; i++) if ((s.npcs[ks[i]].aka || []).indexOf(name) >= 0) return ks[i];
    return '';
  }
  function blank(v) { return v === undefined || v === null || v === '' || v === '待補'; }
  function renameNpc(s, from, to) {
    from = String(from || '').trim(); to = String(to || '').replace(/[\s【】「」]/g, '').slice(0, 12);
    if (!from || !to || from === to || to === s.player.name) return '';
    var a = s.npcs[from]; if (!a) return '';
    var b = s.npcs[to], how = b ? 'merge' : 'rename';
    if (!b) s.npcs[to] = a;
    else {
      Object.keys(a).forEach(function (k) { if (k !== 'aka' && blank(b[k]) && !blank(a[k])) b[k] = a[k]; });
      b.favor = Math.max(a.favor | 0, b.favor | 0);
      if ((!b.rel || b.rel === '陌生') && a.rel) b.rel = a.rel;
      if (a.met) b.met = a.met;
      b.upd = Math.max(a.upd || 0, b.upd || 0); b.seen = Math.max(a.seen || 0, b.seen || 0);
      if (b.gone && !a.gone) delete b.gone;
    }
    var p = s.npcs[to], aka = (p.aka || []).concat(b ? (a.aka || []) : [], [from]);
    p.aka = aka.filter(function (x, i) { return x && x !== to && aka.indexOf(x) === i; }).slice(-6);
    delete s.npcs[from];
    (s.items || []).forEach(function (it) { if (it.from === from) it.from = to; });
    Object.keys(s.world.uniq || {}).forEach(function (k) { if (s.world.uniq[k].to === from) s.world.uniq[k].to = to; });
    if (s.lord === from) s.lord = to;
    log(s, how === 'merge' ? '「' + from + '」就是' + to + '，兩筆人物資料已合併。' : from + '改稱' + to + '。');
    return how;
  }
  var EXTRA_TURNS = 10;
  function isExtra(s, name) {
    var v = s.npcs[name]; if (!v || v.gone) return false;
    if (v.extra) return true;
    return (!v.rel || v.rel === '陌生') && !(v.favor | 0) && (s.tn || 0) - (v.seen || 0) >= EXTRA_TURNS;
  }
  function findItem(s, name) {
    name = String(name || '');
    var it = s.items.filter(function (i) { return i.name === name; })[0];
    if (it) return it;
    var k = name.replace(/[《》「」\s]/g, '').replace(/^[一二三兩幾數]?[匹把張封卷本個件塊]/, '');
    if (k.length < 2) return null;
    var hit = s.items.filter(function (i) { var n = i.name.replace(/[《》\s]/g, ''); return n === k || n.indexOf(k) >= 0 || k.indexOf(n) >= 0; });
    return hit.length === 1 ? hit[0] : null;
  }
  function addFix(s, t) { s.fix = (s.fix ? s.fix + '；' : '') + t; }

  /* ---------- 事件套用 ---------- */
  function coinEvents(events) {
    return (events || []).map(function (e) {
      if (!e || (e.type !== 'item' && e.type !== 'use')) return e;
      var m = coinMult(e.name); if (!m) return e;
      var v = Math.max(1, Math.round(+e.n || 1)) * m;
      return { type: 'money', n: e.type === 'item' ? v : -v, why: (e.why || e.from || e.name) + '（' + e.name + '換算成錢）' };
    });
  }
  function meritCap(s) { return Math.max(10, Math.round(needMerit(s) * 0.3) || 60); }
  function gainExp(s, stat) {
    var st = s.player.stats, pot = s.player.pot || {};
    if (!(stat in st)) return 0;
    var cap = Math.max(pot[stat] || st[stat], st[stat]);
    if (st[stat] >= cap || st[stat] >= 100) return 0;
    /* 實戰不是每次都有長進：離上限越近、數值越高越難（60 以上六成、75 以上三成五），高處主要靠研習與名師 */
    var ch = clamp((cap - st[stat]) / 20, 0.1, 1) * (st[stat] < 60 ? 1 : st[stat] < 75 ? 0.6 : 0.35);
    if (rnd() >= ch) return 0;
    st[stat] += 1;
    return 1;
  }
  function apply(s, events) {
    migrate(s);
    events = coinEvents(events);
    if (events && events.length) s.tn = (s.tn || 0) + 1;
    var notes = [], skipped = 0;
    var spend = 0, gain = 0, broke = false, capT = cashCap(s), left = capT, asked = 0;
    var mcap = meritCap(s), mleft = mcap, masked = 0, expN = 0, fleft = 10;
    (events || []).forEach(function (e) { if (e && e.type === 'money') { var v = Math.round(+e.n || 0); if (v < 0) spend -= v; else gain += v; } });
    gain = Math.min(gain, capT);
    if (spend && s.money + gain < spend) {
      broke = true;
      notes.push('錢不夠，交易不成立');
      log(s, '錢不夠（身上' + (s.money + gain) + '，要付' + spend + '），交易沒有成立。');
      addFix(s, '上回合要付' + spend + '錢，但玩家只有' + (s.money + gain) + '，交易沒有成立，花費、買到的東西與用掉的物品都沒有入帳；這回合先把劇情接回來，例如對方發現錢不夠、把東西收回，再繼續');
    }
    var useSet = {}, later = [];
    (events || []).forEach(function (e) { if (e && e.type === 'use') { var f = findItem(s, e.name); if (f) useSet[f.name] = 1; } });
    (events || []).forEach(function (e) { step(e, false); });
    later.forEach(function (e) { step(e, true); });
    if (asked > capT) {
      notes.push('錢的收入超過上限，只入帳' + capT);
      log(s, '錢的收入' + asked + '超過每回合上限' + capT + '，只入帳' + capT + '。');
      addFix(s, '上回合寫了得到' + asked + '錢，超過這個官階每回合上限' + capT + '，面板只入帳' + capT + '；這回合在劇情裡把金額改回面板的數字，不要之後補發');
    }
    if (masked > mcap) {
      log(s, '功績' + masked + '超過每回合上限' + mcap + '，只記' + mcap + '。');
      addFix(s, '上回合的功績' + masked + '超過這個官階每回合上限' + mcap + '，面板只記' + mcap);
    }
    function step(e, deferred) {
      if (!e || !e.type || s.dead) return;
      switch (e.type) {
        case 'go':
          if (e.place) { s.place = String(e.place).slice(0, 30); notes.push('📍' + s.place); }
          break;
        case 'time':
          var tp = parseTime(e.add); if (tp) advance(s, tp[0], tp[1]);
          break;
        case 'money':
          var n = Math.round(+e.n || 0);
          if (n > 0) { asked += n; n = Math.min(n, left); left -= n; }
          else if (broke) break;
          if (n < 0 && s.money + n < 0) n = -s.money;
          s.money += n; if (n) { notes.push('錢' + (n > 0 ? '+' : '') + n); log(s, '錢' + (n > 0 ? '+' : '') + n + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'merit':
          var mv = Math.round(clamp(e.n, -60, 1000));
          if (mv > 0) { masked += mv; mv = Math.min(mv, mleft); mleft -= mv; }
          s.merit = Math.max(0, s.merit + mv);
          if (mv) { notes.push('功績' + (mv > 0 ? '+' : '') + mv); log(s, '功績' + (mv > 0 ? '+' : '') + mv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'exp':
          if (expN >= XX.EXP_TURN_MAX) break;
          var g = gainExp(s, String(e.stat || ''));
          if (g) { expN++; notes.push(e.stat + '+' + g); log(s, e.stat + '+' + g + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'hurt':
          var lv = String(e.lv || '');
          if (lv === '死亡' || (s.hurt === '瀕死' && (lv === '重傷' || lv === '瀕死'))) die(s, e.why || '傷重不治');
          else if (HURT.indexOf(lv) >= 0) { s.hurt = lv; notes.push('傷勢：' + lv); log(s, '傷勢：' + lv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'item':
          if (broke) break;
          var inm = String(e.name || '').trim();
          if (!deferred && useSet[inm] && s.items.some(function (x) { return x.name === inm; })) { later.push(e); break; }
          if (isWorldUniq(e) && s.world.uniq[inm] && s.world.uniq[inm].st !== 'gave' && s.world.uniq[inm].st !== 'lost') { log(s, '（天下唯一的' + inm + '不會有第二份，不入帳）'); break; }
          if ((e.cat === '兵器' || e.cat === '坐騎') && s.items.some(function (x) { return x.name === inm; })) { log(s, '（已有' + inm + '，不重複入帳）'); break; }
          if (e.cat === '兵器' || e.cat === '坐騎' || isWorldUniq(e)) s.pending.push({ kind: 'item', e: e });
          else { var nm = addItem(s, e); if (nm) notes.push('得到' + nm); }
          break;
        case 'use':
          if (broke) { log(s, '（交易沒有成立，' + e.name + '沒有扣掉）'); break; }
          var it = findItem(s, e.name);
          if (!it) { log(s, '（帳上沒有' + e.name + '，略過）'); break; }
          var u = Math.max(1, parseInt(e.n, 10) || 1); it.n -= u;
          if (it.n <= 0) { s.items.splice(s.items.indexOf(it), 1); uniqMove(s, it, e.to ? 'gave' : (e.lost ? 'lost' : 'used'), e.to); }
          notes.push('用掉' + e.name); log(s, '用掉' + e.name + (u > 1 ? '×' + u : '') + '。');
          break;
        case 'art':
          var an = String(e.name || '').replace(/[《》]/g, '').trim();
          if (an && !s.arts.some(function (a) { return a.name === an; }) && !s.pending.some(function (p) { return p.kind === 'art' && p.e.name === an; })) { e.name = an; s.pending.push({ kind: 'art', e: e }); }
          break;
        case 'npc':
          if (e.was && e.name && String(e.was).trim() !== String(e.name).trim()) {
            var rw = renameNpc(s, e.was, e.name); if (rw) notes.push(String(e.was).trim() + '→' + String(e.name).trim());
          }
          var p = npc(s, e.name); if (!p) break;
          ['who', 'where', 'desc'].forEach(function (k) { if (e[k]) p[k] = String(e[k]).slice(0, 60); });
          if (e.plan) p.plan = String(e.plan).slice(0, 80);
          if (e.gone) { p.gone = String(e.gone).slice(0, 20); if (s.lord === e.name) log(s, '主公' + e.name + '：' + p.gone + '。'); }
          var ag = parseInt(e.age, 10); if (ag > 0 && ag < 120) { p.age = ag; p.ageAt = s.time.year; }
          s.seq = (s.seq || 0) + 1; p.upd = s.seq;
          if (e.look) p.look = String(e.look).slice(0, 240);
          if (e.sex === '男' || e.sex === '女') p.sex = e.sex;
          break;
        case 'me':
          if (e.look) s.player.look_en = String(e.look).slice(0, 240);
          if (e.zh) { s.player.look = String(e.zh).slice(0, 80); s.player.outfit = ''; notes.push('外表更新'); }
          break;
        case 'trait':
          var tn = String(e.name || '').replace(/[\s【】「」《》]/g, '').slice(0, 8);
          if (!tn || tn === s.player.trait) break;
          var old = s.player.trait;
          s.player.trait = tn; s.player.traitDesc = String(e.desc || traitDesc(tn) || '').slice(0, 60);
          notes.push('特技：' + tn);
          log(s, (old && old !== '無' ? '特技由' + old + '轉為' : '習得特技：') + tn + (e.why ? '（' + String(e.why).slice(0, 30) + '）' : '') + '。');
          break;
        case 'favor':
          var q = npc(s, e.name); if (!q) break;
          if (q.favorAsk && e.init != null && isFinite(e.init)) { q.favor = clamp(Math.round(e.init), -60, 60); delete q.favorAsk; notes.push(e.name + '好感' + q.favor); break; }
          var f = Math.round(clamp(e.n, -10, 10)); q.favor = clamp(q.favor + f, -100, 100);
          if (f) notes.push(e.name + '好感' + (f > 0 ? '+' : '') + f);
          break;
        case 'rel':
          var r2 = npc(s, e.name); if (!r2 || !XX.REL[e.rel]) break;
          if (r2.rel !== e.rel) { r2.rel = e.rel; notes.push(e.name + '：' + e.rel); log(s, '與' + e.name + '的關係變為「' + e.rel + '」。'); }
          break;
        case 'foe':
          /* 劇情寫到兩軍對峙時 AI 送來的敵情；【出征】照這份敵情開打，玩家不能自己改小 */
          var fq = { '烏合': 0, '烏合之眾': 0, '普通': 1, '尋常': 1, '尋常敵軍': 1, '精銳': 2, '精兵': 2, '名將': 3, '名將之師': 3 }[String(e.q || '').trim()];
          var fn = Math.round(+e.n || 0);
          if (fn > 0) { s.foe = { name: String(e.name || '敵軍').slice(0, 16), lead: String(e.lead || '').trim().replace(/^(無|没有|沒有|未知|不明|不詳|無名氏?|無主將|[-—]+)$/, '').slice(0, 16), n: fn, q: fq == null ? 1 : fq, at: absNow(s) }; var fa = Math.round(+e.all || 0); if (fa > fn) s.foe.all = fa; if (isLight({ name: s.foe.name, light: /輕騎|哨騎|斥候|[游遊]騎/.test(String(e.k || '')) })) s.foe.light = 1; log(s, '敵情：' + s.foe.name + '約' + fn + '人' + (s.foe.lead ? '（' + s.foe.lead + '）' : '') + '。'); }
          break;
        case 'morale':
          var mv = Math.round(clamp(+e.n || 0, -15, 15));
          if (mv && s.troops > 0) { s.morale = clamp(morale(s) + mv, 10, 100); notes.push('士氣' + (mv > 0 ? '+' : '') + mv); log(s, '士氣' + (mv > 0 ? '+' : '') + mv + (e.why ? '（' + e.why + '）' : '') + '，現在' + s.morale + '。'); }
          break;
        case 'fame':
          /* 名望一回合最多 +10（AI 常一回合送好幾筆） */
          var fv = Math.round(clamp(e.n, -20, 20)); if (fv > 0) { fv = Math.min(fv, fleft); fleft -= fv; } s.fame = Math.max(0, s.fame + fv);
          if (fv) { notes.push('名望' + (fv > 0 ? '+' : '') + fv); log(s, '名望' + (fv > 0 ? '+' : '') + fv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'virtue':
          var vv = Math.round(clamp(e.n, -10, 10));
          if (vv > 0 && traitFx(s).virtue) vv += traitFx(s).virtue;
          s.virtue = clamp(s.virtue + vv, -100, 100);
          if (vv) { notes.push('德望' + (vv > 0 ? '+' : '') + vv); log(s, '德望' + (vv > 0 ? '+' : '') + vv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'troops':
          var tv = Math.round(+e.n || 0); if (!tv) break;
          /* 增減都跳卡給玩家確認：AI 常把面板上的現有兵力當成「剩下的人」再送一筆負數，直接扣會越扣越少 */
          if (tv < 0 && !s.troops) break;
          s.pending.push({ kind: 'troops', e: { n: tv, why: String(e.why || '').slice(0, 40) } });
          break;
        case 'offer':
          if (!e.post && e.kind !== '投效') break;
          /* AI 偶爾把玩家自己當成授官的人（升遷成功後又送一筆 offer），接受了主公就變成自己 */
          if (e.from && s.player.name && String(e.from).indexOf(s.player.name) >= 0) { log(s, '（略過一筆來自玩家自己的' + (e.kind || '授官') + '）'); break; }
          /* 「投效」一律當成對方來投靠玩家（AI 寫 from＝來投的人）；來投、歸順、投奔等寫法也併成投效 */
          if (/^(來投|投奔|投靠|歸順|歸附|來歸)$/.test(String(e.kind || ''))) e.kind = '投效';
          s.pending.push({ kind: 'offer', e: { from: String(e.from || '').slice(0, 20), kind: String(e.kind || '授官'), post: String(e.post || '').slice(0, 20), note: String(e.note || '').slice(0, 80) } });
          break;
        case 'duel':
          if (!e.name || s.dead) break;
          var dn = String(e.name).slice(0, 12);
          s.pending = s.pending.filter(function (x) { return x.kind !== 'duel'; });
          s.pending.push({ kind: 'duel', e: { name: dn, wu: duelWu(dn, e.wu), n: clamp(e.n | 0, 1, 6), why: String(e.why || '').slice(0, 40) } });
          break;
        case 'quest':
          if (!e.name) break;
          var qq = s.quests.filter(function (x) { return x.name === e.name; })[0];
          if (!qq) { qq = { name: String(e.name).slice(0, 30), stage: '', note: '', done: false }; s.quests.push(qq); log(s, '新任務：' + qq.name); }
          if (e.stage) qq.stage = String(e.stage).slice(0, 30);
          if (e.note) qq.note = String(e.note).slice(0, 120);
          if (e.done && !qq.done) { qq.done = true; log(s, '完成任務：' + qq.name); notes.push('完成：' + qq.name); }
          break;
        case 'lore':
          if (!e.name) break;
          var lo = s.lore.filter(function (x) { return x.name === e.name; })[0];
          if (lo) { if (e.text) lo.text = String(e.text).slice(0, 200); }
          else { lo = { name: String(e.name).slice(0, 30), text: String(e.text || '').slice(0, 200) }; s.lore.push(lo); }
          lo.upd = Date.now(); lo.seen = false;
          notes.push('見聞：' + lo.name);
          if (/前提已破/.test(e.name + (e.text || ''))) {
            var key = String(e.name).replace(/前提已破|[：:，,。\s]/g, '');
            XX.TIMELINE.forEach(function (t) {
              if (s.world.fired.indexOf(t.id) < 0 && key && (near(t.name, key) || t.name.split('・').some(function (w) { return near(w, key); }))) {
                setBroken(s, t.id, true); log(s, '年表「' + t.name + '」的前提已破，屆時不會照演義發生。');
              }
            });
          }
          break;
        default: skipped++; log(s, '（不認識的事件 ' + e.type + '，略過）');
      }
    }
    var msg = notes.slice(0, 4).join('、');
    if (s.pending.length) msg += (msg ? '；' : '') + '有 ' + s.pending.length + ' 件事待你決定';
    if (s.dead) msg = '身死';
    return { msg: msg, skipped: skipped };
  }

  /* 待決定：item／art 收下或不收；troops 收編或不收；offer 接受或婉拒。回傳要送給 AI 的短訊息（offer 才有） */
  function offerTier(s, e) {
    var t = postTier(e.post);
    if (t < 0 && e.kind === '舉孝廉') t = 2;
    if (t < 0) t = Math.max(s.rank, 1);   /* 認不出的官名：不白升，照現在的階（布衣算第 1 階） */
    return t;
  }
  function resolvePending(s, idx, accept) {
    var p = s.pending[idx]; if (!p) return '';
    s.pending.splice(idx, 1);
    var e = p.e;
    if (p.kind === 'troops' && e.n < 0) {
      if (!accept) { log(s, '兵力沒有減少（' + (e.why || '劇情折損') + '不成立）。'); addFix(s, '兵力仍是' + s.troops + '人，上回合說的折損' + (-e.n) + '人沒有發生，請照這個人數接著寫'); return ''; }
      var had = s.troops, lose = Math.min(-e.n, s.troops); s.troops -= lose;
      /* 折損越重士氣掉越多：折一成約 -4，折半約 -15（上限） */
      var md = had ? Math.min(15, Math.round(lose / had * 30)) : 0;
      if (md) s.morale = clamp(morale(s) - md, 10, 100);
      log(s, '兵力-' + lose + (e.why ? '（' + e.why + '）' : '') + '，剩' + s.troops + (md ? '，士氣-' + md : '') + '。');
      return '';
    }
    if (p.kind === 'troops') {
      if (!accept) { log(s, '沒有收編' + e.n + '兵馬。'); addFix(s, '玩家沒有收編那' + e.n + '名兵馬'); return ''; }
      var cap = troopCap(s), add = Math.max(0, Math.min(e.n, cap - s.troops));
      s.troops += add;
      log(s, '收編兵馬' + add + (e.why ? '（' + e.why + '）' : '') + '，現有' + s.troops + '。');
      if (add < e.n) addFix(s, '玩家的官階只能統領' + cap + '人，多出的' + (e.n - add) + '人沒有收編，請在劇情中交代他們的去處');
      return '';
    }
    if (p.kind === 'sync') return syncResolve(s, e, accept);
    if (p.kind === 'duel') {
      if (!accept) { log(s, '沒有和' + e.name + '交手。'); return '【避戰】我沒有應' + e.name + '的單挑，設法避開。' + SEP + '請寫出後果（對方的反應、旁人怎麼看），不要寫成我贏了。'; }
      return duel(s, e).msg;
    }
    if (p.kind === 'offer' && e.kind === '投效') {
      /* 有人來投靠玩家：收為部屬。不改玩家的官職、官階與主公 */
      var jn = e.from || '來投的人', role = e.post || '部屬';
      if (!accept) {
        log(s, '婉拒了' + jn + '的投效。');
        addFix(s, '玩家婉拒了' + jn + '的投效，' + jn + '沒有成為玩家的部屬，請寫出他的反應與去向');
        return '【婉拒】我婉拒了' + jn + '的投效，沒有收他為' + role + '。';
      }
      var jq = npc(s, jn);
      if (jq) { jq.who = (s.player.name || '玩家') + '麾下' + role; if (jq.rel !== '結義' && jq.rel !== '夫妻') jq.rel = '部屬'; jq.where = s.place || jq.where; }
      log(s, '收' + jn + '為' + role + '。');
      addFix(s, jn + '已投效玩家，成為玩家麾下的' + role + '；玩家的主公與官職都沒有改變');
      return '【收納】我收下' + jn + '的投效，讓他在我麾下擔任' + role + '。';
    }
    if (p.kind === 'offer') {
      var who = e.from || '對方';
      if (!accept) {
        log(s, '婉拒了' + who + '的' + e.kind + (e.post ? '（' + e.post + '）' : '') + '。');
        addFix(s, '玩家婉拒了' + who + '的' + e.kind + (e.post ? '（' + e.post + '）' : '') + '，請寫出對方的反應');
        return '【婉拒】我婉拒了' + who + '的' + e.kind + (e.post ? '，不就任' + e.post : '') + '。';
      }
      var t = offerTier(s, e), low = !!e.post && t < s.rank, keep = s.office, jump = !!e.post && t > s.rank + 1;
      /* 新職比現在低：官階與官職不變，以原職兼領（接受招攬不該被降級） */
      /* 一次高出兩階以上：只升一階，以「試守」任用（漢制先試守一年再真除），之後照常按【升遷】 */
      if (e.post && !low) { s.office = jump ? e.post + '（試守）' : e.post; s.rank = jump ? s.rank + 1 : t; }
      if (e.kind === '招攬' && e.from) {
        if (e.from !== s.player.name) s.lord = e.from; var q = npc(s, e.from); if (q && q.rel !== '結義' && q.rel !== '夫妻') q.rel = '主從';
      } else if (!s.lord && e.from) s.lord = e.from;
      s.fails = 0;
      if (low) {
        log(s, '接受' + who + '的' + e.kind + '，以' + (keep || rankName(s.rank)) + '兼領' + e.post + '，官階不變（' + rankName(s.rank) + '）。');
        return '【應命】我接受了' + who + '的' + e.kind + '，以原來的' + (keep || rankName(s.rank)) + '之職兼領' + e.post + '，官階不變。';
      }
      log(s, '接受' + who + '的' + e.kind + (e.post ? '，出任' + s.office + '（' + rankName(s.rank) + '）' : '') + '。');
      return '【應命】我接受了' + who + '的' + e.kind + (e.post ? '，就任' + s.office + (jump ? '；資歷還不夠真除，官階先照' + rankName(s.rank) + '算' : '') : '') + '。';
    }
    if (!accept) { log(s, '沒有收下' + (e.name || '') + '。'); return ''; }
    if (p.kind === 'item') addItem(s, e); else addArt(s, e);
    return '';
  }

  /* ---------- 研習、隱居、升遷 ---------- */
  function healSteps(s, k) { var i = HURT.indexOf(s.hurt); if (i > 0) s.hurt = HURT[Math.max(0, i - k)]; }
  function canStudy(s) {
    if (s.dead) return '已經死了。';
    if (s.hurt === '瀕死') return '傷勢瀕死，先養傷保命（可以用【隱居】靜養）。';
    return '';
  }
  function teacher(s) {
    return Object.keys(s.npcs || {}).filter(function (n) { var v = s.npcs[n]; return !v.gone && v.rel === '師徒' && near(v.where, s.place); })[0] || '';
  }
  /* 每月研習速度（點數）：基礎 × 師父 × 特技 × 離上限的距離 × 年輕 × 傷勢 */
  function studyRate(s, stat, tutor) {
    var st = s.player.stats[stat], pot = Math.max(s.player.pot[stat] || st, st), fx = traitFx(s);
    var r = XX.STUDY_PER_MONTH * (teacher(s) ? 1.5 : tutor ? 1.3 : 1) * Math.max(fx.study && fx.study[0] === stat ? fx.study[1] : 1, fx.studyAll || 1);
    r *= clamp((pot - st) / 20, 0.1, 1);
    if (s.life.age < 25) r *= 1.2;
    if (s.hurt === '重傷') r *= 0.5;
    if (stat === '武力' && s.life.age > 50) r *= 0.5;
    return st >= pot || st >= 100 ? 0 : r;
  }
  function addStatProg(s, stat, amt) {
    var st = s.player.stats, pot = Math.max(s.player.pot[stat] || st[stat], st[stat]), g = 0;
    s.sprog[stat] = (s.sprog[stat] || 0) + amt;
    while (s.sprog[stat] >= 1 && st[stat] < pot && st[stat] < 100) { st[stat]++; s.sprog[stat] -= 1; g++; }
    if (st[stat] >= pot) s.sprog[stat] = 0;
    return g;
  }
  function artNeed(a) { return (a.lv + 1) * 3; }
  function addArtProg(s, a, months) {
    var ups = 0, fx = traitFx(s);
    a.prog = (a.prog || 0) + months * XX.ART_PER_MONTH * (teacher(s) ? 1.5 : 1) * (fx.art || 1) * (s.hurt === '重傷' ? 0.5 : 1);
    while (a.lv < XX.ART_LV.length - 1 && a.prog >= artNeed(a)) { a.prog -= artNeed(a); a.lv++; ups++; }
    if (a.lv >= XX.ART_LV.length - 1) a.prog = 0;
    return ups;
  }
  /* 研習 target：五維之一，或一門技藝的名字；months 1–12，或 'xun'（一旬＝10 日，算三分之一個月） */
  function studyLabel(m) { return m < 1 ? '一旬' : m + '個月'; }
  function study(s, target, months, tutor) {
    months = months === 'xun' ? 1 / 3 : Math.max(1, Math.min(12, months | 0));
    var t = teacher(s), before, after, gain = 0, art = null, fee = 0;
    var fee0 = Math.round(XX.TUTOR_FEE * months);
    tutor = !!tutor && !t && STATS().indexOf(target) >= 0 && s.money >= fee0;
    if (tutor) { fee = fee0; s.money -= fee; }
    if (STATS().indexOf(target) >= 0) {
      before = s.player.stats[target];
      gain = addStatProg(s, target, studyRate(s, target, tutor) * months);
      after = s.player.stats[target];
    } else {
      art = s.arts.filter(function (a) { return a.name === target; })[0];
      if (!art) return null;
      before = XX.ART_LV[art.lv]; gain = addArtProg(s, art, months); after = XX.ART_LV[art.lv];
    }
    var fired = months < 1 ? advance(s, 'day', 10) : advance(s, 'month', months);
    /* 傷勢由 advance 的自然好轉處理，這裡不再另外算 */
    log(s, '研習' + target + studyLabel(months) + (t ? '（' + t + '指點）' : fee ? '（延請先生，束脩' + fee + '錢）' : '') + '：' + before + '→' + after + '。');
    return { target: target, months: months, label: studyLabel(months), before: before, after: after, gain: gain, teacher: t, fee: fee, fired: fired, art: !!art };
  }
  /* ---------- 劇情與面板對帳（兵數、傷勢）----------
     AI 在正文寫了自己部下剩多少人、自己的傷好了或加重，卻沒送事件時，跳一張卡讓玩家決定照劇情改，或照面板請 AI 下回合更正。
     只看本人與本部；讀不準的寧可不問。 */
  var CNV = { '零': 0, '〇': 0, '一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 }, CNU = { '十': 10, '百': 100, '千': 1000 };
  function parseCn(t) {
    t = String(t || ''); if (/^[0-9]+$/.test(t)) return parseInt(t, 10);
    var total = 0, sec = 0, num = 0, last = 0;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (c in CNV) num = CNV[c];
      else if (c in CNU) { sec += (num || 1) * CNU[c]; num = 0; last = CNU[c]; }
      else if (c === '萬') { total += (sec + num) * 10000; sec = 0; num = 0; last = 10000; }
      else return NaN;
    }
    if (num && last >= 100 && i > 1 && !(t[t.length - 2] in CNV)) num *= last / 10;   /* 三千五＝3500、四百六＝460、一萬二＝12000 */
    return total + sec + num;
  }
  var RX_NUM = '([0-9]+|[零〇一二兩三四五六七八九十百千萬]+)';
  var RX_GRANT = /^(撥給你|撥你|交給你|交你|歸你|你麾下|你帳下|你手下|你部下|你本部|你統領|你率領|你領著|你帶著|你手上有|你手裡有)/;
  var RX_TROOP = new RegExp('(撥給你|撥你|交給你|交你|歸你|你麾下|你帳下|你手下|你部下|你本部|你統領|你率領|你領著|你帶著|你手上有|你手裡有|咱們這|我們這|這些|這|還有|還剩|剩下|只剩|剩|尚存|收攏了?|清點下來|清點後|點檢下來|現有|共有|一共)(約|大約|將近|不到|不足|足足|只有)?' + RX_NUM + '(多|餘|來|幾)?(個|名)?(人|兵|騎|弟兄|號人)', 'g');
  var RX_OWN = /名冊|點名|點完|點過|清點|點檢|列隊|集合|弟兄|部下|麾下|手下|本部|我部|你部|咱們|我們|人馬|部曲|義勇|鄉勇|私兵|親兵|你手|我手|你的兵|我的兵/;
  var RX_FOE = /賊|敵|黃巾|對方|他們|守軍|叛軍|羌|胡|官軍那邊/;
  var HURT_RX = [
    ['無', /傷(勢|口)?(已經|已|都|全)?(痊癒|好了|大好|全好|好全)|痊癒|傷癒|康復|行動如常|恢復如初/],
    ['輕傷', /傷口結痂|已無大礙|好了大半|只是輕傷|受了輕傷|皮肉傷|擦破|掛了彩/],
    ['重傷', /能下床|下床走|受了重傷|重傷|臥床不起|傷得不輕|血流不止|斷了.{0,3}骨|骨頭斷/],
    ['瀕死', /昏死|奄奄一息|命懸一線|瀕死|性命垂危|氣若游絲|只剩一口氣/]
  ];
  function clip(q) { q = String(q).replace(/\s+/g, ''); var k = Math.max(q.lastIndexOf('。', q.length - 6), q.lastIndexOf('」', q.length - 6), q.lastIndexOf('，', q.length - 6)); return k >= 0 && k < q.length - 6 ? q.slice(k + 1) : q; }
  function syncScan(s, text, skip) {
    s.pending = (s.pending || []).filter(function (p) { return p.kind !== 'sync'; });
    if (!s || s.dead || !text) return null;
    text = String(text); skip = skip || [];
    var items = [], no = s.syncNo || {}, m, last = null;
    /* 這回合 AI 送了折損（待確認卡），就拿確認後的數字比；面板代算過（出征等）或送了別的兵馬事件就不比 */
    var pend = s.pending.filter(function (p) { return p.kind === 'troops' && p.e.n < 0; }), after = s.troops + pend.reduce(function (t, p) { return t + p.e.n; }, 0);
    if ((skip.indexOf('troops') < 0 || pend.length) && (s.troops > 0 || troopCap(s) > 0)) {
      RX_TROOP.lastIndex = 0;
      /* 本部的線索：帶兵相關字眼，或旁人稱呼玩家的官銜、名字（「都尉，這四百八十多人裡…」） */
      var title = String(s.office || '').replace(/（[^）]*）|\([^)]*\)/g, '').trim(), hint = [s.player && s.player.name, title.length >= 2 && title.length <= 6 ? title : ''].filter(Boolean);
      var ownRx = hint.length ? new RegExp(RX_OWN.source + '|' + hint.join('|')) : RX_OWN;
      while ((m = RX_TROOP.exec(text))) {
        var win = text.slice(Math.max(0, m.index - 40), m.index), near = text.slice(Math.max(0, m.index - 12), m.index), n = parseCn(m[3]);
        var gr = RX_GRANT.test(m[1]);   /* 撥給你、你麾下：明講是玩家的，不看前文（「破羌營撥給你一千人」的羌不是敵方） */
        if (!(gr || ownRx.test(win)) || (!gr && RX_FOE.test(near)) || !(n >= 5) || n > troopCap(s) * 2) continue;
        last = { n: n, q: text.slice(Math.max(0, m.index - 16), m.index + m[0].length) };
      }
      if (last && Math.abs(last.n - after) >= Math.max(10, Math.round(after * 0.03)) && no.troops !== last.n)
        items.push({ k: 'troops', to: last.n, cur: s.troops, after: pend.length ? after : undefined, q: clip(last.q) });
    }
    if (skip.indexOf('hurt') < 0) {
      var best = null, who = new RegExp('你|我' + (s.player && s.player.name ? '|' + s.player.name : ''));
      HURT_RX.forEach(function (h) {
        var rx = new RegExp(h[1].source, 'g'), x;
        while ((x = rx.exec(text))) {
          if (!who.test(text.slice(Math.max(0, x.index - 12), x.index))) continue;
          if (!best || x.index > best.at) best = { lv: h[0], at: x.index, q: text.slice(Math.max(0, x.index - 12), x.index + x[0].length + 6) };
        }
      });
      var cur = s.hurt || '無';
      if (best && best.lv !== cur && no.hurt !== best.lv + '|' + cur) items.push({ k: 'hurt', to: best.lv, cur: cur, q: clip(best.q) });
    }
    if (!items.length) return null;
    s.pending.push({ kind: 'sync', e: { items: items } });
    return items;
  }
  function syncResolve(s, e, accept) {
    var said = [];
    e.items.forEach(function (it) {
      if (it.k === 'troops') {
        if (accept) {
          s.troops = Math.max(0, Math.min(troopCap(s), it.to)); log(s, '照劇情把兵數改為' + s.troops + '。');
          s.pending = s.pending.filter(function (p) { return !(p.kind === 'troops' && p.e.n < 0); });   /* 同一回合的折損卡已含在內 */
        }
        else { s.syncNo = Object.assign({}, s.syncNo, { troops: it.to }); said.push('劇情寫部下剩約' + it.to + '人，但面板兵數是' + s.troops + '人'); }
      } else if (it.k === 'hurt') {
        if (accept) { s.hurt = it.to; s.hurtMo = 0; log(s, '照劇情把傷勢改為' + it.to + '。'); }
        else { s.syncNo = Object.assign({}, s.syncNo, { hurt: it.to + '|' + (s.hurt || '無') }); said.push('劇情寫的傷勢像是「' + it.to + '」，但面板傷勢是「' + (s.hurt || '無') + '」'); }
      }
    });
    if (said.length) addFix(s, said.join('；') + '；以面板為準，下回合請順勢更正（例如清點後其實還有、傷勢判斷有誤），不要再照錯的數字寫');
    return '';
  }
  /* ---------- 單挑（面板判定）---------- */
  function duelWu(name, wu) {
    var g = XX.GENERALS || {}, k = Object.keys(g).filter(function (n) { return String(name).indexOf(n) >= 0; })[0];
    return k ? g[k] : clamp((wu | 0) || 60, 30, 88);
  }
  /* 勝算看武力差（多打一每多一人算對方 +8）：差 0 五成、低 5 約 28%、低 10 約 13%、低 18 約 3% */
  function duelPlan(s, e) {
    var fx = traitFx(s), my = s.player.stats['武力'] + (fx.duel || 0) + ({ '輕傷': -5, '重傷': -15, '瀕死': -40 }[s.hurt] || 0);
    var foe = e.wu + (Math.max(1, e.n | 0) - 1) * 8, d = my - foe;
    return { my: my, foe: foe, d: d, p: clamp(1 / (1 + Math.pow(10, -d / 12)), 0.02, 0.95) };
  }
  function takeHurt(s, nv, why) {
    var cur = HURT.indexOf(s.hurt); if (cur < 0) cur = 0;
    var lv = Math.max(cur, nv); if (cur >= 2 && nv >= 2) lv = cur + 1;
    if (lv >= 4) { die(s, why); return '身亡'; }
    s.hurt = HURT[lv]; return HURT[lv];
  }
  function duel(s, e) {
    var pl = duelPlan(s, e), u = rnd(), win = u < pl.p, r = rnd(), res, hurt = '', fame = 0, merit = 0;
    var who = e.name + (e.n > 1 ? '等' + e.n + '人' : ''), famous = e.wu >= 85;
    if (win) {
      var big = (pl.p - u) / pl.p >= 0.5;
      res = big ? '大勝，' + e.name + '負傷落敗' : '險勝，逼退了' + e.name;
      if (!big && r < 0.3) hurt = takeHurt(s, 1, '');
      fame = famous ? 5 : e.wu >= 70 ? 2 : 1; merit = Math.min(10, Math.round(needMerit(s) * 0.05));
    } else {
      var bad = (u - pl.p) / (1 - pl.p) >= 0.5, nv;
      if (bad) nv = pl.d <= -20 ? (r < 0.2 ? 4 : r < 0.6 ? 3 : 2) : pl.d <= -10 ? (r < 0.05 ? 4 : r < 0.3 ? 3 : 2) : (r < 0.3 ? 2 : 1);
      else nv = r < 0.6 ? 1 : 0;
      res = bad ? '慘敗' : '不敵敗退';
      if (nv) hurt = takeHurt(s, nv, '與' + e.name + '單挑，死於' + (s.place || '陣前'));
      fame = famous ? 0 : -1;
    }
    s.fame = Math.max(0, s.fame + fame); s.merit += merit;
    var ex = s.dead ? 0 : gainExp(s, '武力');
    log(s, '單挑' + who + '（武力' + e.wu + '，勝算' + Math.round(pl.p * 100) + '%）：' + res + (hurt ? '，本人' + hurt : '') + (fame ? '，名望' + (fame > 0 ? '+' : '') + fame : '') + (merit ? '，功績+' + merit : '') + (ex ? '，武力+' + ex : '') + '。');
    var msg = '【單挑】我與' + who + '交手：' + res + (hurt ? '，我' + hurt : '，我沒有受傷') + '。' + SEP + '對方武力約' + e.wu + '，我的勝算' + Math.round(pl.p * 100) + '%。' +
      '請照這個結果描寫過程，不改變勝負與傷勢；演義名將只會敗走或負傷，不在這裡戰死；傷勢、名望、功績、成長面板已記，不要再送 hurt、fame、merit、exp、duel。';
    return { win: win, p: Math.round(pl.p * 100), res: res, hurt: hurt, died: !!s.dead, msg: msg };
  }
  /* 隱居：月數 1–120；focus 為五維或技藝（可省略）。每年家用照官階扣；傷慢慢好；天下照常運轉 */
  function upkeep(s) { var u = (XX.RANKS[s.rank] || XX.RANKS[0]).upkeep; return Math.round(u * (traitFx(s).money || 1)); }
  function seclude(s, months, focus) {
    months = Math.max(1, Math.min(120, months | 0));
    var fired = [], cost = 0, short = 0, done = 0, isStat = STATS().indexOf(focus) >= 0;
    var art = !isStat && focus ? s.arts.filter(function (a) { return a.name === focus; })[0] : null;
    var b0 = isStat ? s.player.stats[focus] : art ? XX.ART_LV[art.lv] : '';
    for (var m = 0; m < months && !s.dead; m++) {
      var u = upkeep(s) / 12, pay = Math.min(s.money, Math.round(u));
      s.money -= pay; cost += pay; if (pay < Math.round(u)) short++;
      var dying = s.hurt === '瀕死';   /* 瀕死時只能躺著養傷，專心的項目沒有進度 */
      if (isStat && !dying) addStatProg(s, focus, studyRate(s, focus) * 0.6 * (short ? 0.5 : 1));
      else if (art && !dying) addArtProg(s, art, 0.6);
      s.noSal = 1; fired = fired.concat(advance(s, 'month', 1)); delete s.noSal;   /* 隱居不視事，不領俸 */
      if ((m + 1) % (traitFx(s).heal ? 1 : 2) === 0) healSteps(s, 1);   /* 靜養：每兩個月降一級（醫術每月） */
      done++;
    }
    var a1 = isStat ? s.player.stats[focus] : art ? XX.ART_LV[art.lv] : '';
    log(s, '隱居' + done + '個月' + (focus ? '，專心' + focus + '（' + b0 + '→' + a1 + '）' : '') + '，家用花了' + cost + '錢' + (short ? '，有' + short + '個月錢不夠用' : '') + '。');
    return { months: done, focus: focus || '', before: b0, after: a1, cost: cost, short: short, fired: fired, dead: !!s.dead };
  }
  /* 升遷成功率：目標官階基礎＋相關能力＋魅力＋名望＋德望＋有人說話＋傷勢＋失敗經驗＋特技；3–95 */
  /* 打點：0 不送、1 薄禮（目標官階三個月俸祿，+5%）、2 厚禮（十個月俸祿，+12%）。成不成都花掉 */
  function giftCost(s, g) { return ((XX.SALARY || [])[Math.min(s.rank + 1, XX.RANKS.length - 1)] || 0) * [0, 3, 10][g | 0]; }
  function promoParts(s, track, gift) {
    var target = s.rank + 1, P = [], st = s.player.stats, fx = traitFx(s);
    var mil = track ? track === 'mil' : isMil(s);
    P.push(['基礎（' + rankName(target) + '）', (XX.RANKS[target] || {}).base || 0]);
    var best = mil ? Math.max(st['武力'], st['統率']) : Math.max(st['政治'], st['智力']);
    P.push([(mil ? '武職：武力／統率' : '文職：政治／智力') + ' ' + best, Math.round((best - 50) / 2)]);
    var ch = Math.round((st['魅力'] - 50) / 5); if (ch) P.push(['魅力 ' + st['魅力'], ch]);
    var fm = Math.min(20, Math.floor(s.fame / 10)); if (fm) P.push(['名望 ' + s.fame, fm]);
    var vt = clamp(Math.round(s.virtue / 20), -5, 5); if (vt) P.push(['德望 ' + s.virtue, vt]);
    var pat = Object.keys(s.npcs || {}).filter(function (n) { var v = s.npcs[n]; return !v.gone && (v.rel === '主從' || v.rel === '師徒' || n === s.lord) && (v.favor | 0) >= 40; })[0];
    if (pat) P.push(['有人說話：' + pat, 10]);
    var h = { '輕傷': -10, '重傷': -25 }[s.hurt] || 0; if (h) P.push(['傷勢', h]);
    var f = Math.min(15, (s.fails || 0) * 5); if (f) P.push(['之前沒升上的經驗', f]);
    var tb = (fx.brk || 0) + (mil ? fx.mil || 0 : fx.civ || 0); if (tb) P.push(['特技：' + s.player.trait, tb]);
    gift = gift | 0; if (gift && s.money < giftCost(s, gift)) gift = 0;
    if (gift) P.push([['', '打點：薄禮', '打點：厚禮'][gift] + '（' + giftCost(s, gift) + ' 錢）', [0, 5, 12][gift]]);
    var sum = P.reduce(function (t, x) { return t + x[1]; }, 0);
    return { parts: P, rate: Math.max(3, Math.min(95, sum)), mil: mil, target: target, gift: gift, cost: giftCost(s, gift) };
  }
  function promote(s, track, gift) {
    if (!canPromote(s)) return null;
    var pp = promoParts(s, track, gift), ok = rnd() * 100 < pp.rate, need = needMerit(s), tname = rankName(pp.target);
    if (pp.cost) { s.money -= pp.cost; log(s, '升遷打點花了' + pp.cost + '錢。'); }
    var fired = advance(s, 'month', 1);
    if (s.dead) return { ok: false, rate: pp.rate, target: tname, fired: fired };
    if (ok) {
      s.merit -= need; s.rank = pp.target; s.fails = 0;
      /* 試守中的官職：升到它本來的階就真除（去掉「試守」），還沒到就繼續試守；其他情況給通稱 */
      var tm = /^(.+)（試守）$/.exec(s.office || ''), tt = tm ? postTier(tm[1]) : -1;
      if (tm && tt >= pp.target) s.office = tt === pp.target ? tm[1] : s.office;
      else s.office = (pp.mil ? XX.RANK_MIL : XX.RANK_CIV)[pp.target] || tname;
      log(s, '升遷成功，晉為' + tname + '（' + s.office + '）！');
    } else {
      var lost = Math.round(need * (traitFx(s).failKeep ? 0.1 : 0.2));
      s.merit = Math.max(0, s.merit - lost); s.fails++;
      log(s, '這次沒能升上' + tname + '，功績折損' + lost + '。');
    }
    return { ok: ok, rate: pp.rate, target: tname, office: s.office, mil: pp.mil, fired: fired, cost: pp.cost };
  }

  /* ---------- 地圖：地名對城、路程、勢力歸屬 ---------- */
  function cityById(id) { return (XX.CITIES || []).filter(function (c) { return c.id === id; })[0] || null; }
  /* 劇情地點（自由文字）→ 城：別名越長越優先；只寫到州名時算在州治；對不上回傳 null */
  function cityOf(place) {
    var p = String(place || ''), best = null, len = 0;
    if (!p || !XX.CITIES) return null;
    XX.CITIES.forEach(function (c) {
      [c.n].concat(c.a || []).forEach(function (k) { if (k.length >= 2 && k.length > len && p.indexOf(k) >= 0) { best = c; len = k.length; } });
    });
    if (best) return best;
    for (var i = 0; i < XX.ZHOU.length; i++) if (p.indexOf(XX.ZHOU[i]) >= 0) return cityById(XX.ZHOU_SEAT[XX.ZHOU[i]]);
    if (p.indexOf('涼州') >= 0) return cityById('tianshui');
    return null;
  }
  function absNow(s) { return s.time.year * 12 + s.time.month; }
  function zhouOf(c, s) { return c && c.zOld && s && absNow(s) < XX.YONG_FROM ? c.zOld : c ? c.z : ''; }
  function cityLabel(c, s) { return c ? zhouOf(c, s) + '・' + c.jun + '・' + c.n : ''; }
  /* 兩城之間最短路程（月），走不到回傳 -1 */
  function route(a, b) {
    if (!a || !b) return -1;
    if (a === b) return 0;
    var dist = {}, done = {}, adj = {};
    XX.ROADS.forEach(function (r) { (adj[r[0]] = adj[r[0]] || []).push([r[1], r[2]]); (adj[r[1]] = adj[r[1]] || []).push([r[0], r[2]]); });
    dist[a] = 0;
    for (;;) {
      var u = null; Object.keys(dist).forEach(function (k) { if (!done[k] && (u === null || dist[k] < dist[u])) u = k; });
      if (u === null) return -1;
      if (u === b) return dist[u];
      done[u] = 1;
      (adj[u] || []).forEach(function (e) { var d = dist[u] + e[1]; if (dist[e[0]] === undefined || d < dist[e[0]]) dist[e[0]] = d; });
    }
  }
  /* 路程換成天數：地圖上一段路約一個人走 8 日；帶兵三百以上行軍慢，約 15 日 */
  function travelDays(s, d) { return d < 0 ? -1 : Math.round(d * (s && s.troops > 300 ? 15 : 8)); }
  function daysText(n) { if (n < 0) return '未知'; if (n < 30) return '約' + Math.max(1, n) + '日'; var m = Math.round(n / 15) / 2; return '約' + (m % 1 ? Math.floor(m) + '個半' : m + '個') + '月'; }
  /* 某年某月各城的勢力（照 XX.OWNERS 依序套用；'*' 全部，'*某' 目前屬於某的城） */
  function ownersAt(y, m) {
    var now = y * 12 + m, own = {};
    (XX.OWNERS || []).forEach(function (f) {
      if (f[0] * 12 + f[1] > now) return;
      Object.keys(f[2]).forEach(function (k) {
        var v = f[2][k];
        if (k === '*') XX.CITIES.forEach(function (c) { own[c.id] = v; });
        else if (k.charAt(0) === '*') { var from = k.slice(1); XX.CITIES.forEach(function (c) { if (own[c.id] === from) own[c.id] = v; }); }
        else own[k] = v;
      });
    });
    return own;
  }

  /* ---------- 合戰（玩家按【出征】才算；面板判勝負、傷亡、功績） ---------- */
  var GRADES = ['大勝', '小勝', '小敗', '大敗'];
  function morale(s) { return typeof s.morale === 'number' ? s.morale : 60; }
  /* 正在開打的演義大戰：事件當月或前兩個月、還沒發生；dist＝離玩家幾個月路程（玩家位置對不上時為 -1） */
  function warsOpen(s) {
    var now = absNow(s), here = cityOf(s.place);
    return XX.TIMELINE.filter(function (e) {
      var a = e.y * 12 + e.m;
      return XX.WARS && XX.WARS[e.id] && s.world.fired.indexOf(e.id) < 0 && now >= a - 2 && now <= a;
    }).map(function (e) {
      var w = XX.WARS[e.id], d = here ? route(here.id, w.city) : -1;
      var dd = travelDays(s, d);
      return { id: e.id, ev: e, war: w, dist: d, days: dd, near: d < 0 || dd <= 60 };
    });
  }
  /* 送到聊天的訊息：這個記號前面給玩家看，後面放進隱藏的面板狀態給 AI */
  var SEP = '\u0001';
  /* 輕騎（哨騎、斥候、游騎）：打不過就跑。AI 的 foe 事件可標 k:"輕騎"，沒標就看敵軍名稱 */
  var RX_LIGHT = /哨騎|哨馬|哨探|斥候|斥堠|探馬|探騎|偵騎|[游遊]騎|輕騎/;
  function isLight(f) { return !!f && (!!f.light || RX_LIGHT.test(String(f.name || ''))); }
  function side(arr) { return { name: arr[0], lead: arr[1], n: arr[2], tong: arr[3], wu: arr[4] }; }
  /* opt：{ war, side, foe:{name,lead,n,tong,wu}, t（地形）, tac（戰法）, where, take（帶多少兵出征，沒給就全軍）} → 雙方戰力、勝算 */
  function battlePlan(s, opt) {
    var st = s.player.stats, fx = traitFx(s), t = opt.t || '平原', tac = opt.tac || 'front', n = takeN(s, opt), mo = morale(s), foe, war = null;
    if (opt.war && XX.WARS[opt.war]) {
      var w = XX.WARS[opt.war], me = side(w.sides[opt.side ? 1 : 0]), them = side(w.sides[opt.side ? 0 : 1]);
      t = opt.t || w.t;
      var ratio = clamp(them.n / Math.max(1, me.n), 0.5, 2.5);
      foe = { name: them.name + '一部', lead: them.lead + '麾下部將', n: Math.max(10, Math.round(n * ratio)), tong: Math.max(40, them.tong - 12), wu: Math.max(40, them.wu - 12) };
      /* 大局：玩家兵數佔我方總兵力的比例 share 越大，越能左右戰局。share 很小時大局照演義；
         影響力 wt = share×3（上限 0.5），大局勝率在「照演義（0 或 1）」與「玩家這一部打得好不好（local）」之間按 wt 混合 */
      var hist = (opt.side ? 1 : 0) === w.win ? 1 : 0, share = n / Math.max(1, me.n + n), wt = Math.min(0.5, share * 3);
      var local = clamp(0.5 + (st['統率'] - 60) / 300 + (tac === 'raid' ? (st['智力'] - 60) / 300 : 0), 0.15, 0.85);
      war = { id: opt.war, me: me, them: them, share: share, p: hist * (1 - wt) + local * wt };
    } else foe = opt.foe;
    var ter = function (who) {
      if (t === '城池（攻）') return who ? 0.8 : 1.15;
      if (t === '城池（守）') return who ? 1.15 : 0.8;
      return 1;
    };
    var tm = 1, wet = t === '山地' || t === '水澤';
    if (tac === 'raid') tm = 0.85 + st['智力'] / 200 + (wet ? 0.15 : 0) - (t === '城池（攻）' ? 0.1 : 0);
    else if (tac === 'hold') tm = t === '城池（守）' || t === '關隘' ? 1.35 : t === '城池（攻）' ? 0.85 : 1.05;
    else if (tac === 'charge') tm = 0.9 + st['武力'] / 250 + (t === '平原' ? 0.1 : 0) - (wet || t === '城池（攻）' || t === '關隘' ? 0.15 : 0);
    tm += tac === 'raid' ? fx.raid || 0 : tac === 'hold' ? fx.hold || 0 : tac === 'charge' ? fx.charge || 0 : 0;
    if (t === '平原') tm += fx.plain || 0;
    var P = Math.pow(Math.max(1, n), 0.85) * (0.4 + st['統率'] / 100) * (0.8 + st['武力'] / 250) * (0.6 + mo / 250) * tm * ter(1) * (1 + (fx.mil || 0) / 100);
    var E = Math.pow(Math.max(1, foe.n), 0.85) * (0.4 + foe.tong / 100) * (0.8 + foe.wu / 250) * (0.6 + 60 / 250) * ter(0);
    var p = Math.pow(P, 1.6) / (Math.pow(P, 1.6) + Math.pow(E, 1.6));
    /* 勝算上下限看兵力比：一般 5%～95%，五倍 2%～98%，十倍以上且本來就有 95% 的必勝（反過來最低 1%）。演義大戰固定 5%～95% */
    var odds = war ? 1 : n / Math.max(1, foe.n), lo = odds <= 0.1 ? 0.01 : odds <= 0.2 ? 0.02 : 0.05, hi = odds >= 5 ? 0.98 : 0.95;
    p = odds >= 10 && p >= 0.95 ? 1 : clamp(p, lo, hi);
    /* 輕騎遇上兩倍以上的兵力不會硬拚，正面打只能趕跑；奇襲設伏才截得住，看智力、地形與特技。攻城時跑不了 */
    var flee = !war && isLight(foe) && odds >= 2 && t !== '城池（攻）';
    var trap = !flee || tac !== 'raid' ? 0 : clamp(0.4 + (st['智力'] - 50) / 100 + (wet ? 0.15 : 0) + (fx.raid || 0) + (s.player.trait === '騎射' ? 0.15 : 0), 0.15, 0.9);
    /* 兵力十倍以上（必勝）：打不起來，敵軍不是逃就是降。yld＝投降的機會：越是烏合越肯降，精銳名將寧可走；
       奇襲包抄、看玩家魅力都會提高。輕騎馬快，只有被奇襲截住才會降 */
    var over = !war && odds >= 10 && p === 1;
    var yld = !over ? 0 : flee ? trap : clamp(0.5 + (52 - foe.tong) / 80 + (st['魅力'] - 50) / 200 + (tac === 'raid' ? 0.3 : 0), 0.05, 0.95);
    return { P: P, E: E, p: p, odds: odds, over: over, yld: yld, flee: flee, trap: trap, t: t, tac: tac, foe: foe, war: war, n: n, morale: mo };
  }
  /* 出征帶的兵：玩家可只帶一部分，留下的不折損 */
  function takeN(s, opt) { var k = Math.round(+(opt && opt.take) || 0); return k >= 1 ? Math.min(k, s.troops) : s.troops; }
  function rr(a, b) { return a + rnd() * (b - a); }
  /* 合戰耗時（日）：看雙方總兵力，千人以上一個月；兵力差三倍以上只看兵少的一方（大軍掃蕩小股敵人很快）。演義大戰一律一個月 */
  function battleDays(n, foeN, war) {
    if (war) return 30;
    var a = Math.min(n || 0, foeN || 0), b = Math.max(n || 0, foeN || 0), tot = b >= 3 * a ? 2 * a : a + b;
    return tot <= 50 ? 1 : tot <= 100 ? 2 : tot <= 300 ? 5 : tot <= 600 ? 10 : tot < 1000 ? 15 : 30;
  }
  function daysLabel(d) { return d >= 30 ? '一個月' : d === 15 ? '半個月' : d + '日'; }
  function battle(s, opt) {
    if (s.dead || s.troops < 1 || s.hurt === '瀕死') return null;
    var pl = battlePlan(s, opt), st = s.player.stats, big = null;
    if (pl.war) {
      big = rnd() < pl.war.p;
      pl.p = clamp(pl.p + (big ? 0.1 : -0.1), 0.05, 0.95);
    }
    var u = rnd(), win = u < pl.p, g = win ? ((pl.p - u) / pl.p >= 0.5 ? 0 : 1) : ((u - pl.p) / (1 - pl.p) >= 0.5 ? 3 : 2), grade = GRADES[g];
    var lossR = [[0.03, 0.08], [0.08, 0.16], [0.15, 0.3], [0.3, 0.55]][g], foeR = [[0.3, 0.5], [0.15, 0.25], [0.08, 0.15], [0.03, 0.08]][g];
    var fx = traitFx(s), lm = (pl.tac === 'hold' ? 0.7 * (fx.lossHold || 1) : pl.tac === 'charge' ? 1.25 : 1) * (fx.loss || 1);
    var loss = Math.min(pl.n, Math.round(pl.n * rr(lossR[0], lossR[1]) * lm));
    var fr = rr(foeR[0], foeR[1]) * (pl.tac === 'charge' ? 1.2 : 1);
    /* 兵多打贏兵少：敵軍跑不掉，折損（含潰散、被俘）隨兵力比升到九成 */
    if (win && pl.odds > 1) fr += (0.9 - fr) * clamp((pl.odds - 1) / 9, 0, 1);
    var foeLoss = Math.round(pl.foe.n * fr);
    /* 輕騎跑掉了：只截下落後的一兩成，我軍也幾乎沒有傷亡 */
    var fled = win && !pl.over && pl.flee && rnd() >= pl.trap, gone = '';
    if (pl.over) { g = 0; gone = rnd() < pl.yld ? '降' : '逃'; grade = gone === '降' ? '敵軍不戰而降' : '敵軍不戰而逃'; loss = 0; foeLoss = 0; }
    else if (fled) { grade = '擊退'; foeLoss = Math.round(pl.foe.n * rr(0.08, 0.2)); loss = Math.min(loss, Math.round(pl.foe.n * rr(0.01, 0.05))); }
    /* 傷亡受對手人數限制：五十人殺不了上百人。兵力相當時這個上限碰不到 */
    if (!pl.war && !gone) {
      var kill = [0.12, 0.25, 0.5, 0.9];
      loss = Math.min(loss, Math.round(pl.foe.n * kill[g] * rr(0.85, 1)));
      if (!win) foeLoss = Math.min(foeLoss, Math.round(pl.n * kill[3 - g] * rr(0.85, 1)));
    }
    var easy = fled || !!gone;   /* 沒有真正打起來：沒有能力成長，士氣小漲，本人少受傷（不戰則不會受傷） */
    /* 功績看戰果、以寡擊眾、規模（敵軍不到這個官階兵馬上限三成就打折；演義大戰不打折） */
    var base = Math.max(30, needMerit(s)), scale = clamp(Math.sqrt(pl.foe.n / Math.max(1, pl.n)), 0.5, 1.6);
    var size = pl.war ? 1 : clamp(pl.foe.n / (troopCap(s) * 0.3), 0.1, 1);
    var merit = Math.round(base * [0.6, 0.35, 0.08, 0][g] * scale * size * (pl.war ? 1.2 : 1) * (pl.tac === 'hold' ? 0.8 : 1) * (fled ? 0.4 : gone === '逃' ? 0.2 : 1)) + (pl.war && big ? Math.round(base * 0.2) : 0);
    merit = Math.min(merit, Math.round(base * 1.2));
    var fame = pl.war ? [6, 3, 0, -2][g] + (big ? 2 : 0) : [3, 1, 0, -2][g];
    if (size < 0.3 && fame > 1) fame = 1;
    if (gone === '逃') fame = 0;
    var mo0 = morale(s);
    s.troops -= loss; s.merit += merit; s.fame = Math.max(0, s.fame + fame);
    s.morale = clamp(mo0 + Math.round((easy ? 3 : [12, 6, -10, -20][g]) * (g >= 2 && fx.grit ? 0.5 : 1)), 10, 100);
    /* 一場仗最多一項有長進：衝陣練武力，奇襲得手練智力，其餘練統率；而且不是每次都有（見 gainExp） */
    var exps = [], es = pl.tac === 'charge' ? '武力' : pl.tac === 'raid' && win ? '智力' : win || rnd() < 0.4 ? '統率' : '';
    if (es && !easy) { var a = gainExp(s, es); if (a) exps.push(es + '+' + a); }
    /* 本人傷勢 */
    var hurt = '', died = false, hp = [0.1, 0.18, 0.35, 0.55][g] + (pl.tac === 'charge' ? 0.12 : 0) - (st['武力'] - 50) / 500;
    if (easy) hp *= gone ? 0 : 0.3;
    if (rnd() < hp) {
      var r2 = rnd(), nv = g === 3 ? (r2 < 0.12 ? 3 : r2 < 0.55 ? 2 : 1) : g === 2 ? (r2 < 0.3 ? 2 : 1) : (r2 < 0.15 ? 2 : 1);
      var cur = HURT.indexOf(s.hurt); if (cur < 0) cur = 0;
      var lv = Math.max(cur, nv); if (cur >= 2 && nv >= 2) lv = cur + 1;
      if (lv >= 4) { died = true; die(s, '戰死於' + (opt.where || s.place || '沙場')); }
      else { s.hurt = HURT[lv]; hurt = HURT[lv]; }
    }
    if (gone === '降') s.pending.push({ kind: 'troops', e: { n: pl.foe.n, why: pl.foe.name + '不戰而降' } });   /* 降兵收不收由玩家決定 */
    if (!pl.war) delete s.foe;   /* 劇情給的敵情打完就用掉 */
    var where = opt.where || s.place || '';
    var wname = pl.war ? XX.TIMELINE.filter(function (e) { return e.id === pl.war.id; })[0].name : '';
    /* 大局結果和演義相同（我方是演義勝方且贏、或是演義敗方且輸）就照常觸發年表事件；偏離演義才標成前提已破 */
    var asHist = pl.war ? (big === ((opt.side ? 1 : 0) === XX.WARS[pl.war.id].win)) : true;
    if (pl.war && !asHist) { setBroken(s, pl.war.id, true); s.world.warRes = s.world.warRes || {}; s.world.warRes[pl.war.id] = '大局' + (big ? pl.war.me.name : pl.war.them.name) + '得勝'; }
    log(s, '出征' + (wname ? '「' + wname + '」' : '') + '：率' + pl.n + '人迎戰' + pl.foe.name + '（約' + pl.foe.n + '人），' + grade +
      (pl.war ? '；大局' + (big ? pl.war.me.name : pl.war.them.name) + '得勝' : '') + '。折損' + loss + '，功績+' + merit + (fame ? '，名望' + (fame > 0 ? '+' : '') + fame : '') + (hurt ? '，本人' + hurt : '') + '。');
    if (pl.war) log(s, asHist ? '年表「' + wname + '」的大局與演義相同，屆時照常發生。' : '年表「' + wname + '」因你參戰，前提已破，屆時不照演義發生。');
    var days = gone ? 1 : battleDays(pl.n, pl.foe.n, pl.war), fired = died ? [] : days >= 30 ? advance(s, 'month', 1) : advance(s, 'day', days);
    return {
      days: days, dur: daysLabel(days), grade: grade, win: win, gone: gone, fled: fled ? Math.max(0, pl.foe.n - foeLoss) : 0, p: Math.round(pl.p * 100), t: pl.t, tac: pl.tac, n: pl.n, loss: loss, left: s.troops, foe: pl.foe, foeLoss: foeLoss,
      merit: merit, fame: fame, hurt: hurt, died: died, morale: [mo0, s.morale], exps: exps, where: where, fired: fired,
      war: pl.war ? { id: pl.war.id, name: wname, me: pl.war.me, them: pl.war.them, won: big, broken: !asHist } : null
    };
  }

  /* ---------- 送給 AI ---------- */
  function compact(s) {
    var p = s.player, st = p.stats;
    var o = {
      '我': p.name + '/' + p.gender + '/' + s.life.age + '歲' + (p.ident ? '/' + p.ident : ''),
      '五維': STATS().map(function (k) { return k + st[k]; }).join(' '),
      '五維刻度': '30常人，50合格，65一郡之才，75一州之選，85名將名臣，95以上冠絕一時（呂布武力約100，關羽、張飛約97，趙雲約96）；人物評價與單挑強弱照這個刻度，不要誇大玩家',
      '特技': (p.trait || '無') + (p.traitDesc ? '：' + p.traitDesc : '') + (p.trait && p.trait !== '無' ? '（特技只是加成，成敗仍看五維與情勢）' : ''),
      '官職': rankLabel(s) + '（' + rankName(s.rank) + '）',
      '主公': s.lord || '無',
      '兵力': s.troops + '/' + troopCap(s) + '，士氣' + morale(s),
      '錢': s.money, '功績': s.merit + '/' + needMerit(s), '名望': s.fame, '德望': s.virtue,
      '傷': s.hurt, '地點': s.place || '未定', '時間': timeLabel(s),
      '數值規則': '錢用 money 事件（五銖錢），不要把錢當物品；賞賜的金帛要換算成錢送 money（黃金一斤約一萬錢、一貫一千錢、絹一匹約五百錢），不要只寫在正文；俸祿面板每月自動發、軍餉面板每月自動扣、升遷打點與束脩面板代扣，都不要另送；能不能買照面板上的錢，錢夠就照常成交；這個官階每回合錢的收入上限' + cashCap(s) + '、功績上限' + meritCap(s) + '，超過不入帳；兵馬增減用 troops（正數增加、負數折損，都由玩家確認才算）；n 是這回合新發生的變化，不是剩下的人數，面板上的兵力已經是現況，不要為了對齊人數再送一筆；官職、主公只能由玩家接受 offer 或按【升遷】改變，劇情不得自行寫玩家升官；五維成長只送 exp 事件，由面板決定加多少；部隊士氣有變（犒賞、操練、欠餉、斷糧、敗逃、譁變、主將受傷或立威）送 morale，n 在 -15 到 15，正式合戰的士氣由面板算'
    };
    var bg = {};
    if (p.zi) bg['字'] = p.zi;
    if (p.hao) bg['綽號'] = p.hao;
    var home = p.home && cityById(p.home); if (home) bg['籍貫'] = cityLabel(home, s);
    var cl = clanOf(p.clan); if (cl && cl.id !== 'ping') bg['家世'] = cl.name + '：' + cl.desc;
    if (p.bridge) bg['來歷'] = p.bridge;
    if (p.aim) bg['志向'] = p.aim;
    if (p.bio) bg['生平'] = p.bio;
    if (Object.keys(bg).length) {
      o['我的背景'] = bg;
      o['背景規則'] = '背景是玩家自述的過去，只當人物來歷與動機，不改世界書年表與名人行程；生平提到的名人只算傳聞或一面之緣，對方未必記得；有字時，敬重玩家的人稱字，上對下或無禮才直呼其名；志向只影響劇情給的機會，不替玩家做決定';
    }
    o['傷勢規則'] = '本人傷勢以面板為準（無→輕傷→重傷→瀕死）。劇情裡受傷送 hurt；劇情花了時間醫治、靜養而好轉時，也要送 hurt 寫出好轉後的等級（例如臥床一月、能下床走動，瀕死→重傷）；面板也會每三個月自然好一級。瀕死時不能上陣、研習，只能養傷。';
    if (!s.troops && troopCap(s) > 0) o['兵力提醒'] = '玩家現在沒有部下（面板兵力0，這個官階最多可帶' + troopCap(s) + '人）。劇情裡上司撥兵、接管營伍、募兵、收編時，一定要送 troops 事件（n 是撥給或募到的人數），不然面板兵力一直是0；只寫在正文不算';
    o['合戰規則'] = '正式合戰（兩軍交鋒、攻城守城、參加大戰）只由玩家按【出征】、由面板判定勝負與傷亡；劇情裡的大軍交戰寫到兩軍對峙、準備就緒為止，不得自行寫出勝負，也不要用 troops、merit 記大戰的傷亡與戰功；寫到對峙時送 foe 事件報敵情：{"type":"foe","name":"敵軍名","lead":"主將","n":兵數,"q":"烏合|尋常|精銳|名將","all":整個戰場的敵軍總數}，n 只寫玩家這一部直接要面對的敵軍（例如玩家奉命攻打下門，就只寫守下門的人；整場大戰的總兵力寫在 all，只有一股敵軍就不寫 all），兵數與成色照劇情實寫，不要為了讓玩家好打而寫少；玩家訊息寫【打探敵情】時，用探馬、斥候或眼線回報的方式寫出敵情並送 foe 事件，不要開戰；敵軍是哨騎、斥候、游騎這類打不過就跑的輕騎，加 "k":"輕騎"；單挑、陣前交手、與有名有姓的武人動手，同樣不得自行寫勝負：寫到雙方擺開架式為止，送 {"type":"duel","name":"對手名","wu":對手武力,"n":對手人數}，由玩家在面板選應戰或避戰、面板判定，下一回合再照結果寫；對手武力照五維刻度實寫，名將不要寫弱；鬥毆、追捕、對付無名小卒這類小衝突照常描寫，本人傷勢用 hurt，零星折損可用 troops 負數，照五維與情勢判定、可以失敗；玩家在訊息裡自己寫出的戰果（攻破、擊潰、斬將、燒糧得手、接應入城之類）只是他的打算，不是已經發生的事：是兩軍交戰或攻城就只寫到接戰前、送 foe 事件、請他按【出征】，是小行動就照五維與情勢判定，可以失敗；演義裡的城破與名人生死只在面板通知天下大事時發生，不因玩家一句話提前';
    var hc = cityOf(s.place); if (hc) o['所在城'] = cityLabel(hc, s) + '（' + hc.t + '，屬' + (ownersAt(s.time.year, s.time.month)[hc.id] || '漢') + '）';
    if (s.world.news && s.world.news.length) o['近來天下事'] = s.world.news.slice(-4);
    var rec = Object.keys(s.npcs).filter(function (n) { return !s.npcs[n].gone && !isExtra(s, n); })
      .sort(function (a, b) { return (s.npcs[b].upd || 0) - (s.npcs[a].upd || 0); }).slice(0, 8)
      .map(function (n) { var v = s.npcs[n]; return n + '＠' + (v.where || '不明') + (v.plan ? '；' + v.plan : ''); });
    if (rec.length) o['人物動向'] = rec;
    var aq = s.quests.filter(function (q) { return !q.done; }).slice(0, 8).map(function (q) { return q.name; });
    if (aq.length) { o['進行中任務'] = aq; o['任務規則'] = '任務完成或放棄時，用同一個名稱送 quest 並帶 done:true'; }
    var ord = { '藥材': 0, '雜物': 1, '書籍': 2, '兵器': 3, '坐騎': 4 };
    var inv = s.items.slice().sort(function (a, b) { return (ord[a.cat] == null ? 9 : ord[a.cat]) - (ord[b.cat] == null ? 9 : ord[b.cat]); })
      .slice(0, 12).map(function (i) { return i.name + (i.n > 1 ? '×' + i.n : ''); });
    if (inv.length) { o['隨身物品'] = inv; o['物品規則'] = '用掉、交出或遺失物品時，從隨身物品挑同一個名稱送 use（交出加 "to":"對象"）；清單上沒有的東西玩家就沒有；名器名馬與玉璽這類天下只有一份的東西，item 加 "uniq":true'; }
    var kl = s.lore.map(function (l, i) { return { n: l.name, u: l.upd || i }; }).sort(function (a, b) { return b.u - a.u; }).slice(0, 8).map(function (l) { return l.n; });
    if (kl.length) o['已知見聞'] = kl;
    var br = (s.world.broken || []).map(function (id) { var e = XX.TIMELINE.filter(function (x) { return x.id === id; })[0]; return e && s.world.fired.indexOf(id) < 0 ? e.name : ''; }).filter(Boolean);
    if (br.length) o['已破的演義前提'] = br;
    var uq = Object.keys(s.world.uniq || {});
    if (uq.length) o['天下唯一之物'] = uq.map(function (n) { var r = s.world.uniq[n]; return n + '（' + (r.st === 'gave' ? '交給' + (r.to || '他人') : UQ_ST[r.st]) + '）'; });
    if (s.fix) o['上回合更正'] = s.fix;
    if (s.dead) o['狀態'] = '已死亡';
    return o;
  }
  function pool(s) {
    var out = [];
    Object.keys(s.npcs).forEach(function (n) {
      var v = s.npcs[n], ag = npcAge(s, v);
      out.push({ a: [n].concat(v.aka || []), c: '相關人物', k: 'npc:' + n, l: n + (v.aka && v.aka.length ? '（曾用名' + v.aka.join('、') + '）' : '') + '：' + [v.tie ? '玩家的' + v.tie : '', v.who, ag ? ag + '歲' : '', v.rel, '好感' + v.favor, v.desc].filter(Boolean).join('，') });
    });
    s.items.forEach(function (it) { out.push({ a: [it.name], c: '相關物品', k: 'item:' + it.name, l: it.name + '×' + it.n + '（' + it.cat + '）' + (it.desc ? '：' + it.desc : '') }); });
    s.lore.forEach(function (l) { out.push({ a: [l.name], c: '相關見聞', k: 'lore:' + l.name, l: l.name + '：' + (l.text || '') }); });
    s.arts.forEach(function (a) { out.push({ a: [a.name], c: '相關技藝', k: 'art:' + a.name, l: a.name + '（' + a.kind + '・' + XX.ART_LV[a.lv] + '）' + (a.desc ? '：' + a.desc : '') }); });
    return out;
  }

  return {
    era: era, dateLabel: dateLabel, timeLabel: timeLabel, nextEvent: nextEvent, isBroken: isBroken, setBroken: setBroken,
    rankName: rankName, rankLabel: rankLabel, postTier: postTier, isMil: isMil, traitFx: traitFx, statWord: statWord,
    needMerit: needMerit, canPromote: canPromote, cashCap: cashCap, troopCap: troopCap, meritCap: meritCap, npcAge: npcAge,
    rollStats: rollStats, create: create, migrate: migrate, apply: apply, resolvePending: resolvePending,
    canStudy: canStudy, teacher: teacher, studyRate: studyRate, study: study, upkeep: upkeep, seclude: seclude,
    promoParts: promoParts, promote: promote, deathP: deathP, advance: advance, fixTime: fixTime,
    cityById: cityById, cityOf: cityOf, absNow: absNow, zhouOf: zhouOf, cityLabel: cityLabel, route: route, ownersAt: ownersAt,
    syncScan: syncScan, parseCn: parseCn,
    advStats: advStats, potAdd: potAdd, orgGood: orgGood, troopPay: troopPay, giftCost: giftCost, duelPlan: duelPlan, duel: duel, duelWu: duelWu,
    morale: morale, travelDays: travelDays, daysText: daysText, warsOpen: warsOpen, SEP: SEP, battlePlan: battlePlan, isLight: isLight, battle: battle, battleDays: battleDays,
    compact: compact, pool: pool, bgMoney: bgMoney, heirErr: heirErr, clanOf: clanOf, facFit: facFit, bridgeHint: bridgeHint, clanBans: clanBans, advMoney: advMoney, advEvents: advEvents, modelRec: modelRec, modelTip: modelTip, log: log, findItem: findItem, uniqMove: uniqMove, isExtra: isExtra, renameNpc: renameNpc
  };
})();
