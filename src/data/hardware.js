// 保有ハードウェア・プリセット仕様（BARWING 可変式ダンベル24kg×2 / 4WD 連結バーベル20kg固定 / Readaeerチューブ / アイリスプラザベンチ / Wolfyok 7in1懸垂スタンド）

// BARWING 可変式ダンベル（片手あたり全15段階ステップ / kg）
export const DUMBBELL_STEPS = [
  2.5, 3.5, 5, 6, 7, 8, 9.5, 10.5, 11.5, 13.5, 16, 18.5, 20.5, 23, 24
];

// ダブルプログレッション進行ルール（各種目詳細に表示）
export const PROGRESSION_RULE_TEXT =
  '回数レンジの上限を全セット達成できたら、次回は重量を1ステップ上げる';

// BARWING 15段階ダイヤル式ダンベルの段階別メタデータ
export const DUMBBELL_PRESETS = [
  { step: 1, kg: 2.5, weight: '2.5kg', label: '2.5kg', bothHands: '両手 5.0kg', usage: 'ウォームアップ・リハビリ', color: 'from-sky-500 to-cyan-500' },
  { step: 2, kg: 3.5, weight: '3.5kg', label: '3.5kg', bothHands: '両手 7.0kg', usage: '軽負荷アイソレーション', color: 'from-sky-500 to-cyan-500' },
  { step: 3, kg: 5, weight: '5kg', label: '5kg', bothHands: '両手 10.0kg', usage: 'リア・肩の丁寧な追い込み', color: 'from-cyan-500 to-teal-500' },
  { step: 4, kg: 6, weight: '6kg', label: '6kg', bothHands: '両手 12.0kg', usage: 'サイドレイズ初期値', color: 'from-cyan-500 to-teal-500' },
  { step: 5, kg: 7, weight: '7kg', label: '7kg', bothHands: '両手 14.0kg', usage: 'サイドレイズ中級・二頭', color: 'from-teal-500 to-emerald-500' },
  { step: 6, kg: 8, weight: '8kg', label: '8kg', bothHands: '両手 16.0kg', usage: 'インクラインカール初期値', color: 'from-emerald-500 to-green-500' },
  { step: 7, kg: 9.5, weight: '9.5kg', label: '9.5kg', bothHands: '両手 19.0kg', usage: 'ライイングエクステンション初期値', color: 'from-emerald-500 to-green-500' },
  { step: 8, kg: 10.5, weight: '10.5kg', label: '10.5kg', bothHands: '両手 21.0kg', usage: 'ショルダープレス・フライ初期値', color: 'from-amber-500 to-orange-500' },
  { step: 9, kg: 11.5, weight: '11.5kg', label: '11.5kg', bothHands: '両手 23.0kg', usage: 'インクラインプレス初期値', color: 'from-amber-500 to-orange-500' },
  { step: 10, kg: 13.5, weight: '13.5kg', label: '13.5kg', bothHands: '両手 27.0kg', usage: '中強度プレス・ローイング', color: 'from-orange-500 to-red-500' },
  { step: 11, kg: 16, weight: '16kg', label: '16kg', bothHands: '両手 32.0kg', usage: 'ダンベルベンチプレス初期値', color: 'from-orange-500 to-red-500' },
  { step: 12, kg: 18.5, weight: '18.5kg', label: '18.5kg', bothHands: '両手 37.0kg', usage: 'ベンチプレス目標・高負荷プレス', color: 'from-rose-500 to-pink-600' },
  { step: 13, kg: 20.5, weight: '20.5kg', label: '20.5kg', bothHands: '両手 41.0kg', usage: 'ワンハンドロー初期値', color: 'from-rose-500 to-pink-600' },
  { step: 14, kg: 23, weight: '23kg', label: '23kg', bothHands: '両手 46.0kg', usage: 'ダンベルRDL初期値', color: 'from-rose-600 via-red-600 to-purple-600' },
  { step: 15, kg: 24, weight: '24kg', label: '24kg (MAX)', bothHands: '両手 48.0kg', usage: '最大負荷（RDL・ワンハンドロー）', color: 'from-rose-600 via-red-600 to-purple-600' }
];

