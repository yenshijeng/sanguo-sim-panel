/* 開始畫面（創角之前）：先選 AI 模型、在別的裝置玩過的先輸入同步碼。
   模型推薦也給頂欄的選模型視窗用（LTModelUI recommend）。family＋line 對到平台的「模型名＋線路」；cheap＝比平台預設省點數。 */
window.XX = window.XX || {};
XX.MODEL_REC = [
  { family: 'Gemini 3.8 Flash', line: '曙光', note: '點數低、記帳準，實測多件事與錢不夠都處理正確', cheap: true },
  { family: 'DeepSeek V4 Flash', line: '凌波', note: '最省點數，長時間遊玩首選，無限卡可用', cheap: true },
  { family: 'Claude Opus 5.5', line: '凌波', note: '最聰明，劇情與記帳最穩，點數最高' },
  { family: 'Claude Sonnet 4.5', line: '凌波', note: '平台預設，品質好但點數偏高' }
];
XX.MODEL_DEFAULT = 'Claude Sonnet 4.5';
