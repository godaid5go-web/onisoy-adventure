/* =========================================================================
 *  おにそい大戦争（仮） — ゲーム設定 & キャラクターデータ
 *  キャラを追加するときは UNITS の末尾に1件足すだけでOK。
 *
 *  ステータスの意味
 *    hp      体力
 *    atk     攻撃力（1ヒットあたり）
 *    rate    攻撃間隔（秒）…攻撃を始めてから次の攻撃を始めるまで
 *    pre     発生（秒）…攻撃モーション開始からダメージが出るまで
 *    range   射程（ドット）…この距離に敵がいると立ち止まって攻撃する
 *    area    true=範囲攻撃（射程内の全員）/ false=単体攻撃（いちばん手前の1体）
 *    speed   移動速度（ドット/秒）
 *    cost    召喚コスト（大豆）
 *    cd      再生産時間（秒）
 *    bounty  倒されたとき相手が得る大豆（省略時はコストの35%）
 *    kb      のけぞり回数（省略時は体力から自動：250ダメージごとに1回、最大4回）
 *    tags    'small' 小型 / 'big' 大型（特効の対象になる）
 *    abilities 特殊能力（下の一覧）
 *
 *  特殊能力 {type: ...}
 *    攻撃時    slow(鈍足) stop(停止) weaken(攻撃力ダウン) knock(ふっとばす)
 *              crit(クリティカル) strong(特効) baseDmg(城特効) steal(大豆ぬすみ)
 *              multiHit(Nかいヒット) ld(遠方攻撃) kamikaze(1回で消える)
 *    いる間    aura(周囲強化) healAura(回復) income(大豆生産) discount(コスト減)
 *              cdBoost(再生産UP) bountyUp(撃破大豆UP)
 *    召喚時    warcry(全体強化) bank(さいふ強化) swarm(複数召喚) intimidate(いかく) resetRight(右どなりリセット) investUp(とうし+1)
 *    値段      costDown(場のタグ数・たおれた数・妨害の数で安くなる) tagDiscount(タグのキャラを安くする)
 *    いる間+   slowAura(まわりの敵を鈍足) breakAura(妨害中の敵に大ダメージ) evolve(ゲージでかくせい)
 *    倒れた時  explode(爆発) refund(大豆返却)
 *    その他    ghost(敵を無視して城へ) survive(1度だけ耐える) grow(撃破で成長)
 *              immune(状態異常無効) limit(場に出せる上限)
 * ========================================================================= */