export const TUBE_PRESETS = [
  {
    id: 'yellow',
    emoji: '🟡',
    name: '黄',
    lbs: '10 LBS',
    kg: '4.6 kg',
    usage: '肩リア・ステップ間の微調整',
    badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50',
    dotClass: 'bg-yellow-400'
  },
  {
    id: 'red',
    emoji: '🔴',
    name: '赤',
    lbs: '20 LBS',
    kg: '9.0 kg',
    usage: 'フェイスプル・サイドレイズ・パロフプレス',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-400/50',
    dotClass: 'bg-red-500'
  },
  {
    id: 'blue',
    emoji: '🔵',
    name: '青',
    lbs: '30 LBS',
    kg: '13.6 kg',
    usage: 'チェストフライ・パロフプレス高負荷',
    badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-400/50',
    dotClass: 'bg-blue-500'
  },
  {
    id: 'green',
    emoji: '🟢',
    name: '緑',
    lbs: '40 LBS',
    kg: '18.2 kg',
    usage: 'プッシュダウン・ローイング',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
    dotClass: 'bg-emerald-500'
  },
  {
    id: 'black',
    emoji: '⚫',
    name: '黒',
    lbs: '50 LBS',
    kg: '22.8 kg',
    usage: '懸垂アシスト・高強度2本連結可',
    badgeClass: 'bg-zinc-700/60 text-zinc-100 border-zinc-400/60',
    dotClass: 'bg-zinc-900 ring-2 ring-zinc-300'
  }
];

// チューブ2本重ね（連結・束ね持ち）ハイパワー組み合わせ
export const COMBINED_TUBE_PRESETS = [
  {
    name: '黒 + 緑',
    emoji: '⚫+🟢',
    lbs: '90 LBS',
    kg: '約41.0 kg',
    usage: '超高強度プッシュダウン / アシスト懸垂 / パワーローイング'
  },
  {
    name: '黒 + 青',
    emoji: '⚫+🔵',
    lbs: '80 LBS',
    kg: '約36.4 kg',
    usage: '高強度プッシュダウン / アシスト懸垂'
  },
  {
    name: '緑 + 青',
    emoji: '🟢+🔵',
    lbs: '70 LBS',
    kg: '約31.8 kg',
    usage: 'ヘビーチェストフライ / アームカール'
  },
  {
    name: '青 + 赤',
    emoji: '🔵+🔴',
    lbs: '50 LBS',
    kg: '約22.6 kg',
    usage: '中高強度フライ / 上部フェイスプル'
  },
  {
    name: '赤 + 黄',
    emoji: '🔴+🟡',
    lbs: '30 LBS',
    kg: '約13.6 kg',
    usage: 'サイドレイズ / リアレイズ'
  }
];

export const BENCH_ANGLES = [
  {
    angle: 0,
    name: 'フラット（0°）',
    usage: 'ベンチプレス、フライ、ライイングエクステンション'
  },
  {
    angle: 38,
    name: 'インクライン低（30°〜45°）',
    usage: 'インクラインプレス、インクラインカール'
  },
  {
    angle: 78,
    name: '直角寄り（75°〜80°）',
    usage: 'ダンベルショルダープレス'
  }
];

