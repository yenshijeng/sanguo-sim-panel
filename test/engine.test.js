/* 引擎測試：node test/engine.test.js
   在 vm 裡載入資料檔與 engine.js（不需要瀏覽器），跑創角、事件套用、研習、隱居、升遷、地圖、合戰。 */
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var root = path.join(__dirname, '..');
var FILES = ['ranks', 'stats', 'origins', 'adv', 'bg', 'start', 'timeline', 'map', 'wars', 'npcs', 'codex'].map(function (f) { return 'js/data/' + f + '.js'; }).concat(['js/engine.js']);
function load(seed) {
  var ctx = { console: console };
  ctx.window = ctx;
  /* 可重現的亂數 */
  var x = seed || 1;
  ctx.Math = Object.create(Math);
  ctx.Math.random = function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  vm.createContext(ctx);
  FILES.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); });
  return ctx.XX;
}
var n = 0, fail = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { fail++; console.log('✗ ' + name + '\n  ' + (e && e.message)); } }

var XX = load(7), E = XX.engine;
function fresh(origin) {
  var r = E.rollStats(origin || 'youxia');
  var s = E.create({ name: '測試', gender: '男', origin: origin || 'youxia', stats: r.stats, pot: r.pot, trait: '無' }, 'c1');
  return E.migrate(s);
}

t('固定頭像：名單上的人有圖檔、貂蟬依年齡換圖、玩家同名不套用', function () {
  var s = fresh('youxia');
  Object.keys(XX.NPC_IMG).forEach(function (n) {
    [0, 1].forEach(function (k) { [184, 186, 190, 195, 200].forEach(function (y) {
      s.time.year = y; var u = XX.npcImg(n, s, k);
      assert.strictEqual(/_(child|teen)/.test(u), !!XX.NPC_BORN[n] && y - XX.NPC_BORN[n] < 18, n + y);
      assert.ok(u && fs.existsSync(path.join(root, u.split('?')[0])), n + ' 缺圖 ' + u);
    }); });
  });
  Object.keys(XX.NPC_ALIAS).forEach(function (n) { assert.ok(XX.npcImg(n, s), n); });
  s.time.year = 184; assert.ok(/child/.test(XX.npcImg('貂蟬', s)));
  s.time.year = 185; assert.ok(/teen/.test(XX.npcImg('貂蟬', s)));
  s.time.year = 189; assert.ok(/teen/.test(XX.npcImg('貂蟬', s)));
  s.time.year = 190; assert.ok(!/child|teen/.test(XX.npcImg('貂蟬', s)));
  [[193, '_child'], [194, '_teen'], [198, '_teen'], [199, '']].forEach(function (x) {   /* 諸葛亮 181 年生 */
    s.time.year = x[0]; assert.strictEqual(XX.npcImg('諸葛亮', s), 'img/npc/zhugeliang' + x[1] + '.webp?v=1');
  });
  s.time.year = 188; assert.ok(/sunce_teen_f/.test(XX.npcImg('孫伯符', s, 1)));
  [[194, 'sunquan_child'], [195, 'sunquan_teen'], [199, 'sunquan_teen'], [200, 'sunquan'], [193, 'liuxie_child'], [194, 'liuxie_teen'], [199, 'liuxie'], [184, 'zhangliao_teen'], [187, 'zhangliao'], [184, 'lusu_child'], [185, 'lusu_teen'], [189, 'lusu_teen'], [190, 'lusu'], [187, 'chendeng_teen'], [188, 'chendeng'],
   [192, 'daqiao_child'], [193, 'daqiao_teen'], [198, 'daqiao'], [194, 'xiaoqiao_child'], [199, 'xiaoqiao_teen'], [200, 'xiaoqiao'], [185, 'caoren_teen'], [186, 'caoren'], [191, 'pangtong_child'], [192, 'pangtong_teen'], [196, 'pangtong_teen'], [197, 'pangtong']].forEach(function (x) {   /* 孫權 182、劉協 181、張遼 169、魯肅 172、陳登 170、大喬 180、小喬 182、曹仁 168、龐統 179 年生 */
    s.time.year = x[0]; assert.strictEqual(XX.npcImg({ sunquan: '孫權', liuxie: '劉協', zhangliao: '張遼', lusu: '魯肅', chendeng: '陳登', daqiao: '大喬', xiaoqiao: '小喬', caoren: '曹仁', pangtong: '龐統' }[x[1].split('_')[0]], s), 'img/npc/' + x[1] + '.webp?v=1');
  });
  s.time.year = 192; assert.ok(/liuxie_child_f/.test(XX.npcImg('漢獻帝', s, 1)));
  s.time.year = 190;
  s.npcs['貂蟬'] = { age: 16, ageAt: 190 }; assert.ok(/teen/.test(XX.npcImg('貂蟬', s)));
  assert.strictEqual(XX.npcImg('嚴敬', s), ''); assert.strictEqual(XX.npcImg('constructor', s), '');
  s.player.name = '曹操'; assert.strictEqual(XX.npcImg('曹操', s), '');
});

t('創角：遊俠在涿縣、184 年正月、有初始人物', function () {
  var s = fresh('youxia');
  assert.strictEqual(s.time.year, 184); assert.strictEqual(s.time.month, 1);
  assert.ok(/涿/.test(s.place)); assert.ok(s.npcs['秦三娘']);
  assert.strictEqual(E.morale(s), 60);
});
t('年號：184 正月是光和七年，十二月改元中平', function () {
  assert.ok(/^光和七年正月/.test(E.dateLabel(184, 1)));
  assert.ok(/^中平元年十二月/.test(E.dateLabel(184, 12)));
  assert.ok(/^建安元年/.test(E.dateLabel(196, 1)));
});
t('事件：錢與功績有每回合上限', function () {
  var s = fresh();
  var m0 = s.money;
  E.apply(s, [{ type: 'money', n: 999999 }, { type: 'merit', n: 999 }]);
  assert.strictEqual(s.money, m0 + E.cashCap(s));
  assert.strictEqual(s.merit, E.meritCap(s));
  assert.ok(/上限/.test(s.fix));
});
t('事件：lore「某事前提已破」把年表事件標成已破', function () {
  var s = fresh();
  E.apply(s, [{ type: 'lore', name: '長社火攻前提已破', text: '皇甫嵩已撤出潁川' }]);
  assert.ok(s.world.broken.indexOf('t184d') >= 0);
});
t('事件：不認識的 type 略過', function () {
  var s = fresh(); var r = E.apply(s, [{ type: 'xyz' }]); assert.strictEqual(r.skipped, 1);
});
t('研習：不超過天賦上限，時間前進', function () {
  var s = fresh(); var k = '武力';
  for (var i = 0; i < 10; i++) E.study(s, k, 12);
  assert.ok(s.player.stats[k] <= s.player.pot[k]);
  assert.ok(s.time.year >= 193);
});
t('隱居：扣家用、年齡增加', function () {
  var s = fresh(); var a0 = s.life.age;
  var r = E.seclude(s, 24, '統率');
  assert.strictEqual(r.months, 24); assert.strictEqual(s.life.age, a0 + 2);
});
t('升遷：功績不夠時不能升', function () {
  var s = fresh(); assert.strictEqual(E.promote(s), null);
  s.merit = E.needMerit(s); var r = E.promote(s); assert.ok(r && typeof r.ok === 'boolean');
});

