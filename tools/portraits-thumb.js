/* 把挑好的原圖（art/portraits）縮成面板用的頭像（img/npc）：半身 640、臉部特寫 128。
   用法：node tools/portraits-thumb.js sharp套件路徑 [名字…]；數字是臉部裁切框 [左, 上, 邊長]，以 1024 原圖的千分比計 */
var fs = require('fs'), sharp = require(process.argv[2]), only = process.argv.slice(3);
var L = {
  hejin: [244, 46, 551], zhangrang: [250, 40, 551], yuanshao: [249, 31, 538], yuanshu: [262, 31, 551], zhujun: [256, 51, 551],
  dongzhuo: [282, 38, 513], wangyun: [256, 51, 551], lvbu: [256, 21, 538], gongsunzan: [269, 97, 474], xushao: [236, 46, 551],
  xunyu: [282, 36, 513], huatuo: [287, 82, 487], jiaxu: [251, 77, 513], dianwei: [282, 38, 474], xuchu: [269, 36, 500],
  xiahoudun: [244, 38, 564], mayuanyi: [244, 82, 551], zhangliang: [295, 56, 526], zhangbao: [256, 51, 551], liuyan: [269, 51, 538],
  guojia: [295, 31, 462], sunce: [269, 26, 513], sunce_child: [256, 64, 513], zhaoyun: [269, 38, 513], zhouyu: [256, 26, 500],
  zhouyu_child: [244, 56, 500], zhugeliang: [282, 56, 500], zhugeliang_child: [282, 90, 474],
  guojia_child: [276, 64, 487], zhaoyun_child: [277, 36, 474],
  sunce_teen: [263, 36, 500], zhouyu_teen: [258, 31, 474], zhugeliang_teen: [282, 26, 451], diaochan_teen: [280, 38, 440],
  yangbiao: [260, 90, 480], liubiao: [285, 75, 470], taoqian: [265, 100, 480], liuyu: [285, 95, 470], mateng: [265, 80, 480], chengong: [285, 70, 470],
  caiyong: [240, 90, 470], lijue: [260, 75, 480], chengpu: [245, 65, 480], zhangliao_teen: [265, 60, 480], zhangliao: [280, 85, 470], sunquan_child: [265, 95, 470],
  sunquan_teen: [265, 75, 470], sunquan: [265, 80, 480], liuxie_child: [265, 95, 470], liuxie_teen: [265, 85, 470], liuxie: [265, 85, 470],
  hansui: [270, 90, 460], zhangxiu: [310, 90, 400], liuzhang: [290, 140, 430], huanggai: [290, 90, 450], lusu_child: [280, 110, 450], lusu_teen: [290, 80, 440],
  lusu: [280, 110, 450], taishici: [310, 70, 400], ganning: [290, 60, 440], yanliang: [280, 70, 440], wenchou: [280, 90, 440], gaoshun: [290, 80, 440],
  huaxiong: [310, 70, 400],
  tianfeng: [270, 100, 460], jushou: [270, 100, 460], chendeng_teen: [290, 60, 440], chendeng: [270, 90, 460], mizhu: [290, 110, 440], daqiao_child: [290, 110, 430],
  daqiao_teen: [280, 80, 440], daqiao: [290, 70, 440], xiaoqiao_child: [280, 70, 440], xiaoqiao_teen: [280, 50, 440], xiaoqiao: [280, 60, 440],
  xiahouyuan: [310, 125, 450], caoren_teen: [300, 40, 420], caoren: [290, 115, 450], xunyou: [280, 135, 450], chengyu: [290, 125, 450], xuhuang: [295, 120, 450], zhanghe: [290, 130, 450],
  pangtong_child: [290, 160, 430], pangtong_teen: [285, 110, 440], pangtong: [285, 90, 450], xushu: [280, 90, 450], huangzhong: [280, 50, 460], weiyan: [300, 60, 440],
  zhanglu: [275, 110, 470], kongrong: [275, 120, 470],
  dingyuan: [290, 75, 450], liru: [270, 140, 450], guosi: [250, 100, 450], zhangmiao: [290, 120, 450], baoxin: [265, 80, 450], hanfu: [295, 85, 440],
  sunqian: [280, 130, 460], jianyong: [290, 60, 450], mifang: [290, 60, 450], ganfuren: [270, 50, 440], mifuren: [270, 60, 440],
  handang: [250, 60, 450], zumao: [310, 100, 440], zhuzhi: [270, 110, 450], zhangzhao: [290, 140, 450], zhanghong: [270, 150, 450], wufuren: [290, 40, 440],
  caohong: [230, 60, 460], yujin: [290, 100, 440], yuejin: [290, 100, 440], lidian: [280, 120, 450],
  shenpei: [250, 110, 450], fengji: [290, 110, 450], guotu: [260, 120, 450], xuyou: [290, 110, 450], chunyuqiong: [250, 60, 450], quyi: [300, 100, 440]
};
(async function () {
  for (var k in L) {
    if (only.length && only.indexOf(k) < 0) continue;
    var src = 'art/portraits/' + k + '_01.png', c = L[k].map(function (v) { return Math.round(v * 1.024); });
    if (!fs.existsSync(src)) { console.log('缺原圖 ' + src); continue; }
    await sharp(src).resize(640, 640).webp({ quality: 82 }).toFile('img/npc/' + k + '.webp');
    await sharp(src).extract({ left: c[0], top: c[1], width: c[2], height: c[2] }).resize(128, 128).webp({ quality: 84 }).toFile('img/npc/' + k + '_f.webp');
  }
})();