(function (G) {
  const NV = G.NV = G.NV || {};

  NV.CONFIG = {
    TPS: 30,                 // 1秒あたりの計算回数
    TEMPO: 1.1,              // バトル全体の速さ（1.1 = 1.1倍速。収入・移動・再生産・制限時間すべて）
    FIELD: 2700,             // ステージの横幅
    BASE_X: [2550, 150],     // 本拠地の位置 [自分(右), 相手(左)]（ホスト視点）
    BASE_HP: 7000,           // 本拠地の体力
    START_MONEY: 200,        // 開始時の大豆
    TIME_LIMIT: 300,         // 制限時間（秒）。時間切れは城の残り体力%で判定
    UNIT_CAP: 35,            // 片側の同時出撃上限
    KB_STEP: 250,            // 自動のけぞり：このダメージごとに1回
    KB_MAX_AUTO: 4,          // 自動のけぞりの最大回数
    KB_DIST: 110,            // のけぞりで下がる距離
    ULT_BASE_REACH: 2600,   // だいず砲の 射程が これ いじょう なら 相手の城にも 当たる（城どうしの きょりは 2400）
    BASE_ULT: 1.5,          // 城の 体力が 1% へるごとに、ひっさつゲージが 1.5% たまる
    KB_TIME: 0.45,           // のけぞり時間（秒）
    DIE_TIME: 0.8,           // 倒れる演出の時間（秒）
    KNOCK_GRACE: 3.5,        // 「ふっとばす」能力を受けたあと、次にふっとばされない時間（ハメ防止）
    BOUNTY_RATE: 0.35,       // bounty省略時：コスト×この値
    // とうし：1回ごとに「さいふ」か 城の とくい2つの どれかを 1Lv 上げる。
    //   ねだんは 3つ ぜんぶの Lvの 合計で きまる（INVEST_STEP ×（合計Lv＋1）、さいだい INVEST_MAX）。どこに ふるかは じぶんで きめる
    INVEST_STEP: 120,
    EVO_COST: 150,           // しんかの ねだん（どの キャラも 同じ）
    INVEST_MAX: 1050,        // とうしの ねだんの 上限（後半も 城の とくいを のばせる）
    EV_MAX: 99,              // 城の とくいの さいだいLv（アドベンチャーは 上限なし。さいふは FARM の Lv8まで）
    // さいふ: Lvごとの 収入/秒・さいふ上限（up は むかしの ねだん。いまは INVEST_STEP で きまる）
    FARM: [
      // さいふの 上限は 後半ほど 大きく のびる（Lv7で 3000の 大型も 出せる）
      { inc: 15, cap: 600,  up: 150 },
      { inc: 22, cap: 900,  up: 300 },
      { inc: 29, cap: 1250, up: 450 },
      { inc: 36, cap: 1650, up: 600 },
      { inc: 43, cap: 2100, up: 750 },
      { inc: 50, cap: 2600, up: 900 },
      { inc: 57, cap: 3200, up: 1050 },
      { inc: 64, cap: 4000, up: 0 },
    ],
  };

  // 3すくみ: アタック → スタミナ → ディフェンス → アタック（矢印は「有利」）
  // 内部の名前は beat / ramp / ctrl のまま（表示名だけ変える）
  NV.ARCH = {
    beat:    { name: 'アタック',     short: 'アタック',     color: '#e4572e', beats: 'ramp',
               desc: '安くて速いキャラで序盤から押しまくる。はたけに とうしする相手（スタミナ）に強い。' },
    ramp:    { name: 'スタミナ',     short: 'スタミナ',     color: '#3aa35b', beats: 'ctrl',
               desc: '大豆をためて超大型キャラで押しつぶす。大型には足止めが効きにくいのでディフェンスに強い。' },
    ctrl:    { name: 'ディフェンス', short: 'ディフェンス', color: '#2f7fd1', beats: 'beat',
               desc: 'かたい壁・範囲攻撃・鈍足・ふっとばしで前線を守る。数で来るアタックに強い。' },
    neutral: { name: 'バランス', short: 'バランス', color: '#9878f8', beats: null,
               desc: 'どの相手にも有利・不利がつきにくい。基本キャラと対策キャラ。' },
    combo:   { name: 'コンボ', short: 'コンボ', color: '#f878f8', beats: null,
               desc: 'ひとりだと 弱いが、ほかのキャラと 組み合わせると 化ける 変なキャラ。' },
  };

  // look は仮グラフィック用（画像を入れたら無視される）
  //   shape: 形 / color, color2: 色 / prop: 持ち物 / face: 顔の小物 / fly: 飛んで見える / size: 大きさ
  NV.UNITS = [
    // ---------------- きほん（本家の基本5種にあたる枠） ----------------
    { id: 'daizuhei', name: 'だいずへい', frame: 'ネコ枠', arch: 'neutral', ai: 'fodder',
      hp: 220, atk: 20, rate: 1.2, pre: 0.27, range: 140, area: false, speed: 60,
      cost: 70, cd: 2, tags: ['small'],
      look: { shape: 'bean', color: '#f2d27a', color2: '#d9a441', prop: 'none', size: 1 },
      desc: 'いちばん基本のまめ兵。安くてすぐ出せるので、壁にも数あわせにも。' },
    { id: 'kabemame', name: 'かべまめ', frame: 'タンクネコ枠', arch: 'neutral', ai: 'wall',
      hp: 650, atk: 5, rate: 2, pre: 0.3, range: 110, area: false, speed: 45,
      cost: 150, cd: 4, tags: ['wall'],
      look: { shape: 'wall', color: '#e8c070', color2: '#b88a3a', prop: 'shield', size: 1.25 },
      desc: 'とにかくかたい壁役。前線をささえて後ろのアタッカーを守る。' },
    { id: 'onooni', name: 'おのおに', frame: 'バトルネコ枠', arch: 'neutral', ai: 'dps',
      hp: 330, atk: 60, rate: 1.0, pre: 0.2, range: 150, area: false, speed: 75,
      cost: 240, cd: 4.5,
      look: { shape: 'oni', color: '#f08a5d', color2: '#b8442e', prop: 'axe', size: 1.1 },
      desc: 'おのをふり回す小鬼。攻撃が速く、敵を次々なぎたおす。' },
    { id: 'noppo', name: 'のっぽまめ', frame: 'キモネコ枠', arch: 'neutral', ai: 'ranged',
      hp: 380, atk: 100, rate: 2.4, pre: 0.6, range: 260, area: true, speed: 55,
      cost: 540, cd: 13,
      abilities: [{ type: 'ld', min: 130 }],
      look: { shape: 'tall', color: '#efe3b0', color2: '#b9a65b', prop: 'none', size: 1.5 },
      desc: '足がとても長いまめ。長い射程から範囲攻撃でまとめてたたく。' },
    { id: 'yuniyuni', name: 'ユニユニコーンちゃん', frame: 'ウシネコ枠', arch: 'neutral', ai: 'rush',
      hp: 450, atk: 30, rate: 0.35, pre: 0.1, range: 140, area: false, speed: 190, kb: 4,
      cost: 480, cd: 8,
      look: { shape: 'unicorn', color: '#fcfcfc', color2: '#f8b8f8', prop: 'none', size: 1.2 },
      desc: 'ものすごい速さでかけるユニコーン。ツノの連続つきで前線に一番乗り。' },

    // ---------------- アタック ----------------
    { id: 'sankyoudai', name: 'だいずさんきょうだい', frame: 'アタック', arch: 'beat', ai: 'swarm',
      hp: 120, atk: 17, rate: 0.9, pre: 0.15, range: 120, area: false, speed: 130,
      cost: 150, cd: 3, bounty: 12, tags: ['small'],
      abilities: [{ type: 'swarm', n: 3 }],
      look: { shape: 'bean', color: '#f6b26b', color2: '#c87533', prop: 'band', size: 0.75 },
      desc: '3びき同時に出てくる小さなだいず。数の暴力で押しこむ。' },
    { id: 'ouendan', name: 'おうえんだん', frame: 'アタック', arch: 'beat', ai: 'support',
      hp: 260, atk: 0, rate: 1, pre: 0.2, range: 360, area: false, speed: 95,
      cost: 280, cd: 10,
      abilities: [{ type: 'aura', radius: 320, atk: 0.5, spd: 0.2 }],
      look: { shape: 'bean', color: '#ffd966', color2: '#d4a017', prop: 'flag', face: 'sunglasses', size: 1 },
      desc: 'サングラスで旗をふって応援。まわりの味方の攻撃力と速さをアップ（重ねがけOK）。' },
    { id: 'ouenoni', name: 'おうえんおに', frame: 'アタック', arch: 'beat', ai: 'warcry',
      hp: 420, atk: 45, rate: 1.1, pre: 0.25, range: 150, area: false, speed: 100,
      cost: 350, cd: 15,
      abilities: [{ type: 'warcry', atk: 0.4, spd: 0.4, dur: 10 }],
      look: { shape: 'oni', color: '#e06666', color2: '#990000', prop: 'drum', size: 1.1 },
      desc: '出撃した瞬間に大だいこで おうえん！ 場の味方全員が10秒間パワーアップ。' },
    { id: 'onisoisama', name: 'おにそいさま(?)', frame: 'アタック', arch: 'beat', ai: 'siege',
      hp: 240, atk: 40, rate: 1.5, pre: 0.3, range: 120, area: false, speed: 85,
      cost: 400, cd: 15,
      abilities: [{ type: 'ghost' }, { type: 'baseDmg', mult: 3 }],
      look: { shape: 'ghost', color: '#d9d2e9', color2: '#8e7cc3', prop: 'hammer', size: 1 },
      desc: '敵キャラをすりぬけて本拠地へ一直線。城へのダメージ3倍。すりぬけた相手には ふりむいて こうげき される。ちなみに偽物。' },
    { id: 'goutou', name: 'ごうとう', frame: 'アタック', arch: 'beat', ai: 'rush',
      hp: 300, atk: 40, rate: 1.4, pre: 0.2, range: 130, area: false, speed: 140,
      cost: 220, cd: 5, tags: ['small'],
      abilities: [{ type: 'steal', amt: 50, onKill: true }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#303030', face: 'sunglasses', cap: true, prop: 'bag', size: 0.95 },
      desc: '黒いキャップとサングラスの ジン。敵キャラを たおしたとき、相手の大豆を50ぬすむ。' },
    { id: 'interimegane', name: 'インテリメガネ', frame: 'アタック', arch: 'beat', ai: 'support',
      hp: 220, atk: 20, rate: 1.2, pre: 0.25, range: 300, area: false, speed: 35,
      cost: 240, cd: 10,
      abilities: [{ type: 'cdBoost', pct: 0.4 }],
      look: { shape: 'monkeyS', color: '#ac7c00', color2: '#503000', face: 'megane', size: 1 },
      desc: 'コテコテのメガネの小ザル。場にいる間、味方の再生産が40%速くなる。後ろでじっとしている。' },
    { id: 'broccoli', name: 'ブロコリー', frame: 'アタック', arch: 'beat', ai: 'swarm',
      hp: 230, atk: 19, rate: 1.1, pre: 0.25, range: 130, area: false, speed: 70,
      cost: 90, cd: 3, tags: ['small', 'broco'],
      abilities: [{ type: 'pack', same: true, radius: 260, atk: 0.08, spd: 0.03, max: 8 }],
      look: { shape: 'broco', color: '#58d854', color2: '#00a800', size: 1 },
      desc: 'まわりに 同じ とくちょう（なかまが 多いほど 強い）を もつ 味方が 多いほど、攻撃力と 速さが 少しずつ 上がる。ほかの ブロコリーや、ダイズウイルスで この とくちょうが うつった 味方を かぞえる。' },
    { id: 'brocking', name: 'ブロコリー王', frame: 'アタック', arch: 'beat', ai: 'support',
      hp: 700, atk: 0, rate: 1, pre: 0.2, range: 320, area: false, speed: 45,
      cost: 420, cd: 18, tags: ['broco'],
      abilities: [{ type: 'spawner', unit: 'broccoli', every: 8, first: 1.5 }, { type: 'limit', n: 2 }],
      look: { shape: 'broco', color: '#58d854', color2: '#00a800', prop: 'crownL', size: 1.4 },
      desc: '攻撃はしない。前線のうしろで待って、6秒ごとにブロコリーを1体よびだす。' },
    { id: 'broblo', name: 'ブロブロ君', frame: 'アタック', arch: 'beat', ai: 'control',
      hp: 520, atk: 30, rate: 1.6, pre: 0.3, range: 160, area: false, speed: 60,
      cost: 380, cd: 12, tags: ['broco'],
      abilities: [{ type: 'knock', chance: 1, sure: true, perTag: 'broco', per: 12, perMax: 130 }],
      look: { shape: 'broco', color: '#b8f818', color2: '#58d854', prop: 'glove', size: 1.15 },
      desc: 'ダメージは すこしだけ。当たった敵を かならず のけぞらせる。味方のブロコリーが多いほど遠くへふっとぶ。' },

    // ---------------- スタミナ ----------------
    { id: 'kanezuru', name: 'かねづる', frame: 'スタミナ', arch: 'ramp', ai: 'econ',
      hp: 300, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 0,
      cost: 180, cd: 12,
      abilities: [{ type: 'income', perSec: 5 }, { type: 'limit', n: 3 }],
      look: { shape: 'crane', color: '#fcfcfc', color2: '#000000', prop: 'goen', size: 1 },
      desc: '五円玉を くわえた 鶴。本拠地の前で大豆をかせぐ。場にいる間、大豆+5/秒（3体まで）。動かない。' },
    { id: 'chokkinbako', name: 'ちょっきんばこ', frame: 'スタミナ', arch: 'ramp', ai: 'econ',
      hp: 200, atk: 10, rate: 1.5, pre: 0.3, range: 120, area: false, speed: 40,
      cost: 300, cd: 20,
      abilities: [{ type: 'bank', cap: 600, income: 2 }],
      look: { shape: 'crabbox', color: '#f87858', color2: '#a81000', size: 1.05 },
      desc: 'カニみたいな ちょきんばこ。出した瞬間、さいふの上限+600・収入+2/秒（ずっと続く）。本体はよわい。' },
    { id: 'kinnodaizu', name: 'きんのだいず', frame: 'スタミナ', arch: 'ramp', ai: 'econ',
      hp: 550, atk: 20, rate: 1.2, pre: 0.25, range: 140, area: false, speed: 40,
      cost: 320, cd: 15,
      abilities: [{ type: 'bountyUp', mult: 2 }],
      look: { shape: 'bean', color: '#ffe599', color2: '#bf9000', prop: 'crown', size: 1.05 },
      desc: '場にいる間、敵を倒して得る大豆が2倍（重ねがけOK：2体で3倍、3体で4倍）。' },
    { id: 'shacho', name: 'シャチョー', frame: 'スタミナ', arch: 'ramp', ai: 'econ',
      hp: 350, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 110,
      cost: 300, cd: 15,
      abilities: [{ type: 'commute', amt: 200 }, { type: 'limit', n: 3 }],
      look: { shape: 'human', color: '#d8d8d8', color2: '#f8b800', color3: '#6844fc', hair: 'sides', eye: '#6844fc', mouth: 'open', prop: 'brief', size: 1 },
      desc: '前線と本拠地をいったりきたり。攻撃はしないが、本拠地にもどるたびに大豆をもってくる。遠くまで歩いたほど多い（さいだい+200。遠くまで行ければ かねづるの 2倍 かせぐ）。敵が近いと すぐ引き返すので あまり かせげない。' },
    { id: 'kanisoi', name: 'かにそい', frame: 'スタミナ', arch: 'ramp', ai: 'bigwall',
      hp: 3000, atk: 90, rate: 1.6, pre: 0.35, range: 150, area: false, speed: 35, kb: 3,
      cost: 950, cd: 20, tags: ['big', 'wall'],
      abilities: [{ type: 'crit', chance: 0.25 }, { type: 'immune', list: ['knock'] }],
      look: { shape: 'crab', color: '#e06666', color2: '#f2d27a', prop: 'none', size: 1.6 },
      desc: 'だいず×カニのモンスター。分厚い体で前線を支える。ちょっきん！は25%で会心。' },
    { id: 'awanizaru', name: 'アワニザル', frame: 'スタミナ', arch: 'ramp', ai: 'bomb',
      hp: 7000, atk: 450, rate: 3.0, pre: 0.9, range: 280, area: true, speed: 30, kb: 2,
      cost: 2200, cd: 40, bounty: 900, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'monkey', color: '#ac7c00', color2: '#503000', prop: 'none', size: 2.6 },
      desc: '山のように大きなサル。鈍足・停止・弱体・ふっとばしが効かない。' },
    { id: 'jiiya', name: 'ふくみみサイクリングじいや', frame: 'スタミナ', arch: 'ramp', ai: 'bomb',
      hp: 4200, atk: 320, rate: 1.6, pre: 0.4, range: 170, area: false, speed: 150, kb: 2,
      cost: 2400, cd: 45, bounty: 900, tags: ['big'],
      abilities: [{ type: 'baseDmg', mult: 2 }],
      look: { shape: 'cyclist', color: '#f0d0b0', color2: '#0000bc', color3: '#7c7c7c', size: 2.4 },
      desc: 'クソデカ自転車に乗った じいや。大きくて かたいのに とても速い。一気に前線をつきぬけて 城をたたく フィニッシャー（城へのダメージ2倍）。' },
    { id: 'seirai', name: 'ほんだせいらい', frame: 'コンボ', arch: 'combo', ai: 'dps',
      hp: 1800, atk: 60, rate: 1.5, pre: 0.35, range: 160, area: false, speed: 40, kb: 3,
      cost: 1400, cd: 30, bounty: 400,
      abilities: [{ type: 'costDown', by: 'tag', tag: 'raji', need: 3, min: 350 }, { type: 'tagDiscount', tag: 'raji', pct: 0.4 }],
      look: { shape: 'seirai', color: '#0058f8', color2: '#0000bc', size: 1.8 },
      desc: 'アオラジの コスプレを した じじい。前に出て たたかう（強さは ひかえめ）。場に 味方の ラジが 3体 いじょう いると、1400 → 350 に ズバッと 安くなる。場に いる間、味方の ラジの 召喚コストが 40% 安くなる（2体で 75%）。' },
    { id: 'rainbowraji', name: 'レインボーラジ', frame: 'スタミナ', arch: 'ramp', ai: 'bomb',
      hp: 1500, atk: 80, rate: 2.8, pre: 0.5, range: 460, area: true, speed: 45, kb: 1,
      cost: 2000, cd: 40, bounty: 650, tags: ['big', 'raji'],
      abilities: [{ type: 'ld', min: 250 }, { type: 'multiHit', n: 3 }, { type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'bird', color: '#ff99cc', color2: '#66ccff', prop: 'rainbow', fly: true, size: 1.5 },
      desc: '3枚羽の虹色の鳥。遠くの敵へ「きらめくはね」3かいヒット。近すぎる敵には当たらない。' },
    { id: 'bakapan', name: 'バカパン', frame: 'スタミナ', arch: 'ramp', ai: 'bomb',
      hp: 5000, atk: 1150, rate: 7, pre: 1.5, range: 2700, area: true, speed: 0, kb: 0,
      cost: 3300, cd: 60, bounty: 1000, tags: ['big'],
      abilities: [{ type: 'baseSnipe', rock: true, spread: 220, safe: 2 }, { type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'monkey', color: '#503000', color2: '#000000', hi: '#ac7c00', angry: true, size: 2.8 },
      desc: '巨大で どうもうな チンパンジー。動かずに 自分の 城の前から、相手の 城の あたりへ 大岩を なげる（6〜8秒に1回）。岩の 大きさは 小・中・大の ランダムで、落ちる 場所も ばらばら。城に 当たれば 大ダメージ、手前に 落ちれば まわりの 敵を つぶす（出てきた ばかりの 敵には 当たらない）。じぶんは 動けないので、城まで 来られると たおされる。' },

    // ---------------- ディフェンス ----------------
    { id: 'ishigaki', name: 'いしがきまめ', frame: 'ディフェンス', arch: 'ctrl', ai: 'wall',
      hp: 1600, atk: 8, rate: 2, pre: 0.3, range: 110, area: false, speed: 40, kb: 4,
      cost: 380, cd: 10, tags: ['wall'],
      look: { shape: 'wall', color: '#b7b7b7', color2: '#666666', prop: 'stone', size: 1.35 },
      desc: '石垣のようにかたい超壁役。とにかく時間をかせぐ。' },
    { id: 'sakuranbima', name: 'サクランビマー', frame: 'ディフェンス', arch: 'ctrl', ai: 'control',
      hp: 320, atk: 4, rate: 1.6, pre: 0.4, range: 300, area: true, speed: 50,
      cost: 300, cd: 10,
      abilities: [{ type: 'ld', min: 110 }, { type: 'slow', chance: 1, dur: 4, mult: 0.35 }],
      look: { shape: 'cherry', color: '#f83800', color2: '#a81000', size: 1 },
      desc: 'サクランボの形のキノコ。攻撃力はほとんどないが、範囲攻撃で当たった敵を4秒間「鈍足」にする。' },
    { id: 'aoraji', name: 'アオラジ', frame: 'ディフェンス', arch: 'ctrl', ai: 'control',
      hp: 270, atk: 3, rate: 1.8, pre: 0.4, range: 240, area: true, speed: 65,
      cost: 200, cd: 8, tags: ['raji'],
      abilities: [{ type: 'ld', min: 100 }, { type: 'knock', chance: 0.6 }, { type: 'slow', chance: 1, dur: 2.5, mult: 0.5 }],
      look: { shape: 'bird', color: '#6fa8dc', color2: '#0b5394', prop: 'none', fly: true, size: 1 },
      desc: '3枚羽の青い鳥。攻撃力はほとんどないが、「ホフホフ」の風で当たった敵を60%でふっとばし、2.5秒間 足を半分にする。' },
    { id: 'kooorioni', name: 'こおりおに', frame: 'ディフェンス', arch: 'ctrl', ai: 'control',
      hp: 280, atk: 3, rate: 2.0, pre: 0.5, range: 420, area: false, speed: 50,
      cost: 320, cd: 10,
      abilities: [{ type: 'ld', min: 140 }, { type: 'stop', chance: 0.8, dur: 2 }],
      look: { shape: 'oni', color: '#cfe2f3', color2: '#3d85c6', prop: 'ice', size: 1.05 },
      desc: '長い射程から氷のつぶて。攻撃力はほとんどないが、80%で敵を2秒「停止」させる。' },
    { id: 'maa', name: 'マー', frame: 'ディフェンス', arch: 'ctrl', ai: 'control',
      hp: 300, atk: 3, rate: 1.6, pre: 0.4, range: 260, area: true, speed: 55,
      cost: 230, cd: 10,
      abilities: [{ type: 'ld', min: 110 }, { type: 'weaken', chance: 1, dur: 5, mult: 0.3 }],
      look: { shape: 'mush', color: '#c27ba0', color2: '#741b47', prop: 'none', size: 1 },
      desc: '攻撃力はほとんどないが、範囲攻撃で当たった敵の攻撃力を5秒間30%にする。' },
    { id: 'iyashi', name: 'いやしまめ', frame: 'ディフェンス', arch: 'ctrl', ai: 'support',
      hp: 260, atk: 0, rate: 1, pre: 0.2, range: 330, area: false, speed: 55,
      cost: 300, cd: 12,
      abilities: [{ type: 'healAura', radius: 280, amt: 70, every: 5, max: 3 }],
      look: { shape: 'bean', color: '#d9ead3', color2: '#93c47d', prop: 'cross', size: 1 },
      desc: '十字架をかかげて、5秒ごとに まわりの味方を 3体まで 体力70回復（へっている 味方から じゅんに）。何体も かさねると、2体目からは 効果が 半分ずつ へる。' },
    { id: 'tsurekaeru', name: 'つれかえる', frame: 'ディフェンス', arch: 'ctrl', ai: 'rescue',
      hp: 320, atk: 0, rate: 1, pre: 0.2, range: 60, area: false, speed: 150,
      cost: 200, cd: 14,
      abilities: [{ type: 'rescue', radius: 240, below: 0.7, stop: 240, carrySpd: 0.85 }],
      look: { shape: 'frog', color: '#58d854', color2: '#00a800', eye: '#fcfcfc', size: 1 },
      desc: 'かるくて 足の はやい カエル。前線で、近くに いる 味方の うち いちばん 体力の へった キャラ（体力7割いか）を かついで 城まで つれかえる。城に つくと その キャラは 全回復して、2ひきで また 前線へ。はこばれている 味方は ねらわれないが、カエルが たおれると その場に おちる。こうげきは しない。' },
    { id: 'napakabu', name: 'ナパかぶ', frame: 'スタミナ', arch: 'ramp', ai: 'gamble', tags: ['saru'],
      hp: 360, atk: 0, rate: 1, pre: 0.2, range: 60, area: false, speed: 140,
      cost: 320, cd: 40,
      abilities: [{ type: 'gamble', time: 4, stop: 300, up: 0.2, down: 0.2 }],
      look: { shape: 'turnip', color: '#fcfcfc', color2: '#58d854', skin: '#f8b8a8', size: 1 },
      desc: 'サルの なかまの 白い カブ。足が はやい。前線の うしろまで 行くと、こうげきの かわりに 大豆で ひと勝負して かえっていく。ぼうとう：大豆が 1〜3倍（上限を こえても いい）。ぼうらく：大豆が 0。たまに だいぼうとう（3倍＋味方ぜんいん 大強化）や だいぼうらく（0＋味方ぜんいん 大弱体）。さいふLvが 高いほど、ナパかぶが 強化されているほど（体力が へっていると 下がる）、いい 結果が 出やすい。勝負の とちゅうで たおされると なにも おきない。ダイズウイルスで うつされた キャラは、たたかいながら 1回だけ 勝負する（かえらない）。大豆は 上限の 3倍まで。' },
    { id: 'inu', name: 'いぬ', frame: 'コンボ', arch: 'combo', ai: 'orb',
      hp: 100, atk: 0, rate: 1, pre: 0.2, range: 60, area: false, speed: 0,
      cost: 80, cd: 6,
      abilities: [{ type: 'orb', need: 7, land: 1.1 }],
      look: { shape: 'serpent', color: '#58d854', color2: '#00a800', size: 1 },
      desc: 'なまえに はんして みどりの 龍。出すと すぐに オレンジの 玉に なって、戦場の どこかに とんでいく。味方が ふれると 玉を ゲット（玉は きえる）。敵が ふれると 玉を もっていかれる。その敵を たおすと 半分の かくりつで その場に おちる（のこりは くだける）。7こ あつめると 空が くらくなり、おくに いぬが あらわれる。そのあと もう1回 いぬを 出すと、3つの ねがいから 1つを えらんで かなえてくれる（てきを ふきとばせ／しろを こわせ／なかまを むてきに）。' },
    { id: 'isha', name: 'いしゃ', frame: 'バランス', arch: 'neutral', ai: 'cure',
      hp: 700, atk: 70, rate: 1.6, pre: 0.35, range: 160, area: false, speed: 70,
      cost: 380, cd: 45,
      abilities: [{ type: 'cure', dur: 15 }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#fcfcfc', color3: '#f8b800', hair: 'spiky', coat: true, eye: '#0078f8', size: 1 },
      desc: 'ネズミてんちょうの 耳かじって 聴力 うしなわせた ネコに みみ かじられた ネズミてんちょうの 耳を 手術した 医者。出た しゅんかん、味方 ぜんいんの デバフと 状態異常（鈍足・停止・弱体・朝礼の 停止・カリフラー化）を なおし、ダイズウイルスで うつされた とくちょうも 消す。そのあと 15秒間、味方は デバフ・状態異常・ふっとばし・ウイルスに かからない。' },
    { id: 'gshark', name: '強盗のシャーク', frame: 'ディフェンス', arch: 'ctrl', ai: 'control',
      hp: 420, atk: 55, rate: 2.0, pre: 0.3, range: 160, area: false, speed: 60,
      cost: 320, cd: 9, tags: ['shark'],
      abilities: [{ type: 'burn', amt: 60, onKill: true }],
      look: { shape: 'human', color: '#3cbcfc', color2: '#e45c10', color3: '#0000bc', hair: 'mohawk', grin: true, size: 1.05 },
      desc: '青い肌に紺のモヒカン。敵キャラを たおしたとき、相手の大豆を60へらす。' },
    { id: 'fshark', name: '炎のシャーク', frame: 'ディフェンス', arch: 'ctrl', ai: 'bigwall',
      hp: 1800, atk: 170, rate: 3.2, pre: 0.8, range: 200, area: true, speed: 40, kb: 3,
      cost: 1300, cd: 18, bounty: 300, tags: ['shark'],
      abilities: [{ type: 'costDown', by: 'tag', tag: 'shark', per: 250, min: 400 }, { type: 'pack', tag: 'shark', radius: 9999, atk: 0.15, max: 5 }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#e45c10', color3: '#503000', hair: 'mohawk', grin: true, prop: 'fireball', size: 1.45 },
      desc: 'モヒカンの大男。前に出て、ゆっくりだが強力な炎の範囲攻撃。ふだんは とても 高いが、場に 味方の シャークが 1体 いるごとに 250 安くなる（さいてい 400）。場のシャークの数だけ 強くもなる。' },

    // ---------------- きほん（対策・特殊） ----------------
    { id: 'shark', name: 'シャーク', frame: 'きほん', arch: 'neutral', ai: 'antibig',
      hp: 400, atk: 80, rate: 1.3, pre: 0.3, range: 170, area: false, speed: 70,
      cost: 400, cd: 10, tags: ['shark'],
      abilities: [{ type: 'strong', tag: 'big', mult: 3 }],
      look: { shape: 'shark', color: '#9c9cbc', color2: '#fcfcfc', size: 1.05 },
      desc: '大型キャラに3倍ダメージ。スタミナ対策のきりふだ。' },
    { id: 'fukuramufukurou', name: 'ふくらむふくろう', frame: 'きほん', arch: 'neutral', ai: 'rush',
      hp: 180, atk: 500, rate: 2.6, pre: 1.8, range: 140, area: true, speed: 130,
      cost: 300, cd: 10, tags: ['small'],
      abilities: [{ type: 'kamikaze' }],
      look: { shape: 'owl', color: '#ac7c00', color2: '#fce0a8', fly: true, size: 1 },
      desc: '敵に近づくと 止まって ぷくーっと ふくらみ（約2秒）、大爆発（範囲500ダメージ）。1回で消える。ふくらんでいる間に たおされたり ふっとばされたりすると 不発。近くの味方も まきぞえ（半分のダメージ）。' },
    { id: 'dancerraji', name: 'ダンサーラジ', frame: 'きほん', arch: 'neutral', ai: 'dps',
      hp: 420, atk: 50, rate: 1.4, pre: 0.3, range: 150, area: false, speed: 60,
      cost: 320, cd: 9, tags: ['raji'],
      abilities: [{ type: 'survive' }, { type: 'grow', atk: 0.2, max: 2 }],
      look: { shape: 'dancer', color: '#ac7c00', color2: '#f0d0b0', size: 1 },
      desc: '足の長い おどるラジ。1度だけ体力1で耐える。敵を倒すたびに攻撃力+20%（最大2倍）。' },

    // ---------------- メタ（ふだんは割高。とくていの相手に強い） ----------------
    { id: 'tshark', name: '盾のシャーク', frame: 'メタ', arch: 'neutral', ai: 'wall',
      hp: 800, atk: 8, rate: 2, pre: 0.3, range: 110, area: false, speed: 40,
      cost: 360, cd: 20, tags: ['shark', 'wall'],
      abilities: [{ type: 'autoDeploy', chance: 0.1, cd: 12 }],
      look: { shape: 'shark', color: '#3cbcfc', color2: '#fcfcfc', prop: 'shield', size: 1.15 },
      desc: '編成に入れておくと、自分の城がダメージを受けたとき10%で タダで自動出撃（12秒に1回まで）。速攻対策。' },
    { id: 'kinkoban', name: 'きんこばん', frame: 'メタ', arch: 'neutral', ai: 'meta',
      hp: 1000, atk: 15, rate: 1.5, pre: 0.3, range: 130, area: false, speed: 40, kb: 3,
      cost: 250, cd: 20, tags: ['wall'],
      abilities: [{ type: 'guardMoney' }],
      look: { shape: 'safe', color: '#9c9c9c', color2: '#5c5c5c', size: 1 },
      desc: 'かたい 金庫の 盾（かべまめより 強く、いしがきまめより 弱い）。前線にいる間、相手のキャラに 自分の大豆を ぬすまれたり へらされたり しない。' },
    // ---- コンボ用の 変なキャラ（攻撃も体力も ひくいが 安い・再生産は長め・足は速め） ----
    { id: 'ahoraji', name: 'アホラジ', frame: 'コンボ', arch: 'combo', ai: 'rush',
      hp: 100, atk: 0, rate: 1, pre: 0.2, range: 120, area: false, speed: 150,
      cost: 150, cd: 25, tags: ['raji'],
      abilities: [{ type: 'carry', after: 1.2, radius: 280, over: 200 }],
      look: { shape: 'bird', color: '#f8b800', color2: '#e45c10', aho: true, size: 1 },
      desc: 'アホそうな ラジ。運び屋。出撃して少しすると、近くの味方を ぜんぶ つれて 空へ とびあがり、相手の いちばん奥の キャラより さらに奥（城の手前）に着地する。着地の しゅんかん 足をくじいて たおれる。' },
    { id: 'monomane', name: 'ダイズウイルス', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 140, atk: 12, rate: 1.2, pre: 0.3, range: 130, area: false, speed: 120,
      cost: 180, cd: 25,
      abilities: [{ type: 'copy', every: 1, radius: 200, chance: 0.3 }],
      look: { shape: 'virus', color: '#58d854', color2: '#f878f8', fly: true, size: 1 },
      desc: 'とくちょうを はこぶ ウイルス（自分は その とくちょうを もたない）。出撃した時に いちばん近くにいた味方の とくちょうを コピーする（近くに だれも いなければ、あとで 近づいた味方から）。そのあと 1秒ごとに、近く（200以内）の味方に 30%の確率で うつす。うつされた味方は ほかへは うつさない。' },
    { id: 'warpmame', name: 'ワープまめ', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 400, atk: 0, rate: 1, pre: 0.2, range: 100, area: false, speed: 140, kb: 0,
      cost: 250, cd: 30,
      abilities: [{ type: 'portal', plant: 350, grab: 190, clear: 350, life: 30 }, { type: 'immune', list: ['knock'] }, { type: 'limit', n: 1 }],
      look: { shape: 'portal', color: '#6844fc', color2: '#d800cc', size: 1 },
      desc: '前線まで 走って ワープの ゲートになる（30秒で きえる）。ゲートの まわりに 敵が いなければ、城の前に 出したキャラが すぐ ゲートまで ワープする（まず まわりの敵を たおそう。城の前に 敵が いる時も ワープしない）。でも 敵も つかえる：まわりに 味方が いない時に ゲートに 近づいた敵は、こちらの 城の 少し前に ワープしてくる。' },
    { id: 'romanhou', name: 'ブロコリー砲撃兵', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 260, atk: 0, rate: 1, pre: 0.2, range: 100, area: false, speed: 90,
      cost: 300, cd: 30, tags: ['broco'],
      abilities: [{ type: 'roman', radius: 240, drain: 0.06, floor: 0.15, castle: 0.01, need: 1500, dmgRate: 0.6, range: 900, stop: 420 }],
      look: { shape: 'broco', color: '#58d854', color2: '#00a800', prop: 'cannonL', size: 1 },
      desc: 'ロマン枠。大砲を かついだ ブロコリー。前線の手前で とまり、まわりの味方と 自分の城の 体力を すって（15%より へらさない）ためる。1500 たまったら 前方に だいず砲（ためた量の6割の ダメージ）。砲撃の きょりは 射程と いっしょに のびる（ぼうえんきょうと 1体で 2倍）。' },
    { id: 'toomegane', name: 'ぼうえんきょうと', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 100, atk: 0, rate: 1, pre: 0.2, range: 260, area: false, speed: 100,
      cost: 140, cd: 20,
      abilities: [{ type: 'rangeAura', radius: 220, mult: 2 }],
      look: { shape: 'beanS', color: '#a4e4fc', color2: '#0078f8', prop: 'scope', size: 0.8 },
      desc: '軽量。まわりの味方の 射程を 2倍にする（重ねがけOK）。' },
    { id: 'sekkachi', name: 'いちばんやり', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 220, atk: 0, rate: 1, pre: 0.2, range: 200, area: false, speed: 380,
      cost: 150, cd: 20,
      abilities: [{ type: 'hasteAura', radius: 320, spd: 2, hp: 0.8, atk: 0.15 }],
      look: { shape: 'bean', color: '#f8d878', color2: '#ac7c00', prop: 'spear', size: 1 },
      desc: 'やりを もった 大豆。足が ユニユニコーンちゃんの 2倍 速い。軽量。まわりの味方の 体力の上限を 80%に する かわりに、足の速さ2倍・攻撃+15%（重ねがけOK）。' },
    { id: 'metronome', name: 'めとろノーム', frame: 'コンボ', arch: 'combo', ai: 'support',
      hp: 140, atk: 0, rate: 1, pre: 0.2, range: 220, area: false, speed: 25,
      cost: 480, cd: 35,
      abilities: [{ type: 'rateAura', radius: 220, mult: 1.5 }],
      look: { shape: 'gnome', color: '#0058f8', color2: '#0000bc', prop: 'metro', size: 1 },
      desc: 'メトロノームを もった ノーム。軽量。まわりの味方の 攻撃の はやさを 1.5倍にする（重ねがけOK）。足は だいぶ おそい。' },
    { id: 'ansatsu', name: '暗殺のシャーク', frame: 'コンボ', arch: 'combo', ai: 'ranged',
      hp: 160, atk: 3000, rate: 14, pre: 1.2, range: 1400, area: false, speed: 70,
      cost: 1500, cd: 40, tags: ['shark'],
      abilities: [{ type: 'assassin' }],
      look: { shape: 'human', color: '#004058', color2: '#000000', color3: '#000000', hair: 'mohawk', eye: '#f83800', prop: 'rifle', size: 1 },
      desc: '玄人向け。真っ黒な シャーク。ものすごく もろいが、遠くから 14秒に1回 3000の 一撃。ふだんは 前線の敵を ねらう。キャラを タップして 説明を 出している間は、その相手を（敵でも 味方でも！）ねらう。' },
    { id: 'hissatsu', name: 'ひっさつ厨', frame: 'コンボ', arch: 'combo', ai: 'hissatsu',
      hp: 2500, atk: 0, rate: 1, pre: 0.2, range: 300, area: false, speed: 8,
      cost: 1800, cd: 120,
      abilities: [{ type: 'costDown', by: 'ult', per: 16, min: 200 }, { type: 'ultDouble' }],
      look: { shape: 'mouse', color: '#9c9c9c', color2: '#0058f8', size: 1.2 },
      desc: 'ヒーローの かっこうを した ネズミ。かなり重くて 足が おそく、再生産は ものすごく 長い。ひっさつ技の ゲージが たまっているほど 安くなる（まんたんで 200）が、出すと ゲージを ぜんぶ つかう。場に いる かぎり、城の ひっさつ技の 数字を（待ち時間 いがい）ぜんぶ 2倍にする（2体で4倍）。射程と 威力2倍の だいず砲 など。' },
    { id: 'buta', name: 'おにそいしゅぎのぶた', frame: 'コンボ', arch: 'combo', ai: 'invest',
      hp: 300, atk: 15, rate: 1.4, pre: 0.3, range: 130, area: false, speed: 45,
      cost: 300, cd: 45,
      abilities: [{ type: 'investUp' }],
      look: { shape: 'pig', color: '#f8b8f8', color2: '#000000', size: 1.15 },
      desc: 'スーツを着た 二足歩行の ぶた。出た しゅんかん、さいふが タダで 1Lv 上がる。本体は よわく、再生産は 長い。' },
    { id: 'wanisoi', name: 'わにそい', frame: 'コンボ', arch: 'combo', ai: 'dps',
      hp: 420, atk: 45, rate: 1.2, pre: 0.3, range: 150, area: false, speed: 70,
      cost: 260, cd: 12,
      abilities: [{ type: 'ultCharge', hit: 0.8, hurt: 0.4 }],
      look: { shape: 'croc', color: '#00a800', color2: '#005800', size: 1.05 },
      desc: 'ワニ。おのおにくらいの 中型だが 性能は おとる。こうげき するたび（0.8秒ぶん）・ダメージを うけるたび（0.4秒ぶん）に、城の ひっさつ技が たまる。' },
    { id: 'teitoku', name: 'カリフラー提督', frame: 'スタミナ', arch: 'ramp', ai: 'dps',
      hp: 2400, atk: 110, rate: 1.6, pre: 0.4, range: 170, area: false, speed: 55, kb: 3,
      cost: 950, cd: 25, tags: ['broco'],
      abilities: [{ type: 'polymorph', chance: 0.08, into: 'karifura' }],
      look: { shape: 'broco', color: '#fcfcfc', color2: '#bcbcbc', stem: 'Y', prop: 'rifle', size: 1.3 },
      desc: '白い ブロコリーの 提督。中重量級の 前衛。みずから 前に出て、近くの敵を 銃で うつ。うたれた敵は 8%の確率で「カリフラー」（よわい 白い ブロコリー）に なってしまう。大型でも おかまいなし。' },
    { id: 'karifura', name: 'カリフラー', frame: '—', arch: 'neutral', ai: 'dps', hidden: true,
      hp: 160, atk: 8, rate: 1.2, pre: 0.3, range: 120, area: false, speed: 60,
      cost: 0, cd: 99, bounty: 30, tags: ['small', 'broco'],
      look: { shape: 'broco', color: '#fcfcfc', color2: '#bcbcbc', stem: 'Y', size: 0.9 },
      desc: 'カリフラー提督に うたれて すがたを かえられた キャラ。よわい。' },

    // ---- 登場時効果（出た しゅんかんに 1回だけ。ステータスは ひくめ・再生産は 長め） ----
    { id: 'kshark', name: '牙のシャーク', frame: 'ディフェンス', arch: 'ctrl', ai: 'intim',
      hp: 380, atk: 35, rate: 1.4, pre: 0.3, range: 150, area: false, speed: 65,
      cost: 300, cd: 25, tags: ['shark'],
      abilities: [{ type: 'intimidate', mult: 0.6, dur: 7 }],
      look: { shape: 'human', color: '#9c9cbc', color2: '#0000bc', color3: '#7c7c7c', hair: 'mohawk', fang: true, eye: '#f83800', size: 1.05 },
      desc: 'キバを むきだしに した シャーク。出た しゅんかんに「いかく」：場に いる 相手の キャラ 全員の 攻撃力を 7秒間 60%に する（弱体が 効かない キャラには 効かない）。本体は ふつう。' },
    { id: 'bucho', name: 'ブチョー', frame: 'コンボ', arch: 'combo', ai: 'reset',
      hp: 150, atk: 15, rate: 1.2, pre: 0.25, range: 130, area: false, speed: 110,
      cost: 100, cd: 40, tags: ['small'],
      abilities: [{ type: 'resetRight' }],
      look: { shape: 'human', color: '#503000', color2: '#fcfcfc', color3: '#ac7c00', hair: 'long', freckle: true, noShade: true, eye: '#503000', size: 0.95 },
      desc: 'とても 軽い。出た しゅんかん、へんせいで 右どなり（次の番号）の キャラの 再生産を すぐ 終わらせる（大豆は いる）。いちばん右に おくと 何も おきない。自分の 再生産は 長い。' },
    { id: 'nezuten', name: 'ネズてん', frame: 'コンボ', arch: 'combo', ai: 'ultfill',
      hp: 300, atk: 20, rate: 1.4, pre: 0.3, range: 130, area: false, speed: 60,
      cost: 400, cd: 100,
      abilities: [{ type: 'ultFill' }],
      look: { shape: 'rat', color: '#bcbcbc', color2: '#f8b8f8', size: 1 },
      desc: 'ネコカフェを けいえい している ネズミの 店長。エプロンすがた。出た しゅんかん、城の ひっさつゲージが +100%（もう たまっていれば 超ひっさつまで たまる）。本体は よわく、再生産は ものすごく 長い。' },
    { id: 'rendashi', name: 'れんだし', frame: 'コンボ', arch: 'combo', ai: 'ranged',
      hp: 550, atk: 25, rate: 1.0, pre: 0.25, range: 320, area: false, speed: 45, kb: 2,
      cost: 450, cd: 20,
      abilities: [{ type: 'hitIncome', amt: 2 }, { type: 'limit', n: 2 }],
      look: { shape: 'cabinet', color: '#a81000', color2: '#503000', size: 1.3 },
      desc: 'ゲームの きょうたいを のせた 山車。中量の 後衛。場に いる間、味方の こうげきが 当たるたびに 大豆+2（はんい攻撃でも 1回ぶん）。こうげきの 回数が 多い 小型を ならべるほど かせげる（場に 2台まで）。' },
    { id: 'magma', name: '巨大溶岩龍', frame: 'ディフェンス', arch: 'ctrl', ai: 'magma',
      hp: 1400, atk: 100, rate: 2.5, pre: 0.6, range: 220, area: true, speed: 40, kb: 2,
      cost: 1800, cd: 60, bounty: 400, tags: ['big'],
      abilities: [{ type: 'costDown', by: 'all', per: 70, min: 400 }, { type: 'magmaWipe', hp: 300 }],
      look: { shape: 'dragon', color: '#d82800', color2: '#881400', size: 2.8 },
      desc: '赤い 巨大な 龍。出た しゅんかん、溶岩の ブレスで 体力300いかの キャラを 敵も 味方も ぜんぶ たおす。場に キャラが 1体 いるごとに（敵も 味方も）70 安くなる（さいてい 400）。場が こみあうほど 中型の 値段で 出せる。見た目は 超大型だが、本体は 弱い。' },
    // ---- コンボの フィニッシャー（場に いる間 ずっと 効く「常在効果」もち） ----
    { id: 'fafa', name: 'ファファファファッ君', frame: 'コンボ', arch: 'combo', ai: 'bomb',
      hp: 2700, atk: 170, rate: 2.6, pre: 0.6, range: 220, area: true, speed: 50, kb: 2,
      cost: 3000, cd: 55, bounty: 500, tags: ['big'],
      abilities: [{ type: 'costDown', by: 'deaths', per: 45, min: 0 }, { type: 'slowAura', radius: 240, mult: 0.6 }, { type: 'immune', list: ['slow'] }],
      look: { shape: 'fafa', color: '#7c7c7c', color2: '#fcfcfc', eye: '#6844fc', size: 2.4 },
      desc: '見た目は 超大型だが、強さは ひかえめ（かにそいくらい）。ふだんは 3000と とても高いが、味方が たおれるたびに 45 安くなり、タダまで さがる（出すと カウントは 0に もどる）。場に いる間、まわりの 敵の 足を 60%に する。' },
    { id: 'bubiuma', name: 'ブビウマー', frame: 'コンボ', arch: 'combo', ai: 'rush',
      hp: 420, atk: 75, rate: 2.0, pre: 0.3, range: 140, area: false, speed: 120,
      cost: 450, cd: 25, bounty: 120,
      abilities: [{ type: 'evolve', into: 'suikama', hits: 8, kills: 3 }],
      look: { shape: 'grape', color: '#9878f8', color2: '#4428bc', size: 1.3 },
      desc: 'ブドウ頭の 速攻キャラ。さいしょは もろい。こうげきは ゆっくり（2秒に1回）。こうげきを 8回 当てるか、敵を 3体 たおすと ゲージが たまり、体力 全回復で「スイカマー」に かくせいする（かべキャラに 3倍・状態異常 無効の 超大型）。' },
    { id: 'suikama', name: 'スイカマー', frame: '—', arch: 'combo', ai: 'bomb', hidden: true,
      hp: 4500, atk: 650, rate: 3.6, pre: 0.9, range: 150, area: false, speed: 34, kb: 2,
      cost: 1500, cd: 99, bounty: 600, tags: ['big'],
      abilities: [{ type: 'strong', tag: 'wall', mult: 3 }, { type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'suika', color: '#00a800', color2: '#005800', size: 2.6 },
      desc: 'ブビウマーが かくせいした すがた。スイカ頭の ムキムキの化け物。近くの敵に 激重の一撃。かべキャラには3倍ダメージ。鈍足・停止・弱体・ふっとばしが効かない。' },
    { id: 'kaichou', name: '朝のシャークを壊したい団体の会長', frame: 'ディフェンス', arch: 'ctrl', ai: 'dps',
      hp: 1500, atk: 200, rate: 1.8, pre: 0.35, range: 170, area: false, speed: 50, kb: 3,
      cost: 1600, cd: 35, bounty: 400,
      abilities: [{ type: 'costDown', by: 'disrupt', per: 5, min: 450 }, { type: 'breakAura', radius: 350, mult: 1.6 }],
      look: { shape: 'human', color: '#bcbcbc', color2: '#fcfcfc', color3: '#ac7c00', hair: 'curly', face: 'megane', noShade: true, eye: '#503000', size: 1.35 },
      desc: 'ディフェンスの フィニッシャー。味方が 妨害（鈍足・停止・弱体・ふっとばし）を 当てるたびに 5 安くなる（さいてい 450。出すと カウントは 0に もどる）。場に いる間、まわりの 味方が 妨害中の 敵に 与える ダメージが 1.6倍。' },

    { id: 'taro', name: 'たろうきしゃ', frame: 'スタミナ', arch: 'ramp', ai: 'siege',
      hp: 2600, atk: 260, rate: 2.4, pre: 0.6, range: 150, area: false, speed: 70, kb: 5,
      cost: 900, cd: 40, tags: ['big'],
      abilities: [{ type: 'trip', away: 30 }],
      look: { shape: 'panda', color: '#fcfcfc', color2: '#bcbcbc', size: 1.6 },
      desc: 'パンダの 記者。出ると 方向を まちがえて うしろへ 走っていき、どこかへ 行ってしまう…。' },

    // ---------------- しんか（試合中に 大豆を はらって かわる すがた。デッキには 入れられない） ----------------
    //   evoFrom … しんか前の キャラ。しんかすると、つぎに 出す ぶんから この すがたに なる
    { id: 'onidaizuhei', name: 'おにだいずへい', frame: 'しんか', arch: 'neutral', ai: 'fodder', hidden: true, evoFrom: 'daizuhei',
      hp: 160, atk: 45, rate: 1.2, pre: 0.27, range: 140, area: false, speed: 65,
      cost: 70, cd: 2, tags: ['small'],
      abilities: [{ type: 'explode', dmg: 80, radius: 130, fwd: 100 }],
      look: { shape: 'bean', color: '#e04020', color2: '#901800', horns: true, size: 1 },
      desc: 'おにの ちからに めざめた だいずへい。攻撃は 2倍いじょうに なったが 体は もろい。たおれると その場で ばくはつして、まわりの 敵に ダメージ。' },
    { id: 'bashmame', name: 'バッシュまめ', frame: 'しんか', arch: 'neutral', ai: 'wall', hidden: true, evoFrom: 'kabemame',
      hp: 520, atk: 25, rate: 1.6, pre: 0.3, range: 110, area: false, speed: 45,
      cost: 150, cd: 4, tags: ['wall'],
      abilities: [{ type: 'knock', chance: 0.3 }],
      look: { shape: 'wall', color: '#f0a050', color2: '#b85c20', prop: 'bash', size: 1.25 },
      desc: 'トゲつきの 大たてを かまえた かべまめ。まもりは すこし うすく なったが、たてで なぐりつけ、30%で 敵を のけぞらせて 前線を 押しかえす。' },
    { id: 'ohnooni', name: 'Oh no おに', frame: 'しんか', arch: 'neutral', ai: 'dps', hidden: true, evoFrom: 'onooni',
      hp: 330, atk: 60, rate: 1.5, pre: 0.3, range: 460, area: false, speed: 75,
      cost: 240, cd: 4.5,
      abilities: [{ type: 'front', stop: 150 }, { type: 'farTarget' }],
      look: { shape: 'oni', color: '#6844fc', color2: '#3c1c9c', prop: 'axe', size: 1.15 },
      desc: '「Oh no！」と さけびながら おのを ぶん投げる おに。前線まで 歩いていって、遠くの 敵（いちばん うしろ）を ねらう。後衛の 砲台を つぶすのが とくい。攻撃は おそめ。' },
    { id: 'turretmame', name: 'タレットまめ', frame: 'しんか', arch: 'neutral', ai: 'ranged', hidden: true, evoFrom: 'noppo',
      hp: 1500, atk: 60, rate: 0.4, pre: 0.1, range: 320, area: false, speed: 35, kb: 0,
      cost: 540, cd: 13,
      abilities: [{ type: 'front', stop: 160 }],
      look: { shape: 'turret', color: '#9cac4c', color2: '#4c5c1c', size: 1.2 },
      desc: '銃を かまえた 砲台まめ。前線まで 出て 動かない 壁に なり、1体ずつ 連射する。のけぞらない。はんい攻撃は できなくなった。' },
    { id: 'shouhisha', name: 'しょうひしゃけんゆう', frame: 'しんか', arch: 'neutral', ai: 'rush', hidden: true, evoFrom: 'yuniyuni',
      hp: 450, atk: 20, rate: 0.35, pre: 0.1, range: 140, area: false, speed: 210, kb: 4,
      cost: 480, cd: 8,
      abilities: [{ type: 'leap', chance: 0.4, cd: 4, over: 240 }],
      look: { shape: 'unihuman', color: '#fcfcfc', color2: '#181818', size: 1.2 },
      desc: '黒シャツに サングラスの ユニコーン。とりたて屋に なった。攻撃は よわく なったが、敵に ぶつかると 40%で 前線を とびこえて おくへ 走りこむ。' },
    { id: 'nkyoudai', name: 'だいず5きょうだい', frame: 'しんか', arch: 'beat', ai: 'swarm', hidden: true, evoFrom: 'sankyoudai',
      hp: 120, atk: 17, rate: 0.9, pre: 0.15, range: 120, area: false, speed: 130,
      cost: 260, cd: 3, bounty: 12, tags: ['small'],
      abilities: [{ type: 'swarm', n: 5 }],
      look: { shape: 'bean', color: '#f6b26b', color2: '#c87533', prop: 'band', size: 0.75 },
      desc: 'きょうだいが ふえた。5ひき 同時に 出てくる。そのぶん 値段も 高い。' },
    { id: 'kanekame', name: 'かねかめ', frame: 'しんか', arch: 'ramp', ai: 'econ', hidden: true, evoFrom: 'kanezuru',
      hp: 750, atk: 0, rate: 1, pre: 0.2, range: 70, area: false, speed: 22,
      cost: 180, cd: 12,
      abilities: [{ type: 'income', perSec: 2.5 }, { type: 'limit', n: 3 }],
      look: { shape: 'turtle', color: '#58b858', color2: '#ac7c00', prop: 'goen', size: 1.2 },
      desc: '五円玉を くわえた 亀。鶴は 千年、亀は 万年。前線まで のそのそ 歩いて、甲らで 壁に なる。場にいる間、大豆+2.5/秒（3体まで）。たおされると かせぎも 止まる。' },
    { id: 'daizumond', name: 'ダイズモンド', frame: 'しんか', arch: 'ramp', ai: 'econ', hidden: true, evoFrom: 'kinnodaizu',
      hp: 1300, atk: 15, rate: 1.2, pre: 0.25, range: 140, area: false, speed: 40,
      cost: 320, cd: 15,
      abilities: [{ type: 'taunt' }],
      look: { shape: 'gem', color: '#a4e4fc', color2: '#3cbcfc', hi: '#fcfcfc', prop: 'shield', size: 1.1 },
      desc: 'みがかれて ダイヤに なった きんのだいず。大豆を ふやす ちからは なくなったが、とても かたい。近くの 敵の 攻撃を ひきつけて 味方を かばう。' },
    { id: 'mss5rosm', name: 'MSS5ROSM', frame: 'しんか', arch: 'ctrl', ai: 'bomb', hidden: true, evoFrom: 'maa',
      hp: 3800, atk: 70, rate: 2.4, pre: 0.7, range: 280, area: true, speed: 30, kb: 2,
      cost: 1500, cd: 45, bounty: 450, tags: ['big'],
      abilities: [{ type: 'weaken', chance: 1, dur: 6, mult: 0.4 }],
      look: { shape: 'mushman', color: '#9c9c9c', color2: '#005800', color3: '#00a800', hi: '#bcbcbc', size: 2.6 },
      desc: 'マッドサイエンティスト 小学5年生に 理科を 教える スーパーマー。キノコの アフロの 超大型に へんしん。はんい攻撃で 当たった 敵の 攻撃力を 6秒間 40%に する。値段は 大きく 上がる。' },
    { id: 'pappara', name: 'パッパラパリピ', frame: 'しんか', arch: 'beat', ai: 'swarm', hidden: true, evoFrom: 'broccoli',
      hp: 260, atk: 15, rate: 1.1, pre: 0.25, range: 130, area: false, speed: 70,
      cost: 90, cd: 3, tags: ['small', 'broco'],
      abilities: [{ type: 'crowdGuard', radius: 260, per: 0.07, max: 0.6 }],
      look: { shape: 'broco', color: '#f878f8', color2: '#f8b800', face: 'sunglasses', size: 1 },
      desc: 'フィーバーして パリピに なった ブロコリー。攻撃は すこし よわく なったが、まわりに 味方が 多いほど うける ダメージが へる（1体ごとに -7%、さいだい -60%）。' },
    { id: 'mottekete', name: 'もってけてけ', frame: 'しんか', arch: 'neutral', ai: 'dps', hidden: true, evoFrom: 'kinkoban',
      hp: 300, atk: 90, rate: 1.0, pre: 0.25, range: 150, area: true, speed: 45,
      cost: 250, cd: 20,
      abilities: [{ type: 'payAtk', cost: 45, weak: 0.15 }],
      look: { shape: 'safeGhost', color: '#d8f0fc', color2: '#7cb8e8', fly: true, size: 1.1 },
      desc: '金庫が あけっぱなしに なって ゆうれいに なった きんこばん。大豆を ばらまいて こうげきする。1回ごとに 大豆45を つかい、とても 強い はんい攻撃（大豆が ないと ほとんど ダメージが 出ない）。体は もろい。' },
    { id: 'bucho2', name: 'ぶちょー', frame: 'しんか', arch: 'combo', ai: 'reset', hidden: true, evoFrom: 'bucho',
      hp: 150, atk: 15, rate: 1.2, pre: 0.25, range: 130, area: false, speed: 110,
      cost: 100, cd: 40, tags: ['small'],
      abilities: [{ type: 'resetRight', left: true }],
      look: { shape: 'human', color: '#ac7c00', color2: '#f0f0f0', color3: '#503000', hair: 'curly', beanie: true, wave: true, mouth: 'open', noShade: true, eye: '#000000', size: 1 },
      desc: 'ブチョーが しんか。こんどは 左どなり（ひとつ前の 番号）の キャラの 再生産を すぐ 終わらせる（大豆は いる）。いちばん左に おくと 何も おきない。' },
    { id: 'obuchikin', name: 'パンプ・おぶちキン', frame: 'しんか', arch: 'combo', ai: 'support', hidden: true, evoFrom: 'toomegane',
      hp: 160, atk: 0, rate: 1, pre: 0.2, range: 200, area: false, speed: 80,
      cost: 100, cd: 15,
      abilities: [{ type: 'era', radius: 240, every: 12 }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#0000bc', color3: '#7c7c7c', hair: 'sides', grin: true, headset: true, tie: true, wave: true, size: 0.95 },
      desc: '元号を 発表する 動画投稿者。パンプアップ（強化）担当（スーツに ヘッドセット）。某バンドとは 関係ない。12秒ごとに「新しい元号は〇〇であります」と ランダムな 熟語を たての 額縁で かかげ、まわりの 味方に 効果。さいしょは「平静」。平静：射程アップ・のけぞりを ときどき むしする。伐殺：射程ダウン・攻撃で ときどき 敵を のけぞらせる。鬼大豆（レア）：のけぞりを ときどき むし＋攻撃で ときどき 敵を のけぞらせる。安いが 思いどおりには ならない。' },
    { id: 'chokky', name: 'ちょっきー', frame: 'しんか', arch: 'ramp', ai: 'bigwall', hidden: true, evoFrom: 'kanisoi',
      hp: 900, atk: 40, rate: 2.2, pre: 0.5, range: 260, area: true, speed: 35, kb: 2,
      cost: 950, cd: 20,
      abilities: [{ type: 'root' }, { type: 'knock', chance: 0.6 }, { type: 'shout', text: 'チュンチャーン！！' }],
      look: { shape: 'thaicrab', color: '#d82800', color2: '#881400', size: 1.2 },
      desc: 'かにそいが タイで しゅぎょうして しんか。金の かんむりを かぶった 小さな カニ。もろく なったが、前線で いったん 止まると そこに すわりこんで 動かない。「チュンチャーン！！」と さけんで、はんいの 敵 ひとりひとりを 60%で のけぞらせる。押しこみの せんもんか。' },
    { id: 'kusogaki', name: 'くそガキまめ', frame: 'しんか', arch: 'ctrl', ai: 'wall', hidden: true, evoFrom: 'ishigaki',
      hp: 1100, atk: 8, rate: 2, pre: 0.3, range: 110, area: false, speed: 65, kb: 4,
      cost: 380, cd: 10, tags: ['wall'],
      abilities: [{ type: 'leap', chance: 0.6, cd: 6, over: 320 }],
      look: { shape: 'brat', color: '#f2d27a', color2: '#d9a441', prop: 'lid', size: 1.2 },
      desc: 'なべの ふたを 盾に した くそガキ。いしがきまめより もろいが 足が はやい。敵に ぶつかると 60%で 前線を とびこえて、あいての 後衛の まえに 立ちふさがる（後衛が 前に 出てこられない）。' },
    { id: 'chokkingyo', name: 'ちょっきんぎょ', frame: 'しんか', arch: 'ramp', ai: 'econ', hidden: true, evoFrom: 'chokkinbako',
      hp: 260, atk: 10, rate: 1.5, pre: 0.3, range: 120, area: false, speed: 40,
      cost: 300, cd: 20,
      abilities: [{ type: 'overCap', mult: 3 }],
      look: { shape: 'goldfish', color: '#f85800', color2: '#fcfcfc', fly: true, size: 1.05 },
      desc: 'ネーミングが だいぶ あやしい 金魚。さいふの 上限を ふやす ちからは なくなったが、場に いる間、大豆を さいふの 上限の 3倍まで ためられる（たおされると、上限を こえた ぶんは へらないが、たまらなく なる）。' },
    { id: 'superintel', name: 'すーぱーいんてりじぇんす', frame: 'しんか', arch: 'beat', ai: 'support', hidden: true, evoFrom: 'interimegane',
      hp: 240, atk: 20, rate: 1.2, pre: 0.25, range: 300, area: false, speed: 35, tags: ['saru'],
      cost: 240, cd: 30,
      abilities: [{ type: 'brainBoost', dur: 12, cd: 1.5 }],
      look: { shape: 'monkeyS', color: '#ac7c00', color2: '#503000', prop: 'brainpc', size: 1 },
      desc: '脳に コンピュータを 移植された サル。場に いる間の 再生産アップは なくなったが、出た しゅんかんから 12秒間、味方 ぜんいんの 再生産が 2.5倍速に なる。自分の 再生産は 長い。' },
    { id: 'kenken', name: 'けんけん', frame: 'しんか', arch: 'combo', ai: 'dig', hidden: true, evoFrom: 'inu',
      hp: 320, atk: 0, rate: 1, pre: 0.2, range: 180, area: false, speed: 80, kb: 2,
      cost: 150, cd: 12,
      abilities: [{ type: 'dig', every: 12 }, { type: 'limit', n: 2 }],
      look: { shape: 'dogman', color: '#fca044', color2: '#e45c10', prop: 'shovel', size: 1 },
      desc: '「いぬ」とは べつじん。ちゃんとした いぬ。玉は なげられないが、前線で 止まると 地面を ほって 12秒ごとに 玉を 1こ ほりあてる（ここほれけんけん）。もろいので 壁で まもろう。玉が 7こ そろったら、このボタンで ねがいを かなえられる。場に 2ひきまで。' },
    { id: 'desurura', name: 'デスルーラまめ', frame: 'しんか', arch: 'combo', ai: 'support', hidden: true, evoFrom: 'warpmame',
      hp: 380, atk: 35, rate: 1.5, pre: 0.3, range: 380, area: false, speed: 55, kb: 2,
      cost: 250, cd: 30,
      abilities: [{ type: 'revive', chance: 0.3 }, { type: 'limit', n: 1 }],
      look: { shape: 'bean', color: '#d8b8f8', color2: '#a080d0', prop: 'coffin', size: 1 },
      desc: 'かんおけを せおった 後衛の まめ。ゲートには ならない。場に いる間、たおれた キャラは 敵も 味方も 30%で 自分の 城で ふっかつする（全回復）。' },
    { id: 'hiroshi', name: 'ひろし', frame: 'しんか', arch: 'ctrl', ai: 'dps', hidden: true, evoFrom: 'kaichou',
      hp: 1100, atk: 150, rate: 1.8, pre: 0.35, range: 200, area: true, speed: 50, kb: 3,
      cost: 1300, cd: 35, bounty: 300,
      abilities: [{ type: 'costDown', by: 'disrupt', per: 5, min: 400 }, { type: 'breakAura', radius: 350, mult: 1.6 }, { type: 'chaos', chance: 0.35 }],
      look: { shape: 'human', color: '#bcbcbc', color2: '#fcfcfc', color3: '#ac7c00', hair: 'curly', face: 'megane', noShade: true, eye: '#503000', aura: 'digital', size: 1.35 },
      desc: 'デジタルな オーラを まとった 会長（会長と おなじ 人）。少し 安く、少し よわく なったが、はんい攻撃が 当たった 敵 ひとりひとりに 35%で ランダムな 妨害（鈍足・停止・弱体・ふっとばし）を ふりまく。妨害するほど 安くなる・妨害中の 敵に 大ダメージ は そのまま。' },
    { id: 'masuyo', name: 'コロシマスヨTV', frame: 'しんか', arch: 'ramp', ai: 'wall', hidden: true, evoFrom: 'shacho', evoLine: 'コロシマスヨTV ありますかー？',
      hp: 450, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 90,
      cost: 300, cd: 25,
      abilities: [{ type: 'tripod', pay: 300, rate: 75, plant: 430 }, { type: 'limit', n: 2 }],
      look: { shape: 'human', color: '#d8d8d8', color2: '#f8b800', color3: '#6844fc', hair: 'sides', eye: '#6844fc', mouth: 'open', prop: 'hammer', size: 1 },
      desc: '金づちを もった シャチョー。大金を はたいて 巨大な 三脚（上に スマホ）を たてる。前線の 手前で とまり、さいふの 大豆を 300 つかって 三脚を 組みたてる。三脚は かたい 壁に なり、こわれると 敵の ほうへ たおれて 下じきに なった 敵に 大ダメージ。ただし 組みたて中に 攻撃されると 味方の ほうへ たおれてくる。' },
    { id: 'sankyaku', name: '巨大三脚', frame: 'しんか', arch: 'ramp', ai: 'wall', hidden: true,
      hp: 2600, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 0, kb: 0,
      cost: 300, cd: 0,
      abilities: [{ type: 'tripodDone', len: 340, dmg: 900, back: 500 }, { type: 'immune', list: ['slow', 'stop', 'weaken', 'knock', 'poly'] }],
      look: { shape: 'tripod', color: '#7c7c7c', color2: '#000000', size: 1 },
      desc: 'コロシマスヨTVの 巨大な 三脚。かたい 壁。こわれると 敵の ほうへ たおれて、下じきに なった 敵に 900ダメージ。' },
    { id: 'gabriel', name: 'ガブリえる', frame: 'しんか', arch: 'combo', ai: 'dps', hidden: true, evoFrom: 'wanisoi',
      hp: 700, atk: 40, rate: 3, pre: 0.5, range: 320, area: false, speed: 60, kb: 3,
      cost: 500, cd: 22,
      abilities: [{ type: 'judge', pct: 0.04 }],
      mutter: { chance: 0.05, text: '我が名は だいてんし オニソエル…' },
      look: { shape: 'croc', color: '#58d854', color2: '#00a800', angel: true, size: 1.35 },
      desc: '天使に なった ワニ。中型。こうげきは 目の前の 敵ではなく、場に いる 敵の 中で いちばん 高い（コストの）キャラに 空から かみなりを おとす。体力の 4%ぶんの ダメージなので、大型ほど よく きく。' },
    { id: 'ichigoma', name: 'イチゴマー', frame: 'しんか', arch: 'ctrl', ai: 'wall', hidden: true, evoFrom: 'sakuranbima',
      hp: 1200, atk: 30, rate: 1.6, pre: 0.4, range: 140, area: false, speed: 45, kb: 2,
      cost: 480, cd: 20,
      abilities: [{ type: 'slow', chance: 1, dur: 3, mult: 0.35 }],
      look: { shape: 'strawman', color: '#f83800', color2: '#a81000', size: 1.3 },
      desc: 'イチゴの あたまの ムキムキな マー。かべ役。攻撃力は ひくいが、単体攻撃で 当たった 敵を かならず 3秒間「鈍足」にする。' },
    { id: 'shashark', name: 'シャシャシャシャーク', frame: 'しんか', arch: 'neutral', ai: 'antibig', hidden: true, evoFrom: 'shark',
      evoLine2: 'フレッシュアワニを 食べよう！',
      hp: 1400, atk: 150, rate: 1.5, pre: 0.35, range: 200, area: false, speed: 60, kb: 3,
      cost: 900, cd: 20, tags: ['shark', 'big'],
      abilities: [{ type: 'strong', tag: 'big', mult: 3 }],
      look: { shape: 'sharkUp', color: '#9c9cbc', color2: '#fcfcfc', size: 1.6 },
      desc: '朝のシャークの 顔と いえば この人。大型キャラに 3倍ダメージの まま、自分も 大型に なった（大型キラーに 弱くなる）。' },
    { id: 'karasu', name: 'カラス', frame: 'しんか', arch: 'combo', ai: 'rush', hidden: true, evoFrom: 'ahoraji',
      hp: 300, atk: 0, rate: 1, pre: 0.2, range: 120, area: false, speed: 150,
      cost: 280, cd: 30, tags: ['raji'],
      abilities: [{ type: 'carry', after: 1.5, radius: 280, over: 200, shuttle: true, rest: 10 }, { type: 'limit', n: 1 }],
      look: { shape: 'crowman', color: '#000000', color2: '#000000', size: 1 },
      desc: 'まっくろな カラスの 運び屋。アホラジより 高いが、足を くじかない。城の前で 味方を まって、近くの味方を つれて 相手の前線の 奥へ とび、おろしたら すぐ 城へ もどる。城で 10秒 やすんでから また はこぶ（くりかえし）。' },
    { id: 'nibansenji', name: 'にばんせんじ', frame: 'しんか', arch: 'combo', ai: 'support', hidden: true, evoFrom: 'sekkachi',
      hp: 220, atk: 0, rate: 1, pre: 0.2, range: 200, area: false, speed: 380,
      cost: 150, cd: 20,
      abilities: [{ type: 'hasteAura', radius: 320, spd: 2, hp: 0.8, atk: 0.15 }, { type: 'tail', gap: 60 }],
      look: { shape: 'bean', color: '#fce0a8', color2: '#ac7c00', prop: 'tea', size: 1 },
      desc: '二番煎じの お茶を もった 豆。はやりを おいかけて 目立とうと するが、センスが ないので ブームを おわらせてしまう。バフは いちばんやりと おなじ（足の速さ2倍・攻撃+15%・体力の上限80%）。でも 味方を おいこさないので、うしろから ずっと 援護できる。' },
    { id: 'kishidan', name: 'きしだん', frame: 'しんか', arch: 'beat', ai: 'support', hidden: true, evoFrom: 'ouendan',
      evoLine2: '夜露死苦!!',
      hp: 500, atk: 40, rate: 1.2, pre: 0.3, range: 140, area: false, speed: 95,
      cost: 300, cd: 15,
      abilities: [{ type: 'guts', radius: 320, chance: 0.35 }],
      look: { shape: 'regentBean', color: '#ffd966', color2: '#d4a017', color3: '#000000', size: 1 },
      desc: 'なんか ヤンキーっぽく なった おうえんだん。リーゼントが はえた 豆。応援は やめたが、まわりの 味方が たおれる 一撃を うけた とき 35%で こらえて 体力1で のこる（ひとり 1回まで）。' },
    { id: 'fukuramanai', name: 'ふくらまないふくろう', frame: 'しんか', arch: 'neutral', ai: 'dps', hidden: true, evoFrom: 'fukuramufukurou',
      hp: 260, atk: 65, rate: 1.8, pre: 0.5, range: 140, area: true, speed: 130, tags: ['small'],
      cost: 300, cd: 10,
      look: { shape: 'owl', color: '#8c8c8c', color2: '#e8e8e8', fly: true, noPuff: true, size: 1 },
      desc: 'ふくらむのを やめた ふくろう。もう じばく しない。いちげきは ずっと よわく なったが、たおれるまで はんい攻撃を つづける。' },
  ];

  // 編成画面のタブ（コストの重さ）
  NV.COST_TABS = [
    { k: 'all', label: 'ぜんぶ' },
    { k: 'light', label: 'かるい', sub: '〜249', min: 0, max: 249 },
    { k: 'mid', label: 'ふつう', sub: '250〜399', min: 250, max: 399 },
    { k: 'heavy', label: 'おもい', sub: '400〜999', min: 400, max: 999 },
    { k: 'super', label: 'ちょうおもい', sub: '1000〜', min: 1000, max: 1e9 },
  ];

  // へんせい画面の かんたん説明（こまかい 数字や しくみは「くわしく」で）
  const BRIEF = {
    onidaizuhei: 'おにの ちからに めざめた だいずへい。たおれると ばくはつ。',
    bashmame: 'トゲの たてで なぐる かべまめ。ときどき 敵を のけぞらせる。',
    ohnooni: 'おのを ぶん投げる おに。前に 出て、うしろの 敵を ねらう。',
    turretmame: '銃を かまえた 砲台まめ。前で 動かず 連射する。',
    shouhisha: '黒シャツの とりたて屋。ときどき 前線を とびこえる。',
    nkyoudai: '5ひきに ふえた きょうだい。',
    mss5rosm: 'マッドサイエンティスト 小学5年生に 理科を 教える スーパーマー。超大型。',
    fukuramanai: 'ふくらまなく なった ふくろう。じばく しない。',
    kusogaki: 'とびこえる くそガキ。あいての 後衛を ふさぐ。',
    chokkingyo: 'ネーミングが あやしい 金魚。上限を こえて ためられる。',
    superintel: '脳に コンピュータの サル。出ると しばらく 再生産 アップ。',
    pappara: 'フィーバー中の ブロコリー。なかまが 多いほど かたい。',
    kenken: 'ちゃんとした いぬ。前線で 玉を ほりあてる。',
    hiroshi: 'デジタルな 会長。ランダムな 妨害を ふりまく。',
    kishidan: '夜露死苦!! まわりの 味方が たおれずに こらえる。',
    karasu: '黒い フードの 運び屋。くりかえし はこぶ。',
    nibansenji: 'ブームを おわらせる 豆。うしろから バフ。',
    ichigoma: 'ムキムキの イチゴ。かならず 鈍足に する かべ。',
    shashark: '朝のシャークの 顔。大型キラーで 自分も 大型。',
    masuyo: 'ありますかー？ 巨大な 三脚を たてる。',
    sankyaku: 'たおれると あぶない 巨大な 三脚。',
    gabriel: '天使の ワニ。いちばん 高い 敵に かみなり。',
    desurura: 'かんおけを せおった まめ。たおれた キャラが 城で ふっかつ。',
    taro: 'パンダの 記者。方向を まちがえて どこかへ 行ってしまう。',
    mottekete: 'ゆうれいに なった 金庫。大豆を ばらまいて 大ダメージ。',
    bucho2: '左どなりの キャラを すぐ 出せる ぶちょー。',
    obuchikin: '元号を 発表する 動画投稿者。熟語で まわりに 効果。',
    chokky: 'すわりこんで チュンチャーン。敵を のけぞらせる。',
    kanekame: '五円玉を くわえた 亀。前線で かせぐ 壁。',
    daizumond: 'ダイヤに なった だいず。敵の 攻撃を ひきつける。',
    daizuhei: 'いちばん 基本の まめ兵。安くて すぐ 出せる。',
    kabemame: 'とにかく かたい 壁。うしろの 味方を まもる。',
    onooni: 'おのを ふり回す 小鬼。攻撃が 速い。',
    noppo: '足が とても 長い まめ。うしろから まとめて たたく。',
    yuniyuni: 'ものすごい 速さで かける ユニコーン。前線に 一番乗り。',
    sankyoudai: '3びき 同時に 出てくる 小さな だいず。数の 暴力。',
    ouendan: 'サングラスで 旗を ふって おうえん。まわりの 味方が 強くなる。',
    ouenoni: '出た しゅんかん 大だいこで おうえん！ 味方 ぜんいんが しばらく 強くなる。',
    onisoisama: '敵を すりぬけて 城へ 一直線。城に 大ダメージ。ちなみに 偽物。',
    goutou: '黒い キャップと サングラスの ジン。敵を たおすと 大豆を ぬすむ。',
    interimegane: 'コテコテの メガネの 小ザル。いるだけで 味方の 再生産が 速くなる。',
    broccoli: 'なかまが 多いほど 強くなる。ウイルスで ふやすと もっと 強い。',
    brocking: '攻撃は しない。ときどき ブロコリーを よびだす 王さま。',
    broblo: '当たった 敵を かならず のけぞらせる。',
    kanezuru: '五円玉を くわえた 鶴。城の前で 大豆を かせぐ。',
    chokkinbako: 'カニみたいな ちょきんばこ。出すと さいふが 大きくなる。本体は よわい。',
    kinnodaizu: 'いる 間、敵を たおして もらえる 大豆が ふえる。',
    shacho: '前線と 城を いったりきたりして 大豆を はこぶ。攻撃は しない。',
    kanisoi: 'だいず×カニの モンスター。分厚い 体で 前線を ささえる。ちょっきん！',
    awanizaru: '山のように 大きな サル。妨害が 効かない。',
    jiiya: 'クソデカ自転車に 乗った じいや。前線を つきぬけて 城を たたく。',
    seirai: 'アオラジの コスプレを した じじい。ラジが そろうと 安くなり、ラジも 安くする。',
    rainbowraji: '3枚羽の 虹色の 鳥。遠くの 敵に「きらめくはね」。',
    bakapan: '巨大で どうもうな チンパンジー。大岩を なげて 城を こわす。どこに 落ちるかは 岩まかせ。',
    ishigaki: '石垣のように かたい 超壁。とにかく 時間を かせぐ。',
    sakuranbima: 'サクランボの 形の キノコ。当たった 敵の 足を おそくする。',
    aoraji: '3枚羽の 青い 鳥。「ホフホフ」の 風で 敵を ふっとばす。',
    kooorioni: '遠くから 氷の つぶて。敵を 止める。',
    maa: '当たった 敵の 攻撃力を 下げる。',
    iyashi: '十字架を かかげて、まわりの 味方を 回復する。',
    tsurekaeru: 'かるくて 足の はやい カエル。弱った 味方を 城まで つれかえって 全回復させる。',
    napakabu: 'サルの なかまの 白い カブ。大豆で ひと勝負！ ぼうとうか、ぼうらくか…。',
    inu: 'なまえに はんして みどりの 龍。玉に なって 戦場へ。7こ あつめると ねがいを かなえる。',
    isha: 'ネズミてんちょうの 耳かじって 聴力 うしなわせた ネコに みみ かじられた ネズミてんちょうの 耳を 手術した 医者。',
    gshark: '青い 肌に 紺の モヒカン。敵を たおすと 相手の 大豆を もやす。',
    fshark: 'モヒカンの 大男。強力な 炎の 範囲攻撃。シャークが いるほど 安い。',
    shark: '大型キャラに 3倍ダメージ。',
    fukuramufukurou: '敵に 近づくと ぷくーっと ふくらんで 大爆発。',
    dancerraji: '足の 長い おどる ラジ。1回だけ たえて、たおすほど 強くなる。',
    tshark: '自分の 城が たたかれると、ときどき タダで 出てくる。',
    kinkoban: 'かたい 金庫の 盾。前線に いる間、大豆を ぬすまれない。',
    ahoraji: 'アホそうな ラジ。味方を つれて 前線を とびこえる。着地で 足を くじいて たおれる。',
    monomane: '近くの 味方の とくちょうを コピーして まわりに うつす ウイルス。',
    warpmame: '前線で ワープの ゲートに なる。でも 敵も つかえる。',
    romanhou: 'ロマン枠。味方の 体力を すって だいず砲を うつ ブロコリー。',
    toomegane: 'まわりの 味方の 射程を のばす。',
    sekkachi: 'やりを もった 大豆。とても 速い。まわりの 味方も 速くするが、すこし もろくなる。',
    metronome: 'メトロノームを もった ノーム。まわりの 味方の 攻撃が 速くなる。',
    ansatsu: '玄人向け。真っ黒な シャーク。タップした 相手を（味方でも！）遠くから ねらいうち。',
    hissatsu: 'ヒーローの かっこうを した ネズミ。ひっさつ技を 2倍に する。ゲージを つかうほど 安い（100%ぶん つかう）。',
    buta: 'スーツを 着た 二足歩行の ぶた。出ると さいふが タダで 1Lv 上がる。',
    wanisoi: 'ワニ。戦うほど ひっさつ技が たまる。',
    teitoku: '白い ブロコリーの 提督。銃で うった 敵を たまに カリフラーに してしまう。',
    kshark: 'キバを むきだしに した シャーク。出た しゅんかん「いかく」で 相手 全員の 攻撃ダウン。',
    bucho: '出た しゅんかん、右どなりの キャラが すぐ 出せる。',
    nezuten: 'ネコカフェを けいえい している ネズミの 店長。出ると ひっさつ技が まんたんに。',
    rendashi: 'ゲームの きょうたいを のせた 山車。味方の こうげきが 当たるたびに 大豆。',
    magma: '赤い 巨大な 龍。出ると 弱い キャラを 敵も 味方も ぜんぶ やく。こんでいるほど 安い。',
    fafa: '見た目は 超大型だが 強さは ひかえめ。味方が たおれるほど 安くなる。まわりの 敵の 足を おそくする。',
    bubiuma: 'ブドウ頭の 速攻キャラ。ゲージが たまると スイカマーに かくせい！',
    suikama: 'ブビウマーが かくせいした すがた。スイカ頭の ムキムキの 化け物。',
    kaichou: '妨害するほど 安くなる。妨害中の 敵に 大ダメージ。',
  };
  for (const u of NV.UNITS) u.brief = BRIEF[u.id] || u.sum || '';

  // 攻撃が 当たった時の 見た目と 音（キャラごと。なければ とくちょうから きめる）
  const HIT_STYLE = {
    fshark: 'fire', magma: 'fire', gshark: 'fire', kooorioni: 'ice', sakuranbima: 'goo', maa: 'goo',
    shark: 'slash', kshark: 'slash', onooni: 'slash', kanisoi: 'slash', ansatsu: 'shot', teitoku: 'shot',
    interimegane: 'shot', rendashi: 'zap', kaichou: 'zap', hiroshi: 'zap', gabriel: 'zap', rainbowraji: 'magic', yuniyuni: 'magic', dancerraji: 'magic',
    aoraji: 'wind', awanizaru: 'heavy', suikama: 'heavy', fafa: 'heavy', jiiya: 'heavy', onisoisama: 'heavy', bubiuma: 'goo',
    noppo: 'heavy', isha: 'shot', broblo: 'wind',
  };
  NV.hitStyle = def => {
    if (HIT_STYLE[def.id]) return HIT_STYLE[def.id];
    const ab = t => def.abilities.some(a => a.type === t);
    if (ab('burn')) return 'fire';
    if (ab('stop')) return 'ice';
    if (ab('slow') || ab('weaken')) return 'goo';
    if (ab('knock')) return 'wind';
    if (def.tags.includes('big') || def.atk >= 300) return 'heavy';
    if (def.range >= 280 && !def.area) return 'shot';
    return 'punch';
  };

  // 味方が たおれた時に たまる ひっさつゲージ（重さ＝コストの タブ ごと。ゲージ まんたんに たいする 割合）
  NV.DEATH_ULT = { light: 0.01, mid: 0.025, heavy: 0.05, super: 0.12 };
  NV.costTier = cost => (NV.COST_TABS.find(t => t.min != null && cost >= t.min && cost <= t.max) || { k: 'light' }).k;

  // バフの かさなりかた（ポケモンの ランク補正ふう）
  // 同じ ステータスの アップは、かけざんでは なく「もとの 値への たしざん」で かさなる。
  //   ×2 の バフなら 1つめ ×2 → 2つめ ×3 → 3つめ ×4 …（1回あたりの のびは +100% → +50% → +33% と へっていく）
  //   さいだいは もとの 4倍（ポケモンの +6段階 と おなじ）
  // へる ほう（体力上限ダウン・とうし半額・ねびき）は 2/(2+n) と おなじ 形で、かさねても 0 には ならない。
  NV.BUFF_MAX = 4;
  NV.buffMul = bonus => Math.max(0, Math.min(NV.BUFF_MAX, 1 + bonus));       // bonus = Σ(倍率−1)
  NV.buffPts = mult => mult - 1;
  NV.downMul = pts => 1 / (1 + Math.max(0, pts));                           // pts = Σ(1/倍率 − 1)
  NV.downPts = mult => 1 / Math.max(0.05, mult) - 1;

  // おすすめ編成（CPUもこれを使う）
  NV.PRESETS = [
    { id: 'bal', castle: 'futsuu', arch: 'neutral', name: 'きほんの5体', units: ['daizuhei', 'kabemame', 'onooni', 'noppo', 'yuniyuni'],
      desc: 'くせのない基本キャラと 普通の城。どの相手にも有利・不利がつきにくい。' },
    { id: 'beat', castle: 'moni',  arch: 'beat', name: 'ラッシュ',      units: ['sankyoudai', 'ouendan', 'ouenoni', 'onisoisama', 'onooni'],
      desc: 'だいずさんきょうだいの数と、おうえんで強くした攻撃でいっきに押す。' },
    { id: 'beat2', castle: 'hmarket', arch: 'beat', name: 'ごうとう速攻',  units: ['daizuhei', 'goutou', 'interimegane', 'yuniyuni', 'fukuramufukurou'],
      desc: 'すばやいキャラで城にとりつき、大豆をぬすんで相手の貯金をじゃまする。' },
    { id: 'broco', castle: 'broco', arch: 'beat', name: 'ブロコリー速攻', units: ['broccoli', 'brocking', 'broblo', 'ouendan', 'ouenoni'],
      desc: 'ブロコリーを増やして なかま強化。ブロブロ君のふっとばしで前線を押しこむ。' },
    { id: 'ramp', castle: 'pforest',  arch: 'ramp', name: '大巨人',        units: ['kabemame', 'kanezuru', 'chokkinbako', 'kanisoi', 'awanizaru'],
      desc: '壁で守りながら はたけを育て、アワニザルで押しつぶす。' },
    { id: 'ramp2', castle: 'rajipark', arch: 'ramp', name: '虹の鳥',        units: ['kabemame', 'kanezuru', 'chokkinbako', 'noppo', 'rainbowraji'],
      desc: 'はたけとちょっきんばこで貯めて、のっぽまめとレインボーラジで遠くから焼きはらう。' },
    { id: 'shacho', castle: 'shachoch', arch: 'ramp', name: 'シャチョー',   units: ['kabemame', 'kanezuru', 'shacho', 'chokkinbako', 'bakapan'],
      desc: 'シャチョーとかねづるで大豆をためこみ、バカパンで本拠地をうちぬく。' },
    { id: 'ctrl', castle: 'awani',  arch: 'ctrl', name: '鉄壁',          units: ['ishigaki', 'kinkoban', 'sakuranbima', 'noppo', 'kooorioni'],
      desc: 'いしがきまめと きんこばんの 二重の かべ。鈍足と 停止で 止めて、のっぽまめで たたく。' },
    { id: 'ctrl2', castle: 'asashark', arch: 'ctrl', name: '氷と毒',        units: ['kabemame', 'kooorioni', 'maa', 'onooni', 'shark'],
      desc: '停止と弱体で止めて、おのおにと シャークで たたく。大型にも 戦える型。' },
    { id: 'shark', castle: 'asashark', arch: 'ctrl', name: '炎のシャーク',  units: ['tshark', 'gshark', 'kshark', 'shark', 'fshark'],
      desc: 'シャークを 4種 ならべて、場の シャークの 数で 安くなった 炎のシャークを 出す。牙のシャークの いかくで 攻撃を おさえる。' },
    { id: 'combo1', castle: 'moni', arch: 'combo', name: '空から奇襲', units: ['ahoraji', 'yuniyuni', 'sekkachi', 'onooni', 'daizuhei'],
      desc: 'アホラジで ユニユニコーンちゃんと おのおにを 相手の前線の 奥へ はこぶ。いちばんやりで さらに 速く 強く。' },
    { id: 'seirai', castle: 'rajipark', arch: 'combo', name: 'ほんだせいらい', units: ['aoraji', 'dancerraji', 'ahoraji', 'seirai', 'rainbowraji'],
      desc: 'ラジを 3体 ならべて せいらいを 350で 出す。せいらいが いると ラジが 安くなり、レインボーラジまで 出しやすい。' },
    { id: 'combo2', castle: 'futsuu', arch: 'combo', name: '射程2倍砲台', units: ['kabemame', 'toomegane', 'noppo', 'metronome', 'daizuhei'],
      desc: 'ぼうえんきょうとで のっぽまめの 射程を 2倍に。めとろノームで 連射する。'},
    { id: 'bal2', castle: 'shiran', arch: 'neutral', name: 'たいさく型', units: ['daizuhei', 'kabemame', 'onooni', 'shark', 'kinkoban'],
      desc: '基本キャラに 大型対策のシャークと ぬすみ対策のきんこばん。' },
  ];


  // 名前を変えたキャラの古いID（保存済みの編成を引きつぐ）
  NV.ID_ALIAS = { kakeushi: 'yuniyuni', tokinokoe: 'ouenoni', chokinbako: 'chokkinbako', daidara: 'awanizaru', yowarase: 'maa',
    shirokuzushi: 'onisoisama', mamedorobou: 'goutou', tebayamame: 'interimegane', shuukaku: 'kanezuru',
    noroimame: 'sakuranbima', onitaiji: 'shark', bakudanmame: 'fukuramufukurou', tsuyomame: 'dancerraji', suikama: 'bubiuma' };
  NV.fixId = id => NV.ID_ALIAS[id] || id;

  // ---- 城（5体＋城ひとつで1デッキ） ----
  //   ult … ひっさつ技（charge 秒で ゲージ100%。100%で 使える）
  //   sup … 超ひっさつ技（ゲージを 200%まで ためると 使える。ult の 数字を うわがき）
  //   ev  … 城の とくい（とうしさき）2つ。とうしの たびに「さいふ」か この2つの どれかを えらんで 1Lv 上げる（NV.EV）
  NV.CASTLES = [
    { id: 'futsuu', style: 'castle', name: '普通の城', arch: 'neutral', color: '#a81000',
      ult: { type: 'cannon', name: 'だいず砲', charge: 50, dmg: 250, range: 1200,
             desc: '城から 大砲をうって、近くの敵に250ダメージ＋ふっとばす（大型は ふっとばない）。射程を うんと のばすと 相手の城にも とどく。' },
      sup: { name: '超だいず砲', dmg: 400, range: 1800, desc: '城から ずっと 遠くまで とどく 大砲で、敵に 400ダメージ＋ふっとばす。' },
      ev: ['atk', 'cd'] },
    { id: 'broco', style: 'tree', name: 'ブロコリー城', arch: 'beat', color: '#00a800',
      ult: { type: 'rally', name: 'ブロコリー大行進', charge: 55, atk: 0.3, spd: 0.5, dur: 8, unit: 'broccoli', n: 10,
             desc: '味方全員 攻撃+30%・速さ+50%（8秒）。さらにブロコリーが10体出てくる。' },
      sup: { name: 'ブロコリー大進撃', atk: 0.6, dur: 12, n: 18, desc: '味方全員 攻撃+60%・速さ+50%（12秒）。ブロコリーが 18体 出てくる。' },
      ev: ['cd', 'spd'] },
    { id: 'moni', style: 'building', name: 'モニ社オフィス', arch: 'beat', color: '#7c7c7c',
      ult: { type: 'overtime', name: 'ざんぎょう命令', charge: 50, dur: 10, inc: 0.5, rate: 1.6,
             desc: '全キャラの再生産が すぐ終わる。10秒間 味方 全員の 攻撃が 1.6倍速・大豆のたまる速さ+50%。' },
      sup: { name: '徹夜命令', dur: 20, inc: 1, rate: 2, desc: '全キャラの 再生産が すぐ 終わる。20秒間 攻撃が 2倍速・大豆の たまる 速さ 2倍。' },
      ev: ['spd', 'ult'] },
    { id: 'hmarket', style: 'building', name: 'H国市場', arch: 'beat', color: '#e45c10',
      ult: { type: 'sale', name: '大売り出し', charge: 50, dur: 12, pct: 0.5, cdx: 2.5,
             desc: '12秒間 召喚コストが半額。その間 再生産も 2.5倍速。' },
      sup: { name: '閉店セール', dur: 15, pct: 0.75, cdx: 4, desc: '15秒間 召喚コストが 4分の1。その間 再生産も 4倍速。' },
      ev: ['bounty', 'cd'] },
    { id: 'shachoch', style: 'tower', name: 'シャチョーチャンネル', arch: 'ramp', color: '#6844fc',
      ult: { type: 'superchat', name: 'スパチャの嵐', charge: 75, pct: 0.3, inv: 1, n: 8, dmg: 50, radius: 80,
             desc: 'すぐに 大豆が さいふ上限の30% ふえて、さいふLv+1。さらに 投げ銭8こが 敵に ふりそそぐ（1こ50ダメージ・はんい）。' },
      sup: { name: '伝説の神回', pct: 0.6, inv: 2, n: 20, dmg: 70, desc: '大豆が さいふ上限の60% ふえて、さいふLv+2。投げ銭20こが 敵に ふりそそぐ。' },
      ev: ['inc', 'ult'] },
    { id: 'pforest', style: 'tree', name: 'P国原生林', arch: 'ramp', color: '#005800',
      ult: { type: 'heal', name: '森のめぐみ', charge: 70, pct: 1, base: 1200, guard: 0.5, dur: 8,
             desc: '味方全員の体力を 全回復し、城を1200回復。8秒間 味方が 受ける ダメージ半分。' },
      sup: { name: '世界樹のめぐみ', base: 3000, guard: 0.7, dur: 15, desc: '味方全員を 全回復し、城を3000回復。15秒間 味方が 受ける ダメージ70%カット。' },
      ev: ['atk', 'def'] },
    { id: 'rajipark', style: 'tower', name: 'ラジふれあいパーク', arch: 'ramp', color: '#f878f8',
      ult: { type: 'flock', name: 'ラジの大群', charge: 65, dmg: 250, slow: 3,
             desc: '敵全員に250ダメージ＋3秒間 鈍足。' },
      sup: { name: 'ラジの大移動', dmg: 600, slow: 7, desc: '敵全員に600ダメージ＋7秒間 鈍足。' },
      ev: ['inc', 'cd'] },
    { id: 'awani', style: 'castle', name: 'アワニ湾', arch: 'ctrl', color: '#0058f8',
      ult: { type: 'wave', name: '大津波', charge: 55, dmg: 150,
             desc: '敵全員を ふっとばして150ダメージ（大型は ふっとばない）。' },
      sup: { name: '超大津波', dmg: 300, push: 380, big: true, desc: '敵全員を 大型も ふくめて 大きく ふっとばして 300ダメージ。' },
      ev: ['def', 'bounty'] },
    { id: 'asashark', style: 'building', name: '朝のシャーク本社', arch: 'ctrl', color: '#0000bc',
      ult: { type: 'freeze', name: '朝礼', charge: 65, dur: 5, vuln: 2,
             desc: '敵全員を5秒間 停止（大型は 半分）。止まっている 間、敵が 受ける ダメージ2倍。' },
      sup: { name: '全社朝礼', dur: 8, vuln: 2, big: true, desc: '敵全員を 8秒間 停止（大型も）。止まっている 間、敵が 受ける ダメージ2倍。' },
      ev: ['atk', 'ult'] },
    { id: 'shisou', style: 'tower', name: 'おにそ思想塔', arch: 'ctrl', color: '#d800cc',
      ult: { type: 'missile', name: 'おにそミサイル', charge: 80, n: 4, dmg: 160, radius: 110,
             desc: 'ミサイル4発が 敵の いる場所に ランダムに 落ちる（1発160ダメージ・はんい）。かたまっている所ほど 何発も 当たる。' },
      sup: { name: 'おにそミサイル総攻撃', n: 10, dmg: 180, desc: 'ミサイル10発が 敵の いる場所に ランダムに 落ちる（1発180ダメージ・はんい）。' },
      ev: ['def', 'ult'] },
    { id: 'shiran', style: 'building', name: 'シラン市庁舎', arch: 'neutral', color: '#9878f8',
      ult: { type: 'decree', name: '非常事態宣言', charge: 65, dur: 10, atk: 0.4, slow: 0.4, lock: 9,
             desc: '10秒間 味方の攻撃+40%・敵の速さ-40%。さらに 9秒間 相手は キャラを 出せない（外出禁止）。' },
      sup: { name: '戒厳令', dur: 15, atk: 0.7, slow: 0.6, lock: 15, desc: '15秒間 味方の攻撃+70%・敵の速さ-60%。15秒間 相手は キャラを 出せない。' },
      ev: ['def', 'cd'] },
  ];
  NV.CASTLE_INDEX = {};
  NV.CASTLES.forEach((c, i) => { c.idx = i; NV.CASTLE_INDEX[c.id] = c; });

  // とうしさき（努力値）。per は 1Lvごとの のび（たしざんで かさなる）
  NV.EV = {
    wallet: { name: 'さいふ',   icon: 'bean',   what: '大豆の たまる はやさ・さいふの 大きさ' },
    atk:    { name: 'こうげき', icon: 'sword',  per: 0.10, what: 'みかたの 攻撃' },
    def:    { name: 'まもり',   icon: 'shield', per: 0.07, what: 'みかたが うける ダメージ', minus: true },
    cd:     { name: 'さいせい', icon: 'clock',  per: 0.15, what: 'さいせいさんの はやさ' },
    spd:    { name: 'あし',     icon: 'dash',   per: 0.12, what: 'みかたの 足' },
    ult:    { name: 'ひっさつ', icon: 'bolt',   per: 0.20, what: 'ひっさつゲージの たまる はやさ' },
    inc:    { name: 'かせぎ',   icon: 'sprout', per: 0.12, what: '大豆の たまる はやさ' },
    bounty: { name: 'げきは',   icon: 'coin',   per: 0.25, what: '敵を たおして もらえる 大豆' },
  };
  // その城の とうしさき 3つ（いつも さいふ ＋ 城の とくい 2つ）
  NV.evKeys = cs => ['wallet'].concat(cs.ev || []);
  // Lv が 上がるほど 1Lvぶんの のびが 大きくなる（Lv1 ×1 → Lv5 で ×7。ひとつに しぼると とくに 強い）
  NV.evScale = lv => lv + 0.1 * lv * (lv - 1);
  NV.evVal = (k, lv) => (NV.EV[k].per || 0) * NV.evScale(lv);
  // 効果の 数字（+22% / -14%）と 文
  NV.evPct = (k, lv) => (NV.EV[k].minus ? '-' : '+') + Math.round(NV.evVal(k, lv) * 100) + '%';
  NV.evText = (k, lv) => NV.EV[k].what + ' ' + NV.evPct(k, Math.max(1, lv));

  // ---- ひとことで わかる 特徴（一覧・対戦中に出す） ----
  const SUM = {
    onidaizuhei: '攻撃2倍・もろい。たおれると ばくはつ', bashmame: 'なぐって 30%で のけぞらせる 壁', ohnooni: '前に 出て いちばん うしろの 敵を ねらう',
    turretmame: '前に 出て 動かない 連射砲台', shouhisha: 'ときどき 前線を とびこえる', nkyoudai: '5ひき 同時に 出る（値段アップ）',
    kanekame: '前線で かせぐ 壁', daizumond: '近くの 敵の 攻撃を ひきつける',
    mss5rosm: '超大型。はんい攻撃で 弱体化', fukuramanai: 'じばくしない。はんい攻撃を つづける',
    pappara: 'なかまが 多いほど うける ダメージが へる', mottekete: '大豆を つかって 超火力の はんい攻撃', bucho2: '出ると 左どなりが すぐ 出せる',
    obuchikin: '12秒ごとに 熟語で まわりに 効果（平静・伐殺・鬼大豆）', chokky: 'すわりこんで はんいの 敵を のけぞらせる',
    kusogaki: '前線を とびこえて 後衛を ふさぐ 盾', taro: '方向を まちがえて どこかへ 行ってしまう', kenken: '前線で 12秒ごとに 玉を ほりあてる（7こで ねがい）', ichigoma: '単体攻撃で かならず 鈍足に する かべ', kishidan: 'まわりの 味方が 35%で たおれる 一撃を こらえる', karasu: '城と 前線の 奥を おうふくして 味方を はこぶ', nibansenji: 'いちばんやりの バフで 味方を おいこさない', shashark: '大型に 3倍ダメージ。自分も 大型', hiroshi: '当たった 敵に ランダムな 妨害を ふりまく', masuyo: '大豆で 巨大三脚を たてる。こわれると 敵に たおれる', gabriel: 'いちばん 高い 敵に 空から かみなり（体力の 4%）', desurura: 'たおれた キャラが 敵も 味方も 30%で 城で ふっかつ', chokkingyo: '場に いる間 さいふの 上限の 3倍まで ためられる', superintel: '出ると 12秒 味方の 再生産 2.5倍速',
    daizuhei: '安くて すぐ出せる 基本の兵', kabemame: '安くて かたい 壁', onooni: '攻撃が速い アタッカー',
    noppo: 'うしろから 範囲攻撃', yuniyuni: 'とても速い 突撃役', sankyoudai: '3びき 同時に 出る',
    ouendan: 'まわりの味方を 強くする', ouenoni: '出たとき 味方全員を 強くする', onisoisama: '敵を すりぬけて 城をねらう',
    goutou: 'たおした敵から 大豆を ぬすむ', interimegane: '味方の 再生産を 速くする', broccoli: 'なかまが 多いほど 強い',
    brocking: 'ブロコリーを よびだす 王さま', broblo: '敵を かならず のけぞらせる', kanezuru: '城の前で 大豆を かせぐ 鶴',
    chokkinbako: 'さいふを 大きくする', kinnodaizu: '撃破で もらえる 大豆が 2倍', shacho: '城と前線を 往復して 大豆を はこぶ',
    kanisoi: '分厚い体の 大型タンク', awanizaru: '山のような 超大型サル', rainbowraji: '遠くの敵に 3回ヒット',
    bakapan: '大岩で 城を こわす（出せば ほぼ 勝ち）', ishigaki: 'とにかく かたい 超壁', sakuranbima: '範囲攻撃で 敵を 鈍足に',
    aoraji: '風で 敵を ふっとばす', kooorioni: '遠くから 敵を 止める', maa: '範囲攻撃で 敵を 弱くする',
    iyashi: 'まわりの味方を 回復', gshark: 'たおした敵の 大豆を もやす',
    shark: '大型キャラに 3倍ダメージ', fukuramufukurou: '近づいて 大爆発', dancerraji: '1回たえて たおすたび 成長',
    tshark: '城が たたかれると 自動で出る', kinkoban: '前線で 大豆を まもる',
    jiiya: 'クソデカ自転車で 城へ つっこむ',
    ahoraji: '味方を つれて 前線を とびこえる', monomane: '近くの味方の とくちょうを コピーして 広める',
    warpmame: '城の前と 前線を つなぐ ゲート', romanhou: '味方の 体力で だいず砲を うつ ブロコリー', toomegane: 'まわりの 射程 2倍',
    sekkachi: 'とても速い。まわりを 速くする（すこし もろく）', metronome: 'まわりの 攻撃を 速くする', ansatsu: 'えらんだ 相手を ねらいうち',
    teitoku: '銃で 敵を カリフラーに かえる', karifura: 'すがたを かえられた キャラ',
    hissatsu: 'ゲージを つかって 安く出る。ひっさつ技を 2倍', buta: '出ると さいふ Lv+1', wanisoi: '戦うほど ひっさつ技が たまる',
    seirai: 'ラジ3体で 安くなる。ラジを 安くする', suikama: 'ブビウマーが かくせいした すがた', fshark: 'シャークが いるほど 安く 強い 炎の大男',
    kshark: '出ると 相手 全員の 攻撃ダウン', magma: 'こむほど 安い・出ると 弱い キャラを ぜんぶ やく', nezuten: '出ると ひっさつ技が まんたん', tsurekaeru: '弱った 味方を 城へ はこんで 全回復', napakabu: '大豆で ひと勝負（ぼうとう／ぼうらく）', isha: '出ると 味方の 妨害を ぜんぶ なおす', inu: '玉を 7こ あつめて ねがいを かなえる', rendashi: '味方の こうげき 1回ごとに 大豆', bucho: '出ると 右どなりが すぐ 出せる', fafa: '味方が たおれるほど 安い（タダまで）',
    bubiuma: 'ゲージが たまると スイカマーに かくせい', kaichou: '妨害するほど 安い。妨害中の敵に 大ダメージ',
  };

  // ---- 補助 ----
  NV.UNIT_INDEX = {};
  NV.UNITS.forEach((u, i) => {
    u.idx = i;
    u.sum = SUM[u.id] || '';
    u.tags = u.tags || [];
    u.abilities = u.abilities || [];
    if (u.bounty == null) u.bounty = Math.round(u.cost * NV.CONFIG.BOUNTY_RATE);
    // 攻撃力0でも、ふっとばし・もやす などの効果だけの攻撃をするキャラ
    u.attacks = u.atk > 0 || u.abilities.some(a => a.type === 'knock' || a.type === 'burn' || a.type === 'steal');
    NV.UNIT_INDEX[u.id] = u;
  });
  NV.ab = (def, type) => def.abilities.find(a => a.type === type) || null;
  // ひとこと（出た とき・たおれた ときに ときどき）。in：出た ときだけ ／ out：たおれた ときだけ ／ both：どちらも。{n}：敵の 数
  {
    const V = (t, w = 'both') => ({ t, w });
    const BUCHO = [V('ブッサ'), V('笑いもんになるぞ'), V('もっといい作戦もってこいや')];
    const TSURUKAME = V('かねのきれめが えんのきれめ');
    const RAJI = [V('ホフホフホフホフ')];
    const BROCO = [V('ぱっぱらぴー'), V('許すまじ')];
    const MAA = [V('お風呂入ってないのは誰と誰と誰？', 'in'), V('{n}人しかいないの？', 'in'), V('もういらない？')];
    const DAIZU = [V('へいへいへい'), V('へいへいへい ときには起こせよ むーぶめん'), V('そいそいそい'), V('そいそいそい ときには起こせよ むーぶめん')];
    const ONO = [V('Oh no'), V('Oh no パンアックス'), V('おの は アワニ語で おの'), V('おののけ'), V('おそれおののけ')];
    NV.VOICE = {
      bucho: BUCHO, bucho2: BUCHO,
      toomegane: [V('見えないものが見えちまった')],
      obuchikin: [V('ブサブサハローソイチューブ', 'in'), V('バーイ', 'out')],
      kanezuru: [V('つるはせんねん いきせんねん'), V('一生いっしょに いてくれや'), TSURUKAME],
      kanekame: [V('かめはまんねん ちゃいまんねん'), V('一升いっしょに のみましょや'), TSURUKAME],
      daizuhei: DAIZU, onidaizuhei: DAIZU,
      kabemame: [V('かべに なりたい'), V('あなたに会えた 幸せ感じて かべに なりたい'), V('かっこ悪くたっていい あなたと かべに なりたい')],
      onooni: ONO, ohnooni: ONO,
      gshark: [V('おれは ごうとうだぞ')],
      noppo: [V('でっきるかな でっきるかな'), V('かってるかな かってるかな')],
      kenken: [V('けんけんです', 'in')],
      superintel: [V('ぱん いず すーぱーいんてりじぇんす')],
      daizumond: [V('ダイズモンドだねー'), V('好きに暴れてるだけ 悪いことしてないよ')],
      kishidan: [V('俺んとこ 来ないか？', 'in'), V('あほー'), V('おはー', 'in'), V('ピリオドの 向こうへ…', 'out')],
      karasu: [V('カラスだよ', 'in'), V('カラス なぜなくの それは そういう たいせつ', 'in'), V('完全に負けた', 'out')],
      sankyoudai: [V('こんど生まれてくるときも 願いはそろって同じ房', 'out')],
      aoraji: RAJI, ahoraji: RAJI, dancerraji: RAJI, rainbowraji: RAJI,
      wanisoi: [V('ガブっと', 'in')],
      nezuten: [V('ピーヤッハー')],
      broccoli: BROCO, brocking: BROCO, romanhou: BROCO,
      fshark: [V('シャーク最高 ラジBAD'), V('運命の出会い、感じられたらと思います', 'in')],
      fafa: [V('どうもおひさしぶりです', 'in')],
      awanizaru: [V('アワニアワニアワニ'), V('アワニワー')],
      maa: MAA, sakuranbima: MAA, suikama: MAA, bubiuma: MAA,
    };
  }
  // いぬ・けんけん：玉を あつめて ねがいを かなえる キャラ
  NV.wishy = def => !!(def && (NV.ab(def, 'orb') || NV.ab(def, 'dig')));
  // しんか：しんか前の id → しんか後の キャラ
  NV.EVO = {};
  for (const u of NV.UNITS) if (u.evoFrom && NV.UNIT_INDEX[u.evoFrom]) NV.EVO[u.evoFrom] = u;
  NV.evoOf = def => def ? NV.EVO[def.id] || null : null;

  const pct = v => Math.round(v * 100) + '%';
  NV.tagName = t => ({ raji: 'ラジ', shark: 'シャーク', broco: 'ブロコリー', wall: 'かべキャラ', big: '大型' })[t] || t;
  // 値段が かわる キャラ
  NV.costDownShort = a => a.by === 'ult' ? 'ゲージで 安く' : a.by === 'foes' ? 'あいての 数で 安く' : a.by === 'all' ? 'キャラの 数で 安く' : a.need != null ? NV.tagName(a.tag) + a.need + '体で 安く' : a.by === 'tag' ? NV.tagName(a.tag) + 'で 安く' : a.by === 'deaths' ? 'たおれた数で 安く' : '妨害で 安く';
  // 召喚ボタンに 出す カウントの 名前
  NV.costDownLabel = a => a.by === 'ult' ? 'ゲージ' : a.by === 'foes' ? 'あいて' : a.by === 'all' ? 'キャラ' : a.by === 'tag' ? NV.tagName(a.tag) : a.by === 'deaths' ? 'たおれ' : 'ぼうがい';
  // 一覧・説明の 値段（安くなる キャラは「1500→300」）
  NV.costText = def => { const a = def.abilities.find(x => x.type === 'costDown'); return a ? def.cost + '→' + a.min : String(def.cost); };
  NV.costShort = def => def.cost + (def.abilities.some(x => x.type === 'costDown') ? '↓' : '');
  // 一覧用の短い能力名
  NV.abilityShort = function (def) {
    const out = [];
    for (const a of def.abilities) {
      const c = a.chance != null && a.chance < 1 ? pct(a.chance) : '';
      switch (a.type) {
        case 'slow': out.push('鈍足' + c); break;
        case 'stop': out.push('停止' + c); break;
        case 'weaken': out.push('弱体' + c); break;
        case 'knock': out.push(a.sure ? 'かくていのけぞり' : 'ふっとばし' + c); break;
        case 'pack': out.push('なかま強化'); break;
        case 'spawner': out.push('しょうかん'); break;
        case 'burn': out.push('大豆をへらす'); break;
        case 'guardMoney': out.push('大豆まもる'); break;
        case 'autoDeploy': out.push('自動出撃'); break;
        case 'commute': out.push('大豆はこび'); break;
        case 'baseSnipe': out.push('城ねらい'); break;
        case 'crit': out.push('かいしん' + c); break;
        case 'strong': out.push((a.tag === 'big' ? '大型' : a.tag === 'wall' ? 'かべ' : a.tag) + 'に' + a.mult + '倍'); break;
        case 'baseDmg': out.push('城に' + a.mult + '倍'); break;
        case 'steal': out.push('大豆ぬすみ'); break;
        case 'multiHit': out.push(a.n + 'かいヒット'); break;
        case 'ld': out.push(a.min >= 200 ? '遠方' : '近くに弱い'); break;
        case 'kamikaze': out.push('じばく'); break;
        case 'carry': out.push(a.shuttle ? 'おうふくで はこぶ' : 'はこぶ'); break;
        case 'tail': out.push('味方を おいこさない'); break;
        case 'guts': out.push('こんじょう'); break;
        case 'copy': out.push('コピー'); break;
        case 'portal': out.push('ワープ'); break;
        case 'roman': out.push('だいず砲'); break;
        case 'rangeAura': out.push('射程' + a.mult + '倍'); break;
        case 'hasteAura': out.push('速さ' + a.spd + '倍' + (a.atk ? '・攻撃+' + Math.round(a.atk * 100) + '%' : '') + '・体力' + Math.round(a.hp * 100) + '%'); break;
        case 'rateAura': out.push('攻撃' + a.mult + '倍速'); break;
        case 'assassin': out.push('暗殺'); break;
        case 'ultDouble': out.push('ひっさつ2倍'); break;
        case 'cheapInvest': out.push('とうし半額'); break;
        case 'ultCharge': out.push('ひっさつチャージ'); break;
        case 'polymorph': out.push('カリフラー化'); break;
        case 'costDown': out.push(NV.costDownShort(a)); break;
        case 'tagDiscount': out.push((a.tag === 'raji' ? 'ラジ' : a.tag) + Math.round(a.pct * 100) + '%引き'); break;
        case 'intimidate': out.push('いかく'); break;
        case 'resetRight': out.push((a.left ? '左' : '右') + 'どなり リセット'); break;
        case 'crowdGuard': out.push('なかまで かたく'); break;
        case 'payAtk': out.push('大豆で 攻撃'); break;
        case 'era': out.push('元号'); break;
        case 'root': out.push('すわりこみ'); break;
        case 'overCap': out.push('上限こえ'); break;
        case 'brainBoost': out.push('再生産ブースト'); break;
        case 'trip': out.push('まいご'); break;
        case 'chaos': out.push('ランダム妨害'); break;
        case 'tripod': out.push('三脚を たてる'); break;
        case 'tripodDone': out.push('たおれる'); break;
        case 'judge': out.push('てんばつ'); break;
        case 'dig': out.push('ここほれけんけん'); break;
        case 'revive': out.push('デスルーラ'); break;
        case 'investUp': out.push('さいふ+1'); break;
        case 'slowAura': out.push('まわり鈍足'); break;
        case 'breakAura': out.push('妨害中に' + a.mult + '倍'); break;
        case 'evolve': out.push('かくせい'); break;
        case 'magmaWipe': out.push('ブレスで 全体'); break;
        case 'aura': out.push('まわり強化'); break;
        case 'healAura': out.push('回復'); break;
        case 'hitIncome': out.push('こうげきで 大豆'); break;
        case 'ultFill': out.push('ひっさつ +100%'); break;
        case 'rescue': out.push('つれかえって 全回復'); break;
        case 'gamble': out.push('大豆で ひと勝負'); break;
        case 'cure': out.push('妨害を なおす'); break;
        case 'orb': out.push('玉 7こで ねがい'); break;
        case 'income': out.push('大豆+' + a.perSec + '/秒'); break;
        case 'discount': out.push('コスト減'); break;
        case 'cdBoost': out.push('再生産UP'); break;
        case 'bountyUp': out.push('撃破大豆×' + a.mult); break;
        case 'warcry': out.push('全体強化'); break;
        case 'bank': out.push('さいふUP'); break;
        case 'swarm': out.push(a.n + '体出撃'); break;
        case 'explode': out.push('倒れて爆発'); break;
        case 'front': out.push('前に出る'); break;
        case 'farTarget': out.push('うしろの敵ねらい'); break;
        case 'leap': out.push('とびこえ' + pct(a.chance)); break;
        case 'taunt': out.push('かばう'); break;
        case 'refund': out.push('大豆返却'); break;
        case 'ghost': out.push('すりぬけ'); break;
        case 'survive': out.push('1回たえる'); break;
        case 'grow': out.push('成長'); break;
        case 'immune': out.push(a.list.length >= 4 ? '状態異常無効' : a.list.map(x => ({ slow: '鈍足', stop: '停止', weaken: '弱体', knock: 'ふっとび' })[x]).join('/') + '無効'); break;
      }
    }
    if (def.area && def.atk) out.unshift('はんい');
    return out.length ? out.join('・') : 'なし';
  };
  // 攻撃力×攻撃頻度
  NV.attackText = function (def) {
    if (!def.atk) return def.attacks ? `ダメージなし × ${def.rate}秒ごと` : 'こうげきしない';
    const mh = NV.ab(def, 'multiHit');
    return `${def.atk}${mh ? '×' + mh.n : ''} × ${def.rate}秒ごと`;
  };
  NV.dps = def => def.atk ? Math.round(def.atk * ((NV.ab(def, 'multiHit') || {}).n || 1) / def.rate) : 0;
  NV.abilityText = function (a) {
    switch (a.type) {
      case 'slow': return `${a.chance < 1 ? pct(a.chance) + 'で' : ''}鈍足 ${a.dur}秒（速さ${pct(a.mult)}）`;
      case 'stop': return `${a.chance < 1 ? pct(a.chance) + 'で' : ''}停止 ${a.dur}秒`;
      case 'weaken': return `${a.chance < 1 ? pct(a.chance) + 'で' : ''}攻撃力ダウン ${a.dur}秒（${pct(a.mult)}に）`;
      case 'knock': return a.sure ? `当たった敵を かならず のけぞらせる${a.perTag ? '（なかまの数で遠くへ）' : ''}` : `${a.chance < 1 ? pct(a.chance) + 'で' : ''}ふっとばす`;
      case 'pack': return `${a.radius >= 9999 ? '場' : 'まわり'}の${a.same ? ' 同じ とくちょうを もつ 味方' : a.tag === 'shark' ? 'シャーク' : a.tag}1体ごとに 攻撃+${pct(a.atk)}${a.spd ? '・速さ+' + pct(a.spd) : ''}（${a.max}体まで${a.same ? '。ダイズウイルスで うつった 味方も かぞえる' : ''}）`;
      case 'spawner': return `${a.every}秒ごとに ${(NV.UNIT_INDEX[a.unit] || {}).name || a.unit} を${a.n > 1 ? a.n + '体 ' : ''}よびだす${a.max ? `（場に${a.max}体まで）` : ''}`;
      case 'burn': return a.onKill ? `敵キャラをたおしたとき 相手の大豆を${a.amt}へらす` : `攻撃を当てるたびに 相手の大豆を${a.amt}へらす`;
      case 'guardMoney': return '前線にいる間 自分の大豆を ぬすまれたり へらされたり しない';
      case 'autoDeploy': return `城がダメージを受けると ${pct(a.chance)}で タダで自動出撃（${a.cd}秒に1回まで）`;
      case 'commute': return `前線と本拠地をいったりきたり。遠くまで 歩いたほど 大豆が ふえる（さいだい+${a.amt}）`;
      case 'baseSnipe': return a.area ? `相手の本拠地に かならず 当たる。本拠地から${a.guard}以内の 敵も 全員 まきこむ` : `相手の本拠地をねらう（本拠地から${a.guard}以内に敵がいれば その敵に当たる）`;
      case 'crit': return `${pct(a.chance)}でクリティカル（2倍）`;
      case 'strong': return `${a.tag === 'big' ? '大型' : a.tag === 'wall' ? 'かべキャラ' : a.tag}に${a.mult}倍ダメージ`;
      case 'baseDmg': return `本拠地へのダメージ${a.mult}倍`;
      case 'steal': return a.onKill ? `敵キャラをたおしたとき 相手の大豆を${a.amt}ぬすむ` : `本拠地をたたくたびに相手の大豆を${a.amt}ぬすむ`;
      case 'multiHit': return `${a.n}かいヒット`;
      case 'ld': return a.min >= 200 ? `遠方攻撃（${a.min}〜射程）` : `近すぎる敵（${a.min}より近く）には 当たらない`;
      case 'kamikaze': return '1回攻撃すると消える（近くの味方も まきぞえ）';
      case 'tail': return '味方の いちばん前より 前に 出ない（うしろから 援護する）';
      case 'guts': return `まわり${a.radius}の 味方が たおれる 一撃を うけた とき、${pct(a.chance)}で こらえて 体力1で のこる（ひとり 1回まで）`;
      case 'carry': if (a.shuttle) return `城の前で 味方を まって、近くの味方を つれて 相手の前線の 奥へ とぶ。おろしたら すぐ 城へ とんで もどり、${a.rest}秒 やすんでから また はこぶ（くりかえし）。とんでいる 間は ダメージを うけない`;
        return `${a.after}秒後、近くの味方を つれて 相手の前線の 奥へ とぶ（着地で たおれる。ダイズウイルスで うつされた キャラは たおれず、はこばれた 先で また とぶ）`;
      case 'portal': return `前線で ワープゲートになる（${a.life}秒で きえる）。まわり${a.clear}に 敵が いる間は 味方は つかえない。敵も つかえる`;
      case 'roman': return `まわりの味方と 城の体力を すって ${a.need}ためると だいず砲（きょりは 射程しだい）`;
      case 'rangeAura': return `まわりの味方の 射程${a.mult}倍（重ねがけOK・たしざんで のびる）。自分の 城が はんいに 入っていれば、ひっさつ技の 射程・はんいも ${a.mult}倍`;
      case 'hasteAura': return `まわり${a.radius}の味方の 足の速さ${a.spd}倍${a.atk ? '・攻撃+' + Math.round(a.atk * 100) + '%' : ''}・体力上限${Math.round(a.hp * 100)}%（重ねがけOK・たしざんで のびる）`;
      case 'rateAura': return `まわりの味方の 攻撃が ${a.mult}倍の はやさ（重ねがけOK・たしざんで のびる）。自分の 城が はんいに 入っていれば、ひっさつ技の たまる はやさも ${a.mult}倍`;
      case 'assassin': return 'えらんだ相手（敵でも味方でも）を ねらいうち（前に だれが いても 必ず 当たる）';
      case 'polymorph': return `うった敵を ${Math.round(a.chance * 100)}%で カリフラーに かえる`;
      case 'costDown':
        if (a.by === 'ult') return `ひっさつ技の ゲージが たまっているほど 安くなる（まんたんで ${a.min}）。出すと ゲージを ぜんぶ つかう`;
        if (a.need != null) return `場に 味方の ${NV.tagName(a.tag)}が ${a.need}体 いじょう いると ${a.min}に なる`;
        if (a.by === 'foes') return `場に 相手の キャラが 1体 いるごとに ${a.per} 安くなる（さいてい ${a.min}）`;
        if (a.by === 'all') return `場に キャラが 1体 いるごとに（敵も 味方も）${a.per} 安くなる（さいてい ${a.min}）`;
        return a.by === 'tag' ? `場に 味方の ${NV.tagName(a.tag)}が 1体 いるごとに ${a.per} 安くなる（さいてい ${a.min}）`
          : `${a.by === 'deaths' ? '味方が たおれる' : '味方が 妨害（鈍足・停止・弱体・ふっとばし）を 当てる'}たびに ${a.per} 安くなる（${a.min ? 'さいてい ' + a.min : 'タダまで さがる'}。出すと 0に もどる）`;
      case 'tagDiscount': return `場に いる間、味方の ${NV.tagName(a.tag)}の 召喚コスト -${pct(a.pct)}（重ねがけOK・かさねるほど のびは へる）`;
      case 'intimidate': return `出た しゅんかん、場の 相手 全員の 攻撃力を ${a.dur}秒間 ${pct(a.mult)}に（いかく）`;
      case 'resetRight': return `出た しゅんかん、へんせいで ${a.left ? '左' : '右'}どなりの キャラの 再生産が すぐ 終わる`;
      case 'crowdGuard': return `まわり${a.radius}の 味方 1体ごとに うける ダメージ -${pct(a.per)}（さいだい -${pct(a.max)}）`;
      case 'payAtk': return `1回の 攻撃ごとに 大豆${a.cost}を つかう（たりないと ダメージ ${pct(a.weak)}）`;
      case 'era': return `${a.every}秒ごとに 熟語が かわり、まわり${a.radius}の 味方に 効果（平静・伐殺・鬼大豆）`;
      case 'root': return '前線で いったん 止まると、そこから 動かない';
      case 'overCap': return `場に いる間、大豆を さいふの 上限の ${a.mult}倍まで ためられる`;
      case 'brainBoost': return `出た しゅんかんから ${a.dur}秒間、味方 ぜんいんの 再生産が ${a.cd + 1}倍速`;
      case 'revive': return `場に いる間、たおれた キャラは 敵も 味方も ${Math.round(a.chance * 100)}%で 自分の 城で ふっかつ（全回復）`;
      case 'dig': return `前線で 止まると 地面を ほって ${a.every}秒ごとに 玉を 1こ ほりあてる（攻撃頻度が 上がると はやく ほれる）。7こ そろうと このボタンで ねがいを かなえられる`;
      case 'trip': return '出ると うしろへ 走っていき、どこかへ 行ってしまう…（場から いなくなる）';
      case 'chaos': return `こうげきが 当たった 敵 ひとりひとりに ${pct(a.chance)}で ランダムな 妨害（鈍足・停止・弱体・ふっとばし の どれか）`;
      case 'tripod': return `前線の 手前で とまり、さいふの 大豆を ${a.pay} つかって 巨大な 三脚を たてる（大豆が ないと すすまない）。たてている 間に 攻撃されると 味方の ほうへ たおれてくる`;
      case 'tripodDone': return `こわれると 敵の ほうへ たおれて、下じきに なった 敵に ${a.dmg}ダメージ`;
      case 'judge': return `場に いる 敵の 中で いちばん 高い（コスト）キャラに 空から かみなり。体力の ${pct(a.pct)}の ダメージ（こうげき力より 大きければ）`;
      case 'shout': return '攻撃の たびに さけぶ';
      case 'investUp': return '出た しゅんかん、さいふが タダで 1Lv 上がる';
      case 'slowAura': return `場に いる間、まわり${a.radius}の 敵の 足が ${pct(a.mult)}`;
      case 'breakAura': return `場に いる間、まわり${a.radius}の 味方が 妨害中の 敵に ${a.mult}倍ダメージ`;
      case 'magmaWipe': return `出た しゅんかん、体力${a.hp}いかの キャラを 敵も 味方も ぜんぶ たおす（いま 体力が へっている キャラも）`;
      case 'evolve': return `こうげきを ${a.hits}回 当てるか ${a.kills}体 たおすと、全回復して ${(NV.UNIT_INDEX[a.into] || {}).name || a.into}に かくせい`;
      case 'ultDouble': return '場にいる間、ひっさつ技の 数字（待ち時間 いがい）が 2倍（重ねがけOK：2体で3倍、3体で4倍）';
      case 'cheapInvest': return '場にいる間、とうしが 半額（重ねがけOK：2体で1/3）';
      case 'ultCharge': return `こうげきで ${a.hit}秒・ダメージで ${a.hurt}秒 ひっさつ技が たまる`;
      case 'copy': return `近くの味方の とくちょうを はこび、1秒ごとに ${Math.round((a.chance || 1) * 100)}%で まわりへ うつす`;
      case 'aura': return `周囲${a.radius}の味方 攻撃+${pct(a.atk)}${a.spd ? '・速さ+' + pct(a.spd) : ''}。自分の 城が はんいに 入っていれば、ひっさつ技の 威力も +${pct(a.atk)}`;
      case 'healAura': return `${a.every}秒ごとに周囲${a.radius}の味方${a.max ? a.max + '体まで' : ''}を${a.amt}回復（へっている 順。かさねると 半分ずつ へる）`;
      case 'income': return `場にいる間 大豆+${a.perSec}/秒`;
      case 'hitIncome': return `場に いる間、味方の こうげきが 当たるたびに 大豆+${a.amt}（はんい攻撃でも 1回ぶん）`;
      case 'ultFill': return '出た しゅんかん、城の ひっさつゲージが +100%（200%まで ためると 超ひっさつ）';
      case 'rescue': return `近くで いちばん 体力の へった 味方（${Math.round(a.below * 100)}%いか）を 城まで はこんで 全回復`;
      case 'cure': return `出た しゅんかん、味方 ぜんいんの デバフ・状態異常・うつされた とくちょうを なおし、${a.dur}秒間 かからなくする（ふっとばしも）`;
      case 'gamble': return `前線の うしろで ${a.time}秒 勝負。ぼうとう（大豆 1〜3倍）か ぼうらく（大豆 0）。まれに だいぼうとう／だいぼうらく（味方ぜんいんに 大強化／大弱体）`;
      case 'orb': return `出ると 玉に なって 戦場の どこかへ。味方が ふれると ゲット、敵が ふれると もっていかれる（たおすと 半分の かくりつで おとす）。${a.need}こで いぬが あらわれ、つぎに 出すと ねがいを 1つ かなえる`;
      case 'discount': return `場にいる間 召喚コスト-${pct(a.pct)}`;
      case 'cdBoost': return `場にいる間 再生産${pct(a.pct)}速く`;
      case 'bountyUp': return `場にいる間 撃破大豆×${a.mult}`;
      case 'warcry': return `召喚時 味方全員 攻撃+${pct(a.atk)}・速さ+${pct(a.spd)}（${a.dur}秒）`;
      case 'bank': return `召喚時 さいふ上限+${a.cap}・収入+${a.income}/秒（永続）`;
      case 'swarm': return `${a.n}体同時に出撃`;
      case 'explode': return `倒れると爆発（${a.dmg}ダメージ）`;
      case 'front': return '射程が 長くても、敵の 目の前まで 歩いていく';
      case 'farTarget': return '射程の 中の いちばん うしろの 敵を ねらう';
      case 'leap': return `敵に ぶつかると ${pct(a.chance)}で 前線を とびこえる（${a.cd}秒に 1回まで）`;
      case 'taunt': return '近くの 敵の 攻撃を ひきつけて 味方を かばう（単体攻撃だけ）';
      case 'refund': return `倒れると大豆${a.amt}が戻る`;
      case 'ghost': return '敵キャラをすりぬけて本拠地だけをねらう';
      case 'survive': return '1度だけ体力1で耐える';
      case 'grow': return `撃破ごとに攻撃+${pct(a.atk)}（最大${a.max}倍）`;
      case 'immune': return a.list.map(s => ({ slow: '鈍足', stop: '停止', weaken: '弱体', knock: 'ふっとばし', poly: 'へんしん' })[s]).join('・') + '無効';
      case 'limit': return `場に${a.n}体まで`;
      default: return a.type;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