/* ---------- 地圖 ---------- */
t('地圖：14 州、44 城、每城都走得到洛陽', function () {
  assert.strictEqual(XX.ZHOU.length, 14);
  assert.strictEqual(XX.CITIES.length, 44);
  XX.ZHOU.forEach(function (z) { assert.ok(XX.CITIES.some(function (c) { return c.z === z; }), z + ' 沒有城'); });
  XX.CITIES.forEach(function (c) { assert.ok(E.route(c.id, 'luoyang') > 0 || c.id === 'luoyang', c.n + ' 走不到洛陽'); });
  XX.ROADS.forEach(function (r) { assert.ok(E.cityById(r[0]) && E.cityById(r[1]), '路連到不存在的城：' + r); });
});
t('地圖：劇情地名對到城', function () {
  var cases = { '幽州涿郡涿縣': 'zhuo', '涿縣城門': 'zhuo', '潁川郡陽翟': 'xu', '冀州鉅鹿郡': 'julu', '冀州・廣宗前線': 'julu', '徐州東海郡朐縣': 'xiapi',
    '汝南郡平輿': 'runan', '涼州金城郡': 'jincheng', '赤壁江面': 'jiangxia', '荊州': 'xiangyang', '某個不知名的山村': null };
  Object.keys(cases).forEach(function (p) { var c = E.cityOf(p); assert.strictEqual(c ? c.id : null, cases[p], p); });
});
t('地圖：出身的起點都對得到城', function () {
  XX.ORIGINS.forEach(function (o) { assert.ok(E.cityOf(o.place), o.name + '：' + o.place); });
});
t('地圖：雍州＝關中三輔，194 年前算司隸；河西屬涼州', function () {
  var s = fresh(), c = E.cityById('changan');
  assert.strictEqual(E.zhouOf(c, s), '司隸');
  s.time.year = 195; assert.strictEqual(E.zhouOf(c, s), '雍州');
  assert.strictEqual(E.zhouOf(E.cityById('wuwei'), s), '涼州');
  assert.strictEqual(E.cityOf('雍州五丈原').id, 'chencang');
  assert.strictEqual(E.cityOf('雍州').id, 'changan');
});
t('地圖：勢力歸屬隨年月改變', function () {
  assert.strictEqual(E.ownersAt(184, 1).julu, '漢');
  assert.strictEqual(E.ownersAt(184, 3).julu, '黃巾');
  assert.strictEqual(E.ownersAt(200, 1).xu, '曹操');
  assert.strictEqual(E.ownersAt(221, 1).xu, '魏');
  assert.strictEqual(E.ownersAt(230, 1).moling, '吳');
  var own = E.ownersAt(234, 8);
  XX.CITIES.forEach(function (c) { assert.ok(own[c.id], c.n + ' 沒有歸屬'); assert.ok(XX.OWNER_COLOR[own[c.id]], '沒有顏色：' + own[c.id]); });
  for (var y = 184; y <= 234; y++) { var o = E.ownersAt(y, 6); Object.keys(o).forEach(function (k) { assert.ok(XX.OWNER_COLOR[o[k]], y + ' 沒有顏色：' + o[k]); }); }
});
t('大戰資料：都對得到年表與城', function () {
  Object.keys(XX.WARS).forEach(function (id) {
    assert.ok(XX.TIMELINE.some(function (e) { return e.id === id; }), id + ' 不在年表');
    assert.ok(E.cityById(XX.WARS[id].city), id + ' 城不存在');
    assert.ok(XX.TERRAINS.indexOf(XX.WARS[id].t) >= 0, id + ' 地形');
  });
});

