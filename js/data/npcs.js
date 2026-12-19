/* 固定頭像：演義名人用預先畫好的圖（原圖在 art/portraits，縮圖在 img/npc；xxx.webp 半身、xxx_f.webp 臉部特寫）。
   名單上的人不再送外部生圖；其他人物由 imggen 依外貌自動生成，沒有圖時顯示文字頭像 */
window.XX = window.XX || {};
XX.NPC_IMG = {
  '盧植': 'luzhi', '皇甫嵩': 'huangfusong', '張角': 'zhangjiao', '劉備': 'liubei', '關羽': 'guanyu', '張飛': 'zhangfei',
  '曹操': 'caocao', '孫堅': 'sunjian', '貂蟬': 'diaochan',
  '何進': 'hejin', '張讓': 'zhangrang', '袁紹': 'yuanshao', '袁術': 'yuanshu', '朱儁': 'zhujun', '董卓': 'dongzhuo', '王允': 'wangyun',
  '呂布': 'lvbu', '公孫瓚': 'gongsunzan', '許劭': 'xushao',
  '荀彧': 'xunyu', '華佗': 'huatuo', '賈詡': 'jiaxu', '典韋': 'dianwei', '許褚': 'xuchu', '夏侯惇': 'xiahoudun', '馬元義': 'mayuanyi',
  '張梁': 'zhangliang', '張寶': 'zhangbao', '劉焉': 'liuyan',
  '趙雲': 'zhaoyun', '郭嘉': 'guojia', '孫策': 'sunce', '周瑜': 'zhouyu', '諸葛亮': 'zhugeliang'
};
/* AI 用「姓＋字」登記時也認得 */
XX.NPC_ALIAS = { '盧子幹': '盧植', '皇甫義真': '皇甫嵩', '劉玄德': '劉備', '關雲長': '關羽', '張翼德': '張飛', '張益德': '張飛', '曹孟德': '曹操', '孫文臺': '孫堅', '孫文台': '孫堅',
  '何遂高': '何進', '袁本初': '袁紹', '袁公路': '袁術', '朱公偉': '朱儁', '董仲穎': '董卓', '王子師': '王允', '呂奉先': '呂布', '公孫伯珪': '公孫瓚', '許子將': '許劭',
  '荀文若': '荀彧', '華元化': '華佗', '賈文和': '賈詡', '許仲康': '許褚', '夏侯元讓': '夏侯惇', '劉君郎': '劉焉',
  '趙子龍': '趙雲', '郭奉孝': '郭嘉', '孫伯符': '孫策', '周公瑾': '周瑜', '諸葛孔明': '諸葛亮' };
/* 184 年未成年的人：出生年（照世界書）。未滿十八歲用 xxx_child 圖；NPC_TEEN 的人十三到十七歲改用 xxx_teen 圖 */
XX.NPC_BORN = { '貂蟬': 172, '趙雲': 168, '郭嘉': 170, '孫策': 175, '周瑜': 175, '諸葛亮': 181 };
XX.NPC_TEEN = { '貂蟬': 1, '孫策': 1, '周瑜': 1, '諸葛亮': 1 };
/* name 人名、s 存檔、small 要臉部特寫；不在名單上回傳空字串 */
XX.npcImg = function (name, s, small) {
  var own = Object.prototype.hasOwnProperty;
  name = String(name || '');
  var key = own.call(XX.NPC_ALIAS, name) ? XX.NPC_ALIAS[name] : name;
  if (!own.call(XX.NPC_IMG, key) || (s && s.player && s.player.name === name)) return '';
  var f = XX.NPC_IMG[key];
  if (own.call(XX.NPC_BORN, key)) {   /* 登記年齡與年份推算取小的 */
    var y = s && s.time ? s.time.year : 184, v = s && s.npcs && s.npcs[name], age = y - XX.NPC_BORN[key];
    if (v && v.age) age = Math.min(age, v.age + Math.max(0, y - (v.ageAt || y)));
    if (age < 18) f += age >= 13 && own.call(XX.NPC_TEEN, key) ? '_teen' : '_child';
  }
  return 'img/npc/' + f + (small ? '_f' : '') + '.webp?v=1';
};
