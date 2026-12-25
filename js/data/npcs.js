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
  '趙雲': 'zhaoyun', '郭嘉': 'guojia', '孫策': 'sunce', '周瑜': 'zhouyu', '諸葛亮': 'zhugeliang',
  '楊彪': 'yangbiao', '劉表': 'liubiao', '陶謙': 'taoqian', '劉虞': 'liuyu', '馬騰': 'mateng', '陳宮': 'chengong', '蔡邕': 'caiyong',
  '李傕': 'lijue', '程普': 'chengpu', '張遼': 'zhangliao', '孫權': 'sunquan', '劉協': 'liuxie',
  '韓遂': 'hansui', '張繡': 'zhangxiu', '劉璋': 'liuzhang', '黃蓋': 'huanggai', '魯肅': 'lusu', '太史慈': 'taishici', '甘寧': 'ganning',
  '顏良': 'yanliang', '文醜': 'wenchou', '高順': 'gaoshun', '華雄': 'huaxiong',
  '田豐': 'tianfeng', '沮授': 'jushou', '陳登': 'chendeng', '糜竺': 'mizhu', '大喬': 'daqiao', '小喬': 'xiaoqiao',
  '夏侯淵': 'xiahouyuan', '曹仁': 'caoren', '荀攸': 'xunyou', '程昱': 'chengyu', '徐晃': 'xuhuang', '張郃': 'zhanghe',
  '龐統': 'pangtong', '徐庶': 'xushu', '黃忠': 'huangzhong', '魏延': 'weiyan', '張魯': 'zhanglu', '孔融': 'kongrong',
  '丁原': 'dingyuan', '李儒': 'liru', '郭汜': 'guosi', '張邈': 'zhangmiao', '鮑信': 'baoxin', '韓馥': 'hanfu',
  '孫乾': 'sunqian', '簡雍': 'jianyong', '糜芳': 'mifang', '甘夫人': 'ganfuren', '糜夫人': 'mifuren',
  '韓當': 'handang', '祖茂': 'zumao', '朱治': 'zhuzhi', '張昭': 'zhangzhao', '張紘': 'zhanghong', '吳夫人': 'wufuren',
  '曹洪': 'caohong', '于禁': 'yujin', '樂進': 'yuejin', '李典': 'lidian',
  '審配': 'shenpei', '逢紀': 'fengji', '郭圖': 'guotu', '許攸': 'xuyou', '淳于瓊': 'chunyuqiong', '麴義': 'quyi'
};
/* AI 用「姓＋字」登記時也認得 */
XX.NPC_ALIAS = { '盧子幹': '盧植', '皇甫義真': '皇甫嵩', '劉玄德': '劉備', '關雲長': '關羽', '張翼德': '張飛', '張益德': '張飛', '曹孟德': '曹操', '孫文臺': '孫堅', '孫文台': '孫堅',
  '何遂高': '何進', '袁本初': '袁紹', '袁公路': '袁術', '朱公偉': '朱儁', '董仲穎': '董卓', '王子師': '王允', '呂奉先': '呂布', '公孫伯珪': '公孫瓚', '許子將': '許劭',
  '荀文若': '荀彧', '華元化': '華佗', '賈文和': '賈詡', '許仲康': '許褚', '夏侯元讓': '夏侯惇', '劉君郎': '劉焉',
  '趙子龍': '趙雲', '郭奉孝': '郭嘉', '孫伯符': '孫策', '周公瑾': '周瑜', '諸葛孔明': '諸葛亮',
  '楊文先': '楊彪', '劉景升': '劉表', '陶恭祖': '陶謙', '劉伯安': '劉虞', '馬壽成': '馬騰', '陳公臺': '陳宮', '陳公台': '陳宮', '蔡伯喈': '蔡邕',
  '李稚然': '李傕', '程德謀': '程普', '張文遠': '張遼', '孫仲謀': '孫權', '劉伯和': '劉協', '陳留王': '劉協', '漢獻帝': '劉協', '獻帝': '劉協',
  '韓文約': '韓遂', '劉季玉': '劉璋', '黃公覆': '黃蓋', '魯子敬': '魯肅', '太史子義': '太史慈', '甘興霸': '甘寧',
  '田元皓': '田豐', '陳元龍': '陳登', '糜子仲': '糜竺', '大橋': '大喬', '小橋': '小喬',
  '夏侯妙才': '夏侯淵', '曹子孝': '曹仁', '荀公達': '荀攸', '程仲德': '程昱', '徐公明': '徐晃', '張儁乂': '張郃', '張雋乂': '張郃',
  '龐士元': '龐統', '鳳雛': '龐統', '徐元直': '徐庶', '單福': '徐庶', '黃漢升': '黃忠', '魏文長': '魏延', '張公祺': '張魯', '孔文舉': '孔融', '孔北海': '孔融',
  '丁建陽': '丁原', '李文優': '李儒', '郭多': '郭汜', '張孟卓': '張邈', '韓文節': '韓馥',
  '孫公祐': '孫乾', '簡憲和': '簡雍', '糜子方': '糜芳',
  '韓義公': '韓當', '祖大榮': '祖茂', '朱君理': '朱治', '張子布': '張昭', '張子綱': '張紘',
  '曹子廉': '曹洪', '于文則': '于禁', '樂文謙': '樂進', '李曼成': '李典',
  '審正南': '審配', '逢元圖': '逢紀', '郭公則': '郭圖', '許子遠': '許攸', '淳于仲簡': '淳于瓊' };
/* 184 年未成年的人：出生年（照世界書；二喬生年史書不載，取推估）。未滿十八歲用 xxx_child 圖；NPC_TEEN 的人十三到十七歲改用 xxx_teen 圖 */
XX.NPC_BORN = { '貂蟬': 172, '趙雲': 168, '郭嘉': 170, '孫策': 175, '周瑜': 175, '諸葛亮': 181, '張遼': 169, '孫權': 182, '劉協': 181, '魯肅': 172, '陳登': 170, '大喬': 180, '小喬': 182, '曹仁': 168, '龐統': 179 };
XX.NPC_TEEN = { '貂蟬': 1, '孫策': 1, '周瑜': 1, '諸葛亮': 1, '張遼': 1, '孫權': 1, '劉協': 1, '魯肅': 1, '陳登': 1, '大喬': 1, '小喬': 1, '曹仁': 1, '龐統': 1 };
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