/* ---------- 合戰 ---------- */
t('兵力折損也要玩家確認：確認才扣，按沒有不扣', function () {
  var s = fresh(); s.troops = 30;
  E.apply(s, [{ type: 'troops', n: -5, why: '逃散' }]);
  assert.strictEqual(s.troops, 30);
  var k = s.pending.length - 1; assert.strictEqual(s.pending[k].e.n, -5);
  E.resolvePending(s, k, true); assert.strictEqual(s.troops, 25);
  E.apply(s, [{ type: 'troops', n: -9 }]); E.resolvePending(s, s.pending.length - 1, false);
  assert.strictEqual(s.troops, 25);
  E.apply(s, [{ type: 'troops', n: -99 }]); E.resolvePending(s, s.pending.length - 1, true);
  assert.strictEqual(s.troops, 0);
  var n = s.pending.length; E.apply(s, [{ type: 'troops', n: -3 }]); assert.strictEqual(s.pending.length, n);
});
t('出征：只帶一部分兵，留下的不折損；foe 事件可報整個戰場的兵力', function () {
  for (var i = 0; i < 30; i++) {
    var s = fresh(); s.troops = 3000; s.money = 100000;
    var r = E.battle(s, { foe: { name: '黃巾守門賊', n: 500, tong: 45, wu: 45 }, take: 500, tac: 'charge' });
    assert.strictEqual(r.n, 500); assert.ok(r.loss <= 500); assert.strictEqual(s.troops, 3000 - r.loss); assert.ok(s.troops >= 2500);
  }
  var s2 = fresh(); s2.troops = 3000;
  assert.strictEqual(E.battlePlan(s2, { foe: { name: 'a', n: 500, tong: 45, wu: 45 }, take: 99999 }).n, 3000);   /* 帶超過手下就是全軍 */
  assert.ok(E.battlePlan(s2, { foe: { name: 'a', n: 500, tong: 45, wu: 45 }, take: 300 }).p < E.battlePlan(s2, { foe: { name: 'a', n: 500, tong: 45, wu: 45 } }).p);
  E.apply(s2, [{ type: 'foe', name: '廣宗黃巾', n: 800, all: 150000, q: '尋常' }]); assert.ok(s2.foe.n === 800 && s2.foe.all === 150000);
  E.apply(s2, [{ type: 'foe', name: '山賊', n: 300, all: 100 }]); assert.ok(s2.foe.n === 300 && !s2.foe.all);   /* all 比 n 小就不算 */
});
t('手動校正時間：只能往後、照常觸發大事、不發俸祿、上限有效', function () {
  var s = fresh(); s.office = '縣令'; s.rank = 5; var m0 = s.money, y0 = s.time.year * 12 + s.time.month;
  assert.strictEqual(E.fixTime(s, 'day', 0), null); assert.strictEqual(E.fixTime(s, 'day', -3), null); assert.strictEqual(E.fixTime(s, 'year', 1), null);
  var f = E.fixTime(s, 'month', 99);
  assert.strictEqual(s.time.year * 12 + s.time.month, y0 + 12);
  assert.ok(f.length > 0); assert.ok(s.money <= m0); assert.ok(!s.noPay);
  assert.ok(/手動修正/.test(JSON.stringify(s.log))); assert.ok(/往後校正/.test(s.fix));
  var s2 = fresh(); s2.office = '縣令'; s2.rank = 5; var n0 = s2.money; E.advance(s2, 'month', 2); assert.ok(s2.money > n0);
});
t('出征：沒兵不能打', function () { var s = fresh(); s.troops = 0; assert.strictEqual(E.battle(s, { foe: { name: '賊', n: 100, tong: 40, wu: 40 } }), null); });
t('出征：自訂戰事會算傷亡、功績、士氣，時間過一個月', function () {
  var s = fresh(); s.troops = 500; s.money = 100000; var m0 = s.time.month;
  var r = E.battle(s, { foe: { name: '黃巾流寇', n: 500, tong: 40, wu: 45 }, t: '平原', tac: 'front' });
  assert.ok(r && XX.TIMELINE && ['大勝', '小勝', '小敗', '大敗'].indexOf(r.grade) >= 0);
  assert.strictEqual(s.troops, 500 - r.loss);
  assert.ok(r.merit >= 0 && s.merit === r.merit);
  assert.notStrictEqual(s.morale, 60);
  assert.strictEqual(s.time.month, m0 + 1);
});
t('出征：勝算隨兵力與對手變化', function () {
  var s = fresh(); s.troops = 1000;
  var weak = E.battlePlan(s, { foe: { name: 'a', n: 300, tong: 35, wu: 40 } }).p;
  var strong = E.battlePlan(s, { foe: { name: 'b', n: 3000, tong: 85, wu: 85 } }).p;
  assert.ok(weak > 0.8 && strong < 0.2, weak + ' / ' + strong);
});
t('出征：地形與戰法有影響（堅守守城較強、衝陣看武力）', function () {
  var s = fresh(); s.troops = 1000; var foe = { name: 'x', n: 1000, tong: 60, wu: 60 };
  var hold = E.battlePlan(s, { foe: foe, t: '城池（守）', tac: 'hold' }).p, atk = E.battlePlan(s, { foe: foe, t: '城池（攻）', tac: 'front' }).p;
  assert.ok(hold > atk);
  s.player.stats['武力'] = 95; var c1 = E.battlePlan(s, { foe: foe, t: '平原', tac: 'charge' }).p;
  s.player.stats['武力'] = 30; var c2 = E.battlePlan(s, { foe: foe, t: '平原', tac: 'charge' }).p;
  assert.ok(c1 > c2);
});
t('出征：參加演義大戰，大局照演義就照常發生', function () {
  var s = fresh(); s.troops = 300; s.time.month = 4; s.place = '豫州潁川長社';
  var open = E.warsOpen(s); assert.ok(open.some(function (w) { return w.id === 't184d' && w.near; }), JSON.stringify(open.map(function (w) { return w.id; })));
  var r = E.battle(s, { war: 't184d', side: 0, tac: 'raid' });
  assert.ok(r.war && r.war.name === '長社火攻');
  assert.strictEqual(r.war.won, true); assert.strictEqual(r.war.broken, false);
  assert.ok(!E.isBroken(s, { id: 't184d' }));
  E.advance(s, 'month', 2);
  var line = s.world.news.filter(function (x) { return /長社火攻/.test(x); })[0];
  assert.ok(line && !/前提「/.test(line) && /夜縱大火/.test(line), line);
});
/* 大局偏離演義：大軍站在演義敗方，換種子重打到翻盤為止 */
function flipped(war, side, troops, month, place) {
  for (var k = 1; k < 400; k++) {
    var X = load(1000 + k).engine, r0 = X.rollStats('youxia'), s = X.migrate(X.create({ name: 'a', gender: '男', origin: 'youxia', stats: r0.stats, pot: r0.pot, trait: '無' }, 'c'));
    s.troops = troops; s.time.month = month; s.place = place; s.player.stats['統率'] = 90;
    var r = X.battle(s, { war: war, side: side, tac: 'front' });
    if (r.war.broken) return { X: X, s: s, r: r };
  }
  throw new Error('找不到翻盤的一局');
}
t('出征：大局偏離演義時事件前提已破，觸發時帶上大局結果', function () {
  var o = flipped('t184d', 1, 60000, 4, '豫州潁川長社'), X = o.X, s = o.s;
  assert.ok(X.isBroken(s, { id: 't184d' })); assert.strictEqual(o.r.war.won, true);
  X.advance(s, 'month', 2);
  var line = s.world.news.filter(function (x) { return /長社火攻/.test(x); })[0];
  assert.ok(line && /前提「/.test(line) && /大局/.test(line), line);
});
t('參戰改變大局後，之後照常觸發的事件會提醒以當下局勢為準', function () {
  var o = flipped('t184f', 1, 80000, 9, '冀州鉅鹿郡廣宗'), X = o.X, s = o.s, f = o.r.fired;
  while (s.time.year * 12 + s.time.month < 184 * 12 + 12) f = f.concat(X.advance(s, 'month', 1));
  var gz = f.filter(function (x) { return x.id === 't184f'; })[0], gy = f.filter(function (x) { return x.id === 't184h'; })[0];
  assert.ok(gz && gz.broken && gz.res, '廣宗之戰要帶大局結果');
  assert.ok(gy && !gy.broken && gy.prior.indexOf('張角病死・廣宗大捷') >= 0, '改元中平要提醒先前大事已改變');
  assert.ok(s.world.news.some(function (n) { return n.indexOf('改元中平') >= 0 && n.indexOf('以當下局勢為準') >= 0; }));
});
t('出征：16 人幫官軍打廣宗，張角病死・廣宗大捷照常觸發', function () {
  var s = fresh(); s.troops = 16; s.time.month = 9; s.place = '冀州鉅鹿郡廣宗';
  var f = E.battle(s, { war: 't184f', side: 0, tac: 'front' }).fired; f = f.concat(E.advance(s, 'month', 1));
  var gz = f.filter(function (x) { return x.id === 't184f'; })[0];
  assert.ok(gz && !gz.broken, JSON.stringify(gz));
});
t('進階開局：幽州義勇不提幽州募兵榜與程遠志', function () {
  var txt = fs.readFileSync(path.join(root, 'js/data/adv.js'), 'utf8').match(/'幽州義勇'[\s\S]*?events:[^\n]*/)[0];
  assert.ok(!/招募榜|程遠志/.test(txt), txt);
});
t('士氣：morale 事件會改變士氣，確認折損也會掉士氣', function () {
  var s = fresh(); s.troops = 100; s.morale = 60;
  E.apply(s, [{ type: 'morale', n: 8, why: '犒賞' }]); assert.strictEqual(s.morale, 68);
  E.apply(s, [{ type: 'morale', n: -40 }]); assert.strictEqual(s.morale, 53, '單次上限 15');
  E.apply(s, [{ type: 'troops', n: -50, why: '逃散' }]);
  E.resolvePending(s, s.pending.length - 1, true);
  assert.strictEqual(s.troops, 50); assert.ok(s.morale < 53, '折半要掉士氣：' + s.morale);
});
t('接受比現在低的官職不會降級，改成以原職兼領', function () {
  var s = fresh(); s.rank = 6; s.office = '太守';
  E.apply(s, [{ type: 'offer', from: '談文擢', kind: '招攬', post: '中郎將府屬官' }]);
  var msg = E.resolvePending(s, s.pending.length - 1, true);
  assert.strictEqual(s.rank, 6); assert.strictEqual(s.office, '太守'); assert.strictEqual(s.lord, '談文擢');
  assert.ok(/兼領/.test(msg), msg);
});
t('來自玩家自己的 offer 會被略過，主公不會變成自己', function () {
  var s = fresh(); var me = s.player.name, n0 = s.pending.length;
  E.apply(s, [{ type: 'offer', from: me, kind: '授官', post: '中郎將' }]);
  assert.strictEqual(s.pending.length, n0); assert.notStrictEqual(s.lord, me);
});
t('平衡：名望一回合最多 +10；招攬跳兩階以上只升一階（試守）；foe 事件記下敵情、出征後用掉', function () {
  var s = fresh(); var f0 = s.fame;
  E.apply(s, [{ type: 'fame', n: 10 }, { type: 'fame', n: 10 }, { type: 'fame', n: 5 }]); assert.strictEqual(s.fame, f0 + 10);
  s.rank = 0; s.office = '';
  E.apply(s, [{ type: 'offer', from: '某太守', kind: '授官', post: '將軍' }]);
  E.resolvePending(s, s.pending.length - 1, true);
  assert.strictEqual(s.rank, 1); assert.ok(/試守/.test(s.office), s.office);
  E.apply(s, [{ type: 'foe', name: '黑山賊', lead: '張燕部將', n: 800, q: '精銳' }]);
  assert.ok(s.foe && s.foe.n === 800 && s.foe.q === 2);
  s.troops = 300; E.battle(s, { foe: { name: '黑山賊', n: 800, tong: 68, wu: 66 } }); assert.ok(!s.foe);
});
t('有官職每月領俸祿；舊存檔的神射描述會換成新版', function () {
  var s = fresh(); s.rank = 3; s.office = '軍司馬'; var m0 = s.money;
  E.advance(s, 'month', 2); assert.strictEqual(s.money, m0 + XX.SALARY[3] * 2);
  s.player.trait = '神射'; s.player.traitDesc = '百步穿楊，箭無虛發'; E.migrate(s);
  assert.ok(/不是箭箭必中/.test(s.player.traitDesc), s.player.traitDesc);
});
t('一次性補救：舊版招攬降級與主公變成自己，會依紀事恢復', function () {
  var s = fresh(); var me = s.player.name;
  s.log.push({ t: '', s: '升遷成功，晉為太守・中郎將（中郎將）！' });
  s.log.push({ t: '', s: '接受談文擢的招攬，出任中郎將府屬官（郡丞・都尉）。' });
  s.rank = 4; s.office = '中郎將府屬官'; s.lord = me; delete s.fixDemote;
  E.migrate(s);
  assert.strictEqual(s.rank, 5); assert.strictEqual(s.office, '中郎將'); assert.strictEqual(s.lord, '談文擢');
  assert.ok(/官階恢復/.test(s.fix || ''));
  s.rank = 4; E.migrate(s); assert.strictEqual(s.rank, 4, '只跑一次');
  var n = fresh(); assert.ok(n.fixDemote && n.rank === 0, '新局不受影響');
});
t('官職對階：看官名的尾巴，屬官不照上司算；文武判斷', function () {
  var T = { '大將軍掾': 2, '將軍府長史': 4, '車騎將軍長史': 4, '太守府主簿': 2, '刺史別駕': 4, '中郎將府屬官': 3, '司隸校尉': 6, '討虜將軍': 6,
    '前將軍': 7, '大將軍': 8, '丞相': 8, '太尉': 8, '廷尉': 7, '安喜縣尉': 2, '洛陽北部尉': 2, '騎都尉': 4, '別部司馬': 3, '軍候': 2, '屯長': 1,
    '曲長': 2, '什長': 1, '渠帥': 3, '小帥': 1, '尚書令': 6, '洛陽令': 3, '郡府軍候': 2, '尚書府令史': 2, '軍師中郎將': 5, '帳下親兵': -1 };
  Object.keys(T).forEach(function (k) { assert.strictEqual(E.postTier(k), T[k], k); });
  XX.RANK_MIL.forEach(function (n, i) { if (i) assert.strictEqual(E.postTier(n), i, n); });
  XX.RANK_CIV.forEach(function (n, i) { if (i) assert.strictEqual(E.postTier(n), i, n); });
  var s = fresh(); s.office = '將軍府長史'; assert.ok(!E.isMil(s)); s.office = '軍司馬'; assert.ok(E.isMil(s));
});
t('認不出的官名不白升；試守升到本階就真除；隱居與黃巾頭銜不領俸', function () {
  var s = fresh(); s.rank = 3; s.office = '縣令';
  E.apply(s, [{ type: 'offer', kind: '招攬', from: '某甲', post: '帳下親隨' }]); E.resolvePending(s, 0, true);
  assert.strictEqual(s.rank, 3, '不白升');
  s = fresh(); s.rank = 1; s.office = '亭長';
  E.apply(s, [{ type: 'offer', kind: '授官', from: '朝廷', post: '騎都尉' }]); E.resolvePending(s, 0, true);
  assert.strictEqual(s.rank, 2); assert.strictEqual(s.office, '騎都尉（試守）');
  var up = function () { s.merit = 9999; for (var i = 0; i < 400; i++) { var r0 = s.rank; s.merit = 9999; E.promote(s, 'mil'); if (s.rank > r0) return; } };
  up(); assert.strictEqual(s.rank, 3); assert.strictEqual(s.office, '騎都尉（試守）');
  up(); assert.strictEqual(s.rank, 4); assert.strictEqual(s.office, '騎都尉', '真除');
  up(); assert.strictEqual(s.office, '中郎將');
  s = fresh(); s.rank = 3; s.office = '渠帥'; var m0 = s.money; E.advance(s, 'month', 2); assert.strictEqual(s.money, m0, '黃巾不領俸');
  s = fresh(); s.rank = 3; s.office = '縣令'; s.money = 0; E.seclude(s, 2); assert.strictEqual(s.money, 0, '隱居不領俸');
});
t('出身決定五維起點與上限；進階創角照出身給基礎值', function () {
  var a = E.advStats('qishou', {}), b = E.advStats('hanmen', {});
  assert.ok(a.stats['武力'] > b.stats['武力'] && b.stats['智力'] > a.stats['智力']);
  assert.strictEqual(a.pot['武力'] - a.stats['武力'], 25); assert.strictEqual(a.pot['政治'] - a.stats['政治'], 15);
  assert.deepStrictEqual(Array.from(E.orgGood('qishou')), ['武力', '統率']);
  var hi = 0, lo = 0; for (var i = 0; i < 200; i++) { var r = E.rollStats('youxia'); hi += r.pot['武力'] - r.stats['武力']; lo += r.pot['政治'] - r.stats['政治']; }
  assert.ok(hi / 200 > lo / 200 + 6, '本業的成長空間比較大');
});
t('軍餉：每月扣，有官職只貼零頭；發不出來逃兵掉士氣；屯田打六折', function () {
  var s = fresh(); s.troops = 100; s.money = 5000; E.advance(s, 'month', 1);
  assert.strictEqual(s.money, 5000 - 1500, '布衣養私兵每兵 15');
  s = fresh(); s.rank = 2; s.office = '軍候'; s.troops = 900; s.money = 0; E.advance(s, 'month', 1);
  assert.strictEqual(s.money, XX.SALARY[2] - 450, '有官職貼 15×√900');
  s = fresh(); s.troops = 100; s.money = 0; E.advance(s, 'month', 1);
  assert.strictEqual(s.troops, 95); assert.ok(s.morale < 60 && /軍餉發不出來/.test(s.fix || ''));
  s = fresh(); s.player.trait = '屯田'; s.troops = 100; s.money = 5000; E.advance(s, 'month', 1); assert.strictEqual(s.money, 5000 - 900);
});
t('實戰成長變慢：高數值難漲；升遷打點花錢換成功率；束脩換研習速度', function () {
  var s = fresh(); s.player.stats['武力'] = 80; s.player.pot['武力'] = 84; var n = 0;
  for (var i = 0; i < 400; i++) { s.player.stats['武力'] = 80; n += E.apply(s, [{ type: 'exp', stat: '武力' }]) && s.player.stats['武力'] > 80 ? 1 : 0; }
  assert.ok(n < 60, '80/84 時四百次只該漲幾十次，實際 ' + n);
  s = fresh(); s.merit = 9999; s.money = 100000;
  var p0 = E.promoParts(s, 'mil', 0).rate, p2 = E.promoParts(s, 'mil', 2);
  assert.strictEqual(p2.rate, Math.min(95, p0 + 12)); assert.strictEqual(p2.cost, XX.SALARY[1] * 10);
  E.promote(s, 'mil', 2); assert.ok(s.money <= 100000 - XX.SALARY[1] * 10);
  s.money = 0; assert.strictEqual(E.promoParts(s, 'mil', 2).gift, 0, '沒錢不能打點');
  s = fresh(); s.money = 10000; var r0 = E.studyRate(s, '政治'), r1 = E.studyRate(s, '政治', true);
  assert.ok(Math.abs(r1 / r0 - 1.3) < 0.01); var x = E.study(s, '政治', 2, true); assert.strictEqual(x.fee, XX.TUTOR_FEE * 2); assert.ok(s.money <= 10000 - x.fee);
});
t('單挑由面板判定：名將武力照表、勝算看武力差、多打一更難、結果寫進訊息', function () {
  var s = fresh(); s.player.stats['武力'] = 67;
  E.apply(s, [{ type: 'duel', name: '龐德', wu: 60 }]);
  var p = s.pending[s.pending.length - 1]; assert.strictEqual(p.kind, 'duel'); assert.strictEqual(p.e.wu, 92, 'AI 寫弱也照表');
  assert.ok(E.duelPlan(s, p.e).p <= 0.02 + 1e-9);
  assert.ok(E.duelPlan(s, { wu: 67, n: 1 }).p === 0.5 && E.duelPlan(s, { wu: 67, n: 2 }).p < 0.2);
  assert.strictEqual(E.duelWu('無名校尉', 99), 88);
  var win = 0; for (var i = 0; i < 300; i++) { var z = fresh(); z.player.stats['武力'] = 67; if (E.duel(z, { name: '龐德', wu: 92, n: 2 }).win) win++; }
  assert.ok(win < 20, '67 打龐德加閻行幾乎不可能贏，實際 ' + win + '/300');
  var m = E.resolvePending(s, s.pending.length - 1, true); assert.ok(/^【單挑】/.test(m) && /不要再送 hurt/.test(m));
  E.apply(s, [{ type: 'duel', name: '管亥', wu: 82 }]); assert.ok(/^【避戰】/.test(E.resolvePending(s, s.pending.length - 1, false)));
});
t('傷勢會自然好轉；瀕死可以隱居養傷但專心項目沒進度', function () {
  var s = fresh(); s.hurt = '瀕死'; s.money = 99999;
  E.advance(s, 'month', 2); assert.strictEqual(s.hurt, '瀕死');
  E.advance(s, 'month', 1); assert.strictEqual(s.hurt, '重傷'); assert.ok(/重傷/.test(s.fix || ''));
  assert.ok(E.canStudy(s) === '');
  s = fresh(); s.hurt = '瀕死'; s.money = 99999; var z0 = s.player.stats['政治'];
  var r = E.seclude(s, 2, '政治'); assert.strictEqual(s.hurt, '重傷'); assert.strictEqual(r.after, z0, '瀕死期間沒有進度');
  s = fresh(); s.hurt = '重傷'; s.money = 99999; E.seclude(s, 4, ''); assert.strictEqual(s.hurt, '無', '靜養四個月：重傷→輕傷→無，不和自然好轉重複算');
  assert.ok(/傷勢規則/.test(JSON.stringify(E.compact(fresh()))));
  s = fresh(); s.time = { year: 184, month: 1, day: 1, shi: '辰' }; var k0 = s.player.stats['政治'], p0 = s.sprog['政治'] || 0;
  var xr = E.study(s, '政治', 'xun'); assert.strictEqual(xr.label, '一旬'); assert.strictEqual(s.time.day, 11); assert.strictEqual(s.time.month, 1);
  assert.ok(s.player.stats['政治'] + (s.sprog['政治'] || 0) > k0 + p0, '一旬有進度');
  E.study(s, '政治', 'xun'); E.study(s, '政治', 'xun'); assert.strictEqual(s.time.month, 2, '三旬滿一個月'); assert.strictEqual(s.time.day, 1);
  s.money = 99999; x = E.study(s, '政治', 'xun', true); assert.strictEqual(x.fee, Math.round(XX.TUTOR_FEE / 3));
  s = fresh(); s.hurt = '重傷'; s.money = 99999; E.study(s, '政治', 3); assert.strictEqual(s.hurt, '輕傷', '研習三個月只好一級，不重複算');
});
t('劇情對帳：中文數字', function () {
  [['四百六十', 460], ['四百六', 460], ['三千五百', 3500], ['三千五', 3500], ['一萬二', 12000], ['十二', 12], ['一百零五', 105], ['兩千', 2000], ['二十', 20], ['480', 480]].forEach(function (x) { assert.strictEqual(E.parseCn(x[0]), x[1], x[0]); });
});
t('劇情對帳：兵數與傷勢寫了卻沒送事件時跳卡，照面板會請 AI 更正且不再追問', function () {
  var s = fresh(); s.rank = 3; s.troops = 500; s.hurt = '瀕死';
  var story = '王猛說：攻城時折了二十幾個，弟兄們拼死把你搶回來，又折了十來個。現在還有四百六十多人。\n到了九月初，你終於能下床走幾步，但胸口還隱隱作痛。';
  var it = E.syncScan(s, story, ['time', 'money']);
  assert.ok(it && it.length === 2); assert.strictEqual(it[0].to, 460); assert.strictEqual(it[1].to, '重傷');
  var i = s.pending.length - 1; assert.strictEqual(s.pending[i].kind, 'sync');
  E.resolvePending(s, i, true); assert.strictEqual(s.troops, 460); assert.strictEqual(s.hurt, '重傷');
  s = fresh(); s.rank = 3; s.troops = 500; E.syncScan(s, story, ['hurt']);
  E.resolvePending(s, s.pending.length - 1, false); assert.strictEqual(s.troops, 500); assert.ok(/四百|460/.test(s.fix || '') && /面板為準/.test(s.fix));
  assert.strictEqual(E.syncScan(s, story, ['hurt']), null, '同一個數字照面板後不再追問');
  s = fresh(); s.rank = 3; s.troops = 500;
  assert.strictEqual(E.syncScan(s, story, ['troops', 'hurt']), null, '這回合送過事件就不比');
  assert.strictEqual(E.syncScan(s, '城頭的黃巾還有三千多人，你的部下嚴陣以待。', []), null, '敵軍人數不算');
  assert.strictEqual(E.syncScan(s, '弟兄們清點下來，還有四百九十多人。', []), null, '差距小不問');
  s.office = '都尉（試守）'; var v = E.syncScan(s, '你皺眉：「八月攻城時還有四百六十多，怎麼現在還多了？」\n他頓了頓，又說：「都尉，這四百八十多人裡，能打的大概三百出頭。」', []);
  assert.ok(v && v[0].to === 480, '實際案例：旁人稱都尉、這四百八十多人裡');
  assert.strictEqual(E.syncScan(s, '黃巾那邊，這三千多人裡多半是饑民。', []), null, '這N人指敵軍不算');
  s = fresh(); s.rank = 3; s.troops = 500; s.office = '都尉'; E.apply(s, [{ type: 'troops', n: -5, why: '傷病' }]);
  var w = E.syncScan(s, '到了二月底，王猛來報：「都尉，點完了。現在還有四百七十八人。」', ['troops']);
  assert.ok(w && w[0].after === 495, '送了 -5 仍與劇情不符要問');
  E.resolvePending(s, s.pending.findIndex(function (p) { return p.kind === 'sync'; }), true);
  assert.strictEqual(s.troops, 478); assert.ok(!s.pending.some(function (p) { return p.kind === 'troops'; }), '折損卡一併清掉');
  s.troops = 500; s.pending = []; E.apply(s, [{ type: 'troops', n: -22 }]); assert.strictEqual(E.syncScan(s, '現在還有四百七十八人，弟兄們士氣不錯。', ['troops']), null, '折損確認後就對得上');
  s.pending = []; s.syncNo = {};
  assert.ok(E.syncScan(s, '王猛拿著名冊點過去：「都尉，點完了。現在還有四百八十三人。」', []), '實際案例：點名 483、面板 500 要問');
  s.hurt = '無'; assert.strictEqual(E.syncScan(s, '張飛受了重傷，被抬下陣去。', []), null, '別人的傷不算');
});
t('特技有面板效果：仁德兵馬上限、鬼謀奇襲、理財俸祿、練兵士氣', function () {
  var s = fresh(), c0 = E.troopCap(s); s.player.trait = '仁德'; assert.strictEqual(E.troopCap(s), Math.round(c0 * 1.2));
  s = fresh(); s.troops = 500; var o = { foe: { name: 'a', n: 500, tong: 60, wu: 60 }, tac: 'raid' }, a = E.battlePlan(s, o).p; s.player.trait = '鬼謀'; assert.ok(E.battlePlan(s, o).p > a);
  s = fresh(); s.player.trait = '理財'; s.rank = 3; s.office = '縣令'; var m0 = s.money; E.advance(s, 'month', 1); assert.strictEqual(s.money, m0 + Math.round(XX.SALARY[3] * 1.3));
  s = fresh(); s.player.trait = '練兵'; s.morale = 60; E.advance(s, 'month', 4); assert.strictEqual(s.morale, 70);
  XX.TRAITS.forEach(function (t) { if (t.name !== '無') assert.ok(t.tip, t.name + ' 要有面板效果說明'); });
});
t('出征：大戰不在時間窗內就不能參加', function () {
  var s = fresh(); s.troops = 300;
  assert.ok(!E.warsOpen(s).some(function (w) { return w.id === 't200d'; }));
});
t('出征：統計 2000 場，大致合理（同等兵力勝率約一半、大敗會受傷）', function () {
  var X = load(99).engine, wins = 0, dead = 0, hurt = 0;
  for (var i = 0; i < 2000; i++) {
    var r0 = X.rollStats('youxia'), s = X.migrate(X.create({ name: 'a', gender: '男', origin: 'youxia', stats: r0.stats, pot: r0.pot, trait: '無' }, 'c'));
    s.player.stats['統率'] = 60; s.player.stats['武力'] = 60; s.troops = 1000;
    var r = X.battle(s, { foe: { name: 'x', n: 1000, tong: 60, wu: 60 }, t: '平原', tac: 'front' });
    if (r.win) wins++; if (r.died) dead++; if (r.hurt) hurt++;
  }
  assert.ok(wins > 800 && wins < 1200, 'wins ' + wins);
  assert.ok(hurt > 200 && hurt < 900, 'hurt ' + hurt);
  assert.strictEqual(dead, 0);
});
t('出征：小規模剿賊的功績打折，不會兩仗就升官', function () {
  var X = load(5).engine, tot = 0;
  for (var i = 0; i < 200; i++) {
    var r0 = X.rollStats('youxia'), s = X.migrate(X.create({ name: 'a', gender: '男', origin: 'youxia', stats: r0.stats, pot: r0.pot, trait: '無' }, 'c'));
    s.rank = 2; s.troops = 34;
    tot += X.battle(s, { foe: { name: 'x', n: 34, tong: 35, wu: 40 }, t: '平原', tac: 'front' }).merit;
  }
  assert.ok(tot / 200 < 10, 'avg ' + tot / 200);
});
t('遊俠開場不提幽州出榜募兵（三月才詔令募義勇）', function () {
  var o = XX.ORIGINS.filter(function (x) { return x.id === 'youxia'; })[0];
  assert.ok(!/招募|募兵|出榜/.test(o.hook), o.hook);
});
function warFlip(seed, troops, side, war, place, month) {
  var X = load(seed).engine, flip = 0, N = 2000;
  for (var i = 0; i < N; i++) {
    var r0 = X.rollStats('youxia'), s = X.migrate(X.create({ name: 'a', gender: '男', origin: 'youxia', stats: r0.stats, pot: r0.pot, trait: '無' }, 'c'));
    s.troops = troops; s.time.month = month; s.place = place; s.player.stats['統率'] = 70;
    var r = X.battle(s, { war: war, side: side, tac: 'front' });
    var histWin = (side === XX.WARS[war].win);
    if (r.war.won !== histWin) flip++;
  }
  return flip / N;
}
t('出征：16 人參加廣宗大捷幾乎不改大局；數千人才有明顯影響', function () {
  var small = warFlip(11, 16, 0, 't184f', '冀州鉅鹿郡廣宗', 9), smallY = warFlip(12, 16, 1, 't184f', '冀州鉅鹿郡廣宗', 9);
  var big = warFlip(13, 8000, 0, 't184f', '冀州鉅鹿郡廣宗', 9);
  console.log('  廣宗翻盤率：16 人官軍 ' + (small * 100).toFixed(1) + '%、16 人黃巾 ' + (smallY * 100).toFixed(1) + '%、8000 人官軍 ' + (big * 100).toFixed(1) + '%');
  assert.ok(small < 0.01 && smallY < 0.01, small + ' / ' + smallY);
  assert.ok(big > 0.05 && big < 0.4, String(big));
});
t('出征：小衝突只花一兩日，千人以上一個月', function () {
  var s = fresh(); s.troops = 22; var m0 = s.time.month, d0 = s.time.day;
  var r = E.battle(s, { foe: { name: '黃巾', n: 30, tong: 40, wu: 45 }, t: '平原', tac: 'front' });
  assert.strictEqual(r.days, 2); assert.strictEqual(s.time.month, m0); assert.strictEqual(s.time.day, d0 + 2);
  assert.strictEqual(E.battleDays(20, 25), 1); assert.strictEqual(E.battleDays(300, 300), 10); assert.strictEqual(E.battleDays(400, 400), 15);
  assert.strictEqual(E.battleDays(600, 600), 30); assert.strictEqual(E.battleDays(16, 0, true), 30);
});
t('出征：400 打 50 折損很少、兩日打完；以少打多殺不了多少人', function () {
  var foe = { name: '羌人山寨', n: 50, tong: 55, wu: 55 }, mx = 0, mn = 99;
  for (var i = 0; i < 300; i++) {
    var s = fresh(); s.troops = 400; s.player.stats['統率'] = 70; s.player.stats['武力'] = 70;
    var r = E.battle(s, { foe: foe, t: '山地', tac: ['front', 'raid', 'hold', 'charge'][i % 4] });
    assert.ok(r.p >= 85 && r.days === 2 && !r.gone); if (!r.win) { assert.ok(r.loss <= 45); continue; } mx = Math.max(mx, r.loss); mn = Math.min(mn, r.foeLoss);
    assert.ok(r.foeLoss <= 50 && r.loss < r.foeLoss);
  }
  assert.ok(mx <= 13 && mn >= 30, mx + '/' + mn);
  for (i = 0; i < 300; i++) {
    s = fresh(); s.troops = 50; r = E.battle(s, { foe: { name: '賊', n: 1000, tong: 55, wu: 55 } });
    assert.ok(r.p >= 1 && r.p <= 5); if (!r.win) assert.ok(r.foeLoss <= 13, '五十人殺不了上百人');
  }
  s = fresh(); s.troops = 500; assert.ok(E.battlePlan(s, { foe: { name: '賊', n: 500, tong: 1, wu: 1 } }).p <= 0.95);
});
t('出征：輕騎正面打只能擊退，奇襲才截得住；AI 沒標也看得出來', function () {
  var s = fresh(); E.apply(s, [{ type: 'foe', name: '羌人先遣哨騎', n: 50, q: '尋常' }]); assert.ok(s.foe.light);
  E.apply(s, [{ type: 'foe', name: '羌人前部', n: 50, k: '輕騎' }]); assert.ok(s.foe.light);
  E.apply(s, [{ type: 'foe', name: '黃巾賊眾', n: 50 }]); assert.ok(!s.foe.light);
  E.apply(s, [{ type: 'foe', name: '黃巾流寇', n: 50, lead: '無' }]); assert.strictEqual(s.foe.lead, '', '主將寫「無」當作沒有');
  function run(tac, wit, n, i) { var s = fresh(); s.troops = n; s.player.trait = '無'; s.player.stats['智力'] = wit; return E.battle(s, { foe: { name: '羌人哨騎', n: 50, tong: 52, wu: 55 }, t: '平原', tac: tac }); }
  var hit = { lo: 0, hi: 0 }, i, r;
  for (i = 0; i < 400; i++) {
    r = run(['front', 'hold', 'charge'][i % 3], 60, 400); if (r.win) assert.ok(r.grade === '擊退' && r.foeLoss <= 10 && r.loss <= 3 && r.fled === 50 - r.foeLoss && !r.exps.length, JSON.stringify(r));
    r = run('raid', 30, 400); if (r.win && !r.fled) { hit.lo++; assert.ok(r.foeLoss >= 30); }
    r = run('raid', 90, 400); if (r.win && !r.fled) hit.hi++;
    r = run('front', 60, 60); assert.ok(!r.fled && r.grade !== '擊退', '兵力相當就會打');
  }
  assert.ok(hit.lo > 40 && hit.hi > hit.lo * 2, JSON.stringify(hit));
});
t('出征：兵力十倍以上打不起來，敵軍不是逃就是降，降兵由玩家決定收不收', function () {
  function run(name, tong, tac, n) { var s = fresh(); s.troops = n || 10000; s.rank = 5; s.pending = []; s.player.trait = '無'; s.player.stats['統率'] = 70; s.player.stats['武力'] = 70; s.player.stats['智力'] = 50; s.player.stats['魅力'] = 50; return { s: s, r: E.battle(s, { foe: { name: name, n: 50, tong: tong, wu: 55 }, t: '平原', tac: tac || 'front' }) }; }
  var cnt = {}, i, x, hit = 0;
  [['山賊', 35], ['賊眾', 52], ['精兵', 68], ['名將之師', 85], ['羌人哨騎', 52]].forEach(function (c) {
    cnt[c[0]] = 0;
    for (i = 0; i < 300; i++) {
      x = run(c[0], c[1]); var r = x.r, cards = x.s.pending.filter(function (p) { return p.kind === 'troops'; });
      assert.ok((r.gone === '降' || r.gone === '逃') && r.loss === 0 && r.foeLoss === 0 && !r.hurt && r.days === 1 && !r.exps.length && x.s.troops === 10000, JSON.stringify(r));
      assert.strictEqual(cards.length, r.gone === '降' ? 1 : 0); if (r.gone === '降') { assert.strictEqual(cards[0].e.n, 50); cnt[c[0]]++; }
    }
  });
  assert.ok(cnt['山賊'] > cnt['賊眾'] && cnt['賊眾'] > cnt['精兵'] && cnt['精兵'] > cnt['名將之師'] && cnt['羌人哨騎'] === 0, JSON.stringify(cnt));
  for (i = 0; i < 200; i++) if (run('羌人哨騎', 52, 'raid').r.gone === '降') hit++;
  assert.ok(hit > 40, '奇襲截住輕騎會降');
  for (i = 0; i < 50; i++) assert.ok(!run('山賊', 35, 'front', 499).r.gone, '不到十倍還是會打');
  for (i = 0; i < 50; i++) { x = run('山賊', 35, 'raid'); if (x.r.gone === '降') break; }
  E.resolvePending(x.s, x.s.pending.length - 1, true); assert.strictEqual(x.s.troops, 10050);
  x = fresh(); x.troops = 8000; assert.ok(!E.battlePlan(x, { war: 't184f', side: 0, tac: 'front' }).over, '演義大戰不適用');
});
t('升遷：回傳期間觸發的天下大事', function () {
  var s = fresh(); s.time.month = 2; s.merit = E.needMerit(s);
  var r = E.promote(s); assert.ok(r && Array.isArray(r.fired));
  assert.ok(r.fired.some(function (x) { return x.id === 't184c'; }), JSON.stringify(r.fired.map(function (x) { return x.id; })));
});
t('進階開局：184 年正月的勢力不寫三月以後的事', function () {
  var F = XX.ADV.F, later = /廣宗前線|左豐|被圍|長社|波才|程遠志|招募榜|黃巾起事|起事的消息|密謀起事/;
  Object.keys(F).forEach(function (k) {
    var f = F[k], txt = k + f.place + f.pitch + f.events.join('') + f.mentors.map(function (m) { return m[1]; }).join('');
    assert.ok(!later.test(txt.replace(/三月朝廷命將討賊[^。]*。/, '')), k + '：' + txt);
  });
  assert.ok(E.cityOf(F['盧植門下'].place).id === 'luoyang');
  assert.ok(E.cityOf(F['皇甫嵩部曲'].place));
});
t('送 AI 的狀態帶士氣、所在城、合戰規則', function () {
  var s = fresh(); var o = E.compact(s);
  assert.ok(/士氣60/.test(o['兵力'])); assert.ok(/涿/.test(o['所在城'])); assert.ok(/【出征】/.test(o['合戰規則']));
});

