/* 十四州、四十四城（第一階段：看地圖、算路程、合戰地形；勢力歸屬只顯示，不能操作）
   十四州＝東漢十三州（含司隸）＋雍州（關中三輔，與世界書 102 一致）。興平元年（194）以前，三輔屬司隸，雍州諸城標為司隸。
   城：id、名稱、郡、州、示意圖座標（660×570，依地理方位手排，不照比例）、地形、地名比對用的別名（劇情裡的地點寫到這些字就算在這座城）。 */
window.XX = window.XX || {};
XX.ZHOU = ['司隸', '豫州', '兗州', '徐州', '青州', '冀州', '幽州', '并州', '涼州', '雍州', '荊州', '揚州', '益州', '交州'];
XX.YONG_FROM = 194 * 12 + 1;   /* 雍州設立：興平元年 */
XX.TERRAINS = ['平原', '山地', '水澤', '城池（攻）', '城池（守）', '關隘'];
XX.CITIES = [
  /* 司隸（長安、陳倉 194 年起屬雍州） */
  { id: 'luoyang',  n: '洛陽', jun: '河南尹', z: '司隸', x: 350, y: 235, t: '平原', a: ['洛陽', '雒陽', '河南尹', '虎牢', '汜水', '偃師', '孟津'] },
  { id: 'changan',  n: '長安', jun: '京兆', z: '雍州', x: 240, y: 240, t: '平原', a: ['長安', '京兆', '三輔', '關中', '馮翊', '霸上', '藍田'], zOld: '司隸' },
  { id: 'hongnong', n: '弘農', jun: '弘農', z: '司隸', x: 295, y: 230, t: '關隘', a: ['弘農', '潼關', '函谷', '澠池', '華陰', '安邑', '河東'] },
  { id: 'henei',    n: '河內', jun: '河內', z: '司隸', x: 350, y: 185, t: '平原', a: ['河內', '懷縣', '溫縣', '野王', '朝歌'] },
  /* 豫州 */
  { id: 'xu',       n: '許', jun: '潁川', z: '豫州', x: 390, y: 280, t: '平原', a: ['許縣', '許都', '許昌', '潁川', '長社', '陽翟', '潁陰'] },
  { id: 'runan',    n: '汝南', jun: '汝南', z: '豫州', x: 420, y: 330, t: '平原', a: ['汝南', '平輿', '汝陽'] },
  { id: 'qiao',     n: '譙', jun: '沛國', z: '豫州', x: 460, y: 290, t: '平原', a: ['譙縣', '譙郡', '譙城', '沛國', '梁國', '陳國'] },
  /* 兗州 */
  { id: 'chenliu',  n: '陳留', jun: '陳留', z: '兗州', x: 420, y: 240, t: '平原', a: ['陳留', '酸棗', '官渡', '中牟', '烏巢'] },
  { id: 'puyang',   n: '濮陽', jun: '東郡', z: '兗州', x: 450, y: 195, t: '平原', a: ['濮陽', '東郡', '白馬', '東阿', '延津', '鄄城'] },
  { id: 'shanyang', n: '昌邑', jun: '山陽', z: '兗州', x: 490, y: 225, t: '平原', a: ['昌邑', '山陽', '鉅野', '濟北', '任城', '泰山'] },
  /* 徐州 */
  { id: 'xiaopei',  n: '小沛', jun: '沛', z: '徐州', x: 510, y: 260, t: '平原', a: ['小沛', '沛縣'] },
  { id: 'pengcheng', n: '彭城', jun: '彭城', z: '徐州', x: 555, y: 285, t: '平原', a: ['彭城'] },
  { id: 'xiapi',    n: '下邳', jun: '下邳', z: '徐州', x: 590, y: 315, t: '水澤', a: ['下邳', '白門樓', '東海', '郯城', '郯縣', '朐縣', '琅琊', '廣陵'] },
  /* 青州 */
  { id: 'linzi',    n: '臨淄', jun: '齊國', z: '青州', x: 525, y: 160, t: '平原', a: ['臨淄', '齊國', '平原', '濟南', '樂安'] },
  { id: 'beihai',   n: '北海', jun: '北海', z: '青州', x: 580, y: 170, t: '平原', a: ['北海', '劇縣', '東萊', '營陵'] },
  /* 冀州 */
  { id: 'ye',       n: '鄴', jun: '魏郡', z: '冀州', x: 400, y: 170, t: '平原', a: ['鄴城', '鄴縣', '魏郡', '銅雀'] },
  { id: 'julu',     n: '鉅鹿', jun: '鉅鹿', z: '冀州', x: 440, y: 130, t: '平原', a: ['鉅鹿', '廣宗', '下曲陽', '界橋', '癭陶', '清河', '安平'] },
  { id: 'nanpi',    n: '南皮', jun: '渤海', z: '冀州', x: 495, y: 110, t: '平原', a: ['南皮', '渤海', '河間'] },
  { id: 'zhongshan', n: '中山', jun: '中山', z: '冀州', x: 405, y: 95, t: '平原', a: ['中山', '常山', '真定', '盧奴', '博陵'] },
  /* 幽州 */
  { id: 'zhuo',     n: '涿', jun: '涿郡', z: '幽州', x: 445, y: 62, t: '平原', a: ['涿郡', '涿縣', '易京', '易縣', '范陽'] },
  { id: 'ji',       n: '薊', jun: '廣陽', z: '幽州', x: 495, y: 40, t: '平原', a: ['薊縣', '薊城', '廣陽', '漁陽', '上谷', '代郡'] },
  { id: 'beiping',  n: '北平', jun: '右北平', z: '幽州', x: 565, y: 45, t: '山地', a: ['北平', '右北平', '土垠', '遼西', '遼東', '襄平', '玄菟', '樂浪', '盧龍', '柳城'] },
  /* 并州 */
  { id: 'jinyang',  n: '晉陽', jun: '太原', z: '并州', x: 300, y: 90, t: '山地', a: ['晉陽', '太原', '雁門', '西河', '雲中', '五原', '定襄'] },
  { id: 'shangdang', n: '上黨', jun: '上黨', z: '并州', x: 330, y: 140, t: '山地', a: ['上黨', '壺關', '長子'] },
  /* 涼州 */
  { id: 'jincheng', n: '金城', jun: '金城', z: '涼州', x: 105, y: 175, t: '山地', a: ['金城', '允吾', '枹罕', '隴西', '狄道', '湟中'] },
  { id: 'tianshui', n: '冀縣', jun: '漢陽', z: '涼州', x: 160, y: 220, t: '山地', a: ['冀縣', '冀城', '漢陽', '天水', '街亭', '隴山', '祁山', '上邽'] },
  { id: 'anding',   n: '臨涇', jun: '安定', z: '涼州', x: 200, y: 160, t: '山地', a: ['臨涇', '安定', '北地'] },
  /* 雍州（關中三輔，194 起） */
  { id: 'chencang', n: '陳倉', jun: '右扶風', z: '雍州', x: 190, y: 262, t: '山地', a: ['陳倉', '扶風', '美陽', '五丈原', '郿塢', '郿縣', '散關', '渭南'], zOld: '司隸' },
  { id: 'wuwei',    n: '姑臧', jun: '武威', z: '涼州', x: 90, y: 110, t: '平原', a: ['姑臧', '武威', '張掖'] },
  { id: 'dunhuang', n: '敦煌', jun: '敦煌', z: '涼州', x: 30, y: 60, t: '平原', a: ['敦煌', '酒泉', '玉門', '陽關', '西域'] },
  /* 荊州 */
  { id: 'wan',      n: '宛', jun: '南陽', z: '荊州', x: 330, y: 305, t: '平原', a: ['宛城', '宛縣', '南陽', '新野', '博望', '魯陽', '育水'] },
  { id: 'xiangyang', n: '襄陽', jun: '南郡', z: '荊州', x: 320, y: 355, t: '水澤', a: ['襄陽', '樊城', '峴山', '隆中', '襄樊', '漢水'] },
  { id: 'jiangling', n: '江陵', jun: '南郡', z: '荊州', x: 305, y: 405, t: '水澤', a: ['江陵', '公安', '麥城', '當陽', '長坂', '夷陵', '猇亭', '宜都'] },
  { id: 'jiangxia', n: '夏口', jun: '江夏', z: '荊州', x: 390, y: 400, t: '水澤', a: ['夏口', '江夏', '沙羨', '赤壁', '烏林', '武昌', '鄂縣', '樊口'] },
  { id: 'changsha', n: '長沙', jun: '長沙', z: '荊州', x: 330, y: 460, t: '山地', a: ['長沙', '臨湘', '零陵', '桂陽', '武陵'] },
  /* 揚州 */
  { id: 'shouchun', n: '壽春', jun: '九江', z: '揚州', x: 480, y: 345, t: '平原', a: ['壽春', '九江', '淮南', '合肥', '廬江', '歷陽', '逍遙津', '濡須'] },
  { id: 'moling',   n: '秣陵', jun: '丹陽', z: '揚州', x: 560, y: 355, t: '水澤', a: ['秣陵', '建業', '建鄴', '丹陽', '丹徒', '京口', '牛渚'] },
  { id: 'wu',       n: '吳', jun: '吳郡', z: '揚州', x: 610, y: 385, t: '水澤', a: ['吳郡', '吳縣', '會稽', '錢塘', '山陰', '曲阿'] },
  { id: 'chaisang', n: '柴桑', jun: '豫章', z: '揚州', x: 470, y: 415, t: '水澤', a: ['柴桑', '豫章', '鄱陽', '南昌', '廬陵', '彭蠡'] },
  /* 益州 */
  { id: 'hanzhong', n: '南鄭', jun: '漢中', z: '益州', x: 215, y: 300, t: '山地', a: ['南鄭', '漢中', '定軍山', '陽平關', '沔陽', '葭萌', '斜谷', '子午谷', '褒斜'] },
  { id: 'chengdu',  n: '成都', jun: '蜀郡', z: '益州', x: 140, y: 370, t: '平原', a: ['成都', '蜀郡', '雒城', '綿竹', '廣漢', '劍閣', '梓潼', '南中', '建寧'] },
  { id: 'jiangzhou', n: '江州', jun: '巴郡', z: '益州', x: 215, y: 410, t: '山地', a: ['江州', '巴郡', '巴西', '閬中', '白帝', '永安', '魚復', '巴東'] },
  /* 交州 */
  { id: 'nanhai',   n: '番禺', jun: '南海', z: '交州', x: 410, y: 520, t: '山地', a: ['番禺', '南海', '蒼梧', '廣信', '合浦'] },
  { id: 'jiaozhi',  n: '交趾', jun: '交趾', z: '交州', x: 270, y: 545, t: '水澤', a: ['交趾', '日南', '九真', '龍編'] }
];
/* 州名只對得上州時，當作在州治 */
XX.ZHOU_SEAT = {
  '司隸': 'luoyang', '豫州': 'xu', '兗州': 'puyang', '徐州': 'xiapi', '青州': 'linzi', '冀州': 'ye', '幽州': 'ji',
  '并州': 'jinyang', '涼州': 'tianshui', '雍州': 'changan', '荊州': 'xiangyang', '揚州': 'shouchun', '益州': 'chengdu', '交州': 'nanhai'
};
/* 路程（月）：相鄰兩城走一趟要幾個月。沒列的兩城之間走最短的路 */
XX.ROADS = [
  ['luoyang', 'hongnong', 1], ['luoyang', 'henei', 1], ['luoyang', 'xu', 1], ['luoyang', 'chenliu', 1], ['luoyang', 'wan', 2],
  ['changan', 'hongnong', 1], ['changan', 'chencang', 1], ['chencang', 'tianshui', 1], ['chencang', 'hanzhong', 2], ['changan', 'anding', 2], ['changan', 'tianshui', 2], ['changan', 'hanzhong', 2],
  ['henei', 'ye', 1], ['henei', 'shangdang', 1], ['henei', 'puyang', 1],
  ['xu', 'chenliu', 1], ['xu', 'runan', 1], ['xu', 'qiao', 1], ['xu', 'wan', 1],
  ['runan', 'qiao', 1], ['runan', 'shouchun', 1], ['runan', 'wan', 1], ['runan', 'jiangxia', 2],
  ['qiao', 'xiaopei', 1], ['qiao', 'chenliu', 1], ['qiao', 'shouchun', 1],
  ['chenliu', 'puyang', 1], ['chenliu', 'shanyang', 1],
  ['puyang', 'shanyang', 1], ['puyang', 'ye', 1], ['puyang', 'linzi', 2],
  ['shanyang', 'xiaopei', 1], ['shanyang', 'pengcheng', 1], ['shanyang', 'linzi', 2],
  ['xiaopei', 'pengcheng', 1], ['pengcheng', 'xiapi', 1],
  ['xiapi', 'shouchun', 2], ['xiapi', 'beihai', 2], ['xiapi', 'moling', 2],
  ['linzi', 'beihai', 1], ['linzi', 'nanpi', 2],
  ['ye', 'julu', 1], ['ye', 'shangdang', 1],
  ['julu', 'nanpi', 1], ['julu', 'zhongshan', 1],
  ['nanpi', 'ji', 2], ['zhongshan', 'zhuo', 1], ['zhongshan', 'jinyang', 2],
  ['zhuo', 'ji', 1], ['ji', 'beiping', 1],
  ['jinyang', 'shangdang', 1],
  ['jincheng', 'tianshui', 1], ['jincheng', 'wuwei', 1], ['jincheng', 'anding', 2],
  ['tianshui', 'anding', 1], ['tianshui', 'hanzhong', 2], ['wuwei', 'dunhuang', 3],
  ['wan', 'xiangyang', 1], ['xiangyang', 'jiangling', 1], ['xiangyang', 'jiangxia', 2],
  ['jiangling', 'jiangxia', 1], ['jiangling', 'changsha', 1], ['jiangling', 'jiangzhou', 3],
  ['jiangxia', 'chaisang', 1], ['changsha', 'chaisang', 2], ['changsha', 'nanhai', 3],
  ['shouchun', 'moling', 2], ['shouchun', 'chaisang', 2],
  ['moling', 'wu', 1], ['moling', 'chaisang', 2],
  ['hanzhong', 'chengdu', 2], ['chengdu', 'jiangzhou', 1],
  ['nanhai', 'jiaozhi', 3]
];
/* 勢力歸屬（照演義大致排定，只供參考）：[年, 月, {城: 勢力}]，依序套用到目前的年月 */
XX.OWNERS = [
  [184, 1, { '*': '漢' }],
  [184, 2, { julu: '黃巾', wan: '黃巾', runan: '黃巾', xu: '黃巾' }],
  [184, 6, { xu: '漢', runan: '漢' }],
  [184, 11, { julu: '漢', jincheng: '韓遂' }],
  [185, 1, { wan: '漢', anding: '韓遂' }],
  [189, 9, { luoyang: '董卓', changan: '董卓', chencang: '董卓', hongnong: '董卓' }],
  [190, 1, { nanpi: '袁紹', chenliu: '曹操', wan: '袁術', changsha: '孫堅', beiping: '公孫瓚', xiangyang: '劉表', jiangling: '劉表', jiangxia: '劉表', chengdu: '劉焉', jiangzhou: '劉焉', shangdang: '張楊', beihai: '孔融' }],
  [190, 2, { luoyang: '荒廢' }],
  [191, 1, { hanzhong: '張魯' }],
  [191, 7, { ye: '袁紹', julu: '袁紹', zhongshan: '袁紹' }],
  [192, 1, { changsha: '劉表' }],
  [192, 4, { changan: '李傕', chencang: '李傕', hongnong: '李傕', chenliu: '曹操', puyang: '曹操', shanyang: '曹操', qiao: '曹操' }],
  [193, 3, { shouchun: '袁術', runan: '袁術' }],
  [193, 10, { ji: '公孫瓚', zhuo: '公孫瓚' }],
  [194, 5, { puyang: '呂布', chenliu: '呂布' }],
  [194, 6, { xu: '漢' }],
  [194, 10, { xiapi: '劉備', pengcheng: '劉備', xiaopei: '劉備', chengdu: '劉璋', jiangzhou: '劉璋' }],
  [195, 9, { puyang: '曹操', chenliu: '曹操' }],
  [195, 12, { moling: '孫策', wu: '孫策' }],
  [196, 6, { xiapi: '呂布', pengcheng: '呂布' }],
  [196, 9, { xu: '曹操', luoyang: '曹操', linzi: '袁紹', beihai: '袁紹' }],
  [197, 1, { wan: '張繡', jinyang: '袁紹' }],
  [198, 4, { changan: '漢', chencang: '漢', hongnong: '曹操', xiaopei: '呂布' }],
  [198, 12, { xiapi: '曹操', pengcheng: '曹操', xiaopei: '曹操' }],
  [199, 3, { ji: '袁紹', zhuo: '袁紹', beiping: '袁紹', henei: '曹操', shangdang: '袁紹' }],
  [199, 6, { shouchun: '曹操', runan: '曹操', chaisang: '孫策' }],
  [199, 11, { wan: '曹操', changan: '馬騰', chencang: '馬騰', anding: '馬騰', tianshui: '馬騰' }],
  [200, 4, { moling: '孫權', wu: '孫權', chaisang: '孫權' }],
  [204, 8, { ye: '曹操', julu: '曹操', zhongshan: '曹操' }],
  [205, 1, { nanpi: '曹操', linzi: '曹操', beihai: '曹操' }],
  [206, 3, { jinyang: '曹操', shangdang: '曹操' }],
  [207, 9, { ji: '曹操', zhuo: '曹操', beiping: '曹操' }],
  [208, 9, { xiangyang: '曹操', jiangling: '曹操', wan: '曹操', jiangxia: '劉琦' }],
  [209, 6, { changsha: '劉備', jiangxia: '孫權' }],
  [209, 12, { jiangling: '孫權' }],
  [210, 6, { nanhai: '孫權', jiaozhi: '士燮' }],
  [211, 9, { changan: '曹操', chencang: '曹操', anding: '曹操', hongnong: '曹操' }],
  [211, 12, { jiangling: '劉備' }],
  [213, 9, { tianshui: '曹操', jincheng: '曹操' }],
  [214, 5, { chengdu: '劉備', jiangzhou: '劉備' }],
  [215, 7, { hanzhong: '曹操' }],
  [219, 5, { hanzhong: '劉備' }],
  [219, 12, { jiangling: '孫權', changsha: '孫權' }],
  [220, 10, { '*曹操': '魏', '*劉備': '漢（蜀）', '*孫權': '孫權', wuwei: '魏', dunhuang: '魏', jincheng: '魏' }],
  [221, 4, { '*漢': '魏' }],
  [229, 4, { '*孫權': '吳' }]
];
/* 勢力顏色（地圖色塊） */
XX.OWNER_COLOR = {
  '漢': '#9fb4c7', '黃巾': '#d8b64a', '韓遂': '#a07a52', '董卓': '#7a4a8c', '李傕': '#8c4a6a', '袁紹': '#4f7fbf', '袁術': '#6fa070',
  '曹操': '#3a5fb0', '魏': '#3a5fb0', '孫堅': '#c9503c', '孫策': '#c9503c', '孫權': '#c9503c', '吳': '#c9503c',
  '劉備': '#3f9a5c', '漢（蜀）': '#3f9a5c', '公孫瓚': '#b0b0b0', '劉表': '#4ab0a8', '劉琦': '#4ab0a8', '劉焉': '#b08b4a', '劉璋': '#b08b4a',
  '張魯': '#9a6fb8', '張楊': '#7f8f5a', '孔融': '#a3a37a', '呂布': '#b03a3a', '張繡': '#8a7a6a', '馬騰': '#c07a3a', '士燮': '#6a8a9a', '荒廢': '#4a4f55'
};
