import type { Lang } from './types';
import type { SiteNodeStatus } from './sites';

export interface LandingMeta {
  label: string;
  value: string;
  href?: string;
}

export interface LandingCopy {
  title: string;
  description: string;
  kicker: string;
  nameLatin: string;
  nameCjk: string;
  role: string;
  bio: string;
  meta: LandingMeta[];
  ctaNetwork: string;
  ctaUplink: string;
  ctaNode: string;
  portraitAlt: string;
  portraitCaption: string;
  portraitId: string;
  portraitCoords: string;
  networkKicker: string;
  networkTitle: string;
  networkIntro: string;
  mapLabel: string;
  hubLabel: string;
  stats: { nodes: string; live: string; building: string; restricted: string };
  readoutTitle: string;
  selectHint: string;
  registerTitle: string;
  registerNote: string;
  status: Record<SiteNodeStatus, string>;
  systemLine: string;
  footerNote: string;
  skip: string;
}

export const LANDING: Record<Lang, LandingCopy> = {
  en: {
    title: 'Wenxuan Xu — Personal Network',
    description:
      'Wenxuan Xu, graduate student of Chinese history at Peking University. A reduced interface: one portrait, and a map of the wenxuanxu.uk site network.',
    kicker: 'PERSONAL ACADEMIC NETWORK',
    nameLatin: 'Wenxuan Xu',
    nameCjk: '徐文軒',
    role: 'Graduate student of Chinese History · Peking University',
    bio: 'I work on late pre-imperial political and intellectual transformation, early Chinese historiography, and excavated texts. This page is the operator entry to my research network: one person, twenty-one sites.',
    meta: [
      { label: 'AFFILIATION', value: 'Peking University · Department of History' },
      { label: 'FIELD', value: 'Early China · Historiography · Digital Humanities' },
      { label: 'UPLINK', value: 'bunkenjo@gmail.com', href: 'mailto:bunkenjo@gmail.com' },
      { label: 'ORCID', value: '0009-0004-0671-2276', href: 'https://orcid.org/0009-0004-0671-2276' },
    ],
    ctaNetwork: 'Access the network',
    ctaUplink: 'Open uplink',
    ctaNode: 'Enter node',
    portraitAlt: 'Wenxuan Xu reading at Sardis, August 2026.',
    portraitCaption: 'READING AT SARDIS',
    portraitId: 'FIG. 01 / 2026.08',
    portraitCoords: '38.48°N 28.04°E',
    networkKicker: 'SYSTEM // SITE NETWORK',
    networkTitle: 'The Network',
    networkIntro:
      'Twenty-one independent sites, one operator. Live tools, research databases, and private infrastructure orbit the same core; select a node to inspect its signal.',
    mapLabel: 'Interactive map of the wenxuanxu.uk site network',
    hubLabel: 'WX // CORE',
    stats: { nodes: 'NODES', live: 'ONLINE', building: 'IN BUILD', restricted: 'RESTRICTED' },
    readoutTitle: 'NODE TELEMETRY',
    selectHint: 'HOVER OR FOCUS A NODE',
    registerTitle: 'Node Register',
    registerNote: '21 NODES · INDEXED BY FUNCTION',
    status: { live: 'ONLINE', building: 'IN BUILD', restricted: 'RESTRICTED' },
    systemLine: 'CORE ONLINE · ARCHIVE STANDBY',
    footerNote: 'PERSONAL NETWORK — 21 NODES',
    skip: 'Skip to site network',
  },
  zh: {
    title: '徐文軒 — 個人網絡',
    description:
      '徐文軒，北京大學中國史碩士研究生。精簡介面：人物形象與 wenxuanxu.uk 站群導航。',
    kicker: '個人學術網絡',
    nameLatin: 'Wenxuan Xu',
    nameCjk: '徐文軒',
    role: '北京大學中國史碩士研究生 · 早期中國史',
    bio: '研究聚焦前帝制時代晚期的政治與觀念轉型、早期中國史學史及出土文獻。此頁為研究網絡的站長入口：一人，二十一站。',
    meta: [
      { label: '所屬', value: '北京大學 · 歷史學系' },
      { label: '領域', value: '早期中國史 · 史學史 · 數位人文' },
      { label: '通訊', value: 'bunkenjo@gmail.com', href: 'mailto:bunkenjo@gmail.com' },
      { label: 'ORCID', value: '0009-0004-0671-2276', href: 'https://orcid.org/0009-0004-0671-2276' },
    ],
    ctaNetwork: '進入站群網絡',
    ctaUplink: '開啟通訊',
    ctaNode: '進入節點',
    portraitAlt: '徐文軒於薩第斯閱讀，2026 年 8 月。',
    portraitCaption: '薩第斯 · 閱讀',
    portraitId: 'FIG. 01 / 2026.08',
    portraitCoords: '38.48°N 28.04°E',
    networkKicker: 'SYSTEM // 站群網絡',
    networkTitle: '站群網絡',
    networkIntro:
      '二十一個獨立站點，一位站長。工具、研究資料庫與私人基礎設施環繞同一核心運行；選擇節點，讀取訊號。',
    mapLabel: 'wenxuanxu.uk 站群互動地圖',
    hubLabel: 'WX // 核心',
    stats: { nodes: '節點', live: '運行', building: '建設', restricted: '受限' },
    readoutTitle: '節點遙測',
    selectHint: '懸停或聚焦節點',
    registerTitle: '節點名冊',
    registerNote: '21 節點 · 按職能編列',
    status: { live: '運行中', building: '建設中', restricted: '受限' },
    systemLine: '核心運行 · 檔案待機',
    footerNote: '個人網絡 — 二十一節點',
    skip: '跳至站群導航',
  },
  ja: {
    title: '徐文軒 — 個人ネットワーク',
    description:
      '北京大学中国史専攻の大学院生、徐文軒。人物像と wenxuanxu.uk サイトネットワークのための簡素な画面。',
    kicker: '個人学術ネットワーク',
    nameLatin: 'Wenxuan Xu',
    nameCjk: '徐文軒',
    role: '北京大学 中国史専攻 修士課程 · 初期中国史',
    bio: '前帝制時代末期の政治と観念の転換、初期中国の史学史、出土文献を研究しています。このページは研究ネットワークの入口です。一人、二十一のサイト。',
    meta: [
      { label: '所属', value: '北京大学 · 歴史学系' },
      { label: '分野', value: '初期中国史 · 史学史 · デジタル人文' },
      { label: '連絡', value: 'bunkenjo@gmail.com', href: 'mailto:bunkenjo@gmail.com' },
      { label: 'ORCID', value: '0009-0004-0671-2276', href: 'https://orcid.org/0009-0004-0671-2276' },
    ],
    ctaNetwork: 'ネットワークへ',
    ctaUplink: '連絡を開く',
    ctaNode: 'ノードへ',
    portraitAlt: 'サルディスで読書する徐文軒、2026 年 8 月。',
    portraitCaption: 'サルディスにて読書',
    portraitId: 'FIG. 01 / 2026.08',
    portraitCoords: '38.48°N 28.04°E',
    networkKicker: 'SYSTEM // サイトネットワーク',
    networkTitle: 'サイトネットワーク',
    networkIntro:
      '二十一の独立したサイト、一人の運営者。道具、研究データベース、私的な基盤が同じ核心を巡ります。ノードを選び、信号を読む。',
    mapLabel: 'wenxuanxu.uk サイトネットワークの地図',
    hubLabel: 'WX // コア',
    stats: { nodes: 'ノード', live: '稼働', building: '建設', restricted: '限定' },
    readoutTitle: 'ノード・テレメトリ',
    selectHint: 'ノードにホバーまたはフォーカス',
    registerTitle: 'ノード登録簿',
    registerNote: '二十一ノード · 機能順',
    status: { live: '稼働中', building: '建設中', restricted: '限定公開' },
    systemLine: 'コア稼働 · アーカイブ待機',
    footerNote: '個人ネットワーク — 二十一ノード',
    skip: 'サイトネットワークへ',
  },
};