/* ---------- 創角背景 ---------- */
function withBg(bg, origin) {
  var r = E.rollStats(origin || 'youxia');
  return E.migrate(E.create({ name: '測試', gender: '男', origin: origin || 'youxia', stats: r.stats, pot: r.pot, trait: '無', bg: bg }, 'c1'));
}
t('背景：字、綽號、志向、生平寫進角色，送 AI 時附上背景規則', function () {
  var s = withBg({ zi: '子遠遠遠遠', hao: '涿縣快刀', aim: '守護鄉里', bio: '父親死於大水，由叔父養大。', clan: 'ping', home: 'zhuo' });
  assert.strictEqual(s.player.zi, '子遠遠遠'); assert.strictEqual(s.player.hao, '涿縣快刀');
  var o = E.compact(s), bg = o['我的背景'];
  assert.ok(bg && bg['字'] === '子遠遠遠' && bg['志向'] === '守護鄉里' && /大水/.test(bg['生平']), JSON.stringify(bg));
  assert.ok(/不改世界書年表/.test(o['背景規則']) && /稱字/.test(o['背景規則']));
  assert.ok(!bg['家世'], '尋常人家不必附家世');
});
t('背景：生平最多 200 字；沒填背景就不附', function () {
  var s = withBg({ bio: new Array(300).join('甲') });
  assert.strictEqual(s.player.bio.length, 200);
  var o = E.compact(fresh()); assert.ok(!o['我的背景'] && !o['背景規則']);
});
t('背景：籍貫只收地圖上的城，開局地點照出身', function () {
  var ids = XX.CITIES.map(function (c) { return c.id; });
  var s = withBg({ home: ids[0] }); assert.strictEqual(s.player.home, ids[0]); assert.ok(/涿/.test(s.place));
  assert.ok(E.cityById(ids[0]) && /・/.test(E.compact(s)['我的背景']['籍貫']));
  s = withBg({ home: '火星' }); assert.strictEqual(s.player.home, '');
});
t('背景：家世影響起始錢、名望、德望與天賦上限', function () {
  var base = withBg({ clan: 'ping' }).money;
  var hao = withBg({ clan: 'hao' }); assert.strictEqual(hao.money, Math.round(base * 1.5)); assert.strictEqual(hao.fame, 5);
  var pin = withBg({ clan: 'pin' }); assert.strictEqual(pin.money, Math.round(base * 0.5)); assert.strictEqual(pin.virtue, 3);
  assert.strictEqual(E.bgMoney(base, 'luo'), Math.round(base * 0.7));
  var r = E.rollStats('youxia'), s1 = E.create({ name: '甲', gender: '男', origin: 'youxia', stats: r.stats, pot: JSON.parse(JSON.stringify(r.pot)), trait: '無', bg: { clan: 'gu' } }, 'c');
  XX.STATS.forEach(function (k) { assert.strictEqual(s1.player.pot[k], Math.min(100, r.pot[k] + 3)); });
  assert.ok(/孤兒/.test(E.compact(s1)['我的背景']['家世']));
});
t('背景：傳家物是一般物品，天下唯一或御賜之物不收', function () {
  var s = withBg({ heir: { name: '祖父的銅鏡', cat: '雜物', desc: '背面刻著家訓' } });
  var it = E.findItem(s, '祖父的銅鏡'); assert.ok(it && it.from === '傳家' && it.cat === '雜物' && !it.uq);
  ['青釭劍', '傳國玉璽', '赤兔馬', '御賜金印', '天子詔書'].forEach(function (n) {
    assert.ok(E.heirErr(n), n + ' 應該被擋');
    assert.ok(!E.findItem(withBg({ heir: { name: n, cat: '兵器' } }), n), n + ' 不應入帳');
  });
  assert.strictEqual(E.heirErr('祖傳環首刀'), '');
  assert.strictEqual(E.findItem(withBg({ heir: { name: '怪東西', cat: '藥材' } }), '怪東西').cat, '雜物');
});
t('背景：進階創角也套用背景', function () {
  var F = XX.ADV.F, k = Object.keys(F)[0], st = E.rollStats('youxia');
  var s = E.migrate(E.create({ name: '乙', gender: '女', stats: st.stats, pot: st.pot, trait: '無', bg: { zi: '文姬', clan: 'hao', aim: '求學問道' },
    adv: { title: '測試', fac: k, rank: 0, place: F[k].place, money: 1000, age: 20, items: [], arts: [] } }, 'c2'));
  assert.strictEqual(s.player.zi, '文姬'); assert.strictEqual(s.money, 1500); assert.strictEqual(s.fame, 5);
});

