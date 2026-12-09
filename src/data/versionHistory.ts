export interface VersionRelease {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION = 'v1.2.0';

export const VERSION_HISTORY: VersionRelease[] = [
  {
    version: 'v1.2.0',
    date: '2026-12-09',
    title: '版本紀錄與製作署名',
    highlights: [
      '新增版本更新紀錄面板與作者署名（Built by Wilson from CMC）',
      '最佳化小螢幕 iPhone 分段按鈕與手寫工具列排版',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-09',
    title: '自然日語語音與標準筆順寫字教學',
    highlights: [
      '全面升級為 270 段自然日語神經語音（標準／慢速假名與全部單字），告別生硬機械音',
      '新增 KanjiVG 標準筆順寫字教學：支援「跟筆教學」、「看筆順動畫（含慢速與單筆拆解）」與「自由默寫」',
      '將小遊戲手寫本升級為完整「寫字教室」，支援快速切換全部假名',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-09',
    title: '春假名 HaruKana 首次發布',
    highlights: [
      '專為繁體中文母語者打造：46 個清音與 25 個濁音／半濁音，附漢字由來紅印章與發音小撇步',
      '推出四大功能：引導式學習旅程、互動五十音圖鑑、趣味練習小遊戲、春櫻花園進度追蹤',
      '支援 iOS Safari 全螢幕 PWA 加入主畫面與本機自動儲存學習紀錄',
    ],
  },
];
