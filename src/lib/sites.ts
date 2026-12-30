import type { Lang } from './types';

export type SiteNodeStatus = 'live' | 'building' | 'restricted';

export interface SiteNode {
  id: string;
  domain: string;
  url: string;
  status: SiteNodeStatus;
  /** Language-neutral console readout: counts and machinery, kept in mono. */
  spec: string;
  names: Record<Lang, string>;
  blurbs: Record<Lang, string>;
}

export const SITE_NODES: SiteNode[] = [
  {
    id: 'tools',
    domain: 'tools.wenxuanxu.uk',
    url: 'https://tools.wenxuanxu.uk/',
    status: 'live',
    spec: '14 TOOLS · REACT',
    names: { en: 'Yojigen Poketto', zh: '萬能口袋', ja: '四次元ポケット' },
    blurbs: {
      en: 'Fourteen tools for Chinese conversion, name indexes, historical gazetteers, and chronologies.',
      zh: '中文轉換、人物索引、歷史地名、年表系統等十四件工具。',
      ja: '中国語変換・人物索引・歴史地名・年表など十四の道具を一か所に。',
    },
  },
  {
    id: 'character',
    domain: 'character.wenxuanxu.uk',
    url: 'https://character.wenxuanxu.uk/',
    status: 'live',
    spec: '102,999 GLYPHS · CANVAS',
    names: { en: 'Character', zh: '漢字資料庫', ja: '漢字データベース' },
    blurbs: {
      en: 'The full CJK repertoire of Unicode 18.0, with IDS decomposition, 說文 glosses, and a glyph workshop.',
      zh: 'Unicode 18.0 全 102,999 字，IDS 拆解、說文訓詁與造字工坊。',
      ja: 'Unicode 18.0 の全 102,999 字。IDS 分解と説文、字形の工房。',
    },
  },
  {
    id: 'gis',
    domain: 'gis.wenxuanxu.uk',
    url: 'https://gis.wenxuanxu.uk/',
    status: 'live',
    spec: '57 PLATES · MAPLIBRE',
    names: { en: 'GIS', zh: '歷史地理工作台', ja: '歴史地理ワークベンチ' },
    blurbs: {
      en: 'Fifty-seven calibrated atlas plates, 4,495 gazetteer entries, and exportable map projects.',
      zh: '譚其驤圖集五十七幅校正底圖、4,495 條地名與可匯出的地圖專案。',
      ja: '校正済みの地図五七図、四、四九五件の地名、書き出せる地図案件。',
    },
  },
  {
    id: 'library',
    domain: 'library.wenxuanxu.uk',
    url: 'https://library.wenxuanxu.uk/',
    status: 'live',
    spec: '876 RECORDS · 36 SHELVES',
    names: { en: 'Library', zh: '可引用的書目', ja: '引用できる書誌' },
    blurbs: {
      en: '876 books in 36 categories, each recorded with citation-ready detail.',
      zh: '876 筆圖書、36 個分類，每筆皆具可引用的著錄細節。',
      ja: '876 冊を 36 分類に。どの一冊も引用できる書誌情報つき。',
    },
  },
  {
    id: 'museion',
    domain: 'museion.wenxuanxu.uk',
    url: 'https://museion.wenxuanxu.uk/',
    status: 'live',
    spec: '876 BOOKS · 6×6',
    names: { en: 'Museion', zh: '數位書房', ja: 'デジタル書斎' },
    blurbs: {
      en: 'The home library as a 6×6 book wall, with five small residents looking on.',
      zh: '以 6×6 書牆陳列家中藏書，另有五隻小住客相伴。',
      ja: '6×6 の書棚に自宅の蔵書を並べ、五匹の住人が見守る。',
    },
  },
  {
    id: 'notes',
    domain: 'notes.wenxuanxu.uk',
    url: 'https://notes.wenxuanxu.uk/',
    status: 'live',
    spec: 'NOTES · MARGINALIA',
    names: { en: 'Notes', zh: '札記與旁注', ja: 'ノートと傍注' },
    blurbs: {
      en: 'Reading notes and marginalia on the library catalogue, with safe Markdown and deep links.',
      zh: '閱讀札記與書目旁注，安全渲染的 Markdown 與深層連結。',
      ja: '読書ノートと書誌への傍注。安全な Markdown と深いリンク。',
    },
  },
  {
    id: 'news',
    domain: 'news.wenxuanxu.uk',
    url: 'https://news.wenxuanxu.uk/',
    status: 'live',
    spec: '54 FEEDS · DAILY',
    names: { en: 'Academic News', zh: '學術新聞摘要', ja: '学術ニュース' },
    blurbs: {
      en: 'Fifty-four sources across early China, classical studies, and Assyriology, digested every day.',
      zh: '早期中國、古典學、亞述學共 54 個來源，每日自動整理摘要。',
      ja: '初期中国・古典学・アッシリア学の五四來源を毎日摘要。',
    },
  },
  {
    id: 'archive',
    domain: 'archive.wenxuanxu.uk',
    url: 'https://archive.wenxuanxu.uk/',
    status: 'live',
    spec: 'IA · ASTRO 7',
    names: { en: 'Archive', zh: '檔案目錄', ja: 'アーカイブ' },
    blurbs: {
      en: 'A catalogue of Internet Archive downloads, arranged by research workflow.',
      zh: 'Internet Archive 檔案目錄，依研究流程分類下載。',
      ja: 'Internet Archive の目録。研究の流れに沿って分類。',
    },
  },
  {
    id: 'languages',
    domain: 'languages.wenxuanxu.uk',
    url: 'https://languages.wenxuanxu.uk/',
    status: 'live',
    spec: '3 LANGUAGES · 70,243 LEMMATA',
    names: { en: 'Bayt al-Hikmah', zh: '智慧宮', ja: '知恵の家' },
    blurbs: {
      en: 'Bayt al-Hikmah: Greek, Latin, and Akkadian dictionaries, texts, grammars, and drills.',
      zh: '智慧宮：古希臘語、拉丁語、阿卡德語的詞典、文本、語法與練習。',
      ja: '知恵の家。ギリシア語・ラテン語・アッカド語の辞書・読本・文法。',
    },
  },
  {
    id: 'links',
    domain: 'links.wenxuanxu.uk',
    url: 'https://links.wenxuanxu.uk/',
    status: 'live',
    spec: '36 LINKS · PWA',
    names: { en: 'Dokodemo Doa', zh: '處處門', ja: 'どこでもドア' },
    blurbs: {
      en: 'Dokodemo Doa: thirty-six links in six categories, a personal doorway to the web.',
      zh: '處處門：三十六個連結、六類用途的個人門戶。',
      ja: 'どこでもドア。六分類・三六のリンクを集めた私の入口。',
    },
  },
  {
    id: 'weather',
    domain: 'weather.wenxuanxu.uk',
    url: 'https://weather.wenxuanxu.uk/',
    status: 'live',
    spec: '4 SOURCES · 16 DAYS',
    names: { en: 'Weather', zh: '多源天氣', ja: '天気予報' },
    blurbs: {
      en: 'Four forecasting agencies fused into one clearer view, sixteen days ahead.',
      zh: '四家預報機構加權合成的一個更清晰視圖，展望十六日。',
      ja: '四機関の予報を合成した、一六日先までのより明瞭な眺め。',
    },
  },
  {
    id: 'academic',
    domain: 'academic.wenxuanxu.uk',
    url: 'https://academic.wenxuanxu.uk/',
    status: 'live',
    spec: 'CV · STATEMENT',
    names: { en: 'Academic', zh: '學術主頁', ja: '学術ホーム' },
    blurbs: {
      en: 'The bilingual academic homepage: biography, curriculum vitae, and statement.',
      zh: '中英雙語學術主頁：個人簡介、履歷與學術聲明。',
      ja: '中英二言語の学術ホーム。経歴・履歴・声明。',
    },
  },
  {
    id: 'blog',
    domain: 'blog.wenxuanxu.uk',
    url: 'https://blog.wenxuanxu.uk/',
    status: 'live',
    spec: '2 ESSAYS · PERL',
    names: { en: 'BnKnBlog', zh: '文章部落格', ja: '記事ブログ' },
    blurbs: {
      en: 'Long-form essays in Traditional Chinese, statically generated by Perl.',
      zh: '以 Perl 靜態生成的繁體長文博客，附全文 RSS 與搜尋。',
      ja: 'Perl で静的に生成する繁体字の長文ブログ。',
    },
  },
  {
    id: 'board',
    domain: 'board.wenxuanxu.uk',
    url: 'https://board.wenxuanxu.uk/',
    status: 'building',
    spec: '3 BOARDS · RSS/3H',
    names: { en: 'Board', zh: '一人之報', ja: '一人之報' },
    blurbs: {
      en: 'A one-man newsroom: three boards, RSS refreshed every three hours.',
      zh: '一人之報：三個版面，RSS 每三小時自動刷新。',
      ja: '一人の報道室。三つの面を三時間ごとの RSS で。',
    },
  },
  {
    id: 'planets',
    domain: 'planets.wenxuanxu.uk',
    url: 'https://planets.wenxuanxu.uk/',
    status: 'building',
    spec: 'REPORTS · TERRAIN',
    names: { en: 'Planets', zh: '行星誌', ja: '惑星誌' },
    blurbs: {
      en: 'Field reports and itineraries pinned to terrain maps, gallery-first.',
      zh: '遊記與行程釘在地形圖上的行星誌，先看畫廊。',
      ja: '紀行と行程を地形図に留めた、ギャラリー仕立ての旅の誌。',
    },
  },
  {
    id: 'leaves',
    domain: 'leaves.wenxuanxu.uk',
    url: 'https://leaves.wenxuanxu.uk/',
    status: 'building',
    spec: 'LEAVES · GRAPH',
    names: { en: 'Leaves', zh: '百葉集', ja: '百葉集' },
    blurbs: {
      en: 'Untitled leaves of thought, strung together in a force-directed graph.',
      zh: '無題的零散葉片，以力導向圖譜彼此連線。',
      ja: '無題の葉を力学グラフで繋いでゆく。',
    },
  },
  {
    id: 'sandbox',
    domain: 'sandbox.wenxuanxu.uk',
    url: 'https://sandbox.wenxuanxu.uk/',
    status: 'restricted',
    spec: '259 JOURNEYS · DEM',
    names: { en: 'Sandbox', zh: '研究試驗場', ja: '研究サンドボックス' },
    blurbs: {
      en: 'The private proving ground: 259 journeys, 30 inferred trunk roads, terrain-tested.',
      zh: '私人研究試驗場：259 條旅程、30 條依地形推擬的幹線。',
      ja: '私設の実験場。二五九の旅程と三〇の幹線を地形に照らす。',
    },
  },
  {
    id: 'chronicle',
    domain: 'chronicle.wenxuanxu.uk',
    url: 'https://chronicle.wenxuanxu.uk/',
    status: 'restricted',
    spec: 'TG · D1/R2',
    names: { en: 'Chronicle', zh: '實錄', ja: '実録' },
    blurbs: {
      en: 'A daily chronicle delivered by Telegram, transcribed, and kept for the long run.',
      zh: '自 Telegram 投遞、每日生成實錄與週報的私人編年。',
      ja: 'Telegram から届き、日々実録として綴られる私記。',
    },
  },
  {
    id: 'control',
    domain: 'control.wenxuanxu.uk',
    url: 'https://control.wenxuanxu.uk/',
    status: 'restricted',
    spec: '12 REPOS · ACCESS',
    names: { en: 'Control', zh: '管理平台', ja: '管理コンソール' },
    blurbs: {
      en: 'The console behind Access, governing twelve repositories in one place.',
      zh: 'Access 之後的私人管理平台，一處統管十二個站庫。',
      ja: 'Access の内側で一二の倉庫を統べる管理盤。',
    },
  },
  {
    id: 'meta',
    domain: 'meta.wenxuanxu.uk',
    url: 'https://meta.wenxuanxu.uk/',
    status: 'building',
    spec: 'BASELINES · WEEKLY',
    names: { en: 'Meta', zh: '站群誌', ja: '站群誌' },
    blurbs: {
      en: "The network's own logbook: baselines, updates, and weekly reports.",
      zh: '站群誌：各站基線、更新日誌與每週週報。',
      ja: '站群の記録簿。基線・更新日誌・週報。',
    },
  },
  {
    id: 'stock',
    domain: 'stock.wenxuanxu.uk',
    url: 'https://stock.wenxuanxu.uk/',
    status: 'live',
    spec: '8 FOCUS · ARGUS',
    names: { en: 'Wenxuan Xu Stock', zh: '美股觀察', ja: '米国株観測' },
    blurbs: {
      en: 'Eight focus stocks and US market trends, studied through ARGUS data and historical evidence.',
      zh: '聚焦八檔股票，追蹤美股走勢，以 ARGUS 資料與歷史證據研究未來情境。',
      ja: '八つの注目銘柄と米国株の動きを、ARGUS のデータと歴史的証拠で読む。',
    },
  },
];