/* ---------- 出身與勢力的搭配 ---------- */
t('搭配：每個勢力都有相符的出身，出身 id 都存在', function () {
  var ids = XX.ORIGINS.map(function (o) { return o.id; });
  Object.keys(XX.ADV.F).forEach(function (k) {
    var f = XX.FAC_FIT[k]; assert.ok(f, k + ' 沒有搭配資料');
    if (f !== '*') f.forEach(function (o) { assert.ok(ids.indexOf(o) >= 0, k + '：' + o); });
  });
  assert.ok(E.facFit('taiping', '太平道') && E.facFit('qishou', '皇甫嵩部曲') && E.facFit('shanggu', '在野'));
  assert.ok(!E.facFit('taiping', '盧植門下') && !E.facFit('qishou', '幽州義勇'));
});
t('搭配：不相符時預填來歷銜接，太平道信徒進官方勢力寫成臥底', function () {
  assert.strictEqual(E.bridgeHint('youxia', '幽州義勇'), '');
  assert.ok(/混進盧植門下/.test(E.bridgeHint('taiping', '盧植門下')));
  assert.ok(!/官家/.test(E.bridgeHint('taiping', '豪族商家')) && /大商號/.test(E.bridgeHint('taiping', '豪族商家')));
  assert.ok(/涼州金城郡的邊郡騎手.*涿縣/.test(E.bridgeHint('qishou', '幽州義勇')), E.bridgeHint('qishou', '幽州義勇'));
  Object.keys(XX.ADV.F).forEach(function (k) { XX.ORIGINS.forEach(function (o) {
    var h = E.bridgeHint(o.id, k); assert.ok(E.facFit(o.id, k) ? h === '' : h.length > 0 && h.length <= 60, o.id + '/' + k + '：' + h);
  }); });
});
t('搭配：家世和出身、勢力打架的不能選', function () {
  var b = E.clanBans({ o: 'hanmen' }); assert.ok(b.gu && b.hao && !b.pin);
  b = E.clanBans({ o: 'shanggu' }); assert.ok(b.gu && b.pin && !b.hao);
  b = E.clanBans({ o: 'shizu' }); assert.ok(b.pin && !b.gu);
  b = E.clanBans({ o: 'youxia' }); assert.strictEqual(Object.keys(b).length, 0);
  b = E.clanBans({ o: 'taiping', f: '豪族商家', r: 0, e: 0 }); assert.ok(b.gu && b.pin);
  b = E.clanBans({ o: 'qishou', f: '涼州豪強', r: 0, e: 0 }); assert.strictEqual(Object.keys(b).length, 0, '部曲可以是窮人');
  assert.ok(E.clanBans({ o: 'qishou', f: '涼州豪強', r: 2, e: 0 }).gu);
  assert.ok(E.clanBans({ o: 'qishou', f: '涼州豪強', r: 0, e: 1 }).pin);
  XX.CLAN_BAN.forEach(function (x) { assert.ok(E.clanOf(x[1]), x[1]); });
});
t('搭配：來歷銜接寫進角色並附給 AI', function () {
  var s = withBg({ bridge: '原是鉅鹿的太平道信徒，奉方中之命混進盧植門下' });
  assert.ok(/混進盧植門下/.test(E.compact(s)['我的背景']['來歷']));
});

