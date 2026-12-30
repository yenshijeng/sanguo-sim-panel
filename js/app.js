/* 畫面流程：三欄、劇情串流、創角、與載入器通訊（M2） */
(function () {
  var E = XX.engine, ST = XX.store;
  var DEMO = window.parent === window || /[?&]demo=1/.test(location.search);
  /* 玩家瀏覽器是簡中（zh-CN、zh-SG、zh-Hans）就預設簡體，其餘繁體；玩家自己打字後以打字的語言為準 */
  var UILANG = (function () { var l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; return /^zh-(cn|sg|hans)/i.test(l) ? '簡體中文' : '繁體中文'; })();
  /* 注意：TAIL 中間不能有「）」——卡片的版面規則用 /（以上是面板狀態[\s\S]*?）/ 把它藏起來，遇到第一個「）」就停 */
  var TAIL = '\n（以上是面板狀態，以此為準；時空列照抄時間與地點。這回合只要有收支錢、得失物品、換地點、新人物登場、時間經過、立功、受傷，就要在正文後輸出 szs 區塊；同一回合有幾件事就依序列幾個事件，不要只記一件；有人物死亡，npc 事件一定要加 gone；已登記的人物有了新名字，npc 事件用新名字並加 was 寫舊名；立功送 merit，傳出名聲送 fame，行善或作惡送 virtue，人物態度明顯改變送 favor；有人招攬、授官、舉薦玩家送 offer，不要直接寫玩家就任；玩家得到兵馬送 troops；玩家換裝或外貌改變送 me，附英文 look 與中文 zh；演義大事的前提被玩家改變時送 lore，名稱寫「某事前提已破」。語言：正文、對白、按鈕一律用玩家自己打字所用的語言與字體：玩家寫簡體就全用簡體，寫繁體就全用繁體；玩家還沒自己打過字時用' + UILANG + '；面板送來的訊息固定是繁體，不算玩家的語言；不得夾雜英文或其他語言的詞，只有 szs 的 look 照舊寫英文。）';
  var S = null, conv = '', userCnt = 0, busy = false, hist = [], itemTab = '兵器', turn = 0, recent = {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 通訊 ---------- */
  function post(m) { if (DEMO) return demoHandle(m); try { parent.postMessage(Object.assign({ lt: 1 }, m), '*'); } catch (e) {} }
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.lt !== 1) return;
    if (d.t === 'hist') { hist = d.items || []; histTag = { cv: d.cv, ft: d.ft }; renderStream(); setBusy(!!d.busy); if (!d.busy) fmtCheck(); }
    else if (d.t === 'busy') setBusy(!!d.on);
    else if (d.t === 'conv') { curRv = d.rv | 0; curFt = d.ft || ''; onConv(d.id || '', d.u | 0, d.run || '', d.bak || '', d.role || '', d.cloud || ''); }
    else if (d.t === 'events') onEvents(d);
    else if (d.t === 'story') onStory(d);
    else if (d.t === 'tl') { if (S && d.conv === conv) RW.timeline(d); }
    else if (d.t === 'consumed') onConsumed(d.lore || []);
    else if (d.t === 'fillres') { if (d.s && d.s.indexOf('已送出') < 0) toast(d.s); }
    else if (typeof d.t === 'string' && d.t.indexOf('model:') === 0 && window.LTModelUI) { LTModelUI.handle(d); startModelTxt(); }
  });
  /* 頂欄的 AI 模型按鈕（共用模組 js/lt-model-ui.js，宿主端 loader/lt-model.js） */
  if (window.LTModelUI && !DEMO) LTModelUI.init({ post: post, mount: document.querySelector('.t-tools'), before: document.querySelector('.t-tools [data-a="menu"]'), toast: function (t) { toast(t); }, busy: function () { return busy; }, recommend: XX.MODEL_REC });

  /* ---------- 存檔 ---------- */
  function key() { return 'conv:' + (conv || 'none'); }
  /* 回溯／重說／改寫（共用模組 LTRewind）：最近 10 回合的快照，平台刪掉或換掉訊息時把數值退回去 */
  var RW = window.LTRewind, KEEP = ['ver', 'conv', 'created', 'runSig', 'runV', 'uSeen', 'opt', 'seq'];
  RW.init({ get: function () { return S; }, set: function (s) { S = E.migrate(s); save(); render(); checkEnd(); }, store: ST,
    key: function () { return 'rw:' + (conv || 'none'); }, keep: KEEP, toast: function (m) { toast(m); }, max: 10 });
  function save() {
    if (!S) return;
    if (curRv && S.runSig === curRun) S.runV = curRv;
    S.savedAt = Date.now();   /* 最後存檔時間：雲端衝突時比較新舊用 */
    ST.set(key(), S); ST.set('last', { conv: conv, name: S.player.name, at: Date.now() });
    arm();
    bak();
    if (XX.img) XX.img.sync(S);
    cloudSoon();
  }
  /* 備份到 LunaTalk 頁面（載入器那邊的 localStorage）：瀏覽器封鎖第三方儲存時，重新整理後還能讀回。圖片不備份 */
  var bakT = 0;
  function bak() {
    clearTimeout(bakT);
    bakT = setTimeout(function () { if (!S || !conv) return; try { post({ t: 'bak', conv: conv, code: ST.exportCode(S) }); } catch (e) {} }, 800);
  }
  ST.probe().then(function (ok) {
    if (ok) return;
    setTimeout(function () { toast('瀏覽器封鎖了面板儲存，存檔改備份在 LunaTalk 頁面；重要進度請另外匯出存檔碼'); }, 1500);
  });
  /* 配圖完成 → 存檔、重畫 */
  XX.img.onDone(function (tag, ok) { if (!S) return; ST.set(key(), S); render(); renderStream(); updArt(); });
  function updArt() { var n = XX.img.pending(); $('tArt').hidden = !n; $('tArt').textContent = '🎨 畫圖中 ' + n; }
  setInterval(updArt, 3000);
  /* 通用頭像：img/gen/{h|y|m}_{m|f}.webp（還沒放圖時自動退回名字首字） */
  function generic() { return ''; }   /* 第一期沒有通用頭像：沒圖時顯示名字首字 */
  function pic(src, alt, cls) {
    return '<span class="' + cls + '">' + esc(String(alt || '？').slice(0, 1)) +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  /* 玩家看得到的訊息只留結果；算式與給 AI 的指示放進隱藏的面板狀態（「本回合結算」）。SEP 前面顯示，後面隱藏 */
  var SEP = E.SEP, turnNote = '';
  function splitMsg(t) { var i = t.indexOf(SEP); turnNote = i < 0 ? '' : t.slice(i + SEP.length).trim(); return i < 0 ? t : t.slice(0, i); }
  function arm() {
    if (!S) { post({ t: 'arm', off: true }); return; }
    var pool = E.pool(S).filter(function (p) { return !(recent[p.k] && turn - recent[p.k] < 3); });
    var ob = E.compact(S); if (turnNote) ob['本回合結算'] = turnNote;
    post({ t: 'arm', obj: ob, tail: TAIL, pool: pool, lk: [], mx: 6, fm: faceMap() });
  }
  function onConsumed(keys) { turn++; turnNote = ''; keys.forEach(function (k) { recent[k] = turn; }); if (S && (S.world.news.length || S.fix)) { S.world.news = []; delete S.fix; save(); } else arm(); }
  function faceMap() { return {}; } /* M6 通用頭像上線後填 */

  /* run：同一個對話裡「重新開始」後，開場白前一則訊息的雜湊（第一輪是空字串）。
   * 存檔的 runSig 跟它不同 → 這是新的一輪，舊角色備份後重新創角 */
  var curRun = ''; var curRv = 0;
  /* 換對話時畫面先換、存檔晚一兩秒才換：載入器送來的內容要核對是不是手上這份存檔的，才能寫入。
   * rawConv＝平台的原始對話編號；curFt＝開場白後第一則玩家訊息；convPend＝正在讀新對話的存檔。舊載入器沒有 cv，照舊放行 */
  var rawConv = '', curFt = '', histTag = {}, convPend = 0;
  function mineMsg(d) { return !!S && !convPend && (d.cv === undefined || ((!d.cv || d.cv === rawConv) && (!d.ft || !curFt || d.ft === curFt))); }
  function onConv(id, u, run, bakCode, role, hostCode) {
    var same = !!S && id === conv, mine = S;
    cloudHost(hostCode);
    if (id !== conv || (role || '') !== curRole) cloudSwitch();
    curRole = role || '';
    conv = id; rawConv = id; userCnt = u; curRun = run || '';
    RW.load(); loadAct();
    var seq = ++onConv.seq; convPend = 1;
    ST.get(key()).then(function (s) {
      if (seq === onConv.seq) convPend = 0;
      /* 儲存空間讀不到，但面板手上就是這個對話的角色：照用 */
      if (!s && same && S === mine) { s = JSON.parse(JSON.stringify(S)); ST.set(key(), s); }
      /* 再不行就用 LunaTalk 頁面裡的備份 */
      if (!s && bakCode) { try { var b = ST.importCode(bakCode); if (b && b.player) { s = b; ST.set(key(), s); toast('已從備份讀回：' + b.player.name); } } catch (e) {} }
      /* run 的算法在載入器改過（手機版原本讀不到開場白、電腦與手機算出來不同）。兩邊算法版本不同時不能拿來比，
         否則更新後會把玩家目前的角色當成舊的收走：只把編號換成新的。真的重新開始時 u 是 0，由下面的檢查處理 */
      if (s && curRun && s.runSig !== undefined && (s.runV | 0) !== curRv) { if (curRv > (s.runV | 0)) { s.runSig = curRun; s.runV = curRv; ST.set(key(), s); } }
      else if (s && curRun && s.runSig !== undefined && s.runSig !== curRun) {
        ST.set(key() + '~old~' + (s.runSig || '0'), s);
        s = null; ST.del(key()); RW.clear(); setAct(null);
        toast('偵測到這個對話重新開始，舊角色已備份');
      }
      /* 平台的「刪除」是清空整段對話、對話編號不變：畫面只剩開場白，存檔卻已經玩過（或是 10 分鐘前建立的舊存檔）→ 當成重新開始，舊角色備份起來 */
      /* 不立刻清掉：平台重新開啟時可能先只顯示開場白、歷史還沒載完。10 秒後畫面還是只有開場白，才問玩家要不要重新開始 */
      clearTimeout(wipeT); if (u > 0 && $('modal').dataset.wipe) { delete $('modal').dataset.wipe; closeModal(); }
      if (s && u === 0 && (s.uSeen === undefined ? Date.now() - (s.created || 0) > 600000 : s.uSeen > 0)) {
        var wid = id; wipeT = setTimeout(function () { if (conv === wid && userCnt === 0 && S) askWipe(); }, 10000);
      }
      if (s && u > (s.uSeen | 0)) { s.uSeen = u; ST.set(key(), s); }
      if (s && s.runSig === undefined) { s.runSig = curRun; ST.set(key(), s); }   /* 舊存檔：認定是目前這一輪 */
      if (s) { S = E.migrate(s); XX.img.retryFailed(S); render(); arm(); XX.img.sync(S); checkEnd(); cloudCheck(); if (!busy) fmtCheck(); return; }   /* 空檔期間被擋掉的格式提醒補做；帳目與劇情核對由載入器重送 */
      S = null; render(); arm();
      if (u === 0) openCreate(); else openNoSave();
    });
  }

  onConv.seq = 0;
  var wipeT = 0;
  function askWipe() {
    var nm = S.player.name;
    $('modal').dataset.wipe = '1';
    modal('<h3>這個對話好像清空重來了</h3><p>畫面上只剩開場白，但面板裡還有「' + esc(nm) + '」的存檔。</p>' +
      '<p class="small">如果你剛刪除了對話、想重新開始，選「重新創角」，舊角色會另外備份。如果只是畫面還沒載完，選「繼續用原本的角色」。</p>' +
      '<div class="nav"><button class="btn" id="wpKeep">繼續用原本的角色</button><button class="btn pri" id="wpNew">重新創角</button></div>');
    $('wpKeep').onclick = function () { delete $('modal').dataset.wipe; S.uSeen = 0; save(); closeModal(); };
    $('wpNew').onclick = function () {
      delete $('modal').dataset.wipe;
      ST.set(key() + '~old~' + Date.now(), S); ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' });
      S = null; RW.clear(); setAct(null); render(); arm(); closeModal(); toast('舊角色已備份：' + nm); openCreate();
    };
  }
  /* 找回這個對話被備份起來的舊角色（~old~），挑最新的一份 */
  function findOld() {
    var pre = key() + '~old~';
    return ST.keys(pre).then(function (ks) {
      if (!ks.length) return null;
      ks.sort(function (a, b) { return (+b.slice(pre.length) || 0) - (+a.slice(pre.length) || 0); });
      return ST.get(ks[0]).then(function (s) { return s && s.player ? { key: ks[0], s: s } : null; });
    }).catch(function () { return null; });
  }

  function onEvents(d) {
    if (!S || !mineMsg(d)) { post({ t: 'ingested', id: d.id, status: 'later' }); return; }
    var txt = String(d.text || '').replace(/^\s*```\w*\s*/, '').replace(/```\s*$/, '');
    var j = null;
    try { j = JSON.parse(txt); } catch (e) {
      var m = txt.match(/\{[\s\S]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch (e2) {} }
    }
    if (!j || !Array.isArray(j.events)) { post({ t: 'ingested', id: d.id, status: 'ok', msg: '事件格式無法解析，已略過' }); return; }
    /* 已經套用過的回覆不重套（換裝置、雲端載入、重新整理後載入器沒記到時） */
    if ((S.evd || []).indexOf(d.id) >= 0 || (d.alt && (S.evd || []).indexOf(d.alt) >= 0)) { post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    /* 更早回合的回覆換了指紋又被送來（換模板、重畫），後面的回合都已套用過：只記下、不重套 */
    if (RW.beforeEvents({ id: d.id, pu: d.pu }) === 'stale') { S.evd = (S.evd || []).concat(d.id).slice(-40); save(); post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    /* 面板代送的【研習】【隱居】【升遷】【出征】已經算好的項目，AI 照樣送來時略過，避免重複入帳 */
    var evs = j.events, blk = S.block, cut = 0, seenT = evs.map(function (e) { return e && e.type; }).concat(blk || []);
    if (blk && blk.length) { evs = evs.filter(function (e) { var x = e && blk.indexOf(e.type) >= 0; if (x) cut++; return !x; }); delete S.block; }
    var r = E.apply(S, evs);
    if (window.SGMusic) SGMusic.fromEvents(evs);
    if (cut) r.msg = (r.msg ? r.msg + '；' : '') + '略過 ' + cut + ' 筆面板已算過的事件';
    /* 劇情寫了兵數或傷勢、卻沒送事件：跳對帳卡（這回合已送過 troops／hurt 或面板代算過的就不比） */
    if (d.story && E.syncScan(S, d.story, seenT)) r.msg = (r.msg ? r.msg + '；' : '') + '劇情與面板有出入，請看右欄';
    S.evd = (S.evd || []).concat(d.id).slice(-40); replied();
    save(); render();
    post({ t: 'ingested', id: d.id, status: 'ok', msg: r.msg });
    if (r.msg) toast(r.msg);
    checkEnd();
  }

  /* AI 這回合沒送任何事件：照樣拿正文和面板對帳（同一則只比一次） */
  function onStory(d) {
    if (!S || !d.id || (S.evd || []).indexOf(d.id) >= 0) return;
    if (!mineMsg(d)) { post({ t: 'ingested', id: d.id, status: 'later' }); return; }   /* 載入器收到 later 會再送 */
    S.evd = (S.evd || []).concat(d.id).slice(-40); replied();
    if (E.syncScan(S, d.story, S.block || [])) toast('劇情與面板有出入，請看右欄');
    save(); render();
  }
  /* ---------- 送出 ---------- */
  function sendText(t) {
    t = String(t || '').trim(); if (!t || busy) return;
    if (!S) { toast('請先建立角色'); return; }
    if (S.dead) { checkEnd(); return; }
    turnNote = ''; if (S.block) delete S.block; save();
    post({ t: 'fill', text: t, send: true, keep: true });
    $('input').value = '';
  }
  $('sendBtn').onclick = function () { sendText($('input').value); };
  $('input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(this.value); }
  });
  function draft(t) { var i = $('input'); i.value = t; i.focus(); i.setSelectionRange(t.length, t.length); }
  document.querySelector('.quick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-q]'); if (!b) return;
    if (!S) { toast('請先建立角色'); return; }
    var q = b.dataset.q, place = S.place || '這裡';
    if (q === 'explore') draft('我在' + place + '四處走走，打聽消息。');
    else if (q === 'trade') draft('我去' + place + '的市集看看有什麼可以買賣。');
    else if (q === 'look') draft('我停下腳步，仔細觀察四周。');
    else if (q === 'study') guard(openStudy);
    else if (q === 'seclude') guard(openSeclude);
    else if (q === 'promote') guard(openPromote);
    else if (q === 'battle') guard(openBattle);
  });

  function setBusy(v) {
    busy = v; $('busy').hidden = !v; $('sendBtn').disabled = v;
    if (v && !setBusy.t0) setBusy.t0 = Date.now();
    if (!v) setBusy.t0 = 0;
  }
  setInterval(function () {
    if (!busy || !setBusy.t0) return;
    var s = Math.floor((Date.now() - setBusy.t0) / 1000);
    $('busyT').textContent = (s < 20 ? 'AI 回覆中… ' : s < 60 ? '回應較慢，仍在等待… ' : '等很久了，可能卡住（可重新整理確認）… ') + s + ' 秒';
  }, 1000);

  /* ---------- 劇情串流 ---------- */
  /* 格式飄掉：最新一則 AI 回覆完全沒有 hc- 標籤（純文字），下回合在「上回合更正」提醒 AI 恢復卡片格式；同一則只提醒一次 */
  function fmtCheck() {
    if (!S || !mineMsg(histTag) || !hist.length) return;
    var last = hist[hist.length - 1];
    if (!last || last.r !== 'a' || !last.nf) return;
    var sig = String((last.b || []).map(function (b) { return b.t || ''; }).join('|').length) + ':' + ((last.b && last.b[0] && last.b[0].t) || '').slice(0, 30);
    if (S.fmtSig === sig) return;
    S.fmtSig = sig;
    S.fix = (S.fix ? S.fix + '；' : '') + '上回合的回覆沒有照卡片的輸出格式寫（少了 hc-st 時空列、hc-p 旁白、hc-d 對白與 hc-btn 按鈕標籤）；這回合起恢復：時空列寫成 <p class="hc-st">…</p>，旁白寫成 <p class="hc-p">…</p>，對白寫成 <p class="hc-d">【名字】「台詞」</p>，最後輸出 3 到 4 顆 <hc-btn send="…">…</hc-btn>';
    save();
  }
  function face(name) {
    var n = S && S.npcs[name];
    var src = XX.npcImg(name, S, 1) || (n ? (XX.img.src(n.img) || generic(n.race, n.sex)) : '');
    return pic(src, name, 'fa');
  }
  function npcPic(name, v) { return XX.npcImg(name, S) || XX.img.src(v.img); }
  /* DS 常混用半形標點：中文句子裡的 , ? ! : ; 轉成全形（只轉前後有中文的） */
  var CJK = '[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]';
  var FW = { ',': '，', '?': '？', '!': '！', ':': '：', ';': '；' };
  function fw(s) {
    return String(s).replace(new RegExp('(' + CJK + ')\\s*([,?!:;])|([,?!:;])\\s*(?=' + CJK + ')', 'g'), function (m, a, p1, p2) {
      return a ? a + FW[p1] : FW[p2];
    });
  }
  function renderBlocks(bl) {
    var h = '', btns = '';
    bl = bl.map(function (b) { var c = {}; for (var k in b) c[k] = (k === 't' || k === 'h') ? fw(b[k]) : b[k]; return c; });
    bl.forEach(function (b) {
      if (b.k === 'st') h += '<div class="st">' + esc(b.t) + '</div>';
      else if (b.k === 'd') {
        var m = /^【([^】]{1,12})】\s*([\s\S]*)$/.exec(b.t);
        if (m) h += '<p class="d">' + face(m[1]) + '<span><span class="nm">' + esc(m[1]) + '</span>' + esc(m[2]) + '</span></p>';
        else h += '<p>' + esc(b.t) + '</p>';
      }
      else if (b.k === 'btn') btns += '<button data-send="' + esc(b.s) + '" title="' + esc(b.s) + '">' + esc(b.t) + '</button>';
      else if (b.k === 'col') h += '<details><summary>' + esc(b.h || '展開') + '</summary><div style="white-space:pre-wrap">' + esc(b.t) + '</div></details>';
      else if (b.k === 'hr') h += '<hr>';
      else h += '<p>' + esc(b.t).replace(/\n/g, '<br>') + '</p>';
    });
    if (btns) h += '<div class="btns">' + btns + '</div>';
    return h;
  }
  /* 面板代送的【研習】【隱居】【升遷】【開局】【應命】【婉拒】訊息後半是給 AI 的指示，劇情串流裡只顯示玩家看得懂的部分 */
  function showU(t) {
    t = String(t || '');
    if (!/^【(研習|隱居|升遷|開局|應命|婉拒|出征)】/.test(t)) return t;
    return t.replace(/\n?（[^（）]*(事件|面板已|szs|不要再)[^（）]*）/g, '').replace(/[^。\n]*(npc 事件|favor 事件|已在面板建檔)[^。\n]*。/g, '')
      .replace(/\n?請從這個開局寫起：/, '\n').replace(/面板已結算：/g, '').replace(/面板判定：/g, '')
      .replace(/\s*請(描寫|寫出)[\s\S]*$/, '').replace(/\n{2,}/g, '\n').trim();
  }
  function renderStream() {
    var box = $('stream'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = hist.map(function (it, i) {
      if (it.r === 'u') return '<div class="msg u"><div class="ub">' + esc(showU(it.t)) + '</div></div>';
      var last = i === hist.length - 1;
      var bl = last ? it.b : (it.b || []).filter(function (b) { return b.k !== 'btn'; });
      return '<div class="msg a">' + renderBlocks(bl || []) + '</div>';
    }).join('') || '<p class="small" style="text-align:center;margin-top:40px">劇情會顯示在這裡。</p>';
    if (atBottom || renderStream.first !== false) { box.scrollTop = box.scrollHeight; renderStream.first = false; }
  }
  $('stream').addEventListener('click', function (e) {
    var b = e.target.closest('[data-send]'); if (!b) return;
    if (btnSend()) sendText(b.dataset.send); else draft(b.dataset.send);   /* 預設直接送出；關掉後改成先填進輸入框 */
  });

  /* ---------- 三欄 ---------- */
  function render() {
    if (!S) {
      ['tTime', 'tPlace', 'tStones', 'tLife'].forEach(function (id) { $(id).textContent = '—'; });
      $('tHint').textContent = '尚未建立角色'; $('meName').textContent = '—'; $('meSub').textContent = '';
      $('meAvatar').innerHTML = '<span class="av-in">？</span>'; $('meRealm').textContent = '—'; $('meXp').textContent = ''; $('meBar').style.width = '0';
      $('meKv').innerHTML = ''; $('meArts').innerHTML = ''; $('meGear').innerHTML = ''; $('meLook').textContent = '';
      $('pendBox').hidden = true; $('npcs').innerHTML = ''; $('items').innerHTML = ''; $('quests').innerHTML = ''; $('itemTabs').innerHTML = '';
      return;
    }
    var p = S.player, nx = E.nextEvent(S), st = p.stats;
    $('tTime').textContent = E.timeLabel(S);
    $('tPlace').textContent = '📍 ' + (S.place || '未定');
    $('tStones').textContent = '💰 ' + S.money + ' 錢';
    $('tLife').textContent = '⚔ 兵 ' + S.troops + '/' + E.troopCap(S);
    $('tLife').title = '士氣 ' + E.morale(S) + '；每月軍餉 ' + E.troopPay(S) + ' 錢' + (S.office && S.rank > 0 ? '（公家出大部分）' : '（私兵，全由你出）') + '；按【出征】打仗';
    document.querySelector('[data-q="battle"]').classList.toggle('dim', !S.troops || S.dead);
    $('tLife').classList.toggle('warn', S.hurt === '重傷' || S.hurt === '瀕死');
    $('tHint').textContent = nx ? '天下大勢｜' + nx.ev.name + (nx.broken ? '（前提已破）' : '') + '：還有 ' + nx.label : '';
    $('tHint').title = nx ? nx.ev.where + '：' + nx.ev.text + '\n前提：' + nx.ev.pre : '';

    var psrc = XX.img.src(p.img) || generic();
    $('meAvatar').outerHTML = '<div class="avatar" id="meAvatar" data-zoom="' + esc(XX.img.src(p.img)) + '">' + pic(psrc, p.name, 'av-in') + '</div>';
    $('meName').textContent = p.name;
    $('meSub').textContent = p.gender + '・' + S.life.age + '歲・' + (p.ident || '') + (p.zi ? '・字' + p.zi : '') + (p.hao ? '・人稱「' + p.hao + '」' : '');
    var hc0 = p.home && E.cityById(p.home), cl0 = E.clanOf(p.clan);
    $('meSub').title = [hc0 ? '籍貫：' + E.cityLabel(hc0, S) : '', cl0 && cl0.id !== 'ping' ? '家世：' + cl0.name : '', p.aim ? '志向：' + p.aim : '', p.bio ? '生平：' + p.bio : ''].filter(Boolean).join('\n');
    var gen = (E.isMil(S) ? XX.RANK_MIL : XX.RANK_CIV)[S.rank] || E.rankName(S.rank);
    $('meRealm').textContent = E.rankLabel(S) + (S.office && S.office !== gen ? '（第' + S.rank + '階・' + (E.isMil(S) ? '武職' : '文職') + '，同' + gen + '）' : '');
    var need = E.needMerit(S), can = E.canPromote(S);
    $('meXp').textContent = need ? (can ? '可申請升遷・' : '功績 ') + S.merit + ' / ' + need : '功績 ' + S.merit;
    $('meXp').classList.toggle('bn', can);
    document.querySelector('[data-q="promote"]').classList.toggle('glow', can);
    $('meBar').style.width = (need ? Math.min(100, Math.floor(S.merit / need * 100)) : 100) + '%';
    var kv = XX.STATS.map(function (k) {
      return [k, st[k] + '　' + E.statWord(st[k]), 'stats', XX.STAT_TIP[k] + '（天賦上限 ' + (p.pot[k] || st[k]) + '）'];
    }).concat([
      ['特技', (p.trait || '無') + (p.traitDesc ? '：' + p.traitDesc : ''), 'trait', traitTip(p.trait)],
      ['主公', S.lord || '無', '', ''],
      ['士氣', S.troops ? E.morale(S) + '（兵 ' + S.troops + '）' : '—', 'battle', ''],
      ['名望', String(S.fame), 'fame', ''],
      ['德望', String(S.virtue), 'fame', ''],
      ['傷勢', S.hurt, 'hurt', '']
    ]);
    $('meKv').innerHTML = kv.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd' + (r[3] ? ' data-tip="' + esc(r[3]) + '"' : r[2] ? ' data-codex="' + r[2] + '"' : '') + (r[0] === '傷勢' && S.hurt !== '無' ? ' class="red"' : '') + '>' + esc(r[1]) + '</dd>';
    }).join('');
    var KO = { '兵法': 0, '武藝': 1, '學問': 2, '技藝': 3 };
    var arts = S.arts.map(function (a, i) { return { a: a, i: i }; }).sort(function (x, y) {
      return ((KO[x.a.kind] == null ? 4 : KO[x.a.kind]) - (KO[y.a.kind] == null ? 4 : KO[y.a.kind])) || (y.a.lv - x.a.lv);
    });
    $('meArts').innerHTML = arts.length ? arts.map(function (o) {
      var a = o.a;
      return '<li class="art" data-art="' + o.i + '" data-tip="' + esc(a.desc) + '">' + esc(a.name) + ' <small>' + esc(a.kind) + '・' + XX.ART_LV[a.lv | 0] + '</small></li>';
    }).join('') : '<li class="empty">尚無</li>';
    var gear = S.items.filter(function (i) { return i.cat === '兵器' || i.cat === '坐騎'; });
    $('meGear').innerHTML = gear.length ? gear.map(function (i) {
      return '<li data-tip="' + esc(i.desc) + '">' + (i.cat === '坐騎' ? '🐎 ' : '🗡 ') + esc(i.name) + '</li>';
    }).join('') : '<li class="empty">尚無</li>';
    $('meLook').textContent = [p.look, p.outfit].filter(Boolean).join('；') || '（未描述）';

    var foeNow = S.foe && S.troops > 0 && E.absNow(S) - S.foe.at <= 2 ? S.foe : null;
    $('pendBox').hidden = !S.pending.length && !foeNow;
    $('pending').innerHTML = (foeNow ? '<li><b>⚔ 兩軍對峙：' + esc(foeNow.name) + '</b><br><small>' + (foeNow.all ? '整個戰場約 ' + foeNow.all + ' 人，你這一部對上' : '') + '約 ' + foeNow.n + ' 人・' + esc(XX.FOES[foeNow.q][0]) + (foeNow.light ? '・輕騎' : '') + (foeNow.lead ? '，' + esc(foeNow.lead) + '率領' : '') + '。要開戰就按出征，由面板判定勝負、傷亡與功績。</small>' +
      '<div class="pb"><button data-foe="go">出征</button><button data-foe="no">不打</button></div></li>' : '') + S.pending.map(function (p, i) {
      var e = p.e, t, sub, yes = '收下', no = '不收';
      if (p.kind === 'offer') {
        var tier = e.kind === '投效' ? -1 : E.postTier(e.post);
        t = '📜 ' + esc(e.from || '有人') + '：' + esc(e.kind) + (e.post ? '「' + esc(e.post) + '」' : '');
        sub = (tier >= 0 ? '官階：' + E.rankName(tier) + '。' : '') + (tier >= 0 && tier < S.rank ? '比你現在的官階低，接受後官階不變，以原職兼領。' : '') + esc(e.note || '') + (e.kind === '招攬' && e.from ? '（接受後主公改為' + esc(e.from) + '）' : '') + (e.kind === '投效' ? '（接受後' + esc(e.from || '他') + '成為你麾下的' + esc(e.post || '部屬') + '，你的主公與官職不變）' : '');
        yes = '接受'; no = '婉拒';
      } else if (p.kind === 'sync') {
        t = '⚖ 劇情與面板不一致';
        sub = e.items.map(function (it) {
          return '劇情：「' + esc(it.q) + '」<br>' + (it.k === 'troops' ? '→ 部下約 <b>' + it.to + '</b> 人，面板是 <b>' + S.troops + '</b> 人' + (it.after != null ? '（照 AI 送的折損確認後是 ' + it.after + '）' : '') : '→ 傷勢像是 <b>' + it.to + '</b>，面板是 <b>' + (S.hurt || '無') + '</b>');
        }).join('<br>') + '<br>照劇情：面板改成劇情的數字。照面板：下回合請 AI 順勢更正。';
        yes = '照劇情改'; no = '照面板';
      } else if (p.kind === 'duel') {
        var dp = E.duelPlan(S, e);
        t = '🗡 單挑：' + esc(e.name) + (e.n > 1 ? ' 等 ' + e.n + ' 人' : '');
        sub = '對方武力約 ' + e.wu + (e.n > 1 ? '（多打一，每多一人算 +8）' : '') + '，你的武力 ' + S.player.stats['武力'] + (S.hurt && S.hurt !== '無' ? '（' + S.hurt + '）' : '') + '。勝算約 <b>' + Math.round(dp.p * 100) + '%</b>，輸了會受傷，差太多可能喪命。' + esc(e.why || '');
        yes = '應戰'; no = '避戰';
      } else if (p.kind === 'troops') {
        var room = Math.max(0, E.troopCap(S) - S.troops);
        if (e.n < 0) { t = '⚔ 兵馬 ' + e.n; sub = esc(e.why || '') + '（現有 ' + S.troops + '，確認後剩 ' + Math.max(0, S.troops + e.n) + '。劇情沒有這回事就按「沒有」）'; yes = '確認'; no = '沒有'; }
        else { t = '⚔ 兵馬 +' + e.n; sub = esc(e.why || '') + '（目前官階最多統領 ' + E.troopCap(S) + '，還能收 ' + room + '）'; yes = '收編'; }
      } else if (p.kind === 'art') { t = esc(e.name); sub = esc(e.kind || '學問') + '。' + esc(e.desc || '') + (e.from ? '（' + esc(e.from) + '）' : ''); yes = '學'; no = '不學'; }
      else { t = esc(e.name); sub = esc(e.cat || '') + '。' + esc(e.desc || '') + (e.from ? '（' + esc(e.from) + '）' : ''); }
      return '<li><b>' + t + '</b><br><small>' + sub + '</small>' +
        '<div class="pb"><button data-pend="' + i + '" data-ok="1">' + yes + '</button><button data-pend="' + i + '" data-ok="0">' + no + '</button></div></li>';
    }).join('');
    /* 人物欄：活著的依最近互動排前面，已故的收進底部摺疊區 */
    var all = Object.keys(S.npcs), byUpd = function (a, b) { return (S.npcs[b].upd || 0) - (S.npcs[a].upd || 0); };
    var live = all.filter(function (n) { return !S.npcs[n].gone && !E.isExtra(S, n); }).sort(byUpd);
    var extra = all.filter(function (n) { return E.isExtra(S, n); }).sort(byUpd);
    var dead = all.filter(function (n) { return S.npcs[n].gone; }).sort(byUpd);
    function npcRow(n) {
      var v = S.npcs[n], c = XX.REL[v.rel] || '#8a8f98';
      return '<details class="npc' + (v.gone ? ' gone' : '') + '" style="border-left-color:' + c + '"><summary>' + face(n) +
        '<span class="nm"><b>' + esc(n) + '</b><small>' + esc([v.tie, v.who, E.npcAge(S, v) ? E.npcAge(S, v) + '歲' : ''].filter(Boolean).join('・')) + '</small></span>' +
        '<span class="fv" style="color:' + c + '">' + (v.gone ? '✝' : esc(v.rel || '陌生') + ' ' + (v.favor | 0)) + '</span></summary>' +
        '<div class="bd">' + (npcPic(n, v) ? '<img class="npc-pic" src="' + esc(npcPic(n, v)) + '" data-zoom="' + esc(npcPic(n, v)) + '" alt="">' : '') +
        (v.aka && v.aka.length ? '<small>曾用名：' + esc(v.aka.join('、')) + '</small><br>' : '') +
        esc(v.desc || '') + (v.gone ? '<br>✝ ' + esc(v.gone) : '') +
        '<div class="npc-acts">' + (v.gone ? '<button data-nact="alive" data-n="' + esc(n) + '">其實還活著</button>' :
          '<button data-nact="dead" data-n="' + esc(n) + '">標記已故</button>' + (E.isExtra(S, n) ? '<button data-nact="back" data-n="' + esc(n) + '">移回清單</button>' : '<button data-nact="extra" data-n="' + esc(n) + '">移到路人</button>')) +
          '<button data-nact="ren" data-n="' + esc(n) + '">改名／合併</button><button data-nact="realm" data-n="' + esc(n) + '">修改身分</button></div></div></details>';
    }
    $('npcCount').textContent = all.length ? '（' + live.length + (extra.length ? '・路人' + extra.length : '') + (dead.length ? '・已故' + dead.length : '') + '）' : '';
    var openDead = $('npcDead') && $('npcDead').open, openExtra = $('npcExtra') && $('npcExtra').open;
    $('npcs').innerHTML = all.length ? live.map(npcRow).join('') +
      (extra.length ? '<details id="npcExtra" class="npc-dead"' + (openExtra ? ' open' : '') + '><summary>路人（' + extra.length + '）</summary>' + extra.map(npcRow).join('') + '</details>' : '') +
      (dead.length ? '<details id="npcDead" class="npc-dead"' + (openDead ? ' open' : '') + '><summary>已故（' + dead.length + '）</summary>' + dead.map(npcRow).join('') + '</details>' : '')
      : '<p class="small">還沒有認識的人。</p>';

    $('itemTabs').innerHTML = XX.ITEM_CATS.map(function (c) {
      var n = S.items.filter(function (i) { return i.cat === c; }).length;
      return '<button data-tab="' + c + '"' + (c === itemTab ? ' class="on"' : '') + '>' + c + (n ? ' ' + n : '') + '</button>';
    }).join('');
    var its = S.items.filter(function (i) { return i.cat === itemTab; });
    $('items').innerHTML = its.length ? its.map(function (i) {
      var isrc = XX.img.src(i.img);
      return '<div class="cell' + (isrc ? ' has-img' : '') + '" data-item="' + esc(i.name) + '"' + (isrc ? ' style="background-image:url(' + esc(isrc) + ')"' : '') + ' data-tip="' + esc((i.uq ? '✦天地唯一　' : '') + i.name + '：' + (i.desc || '') + (i.from ? '（' + i.from + '）' : '') + '（點一下可以扣除或丟棄）') + '"><b>' + (i.uq ? '✦' : '') + esc(i.name) + '</b>' + (i.n > 1 ? '<i>×' + i.n + '</i>' : '') + '</div>';
    }).join('') : '<div class="none">空</div>';

    var qs = S.quests.filter(function (q) { return !q.done; });
    $('quests').innerHTML = qs.length ? qs.map(function (q) {
      return '<li data-quest="' + esc(q.name) + '" data-tip="' + esc((q.note ? q.note + '　' : '') + '（點一下可以標為完成或放棄）') + '">' + esc(q.name) + ' <small>' + esc(q.stage || '') + '</small></li>';
    }).join('') : '<li class="empty">目前沒有</li>';
  }
  /* 任務手動結案：AI 漏送完成事件時，玩家自己收掉；下回合告訴 AI */
  $('quests').addEventListener('click', function (e) {
    var li = e.target.closest('[data-quest]'); if (!li || !S) return;
    var q = S.quests.filter(function (x) { return x.name === li.dataset.quest && !x.done; })[0]; if (!q) return;
    modal('<h3>📜 ' + esc(q.name) + '</h3>' + (q.note ? '<p>' + esc(q.note) + '</p>' : '') +
      '<p class="small">劇情裡已經結束、面板卻沒收掉時，可以在這裡手動結案。下一回合會告訴 AI。</p>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn" id="qGiveUp">放棄</button><button class="btn pri" id="qDone">完成</button></div>');
    function end(how) {
      q.done = true; q.end = how;
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家把任務「' + q.name + '」標為' + how + '，不必再送這個任務的事件';
      E.log(S, how + '任務：' + q.name + '（手動）');
      save(); render(); closeModal(); toast(how + '：' + q.name);
    }
    $('qDone').onclick = function () { end('完成'); };
    $('qGiveUp').onclick = function () { end('放棄'); };
  });
  /* 補登人物：AI 沒送 npc 事件時，玩家輸入名字，面板先建一筆，並請 AI 下回合補齊資料（放在上回合更正，跟下一則訊息一起送） */
  $('npcAdd').onclick = function () {
    if (!S) return;
    modal('<h3>＋補登人物</h3><p class="small">劇情裡已經出場、但人物欄沒有的人。面板會先建檔，下回合請 AI 補上身分、年紀、外貌與行程。</p>' +
      '<div class="fld"><label>名字（照劇情裡的寫法）</label><input id="naName" maxlength="12" placeholder="例如：林書瑤"></div>' +
      '<div class="fld"><label>跟你的關係（選填）</label><select id="naTie"><option value="">不指定</option>' + Object.keys(XX.TIES).map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
      '<p class="small">選了關係，好感會請 AI 依劇情給一個初始值。</p></div>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="naGo">補登</button></div>');
    $('naName').focus();
    $('naGo').onclick = function () {
      var n = ($('naName').value || '').replace(/[\s【】「」]/g, '').slice(0, 12);
      if (!n) { toast('請輸入名字'); return; }
      var had = !!S.npcs[n], tie = $('naTie').value, T = XX.TIES[tie];
      if (!had) S.npcs[n] = { who: '待補', where: S.place || '', favor: 0, rel: '陌生', avatar: '', desc: '', met: E.timeLabel(S), seen: S.tn || 0 };
      else { delete S.npcs[n].gone; delete S.npcs[n].extra; S.npcs[n].seen = S.tn || 0; }
      var q = S.npcs[n];
      if (T) { q.tie = tie; if (!q.rel || q.rel === '陌生') q.rel = T[1]; q.favorAsk = 1; }
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家補登人物：「' + n + '」' + (T ? '是玩家的' + tie + '，' : '') + '已經在劇情中出場，但面板沒有完整資料；這回合請在 szs 區塊送一筆 npc 事件補齊（name、who、age、sex、where、plan、desc、look）' +
        (T ? '，並依劇情送一筆 {"type":"favor","name":"' + n + '","init":初始好感} 設定初始好感（-60～60，例如感情好的父母約 40，關係冷淡約 0）' : '') + '，之後這個人物有變化也要照常回報';
      E.log(S, '補登人物：' + n + '（手動）'); save(); render(); closeModal();
      toast(had ? n + ' 已在清單上，下回合請 AI 補資料' : '已補登 ' + n + '，下回合 AI 會補上資料');
    };
  };
  /* 人物手動處理：AI 漏送死亡事件時玩家自己標記已故；一次性的路人收進路人區。死活的更正下回合告訴 AI */
  $('npcs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-nact]'); if (!b || !S) return;
    var n = b.dataset.n, v = S.npcs[n], act = b.dataset.nact; if (!v) return;
    function fix(t) { S.fix = (S.fix ? S.fix + '；' : '') + t; }
    if (act === 'dead') {
      modal('<h3>✝ ' + esc(n) + '</h3><div class="fld"><label>怎麼死的（下回合會告訴 AI）</label><input id="ngWhy" maxlength="20" value="已身亡"></div>' +
        '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="ngGo">標記已故</button></div>');
      $('ngGo').onclick = function () {
        var why = ($('ngWhy').value || '已身亡').trim().slice(0, 20) || '已身亡';
        v.gone = why; delete v.extra;
        fix('玩家更正：「' + n + '」已經死亡（' + why + '），之後不要再讓他出場或行動');
        E.log(S, n + '已故：' + why + '（手動）'); save(); render(); closeModal(); toast(n + ' 已標記為已故');
      };
    } else if (act === 'alive') {
      delete v.gone; v.seen = S.tn || 0;
      fix('玩家更正：「' + n + '」其實還活著');
      E.log(S, n + '其實還活著（手動）'); save(); render(); toast(n + ' 移回清單');
    } else if (act === 'extra') {
      v.extra = 1; save(); render(); toast(n + ' 已移到路人');
    } else if (act === 'back') {
      delete v.extra; v.seen = S.tn || 0; save(); render(); toast(n + ' 移回清單');
    } else if (act === 'realm') {
      /* 劇情裡這個人升官、投奔他人或換了身分，AI 卻沒送 npc 事件時，玩家自己補 */
      modal('<h3>修改身分：' + esc(n) + '</h3><p class="small">劇情裡這個人升官、改投他人或換了身分，人物欄卻沒更新時用。改完會通知 AI 以此為準。</p>' +
        '<div class="fld"><label>身分</label><input id="nrIn" maxlength="30" value="' + esc(v.who || '') + '" placeholder="例如：涿縣縣尉，劉備的部將"></div>' +
        '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="nrGo">確定</button></div>');
      $('nrIn').focus();
      $('nrGo').onclick = function () {
        var to = ($('nrIn').value || '').trim().slice(0, 30);
        if (!to || to === v.who) { closeModal(); return; }
        var was = v.who || '不明'; v.who = to; S.seq = (S.seq || 0) + 1; v.upd = S.seq;
        E.log(S, '（手動修正）' + n + '的身分：' + was + '→' + to + '。');
        fix('玩家更正：' + n + '現在的身分是' + to + '，之後以此為準');
        save(); render(); closeModal(); toast(n + ' 的身分已更新');
      };
    } else if (act === 'ren') {
      /* 改名／合併：劇情裡取了名字、或 AI 用新名字另建了一筆時用 */
      var others = Object.keys(S.npcs).filter(function (x) { return x !== n; });
      modal('<h3>改名／合併：' + esc(n) + '</h3><p class="small">劇情裡這個人有了新名字時用。新名字如果已經在人物欄（AI 另外建了一筆），兩筆會合併成一筆：好感取比較高的，關係、外貌、描述以新名字那筆為準，缺的用舊的補。</p>' +
        '<div class="fld"><label>新名字</label><input id="rnTo" maxlength="12" list="rnList" placeholder="例如：青篁"><datalist id="rnList">' + others.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
        '<p class="small" id="rnHint"></p><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="rnGo">確定</button></div>');
      var hint = function () { var t = ($('rnTo').value || '').replace(/[\s【】「」]/g, ''); $('rnHint').textContent = t && t !== n && S.npcs[t] ? '「' + t + '」已經在人物欄，會把兩筆合併。' : ''; };
      $('rnTo').oninput = hint; $('rnTo').focus();
      $('rnGo').onclick = function () {
        var to = ($('rnTo').value || '').replace(/[\s【】「」]/g, '').slice(0, 12);
        if (!to || to === n) { toast('請輸入新名字'); return; }
        if (to === S.player.name) { toast('不能用主角的名字'); return; }
        var how = E.renameNpc(S, n, to); if (!how) return;
        fix('玩家更正：「' + n + '」現在叫「' + to + '」' + (how === 'merge' ? '，兩者是同一人' : '') + '，之後一律用「' + to + '」稱呼並送事件');
        save(); render(); closeModal(); toast(how === 'merge' ? '已把「' + n + '」併入 ' + to : n + ' 改名為 ' + to);
      };
    }
  });
  /* 時間校正：AI 正文寫了時間經過卻沒送 time 時，玩家自己把時間往後調 */
  $('tTime').addEventListener('click', function () {
    if (!S || S.dead) return;
    var pre = [['shi', 1, '一個時辰'], ['shi', 6, '半日'], ['day', 1, '一日'], ['day', 3, '三日'], ['day', 10, '一旬'], ['month', 1, '一個月']];
    modal('<h3>⏳ 校正時間</h3><p class="small">劇情裡已經過了一段時間，上方的時間卻沒跟上時用。只能往後調：期間的天下大事照常發生，傷勢照常好轉，軍餉照扣；不發俸祿、不算研習進度。想退回過去，請用平台的「回溯」。</p>' +
      '<p>現在：' + esc(E.timeLabel(S)) + '</p>' +
      '<div class="fld"><label>往後調</label><div class="chips">' + pre.map(function (c) { return chip('tfx', c[0] + ':' + c[1], false, c[2]); }).join('') + '</div></div>' +
      '<div class="fld"><label>或自己填</label><input id="tfN" type="number" min="1" max="29" value="1" style="width:6em"> <select id="tfU" style="width:auto"><option value="shi">時辰（最多 11）</option><option value="day" selected>日（最多 29）</option><option value="month">月（最多 12）</option></select></div>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="tfGo">往後調</button></div>');
    $('mBody').querySelectorAll('[data-tfx]').forEach(function (b) { b.onclick = function () {
      var p = b.dataset.tfx.split(':'); $('tfU').value = p[0]; $('tfN').value = p[1];
      $('mBody').querySelectorAll('[data-tfx]').forEach(function (x) { x.classList.toggle('on', x === b); });
    }; });
    $('tfGo').onclick = function () {
      var from = E.timeLabel(S), f = E.fixTime(S, $('tfU').value, $('tfN').value);
      if (!f) { toast('請填 1 以上的數字'); return; }
      save(); render(); closeModal();
      toast('時間：' + from + ' → ' + E.timeLabel(S) + (f.length ? '；期間發生了' + f.map(function (x) { return x.name; }).join('、') : ''));
    };
  });
  /* 技藝：點開看說明與熟練度，可以放下；下回合告訴 AI */
  /* 外表：玩家自己改中文描述，下回合請 AI 送 me 事件補英文外貌（立繪跟著重畫） */
  $('meLook').addEventListener('click', function () {
    if (!S) return;
    var p = S.player, cur = [p.look, p.outfit].filter(Boolean).join('；');
    modal('<h3>修改外表</h3><p class="small">換了衣服、化形或外貌改變時用。改完下回合會請 AI 照這段描述更新立繪。</p>' +
      '<div class="fld"><label>外表與穿著（一句話）</label><input id="lkIn" maxlength="80" value="' + esc(cur) + '"></div>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="lkGo">確定</button></div>');
    $('lkIn').focus();
    $('lkGo').onclick = function () {
      var t = ($('lkIn').value || '').trim().slice(0, 80);
      if (!t || t === cur) { closeModal(); return; }
      p.look = t; p.outfit = '';
      E.log(S, '（手動修正）外表改為：' + t + '。');
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家更新了外表：' + t + '；這回合送一個 me 事件，look 寫英文一句外貌與穿著，zh 照抄這段中文';
      save(); render(); closeModal(); toast('外表已更新，下回合會請 AI 重畫立繪');
    };
  });
  $('meArts').addEventListener('click', function (e) {
    var li = e.target.closest('[data-art]'); if (!li || !S) return;
    var i = +li.dataset.art, a = S.arts[i]; if (!a) return;
    modal('<h3>📜 ' + esc(a.name) + '</h3><p>' + esc(a.kind) + '・' + XX.ART_LV[a.lv | 0] + (a.lv < XX.ART_LV.length - 1 ? '（研習進度 ' + Math.floor(a.prog || 0) + '/' + ((a.lv + 1) * 3) + ' 月）' : '') + '</p><p>' + esc(a.desc || '（沒有說明）') + '</p>' +
      '<p class="small">可以用【研習】精進這門技藝，有師父在身邊會快一些。</p>' +
      '<div class="nav"><button class="btn" data-a="close">關閉</button><button class="btn" id="artDel" style="border-color:var(--red);color:var(--red)">放下這門技藝</button></div>');
    $('artDel').onclick = function () {
      if (!confirm('確定從面板移除「' + a.name + '」？')) return;
      S.arts.splice(i, 1);
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家更正：已放下技藝「' + a.name + '」，之後不要再讓玩家使用或提起它';
      E.log(S, '放下技藝：' + a.name + '（手動）'); save(); render(); closeModal(); toast('已移除：' + a.name);
    };
  });
  /* 物品手動處理：AI 漏扣時玩家自己扣掉或丟棄；下回合告訴 AI */
  $('items').addEventListener('click', function (e) {
    var c = e.target.closest('[data-item]'); if (!c || !S) return;
    var it = S.items.filter(function (x) { return x.name === c.dataset.item; })[0]; if (!it) return;
    var isrc = XX.img.src(it.img);
    modal('<h3>🎒 ' + esc(it.name) + (it.n > 1 ? ' ×' + it.n : '') + '</h3>' +
      (isrc ? '<img class="npc-pic" src="' + esc(isrc) + '" data-zoom="' + esc(isrc) + '" alt="">' : '') +
      (it.desc ? '<p>' + esc(it.desc) + '</p>' : '') + (it.from ? '<p class="small">來源：' + esc(it.from) + '</p>' : '') +
      '<p class="small">劇情裡已經用掉、面板卻沒扣，可以在這裡手動扣除。下一回合會告訴 AI。</p>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn" id="iDrop">全部丟棄</button><button class="btn pri" id="iUse">扣除 1 個</button></div>');
    function done(n, how) {
      it.n -= n; if (it.n <= 0) { S.items.splice(S.items.indexOf(it), 1); E.uniqMove(S, it, how === '扣除' ? 'used' : 'lost'); }
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家在面板上' + how + '「' + it.name + '」' + (how === '扣除' ? '×' + n + '（劇情中已用掉）' : '') + '，不必再送這件物品的 use 事件';
      E.log(S, how + it.name + (n > 1 ? '×' + n : '') + '（手動）');
      save(); render(); closeModal(); toast(how + '：' + it.name);
    }
    $('iUse').onclick = function () { done(1, '扣除'); };
    $('iDrop').onclick = function () { done(it.n, '丟棄'); };
  });
  $('itemTabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (b) { itemTab = b.dataset.tab; render(); }
  });

  /* ---------- 提示、浮層、紀事卷 ---------- */
  var tip = $('tip');
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest('[data-tip],[data-codex]');
    if (!t) { tip.hidden = true; return; }
    var txt = t.dataset.tip;
    if (!txt && t.dataset.codex) { var c = XX.CODEX[t.dataset.codex]; if (c) txt = c.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120) + '…（點擊看全文）'; }
    if (!txt) { tip.hidden = true; return; }
    tip.textContent = txt; tip.hidden = false;
    var r = t.getBoundingClientRect(), x = Math.min(r.left, innerWidth - 300), y = r.bottom + 6;
    if (y + 120 > innerHeight) y = r.top - tip.offsetHeight - 6;
    tip.style.left = Math.max(6, x) + 'px'; tip.style.top = Math.max(6, y) + 'px';
  });
  function modal(html) { $('mBody').innerHTML = html; $('modal').hidden = false; }
  function closeModal() { $('modal').hidden = true; }
  var toastT = 0;
  function toast(s) { var t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }

  document.addEventListener('click', function (e) {
    var z = e.target.closest('[data-zoom]');
    if (z && z.dataset.zoom) { modal('<img src="' + esc(z.dataset.zoom) + '" alt="" style="width:100%;border-radius:8px">'); return; }
    var c = e.target.closest('[data-codex]');
    if (c && XX.CODEX[c.dataset.codex]) { var x = XX.CODEX[c.dataset.codex]; modal('<h3>' + x.title + '</h3>' + x.html); return; }
    var a = e.target.closest('[data-a]'); if (!a) return;
    var act = a.dataset.a;
    if (act === 'close') { if (!$('modal').dataset.lock) closeModal(); }
    else if (act === 'min') post({ t: 'min' });
    else if (act === 'menu') openMenu();
    else if (act === 'music') { if (window.SGMusic) toast(SGMusic.toggle() ? '背景音樂已開啟' : '背景音樂已關閉'); }
    else if (act === 'map') openMap();
    else if (act === 'cloud') { if (cs.st === 'conflict') openConflict(); else openMenu(); }
    else if (act === 'lore') {   /* 新的（或剛更新的）排最上面，沒看過的標「新」 */
      var ls = S ? S.lore.map(function (l, i) { return { l: l, u: l.upd || i }; }).sort(function (x, y) { return y.u - x.u; }).map(function (x) { return x.l; }) : [];
      modal('<h3>見聞' + (ls.length ? '（' + ls.length + '）' : '') + '</h3>' + (ls.length ? '<ul>' + ls.map(function (l) { return '<li>' + (l.seen === false ? '<span style="color:var(--gold)">【新】</span>' : '') + '<b>' + esc(l.name) + '</b>：' + esc(l.text) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
      if (S && ls.some(function (l) { return l.seen === false; })) { S.lore.forEach(function (l) { l.seen = true; }); save(); }
    }
    else if (act === 'log') modal('<h3>紀事</h3>' + (S ? '<ul>' + S.log.slice().reverse().map(function (l) { return '<li><small>' + esc(l.t) + '</small> ' + esc(l.s) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
  });
  $('modal').addEventListener('click', function (e) { if (e.target === this && !this.dataset.lock) closeModal(); });

  /* 窄螢幕分頁 */
  $('mtabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b) return;
    $('app').dataset.m = b.dataset.m;
    [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
  });

  /* ---------- 選單：匯出、匯入、重建 ---------- */
  /* 匯出：存檔碼不帶圖片（太長），但玩家立繪縮成小圖一起帶走，匯入後不必重畫 */
  /* z：壓縮格式（雲端用）；withPic＝false 不附立繪；src：指定存檔（預設目前角色） */
  function expCode(cb, z, withPic, src) {
    var S0 = src || S, c = S0.player && S0.player.img, d = c && c.data;
    var done = function (pd) {
      var o = JSON.parse(JSON.stringify(S0));
      if (pd && o.player.img) o.player.img.pd = pd;
      if (z) ST.exportCodeZ(o).then(cb); else cb(ST.exportCode(o));
    };
    if (!d || withPic === false) return done('');
    var im = new Image();
    im.onload = function () {
      try {
        var w = 192, h = Math.round(w * im.height / im.width), cv = document.createElement('canvas');
        cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
        done(cv.toDataURL('image/jpeg', 0.75));
      } catch (e) { done(''); }
    };
    im.onerror = function () { done(''); };
    im.src = d;
  }
  function zCode(cb, withPic, src) { expCode(cb, true, withPic, src); }
  /* 複製到剪貼簿：先用 Clipboard API，不行就選取文字框後 execCommand（手機也可用） */
  function copyBox(ta) {
    var v = ta.value; if (!v) return toast('還沒有存檔碼');
    var ok = function () { toast('已複製存檔碼'); };
    var old = function () {
      try {
        ta.removeAttribute('readonly'); ta.focus(); ta.select(); ta.setSelectionRange(0, v.length);
        if (document.execCommand('copy')) ok(); else toast('無法自動複製，請長按文字框手動複製');
      } catch (e) { toast('無法自動複製，請長按文字框手動複製'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  function impFix(s) {
    var c = s.player && s.player.img;
    if (c && c.pd) { c.data = c.pd; delete c.pd; c.st = 'ok'; }
    if (XX.img) XX.img.retryFailed(s);
    return s;
  }
  function btnSend() { try { return localStorage.getItem('sz-btnsend') !== '0'; } catch (e) { return true; } }
  /* 找回先前的角色：列出被備份起來的舊角色（誤判清空、重新開始、刪除角色時都會備份），這個對話的排前面 */
  function openOld() {
    ST.keys('conv:').then(function (ks) {
      ks = ks.filter(function (k) { return k.indexOf('~old~') > 0; });
      return Promise.all(ks.map(function (k) { return ST.get(k).then(function (s) { return s && s.player ? { k: k, s: s } : null; }); }));
    }).then(function (list) {
      list = (list || []).filter(Boolean).map(function (o) {
        var suf = o.k.split('~old~')[1], t = +suf > 1e12 ? +suf : (o.s.created || 0);
        return { k: o.k, s: o.s, t: t, mine: o.k.indexOf(key() + '~old~') === 0 };
      }).sort(function (a, b) { return (b.mine - a.mine) || (b.t - a.t); }).slice(0, 20);
      if (!list.length) { modal('<h3>找回先前的角色</h3><p>沒有找到備份的角色。</p><p class="small">只有在瀏覽器能正常存檔時才會留下備份；瀏覽器關掉會清資料的話，請改用存檔碼保存。</p><div class="nav"><button class="btn" data-a="close">關閉</button></div>'); return; }
      function when(t) { if (!t) return '時間不明'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
      modal('<h3>找回先前的角色</h3><p class="small">選一個換回來；目前的角色會先備份，不會不見。</p>' +
        list.map(function (o, i) {
          var s2 = E.migrate(JSON.parse(JSON.stringify(o.s)));
          return '<p><button class="btn" data-old="' + i + '">' + esc(s2.player.name) + '・' + esc(E.rankLabel(s2)) + '・' + esc(E.timeLabel(s2)) + '</button><br><small>' + (o.mine ? '這個對話' : '其他對話') + '・備份於 ' + when(o.t) + '</small></p>';
        }).join('') + '<div class="nav"><button class="btn" data-a="close">關閉</button></div>');
      $('mBody').onclick = function (e) {
        var b = e.target.closest('[data-old]'); if (!b) return;
        var o = list[+b.dataset.old]; if (!o) return;
        if (S) ST.set(key() + '~old~' + Date.now(), S);
        var s = E.migrate(JSON.parse(JSON.stringify(o.s))); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt;
        if (o.mine) ST.del(o.k);
        S = s; RW.clear(); setAct(null); save(); render(); arm(); closeModal(); $('mBody').onclick = null; toast('已換回：' + s.player.name);
      };
    }).catch(function () { toast('讀取備份失敗'); });
  }
  function openMenu() {
    modal('<h3>存檔與設定</h3>' +
      '<p><button class="btn" id="mExp">匯出存檔碼</button> <button class="btn" id="mCopy">複製</button> <button class="btn" id="mImp">匯入存檔碼</button></p>' +
      '<textarea id="mCode" rows="5" style="width:100%;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:6px" placeholder="存檔碼"></textarea>' +
      '<p class="small">存檔跟著這個對話。換新對話時可以用匯入接續。</p>' +
      '<div id="mCloud" class="cloud"></div>' +
      '<p><label class="ck"><input type="checkbox" id="mArt"' + (S && S.opt && S.opt.art === false ? '' : ' checked') + '> 自動畫人物立繪與兵器坐騎圖（免費生圖服務，忙線時會慢慢補）</label></p>' +
      '<p><label class="ck"><input type="checkbox" id="mBtn"' + (btnSend() ? ' checked' : '') + '> 劇情選項與面板按鈕按了直接送出（不勾：先填進輸入框，可以改了再送）</label></p>' +
      '<p><label class="ck"><input type="checkbox" id="mMus"' + (window.SGMusic && SGMusic.cfg.on ? ' checked' : '') + '> 背景音樂（預設關閉）</label> <input type="range" id="mMusV" min="0" max="100" value="' + Math.round((window.SGMusic ? SGMusic.cfg.vol : 0.5) * 100) + '" style="vertical-align:middle;width:110px"></p>' +
      (S && lastAct ? '<p><button class="btn" id="mUndo">撤回上一步：' + esc(lastAct.what) + '（' + agoTxt(lastAct.at) + '）</button><br><span class="small">對話裡回溯了面板送出的訊息、面板數值卻沒退回時用</span></p>' : '') +
      '<p><button class="btn" id="mOld">找回先前的角色</button></p>' +
      '<p><button class="btn" id="mReset" style="border-color:var(--red);color:var(--red)">刪除這個對話的角色，重新創角</button></p>');
    $('mOld').onclick = openOld;
    $('mMus').onchange = function () { if (window.SGMusic) SGMusic.setOn(this.checked); };
    $('mMusV').oninput = function () { if (window.SGMusic) SGMusic.setVol(this.value / 100); };
    renderCloud();
    $('mArt').onchange = function () { if (!S) return; S.opt.art = this.checked; save(); toast(this.checked ? '已開啟自動配圖' : '已關閉自動配圖'); };
    $('mBtn').onchange = function () { try { localStorage.setItem('sz-btnsend', this.checked ? '1' : '0'); } catch (e) {} toast(this.checked ? '選項與面板按鈕按了直接送出' : '選項與面板按鈕會先填進輸入框，可以改了再送'); };
    if ($('mUndo')) $('mUndo').onclick = function () {
      if (!confirm('撤回' + lastAct.what + '？面板回到按之前的數值，之後在面板做的事也會一起退回；對話內容不會跟著變，要的話請自己在對話裡回溯那則訊息。')) return;
      closeModal(); undoAct();
    };
    $('mExp').onclick = function () { if (!S) return toast('沒有角色'); expCode(function (code) { $('mCode').value = code; $('mCode').select(); toast('存檔碼已產生，按「複製」帶走'); }); };
    $('mCopy').onclick = function () { copyBox($('mCode')); };
    $('mImp').onclick = function () {
      ST.importCodeZ($('mCode').value).then(function (s) { if (!s || !s.player) throw 0; applySave(s, '已匯入：'); }).catch(function () { toast('存檔碼無法讀取'); });
    };
    $('mReset').onclick = function () {
      if (!confirm('確定刪除這個對話的角色？（會先備份，之後可以從「找回先前的角色」換回來）')) return;
      if (S) ST.set(key() + '~old~' + Date.now(), S);
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); setAct(null); render(); arm(); closeModal(); openCreate();
    };
  }

  /* ---------- 雲端存檔（共用模組 js/lt-cloud.js，正本在 sim-panel）---------- */
  /* 同步碼一組通用所有卡（和萬界共用）；雲端紀錄依卡片 roleId 分開，伺服器只給同一張卡的。
     這個對話在雲端的鍵＝conv:<平台對話編號>。存檔後約 10 秒自動上傳，離開頁面時立刻送；別台玩過會跳出並排比較 */
  var CL = window.LTCloud ? LTCloud.create({ game: 'lizhi', store: ST, role: function () { return curRole; } }) : null;
  var curRole = '';
  function ck() { return 'conv:' + conv; }
  function cloudLabel(s) { return s.player.name + '・' + E.rankLabel(s) + '・' + E.timeLabel(s); }
  function when(t) { try { return new Date(t).toLocaleString('zh-TW', { hour12: false }); } catch (e) { return ''; } }
  function copyText(v, okMsg) {
    var ok = function () { toast(okMsg); };
    var old = function () {
      try { var ta = document.createElement('textarea'); ta.value = v; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var r = document.execCommand('copy'); ta.remove(); if (r) ok(); else toast('無法自動複製，請手動抄下'); }
      catch (e) { toast('無法自動複製，請手動抄下'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  /* 把讀到的存檔（存檔碼、沿用、找回、雲端）套用到這個對話 */
  function applySave(s, msg) {
    s = impFix(E.migrate(s)); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); setAct(null);
    delete $('modal').dataset.lock; save(); render(); closeModal(); toast(msg + s.player.name); checkEnd();
    return true;
  }
  /* 選單裡的雲端區塊 */
  function renderCloud() {
    var box = $('mCloud'); if (!box) return;
    if (!CL || DEMO) { box.innerHTML = ''; return; }
    CL.load().then(function (c) {
      if (!$('mCloud')) return;
      if (!c) {
        box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
          '<p class="small">開啟後會得到一組同步碼。換電腦或手機時，輸入同一組同步碼，就能讀回這張卡的進度。萬界面板已經有同步碼的話，貼同一組就好。</p>' +
          '<p><button class="btn" id="cOn">開啟雲端存檔</button></p>' + codeInput();
        $('cOn').onclick = function () {
          setCloud(LTCloud.genCode()).then(function () { renderCloud(); toast('已開啟。請把同步碼複製或抄下來，換裝置時要用'); cloudCheck(); });
        };
        bindCodeInput(function () { renderCloud(); cloudList(); });
        return;
      }
      box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
        '<p>同步碼：<b style="letter-spacing:1px">' + esc(LTCloud.fmt(c)) + '</b> <button class="btn sm" id="cCopy">複製</button><br><span class="small">同步碼像鑰匙，不要給別人。只能讀到這張卡的雲端存檔。</span></p>' +
        '<p><label class="ck"><input type="checkbox" id="cAuto"' + (cloudAutoOn ? ' checked' : '') + '> 自動上傳（存檔後約 10 秒、離開頁面時）</label> <span class="small" id="cSt">' + esc(cloudStText()) + '</span></p>' +
        '<p><button class="btn" id="cUp">上傳這個對話</button> <button class="btn" id="cDown">從雲端載入這個對話</button> <button class="btn sm" id="cList">雲端清單</button></p>' +
        '<div id="cListBox"></div>' +
        '<p><button class="btn sm" id="cOff">在這台裝置移除同步碼</button></p>';
      $('cCopy').onclick = function () { copyText(LTCloud.fmt(c), '已複製同步碼'); };
      $('cAuto').onchange = function () { cloudAutoOn = this.checked; ST.set('cloud.auto', cloudAutoOn ? 1 : 0); updCloud(); if (cloudAutoOn) cloudSoon(true); else { clearTimeout(cs.t); cs.t = 0; if (cs.st === 'wait') cloudMark(''); } };
      $('cUp').onclick = function () { cloudUp(); };
      $('cDown').onclick = function () { cloudLoad(ck()); };
      $('cList').onclick = function () { cloudList(); };
      $('cOff').onclick = function () {
        if (!confirm('只會移除這台裝置記住的同步碼，雲端上的存檔還在。之後要用，再輸入同一組同步碼就好。確定移除？')) return;
        setCloud('').then(function () { renderCloud(); toast('已移除這台裝置的同步碼'); });
      };
    });
  }
  function codeInput() { return '<p><input id="cIn" maxlength="24" placeholder="已經有同步碼？貼在這裡" style="width:14em"> <button class="btn sm" id="cSet">使用這組同步碼</button></p>'; }
  function bindCodeInput(after) {
    $('cSet').onclick = function () {
      var nc = LTCloud.norm($('cIn').value);
      if (!nc) return toast('同步碼格式不對（16 個英數字）');
      setCloud(nc).then(function () {
        CL.list().then(function (r) { toast(r.ok ? '已設定同步碼，這張卡在雲端有 ' + (r.body.items || []).length + ' 份存檔' : LTCloud.msg(r.err)); after(); cloudCheck(); });
      });
    };
  }
  var cloudBusy = false;
  function cloudUp() {
    if (!S) return toast('這個對話還沒有角色');
    if (!conv) return toast('讀不到對話編號，不能上傳');
    if (cloudBusy) return; cloudBusy = true;
    var k = ck(), label = cloudLabel(S), sa = S.savedAt;
    var put = function (code, base) {
      return CL.put(k, { base: base, label: label, uSeen: userCnt, data: code }).then(function (r) {
        if (r.ok) { CL.setVer(k, r.body.ver); syncAt(k, curRole, sa); cs.sig = code; cs.sigKey = k; cs.remote = null; clearTimeout(cs.t); cs.t = 0; cloudMark('ok'); toast('已上傳到雲端：' + label); return; }
        if (r.err === 'conflict') {
          var rm = r.body && r.body.remote;
          if (!rm) return put(code, 0);   /* 雲端那份已被刪掉：當新存檔 */
          if (confirm('雲端已經有這個對話比較新的進度：\n' + (rm.label || '') + '（' + when(rm.updated) + '）\n\n要用這台裝置的進度覆蓋它嗎？')) return put(code, rm.ver);
          toast('沒有上傳。可以先「從雲端載入這個對話」');
          return;
        }
        toast(LTCloud.msg(r.err));
      });
    };
    CL.ver(k).then(function (base) {
      zCode(function (code) { put(code, base).then(function () { cloudBusy = false; }, function () { cloudBusy = false; }); }, true);
    }, function () { cloudBusy = false; });
  }
  /* 讀一份雲端存檔接到這個對話。k 可以是別的對話的（新對話接續進度） */
  function cloudLoad(k, noAsk) {
    if (cloudBusy) return; cloudBusy = true;
    var done = function () { cloudBusy = false; };
    CL.get(k).then(function (r) {
      if (!r.ok) { toast(r.err === 'not_found' ? (k === ck() ? '雲端沒有這個對話的存檔' : '雲端沒有這份存檔') : LTCloud.msg(r.err)); return done(); }
      var b = r.body;
      ST.importCodeZ(b.data).then(function (s) {
        if (!s || !s.player) throw 0;
        if (S && !noAsk && !confirm('要用雲端的進度取代目前面板裡的角色嗎？\n雲端：' + (b.label || s.player.name) + '（' + when(b.updated) + '）')) return done();
        if (S && S.player.name) ST.set(key() + '~old~' + Date.now(), S);   /* 被取代的角色先備份，可以從「找回先前的角色」換回來 */
        clearTimeout(cs.t); cs.t = 0;
        if (k === ck()) CL.setVer(k, b.ver);
        applySave(s, '已從雲端載入：');
        if (k === ck()) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; syncAt(k, curRole, S.savedAt); cs.remote = null; cloudMark('ok'); }   /* 剛載入的就是雲端那份，不用再傳回去 */
        else if (userCnt === 0) toast('已從雲端載入：' + s.player.name + '。新對話的 AI 不記得先前劇情，可以先在聊天簡述一下近況再繼續');
        done();
      }).catch(function () { toast('雲端存檔無法讀取'); done(); });
    });
  }
  /* 雲端清單：載入／刪除。box 預設是選單裡的 cListBox */
  function cloudList(boxId, pick) {
    var box = $(boxId || 'cListBox'); if (!box) return;
    box.innerHTML = '<p class="small">讀取中…</p>';
    CL.list().then(function (r) {
      if (!$(boxId || 'cListBox')) return;
      if (!r.ok) { box.innerHTML = '<p class="small">' + esc(LTCloud.msg(r.err)) + '</p>'; return; }
      var it = r.body.items || [];
      if (!it.length) { box.innerHTML = '<p class="small">這張卡在雲端還沒有存檔。</p>'; return; }
      box.innerHTML = '<table class="cloudList">' + it.map(function (x, i) {
        return '<tr><td>' + esc(x.label || x.key) + (x.key === ck() ? ' <small>（這個對話）</small>' : '') + '<br><small>' + esc(when(x.updated)) + '・' + Math.max(1, Math.round(x.size / 1024)) + ' KB</small></td>' +
          '<td style="white-space:nowrap"><button class="btn sm' + (pick ? ' pri' : '') + '" data-cl="' + i + '">載入</button>' + (pick ? '' : ' <button class="btn sm" data-cd="' + i + '">刪除</button>') + '</td></tr>';
      }).join('') + '</table><p class="small">「載入」會把那份進度接到這個對話。</p>';
      box.onclick = function (e) {
        var t = e.target, i;
        if (t.dataset.cl !== undefined) cloudLoad(it[+t.dataset.cl].key, !!pick);
        else if (t.dataset.cd !== undefined) {
          i = +t.dataset.cd;
          if (!confirm('刪除雲端存檔「' + (it[i].label || it[i].key) + '」？刪除後不能復原。')) return;
          CL.del(it[i].key).then(function (d) { if (!d.ok) return toast(LTCloud.msg(d.err)); if (it[i].key === ck()) CL.setVer(ck(), 0); toast('已刪除雲端存檔'); cloudList(boxId, pick); });
        }
      };
    });
  }
  /* 創角畫面、「這個對話還沒有角色」用：列出這張卡所有雲端存檔，挑一份接到這個對話（換裝置開新對話時用）。back＝返回原本的畫面 */
  function openCloudPick(back) {
    var lock = $('modal').dataset.lock;
    modal('<h3>從雲端載入</h3><div id="cPickBox" class="cloud"></div><div class="nav"><button class="btn" id="cpBack">返回</button></div>');
    $('cpBack').onclick = back;
    CL.load().then(function (c) {
      var box = $('cPickBox'); if (!box) return;
      if (!c) {
        box.innerHTML = '<p class="small">這台裝置還沒有同步碼。在原本的裝置打開 ☰ →「雲端存檔」複製同步碼，貼在這裡。</p>' + codeInput();
        bindCodeInput(function () { openCloudPick(back); });
        return;
      }
      box.innerHTML = '<div id="cPickList"></div>';
      cloudList('cPickList', true);
    });
    if (lock) $('modal').dataset.lock = lock;
  }
  /* ---------- 雲端：自動上傳、衝突、同步碼備份到 LunaTalk 頁面 ---------- */
  var cs = { st: '', t: 0, sig: '', sigKey: '', remote: null, busy: false, msg: '', pre: null }, cloudAutoOn = true;
  if (CL) ST.get('cloud.auto').then(function (v) { if (v === 0) cloudAutoOn = false; });
  /* 同步碼寫進面板儲存，並請載入器另存一份在 LunaTalk 頁面（瀏覽器封鎖面板儲存時，重新整理還找得回來） */
  function setCloud(c) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; return CL.setCode(c).then(function () { post({ t: 'cloud', code: CL.code() }); updCloud(); }); }
  /* 載入器每次通報對話時帶來頁面那份（沒有就是萬界的）：面板沒有就用它；面板有、頁面沒有或不同，就把面板的寫過去 */
  function cloudHost(h) {
    if (!CL || DEMO) return;
    CL.load().then(function (c) {
      var hc = LTCloud.norm(h);
      if (!c && hc) { CL.setCode(hc).then(function () { updCloud(); post({ t: 'cloud', code: hc }); }); return; }
      if (c && hc !== c) post({ t: 'cloud', code: c });
      updCloud();
    });
  }
  function cloudReady() { return !!(CL && CL.code() && conv && curRole && !DEMO && S); }
  function cloudStText() {
    if (!CL || !CL.code()) return '';
    return { '': cloudAutoOn ? '' : '（自動上傳已關閉）', wait: '有新進度，稍後上傳', up: '上傳中…', ok: '已同步', err: '上次上傳失敗：' + cs.msg + '（下次存檔會再試）', conflict: '雲端和這台的進度不一樣，自動上傳暫停（按頂欄雲朵選擇）' }[cs.st] || '';
  }
  function updCloud() {
    var b = $('tCloud'); if (!b) return;
    if (!CL || DEMO || !CL.code()) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = { wait: '☁ …', up: '☁ ↑', ok: '☁ ✓', err: '☁ ✕', conflict: '☁ ⚠' }[cs.st] || '☁';
    b.title = '雲端存檔：' + (cloudStText() || (cloudAutoOn ? '自動上傳已開啟' : '自動上傳已關閉'));
    b.classList.toggle('warn', cs.st === 'conflict' || cs.st === 'err');
    var t = $('cSt'); if (t) t.textContent = cloudStText();
  }
  function cloudMark(st, msg) { cs.st = st; cs.msg = msg || ''; updCloud(); }
  /* 存檔後排一次上傳（10 秒內的多次存檔合併成一次）。now＝馬上 */
  function cloudSoon(now) {
    if (!cloudAutoOn || !cloudReady() || cs.st === 'conflict') return;
    clearTimeout(cs.t);
    if (cs.st !== 'up') cloudMark('wait');
    cs.t = setTimeout(function () { cloudAuto(); }, now ? 50 : (window.LT_CLOUD_DELAY || 10000));   /* LT_CLOUD_DELAY：測試用 */
    if (!now) cloudPrep();
  }
  /* 這台上次和雲端同步時的存檔時間（依卡片、對話記）：重新整理後用來判斷有沒有還沒上傳的進度 */
  function atKey(k, role) { return 'cloud.at.' + (role || curRole || '') + '.' + k; }
  function syncAt(k, role, sa) { if (sa) ST.set(atKey(k, role), sa); }
  /* 先把要上傳的內容準備好（壓縮、版本號）：離開頁面時來不及做，只能直接送。keepalive 有 64KB 上限，太大就準備不附立繪的版本 */
  function cloudPrep() {
    if (!cloudReady()) return;
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    var keep = function (code) {
      CL.ver(k, role).then(function (base) {
        if (S === snap && S.savedAt === sa && k === ck()) cs.pre = { k: k, role: role, label: label, uc: uc, sa: sa, code: code, base: base };
      });
    };
    cs.pre = null;
    zCode(function (code) { if (code.length < 58000) keep(code); else zCode(keep, false, snap); }, true, snap);
  }
  function cloudDone(r, k, role, code, sa) {
    if (r.ok) { CL.setVer(k, r.body.ver, role); syncAt(k, role, sa); if (k === ck()) { cs.sig = code; cs.sigKey = k; cloudMark('ok'); } return; }
    if (k !== ck()) return;
    if (r.err === 'conflict') { cs.remote = r.body.remote; cloudMark('conflict'); return; }
    cloudMark('err', LTCloud.msg(r.err));
  }
  /* 實際上傳。抓住當下的存檔、對話與卡片，換對話途中送出也不會寫錯位置 */
  function cloudAuto(keep) {
    clearTimeout(cs.t); cs.t = 0;
    if (!cloudReady()) return;
    if (cs.busy) { cs.t = setTimeout(function () { cloudAuto(); }, 3000); return; }
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    cs.busy = true; cs.pre = null; cloudMark('up');
    var fin = function () { cs.busy = false; };
    zCode(function (code) {
      if (code === cs.sig && k === cs.sigKey) { fin(); if (k === ck()) cloudMark('ok'); return; }
      CL.ver(k, role).then(function (base) {
        var go = function (b0) { return CL.put(k, { base: b0, label: label, uSeen: uc, data: code }, { role: role, keep: keep }); };
        return go(base).then(function (r) {
          if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);   /* 雲端那份被刪了：當新存檔 */
          return r;
        });
      }).then(function (r) { fin(); cloudDone(r, k, role, code, sa); },
        function () { fin(); if (k === ck()) cloudMark('err', LTCloud.msg('net')); });
    }, true, snap);
  }
  /* 換對話：上一個對話還有沒送的進度就先送，再清狀態 */
  function cloudSwitch() {
    if (cs.t && cs.st === 'wait' && cloudReady()) cloudAuto();
    else clearTimeout(cs.t);
    cs.t = 0; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; cs.pre = null; updCloud();
  }
  /* 讀到本機存檔後：雲端那份的版本和這台上次同步的不同（別的裝置玩過）→ 問要用哪一份 */
  function cloudCheck() {
    if (!CL || DEMO || !conv || !curRole) return;
    CL.load().then(function (c) {
      if (!c || !S) return;
      var k = ck();
      CL.list().then(function (r) {
        if (!r.ok || k !== ck() || !S) return;
        var x = (r.body.items || []).filter(function (i) { return i.key === k; })[0];
        if (!x) { cloudMark(''); if (cloudAutoOn) cloudSoon(true); return; }
        CL.ver(k).then(function (base) {
          if (k !== ck()) return;
          if (x.ver === base) {
            ST.get(atKey(k)).then(function (a) {
              if (k !== ck() || !S) return;
              if (cloudAutoOn && S.savedAt && (a || 0) < S.savedAt) cloudSoon(true); else cloudMark('ok');
            });
            return;
          }
          cs.remote = x; cloudMark('conflict');
          if ($('modal').hidden || !$('modal').dataset.lock) openConflict();   /* 鎖住的視窗（創角等）不打斷 */
        });
      });
    });
  }
  /* 雲端與這台不同時的選擇視窗：抓回雲端那份並排比較，標出較新、進度較多的一份 */
  function openConflict() {
    var rm = cs.remote; if (!rm) return openMenu();
    var k = ck();
    modal('<h3>雲端和這台的進度不一樣</h3><p class="small">讀取雲端那份來比較…</p>');
    CL.get(k).then(function (r) {
      if (k !== ck()) return;
      if (!r.ok) return conflictView(rm, null, null);
      ST.importCodeZ(r.body.data).then(function (cl) { conflictView(rm, r.body, cl && cl.player ? cl : null); }, function () { conflictView(rm, r.body, null); });
    });
  }
  function absT(t) { return t ? ((t.year * 12 + t.month) * 31 + t.day) * 12 + Math.max(0, XX.SHICHEN.indexOf(t.shi)) : 0; }
  function conflictView(rm, body, cl) {
    if ($('modal').hidden) return;   /* 讀取途中玩家關掉了 */
    var me = S, tag = function (on, txt) { return on ? ' <span class="cfTag">' + txt + '</span>' : ''; };
    var tMe = me && me.savedAt || 0, tCl = (cl && cl.savedAt) || (body && body.updated) || rm.updated || 0;
    var newer = tMe && tCl ? (tMe > tCl ? 'me' : tCl > tMe ? 'cl' : '') : '';
    /* 進度：比套用過的 AI 回覆數（tn），同數再比遊戲內時間 */
    var uMe = me && me.tn != null ? me.tn | 0 : -1, uCl = cl && cl.tn != null ? cl.tn | 0 : -1;
    var gMe = me ? absT(me.time) : 0, gCl = cl ? absT(cl.time) : 0;
    var more = uMe >= 0 && uCl >= 0 && uMe !== uCl ? (uMe > uCl ? 'me' : 'cl') : (cl && me && gMe !== gCl ? (gMe > gCl ? 'me' : 'cl') : '');
    var row = function (h, a, b) { return '<tr><th>' + h + '</th><td>' + a + '</td><td>' + b + '</td></tr>'; };
    var nm = function (x) { return x ? esc(x.player.name) + '<br><small>' + esc(E.rankLabel(x)) + '</small>' : '—'; };
    var tbl = '<table class="cfTbl"><tr><th></th><th>☁ 雲端' + tag(newer === 'cl', '較新') + tag(more === 'cl', '進度較多') + '</th><th>💻 這台' + tag(newer === 'me', '較新') + tag(more === 'me', '進度較多') + '</th></tr>' +
      row('角色', nm(cl), nm(me)) +
      row('最後存檔', esc(when(tCl)) + (cl && cl.savedAt ? '' : (tCl ? '<br><small>（上傳時間）</small>' : '')), tMe ? esc(when(tMe)) : '不明') +
      row('遊戲內時間', cl ? esc(E.timeLabel(cl)) : esc(rm.label || '—'), me ? esc(E.timeLabel(me)) : '—') +
      row('玩過的回合', uCl >= 0 ? uCl + ' 回合' : '—', uMe >= 0 ? uMe + ' 回合' : '—') +
      row('地點', cl ? esc(cl.place || '未定') : '—', me ? esc(me.place || '未定') : '—') +
      row('錢', cl ? esc(cl.money) : '—', me ? esc(me.money) : '—') +
      row('傷勢', cl ? esc(cl.hurt || '') : '—', me ? esc(me.hurt || '') : '—') +
      row('紀事', cl ? (cl.log || []).length + ' 條' : '—', me ? (me.log || []).length + ' 條' : '—') + '</table>';
    var hint = newer ? (newer === 'cl' ? '雲端那份比較新（別的裝置後來又玩過）。' : '這台的比較新（雲端那份是比較早上傳的）。') : '分不出哪一份比較新，請看下面的內容決定。';
    if (newer && more && newer !== more) hint += '不過<b>' + (more === 'cl' ? '雲端' : '這台') + '</b>那份玩得比較多，可能是另一份被回溯過，請確認。';
    modal('<h3>雲端和這台的進度不一樣</h3><p>這個對話在別的裝置玩過。' + hint + '</p>' + tbl +
      '<p><button class="btn' + (newer !== 'me' ? ' pri' : '') + '" id="cfCloud">用雲端的進度</button> <button class="btn' + (newer === 'me' ? ' pri' : '') + '" id="cfMine">用這台的進度（覆蓋雲端）</button></p>' +
      '<p><button class="btn sm" id="cfLater">先不要決定</button> <span class="small">不決定的話，這個對話暫停自動上傳。沒選的那份：雲端的不會留下，這台的會備份到「找回先前的角色」。</span></p>');
    var ver = body && body.ver || rm.ver;
    $('cfCloud').onclick = function () { closeModal(); cloudLoad(ck(), true); };
    $('cfMine').onclick = function () { var k = ck(); CL.setVer(k, ver).then(function () { cs.remote = null; cs.st = ''; closeModal(); cloudSoon(true); toast('會用這台的進度覆蓋雲端'); }); };
    $('cfLater').onclick = closeModal;
  }
  /* 離開頁面、切到背景：有排著的上傳就用事先準備好的內容直接送（keepalive） */
  function cloudFlush() {
    if (!(cs.t && cs.st === 'wait')) return;
    var p = cs.pre;
    if (!p || cs.busy || !S || p.sa !== S.savedAt || p.k !== ck() || !cloudReady()) { cloudAuto(true); return; }
    clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.busy = true; cloudMark('up');
    var go = function (b0) { return CL.put(p.k, { base: b0, label: p.label, uSeen: p.uc, data: p.code }, { role: p.role, keep: true }); };
    go(p.base).then(function (r) {
      if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);
      return r;
    }).then(function (r) { cs.busy = false; cloudDone(r, p.k, p.role, p.code, p.sa); },
      function () { cs.busy = false; if (p.k === ck()) cloudMark('err', LTCloud.msg('net')); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') cloudFlush(); });
  window.addEventListener('pagehide', cloudFlush);

  /* 舊版的廣播功能已拿掉；留空函式給舊呼叫 */
  function renderFeed() {}
  function feedSoon() {}

  function openNoSave() {
    Promise.all([ST.get('last'), findOld()]).then(function (r) {
      var last = r[0], old = r[1];
      modal('<h3>這個對話還沒有角色</h3><p>這是已經開始的對話，但面板裡沒有它的存檔。</p>' +
        (old ? '<p><button class="btn pri" id="nsOld">找回這個對話之前的角色：' + esc(old.s.player.name) + '（' + esc(E.rankLabel(old.s)) + '）</button></p>' : '') +
        (last ? '<p><button class="btn' + (old ? '' : ' pri') + '" id="nsLast">沿用最近的角色：' + esc(last.name) + '</button></p>' : '') +
        (CL && !DEMO ? '<p id="nsCloud"><button class="btn" id="nsCl">從雲端載入…</button></p>' : '') +
        '<p><button class="btn" id="nsImp">匯入存檔碼</button> <button class="btn" id="nsNew">重新創角</button></p>');
      /* 換裝置：有同步碼就先查雲端有沒有這個對話的進度，有就直接給按鈕；其他情況開清單（沒有同步碼時在那裡輸入） */
      if ($('nsCl')) {
        $('nsCl').onclick = function () { openCloudPick(openNoSave); };
        CL.load().then(function (c) {
          if (!c) return;
          CL.list().then(function (r) {
            var p2 = $('nsCloud'); if (!p2 || !r.ok) return;
            var it = r.body.items || [], x = it.filter(function (i) { return i.key === ck(); })[0];
            if (x) { p2.innerHTML = '<button class="btn pri" id="nsCl">從雲端載入：' + esc(x.label || '這個對話') + '（' + esc(when(x.updated)) + '）</button>'; $('nsCl').onclick = function () { cloudLoad(ck()); }; }
            else if (it.length) $('nsCl').textContent = '從雲端載入…（' + it.length + ' 份）';
          });
        });
      }
      if (last) $('nsLast').onclick = function () {
        ST.get('conv:' + last.conv).then(function (s) { if (!s) return toast('找不到最近的存檔'); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); setAct(null); save(); render(); closeModal(); toast('已沿用：' + s.player.name); });
      };
      if (old) $('nsOld').onclick = function () {
        var s = E.migrate(old.s); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); setAct(null); save(); render(); closeModal(); toast('已找回：' + s.player.name);
      };
      $('nsImp').onclick = openMenu;
      $('nsNew').onclick = openCreate;
    });
  }

  /* ---------- 創角 ---------- */
  var cc = null;
  function rollTrait(o) { return Math.random() < 0.3 || !o.traits || !o.traits.length ? '無' : o.traits[Math.floor(Math.random() * o.traits.length)]; }
  /* ---------- 開始畫面：創角之前先選模型、在別的裝置玩過的先輸入同步碼（同步碼做法同墮落者的選職業畫面）---------- */
  function hasStart() { return !DEMO && !!(window.LTModelUI || CL); }
  function startModelTxt() {
    var b = $('stModel'); if (!b || !window.LTModelUI) return;
    var cur = LTModelUI.current(); b.textContent = '🤖 ' + (cur || '選擇模型'); $('stTip').textContent = E.modelTip(cur);
  }
  function openStart() {
    var h = '<div class="cc"><h3>三國立志傳・開始之前</h3>';
    if (window.LTModelUI && !DEMO) {
      h += '<div class="fld"><label>① AI 模型 <small>（LunaTalk 預設的模型點數高；這張卡每回合都要記帳，推薦的模型便宜又穩。之後也能在頂欄換）</small></label>' +
        '<p><button class="btn" id="stModel" type="button"></button></p><p class="small gold" id="stTip"></p>' +
        '<ul class="small">' + XX.MODEL_REC.map(function (r) { return '<li><b>' + esc(r.family) + '</b>（' + esc(r.line) + '）' + (r.cheap ? ' <span class="gold">省點數</span>' : '') + '：' + esc(r.note) + '</li>'; }).join('') + '</ul></div>';
    }
    if (CL && !DEMO) {
      h += '<div class="fld"><label>② 在別的裝置玩過？ <small>（輸入同步碼，讀回這張卡的雲端進度；第一次玩可以跳過）</small></label><div id="stCloud"><p class="small">讀取中…</p></div></div>';
    }
    h += '<div class="nav"><span class="small">準備好就開始創角。</span><button class="btn" data-a="min" title="收起面板，回到 LunaTalk 的聊天畫面">回聊天</button><button class="btn pri" id="stGo">開始創角</button></div></div>';
    modal(h, true);
    startModelTxt();
    if ($('stModel')) $('stModel').onclick = function () { LTModelUI.open(); };
    $('stGo').onclick = function () { cc.started = true; drawCreate(); };
    if ($('stCloud')) startCloud();
  }
  function startCloud() {
    CL.load().then(function (c) {
      var box = $('stCloud'); if (!box) return;
      if (c) {
        box.innerHTML = '<p class="small">這台裝置已經有同步碼：<b style="letter-spacing:1px">' + esc(LTCloud.fmt(c)) + '</b></p><p><button class="btn" id="stPick">看這張卡的雲端存檔</button></p>';
        $('stPick').onclick = function () { openCloudPick(openStart); };
        return;
      }
      box.innerHTML = '<p><input id="stIn" maxlength="24" placeholder="同步碼（16 個英數字）" style="width:14em"> <button class="btn" id="stFind">讀取</button></p><p class="small" id="stMsg"></p>';
      $('stFind').onclick = function () {
        var nc = LTCloud.norm($('stIn').value), msg = $('stMsg');
        if (!nc) { msg.textContent = '同步碼格式不對（16 個英數字）'; return; }
        msg.textContent = '讀取中…';
        setCloud(nc).then(function () { return CL.list(); }).then(function (r) {
          cloudCheck();
          if (!$('stMsg')) return;
          if (!r.ok) { $('stMsg').textContent = LTCloud.msg(r.err); return; }
          var n = (r.body.items || []).length;
          if (!n) { $('stMsg').textContent = '這組同步碼在雲端還沒有這張卡的存檔。同步碼已經記住了，開局後會自動上傳。'; return; }
          openCloudPick(openStart);
        }, function () { if ($('stMsg')) $('stMsg').textContent = LTCloud.msg('net'); });
      };
    });
  }
  function openCreate() {
    cc = { mode: 'quick', step: 0, origin: '', name: '', gender: '男', rolls: 3, look: '', outfit: '', st: null, trait: '無' };
    cc.a = advNew(); cc.rels = []; cc.bg = bgNew();
    $('modal').dataset.lock = '1';
    drawCreate();
  }
  var STEPS = ['出身', '名字', '五維特技', '外表親友', '背景', '確認'];
  function statsTbl(st, pot) {
    return '<table class="stbl">' + XX.STATS.map(function (k) {
      return '<tr><th title="' + esc(XX.STAT_TIP[k]) + '">' + k + '</th><td><b>' + st[k] + '</b> <small>' + E.statWord(st[k]) + (pot ? '・上限 ' + pot[k] : '') + '</small></td></tr>';
    }).join('') + '</table>';
  }
  function traitTxt(n) { var t = XX.TRAITS.filter(function (x) { return x.name === n; })[0]; return n + (t && n !== '無' ? '：' + t.desc + (t.tip ? '。面板效果：' + t.tip : '') : '（沒有特別的專長）'); }
  function traitTip(n) { var t = XX.TRAITS.filter(function (x) { return x.name === n; })[0]; return t && t.tip ? '面板效果：' + t.tip : ''; }
  function drawCreate() {
    if (cc.step === 0 && !cc.started && hasStart()) return openStart();
    var h = '<div class="cc"><h3>三國立志傳・創角</h3><div class="steps">' + STEPS.map(function (s, i) { return i === cc.step ? '<b>' + s + '</b>' : s; }).join(' ・ ') + '</div>';
    if (cc.step === 0) {
      h += '<p class="small">光和七年（西元 184 年）正月，黃巾將起。選一個出身，就從這裡開始你的一生。</p><div class="cards">' + XX.ORIGINS.map(function (o) {
        return '<div class="card' + (cc.origin === o.id ? ' on' : '') + '" data-org="' + o.id + '"><span class="ic">' + o.icon + '</span><b>' + o.name + '</b><small>' + o.pitch + '</small><div class="hk">擅長 ' + E.orgGood(o.id).join('、') + '（起點高、上限也高）<br>' + o.place + '・' + o.age + '歲・' + o.money + ' 錢</div></div>';
      }).join('') + '<div class="card adv" data-adv="1"><span class="ic">⚙</span><b>進階創角</b><small>自選勢力、地位、師父、開局事件，用點數配五維與特技。</small><div class="hk">點數制，可用代價換點</div></div></div>';
    } else if (cc.step === 1) {
      h += '<div class="fld"><label>名字</label><input id="ccName" maxlength="8" value="' + esc(cc.name) + '" placeholder="二到四個字"></div>' +
        '<div class="fld"><label>性別</label><div class="chips">' + ['男', '女'].map(function (g) { return '<button data-g="' + g + '"' + (cc.gender === g ? ' class="on"' : '') + '>' + g + '</button>'; }).join('') + '</div></div>';
    } else if (cc.step === 2) {
      if (!cc.st) { cc.st = E.rollStats(cc.origin); cc.trait = rollTrait(org()); }
      h += '<div class="fld"><label>五維（依出身擲出，括號內是天賦上限）</label>' + statsTbl(cc.st.stats, cc.st.pot) +
        '<p style="text-align:center"><button class="btn" id="ccRoll"' + (cc.rolls ? '' : ' disabled') + '>重擲（剩 ' + cc.rolls + ' 次）</button></p></div>' +
        '<div class="fld"><label>特技（天生，隨機）</label><div class="rootbox"><div class="big">' + esc(cc.trait) + '</div><small>' + esc(traitTxt(cc.trait)) + '</small></div>' +
        '<p class="small">刻度：30 常人，50 合格，65 一郡之才，75 一州之選，85 名將名臣。想自己配點，請回第一步選「進階創角」。</p></div>';
    } else if (cc.step === 3) {
      h += '<div class="fld"><label>外表（一句話）</label><input id="ccLook" maxlength="40" value="' + esc(cc.look) + '" placeholder="例如：身長七尺，濃眉，左頰有刀疤"></div>' +
        '<div class="fld"><label>服裝（一句話）</label><input id="ccOutfit" maxlength="40" value="' + esc(cc.outfit) + '" placeholder="例如：洗到發白的青布短褐"></div>' +
        '<p class="small">開局後會依外表與服裝自動畫出你的立繪（可在設定裡關掉）。</p>' + relsHtml();
    } else if (cc.step === 4) {
      h += bgHtml(org().place);
    } else {
      var o2 = org();
      h += '<table><tr><th>出身</th><td>' + o2.name + '（' + o2.place + '）</td></tr><tr><th>名字</th><td>' + esc(cc.name) + '（' + cc.gender + '，' + o2.age + '歲）</td></tr>' +
        '<tr><th>五維</th><td>' + XX.STATS.map(function (k) { return k + cc.st.stats[k]; }).join('　') + '</td></tr>' +
        '<tr><th>特技</th><td>' + esc(cc.trait) + '</td></tr><tr><th>錢</th><td>' + E.bgMoney(o2.money, cc.bg.clan) + '</td></tr><tr><th>外表</th><td>' + esc(cc.look || '—') + '；' + esc(cc.outfit || '—') + '</td></tr>' +
        relsRow() + bgRows() + '<tr><th>開局</th><td>' + o2.hook + '</td></tr></table>';
    }
    if (cc.step === 0 && CL && !DEMO) h += '<p class="small" style="text-align:center">在別的裝置玩過、想接著玩？<button class="btn sm" id="ccCloud">從雲端載入</button></p>';
    h += '<div class="nav"><button class="btn" id="ccBack"' + (cc.step || hasStart() ? '' : ' disabled') + '>上一步</button>' +
      '<button class="btn pri" id="ccNext">' + (cc.step === 5 ? '開始' : '下一步') + '</button></div></div>';
    modal(h);
    bindCreate();
  }
  function org() { return XX.ORIGINS.filter(function (x) { return x.id === cc.origin; })[0] || XX.ORIGINS[0]; }
  function bindCreate() {
    var body = $('mBody');
    body.onclick = function (e) {
      if (bgClick(e)) { drawCreate(); return; }
      if (e.target.closest('[data-adv]')) { cc.mode = 'adv'; cc.step = 0; drawAdv(); return; }
      var c = e.target.closest('[data-org]'); if (c) { if (cc.origin !== c.dataset.org) { cc.st = null; cc.rolls = 3; } cc.origin = c.dataset.org; drawCreate(); return; }
      var g = e.target.closest('[data-g]'); if (g) { keep(); cc.gender = g.dataset.g; drawCreate(); return; }
    };
    bindRels(drawCreate, keep);
    var roll = $('ccRoll'); if (roll) roll.onclick = function () { if (cc.rolls > 0) { cc.rolls--; cc.st = E.rollStats(cc.origin); cc.trait = rollTrait(org()); drawCreate(); } };
    $('ccBack').onclick = function () { keep(); if (!cc.step) { cc.started = false; openStart(); return; } cc.step--; drawCreate(); };
    var ccl = $('ccCloud'); if (ccl) ccl.onclick = function () { openCloudPick(drawCreate); };
    $('ccNext').onclick = function () {
      keep();
      if (cc.step === 0 && !cc.origin) return toast('請選擇出身');
      if (cc.step === 1 && !cc.name.trim()) return toast('請輸入名字');
      if (cc.step === 3) { var re = relsCheck(org().npcs.map(function (x) { return x[0]; })); if (re) return toast(re); }
      if (cc.step >= 4) { var be = bgCheck(); if (be) return toast(be); }
      if (cc.step < 5) { cc.step++; drawCreate(); return; }
      finishCreate();
    };
  }
  /* ---------- 背景（快速與進階創角共用；資料在 js/data/bg.js）---------- */
  function bgNew() { return { zi: '', hao: '', bio: '', aim: '', aimText: '', clan: 'ping', home: '', heir: { name: '', cat: '雜物', desc: '' } }; }
  function homeDefault(place) { var c = E.cityOf(place || ''); return c ? c.id : ''; }
  function bgHtml(place) {
    var b = cc.bg; if (!b.home) b.home = homeDefault(place);
    var ban = bgBans(); if (ban[b.clan]) b.clan = 'ping';
    var cl = E.clanOf(b.clan);
    var opts = XX.ZHOU.map(function (z) {
      var cs = XX.CITIES.filter(function (c) { return (c.zOld || c.z) === z; }); if (!cs.length) return '';
      return '<optgroup label="' + z + '">' + cs.map(function (c) { return '<option value="' + c.id + '"' + (b.home === c.id ? ' selected' : '') + '>' + esc(c.jun + '・' + c.n) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    return '<p class="small">都可以不填。這些會寫進開局，之後每回合也會附給 AI 當你的來歷。</p>' +
      '<div class="fld"><label>字（選填）與綽號（選填）</label><div class="inrow"><input id="bZi" maxlength="4" value="' + esc(b.zi) + '" placeholder="字，例如：子遠">' +
      '<input id="bHao" maxlength="8" value="' + esc(b.hao) + '" placeholder="綽號，例如：涿縣快刀"></div></div>' +
      '<div class="fld"><label>籍貫</label><select id="bHome">' + opts + '</select><p class="small">籍貫是老家；開局地點仍照出身' + (cc.mode === 'adv' ? '與勢力' : '') + '。</p></div>' +
      '<div class="fld"><label>家世</label><div class="chips">' + XX.CLANS.map(function (c) {
        return ban[c.id] ? '<button disabled title="' + esc(ban[c.id]) + '" style="opacity:.4;cursor:not-allowed">' + c.name + '</button>' : chip('bclan', c.id, b.clan === c.id, c.name);
      }).join('') + '</div>' +
      (cl ? '<p class="small">' + esc(cl.desc) + clanFx(cl) + '</p>' : '') +
      (Object.keys(ban).length ? '<p class="small">不能選：' + Object.keys(ban).map(function (k) { return esc(E.clanOf(k).name + '（' + ban[k] + '）'); }).join('、') + '</p>' : '') + '</div>' +
      '<div class="fld"><label>志向</label><div class="chips">' + XX.AIMS.map(function (t) { return chip('baim', t, b.aim === t, t); }).join('') + chip('baim', 'c', b.aim === 'c', '自己寫') + chip('baim', '', !b.aim, '還沒想好') + '</div>' +
      (b.aim === 'c' ? '<input id="bAimT" maxlength="20" value="' + esc(b.aimText) + '" placeholder="最多 20 字">' : '') + '</div>' +
      '<div class="fld"><label>生平（選填，最多 200 字）</label><textarea id="bBio" maxlength="200" rows="4" style="width:100%;box-sizing:border-box;resize:vertical" placeholder="例如：父親死於大水，由叔父養大，在縣裡當過三年小吏。">' + esc(b.bio) + '</textarea>' +
      '<p class="small">只寫你自己的過去。不能改寫天下大勢；寫到名人的話，只算傳聞或一面之緣。</p></div>' +
      '<div class="fld"><label>傳家物（選填）</label><div class="inrow"><input id="bHn" maxlength="10" value="' + esc(b.heir.name) + '" placeholder="名稱，例如：祖父的銅鏡">' +
      '<select id="bHc" style="flex:0 0 6.5em;width:auto">' + XX.HEIR_CATS.map(function (c) { return '<option' + (b.heir.cat === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>' +
      '<input id="bHd" style="margin-top:6px" maxlength="30" value="' + esc(b.heir.desc) + '" placeholder="一句說明（選填）">' +
      '<p class="small">一般物品，不能是玉璽、名馬名劍這類天下唯一之物或御賜之物。</p></div>';
  }
  function clanFx(c) {
    var f = [];
    if (c.money !== 1) f.push('起始錢 ×' + c.money);
    if (c.fame) f.push('名望 +' + c.fame);
    if (c.virtue) f.push('德望 +' + c.virtue);
    if (c.pot) f.push('五維天賦上限各 +' + c.pot);
    if (c.id === 'gu') f.push('親友不能有父母');
    return f.length ? '（' + f.join('，') + '）' : '';
  }
  function keepBg() {
    var b = cc && cc.bg, v; if (b && (v = $('aBridge'))) b.bridge = v.value.trim().slice(0, 60);
    if (!b || !$('bBio')) return;
    if ((v = $('bZi'))) b.zi = v.value.replace(/[\s【】「」]/g, '').slice(0, 4);
    if ((v = $('bHao'))) b.hao = v.value.replace(/[\s【】「」]/g, '').slice(0, 8);
    if ((v = $('bHome'))) b.home = v.value;
    if ((v = $('bAimT'))) b.aimText = v.value.trim().slice(0, 20);
    if ((v = $('bBio'))) b.bio = v.value.trim().slice(0, 200);
    if ((v = $('bHn'))) b.heir.name = v.value.replace(/[\s【】「」]/g, '').slice(0, 10);
    if ((v = $('bHc'))) b.heir.cat = v.value;
    if ((v = $('bHd'))) b.heir.desc = v.value.trim().slice(0, 30);
  }
  /* 背景步驟的晶片按鈕：處理了就回傳 true，呼叫端重畫 */
  function bgClick(e) {
    var t = e.target.closest('[data-bclan],[data-baim]'); if (!t) return false;
    keep();
    if (t.dataset.bclan != null) cc.bg.clan = t.dataset.bclan;
    else cc.bg.aim = t.dataset.baim;
    return true;
  }
  /* 這次創角不能選的家世 { id: 原因 } */
  function bgBans() {
    if (cc.mode !== 'adv') return E.clanBans({ o: cc.origin });
    var a = cc.a; return E.clanBans({ o: a.bg, f: a.fac, r: a.rank, e: a.ev === 'c' ? -1 : (a.ev | 0) });
  }
  /* 進階創角出身與勢力不相符時要補的「來歷銜接」；相符時回傳 null */
  function bridgeNeed() { var a = cc.a; return cc.mode === 'adv' && a.bg && a.fac && !E.facFit(a.bg, a.fac) ? E.bridgeHint(a.bg, a.fac) : null; }
  function bgAim() { var b = cc.bg; return b.aim === 'c' ? b.aimText : b.aim; }
  function bgCheck() {
    var b = cc.bg;
    if (b.aim === 'c' && !b.aimText) return '請寫志向，或選「還沒想好」';
    var he = E.heirErr(b.heir.name); if (he) return he;
    if (!b.heir.name && b.heir.desc) return '傳家物請填名稱';
    var ban = bgBans(); if (ban[b.clan]) return '不能選「' + E.clanOf(b.clan).name + '」：' + ban[b.clan];
    if (b.clan === 'gu' && cc.rels.some(function (r) { return r.tie === '父親' || r.tie === '母親'; })) return '孤兒不能有父母親友，請回上一步移除，或換家世';
    return '';
  }
  function bgOut() { var b = cc.bg; return { zi: b.zi, hao: b.hao, bio: b.bio, aim: bgAim(), clan: b.clan, home: b.home, heir: b.heir, bridge: bridgeNeed() != null ? b.bridge : '' }; }
  function homeLabel(id) { var c = E.cityById(id); return c ? (c.zOld || c.z) + '・' + c.jun + '・' + c.n : ''; }
  function bgRows() {
    var b = cc.bg, cl = E.clanOf(b.clan), r = '';
    if (b.zi || b.hao) r += '<tr><th>字號</th><td>' + esc([b.zi ? '字' + b.zi : '', b.hao ? '人稱「' + b.hao + '」' : ''].filter(Boolean).join('，')) + '</td></tr>';
    if (b.home) r += '<tr><th>籍貫</th><td>' + esc(homeLabel(b.home)) + '</td></tr>';
    if (cl) r += '<tr><th>家世</th><td>' + esc(cl.name) + '</td></tr>';
    if (bgAim()) r += '<tr><th>志向</th><td>' + esc(bgAim()) + '</td></tr>';
    if (b.bio) r += '<tr><th>生平</th><td>' + esc(b.bio) + '</td></tr>';
    if (b.heir.name) r += '<tr><th>傳家物</th><td>' + esc(b.heir.name + (b.heir.desc ? '：' + b.heir.desc : '')) + '</td></tr>';
    return r;
  }
  /* 給 AI 的【開局】背景段落；start＝開局地點，籍貫不同時說明「如今在」哪裡 */
  function bgTxt(start) {
    var b = cc.bg, cl = E.clanOf(b.clan), out = [], sc = E.cityOf(start || ''), br = bridgeNeed() != null ? b.bridge : '', nd = function (t) { return String(t || '').replace(/[。．.；;，,\s]+$/, ''); };
    if (b.zi) out.push('字' + b.zi);
    if (b.hao) out.push('人稱「' + b.hao + '」');
    if (b.home) out.push('籍貫' + homeLabel(b.home) + (sc && sc.id !== b.home ? '，如今人在' + start : ''));
    if (cl && cl.id !== 'ping') out.push('家世：' + cl.name + '（' + nd(cl.desc) + '）');
    if (bgAim()) out.push('志向：' + bgAim());
    if (b.bio) out.push('生平：' + nd(b.bio));
    if (b.heir.name) out.push('傳家物：' + b.heir.name + (b.heir.desc ? '（' + nd(b.heir.desc) + '）' : '') + '，已在隨身物品裡');
    if (br) out.unshift('來歷：' + nd(br) + '（出身與勢力不同，開局照這個來歷寫）');
    if (!out.length) return '';
    return '\n背景：' + out.join('；') + '。' + (b.bio ? '生平是我自述的過去，只當來歷，不改世界書的年表與名人行程；提到的名人只算傳聞或一面之緣。' : '');
  }

  /* ---------- 開局親友（快速與進階創角共用，最多 4 人）---------- */
  var REL_MAX = 4;
  function relsHtml() {
    var ties = Object.keys(XX.TIES);
    return '<div class="fld rels"><label>親友（選填，最多 ' + REL_MAX + ' 人）</label>' +
      cc.rels.map(function (r, i) {
        return '<div class="relrow"><input class="rN" maxlength="8" placeholder="名字" value="' + esc(r.name) + '">' +
          '<select class="rT">' + ties.map(function (t) { return '<option' + (r.tie === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
          '<input class="rD" maxlength="30" placeholder="一句說明（選填），例如：嚴厲，對我期望很高" value="' + esc(r.note) + '">' +
          '<button class="btn sm" data-reldel="' + i + '" title="移除">✕</button></div>';
      }).join('') +
      (cc.rels.length < REL_MAX ? '<button class="btn sm" id="relAdd">＋新增親友</button>' : '') +
      '<p class="small">父母、兄弟、妻子、摯友等開局就認識的人（都是你自創的人物）。面板會依身分給初始好感；關係不好的話寫在說明裡，AI 會照著調整。</p></div>';
  }
  function keepRels() {
    var rows = document.querySelectorAll('#mBody .relrow');
    if (!rows.length && !document.getElementById('relAdd')) return;
    cc.rels = Array.prototype.map.call(rows, function (r) {
      return { name: r.querySelector('.rN').value.replace(/[\s【】「」]/g, '').slice(0, 8), tie: r.querySelector('.rT').value, note: r.querySelector('.rD').value.trim().slice(0, 30) };
    });
  }
  function bindRels(redraw, keeper) {
    var add = $('relAdd'); if (add) add.onclick = function () { keeper(); if (cc.rels.length < REL_MAX) cc.rels.push({ name: '', tie: '父親', note: '' }); redraw(); };
    Array.prototype.forEach.call(document.querySelectorAll('#mBody [data-reldel]'), function (b) {
      b.onclick = function () { keeper(); cc.rels.splice(+b.dataset.reldel, 1); redraw(); };
    });
  }
  /* 檢查親友：空列略過；名字不能重複、不能跟自己、師父或出身人物同名。回傳錯誤訊息或空字串 */
  function relsCheck(extra) {
    var seen = {}, out = [], err = '';
    cc.rels.forEach(function (r) {
      if (!r.name) { if (r.note) err = err || '親友請填名字'; return; }
      if (r.name === cc.name.trim() || (extra && extra.indexOf(r.name) >= 0)) err = err || '親友「' + r.name + '」跟其他人同名';
      else if (seen[r.name]) err = err || '親友「' + r.name + '」重複了';
      seen[r.name] = 1; out.push(r);
    });
    if (!err) cc.rels = out;
    return err;
  }
  function relsTxt() {
    if (!cc.rels.length) return '';
    return '\n親友：' + cc.rels.map(function (r) { return r.tie + r.name + (r.note ? '（' + r.note + '）' : ''); }).join('、') +
      '。這些人物已在面板建檔，都是成年人，第一次出場時用 npc 事件補上 who、age、where、plan、look；說明裡寫到關係不好的，用 favor 事件調整好感。';
  }
  function relsRow() {
    return cc.rels.length ? '<tr><th>親友</th><td>' + cc.rels.map(function (r) { return esc(r.tie + '・' + r.name); }).join('、') + '</td></tr>' : '';
  }
  function keep() {
    keepRels(); keepBg();
    var n = $('ccName'); if (n) cc.name = n.value.trim();
    var l = $('ccLook'); if (l) cc.look = l.value.trim();
    var o = $('ccOutfit'); if (o) cc.outfit = o.value.trim();
  }
  var ME_ASK = '本回合 szs 必須包含 me 事件，用英文寫我的外貌與穿著（東漢末年的服飾）';
  function finishCreate() {
    var o = org();
    S = E.create({ origin: cc.origin, name: cc.name, gender: cc.gender, stats: cc.st.stats, pot: cc.st.pot, trait: cc.trait, look: cc.look, outfit: cc.outfit, rels: cc.rels, bg: bgOut() }, conv); S.uSeen = 0; RW.clear(); setAct(null);
    S.runSig = curRun;
    delete $('modal').dataset.lock; closeModal();
    save(); render();
    var t = '【開局】我叫' + cc.name + '，' + cc.gender + '，' + o.age + '歲，出身：' + o.name + '（' + o.place + '）。' +
      '五維：' + XX.STATS.map(function (k) { return k + cc.st.stats[k]; }).join('、') + '；特技：' + cc.trait + '。' +
      (cc.look ? '外表：' + cc.look + '。' : '') + (cc.outfit ? '穿著：' + cc.outfit + '。' : '') +
      relsTxt() + bgTxt(o.place) + SEP + '請從這個開局寫起：' + o.hook +
      '\n（隨身物品、技藝與出身人物已在面板上，不要再給一次；' + ME_ASK + '。）';
    t = splitMsg(t); arm();
    sendMode(t);
  }

  /* ---------- 進階創角（資料在 js/data/adv.js）---------- */
  /* 出身背景 → 勢力 → 地位 → 師父 → 代價 → 開局事件 → 五維特技 → 名字外表親友 → 確認；點數 10，代價最多再加 4 */
  var ADV_STEPS = ['出身背景', '勢力', '地位', '師父', '代價', '開局', '五維特技', '名字外表', '背景', '確認'];
  function advNew() {
    var sp = {}; XX.STATS.forEach(function (k) { sp[k] = 0; });
    return { bg: '', title: '', fac: '', rank: 0, mentor: -1, costs: {}, enemy: '', debt: '', ev: 0, evText: '', sp: sp, pickTrait: false, trait: '', mpt: 0 };
  }
  /* 進階創角的「隨機」一定給特技（送出前看不到結果，不能抽到「無」）：有選出身就從出身的特技抽，沒選就從全部特技抽 */
  function advRandTrait() { var b = aBg(), l = b && b.traits && b.traits.length ? b.traits : XX.TRAITS.map(function (t) { return t.name; }).filter(function (n) { return n !== '無'; }); return l[Math.floor(Math.random() * l.length)]; }
  function aBg() { return XX.ORIGINS.filter(function (x) { return x.id === cc.a.bg; })[0] || null; }
  function aFac() { return XX.ADV.F[cc.a.fac]; }
  function aRanks() { var f = aFac(); return f ? f.ranks : []; }
  function aMentors() { var f = aFac(); return f ? f.mentors : []; }
  function aGain() { var a = cc.a, g = 0; XX.ADV.COSTS.forEach(function (c) { if (a.costs[c.id]) g += c.gain; }); return Math.min(XX.ADV.GAIN_MAX, g); }
  function aSpend() {
    var a = cc.a, r = aRanks()[a.rank], m = aMentors()[a.mentor], n = 0;
    if (r) n += r[1];
    if (m) n += m[3];
    XX.STATS.forEach(function (k) { n += a.sp[k] | 0; });
    if (a.pickTrait) n += XX.ADV.TRAIT_PICK;
    return n + (a.mpt | 0);
  }
  function aLeft() { return XX.ADV.BASE + aGain() - aSpend(); }
  function aStats() {
    return E.advStats(cc.a.bg, cc.a.sp);
  }
  function chip(attr, val, on, label) { return '<button data-' + attr + '="' + esc(String(val)) + '"' + (on ? ' class="on"' : '') + '>' + label + '</button>'; }
  function ptsTxt(n) { return n > 0 ? '−' + n + ' 點' : n < 0 ? '+' + (-n) + ' 點' : '0 點'; }
  function drawAdv() {
    var a = cc.a, st = cc.step, h = '<div class="cc"><h3>進階創角</h3><div class="steps">' + ADV_STEPS.map(function (s, i) { return i === st ? '<b>' + s + '</b>' : s; }).join(' ・ ') + '</div>' +
      '<div class="advpts">點數：剩 <b>' + aLeft() + '</b>／' + (XX.ADV.BASE + aGain()) + (aGain() ? '（代價換來 ' + aGain() + '）' : '') + '</div>';
    if (st === 0) {
      h += '<p class="small">出身背景決定年紀、起始物品與技藝。</p><div class="chips">' + XX.ORIGINS.map(function (o) { return chip('abg', o.id, a.bg === o.id, o.icon + ' ' + o.name); }).join('') + '</div>' +
        (aBg() ? '<p class="small">' + aBg().pitch + '</p>' : '') +
        '<div class="fld"><label>身分稱號（選填，不填就用出身名稱）</label><input id="aTitle" maxlength="12" value="' + esc(a.title) + '" placeholder="例如：落魄的漢室宗親"></div>';
    } else if (st === 1) {
      var fks = Object.keys(XX.ADV.F), fit = function (k) { return E.facFit(a.bg, k) && XX.FAC_FIT[k] !== '*'; };
      fks = fks.filter(fit).concat(fks.filter(function (k) { return !fit(k); }));
      h += '<p class="small">標「建議」的勢力和你的出身相符；選別的也可以，確認時要補一句來歷。</p>' +
        '<div class="chips">' + fks.map(function (k) { return chip('afac', k, a.fac === k, k + (fit(k) ? ' <small>建議</small>' : '')); }).join('') + '</div>' +
        (aFac() ? '<p class="small">' + aFac().pitch + (aFac().lord ? '主公：' + aFac().lord + '。' : '') + (aFac().place ? '起點：' + aFac().place + '。' : '') + '</p>' : '');
    } else if (st === 2) {
      h += '<div class="chips">' + aRanks().map(function (r, i) { return chip('arank', i, a.rank === i, r[0] + '（' + E.rankName(r[2]) + '）<small> ' + ptsTxt(r[1]) + '</small>'); }).join('') + '</div>';
    } else if (st === 3) {
      h += '<div class="chips">' + chip('amen', -1, a.mentor < 0, '不要師父 <small>0 點</small>') +
        aMentors().map(function (m, i) { return chip('amen', i, a.mentor === i, esc(m[0]) + '｜' + esc(m[1]) + '｜' + m[2] + '歲 <small>' + ptsTxt(m[3]) + '</small>'); }).join('') + '</div>' +
        '<p class="small">師父在身邊時，研習速度 ×1.5，升遷時也可能替你說話。</p>';
    } else if (st === 4) {
      h += XX.ADV.COSTS.map(function (c) {
        return '<p><label class="ck"><input type="checkbox" data-acost="' + c.id + '"' + (a.costs[c.id] ? ' checked' : '') + '> ' + c.name + '（' + ptsTxt(-c.gain) + '）<br><small>' + c.desc + '</small></label>' +
          (c.id === 'enemy' && a.costs.enemy ? '<input id="aEnemy" maxlength="12" value="' + esc(a.enemy) + '" placeholder="仇家是誰（例如：鄰縣魏家）">' : '') +
          (c.id === 'debt' && a.costs.debt ? '<input id="aDebt" maxlength="12" value="' + esc(a.debt) + '" placeholder="債主是誰（例如：鄉中豪強）">' : '') + '</p>';
      }).join('') + '<p class="small">代價最多換 ' + XX.ADV.GAIN_MAX + ' 點。</p>';
    } else if (st === 5) {
      var evs = E.advEvents(a.bg, a.fac);
      if (a.ev !== 'c' && evs.length && !evs.some(function (x) { return x.i === a.ev; })) a.ev = evs[0].i;
      h += '<div class="chips" style="flex-direction:column;align-items:stretch">' + evs.map(function (x) { return chip('aev', x.i, a.ev === x.i, esc(x.t)); }).join('') + chip('aev', 'c', a.ev === 'c', '自己寫') + '</div>' +
        (a.ev === 'c' ? '<div class="fld"><textarea id="aEvText" maxlength="150" rows="3" style="width:100%;box-sizing:border-box;resize:vertical" placeholder="最多 150 字">' + esc(a.evText) + '</textarea></div>' : '');
    } else if (st === 6) {
      var S2 = aStats();
      h += '<p class="small">五維的起點看出身（' + esc((aBg() || {}).name || '') + '擅長 ' + (E.orgGood(a.bg).join('、') || '—') + '）；每點 +' + XX.ADV.STAT_STEP + '，每項最多 ' + XX.ADV.STAT_MAX_PT + ' 點。天賦上限：出身擅長的項目＝開局 +25，其他 +15 到 +20。</p><table class="stbl">' +
        XX.STATS.map(function (k) {
          return '<tr><th title="' + esc(XX.STAT_TIP[k]) + '">' + k + '</th><td><button class="btn sm" data-sdn="' + k + '">−</button> <b>' + S2.stats[k] + '</b> <button class="btn sm" data-sup="' + k + '">＋</button> <small>' + E.statWord(S2.stats[k]) + '・上限 ' + S2.pot[k] + '</small></td></tr>';
        }).join('') + '</table>' +
        '<div class="fld"><label>特技</label><div class="chips">' + chip('atr', '', !a.pickTrait, '隨機（不花點）') +
        XX.TRAITS.filter(function (t) { return t.name !== '無'; }).map(function (t) { return chip('atr', t.name, a.pickTrait && a.trait === t.name, t.name); }).join('') + '</div>' +
        '<p class="small">指定特技要 ' + XX.ADV.TRAIT_PICK + ' 點' + (a.pickTrait ? '：' + esc(traitTxt(a.trait)) : '') + '</p></div>' +
        '<div class="fld"><label>額外起始錢（每點 ' + XX.ADV.MONEY_PT + '，最多 ' + XX.ADV.MONEY_MAX + ' 點）</label><div class="chips">' +
        [0, 1, 2, 3].map(function (n) { return chip('ampt', n, a.mpt === n, '+' + n * XX.ADV.MONEY_PT); }).join('') + '</div></div>';
    } else if (st === 7) {
      h += '<div class="fld"><label>名字</label><input id="ccName" maxlength="8" value="' + esc(cc.name) + '" placeholder="二到四個字"></div>' +
        '<div class="fld"><label>性別</label><div class="chips">' + ['男', '女'].map(function (g) { return chip('ag', g, cc.gender === g, g); }).join('') + '</div></div>' +
        '<div class="fld"><label>外表（一句話）</label><input id="ccLook" maxlength="40" value="' + esc(cc.look) + '"></div>' +
        '<div class="fld"><label>服裝（一句話）</label><input id="ccOutfit" maxlength="40" value="' + esc(cc.outfit) + '"></div>' + relsHtml();
    } else if (st === 8) {
      h += bgHtml((aBg() || {}).place || advBuild().place);
    } else {
      var A = advBuild(), S3 = aStats();
      h += '<table><tr><th>名字</th><td>' + esc(cc.name) + '（' + cc.gender + '，' + A.age + '歲）</td></tr>' +
        '<tr><th>身分</th><td>' + esc(A.title) + '</td></tr><tr><th>勢力</th><td>' + esc(a.fac) + (A.lord ? '（主公：' + esc(A.lord) + '）' : '') + '</td></tr>' +
        '<tr><th>地位</th><td>' + esc(aRanks()[a.rank][0]) + '・' + E.rankName(A.rank) + '</td></tr>' +
        '<tr><th>師父</th><td>' + (A.mentor ? esc(A.mentor.name + '（' + A.mentor.who + '）') : '無') + '</td></tr>' +
        '<tr><th>五維</th><td>' + XX.STATS.map(function (k) { return k + S3.stats[k]; }).join('　') + '</td></tr>' +
        '<tr><th>特技</th><td>' + (a.pickTrait ? esc(a.trait) : '隨機') + '</td></tr><tr><th>錢</th><td>' + E.bgMoney(A.money, cc.bg.clan) + '</td></tr>' +
        '<tr><th>代價</th><td>' + (XX.ADV.COSTS.filter(function (c) { return a.costs[c.id]; }).map(function (c) { return c.name; }).join('、') || '無') + '</td></tr>' +
        relsRow() + bgRows() + '<tr><th>開局</th><td>' + esc(advEvent()) + '</td></tr></table>';
      var bn = bridgeNeed();
      if (bn != null) {
        var key = a.bg + '|' + a.fac; if (cc.bg.bridgeFor !== key) { cc.bg.bridge = bn; cc.bg.bridgeFor = key; }
        h += '<div class="fld"><label>來歷銜接（出身「' + esc((aBg() || {}).name || '') + '」和勢力「' + esc(a.fac) + '」不同，補一句你怎麼走到這裡）</label>' +
          '<input id="aBridge" maxlength="60" value="' + esc(cc.bg.bridge) + '"><p class="small">已先替你寫好一句，可以改。開局會照這句寫。</p></div>';
      }
    }
    h += '<div class="nav"><button class="btn" id="aBack">上一步</button><button class="btn pri" id="aNext">' + (st === 9 ? '開始' : '下一步') + '</button></div></div>';
    modal(h);
    bindAdv();
  }
  function advEvent() {
    var a = cc.a; if (a.ev === 'c') return a.evText;
    var evs = E.advEvents(a.bg, a.fac), x = evs.filter(function (e) { return e.i === (a.ev | 0); })[0] || evs[0];
    if (x) a.ev = x.i;
    return x ? x.t : '';
  }
  function advKeep() {
    keep();
    var a = cc.a, v;
    if ((v = $('aTitle'))) a.title = v.value.trim();
    if ((v = $('aEnemy'))) a.enemy = v.value.trim();
    if ((v = $('aDebt'))) a.debt = v.value.trim();
    if ((v = $('aEvText'))) a.evText = v.value.trim();
  }
  function bindAdv() {
    var a = cc.a;
    $('mBody').onclick = function (e) {
      if (bgClick(e)) { drawAdv(); return; }
      var b = e.target.closest('button,[data-acost]'); if (!b) return;
      var d = b.dataset;
      if (d.abg != null) { advKeep(); a.bg = d.abg; }
      else if (d.afac != null) { advKeep(); if (a.fac !== d.afac) { a.rank = 0; a.mentor = -1; a.ev = 0; } a.fac = d.afac; }
      else if (d.arank != null) a.rank = +d.arank;
      else if (d.amen != null) a.mentor = +d.amen;
      else if (d.acost != null) { advKeep(); a.costs[d.acost] = b.checked; }
      else if (d.aev != null) { advKeep(); a.ev = d.aev === 'c' ? 'c' : +d.aev; }
      else if (d.sup != null) { if ((a.sp[d.sup] | 0) < XX.ADV.STAT_MAX_PT && aLeft() > 0) a.sp[d.sup]++; else return toast(aLeft() > 0 ? '這一項已到上限' : '點數不夠'); }
      else if (d.sdn != null) { if (a.sp[d.sdn] > 0) a.sp[d.sdn]--; }
      else if (d.atr != null) { if (!d.atr) { a.pickTrait = false; a.trait = ''; } else { if (!a.pickTrait && aLeft() < XX.ADV.TRAIT_PICK) return toast('點數不夠'); a.pickTrait = true; a.trait = d.atr; } }
      else if (d.ampt != null) a.mpt = +d.ampt;
      else if (d.ag != null) { advKeep(); cc.gender = d.ag; }
      else return;
      drawAdv();
    };
    bindRels(drawAdv, advKeep);
    $('aBack').onclick = function () { advKeep(); if (cc.step === 0) { cc.mode = 'quick'; drawCreate(); return; } cc.step--; drawAdv(); };
    $('aNext').onclick = function () {
      advKeep();
      var s = cc.step;
      if (s === 0 && !a.bg) return toast('請選擇出身背景');
      if (s === 1 && !a.fac) return toast('請選擇勢力');
      if (s === 4 && a.costs.enemy && !a.enemy) return toast('請填仇家');
      if (s === 4 && a.costs.debt && !a.debt) return toast('請填債主');
      if (s === 5 && a.ev === 'c' && !a.evText) return toast('請寫開局事件');
      if (s === 7) {
        if (!cc.name.trim()) return toast('請輸入名字');
        var m = aMentors()[a.mentor], ex = m ? [m[0]] : [];
        if (aFac() && aFac().lord) ex.push(aFac().lord);
        var re = relsCheck(ex); if (re) return toast(re);
      }
      if (s >= 8) { var be = bgCheck(); if (be) return toast(be); }
      if (s === 9 && bridgeNeed() != null && !cc.bg.bridge) return toast('請補一句來歷銜接');
      if (aLeft() < 0) return toast('點數超支 ' + (-aLeft()) + ' 點，請少花一些');
      if (s < 9) { cc.step++; drawAdv(); return; }
      finishAdv();
    };
  }
  function advBuild() {
    var a = cc.a, o = aBg() || XX.ORIGINS[0], f = aFac() || {}, r = aRanks()[a.rank] || ['布衣', 0, 0, ''], m = aMentors()[a.mentor];
    return {
      title: a.title || o.name, fac: a.fac, rank: r[2], office: r[3], lord: f.lord || '',
      mentor: m ? { name: m[0], who: m[1], age: m[2] } : null,
      enemy: a.costs.enemy ? a.enemy : '', debt: a.costs.debt ? a.debt : '', hurt: !!a.costs.hurt, ill: !!a.costs.ill,
      age: o.age, money: E.advMoney(o.money, a.fac, a.mpt), place: f.place || o.place,
      items: o.items, arts: o.arts
    };
  }
  function finishAdv() {
    var a = cc.a, A = advBuild(), ST2 = aStats(), tr = a.pickTrait ? a.trait : advRandTrait();
    S = E.create({ name: cc.name, gender: cc.gender, stats: ST2.stats, pot: ST2.pot, trait: tr, look: cc.look, outfit: cc.outfit, rels: cc.rels, bg: bgOut(), adv: A }, conv); S.uSeen = 0; RW.clear(); setAct(null);
    S.runSig = curRun;
    delete $('modal').dataset.lock; closeModal();
    save(); render();
    var t = '【開局】我叫' + cc.name + '，' + cc.gender + '，' + A.age + '歲，身分：' + A.title + '。勢力：' + a.fac + (A.lord ? '，主公' + A.lord : '') +
      '；地位：' + aRanks()[a.rank][0] + (A.office ? '（' + A.office + '）' : '') + '。' +
      (A.mentor ? '師父：' + A.mentor.name + '（' + A.mentor.who + '，' + A.mentor.age + '歲）。' : '') +
      '五維：' + XX.STATS.map(function (k) { return k + ST2.stats[k]; }).join('、') + '；特技：' + tr + '。' +
      (A.enemy ? '仇家：' + A.enemy + '。' : '') + (A.debt ? '欠' + A.debt + '一筆債。' : '') + (A.hurt ? '開局身負重傷。' : '') + (A.ill ? '身有舊疾。' : '') +
      (cc.look ? '外表：' + cc.look + '。' : '') + (cc.outfit ? '穿著：' + cc.outfit + '。' : '') +
      relsTxt() + bgTxt(A.place) + '\n開局地點：' + (A.place || '未定') + '。' + SEP + '請從這個開局事件寫起：' + advEvent() +
      '\n（隨身物品、技藝、師父、主公、仇家與債務已在面板上，不要再給一次；' + ME_ASK + (A.mentor ? '；師父第一次出場時用 npc 事件補上 where、plan、look' : '') + '。）';
    cc.mode = 'quick';
    t = splitMsg(t); arm();
    sendMode(t);
  }

  /* ---------- 待收下（兵馬、招攬授官要玩家按；應命／婉拒會送一句話給 AI）---------- */
  $('pending').addEventListener('click', function (e) {
    var f = e.target.closest('[data-foe]');
    if (f && S) { if (f.dataset.foe === 'go') guard(openBattle); else { delete S.foe; save(); render(); } return; }
    var b = e.target.closest('[data-pend]'); if (!b || !S) return;
    var p0 = S.pending[+b.dataset.pend] || {};
    if ((p0.kind === 'duel' || p0.kind === 'offer') && !guard.ok) return guard(function () { guard.ok = 1; try { b.click(); } finally { guard.ok = 0; } });
    var pk = p0.kind, pre = RW.snap(), msg = E.resolvePending(S, +b.dataset.pend, b.dataset.ok === '1');
    if (msg && pk === 'duel') act(msg, pre, ['hurt', 'fame', 'merit', 'exp', 'duel']);
    else if (msg) act(msg + (msg.indexOf(SEP) < 0 ? SEP : '') + '面板已更新官職與主公，請寫出後續。', pre); else { save(); render(); }
  });

  /* ---------- 研習、隱居、升遷 ---------- */
  function act(text, pre, block) {
    text = splitMsg(text); if (block) S.block = block; else delete S.block; RW.sent(text, pre);
    setAct({ text: text, note: turnNote, pre: pre, at: Date.now(), open: true, what: (text.match(/^【[^】]+】/) || [text.slice(0, 12)])[0] });
    save(); render(); sendMode(text); checkEnd();
  }

  /* ---------- 面板按鈕先改數值、再送訊息（技術手冊 07 章 7-4）----------
     記下最後一個面板行動送出的文字與按之前的數值。還沒收到 AI 回覆（網站卡住、斷線、只填進輸入框沒送）時又按面板行動，
     先問玩家：重送同一則（數值不再變）、撤回、或 AI 其實回了照常進行。存檔與設定裡另有「撤回上一步」 */
  var lastAct = null;
  function actKey() { return 'act:' + (conv || 'none'); }
  function loadAct() { var k = actKey(); lastAct = null; Promise.resolve(ST.get(k)).then(function (a) { if (k === actKey()) lastAct = a && a.pre ? a : null; }).catch(function () {}); }
  function setAct(a) { lastAct = a; try { if (a) ST.set(actKey(), a); else ST.del(actKey()); } catch (e) {} }
  function replied() { if (lastAct && lastAct.open) { lastAct.open = false; setAct(lastAct); } }
  /* 面板送訊息一律照「送出方式」設定：直接送出，或先填進輸入框 */
  function sendMode(text) { post({ t: 'fill', text: text, send: btnSend(), keep: true }); }
  function agoTxt(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? '剛才' : m < 60 ? m + ' 分鐘前' : Math.round(m / 60) + ' 小時前'; }
  function undoAct() {
    if (!lastAct || !S) return;
    var s = JSON.parse(JSON.stringify(lastAct.pre)), w = lastAct.what;
    KEEP.concat(['evd']).forEach(function (k) { if (k in S) s[k] = S[k]; else delete s[k]; });
    delete s.block; turnNote = '';
    S = E.migrate(s); setAct(null); save(); render(); checkEnd();
    toast('已撤回' + w + '，面板數值回到按之前');
  }
  function guard(go) {
    if (!S) return;
    if (busy) return toast('AI 還在回覆，等它寫完再按');
    if (!lastAct || !lastAct.open) return go();
    var a = lastAct;
    modal('<h3>上一個行動還沒收到回覆</h3><p>' + esc(a.what) + '（' + agoTxt(a.at) + '）的數值面板已經算好了，但還沒收到 AI 的回覆。可能是網站卡住、斷線，或訊息只填進輸入框、沒有送出。</p>' +
      '<p><button class="btn" id="gwRe">重新送出那則訊息</button> 數值不再變一次</p>' +
      '<p><button class="btn" id="gwUndo">撤回</button> 面板回到按之前；對話內容不會跟著變</p>' +
      '<p><button class="btn pri" id="gwGo">AI 其實回了，照常進行</button></p>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button></div>');
    $('gwRe').onclick = function () { closeModal(); turnNote = a.note || ''; arm(); sendMode(a.text); };
    $('gwUndo').onclick = function () { closeModal(); undoAct(); };
    $('gwGo').onclick = function () { closeModal(); replied(); go(); };
  }
  function firedTxt(f) {
    if (!f || !f.length) return '這段期間沒有大事。';
    return f.map(function (x) { return E.dateLabel(x.y, x.m) + x.name + '（' + x.where + '）' + (x.broken ? '［前提已破' + (x.res ? '，玩家參戰，' + x.res : '') + '，請依當下局勢推演］' : x.prior && x.prior.length ? '［先前「' + x.prior.join('」「') + '」沒有照演義發生，細節以當下局勢為準］' : ''); }).join('；') + '。';
  }
  function targets() { return XX.STATS.concat((S.arts || []).filter(function (a) { return a.lv < XX.ART_LV.length - 1; }).map(function (a) { return a.name; })); }
  function openStudy() {
    var why = E.canStudy(S); if (why) return modal('<h3>📚 研習</h3><p>' + why + '</p>');
    var t = E.teacher(S), sel = XX.STATS[0], tutor = false;
    function draw() {
      var isStat = XX.STATS.indexOf(sel) >= 0, canTu = isStat && !t; if (!canTu) tutor = false;
      var rate = isStat ? E.studyRate(S, sel, tutor) : 0;
      modal('<h3>📚 研習</h3><p class="small">在' + esc(S.place || '原地') + '專心研習一項能力或技藝。' + (t ? '師父' + esc(t) + '在身邊，速度 ×1.5。' : '身邊沒有師父。') + '離天賦上限越近越慢。每 3 個月養傷一級。</p>' +
        '<div class="chips">' + targets().map(function (k) { return chip('stg', k, sel === k, esc(k) + (XX.STATS.indexOf(k) >= 0 ? ' ' + S.player.stats[k] + '/' + S.player.pot[k] : '')); }).join('') + '</div>' +
        '<p class="small">' + (isStat ? (rate ? '每月約 +' + (Math.round(rate * 10) / 10) : '已到天賦上限，研習不會再進步。') : '技藝每升一級要（目前等級＋1）×3 個月。') + '</p>' +
        '<div class="chips">' + ['xun', 1, 3, 6, 12].map(function (m) { var k = m === 'xun' ? 1 / 3 : m, fee = Math.round(XX.TUTOR_FEE * k), g = Math.floor(rate * k); return '<button data-mon="' + m + '"' + (tutor && fee > S.money ? ' disabled' : '') + '>' + (m === 'xun' ? '一旬（10 日）' : m + ' 個月') + (isStat && rate ? '<br><small>' + (g ? '約 +' + g : '略有進境') + '</small>' : '') + (tutor ? '<br><small>束脩 ' + fee + '</small>' : '') + '</button>'; }).join('') + '</div>' +
        (canTu ? '<p><label class="ck"><input type="checkbox" id="stTu"' + (tutor ? ' checked' : '') + '> 花錢延請先生（每月束脩 ' + XX.TUTOR_FEE + ' 錢，速度 ×1.3；你有 ' + S.money + ' 錢）</label></p>' : ''));
      if ($('stTu')) $('stTu').onchange = function () { tutor = this.checked; draw(); };
      $('mBody').onclick = function (e) {
        var g = e.target.closest('[data-stg]'); if (g) { sel = g.dataset.stg; draw(); return; }
        var b = e.target.closest('[data-mon]'); if (!b || b.disabled) return;
        var mon = b.dataset.mon === 'xun' ? 'xun' : +b.dataset.mon;
        if (tutor && S.money < Math.round(XX.TUTOR_FEE * (mon === 'xun' ? 1 / 3 : mon))) return toast('錢不夠付束脩');
        var pre = RW.snap(), r = E.study(S, sel, mon, tutor); closeModal(); $('mBody').onclick = null;
        if (!r) return toast('找不到這門技藝');
        act('【研習】研習' + r.target + r.label + (r.teacher ? '，' + r.teacher + '在旁指點' : r.fee ? '，花' + r.fee + '錢延請了先生' : '') + '，' + (r.before === r.after ? '略有心得，' + r.target + '仍是' + r.before + '（進度有累積）' : r.before + '→' + r.after) + '。' + SEP + '研習地點：' + (S.place || '原地') + '。期間天下大事：' + firedTxt(r.fired) + '請描寫研習的過程與心得，不改變結果；時間與成長面板已算好，不要再送 time、exp。', pre, ['time', 'exp', 'troops'].concat(r.fee ? ['money'] : []));
      };
    }
    draw();
  }
  function openSeclude() {
    if (S.dead) return modal('<h3>🏡 隱居</h3><p>已經死了。</p>');
    var focus = '', up = E.upkeep(S);
    function draw() {
      modal('<h3>🏡 隱居</h3><p class="small">回鄉或閉門隱居，時間一口氣過去，天下大事照樣發生。每年家用約 ' + up + ' 錢（目前 ' + S.money + ' 錢），錢不夠時進步減半。會照常變老，年過五十有壽終的風險。</p>' +
        '<div class="fld"><label>專心做什麼（選填）</label><div class="chips">' + chip('sfo', '', !focus, '只是休養') + targets().map(function (k) { return chip('sfo', k, focus === k, esc(k)); }).join('') + '</div></div>' +
        '<div class="chips">' + [[3, '3 個月'], [6, '半年'], [12, '1 年'], [36, '3 年'], [60, '5 年']].map(function (x) { return '<button data-sm="' + x[0] + '">' + x[1] + '<br><small>家用約 ' + Math.round(up * x[0] / 12) + '</small></button>'; }).join('') + '</div>' +
        '<div class="fld"><label>自訂月數（1–120）</label><div class="inrow"><input id="sdM" type="number" min="1" max="120" value="24"><button class="btn pri" id="sdGo">隱居</button></div></div>');
      $('mBody').onclick = function (e) {
        var g = e.target.closest('[data-sfo]'); if (g) { focus = g.dataset.sfo; draw(); return; }
        var b = e.target.closest('[data-sm]'); if (b) go(+b.dataset.sm);
      };
      $('sdGo').onclick = function () { go(Math.max(1, Math.min(120, parseInt($('sdM').value, 10) || 1))); };
    }
    function go(m) {
      if (m >= 60 && !confirm('隱居 ' + m + ' 個月，出來時已經是' + (S.time.year + Math.floor((S.time.month - 1 + m) / 12)) + '年。確定？')) return;
      var h0 = S.hurt, pre = RW.snap(), r = E.seclude(S, m, focus); closeModal(); $('mBody').onclick = null;
      act('【隱居】在' + (S.place || '家中') + '隱居' + r.months + '個月' + (r.focus ? '，專心' + r.focus + '（' + r.before + '→' + r.after + '）' : '') + '，家用花了' + r.cost + '錢' + (r.short ? '，其中' + r.short + '個月錢不夠用' : '') + (r.dead ? '，期間身故' : h0 !== S.hurt ? '，傷勢由' + h0 + '養到' + S.hurt : h0 && h0 !== '無' ? '，傷勢仍是' + h0 : '') +
        '。' + SEP + '期間天下大事：' + firedTxt(r.fired) + '請描寫隱居期間與出來時所見的人事變化；時間、錢、傷勢與成長面板已算好，不要再送 time、exp、money、hurt。', pre, ['time', 'exp', 'money', 'troops', 'hurt']);
    }
    draw();
  }
  function openPromote() {
    if (S.dead) return;
    if (S.rank >= XX.RANKS.length - 1) return modal('<h3>🎖 升遷</h3><p>已經位極人臣，沒有更高的官階了。</p>');
    var need = E.needMerit(S);
    if (!E.canPromote(S)) return modal('<h3>🎖 升遷</h3><p>功績還不夠：' + S.merit + '／' + need + '。立功、辦事、打勝仗都會累積功績。</p>');
    if (S.hurt === '瀕死') return modal('<h3>🎖 升遷</h3><p>傷勢瀕死，先養傷吧。</p>');
    var track = E.isMil(S) ? 'mil' : 'civ', gift = 0;
    function draw() {
      if (gift && S.money < E.giftCost(S, gift)) gift = 0;
      var r = E.promoParts(S, track, gift);
      modal('<h3>🎖 升遷：' + esc(E.rankName(r.target)) + '</h3>' +
        '<div class="chips">' + chip('ptk', 'civ', track === 'civ', '走文職') + chip('ptk', 'mil', track === 'mil', '走武職') + '</div>' +
        '<p>成功率 <b>' + r.rate + '%</b>（不保證；失敗會折損兩成功績，下次機會稍高）</p><ul class="small brk">' +
        r.parts.map(function (p) { return '<li>' + esc(p[0]) + '：' + (p[1] >= 0 ? '+' : '') + p[1] + '</li>'; }).join('') + '</ul>' +
        '<div class="fld"><label>打點（成不成都花掉；你有 ' + S.money + ' 錢）</label><div class="chips">' + [[0, '不送'], [1, '薄禮 +5%'], [2, '厚禮 +12%']].map(function (x) { var c = E.giftCost(S, x[0]); return '<button data-gft="' + x[0] + '"' + (gift === x[0] ? ' class="on"' : '') + (c > S.money ? ' disabled' : '') + '>' + x[1] + (c ? '<br><small>' + c + ' 錢</small>' : '') + '</button>'; }).join('') + '</div></div>' +
        '<p class="small">會花掉一個月打點、等候詔命。成功後面板給一個通稱官職，AI 可以再用授官給你具體的職位。</p>' +
        '<div class="nav"><button class="btn" data-a="close">再等等</button><button class="btn pri" id="prGo">求升遷</button></div>');
      $('mBody').onclick = function (e) { var g = e.target.closest('[data-ptk]'); if (g) { track = g.dataset.ptk; draw(); return; } var f = e.target.closest('[data-gft]'); if (f && !f.disabled) { gift = +f.dataset.gft; draw(); } };
      $('prGo').onclick = function () {
        var pre = RW.snap(), x = E.promote(S, track, gift); closeModal(); $('mBody').onclick = null;
        if (!x) return;
        toast(x.ok ? '升遷成功！' : '這次沒能升上');
        act('【升遷】求升' + x.target + '：' + (x.ok ? '成功，就任' + x.office : '沒有成功') + (x.cost ? '；打點花了' + x.cost + '錢' : '') + '。' + SEP + '成功率' + x.rate + '%。' + (x.cost ? '打點的錢面板已扣，不要再送 money。' : '') + '期間天下大事：' + firedTxt(x.fired) + '請描寫打點、等候與結果，不改變結果；官職、功績與時間面板已算好。', pre, ['time', 'merit', 'offer'].concat(x.cost ? ['money'] : []));
      };
    }
    draw();
  }

  /* ---------- 出征（合戰由面板判定，AI 只演出）---------- */
  function openBattle() {
    if (!S || S.dead) return;
    if (S.troops < 1) return modal('<h3>⚔ 出征</h3><p>手下沒有兵馬。兵馬靠授官、招募、收編而來：劇情裡帶到兵，面板「待收下」按收編才算。</p><p class="small">單挑、小衝突不必出征，直接在劇情裡寫。</p>');
    if (S.hurt === '瀕死') return modal('<h3>⚔ 出征</h3><p>傷勢瀕死，上不了戰場。先養傷。</p>');
    var wars = E.warsOpen(S), here = E.cityOf(S.place);
    /* 敵情照劇情（AI 的 foe 事件，兩個月內有效，n 是玩家這一部要面對的敵軍，all 是整個戰場）；劇情沒給就不能打「其他戰事」，先【打探敵情】。玩家不能自己改敵軍兵數與成色，只能選自己帶多少兵 */
    var sf = S.foe && E.absNow(S) - S.foe.at <= 2 ? S.foe : null;
    var st = { war: (wars.filter(function (w) { return w.near; })[0] || {}).id || '', side: 0, foeName: sf ? sf.name : E.absNow(S) < 184 * 12 + 2 ? '山賊' : E.absNow(S) < 185 * 12 + 1 ? '黃巾賊眾' : '賊眾', foeLead: sf ? sf.lead : '', foeN: sf ? sf.n : 0, foeQ: sf ? sf.q : 1, t: '', tac: 'front', take: S.troops };
    function opt() {
      var o = { tac: st.tac, where: S.place || '', take: st.take };
      if (st.war) { o.war = st.war; o.side = st.side; var w = XX.WARS[st.war]; o.t = st.t || w.t; o.where = (E.cityById(w.city) || {}).n || o.where; }
      else { var q = XX.FOES[st.foeQ]; o.foe = { name: st.foeName || '敵軍', lead: st.foeLead || '', n: Math.max(1, st.foeN | 0), tong: q[1], wu: q[2], light: !!(sf && sf.light) }; o.t = st.t || (here ? here.t : '平原'); }
      return o;
    }
    function draw() {
      var o = opt(), pl = E.battlePlan(S, o), w = st.war ? XX.WARS[st.war] : null, ow = wars.filter(function (x) { return x.id === st.war; })[0];
      var noFoe = !st.war && !sf;
      var h = '<h3>⚔ 出征</h3><p class="small">手下 ' + S.troops + ' 人（統率 ' + S.player.stats['統率'] + '、武力 ' + S.player.stats['武力'] + '、士氣 ' + pl.morale +
        (S.player.trait && S.player.trait !== '無' ? '、特技' + esc(S.player.trait) : '') + '）。勝負、傷亡、功績由面板判定，AI 只負責演出。什麼時候用：劇情寫到兩軍對峙（右欄會出現「兩軍對峙」卡），或演義大戰正在開打。小打小鬧、單挑直接在劇情裡寫就好。演義大戰會花一個月；其他戰事看雙方兵力，百人以下一兩日，千人以上一個月；兵力差三倍以上會快很多。</p>';
      if (wars.length) {
        h += '<div class="fld"><label>戰事</label><div class="chips col">' + wars.map(function (x) {
          return chip('bwar', x.id, st.war === x.id, '演義大戰：' + esc(x.ev.name) + ' <small>' + esc(E.dateLabel(x.ev.y, x.ev.m)) + '・' + esc(x.ev.where) +
            (x.dist >= 0 ? '・路程' + E.daysText(x.days) : '') + (x.near ? '' : '・太遠') + '</small>');
        }).join('') + chip('bwar', '', !st.war, '其他戰事（剿賊、遭遇、攻守城）') + '</div></div>';
      }
      if (w) {
        h += '<div class="fld"><label>加入哪一方</label><div class="chips">' + w.sides.map(function (sd, i) {
          return chip('bside', i, st.side === i, esc(sd[0]) + ' <small>主將' + esc(sd[1]) + '・約 ' + sd[2] + ' 人</small>');
        }).join('') + '</div><p class="small">大局勝負由面板擲骰（我方大局勝算約 ' + Math.round(pl.war.p * 100) + '%；你的兵馬佔我方越多，越能左右戰局）。結果與演義相同就照常發生，偏離演義則前提已破，之後依新局勢推演。你這一部迎戰' + esc(pl.foe.lead) + '（約 ' + pl.foe.n + ' 人）。</p></div>';
        if (ow && !ow.near) h += '<p class="red">離戰場路程' + E.daysText(ow.days) + '，趕不上。先動身前往' + esc((E.cityById(w.city) || {}).n || '') + '。</p>';
      } else if (noFoe) {
        /* 劇情沒報敵情：不猜兵數，先打探 */
        h += '<div class="fld"><label>敵軍</label><p class="red">劇情還沒報出敵情，不知道要打多少人。</p><p class="small">按「打探敵情」派探馬去打探你這一部要面對的敵軍（兵數、成色、主將），AI 回報之後再按出征。</p></div>' +
          '<div class="nav"><button class="btn" data-a="close">再想想</button><button class="btn pri" id="bScout">打探敵情</button></div>';
        modal(h);
        $('mBody').onclick = function (e) { var g = e.target.closest('[data-bwar]'); if (g) { st.war = g.dataset.bwar; st.side = 0; st.t = ''; draw(); } };
        $('bScout').onclick = function () { closeModal(); $('mBody').onclick = null; sendText('【打探敵情】派探馬打探我這一部要面對的敵軍：兵數、成色、主將，若是大戰也打聽整個戰場的兵力。'); };
        return;
      } else {
        var fq = XX.FOES[st.foeQ];
        h += '<div class="fld"><label>敵軍</label><p><b>' + esc(st.foeName) + '</b>' + (st.foeLead ? '（' + esc(st.foeLead) + '）' : '') + '　約 ' + st.foeN + ' 人・' + esc(fq[0]) + ' <small>統' + fq[1] + '・武' + fq[2] + '</small></p>' +
          (sf.all ? '<p class="small">整個戰場約 ' + sf.all + ' 人，你這一部對上約 ' + sf.n + ' 人。</p>' : '') + '<p class="small">敵情照劇情寫的。</p></div>';
      }
      /* 帶多少兵：全軍、一半、三分之一或自己填；留下的兵不折損 */
      var tk = Math.min(st.take, S.troops), half = Math.max(1, Math.round(S.troops / 2)), third = Math.max(1, Math.round(S.troops / 3));
      h += '<div class="fld"><label>帶兵 <small>（這次帶 ' + tk + ' 人' + (tk < S.troops ? '，留下 ' + (S.troops - tk) + ' 人不參戰' : '') + '）</small></label><div class="chips">' +
        chip('btk', S.troops, tk === S.troops, '全軍 ' + S.troops) + (S.troops >= 2 ? chip('btk', half, tk === half && tk !== S.troops, '一半 ' + half) : '') + (S.troops >= 3 ? chip('btk', third, tk === third && tk !== half, '三分之一 ' + third) : '') +
        '<input id="bTake" type="number" min="1" max="' + S.troops + '" value="' + tk + '" style="width:6em"> 人</div></div>';
      var bc = w ? E.cityById(w.city) : here;
      h += '<div class="fld"><label>地形' + (bc ? ' <small>（' + (w ? '戰場在' : '') + esc(bc.n) + '一帶，' + esc(w ? w.t : bc.t) + '）</small>' : '') + '</label><div class="chips">' +
        XX.TERRAINS.map(function (t) { return chip('bt', t, pl.t === t, esc(t)); }).join('') + '</div></div>';
      h += '<div class="fld"><label>戰法</label><div class="chips col">' + XX.TACTICS.map(function (x) { return chip('btac', x.id, st.tac === x.id, esc(x.name) + ' <small>' + esc(x.desc) + '</small>'); }).join('') + '</div></div>';
      if (pl.over) h += '<p class="small"><b>兵力懸殊，打不起來。</b>' + (pl.yld ? '敵軍約 ' + Math.round(pl.yld * 100) + '% 會投降，否則就逃走' : '對方是輕騎，會直接逃走；用「奇襲」截住才可能降') + '。不會有傷亡，功績也少。投降的人收不收，由你決定。</p>';
      else if (!w && pl.odds <= 0.1) h += '<p class="red">敵軍是你的十倍以上，硬打幾乎必敗。先避開、求援或守城比較好。</p>';
      else if (pl.flee) h += '<p class="small"><b>對方是輕騎，打不過就跑。</b>' + (st.tac === 'raid' ? '設伏包抄，約 ' + Math.round(pl.trap * 100) + '% 截得住；沒截住就只能趕跑。' : '這樣打多半只能趕跑，敵軍折損少、功績也少。想全殲，改用「奇襲」設伏包抄。') + '</p>';
      if (!pl.over) h += '<p>你這一部的勝算約 <b>' + Math.round(pl.p * 100) + '%</b>' + (w ? '（大局勝了會再高一些，敗了會低一些）' : '') + '。不保證；大敗會折兵、掉士氣，本人也可能負傷。</p>';
      h += '<div class="nav"><button class="btn" data-a="close">再想想</button><button class="btn pri" id="bGo"' + (ow && !ow.near ? ' disabled' : '') + '>出征</button></div>';
      modal(h);
      $('mBody').onclick = function (e) {
        var g;
        if ((g = e.target.closest('[data-bwar]'))) { st.war = g.dataset.bwar; st.side = 0; st.t = ''; draw(); }
        else if ((g = e.target.closest('[data-bside]'))) { st.side = +g.dataset.bside; draw(); }
        else if ((g = e.target.closest('[data-bq]'))) { st.foeQ = +g.dataset.bq; draw(); }
        else if ((g = e.target.closest('[data-bt]'))) { st.t = g.dataset.bt; draw(); }
        else if ((g = e.target.closest('[data-btac]'))) { st.tac = g.dataset.btac; draw(); }
        else if ((g = e.target.closest('[data-btk]'))) { st.take = +g.dataset.btk; draw(); }
      };
      $('bTake').onchange = function () { var v = Math.round(+this.value || 0); st.take = Math.max(1, Math.min(S.troops, v || S.troops)); draw(); };
      $('bGo').onclick = go;
    }
    function go() {
      var o = opt(), pre = RW.snap(), r = E.battle(S, o); closeModal(); $('mBody').onclick = null;
      if (!r) return;
      var tac = XX.TACTICS.filter(function (x) { return x.id === r.tac; })[0].name, m = r.war;
      toast(r.grade + (m ? '；大局' + (m.won ? m.me.name : m.them.name) + '得勝' : ''));
      if (window.SGMusic) SGMusic.battle(!!(r.died || r.hurt === '重傷' || r.hurt === '瀕死' || m));
      act('【出征】' + (m ? '參加「' + m.name + '」，' : '') + (r.left + r.loss > r.n ? '帶' + r.n + '人' : '') + '迎戰' + r.foe.name + '（約' + r.foe.n + '人），' + r.grade + (m ? '；大局' + (m.won ? m.me.name : m.them.name) + '得勝' : '') + '。' +
        (r.loss ? '折損' + r.loss + '人，剩' + r.left + '人。' : r.gone ? '' : '沒有折損。') + (r.hurt ? '我' + r.hurt + '。' : '') + (r.died ? '我戰死沙場。' : '') + SEP + (m ? '參加「' + m.name + '」，加入' + m.me.name + '（主將' + m.me.lead + '），' : '') + '我帶' + r.n + '人出征' + (r.left + r.loss > r.n ? '（另有' + (r.left + r.loss - r.n) + '人留守，沒有參戰；正文只寫這' + r.n + '人的戰鬥，不要寫成全軍出動）' : '') + '，' + '在' + (r.where || '戰場') + '（' + String(r.t).replace(/（(.+?)）/, '・$1') + '）歷時' + r.dur + '，率兵' + r.n + '人迎戰' + r.foe.name +
        '（約' + r.foe.n + '人' + (r.foe.lead ? '，' + r.foe.lead : '') + '），採' + tac + '。面板判定：' + r.grade + (m ? '；大局' + (m.won ? m.me.name : m.them.name) + '得勝' : '') +
        (r.gone ? '（兵力懸殊，沒有打起來）' : '') + '。我軍折損' + r.loss + '人（剩' + r.left + '），敵軍折損約' + r.foeLoss + '人' + (r.fled ? '，其餘約' + r.fled + '人仗著馬快逃走了（沒有全殲，之後可能回去報信）' : '') + '；功績+' + r.merit + (r.fame ? '，名望' + (r.fame > 0 ? '+' : '') + r.fame : '') + '，士氣' + r.morale[0] + '→' + r.morale[1] +
        (r.exps.length ? '，' + r.exps.join('、') : '') + (r.hurt ? '；我' + r.hurt : '') + (r.died ? '；我戰死沙場' : '') + '。' +
        (m ? (m.broken ? '演義的「' + m.name + '」因我參戰，前提已破，之後的局勢依這個結果推演。' : '大局與演義的「' + m.name + '」相同，這件大事照常發生。') : '') + (r.fired.length ? '期間天下大事：' + firedTxt(r.fired) : '') +
        (r.gone === '降' ? '請描寫敵軍見我軍勢大而投降的經過，不要寫成交戰；降兵收不收由我在面板決定，先寫到等我發落；' : r.gone ? '請描寫敵軍見我軍勢大、沒有接戰就逃走的經過，不要寫成交戰；' : '請描寫這場合戰的經過，不改變勝負與數字；') +
        '戰果、傷亡、功績、我的傷勢與時間面板已算好，不要再送 merit、troops、hurt、time、exp、fame、morale；陣前單挑與個人交手可以描寫，但結果要和面板一致。', pre, ['merit', 'troops', 'hurt', 'time', 'exp', 'fame', 'morale', 'foe']);
    }
    draw();
  }

  /* ---------- 地圖（第一階段只看：位置、路程、勢力歸屬）---------- */
  /* 底圖：宣紙紋理、海、大河、淡淡的州名；全部放在城點與道路下面，不接受點擊 */
  function mapBase(W, H) {
    var B = XX.MAP_BASE; if (!B) return '';
    var pts = function (a) { return a.map(function (p) { return p[0] + ',' + p[1]; }).join(' '); };
    var curve = function (a) {   /* 用中點連二次曲線，讓河道圓順一點 */
      var d = 'M' + a[0][0] + ',' + a[0][1];
      for (var i = 1; i < a.length - 1; i++) d += ' Q' + a[i][0] + ',' + a[i][1] + ' ' + (a[i][0] + a[i + 1][0]) / 2 + ',' + (a[i][1] + a[i + 1][1]) / 2;
      var z = a[a.length - 1]; return d + ' L' + z[0] + ',' + z[1];
    };
    var g = '<defs><filter id="mpPaper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="7"/>' +
      '<feColorMatrix values="0 0 0 0 .78  0 0 0 0 .7  0 0 0 0 .55  0 0 0 .09 0"/></filter>' +
      '<filter id="mpInk"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="4"/><feGaussianBlur stdDeviation=".6"/></filter></defs>' +
      '<g class="mbase" pointer-events="none"><rect width="' + W + '" height="' + H + '" fill="#141a1e"/>' +
      '<polygon points="' + pts(B.sea.concat([[W, H], [W, 0]])) + '" fill="#0c1216"/>' +
      '<polyline points="' + pts(B.sea) + '" fill="none" stroke="#6d6655" stroke-width="2.2" stroke-opacity=".5" filter="url(#mpInk)"/>';
    B.rivers.forEach(function (r) { g += '<path d="' + curve(r[1]) + '" fill="none" stroke="#4f6f80" stroke-width="' + (r[0] === '長江' || r[0] === '黃河' ? 3.4 : 2.2) + '" stroke-opacity=".45" stroke-linecap="round" filter="url(#mpInk)"/>'; });
    var zs = {}; XX.CITIES.forEach(function (c) { var z = E.zhouOf(c, S); (zs[z] = zs[z] || []).push(c); });
    Object.keys(zs).forEach(function (z) {
      var a = zs[z], x = 0, y = 0; a.forEach(function (c) { x += c.x; y += c.y; }); x /= a.length; y /= a.length;
      g += '<text x="' + Math.round(x) + '" y="' + Math.round(y + 9) + '" class="zh">' + esc(z) + '</text>';
    });
    return g + '<rect width="' + W + '" height="' + H + '" filter="url(#mpPaper)"/></g>';
  }
  function openMap() {
    var own = E.ownersAt(S ? S.time.year : 184, S ? S.time.month : 1), here = S ? E.cityOf(S.place) : null, sel = here ? here.id : '';
    var W = 660, H = 570, X = function (c) { return c.x; }, Y = function (c) { return c.y; };
    function draw() {
      var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="map">' + mapBase(W, H);
      XX.ROADS.forEach(function (r) { var a = E.cityById(r[0]), b = E.cityById(r[1]); svg += '<line x1="' + X(a) + '" y1="' + Y(a) + '" x2="' + X(b) + '" y2="' + Y(b) + '"' + (r[2] > 1 ? ' class="far"' : '') + '/>'; });
      XX.CITIES.forEach(function (c) {
        var col = XX.OWNER_COLOR[own[c.id]] || '#888', x = X(c), y = Y(c);
        svg += '<g data-city="' + c.id + '" class="cty' + (c.id === sel ? ' sel' : '') + '">' + (here && here.id === c.id ? '<circle cx="' + x + '" cy="' + y + '" r="11" class="me"/>' : '') +
          '<circle cx="' + x + '" cy="' + y + '" r="6" fill="' + col + '"/><text x="' + (x + (c.lx || 8)) + '" y="' + (y + (c.ly || 4)) + '">' + esc(c.n) + '</text></g>';
      });
      svg += '</svg>';
      var used = {}; XX.CITIES.forEach(function (c) { used[own[c.id]] = 1; });
      var leg = Object.keys(used).map(function (k) { return '<span><i style="background:' + (XX.OWNER_COLOR[k] || '#888') + '"></i>' + esc(k) + '</span>'; }).join('');
      var c = E.cityById(sel), info = '';
      if (c) {
        var d = here ? E.route(here.id, c.id) : -1;
        info = '<p><b>' + esc(c.n) + '</b> <small>' + esc(E.zhouOf(c, S) + '・' + c.jun + '郡・' + c.t) + '</small>　屬 <b>' + esc(own[c.id] || '漢') + '</b>' +
          (here ? (c.id === here.id ? '　<span class="gold">你在這裡</span>' : '　路程' + E.daysText(E.travelDays(S, d)) + (S.troops > 300 ? '（帶兵行軍）' : '')) : '') + '</p>';
        if (S && !S.dead && here && c.id !== here.id) info += '<div class="nav"><button class="btn pri" id="mpGo">動身前往' + esc(c.n) + '</button></div>';
      }
      var broke = S && (S.world.broken || []).some(function (id) { return S.world.fired.indexOf(id) >= 0; });
      modal('<h3>🗺 天下（' + esc(S ? E.dateLabel(S.time.year, S.time.month) : '184') + '）</h3>' +
        (here ? '' : '<p class="small">你目前的位置「' + esc(S ? S.place || '未定' : '') + '」對不上地圖上的城，路程無法計算。</p>') + '<div class="mapw">' + svg + '</div>' +
        '<div class="legend">' + leg + '</div>' + info +
        '<p class="small">十四州四十四城示意圖。勢力歸屬照演義大致排定' + (broke ? '；你已改變過演義大事，實際局勢以劇情為準' : '') + '。點城看路程；第一階段只能看，不能經營。</p>');
      var mw = document.querySelector('.mapw'), fc = E.cityById(sel);
      if (mw && fc && mw.scrollWidth > mw.clientWidth) mw.scrollLeft = fc.x / W * mw.scrollWidth - mw.clientWidth / 2;
      $('mBody').onclick = function (e) {
        var g = e.target.closest('[data-city]'); if (g) { sel = g.dataset.city; draw(); return; }
        if (e.target.id === 'mpGo') {
          var t = E.cityById(sel), dd = E.travelDays(S, E.route(here.id, t.id)); closeModal(); $('mBody').onclick = null;
          draft('我收拾行裝，' + (S.troops > 300 ? '率軍' : '') + '動身前往' + E.zhouOf(t, S) + t.jun + '的' + t.n + '（路程' + E.daysText(dd) + '，到了請用 time 回報約' + dd + '日）。');
        }
      };
    }
    draw();
  }

  /* ---------- 結局 ---------- */
  function checkEnd() {
    if (!S || !S.dead) return;
    var d = S.dead;
    $('modal').dataset.lock = '1';
    modal('<div class="end"><h3>一生落幕</h3>' +
      '<p>' + esc(S.player.name) + '，卒於' + esc(d.at || '') + '，享年 ' + (d.age || S.life.age) + ' 歲，生前官至' + esc(d.rank || E.rankLabel(S)) + '。<br>' + esc(d.why || '') + '</p>' +
      '<p class="small">這個角色的一生到此為止。可以匯出存檔留念，或刪除角色後開一個新對話重新立志。</p>' +
      '<div class="nav"><button class="btn" id="endExp">匯出存檔</button><button class="btn" id="endCopy" hidden>複製</button><button class="btn" data-a="min">回聊天</button><button class="btn pri" id="endNew">刪除角色，重新開始</button></div>' +
      '<textarea id="endCode" rows="3" hidden style="width:100%;margin-top:8px;background:var(--bg);color:var(--ink);border:1px solid var(--line)"></textarea></div>');
    $('endExp').onclick = function () { var t = $('endCode'); t.hidden = false; $('endCopy').hidden = false; expCode(function (code) { t.value = code; t.select(); }); };
    $('endCopy').onclick = function () { copyBox($('endCode')); };
    $('endNew').onclick = function () {
      if (!confirm('刪除這個角色？建議另開新對話再創角。')) return;
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); setAct(null); delete $('modal').dataset.lock; render(); arm(); openCreate();
    };
  }

  /* ---------- 展示模式（直接開網址時） ---------- */
  var demoN = 0;
  function demoHandle(m) {
    if (m.t === 'fill' && m.send) {
      hist.push({ r: 'u', t: m.text });
      renderStream(); setBusy(true);
      setTimeout(function () {
        hist.push({ r: 'a', b: [
          { k: 'st', t: E.timeLabel(S) + '｜涿縣城門｜晴' },
          { k: 'p', t: '（展示模式：這裡會是 AI 的回覆。）城門口貼著幽州的募兵榜，圍觀的人擠得水洩不通，一個識字的老吏正高聲念著榜文。' },
          { k: 'd', t: '【郭校尉】「識字的、會騎馬的往這邊站！家裡有馬有刀的，先記一功！」' },
          { k: 'btn', s: '我擠上前去報名', t: '1. 上前報名' },
          { k: 'btn', s: '我先去酒肆打聽募兵的底細', t: '2. 先去打聽' }
        ] });
        setBusy(false); renderStream();
        demoN++;
        var ev = demoN === 1 ? [{ type: 'go', place: '涿縣城門' }, { type: 'me', look: 'young han dynasty man, black hair in a topknot with a cloth band, short beard, plain brown hemp tunic and trousers' },
          { type: 'npc', name: '郭校尉', who: '幽州募兵的校尉', age: 41, sex: '男', where: '涿縣城門', desc: '嗓門大，左手少一根指頭', look: 'middle-aged han dynasty officer, lamellar armor, red cloak' },
          { type: 'favor', name: '郭校尉', n: 3 }, { type: 'rel', name: '郭校尉', rel: '相識' }, { type: 'money', n: -100, why: '請人寫名帖' }, { type: 'fame', n: 2, why: '在城門口出了風頭' }]
          : demoN === 2 ? [{ type: 'item', name: '環首刀', cat: '兵器', n: 1, desc: '軍中制式的環首鐵刀', from: '郭校尉', look: 'han dynasty ring-pommel iron sword' }, { type: 'art', name: '孫子兵法', kind: '兵法', desc: '十三篇，兵家之祖' },
            { type: 'troops', n: 50, why: '郭校尉撥給你一屯新兵' }, { type: 'merit', n: 15, why: '整頓新兵有方' }, { type: 'quest', name: '討伐程遠志', stage: '起', note: '黃巾程遠志大軍逼近涿郡' }, { type: 'time', add: '2時辰' }]
          : demoN === 3 ? [{ type: 'offer', kind: '授官', from: '郭校尉', post: '屯長', why: '新兵練得好' }, { type: 'exp', stat: '統率', why: '帶兵操練' }, { type: 'hurt', lv: '輕傷', why: '操練時落馬' }]
          : [{ type: 'exp', stat: '武力', why: '與黃巾斥候交手' }, { type: 'troops', n: -8, why: '斥候戰折損' }, { type: 'virtue', n: 3, why: '把口糧分給逃難的百姓' }];
        onEvents({ id: 'demo' + demoN, text: JSON.stringify({ protocol: 'lizhi/v1', events: ev }) });
      }, 900);
    } else if (m.t === 'min') toast('展示模式：在 LunaTalk 裡會回到平台聊天');
  }

  /* 頁面開著不關就會一直用舊版：每三分鐘（和切回頁面時）看一次線上的 index.html，裡面的程式版本和手上不同就亮按鈕，由玩家點了才重新載入 */
  var upT = 0;
  function upCheck() {
    if (document.hidden || $('upBtn') || Date.now() - upT < 60000) return; upT = Date.now();
    fetch('index.html?_=' + upT, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (h) {
      var list = h.match(/(?:src|href)="(?:js|css)\/[^"]+\?v=[^"]+"/g) || [];
      if ($('upBtn') || !list.some(function (x) { return !document.querySelector('[' + x + ']'); })) return;
      var b = document.createElement('button'); b.id = 'upBtn'; b.className = 'btn pri'; b.textContent = '面板有新版，點這裡更新（進度會保留）';
      b.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:65;box-shadow:0 2px 12px rgba(0,0,0,.5);max-width:92vw';
      b.onclick = function () { if (S) save(); b.disabled = true; b.textContent = '更新中…'; setTimeout(function () { var u = new URL(location.href); u.searchParams.set('_', Date.now()); location.replace(u.href); }, 600); };
      document.body.appendChild(b);
    }).catch(function () {});
  }
  setInterval(upCheck, 180000);
  document.addEventListener('visibilitychange', upCheck);

  render(); renderStream();
  if (DEMO) { document.title += '（展示模式）'; onConv('demo', 0); }
  else post({ t: 'hello' });
})();
