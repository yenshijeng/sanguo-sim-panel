/* 創角「背景」：字與綽號、籍貫、家世、志向、生平、傳家物（快速與進階創角共用）
   家世效果：fame 名望、virtue 德望、money 起始錢倍數、pot 天賦上限加成（每項，最高 100）。 */
window.XX = window.XX || {};
XX.AIMS = ['報效漢室', '為家人報仇', '封侯拜將', '守護鄉里', '富甲一方', '遊歷天下', '求學問道'];
XX.CLANS = [
  { id: 'ping', name: '尋常人家', desc: '不富不貴，鄉里有幾門親戚。', fame: 0, virtue: 0, money: 1, pot: 0 },
  { id: 'hao', name: '地方豪族', desc: '宗族繁盛、有田有部曲，鄉里都賣你家面子；鄰近豪強把你家當對手。', fame: 5, virtue: 0, money: 1.5, pot: 0 },
  { id: 'luo', name: '沒落世家', desc: '祖上做過官，門生故吏還認這個姓氏，家產卻所剩無幾。', fame: 3, virtue: 0, money: 0.7, pot: 0 },
  { id: 'pin', name: '寒微貧戶', desc: '吃過苦，鄉里的窮人信得過你；有錢人瞧不起你。', fame: 0, virtue: 3, money: 0.5, pot: 0 },
  { id: 'gu', name: '孤兒', desc: '無父無母，靠自己長大；沒人可依靠，也沒人管得了你。', fame: 0, virtue: 0, money: 0.5, pot: 3 }
];
XX.HEIR_CATS = ['雜物', '兵器', '書籍', '坐騎'];
/* 傳家物不能是天下唯一之物或御賜之物（天下唯一的名單在 engine 的 WUNIQ） */
XX.HEIR_BAN = /(御賜|天子|皇帝|傳國|國璽|印綬|虎符|詔書)/;