export const HARDWARE_GALLERY = [
  {
    id: 'barwing_dumbbell',
    title: 'BARWING 可変式ダンベル（2.5〜24kg × 2）',
    sub: '片手で瞬時に切替できる15段階ダイヤル式メイン機材（2.5〜24kg）',
    image: './assets/gear_barwing_dumbbell.png'
  },
  {
    id: 'barbell',
    title: '4WD 連結バーベル（総重量20.0kg固定）',
    sub: '旧4WDダンベルを連結バーで固定運用（ヒップスラスト専任＆サブ種目）',
    image: './assets/gear_dumbbell.jpg'
  },
  {
    id: 'tubes',
    title: 'Readaeer レジスタンスチューブ 5段階（2本重ね対応）',
    sub: '黄(4.6kg)〜黒(22.8kg) / ステップ間の微調整・2本連結で最大41kg超',
    image: './assets/gear_tubes.jpg'
  },
  {
    id: 'bench',
    title: 'アイリスプラザ インクラインベンチ台',
    sub: 'フラット(0°) / インクライン(30°〜60°) / 直角寄り(75°〜80°)',
    image: './assets/gear_bench.jpg'
  },
  {
    id: 'tower',
    title: 'Wolfyok fitness 7in1 懸垂スタンド',
    sub: '上部チンニングバー(足掛けチューブアシスト対応) / 中段ディップスバー / チューブ固定支柱',
    image: './assets/gear_tower.jpg'
  }
];

// 部位集中特化コース（可変式ダンベル24kg導入・厳選プリセット）
export const SPECIALIZED_COURSES = [
  {
    id: 'chest_focus',
    title: '胸集中フォーカス',
    subtitle: 'DBプレス16kg主軸・上部・フライ・自重仕上げ',
    badge: '4種目',
    color: 'from-rose-600/20 to-pink-600/20 border-rose-500/50 text-rose-300',
    exerciseIds: [
      'db_bench_press',
      'incline_db_press',
      'db_chest_fly',
      'pushups_finisher'
    ]
  },
  {
    id: 'back_focus',
    title: '背中・引く力強化',
    subtitle: 'ワンハンドロー20.5kg主軸＆懸垂ビルド',
    badge: '4種目',
    color: 'from-sky-600/20 to-cyan-600/20 border-sky-500/50 text-sky-300',
    exerciseIds: [
      'one_hand_db_row',
      'pullup_wide',
      'inverted_row_or_chest_supported',
      'chinup_close'
    ]
  },
  {
    id: 'shoulder_focus',
    title: '肩集中フォーカス',
    subtitle: '三角筋前・中・後をDB＆チューブで全方位攻略',
    badge: '3種目',
    color: 'from-amber-600/20 to-orange-600/20 border-amber-500/50 text-amber-300',
    exerciseIds: [
      'incline_shoulder_press',
      'db_side_raise',
      'incline_rear_delt_or_high_facepull'
    ]
  },
  {
    id: 'arms_focus',
    title: '腕集中パンプ',
    subtitle: '二頭8kgストレッチ＆三頭9.5kg本命ライイング',
    badge: '4種目',
    color: 'from-violet-600/20 to-purple-600/20 border-violet-500/50 text-violet-300',
    exerciseIds: [
      'incline_db_curl',
      'db_lying_triceps_ext',
      'db_hammer_curl',
      'tube_pushdown'
    ]
  },
  {
    id: 'core_lower_focus',
    title: '下半身＆体幹コア',
    subtitle: 'DB-RDL合計46kg・BBヒップスラスト・パロフプレス',
    badge: '3種目',
    color: 'from-indigo-600/20 to-blue-600/20 border-indigo-500/50 text-indigo-300',
    exerciseIds: [
      'db_rdl',
      'barbell_hip_thrust',
      'tube_pallof_press'
    ]
  },
  {
    id: 'barbell_beast',
    title: 'バーベル20kg固定コース',
    subtitle: '4WD連結20kg固定でテンポよく回すサブ構成',
    badge: '4種目',
    color: 'from-emerald-600/20 to-teal-600/20 border-emerald-500/50 text-emerald-300',
    exerciseIds: [
      'barbell_hip_thrust',
      'barbell_ohp',
      'barbell_bent_row',
      'barbell_curl'
    ]
  }
];