t('小修：涼州豪強徵的是你家的馬；已有密信不再給送密信的開局事件', function () {
  assert.ok(XX.ADV.F['涼州豪強'].events.every(function (t) { return !/你的好馬/.test(t); }));
  assert.ok(/你家的馬/.test(XX.ADV.F['涼州豪強'].events[0]));
  var tp = E.advEvents('taiping', '太平道'); assert.ok(tp.length && tp.every(function (x) { return !/密信/.test(x.t); }));
  assert.strictEqual(tp[0].i, 1, '保留原序號');
  var other = E.advEvents('youxia', '太平道'); assert.strictEqual(other.length, XX.ADV.F['太平道'].events.length);
  Object.keys(XX.ADV.F).forEach(function (k) { XX.ORIGINS.forEach(function (o) { assert.ok(E.advEvents(o.id, k).length > 0, o.id + '/' + k); }); });
});
t('小修：豪族商家起始錢有下限，其他勢力照出身的一半', function () {
  var tp = XX.ORIGINS.filter(function (o) { return o.id === 'taiping'; })[0].money;
  assert.strictEqual(E.advMoney(tp, '豪族商家', 0), 20000);
  assert.strictEqual(E.advMoney(60000, '豪族商家', 1), 30000 + XX.ADV.MONEY_PT);
  assert.strictEqual(E.advMoney(3000, '在野', 0), 1500);
});

