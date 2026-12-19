/* 固定頭像：演義名人用預先畫好的圖（原圖在 art/portraits，縮圖在 img/npc；xxx.webp 半身、xxx_f.webp 臉部特寫）。
   名單上的人不再送外部生圖；其他人物由 imggen 依外貌自動生成，沒有圖時顯示文字頭像 */
window.XX = window.XX || {};
XX.NPC_IMG = {
  '盧植': 'luzhi', '皇甫嵩': 'huangfusong', '張角': 'zhangjiao', '劉備': 'liubei', '關羽': 'guanyu', '張飛': 'zhangfei',
  '曹操': 'caocao', '孫堅': 'sunjian', '貂蟬': 'diaochan'
};
/* AI 用「姓＋字」登記時也認得 */
XX.NPC_ALIAS = { '盧子幹': '盧植', '皇甫義真': '皇甫嵩', '劉玄德': '劉備', '關雲長': '關羽', '張翼德': '張飛', '張益德': '張飛', '曹孟德': '曹操', '孫文臺': '孫堅', '孫文台': '孫堅' };
/* name 人名、s 存檔、small 要臉部特寫；不在名單上回傳空字串 */
XX.npcImg = function (name, s, small) {
  var own = Object.prototype.hasOwnProperty;
  name = String(name || '');
  var key = own.call(XX.NPC_ALIAS, name) ? XX.NPC_ALIAS[name] : name;
  if (!own.call(XX.NPC_IMG, key) || (s && s.player && s.player.name === name)) return '';
  var f = XX.NPC_IMG[key];
  if (key === '貂蟬') {   /* 192 年二十歲；未滿十八歲用孩童圖。登記年齡與年份推算取小的 */
    var y = s && s.time ? s.time.year : 184, v = s && s.npcs && s.npcs[name], age = y - 172;
    if (v && v.age) age = Math.min(age, v.age + Math.max(0, y - (v.ageAt || y)));
    if (age < 18) f += '_child';
  }
  return 'img/npc/' + f + (small ? '_f' : '') + '.webp?v=1';
};
