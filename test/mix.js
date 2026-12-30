/* 換對話混檔測試：畫面先換、存檔晚一兩秒才換，這段空檔不能把新畫面的帳目、劇情核對、格式提醒寫進前一局。
 * 用法：開本機伺服器（python -m http.server 8765），瀏覽 http://localhost:8765/test/host.html?roleId=test-role
 * 在主控台執行：fetch('mix.js').then(r => r.text()).then(eval).then(() => MIX()).then(r => console.log(r.join('\n')))
 * 每次跑之前先執行 localStorage.clear() 再重新整理。 */
window.MIX = async function () {
  var out = [], bad = 0, sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function ok(c, m) { out.push((c ? '✓ ' : '✗ ') + m); if (!c) bad++; }
  var fr = function () { var f = document.querySelector('iframe'); return f && f.contentWindow; };
  for (var n = 0; n < 60 && !(fr() && fr().XX && fr().XX.engine); n++) await sleep(250);
  var W = fr(), XX = W.XX, E = XX.engine, ST = XX.store;
  var P = 'mix' + Date.now() + '-';   /* 每次用新的對話編號，前一輪留下的存檔不會混進來 */
  var chat = function (h) { document.getElementById('chat').innerHTML = h; };
  var nid = function (i) { window.__szNet = { id: i, vue: '' }; };
  var WEL = '<div class="message-item is-ai"><div class="message-bubble"><p>中平元年前夕，黃巾將起。你的一生，從今天開始。</p></div></div>';
  var U = function (t) { return '<div class="message-item is-user"><div class="message-bubble">' + t + '</div></div>'; };
  var AI = function (t, ev) { return '<div class="message-item is-ai"><div class="message-bubble"><p class="hc-st">光和七年正月・涿縣｜晴</p><p class="hc-p">' + t + '</p><p class="hc-d">【劉備】「走吧。」</p><hc-btn send="跟上">1. 跟上</hc-btn>' + (ev ? '<div class="sz-ev" style="display:none">' + JSON.stringify({ protocol: 'lizhi/v1', events: ev }) + '</div>' : '') + '</div></div>'; };
  function mk(name, conv) {
    var st = {}, pot = {}; XX.STATS.forEach(function (k) { st[k] = 50; pot[k] = 80; });
    var s = E.create({ origin: XX.ORIGINS[0].id, name: name, gender: '男', stats: st, pot: pot, trait: '無', look: '', outfit: '', rels: [] }, conv);
    s.runSig = ''; s.runV = 2; s.uSeen = 1; s.created = Date.now(); return s;
  }
  var snap = async function (c) { var s = await ST.get('conv:' + c); if (!s) return null; s = JSON.parse(JSON.stringify(s)); delete s.savedAt; return s; };
  var J = function (x) { return JSON.stringify(x); };
  /* 等到條件成立（最多 15 秒）：分頁在背景時計時器會變慢，固定秒數不可靠 */
  var until = async function (f) { for (var i = 0; i < 80; i++) { if (await f()) return true; await sleep(500); } return false; };
  /* 面板每次換存檔都會送 arm 給載入器：拿來判斷面板手上是哪一局（沒有存檔時是空字串） */
  var ARM = null; window.addEventListener('message', function (e) { var d = e.data; if (d && d.lt === 1 && d.t === 'arm') ARM = d.off ? '' : JSON.stringify(d.obj); });
  var holds = function (nm) { return until(function () { return nm ? (ARM || '').indexOf(nm) >= 0 : ARM === ''; }); };
  var name = function () { var t = W.document.querySelector('.t-name, #tName'); return t ? t.textContent : ''; };

  await ST.del('conv:' + P + 'C');
  await ST.set('conv:' + P + 'A', mk('甲局', P + 'A')); await ST.set('conv:' + P + 'B', mk('乙局', P + 'B'));
  var A1 = WEL + U('【開局】我叫甲局，男，18歲') + AI('甲局第一段。', [{ type: 'money', n: 100, why: '甲局賞錢' }]);
  var B1 = WEL + U('【開局】我叫乙局，男，18歲') + AI('乙局第一段。', [{ type: 'money', n: 50, why: '乙局賞錢' }]);
  nid(P + 'A'); chat(A1); await holds('甲局'); await sleep(3000);
  nid(P + 'B'); chat(B1); await holds('乙局'); await sleep(3000);
  var a0 = await snap(P + 'A'), b0 = await snap(P + 'B');
  ok(a0 && b0 && a0.money !== undefined, '兩局都有存檔');
  out.push('   甲 money=' + a0.money + ' 乙 money=' + b0.money);

  /* 1. 從乙切回甲，甲最新回覆的帳目還沒登記過 */
  var A2 = A1 + U('再走') + AI('甲局第二段，這段還沒登記。', [{ type: 'money', n: 30, why: '甲局的新帳' }]);
  nid(P + 'A'); chat(A2); await until(async function () { return (await snap(P + 'A')).money !== a0.money; }); await sleep(1500);
  var b1 = await snap(P + 'B'), a1 = await snap(P + 'A');
  ok(J(b1) === J(b0), '切回甲局：乙局存檔完全沒變');
  var mA = function (s) { return s.money; };
  ok(mA(a1) > mA(a0), '甲局收到自己的新帳 ' + mA(a0) + '→' + mA(a1));
  await sleep(4000); ok(mA(await snap(P + 'A')) === mA(a1), '甲局的新帳只記一次');

  /* 2. 劇情核對（onStory）：甲最新回覆沒有事件區塊，空檔期間不能記進乙局 */
  nid(P + 'B'); chat(B1); await holds('乙局'); await sleep(3000); b0 = await snap(P + 'B'); a0 = await snap(P + 'A');
  var A3 = A2 + U('清點人馬') + AI('甲局第三段，忘了送事件。點了點部下，只剩三百人。', null);
  nid(P + 'A'); chat(A3);
  await until(async function () { var s = await snap(P + 'A'); return J(s.evd) !== J(a0.evd); }); await sleep(1500);
  b1 = await snap(P + 'B'); a1 = await snap(P + 'A');
  ok(J(b1) === J(b0), '劇情核對：乙局存檔沒變' + (J(b1) === J(b0) ? '' : '（evd ' + J((b1.evd || []).slice(-2)) + '）'));
  ok((a1.evd || []).some(function (x) { return /^st:/.test(x); }) && J(a1.evd) !== J(a0.evd), '劇情核對：甲局自己有補收');

  /* 3. 從有存檔的對話切到只有開場白的新對話：前一局不變（格式提醒、劇情核對都不能寫進去） */
  a0 = await snap(P + 'A');
  nid(P + 'C'); chat(WEL); await holds(''); await sleep(3000);
  a1 = await snap(P + 'A');
  ok(J(a1) === J(a0), '開新對話：甲局存檔沒變' + (J(a1) === J(a0) ? '' : '（fix ' + String(a1.fix || '').slice(0, 30) + ' evd ' + J((a1.evd || []).slice(-1)) + '）'));
  ok(!(await snap(P + 'C')), '新對話沒有存檔');

  /* 4.（已知限制，不算失敗）編號一直停在乙局、只有畫面換成甲局：面板把畫面當成乙局，簡化版擋不住；wanggou 正本靠存檔裡的登記編號才擋得住 */
  nid(P + 'B'); chat(B1); await holds('乙局'); await sleep(3000); b0 = await snap(P + 'B');
  var A4 = A3 + U('又走') + AI('甲局第四段。', [{ type: 'money', n: 5, why: '甲局小帳' }]);
  chat(A4); await sleep(6000); b1 = await snap(P + 'B');
  out.push((J(b1) === J(b0) ? '  （限制）' : '  （限制，這次被寫入）') + '編號停在乙局、畫面是甲局');

  /* 5. 正常玩：送一句，假 AI 回覆的帳目照常入帳 */
  nid(P + 'B'); chat(B1); await sleep(4000); b0 = await snap(P + 'B');
  var ta = document.querySelector('textarea'); ta.value = '幫人寫信'; document.querySelector('[data-lt="send"]').click();
  await until(async function () { return mA(await snap(P + 'B')) !== mA(b0); }); b1 = await snap(P + 'B');
  ok(mA(b1) > mA(b0), '正常回合照常入帳 ' + mA(b0) + '→' + mA(b1));
  /* 6. 重說：同一對話最新回覆換成另一版，帳目照常入帳 */
  b0 = await snap(P + 'B'); var cur = document.getElementById('chat').innerHTML, at = cur.lastIndexOf('<div class="message-item is-ai">');
  chat(cur.slice(0, at) + AI('重說的另一版。', [{ type: 'money', n: 9, why: '重說的帳' }]));
  await until(async function () { return mA(await snap(P + 'B')) !== mA(b0); }); b1 = await snap(P + 'B');
  ok(mA(b1) !== mA(b0), '重說後新版的帳照常處理 ' + mA(b0) + '→' + mA(b1));
  out.push('失敗 ' + bad);
  return out;
};