/* ---------- 開始畫面：模型提醒 ---------- */
t('劇情對帳：兵力是0時，劇情撥了兵沒送事件也會跳卡；AI 會收到兵力提醒', function () {
  var s = fresh(); s.rank = 2; s.troops = 0; s.pending = []; s.syncNo = {};
  assert.ok(/troops 事件/.test(E.compact(s)['兵力提醒'] || ''), '兵力0時附提醒');
  var it = E.syncScan(s, '皇甫嵩道：「破羌營撥給你一千人，明日點卯。」', ['time']);
  assert.ok(it && it[0].k === 'troops' && it[0].to === 1000, '撥給你一千人');
  var i = s.pending.length - 1; E.resolvePending(s, i, true); assert.strictEqual(s.troops, 1000);
  assert.ok(!E.compact(s)['兵力提醒'], '有兵後不再提醒');
  s = fresh(); s.rank = 2; s.troops = 0; s.pending = []; s.syncNo = {};
  it = E.syncScan(s, '你麾下八百騎都是涼州子弟。', ['time']); assert.ok(it && it[0].to === 800, '你麾下八百騎');
  s = fresh(); s.rank = 2; s.troops = 0; s.pending = []; s.syncNo = {};
  assert.strictEqual(E.syncScan(s, '羌人撥了三千騎在山口。', ['time']), null, '敵方的數字不算');
});
t('開始畫面：推薦清單有省點數的，平台預設不算省點數', function () {
  assert.ok(XX.MODEL_REC.length >= 3 && XX.MODEL_REC.some(function (r) { return r.cheap; }));
  XX.MODEL_REC.forEach(function (r) { assert.ok(r.family && r.line && r.note, JSON.stringify(r)); });
  assert.ok(!E.modelRec(XX.MODEL_DEFAULT + ' 凌波').cheap);
});
t('開始畫面：依目前模型給提醒', function () {
  assert.strictEqual(E.modelRec(''), null);
  assert.strictEqual(E.modelRec('DeepSeek V4 Flash 凌波').family, 'DeepSeek V4 Flash');
  assert.strictEqual(E.modelRec('DeepSeek V4 Pro 凌波'), null, '只有前綴相同的不同模型不算');
  assert.ok(/讀不到/.test(E.modelTip('')));
  assert.ok(/省點數模型/.test(E.modelTip('Gemini 3.8 Flash 曙光')));
  assert.ok(/預設.*點數偏高/.test(E.modelTip('Claude Sonnet 4.5 凌波')));
  assert.ok(/推薦模型之一/.test(E.modelTip('Claude Opus 5.5 凌波')));
  assert.ok(/沒有實測/.test(E.modelTip('Mystery 9 星河')));
});

console.log((n - fail) + '/' + n + ' 通過');
process.exit(fail ? 1 : 0);
