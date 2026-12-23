/* =========================================================================
 *  アドベンチャーモード — データ（キャラの くじ・レリック・扉・ボス）
 *  数字を いじるときは ここだけ 見れば OK。
 * ========================================================================= */
(function (G) {
  const NV = G.NV;

  NV.ADV = {
    START_HP: 6000,            // 自分の 城の さいしょの 体力（ラン全体で もちこし）
    WIN_HEAL: 0.10,            // 勝ったら 最大体力の 10% 回復
    SKIP_HEAL: 0.05,           // キャラ3択を スキップすると 5% 回復
    FLOORS: 7,                 // 7合目まで のぼると 頂上（ボス）
    TIME: 180, BOSS_TIME: 420, // 制限時間（秒）
    MONEY: 400, BOSS_MONEY: 600,
    INC: 1.3,                  // 大豆の 収入（両方）
    ONI_TIME: 60,              // のこり 60秒から おにそいタイム（収入・再生産 2倍）
    FOE_HP: [3000, 3400, 3800, 4200, 4500],   // ★1〜5 の 相手の 城の 体力
    STARS: [[1, 1], [1, 2], [2, 2], [2, 3], [3, 4], [4, 4], [4, 5]], // 合目ごとの ★
    // 最初の キャラプール（24体）
    POOL: ['daizuhei', 'kabemame', 'onooni', 'noppo', 'yuniyuni',
      'sankyoudai', 'ouendan', 'ouenoni', 'goutou', 'broccoli',
      'kanezuru', 'chokkinbako', 'kanisoi', 'awanizaru',
      'ishigaki', 'sakuranbima', 'aoraji', 'kooorioni', 'maa',
      'shark', 'fukuramufukurou', 'toomegane', 'metronome', 'bucho'],
    RARE: ['awanizaru', 'ouenoni', 'yuniyuni', 'bakapan', 'jiiya', 'rainbowraji', 'fafa', 'magma', 'hissatsu', 'ansatsu', 'kaichou', 'fshark', 'seirai', 'bubiuma', 'nezuten'],
    // クセの ある キャラ（2周目いこうも ふくめて くじに 入る）
    QUIRKY: ['onisoisama', 'interimegane', 'brocking', 'broblo', 'kinnodaizu', 'shacho', 'jiiya', 'seirai', 'rainbowraji', 'bakapan', 'iyashi', 'tsurekaeru', 'napakabu', 'inu', 'isha', 'gshark', 'fshark', 'dancerraji', 'tshark', 'kinkoban', 'ahoraji', 'monomane', 'warpmame', 'romanhou', 'sekkachi', 'ansatsu', 'hissatsu', 'buta', 'wanisoi', 'teitoku', 'kshark', 'nezuten', 'rendashi', 'magma', 'fafa', 'bubiuma', 'kaichou', 'taro'],
    START_DECK: ['daizuhei', 'kabemame'],
    // スタートの 3択（アタック・スタミナ・ディフェンスから 1体ずつ）
    STARTER: { beat: ['sankyoudai', 'ouendan', 'goutou', 'broccoli'], ramp: ['kanezuru', 'chokkinbako', 'kanisoi'], ctrl: ['sakuranbima', 'aoraji', 'kooorioni', 'maa'] },
    EV_KEYS: ['atk', 'def', 'cd', 'spd', 'ult', 'inc', 'bounty', 'hp', 'kb', 'start'],
    KISO_MAX: 99,               // きそLvの 上限（なし）
    EV_SLOTS: 5,                // とうし先は 5つまで
    REST_AT: [2, 4, 6],           // 二合目・五合目を クリアしたら「ひとやすみ！ショップ！」
    REST_HEAL: 0.10,           // ひとやすみで 城が 10% 回復
    JUDGE_DMG: 3000,           // 判定負け：城に 3000 ダメージ（0に なったら おわり）
    BOSS_WAVE: 20,             // ボス本体の 衝撃波の 間隔（秒）
    SCORE: { floor: 1000, floorStep: 200, stageStep: 1500, boss: 8000, bossStage: 6000, timeBase: 4200, timePer: 3 },
    ELITE_CHANCE: 0.3,         // 三合目〜六合目で 道の 1つが エリートに なる かくりつ
    SHOP_CHANCE: 0.45,         // 二合目〜四合目で 扉の 1つが ショップの 階に なる かくりつ
    SHOP_PRICE: { char: 300, rare: 550, relic: 550, heal: 300, evo: 400, invest: 400, ult: 350, slot: 1000 },
    SAVE_RATE: 0.4,             // のこった 大豆の うち ちょきんに なる わりあい
    SAVE_CAP: [300, 450, 600],  // 1戦で ちょきん できる 上限（ステージごと）
    BOSS_TIME_SEQ: 960,         // 4賢帝 連戦の じかん（秒）
    // ミッション（フロアごとの 目標。序盤ほど 軽い）
    MISSION: {
      kills:  { name: '撃破',     goal: [10, 12, 13, 14, 15, 17, 18] },
      money:  { name: '大豆',     goal: [1100, 1250, 1300, 1400, 1500, 1700, 1800] },   // さいふの 上限（Lv0で 600）を こえるので とうしが ひつよう
      target: { name: 'ターゲット', goal: [900, 1200, 1500, 1800, 2200, 2600, 3000] },   // ターゲットの 体力
      base:   { name: '城',       goal: [1, 1, 1, 1, 1, 1, 1] },
    },
    // フロアごとに 出る ミッション（同じものを 2回 書くと 出やすい）
    MISSION_POOL: [['kills', 'money', 'target'], ['kills', 'money', 'target'], ['base', 'kills', 'money', 'target'], ['base', 'kills', 'money', 'target'], ['base', 'base', 'kills', 'money', 'target'], ['base', 'base', 'kills', 'money', 'target'], ['base']],
  };
  NV.ADV.POOL = NV.ADV.POOL.concat(NV.ADV.QUIRKY);
  NV.ADV.missionText = (m, goal) => m === 'kills' ? '敵を ' + goal + '体 たおせ' : m === 'money' ? '大豆を ' + goal + ' ためろ' : m === 'target' ? 'ターゲットを たおせ' : '城を こわせ';

  // 扉の 色
  NV.ADV_DOORS = {
    gold:   { name: 'なかま',   color: '#f8b800', desc: 'なかま 3択' },
    purple: { name: 'レリック', color: '#d800cc', desc: 'レリック 2択' },
    blue:   { name: '城',       color: '#0078f8', desc: 'ひっさつ技 か とうし先（同じ とうし先なら きそLv+1）' },
    orange: { name: 'しんか',   color: '#e45c10', desc: 'デッキの 1体を しんか後の すがたに' },
    green:  { name: 'かいふく', color: '#00a800', desc: '城の体力 +40%・最大体力 +500' },
    shop:   { name: 'ショップ', color: '#b8f818', desc: '戦わずに、ちょきんした 大豆で 買いもの' },
  };

  // レリック（rule: ルールやぶり＝エリート扉と ボスでしか 出ない）
  NV.ADV_RELICS = [
    { id: 'mamebukuro', name: 'まめぶくろ', kind: '大豆', desc: '毎戦、開始時の大豆 +200' },
    { id: 'goen', name: '五円玉のおまもり', kind: '大豆', desc: '大豆の収入 +15%' },
    { id: 'maegari', name: '前借り手形', kind: '大豆', desc: '開始時に さいふが まんタン。ただし 最初の30秒は 収入0' },
    { id: 'kanabo', name: '鬼の金棒', kind: 'キャラ', desc: 'アタックの キャラの 攻撃 +20%' },
    { id: 'ishigaki', name: '石垣のかけら', kind: 'キャラ', desc: 'かべキャラの 体力 +30%' },
    { id: 'rajihane', name: 'ラジの羽', kind: 'キャラ', desc: 'ラジの 召喚コスト -30%' },
    { id: 'sharkha', name: 'シャークの歯', kind: 'キャラ', desc: 'シャークが 敵を たおすたび 大豆 +30' },
    { id: 'shinkatane', name: 'しんかのたね', kind: 'キャラ', desc: 'しんかの 値段が 0（毎戦 1回）' },
    { id: 'omochi', name: '正月のおもち', kind: '城', desc: '城の 最大体力 +1500（とったとき 回復も）' },
    { id: 'chourei', name: '朝礼の鐘', kind: '城', desc: '毎戦、ひっさつゲージ 50% から スタート' },
    { id: 'chokkin', name: 'ちょっきんじゃんけん', kind: '城', desc: '勝ったとき 残っていた 大豆の 10%ぶん 城が 回復' },
    { id: 'saikoro', name: 'ナパかぶのサイコロ', kind: 'ラン', desc: 'なかまの道の 選択肢が 1つ ふえる' },
    { id: 'napaeye', name: 'ナパかぶの目', kind: 'トリッキー', desc: 'キャラを 1体 出すたびに、全員の 召喚コストが 0.1〜1.6倍で ひきなおし。再生産は 1.5倍速' },
    { id: 'onitsuno', name: '鬼の子のつの', kind: 'トリッキー', desc: '味方の 攻撃 +30%。そのかわり 味方の 体力 -30%' },
    { id: 'glass', name: 'ガラスの天守', kind: 'トリッキー', desc: '大豆の 収入 +40%。そのかわり 城が うける ダメージ 2倍' },
    { id: 'bakuchi', name: 'ばくちうちの小判', kind: 'トリッキー', desc: '毎戦、さいしょの 大豆が 0〜1200 の どれか' },
    { id: 'yokubari', name: '欲ばりの財布', kind: 'トリッキー', desc: 'ちょきんが 2倍。そのかわり 勝っても 城が 回復しない' },
    { id: 'shousuu', name: '少数精鋭の巻物', kind: 'トリッキー', desc: '戦闘で 使えるのは デッキの 左から 3体だけ。そのかわり その3体の 攻撃・体力 1.6倍、再生産 1.5倍速' },
    { id: 'tarou', name: 'たろうの地球儀', kind: 'トリッキー', desc: '出した キャラの 4体に1体が たろうきしゃの ように 地球を 一周して、20秒後に 相手の 城の 前に あらわれる' },
    { id: 'nezumi', name: 'ねずみ算の巣', kind: 'トリッキー', desc: '敵を たおすたび 6分の1で、その場に だいずへいが タダで わく' },
    { id: 'kinoko', name: '巨大化キノコ', kind: 'トリッキー', baka: true, desc: '味方が ずっと きょだいか（体力2倍・攻撃1.5倍）。そのかわり 足が 半分・コスト 1.5倍' },
    { id: 'mamemaki', name: '豆まきマシーン', kind: 'トリッキー', baka: true, desc: '8秒ごとに 城から だいずへいが 2体 タダで とびだす' },
    { id: 'chabudai', name: 'ちゃぶ台', kind: 'トリッキー', baka: true, desc: '城の 体力が 半分を きったら、1戦1回 ちゃぶ台がえし（敵全員 ふっとばし＋300ダメージ）' },
    { id: 'bakuhatsu', name: '爆発オチの導火線', kind: 'トリッキー', baka: true, desc: 'たおした 敵が 爆発して まわりの 敵に 120ダメージ。爆発で たおれた 敵も 爆発する' },
    { id: 'hanabi', name: 'お祭り花火', kind: 'トリッキー', baka: true, desc: '味方が たおれるたびに 花火が あがって、まわりの 敵に 100ダメージ。たまや〜' },
    { id: 'kyouten', name: 'おにそい教の経典', kind: 'トリッキー', baka: true, desc: '出てきた 敵の 10体に1体が その場で 入信して 味方に なる（大型・ボスは 入信しない）' },
    { id: 'copyki', name: 'こわれた コピー機', kind: 'トリッキー', baka: true, desc: 'キャラを 出すと 3割で もう1体 コピーされる。そのかわり いちばん右の キャラは 出せない' },
    { id: 'karakuri', name: 'からくり大砲', kind: 'トリッキー', baka: true, desc: '10秒ごとに 城から 大砲が 自動で 1発（いちばん 近い 敵に 180ダメージ・はんい）' },
    { id: 'juryoku', name: '重力反転装置', kind: 'トリッキー', baka: true, desc: '戦場の 重力が おかしくなる。敵も 味方も ふっとぶ きょりが 3倍' },
    // ---- 戦略レリック（デッキの 戦いかたに かみあう） ----
    { id: 'mure', name: '群れの 太鼓', kind: '戦略', desc: '場に 味方が 10体 いじょう いると、味方全員の 攻撃 +30%' },
    { id: 'sutegoma', name: '捨て駒の 契約書', kind: '戦略', desc: 'コスト 200いかの 味方が たおれるたびに 大豆 +20' },
    { id: 'nadare', name: 'なだれこみの 旗', kind: '戦略', desc: '味方が 敵の 城を たたくたびに 大豆 +15' },
    { id: 'kyojin', name: '巨人の 心得', kind: '戦略', desc: '場の 味方が 3体 いかの あいだ、味方の 攻撃 +50%' },
    { id: 'hitotsume', name: 'ひとつ目の 大砲', kind: '戦略', desc: 'コスト 1000いじょうの キャラを 出すと、城から 大砲が 1発（いちばん 近い 敵に 300）' },
    { id: 'manekineko', name: '大物の 招き猫', kind: '戦略', desc: 'コスト 1000いじょうの 味方が たおれると、コストの 半分の 大豆が もどる' },
    { id: 'fukuri', name: '複利の そろばん', kind: '戦略', desc: 'さいふが 半分いじょう たまっている あいだ、大豆の 収入 +40%' },
    { id: 'kinkoban2', name: '貯金箱の 底力', kind: '戦略', desc: 'さいふが いっぱいの あいだ、味方の 攻撃 +25%' },
    { id: 'futtobi', name: 'ふっとばし 賞金', kind: '戦略', desc: '敵を ふっとばすたびに 大豆 +5' },
    { id: 'rojou', name: '籠城の 構え', kind: '戦略', desc: '城の 体力が 半分いかの あいだ、再生産 2倍速' },
    { id: 'toosen', name: 'とおせんぼの 縄', kind: '戦略', desc: '味方の かべキャラが 場に いる あいだ、敵の 足 -25%' },
    { id: 'renda', name: 'ひっさつ 連打の 巻物', kind: '戦略', desc: 'ひっさつ技を つかうと、ゲージが 30% のこる' },
    { id: 'yoin', name: 'ひっさつの 余韻', kind: '戦略', desc: 'ひっさつ技の あと 8秒、味方の 攻撃 +40%' },
    { id: 'shinka2', name: '進化の 祝福', kind: '戦略', desc: 'しんかした キャラの 攻撃・体力 +30%' },
    { id: 'shudan', name: '全員集合の 号令', kind: '戦略', desc: 'デッキの キャラを ぜんぶ 1体ずつ 出すと、30秒 味方の 攻撃 +50%（1戦1回）' },
    { id: 'kama', name: '同じ 釜の 飯', kind: '戦略', desc: '同じ キャラが 場に 3体 いじょう いると、その キャラの 攻撃 +40%' },
    { id: 'sente', name: '先手必勝の 鉢巻', kind: '戦略', desc: '戦いの はじめ 20秒、味方の 足 +50%・攻撃 +30%' },
    { id: 'noroshi', name: '逆転の のろし', kind: '戦略', desc: '城の 体力が 30%いかに なると 1回だけ、味方全員 全回復＋攻撃 +50%（15秒）' },
    { id: 'tatsujin', name: 'ミッション達人の 帳面', kind: '戦略', desc: 'ミッションの 道で 勝つと、ちょきん +300' },
    { id: 'chibikko', name: 'ちびっこ 運動会', kind: '戦略', desc: 'コスト 200いかの 味方の 足 +30%' },
    { id: 'juuryou', name: '重量級の 誇り', kind: '戦略', desc: 'コスト 1000いじょうの 味方の 体力 +40%' },
    { id: 'kazu', name: '数の 暴力', kind: '戦略', desc: '場の 味方 1体ごとに 味方の 攻撃 +2%（さいだい +40%）' },
    { id: 'haisui', name: '背水の 陣', kind: '戦略', desc: '城の 体力が へっているほど 味方の 攻撃 アップ（さいだい +60%）' },
    { id: 'enchou', name: 'おにそいタイム 延長券', kind: '戦略', desc: 'おにそいタイムが のこり 2分から はじまる' },
    { id: 'kubi', name: '賞金首の 名簿', kind: '戦略', desc: '敵を たおすたびに 大豆 +10' },
    { id: 'enkyori', name: '遠距離の 鉄則', kind: '戦略', desc: '射程 300いじょうの 味方の 攻撃 +30%' },
    { id: 'kinsetsu', name: '近接の 心得', kind: '戦略', desc: '射程 150いかの 味方の 体力 +30%' },
    { id: 'ultchokin', name: 'ひっさつ 貯金', kind: '戦略', desc: 'ひっさつゲージが 超ひっさつまで たまっている あいだ、味方の 攻撃 +25%' },
    { id: 'kunsho', name: '生きのこりの 勲章', kind: '戦略', desc: '30秒 生きのこった 味方の 攻撃 +30%' },
    { id: 'rappa', name: '援軍の ラッパ', kind: '戦略', desc: '味方が 5体 たおれるたびに、城から だいずへいが 3体 かけつける' },
    { id: 'hayamichi', name: 'しんかの 早道', kind: '戦略', desc: 'しんかの ねだんが 半分' },
    { id: 'taiko', name: '鬼の大太鼓', kind: 'トリッキー', desc: 'さいしょから ずっと おにそいタイム（大豆と 再生産 2倍）。ただし 相手も' },
    { id: 'rokuban', name: '六番目の枠', kind: 'ルールやぶり', rule: true, desc: '召喚枠 +1' },
    { id: 'isu', name: 'おりたたみ 椅子', kind: 'キャラ', desc: '召喚枠 +1' },
    { id: 'bench', name: '長い ベンチ', kind: 'キャラ', desc: '召喚枠 +1' },
    { id: 'gyokuza', name: '玉座の 予備', kind: 'ボス', boss: true, desc: '召喚枠 +2' },
    { id: 'gunki', name: '大王の 軍旗', kind: 'ボス', boss: true, desc: '味方全員の 攻撃 +25%' },
    { id: 'enzetsu', name: '革命の 演説台', kind: 'ボス', boss: true, desc: '再生産が 1.4倍速' },
    { id: 'rashin', name: '観測所の 羅針盤', kind: 'ボス', boss: true, desc: '大豆の 収入 +35%・さいふ +50%' },
    { id: 'fushicho', name: '不死鳥の 羽', kind: 'ボス', boss: true, desc: '城の 体力が 0に なっても、1回だけ 半分で ふっかつ（その 戦いは まけ あつかい）' },
    { id: 'oukan', name: '王冠の かけら', kind: 'ボス', boss: true, desc: '城の 最大体力 +4000（とったとき 回復）' },
    { id: 'kinko', name: '帝国の 金庫', kind: 'ボス', boss: true, desc: '毎戦、大豆が さいふ いっぱいから はじまる' },
    { id: 'futago', name: 'ふたごのたまご', kind: 'ルールやぶり', rule: true, desc: 'いちばん左の キャラは、出すとき 2体 出る' },
    { id: 'nitou', name: '二刀流の天守閣', kind: 'ルールやぶり', rule: true, desc: 'ひっさつ技を 2つ もてる（1回の ひっさつで 両方 でる）' },
    { id: 'hankotsu', name: 'はんこつの旗', kind: 'ルールやぶり', rule: true, desc: '1戦1回、タップした 敵キャラを 寝返らせる（大型は 体力半分いかの とき）' },
  ];
  NV.ADV_RELIC = {};
  for (const r of NV.ADV_RELICS) NV.ADV_RELIC[r.id] = r;

  // ボス（ready：もう あそべる）
  NV.ADV_BOSSES = [
    { id: 'usa', name: 'ウサヨリッヒ大王', moto: 'フリードリヒ大王', ready: true,
      good: 'ディフェンス（範囲攻撃・ふっとばし・停止）', bad: '大型だけで 押す デッキ',
      body: 'usayorihhi', castle: 'adv_usa', units: ['daizuhei', 'kabemame', 'onooni', 'noppo', 'ouenoni'], hp: 10000, theme: 'kusa' },
    { id: 'lieb', name: 'リープクネシト', moto: 'カール・リープクネヒト', ready: true,
      good: 'アタック（安い 数押し・速攻）', bad: '大豆を 貯める スタミナ',
      body: 'liebknesit', castle: 'adv_lieb', units: ['daizuhei', 'sankyoudai', 'ouendan', 'goutou', 'onooni'], hp: 10000, theme: 'yuu' },
    { id: 'chun', name: 'チュンボルト', moto: 'アレクサンダー・フォン・フンボルト', ready: true,
      good: 'スタミナ（大型）', bad: '同じ 小型を 連打する デッキ',
      body: 'chunbolt', castle: 'adv_chun', units: ['daizuhei', 'kabemame', 'aoraji', 'onooni', 'kanisoi'], hp: 10000, theme: 'yuki' },
    { id: 'seimai', name: 'ほんだせいまい', moto: 'せいらいの 元飼いラジ', ready: true, stage: 1,
      body: 'seimai_b', castle: 'adv_seimai', units: ['aoraji', 'dancerraji', 'ahoraji', 'kanisoi', 'kooorioni'], hp: 10000 },
    { id: 'brom', name: 'ブロムウェル', moto: 'オリバー・クロムウェル', ready: true, stage: 1,
      body: 'brom_b', castle: 'adv_brom', units: ['broccoli', 'broblo', 'kabemame', 'noppo', 'onooni'], hp: 10000 },
    { id: 'utsu', name: 'うつゅー人', moto: '？？？', ready: true, stage: 1,
      body: 'utsu_b', castle: 'adv_utsu', units: ['warpmame', 'interimegane', 'kanisoi', 'inu', 'onooni'], hp: 10000 },
    { id: 'ogiado', name: 'オギアドゥルガン帝', moto: 'ハドリアヌス帝', ready: true, stage: 2,
      body: 'ogiado_b', castle: 'adv_ogiado', units: ['ishigaki', 'kabemame', 'noppo', 'onooni', 'teitoku'], hp: 10000 },
    { id: 'nesito', name: 'ネシトチュニス帝', moto: 'アントニヌス・ピウス帝', ready: true, stage: 2,
      body: 'nesito_b', castle: 'adv_nesito', units: ['ouenoni', 'iyashi', 'kabemame', 'aoraji', 'kanisoi'], hp: 10000 },
    { id: 'onisoius', name: 'オニソイウス帝', moto: 'マルクス・アウレリウス帝', ready: true, stage: 2,
      body: 'onisoius_b', castle: 'adv_onisoius', units: ['onidaizuhei', 'ohnooni', 'onooni', 'sankyoudai', 'goutou'], hp: 10000 },
    { id: 'bakapanus', name: 'バカパニヌス帝', moto: 'トラヤヌス帝', ready: true, stage: 2,
      body: 'bakapanus_b', castle: 'adv_bakapanus', units: ['goutou', 'sankyoudai', 'noppo', 'shark', 'onooni'], hp: 10000 },
  ];

  // ---- ボス用の 城（NV.CASTLES の すえに たす。idx は 100 未満） ----
  const addCastle = c => { c.idx = NV.CASTLES.length; NV.CASTLES.push(c); NV.CASTLE_INDEX[c.id] = c; return c; };
  // 自分の 城（ラン中に ひっさつ・とくいが かわる。たたかう 前に 書きかえる）
  // ---- ハジケ ひっさつ（アドベンチャーだけの 城） ----
  addCastle({ id: 'hj_kazan', style: 'tower', name: 'チュンヤス火山', arch: 'beat', color: '#d82800', ev: ['atk', 'ult'],
    ult: { type: 'missile', name: 'チュンヤス大噴火', charge: 75, n: 18, dmg: 120, radius: 120, fx: 60, desc: '山が 噴火して 溶岩弾が 18発 ふりそそぐ（1発120ダメージ・はんい）。' },
    sup: { name: '超チュンヤス大噴火', n: 36, dmg: 150, desc: '溶岩弾が 36発 ふりそそぐ（1発150ダメージ・はんい）。' } });
  addCastle({ id: 'hj_daizu', style: 'castle', name: 'だいず大帝国', arch: 'beat', color: '#f8b800', ev: ['cd', 'spd'],
    ult: { type: 'rally', name: 'だいず大行進', charge: 60, atk: 0.4, spd: 0.4, dur: 10, unit: 'daizuhei', n: 25, fx: 61, desc: 'だいずへいが 25体 あふれだす。味方全員 攻撃・速さ +40%（10秒）。' },
    sup: { name: 'だいず民族大移動', n: 35, atk: 0.8, dur: 14, desc: 'だいずへいが 画面いっぱいに あふれだす。味方全員 攻撃 +80%（14秒）。' } });
  addCastle({ id: 'hj_chabu', style: 'building', name: 'ちゃぶ台本舗', arch: 'ctrl', color: '#e45c10', ev: ['def', 'ult'],
    ult: { type: 'wave', name: 'ちゃぶ台がえし', charge: 60, dmg: 220, push: 520, big: true, fx: 62, desc: '戦場ごと ひっくりかえす。敵全員を 大型も ふくめて 大きく ふっとばして 220ダメージ。' },
    sup: { name: '天地がえし', dmg: 450, push: 800, desc: '敵全員を 大型も ふくめて 城の あたりまで ふっとばして 450ダメージ。' } });
  addCastle({ id: 'hj_kyodai', style: 'tower', name: '巨大化研究所', arch: 'neutral', color: '#58d854', ev: ['atk', 'def'],
    ult: { type: 'giant', name: 'きょだいか光線', charge: 70, dur: 10, atk: 1.0, guard: 0.5, fx: 63, desc: '味方全員が 10秒 きょだいか。攻撃 2倍・うける ダメージ 半分。' },
    sup: { name: 'メガきょだいか光線', dur: 16, atk: 1.6, guard: 0.7, desc: '味方全員が 16秒 きょだいか。攻撃 2.6倍・うける ダメージ 70%カット。' } });
  addCastle({ id: 'hj_hole', style: 'tower', name: 'ブラックホール天文台', arch: 'ctrl', color: '#6844fc', ev: ['ult', 'cd'],
    ult: { type: 'blackhole', name: 'ブラックホール', charge: 80, dur: 2.6, pull: 700, dmg: 380, radius: 230, desc: '敵の まんなかに ブラックホール。まわりの 敵を すいよせて、さいごに 大ばくはつ（380ダメージ）。' },
    sup: { name: 'ビッグバン', dur: 3.2, pull: 1400, dmg: 800, radius: 320, desc: '戦場じゅうの 敵を すいよせて、さいごに ビッグバン（800ダメージ）。' } });
  addCastle({ id: 'hj_gacha', style: 'building', name: 'おにそいガチャ城', arch: 'neutral', color: '#f878f8', ev: ['ult', 'inc'],
    ult: { type: 'gacha', name: 'おにそいガチャ', charge: 45, jackpot: 0.3, fx: 65, desc: 'ほかの 城の ひっさつ技が ランダムに 1つ 出る。30%で 超ひっさつ（大当たり）。ゲージが はやく たまる。' },
    sup: { name: 'おにそいガチャ 10連', jackpot: 0.8, desc: 'ほかの 城の ひっさつ技が 1つ 出る。80%で 超ひっさつ。' } });


  addCastle({ id: 'adv_me', style: 'castle', name: 'おにそい城', arch: 'neutral', color: '#f8b800',
    ult: Object.assign({}, NV.CASTLE_INDEX.futsuu.ult), sup: Object.assign({}, NV.CASTLE_INDEX.futsuu.sup), ev: [] });
  addCastle({ id: 'adv_usa', style: 'castle', name: 'サンスーサン宮殿', arch: 'ctrl', color: '#6844fc',
    ult: { type: 'cannon', name: '王の大砲', charge: 55, dmg: 320, range: 1300, desc: '大王の 大砲。近くの 敵に 320ダメージ＋ふっとばす。' },
    sup: { name: '王の大砲 一斉射撃', dmg: 500, range: 1900, desc: '' }, ev: ['atk', 'cd'] });
  addCastle({ id: 'adv_lieb', style: 'building', name: 'ベリベリサクサク宮殿', arch: 'beat', color: '#d82800',
    ult: { type: 'rally', name: '大集会', charge: 60, atk: 0.3, spd: 0.3, dur: 8, unit: 'kowahei', n: 6, desc: '味方全員 攻撃+30%・速さ+30%。コワシタクス団が 6人 出てくる。' },
    sup: { name: '全国大集会', atk: 0.5, dur: 10, n: 10, desc: '' }, ev: ['spd', 'cd'] });
  addCastle({ id: 'adv_chun', style: 'tower', name: 'チュンボラソ観測所', arch: 'ramp', color: '#00a800',
    ult: { type: 'freeze', name: '氷河の息', charge: 65, dur: 4, vuln: 1.5, desc: '敵全員を 4秒 停止。' },
    sup: { name: '大氷河', dur: 7, vuln: 2, desc: '' }, ev: ['def', 'ult'] });

  const cpUlt = (id, o) => Object.assign({}, NV.CASTLE_INDEX[id].ult, o || {});
  addCastle({ id: 'adv_seimai', style: 'tower', name: 'ラジパーク跡', arch: 'ctrl', color: '#3c78c8', ult: cpUlt('rajipark'), sup: null, ev: ['def', 'cd'] });
  addCastle({ id: 'adv_brom', style: 'building', name: '共和国議会', arch: 'beat', color: '#00a800', ult: cpUlt('broco'), sup: null, ev: ['atk', 'cd'] });
  addCastle({ id: 'adv_utsu', style: 'tower', name: 'うつゅー船', arch: 'neutral', color: '#b8f818', ult: cpUlt('asashark'), sup: null, ev: ['def', 'ult'] });
  addCastle({ id: 'adv_ogiado', style: 'castle', name: '長城の 門', arch: 'ctrl', color: '#bcbcbc', ult: cpUlt('futsuu', { dmg: 420 }), sup: null, ev: ['def', 'atk'] });
  addCastle({ id: 'adv_nesito', style: 'building', name: '敬虔の 神殿', arch: 'ctrl', color: '#9878f8', ult: cpUlt('pforest'), sup: null, ev: ['def', 'cd'] });
  addCastle({ id: 'adv_onisoius', style: 'tower', name: '北方の 陣営', arch: 'beat', color: '#d82800', ult: cpUlt('shisou'), sup: null, ev: ['atk', 'spd'] });
  addCastle({ id: 'adv_bakapanus', style: 'castle', name: 'バカパニヌスの 広場', arch: 'ramp', color: '#f8b800', ult: cpUlt('awani'), sup: null, ev: ['atk', 'inc'] });

  // ---- ボスの 軍の キャラ（hidden：一覧に 出ない） ----
  const BOSS_UNITS = [
    { id: 'usahei', name: 'うさぎ擲弾兵', frame: 'ボス', arch: 'beat', ai: 'dps', hidden: true,
      hp: 260, atk: 26, rate: 1.1, pre: 0.25, range: 130, area: false, speed: 85,
      cost: 0, cd: 99, bounty: 20, tags: ['small'],
      look: { shape: 'rabbit', color: '#fcfcfc', color2: '#bcbcbc', color3: '#0000bc', prop: 'miter', size: 1 },
      desc: 'ウサヨリッヒ大王の 擲弾兵。隊列が くずれない あいだ 攻撃1.5倍。', sum: '隊列の あいだ 攻撃1.5倍' },
    { id: 'jagaimo', name: 'じゃがいも', frame: 'ボス', arch: 'neutral', ai: 'econ', hidden: true,
      hp: 90, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 0, kb: 0,
      cost: 0, cd: 99, bounty: 50, tags: ['small'],
      look: { shape: 'potato', color: '#d9a441', color2: '#8a5a20', size: 1 },
      desc: '大王が 植えた じゃがいも。20秒で じゃがいも星人に 育つ。たおすと 大豆+50。', sum: '20秒で 育つ。たおすと 大豆+50' },
    { id: 'jagaseijin', name: 'じゃがいも星人', frame: 'ボス', arch: 'beat', ai: 'dps', hidden: true,
      hp: 500, atk: 45, rate: 1.2, pre: 0.3, range: 140, area: false, speed: 60,
      cost: 0, cd: 99, bounty: 60,
      look: { shape: 'potatoMan', color: '#d9a441', color2: '#8a5a20', size: 1.2 },
      desc: 'ほうっておかれた じゃがいもが 育った すがた。', sum: '育った じゃがいも' },
    { id: 'usayorihhi', name: 'ウサヨリッヒ大王', frame: 'ボス', arch: 'ctrl', ai: 'bomb', hidden: true,
      hp: 6000, atk: 92, rate: 2.2, pre: 0.5, range: 280, area: true, speed: 6, kb: 1,
      cost: 0, cd: 99, bounty: 600, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'rabbit', color: '#fcfcfc', color2: '#bcbcbc', color3: '#6844fc', eye: '#f83800', king: true, prop: 'flute', size: 2.3, drawScale: 1.9, bossAura: '#6844fc' },
      desc: '城の前に 陣取る 大王。フルートを ふく。', sum: '城の前に 陣取る 大王' },
    { id: 'oldfritz', name: 'ウサヨリッヒ大王', frame: 'ボス', arch: 'ctrl', ai: 'bomb', hidden: true,
      hp: 5400, atk: 560, rate: 3.4, pre: 0.9, range: 170, area: true, speed: 14, kb: 2,
      cost: 0, cd: 99, bounty: 800, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'rabbit', color: '#d8d8d8', color2: '#9c9c9c', color3: '#0000bc', old: true, prop: 'cane', size: 2.6, drawScale: 2.1, bossAura: '#f8b800' },
      desc: '奇跡の あとに 出陣する 老いた 大王。杖を ついて ゆっくり 前進し、重い 一撃。', sum: '遅いが 一撃の 重い 超大型' },
    // ---- リープクネシト ----
    { id: 'liebknesit', name: 'リープクネシト', frame: 'ボス', arch: 'beat', ai: 'bomb', hidden: true,
      hp: 7200, atk: 70, rate: 1.8, pre: 0.4, range: 260, area: true, speed: 6, kb: 1,
      cost: 0, cd: 99, bounty: 600, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#3c3c3c', color3: '#503000', hair: 'sides', face: 'megane', prop: 'flag', size: 1.5, drawScale: 2.4, bossAura: '#d82800' },
      desc: '宮殿の バルコニーで 演説する。', sum: 'バルコニーで 演説する' },
    { id: 'kowahei', name: 'コワシタクス団', frame: 'ボス', arch: 'beat', ai: 'dps', hidden: true,
      hp: 110, atk: 16, rate: 1.0, pre: 0.2, range: 120, area: false, speed: 110,
      cost: 0, cd: 99, bounty: 15, tags: ['small'],
      look: { shape: 'human', color: '#f0d0b0', color2: '#a81000', color3: '#503000', hair: 'spiky', prop: 'hammer', size: 0.95 },
      desc: '赤い 小型兵。数で くる。', sum: '数で くる 赤い 小型兵' },
    // ---- チュンボルト ----
    { id: 'chunbolt', name: 'チュンボルト', frame: 'ボス', arch: 'ramp', ai: 'bomb', hidden: true,
      hp: 7800, atk: 75, rate: 2.0, pre: 0.5, range: 300, area: true, speed: 6, kb: 1,
      cost: 0, cd: 99, bounty: 600, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#005800', color3: '#ac7c00', hair: 'curly', prop: 'scope', size: 1.5, drawScale: 2.4, bossAura: '#00e8d8' },
      desc: 'なんでも 測る 探検家。', sum: 'なんでも 測る' },
    // ---- ステージ2・3の ボス本体 と しかけ ----
    { id: 'seimai_b', name: 'ほんだせいまい', frame: 'ボス', arch: 'ctrl', ai: 'bomb', hidden: true,
      hp: 10500, atk: 95, rate: 2.0, pre: 0.5, range: 320, area: true, speed: 8, kb: 1,
      cost: 0, cd: 99, bounty: 800, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'bird', color: '#a4d8f8', color2: '#3c78c8', prop: 'none', size: 1.6, drawScale: 2.4, bossAura: '#a4e4fc' },
      desc: 'せいらいの 元飼いラジ。巨大化して 暴走した すえに 死んだ アオラジの 亡霊。', sum: '巨大アオラジの 亡霊' },
    { id: 'brom_b', name: 'ブロムウェル', frame: 'ボス', arch: 'beat', ai: 'bomb', hidden: true,
      hp: 10000, atk: 110, rate: 1.8, pre: 0.4, range: 280, area: true, speed: 8, kb: 1,
      cost: 0, cd: 99, bounty: 800, tags: ['big', 'broco'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'broco', color: '#3c8c3c', color2: '#1c4c1c', size: 1.6, drawScale: 2.4, bossAura: '#58d854' },
      desc: 'ブロボン朝を ほろぼした 共和主義者の ブロコリー。', sum: '共和主義の ブロコリー' },
    { id: 'utsu_b', name: 'うつゅー人', frame: 'ボス', arch: 'neutral', ai: 'bomb', hidden: true,
      hp: 9500, atk: 90, rate: 1.6, pre: 0.4, range: 300, area: true, speed: 8, kb: 1,
      cost: 0, cd: 99, bounty: 800, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'utsuyu', color: '#6844fc', color2: '#4428bc', size: 1, drawScale: 2.3, bossAura: '#9878f8' },
      desc: '海の 底から きた うつゅー人。1億円 あげると いってくる。', sum: '1億円 あげる' },
    { id: 'utsuyu', name: 'うつゅー人', frame: 'コンボ', arch: 'combo', ai: 'dps',
      hp: 1400, atk: 70, rate: 1.6, pre: 0.4, range: 280, area: true, speed: 45, kb: 3,
      cost: 900, cd: 25, bounty: 300,
      look: { shape: 'utsuyu', color: '#6844fc', color2: '#4428bc', size: 1 },
      desc: 'アワニ湾で たおした うつゅー人が なかまに なった。出ると 味方の キリンの像を 1体 前に おく。「僕 今 恋してる」', sum: '出ると キリンの像を おく' },
    { id: 'kirinzou', name: 'キリンの像', frame: 'ボス', arch: 'ctrl', ai: 'econ', hidden: true,
      hp: 1600, atk: 40, rate: 2.2, pre: 0.4, range: 420, area: true, speed: 0, kb: 0,
      cost: 0, cd: 99, bounty: 100, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'tall', color: '#f8d878', color2: '#ac7c00', size: 1.3 },
      desc: 'うつゅー人が おいていく キリンの 像。うごかないが 遠くまで 攻撃する。', sum: 'うごかない。遠くまで 攻撃' },
    { id: 'ogiado_b', name: 'オギアドゥルガン帝', frame: 'ボス', arch: 'ctrl', ai: 'bomb', hidden: true,
      hp: 14000, atk: 150, rate: 1.8, pre: 0.4, range: 300, area: true, speed: 8, kb: 1,
      cost: 0, cd: 99, bounty: 1200, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#e4e4e4', color3: '#f8b800', hair: 'curly', prop: 'flag', size: 1.5, drawScale: 2.5, bossAura: '#f8b800' },
      desc: '旅する 皇帝。長城を きずく。', sum: '長城を きずく 皇帝' },
    { id: 'nesito_b', name: 'ネシトチュニス帝', frame: 'ボス', arch: 'ctrl', ai: 'bomb', hidden: true,
      hp: 15000, atk: 130, rate: 1.8, pre: 0.4, range: 300, area: true, speed: 7, kb: 1,
      cost: 0, cd: 99, bounty: 1200, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#6844fc', color3: '#f8b800', hair: 'sides', face: 'megane', prop: 'none', size: 1.5, drawScale: 2.5, bossAura: '#9878f8' },
      desc: '敬虔なる 皇帝。平和の 時代を もたらす。', sum: '平和の 皇帝' },
    { id: 'onisoius_b', name: 'オニソイウス帝', frame: 'ボス', arch: 'beat', ai: 'bomb', hidden: true,
      hp: 14000, atk: 160, rate: 1.7, pre: 0.4, range: 300, area: true, speed: 8, kb: 1,
      cost: 0, cd: 99, bounty: 1200, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'human', color: '#f0d0b0', color2: '#7c7c7c', color3: '#d82800', hair: 'curly', prop: 'scope', size: 1.5, drawScale: 2.5, bossAura: '#d82800' },
      desc: '哲人皇帝。自ソイ録を 書きながら 戦う。', sum: '哲人皇帝' },
    { id: 'bakapanus_b', name: 'バカパニヌス帝', frame: 'ボス', arch: 'ramp', ai: 'bomb', hidden: true,
      hp: 16000, atk: 170, rate: 2.2, pre: 0.5, range: 320, area: true, speed: 7, kb: 1,
      cost: 0, cd: 99, bounty: 1200, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'monkey', color: '#503000', color2: '#000000', hi: '#f8b800', angry: true, size: 2.0, drawScale: 2.0, bossAura: '#f8b800' },
      desc: '領土を さいだいに ひろげた 皇帝。大岩を なげる。', sum: '大岩を なげる 皇帝' },
    { id: 'choujou', name: 'オギアドゥルガンの長城', frame: 'ボス', arch: 'ctrl', ai: 'econ', hidden: true,
      hp: 2600, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 0, kb: 0,
      cost: 0, cd: 99, bounty: 50, tags: ['wall', 'big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'wall', color: '#bcbcbc', color2: '#7c7c7c', size: 1.4 },
      desc: '皇帝が きずく 長城。とおせんぼ する。', sum: 'とおせんぼ' },
    { id: 'kinenchu', name: '記念柱', frame: 'ボス', arch: 'ctrl', ai: 'econ', hidden: true,
      hp: 4000, atk: 0, rate: 1, pre: 0.2, range: 0, area: false, speed: 0, kb: 0,
      cost: 0, cd: 99, bounty: 200, tags: ['big'],
      abilities: [{ type: 'immune', list: ['slow', 'stop', 'weaken', 'knock'] }],
      look: { shape: 'tall', color: '#fce0a8', color2: '#ac7c00', size: 1.6 },
      desc: 'バカパニヌス帝の 記念柱。ある あいだ 皇帝の 軍の 攻撃 +50%。', sum: 'ある あいだ 敵の 攻撃 +50%' },
    { id: 'denkiunagi', name: '電気ウナギ', frame: 'ボス', arch: 'ctrl', ai: 'econ', hidden: true,
      hp: 500, atk: 6, rate: 2.6, pre: 0.3, range: 150, area: true, speed: 0, kb: 0,
      cost: 0, cd: 99, bounty: 120,
      abilities: [{ type: 'stop', chance: 0.5, dur: 1.0 }, { type: 'immune', list: ['knock'] }],
      look: { shape: 'serpent', color: '#f8d878', color2: '#ac7c00', size: 1 },
      desc: '戦場の まん中の 沼に すむ。近づいた 敵を しびれさせる。', sum: '近づくと しびれる' },
    { id: 'pengin', name: 'チュンボルトペンギン', frame: 'ボス', arch: 'beat', ai: 'dps', hidden: true,
      hp: 240, atk: 30, rate: 1.1, pre: 0.25, range: 120, area: false, speed: 95,
      cost: 0, cd: 99, bounty: 25, tags: ['small'],
      look: { shape: 'bird', color: '#282828', color2: '#fcfcfc', size: 1 },
      desc: '海流に のって やってくる。', sum: '海流に のって くる' },
  ];
  for (const u of BOSS_UNITS) {
    u.idx = NV.UNITS.length;
    u.tags = u.tags || [];
    u.abilities = u.abilities || [];
    if (u.bounty == null) u.bounty = Math.round(u.cost * NV.CONFIG.BOUNTY_RATE);
    u.attacks = u.atk > 0 || u.abilities.some(a => a.type === 'knock' || a.type === 'burn' || a.type === 'steal');
    u.brief = u.sum;
    NV.UNITS.push(u);
    NV.UNIT_INDEX[u.id] = u;
  }

  // ---- 戦闘中の メッセージ（engine の advmsg イベントの 番号） ----
  NV.ADV_MSG = {
    1: { cut: 'おにそいタイム！', sub: '大豆と 再生産が 2倍！', col: '#f8b800', mine: true, sound: 'pinch', life: 2 },
    10: { cut: 'ウサヨリッヒ大王', sub: '「余は 国家第一の しもべである！」', col: '#6844fc', mine: false, life: 3.2, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    11: { pop: '斜行戦術！ 隊列 攻撃1.5倍', col: '#f87858', sound: 'warcry' },
    12: { pop: '隊列が くずれた！', col: '#58d854', h: 60 },
    13: { pop: 'じゃがいも星人令！', col: '#f8b800', sound: 'farm' },
    14: { pop: 'じゃがいも星人が 育った！', col: '#f87858' },
    15: { cut: 'フルートの演奏会', sub: '8秒間 敵の 攻撃が 2倍速！ 大王は 無防備（ダメージ2倍）', col: '#f878f8', mine: false, life: 2.6, sound: 'ult' },
    16: { cut: 'デンプンブルクの奇跡！', sub: '大王が よみがえった！', col: '#6844fc', mine: false, life: 3.2, shake: 5, shakeT: 1, flash: 1, booms: 4, sound: 'gyakuten', letter: 3.2 },
    17: { pop: '演奏会 おわり', col: '#d8d8d8', h: 60 },
    2: { pop: 'ターゲット しゅつげん！', col: '#f83800', h: 60, sound: 'pinch' },
    30: { cut: 'リープクネシト', sub: '宮殿の バルコニーから 演説を はじめた！', col: '#d82800', mine: false, life: 3, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.2, tint: '#000000' },
    31: { cut: 'ただ一人の反対票', sub: 'さいごに とった レリックが この戦いでは 否決された', col: '#d82800', mine: false, life: 2.6 },
    32: { pop: 'ゼネスト！ 大豆が 4秒 とまる', col: '#f87858', sound: 'deny' },
    33: { pop: 'コワシタクス団の蜂起！', col: '#f83800', sound: 'warcry' },
    34: { cut: '共和国宣言', sub: '10秒間 小型キャラが 手を止める（大型は 止まらない）', col: '#d82800', mine: false, life: 2.6, sound: 'ult' },
    35: { cut: 'にもかかわらず！', sub: 'すべての 技の 間隔が 半分に！', col: '#d82800', mine: false, life: 2.6, shake: 3, flash: 0.5, sound: 'gyakuten' },
    40: { cut: 'チュンボルト', sub: '「すべては つながっている！」', col: '#00a800', mine: false, life: 3, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.2, tint: '#000000' },
    41: { cut: '万物測定 かんりょう', sub: 'いちばん 出した キャラを 標本に して つかってくる！', col: '#00a800', mine: false, life: 2.4, sound: 'magic' },
    42: { pop: 'チュンボラソ登頂！ 小型は 高山病（足 -30%）', col: '#a4e4fc', sound: 'wind' },
    43: { pop: 'チュンボルト海流！', col: '#3cbcfc', sound: 'wind', shake: 2 },
    44: { cut: 'オニソコスモス', sub: '星座で むすばれた 敵どうしが 強化を わけあう', col: '#6844fc', mine: false, life: 2.8, flash: 0.6, sound: 'gyakuten' },
    20: { pop: 'はんこつ！ 寝返った！', col: '#58d854', sound: 'crit' },
    50: { cut: 'げきは！！', sub: 'ボスを たおした！', col: '#f8b800', mine: true, life: 3.6, shake: 7, shakeT: 1.8, flash: 1, booms: 12, sound: 'gyakuten', quake: 18, quakeT: 2.4 },
    53: { cut: 'とどめ！', sub: '', col: '#f83800', mine: true, life: 1.4, shake: 6, shakeT: 1, flash: 1, booms: 4, sound: 'crit', quake: 12, quakeT: 1 },
    54: { booms: 2, shake: 3, shakeT: 0.4 },
    51: { pop: 'ゴゴゴゴ… 前進！', col: '#f87858', h: 90, shake: 4, shakeT: 0.6, sound: 'boom', dust: 1 },
    21: { pop: 'ふたご！', col: '#f8b8f8', h: 50 },
    60: { pop: 'ゴゴゴゴゴ…！！', col: '#f83800', h: 110, shake: 7, shakeT: 2, flash: 0.8, booms: 5, tint: '#f83800', sound: 'boom' },
    61: { pop: 'ワーーッ！！', col: '#f8b800', h: 90, shake: 3, shakeT: 1, sound: 'warcry' },
    62: { pop: 'ドンガラガッシャーン！！', col: '#e45c10', h: 100, shake: 9, shakeT: 1.2, flash: 0.8, booms: 2, sound: 'boom' },
    63: { pop: 'ムキムキーッ！！', col: '#58d854', h: 110, shake: 5, shakeT: 0.8, flash: 0.6, tint: '#58d854', sound: 'gyakuten' },
    64: { pop: 'すいこまれる〜〜', col: '#9878f8', h: 80, hole: 2.6, tint: '#000000', sound: 'magic' },
    65: { pop: 'ガチャ！ ガラガラ…', col: '#f8b8f8', h: 80, sound: 'coin' },
    66: { cut: '大当たり！！！', sub: '超ひっさつが 出た！', col: '#f8b800', mine: true, life: 1.4, flash: 0.8, shake: 4, sound: 'gyakuten' },
    67: { pop: 'ドッカーン！！', col: '#f878f8', h: 90, booms: 4, shake: 8, shakeT: 0.8, flash: 0.9 },
    68: { pop: 'ドカン！', col: '#f87858', h: 40, boom: 1 },
    69: { cut: 'ちゃぶ台 がえし！！', sub: 'ちゃぶ台が 戦場ごと ひっくりかえした！', col: '#e45c10', mine: true, life: 2.2, shake: 9, shakeT: 1.2, flash: 0.8, booms: 2, sound: 'boom' },
    55: { dust: 1 },
    80: { cut: 'ほんだせいまい', sub: '「ホフ……ホフ……（せいらい…… どこ……）」', col: '#a4e4fc', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    81: { pop: 'ホフホフの 暴風！ 足が おそくなる', col: '#a4e4fc', h: 80, sound: 'boom' },
    82: { cut: 'せいらいを よぶ 声', sub: '「せいらい〜〜…」 亡霊の せいらいが あらわれた', col: '#a4e4fc', mine: false, life: 2.6, sound: 'ult' },
    83: { cut: '巨大化の 暴走！', sub: 'せいまいが さらに 巨大化。攻撃 1.5倍・足が 3倍', col: '#f83800', mine: false, life: 2.6, sound: 'gyakuten' },
    90: { cut: 'ブロムウェル', sub: '「ブロボン朝は ほろんだ！ 王など いらぬ！」', col: '#58d854', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    91: { pop: 'ニューブロコ軍！', col: '#58d854', h: 80, sound: 'warcry' },
    92: { cut: '王政廃止！', sub: 'いちばん 高い キャラが 処刑された', col: '#d82800', mine: false, life: 2.6, sound: 'boom' },
    93: { cut: '護ブロ卿 就任', sub: 'ブロムウェルの 軍は うける ダメージ -30%・大豆 2倍', col: '#58d854', mine: false, life: 2.6, sound: 'ult' },
    100: { cut: 'うつゅー人', sub: '「僕 今 恋してる」', col: '#b8f818', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    101: { cut: '1億円 あげる！', sub: 'さいふが いっぱいに！ でも 6秒で…？', col: '#f8b800', mine: false, life: 2.6, sound: 'coin' },
    102: { pop: '「なにかの まちがいだ」（大豆 0）', col: '#b8f818', h: 80, sound: 'magic' },
    103: { pop: 'キリンの 像！「どうして こうなった」', col: '#f8d878', h: 80, sound: 'warcry' },
    104: { pop: 'さらわれた！', col: '#b8f818', h: 80, sound: 'magic' },
    163: { pop: '援軍 とうちゃく！', col: '#fce0a8', h: 60, sound: 'warcry' },
    160: { pop: '全員集合！ 攻撃 +50%', col: '#f8b800', h: 90, sound: 'warcry' },
    161: { cut: '逆転の のろし！', sub: '味方全員 全回復＋攻撃 +50%', col: '#f83800', mine: true, life: 2.2, sound: 'gyakuten' },
    162: { pop: '大砲 発射！', col: '#fca044', h: 60, sound: 'boom' },
    105: { pop: '「僕 今 恋してる」', col: '#9878f8', h: 70, sound: 'magic' },
    106: { pop: '「どうして こうなった」', col: '#9878f8', h: 70, sound: 'magic' },
    107: { pop: '「なにかの まちがいだ」', col: '#9878f8', h: 70, sound: 'magic' },
    110: { cut: 'オギアドゥルガン帝', sub: '「余は 旅する 皇帝。ここに 長城を きずこう」', col: '#f8b800', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    111: { pop: '長城を きずいた！', col: '#bcbcbc', h: 80, sound: 'warcry' },
    112: { pop: '巡幸！ 皇帝が 前線に！', col: '#f8b800', h: 80, sound: 'boom' },
    113: { cut: 'チュンテオン 再建', sub: '皇帝と 軍が 回復した', col: '#f8b800', mine: false, life: 2.6, sound: 'ult' },
    120: { cut: 'ネシトチュニス帝', sub: '「争いは やめよう。平和が いちばんだ」', col: '#9878f8', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    121: { pop: 'ピウソイの 祈り（軍が 回復）', col: '#9878f8', h: 80, sound: 'magic' },
    122: { cut: 'パクス・オニソイア', sub: '平和の 時代… 6秒 召喚できない', col: '#9878f8', mine: false, life: 2.6, sound: 'ult' },
    123: { pop: '長い 治世（軍の 攻撃 じわじわ アップ）', col: '#9878f8', h: 80, sound: 'warcry' },
    130: { cut: 'オニソイウス帝', sub: '「おぼえておけ。おまえも いつかは 死ぬ」', col: '#d82800', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    131: { cut: '自ソイ録', sub: '皇帝は 考えごと ちゅう… 5秒 ダメージ むこう', col: '#bcbcbc', mine: false, life: 2.6, sound: 'ult' },
    132: { pop: '疫病が ひろがった！', col: '#88d800', h: 80, sound: 'magic' },
    133: { cut: 'オニソオンニ戦争', sub: '北の 鬼たちが おしよせる！', col: '#d82800', mine: false, life: 2.6, sound: 'warcry' },
    140: { cut: 'バカパニヌス帝', sub: '「余の 版図は 大岩の とどく ところまで！」', col: '#f8b800', mine: false, life: 3.4, sound: 'bigin', quake: 10, quakeT: 1.4, letter: 3.4, tint: '#000000' },
    141: { pop: '大岩の 雨！', col: '#ac7c00', h: 80, sound: 'boom' },
    142: { cut: '最大版図', sub: '皇帝の 軍が 一気に 進軍！', col: '#f8b800', mine: false, life: 2.6, sound: 'warcry' },
    143: { cut: '記念柱', sub: '柱が ある あいだ 皇帝の 軍の 攻撃 +50%。柱を こわせ！', col: '#f8b800', mine: false, life: 2.6, sound: 'ult' },
    150: { cut: 'つぎの 皇帝が あらわれた！', sub: '', col: '#f8b800', mine: false, life: 2.6, sound: 'bigin' },
    71: { pop: 'たまや〜！', col: '#f878f8', h: 60, boom: 1 },
    72: { pop: 'コピー！', col: '#d8d8d8', h: 50 },
    73: { pop: 'おにそい教に 入信！', col: '#b8f818', h: 60, sound: 'magic' },
    74: { pop: 'ドーン！', col: '#f8b800', h: 50 },
    70: { pop: '豆まき！', col: '#f8d878', h: 50, sound: 'tap' },
  };
})(typeof window !== 'undefined' ? window : globalThis);

// 頂上決戦の 景色（ボスごと）
(function (NV) {
  NV.ADV_BOSS_THEME = {
    usa: { id: 'b_usa', sky: '#280010', low: '#881400', far: '#3c0c00', hill: ['#3c1c00', '#1c0c00'], cloud: ['#7c2c3c', '#3c0c1c'], gnd: ['#6c8c00', '#3c5c00', '#1c2c00', '#503000', '#2c1800', '#fca044'], embers: true, stars: true, boss: true },
    lieb: { id: 'b_lieb', sky: '#14141c', low: '#3c2c3c', far: '#202020', hill: ['#3c3c3c', '#1c1c1c'], cloud: ['#5c5c6c', '#2c2c3c'], gnd: ['#7c7c7c', '#5c5c5c', '#3c3c3c', '#503000', '#2c1800', '#bcbcbc'], rain: true, lightning: true, boss: true },
    chun: { id: 'b_chun', sky: '#0c1c3c', low: '#5c7cbc', far: '#e4f0fc', hill: ['#fcfcfc', '#a4c4fc'], cloud: ['#7c8cac', '#3c4c6c'], gnd: ['#fcfcfc', '#e4f0fc', '#a4c4fc', '#7c7c7c', '#503000', '#fcfcfc'], snow: true, blizzard: true, boss: true },
  };
})((typeof window !== 'undefined' ? window : globalThis).NV);

// ---- ステージ（チュンヤス山脈 → オニソイ川 → オニソ遺跡） ----
(function (NV) {
  const A = NV.ADV;
  const G = (sky, low, far, hill, cloud, gnd, extra) => Object.assign({ sky, low, far, hill, cloud, gnd }, extra || {});
  const KUSA = ['#b8f818', '#00b800', '#005800', '#ac7c00', '#503000', '#fce0a8'];
  const IWA = ['#a8a8a8', '#7c7c7c', '#4c4c4c', '#7c5c3c', '#3c2c1c', '#d8d8d8'];
  const YUKI = ['#fcfcfc', '#e4f0fc', '#a4c4fc', '#7c7c7c', '#503000', '#fcfcfc'];
  const SUNA = ['#fce0a8', '#f8d878', '#e4a050', '#e4a050', '#ac7c00', '#fcfcfc'];
  const ISHI = ['#3c5c7c', '#2c4c6c', '#1c2c4c', '#5c4c3c', '#2c2018', '#7cbcd8'];
  A.STAGES = [
    { id: 'yama', name: 'チュンヤス山脈', sub: 'チュンヤス帝国（C国）の 歴史が 眠る 山', intro: '山頂から 死者の 怨念が きこえる…',
      floors: ['一合目', '二合目', '三合目', '四合目', '五合目', '六合目', '七合目'], start: 'ふもと', goal: '頂上', bossTitle: '頂上決戦', geo: 'up',
      bosses: ['usa', 'lieb', 'chun'], stars: A.STARS, pool: A.MISSION_POOL, rest: [2, 4, 6],
      goals: { kills: A.MISSION.kills.goal, money: A.MISSION.money.goal, target: A.MISSION.target.goal },
      foe: { atk: 0, def: 0, inc: 0, hp: 1, cpu: 1 }, boss: { atk: 0, def: 0, inc: 0, money: 100 }, weird: false,
      themes: [
        G('#3cbcfc', '#a4e4fc', '#58d854', ['#00b800', '#005800'], ['#fcfcfc', '#a4e4fc'], KUSA),
        G('#3cbcfc', '#a4e4fc', '#00a800', ['#00a800', '#004800'], ['#fcfcfc', '#a4e4fc'], KUSA),
        G('#3cbcfc', '#bcdcfc', '#7c9c7c', ['#5c8c3c', '#3c5c2c'], ['#fcfcfc', '#a4e4fc'], ['#a8d878', '#6c9c3c', '#3c5c00', '#7c7c7c', '#503000', '#fce0a8']),
        G('#58a0f8', '#bcdcfc', '#8c8c8c', ['#9c9c9c', '#5c5c5c'], ['#fcfcfc', '#bcbcbc'], IWA),
        G('#2c7cf8', '#fcfcfc', '#bcbcbc', ['#a8a8a8', '#6c6c6c'], ['#fcfcfc', '#e4f0fc'], IWA),
        G('#a4c4fc', '#e4f0fc', '#fcfcfc', ['#fcfcfc', '#a4c4fc'], ['#fcfcfc', '#bcbcbc'], YUKI, { snow: true }),
        G('#203070', '#7c9cdc', '#e4f0fc', ['#fcfcfc', '#7c9cdc'], ['#5c6c9c', '#3c4c7c'], YUKI, { snow: true, stars: true }),
      ] },
    { id: 'kawa', name: 'オニソイ川', sub: '山頂から アワニ湾へ くだる 川', intro: '海の 底から 死者の 怨念が きこえる…',
      floors: ['源流', '上流', '中流', '下流', '河口'], start: '頂上', goal: 'アワニ湾', bossTitle: 'アワニ湾の 決戦', geo: 'river',
      bosses: ['seimai', 'brom', 'utsu'], stars: [[3, 4], [4, 4], [4, 5], [5, 5], [5, 5]],
      pool: [['kills', 'money', 'target'], ['base', 'kills', 'money', 'target'], ['base', 'kills', 'money', 'target'], ['base', 'base', 'kills', 'target'], ['base']],
      rest: [1, 3, 5], goals: { kills: [16, 18, 20, 22, 24], money: [1600, 1800, 2000, 2200, 2400], target: [3000, 3500, 4000, 4500, 5000] },
      foe: { atk: 0.15, def: 0.1, inc: 0.15, hp: 1.3, cpu: 2 }, boss: { atk: 0.12, def: 0.1, inc: 0.2, money: 200 }, weird: true,
      themes: [
        G('#a4c4fc', '#e4f0fc', '#3c7c5c', ['#2c5c3c', '#1c3c2c'], ['#fcfcfc', '#bcbcbc'], ['#a8d878', '#5c8c3c', '#2c4c1c', '#7c7c7c', '#3c2c1c', '#e4f0fc'], { river: '#7cc8f8' }),
        G('#58b8f8', '#a4e4fc', '#005800', ['#007800', '#003800'], ['#fcfcfc', '#a4e4fc'], ['#58d854', '#00a800', '#005800', '#7c5c3c', '#3c2c1c', '#fce0a8'], { river: '#3cbcfc' }),
        G('#3cbcfc', '#a4e4fc', '#58d854', ['#00b800', '#005800'], ['#fcfcfc', '#a4e4fc'], KUSA, { river: '#3cbcfc' }),
        G('#f87858', '#fca044', '#883000', ['#6c3800', '#3c1c00'], ['#fcb8a8', '#f87858'], ['#e45c10', '#a84000', '#503000', '#7c4800', '#3c2000', '#fca044'], { river: '#f8a878', sun: true }),
        G('#58b8f8', '#fce0a8', '#0058f8', ['#3cbcfc', '#0078f8'], ['#fcfcfc', '#fce0a8'], SUNA, { river: '#0078f8' }),
      ] },
    { id: 'iseki', name: 'オニソ遺跡', sub: '海の 底に しずむ、歴史から 消された 帝国の 跡', intro: '遺跡の 奥から 四人の 皇帝の 声が きこえる…',
      floors: ['第一層', '第二層', '第三層', '第四層', '第五層'], start: '入口', goal: '最深部', bossTitle: '皇帝の間', geo: 'deep',
      bosses: ['ogiado', 'nesito', 'onisoius', 'bakapanus'], seq: true, stars: [[5, 5], [5, 5], [5, 5], [5, 5], [5, 5]],
      pool: [['base', 'kills', 'target'], ['base', 'kills', 'target'], ['base', 'target'], ['base', 'target'], ['base']],
      rest: [1, 3, 5], goals: { kills: [24, 26, 28, 30, 32], money: [2600, 2800, 3000, 3200, 3400], target: [5500, 6000, 6500, 7000, 7500] },
      foe: { atk: 0.45, def: 0.25, inc: 0.38, hp: 1.9, cpu: 2 }, boss: { atk: 0.4, def: 0.25, inc: 0.45, money: 400 }, weird: true,
      themes: [
        G('#0078f8', '#3cbcfc', '#2c5c8c', ['#3c6c9c', '#1c3c6c'], ['#5ca8e8', '#3c88c8'], ISHI, { bubbles: true, rays: true }),
        G('#0058c8', '#2c9ce8', '#1c4c7c', ['#2c5c8c', '#1c3c5c'], ['#3c88c8', '#2c68a8'], ISHI, { bubbles: true, rays: true }),
        G('#003c9c', '#1c6cbc', '#1c3c6c', ['#1c4c7c', '#0c2c4c'], ['#2c5c9c', '#1c3c7c'], ISHI, { bubbles: true }),
        G('#00205c', '#0c4c8c', '#0c2c4c', ['#0c3c5c', '#04182c'], ['#1c3c6c', '#0c2c4c'], ['#2c4c5c', '#1c3c4c', '#0c1c2c', '#3c3020', '#1c1810', '#5c8ca8'], { bubbles: true }),
        G('#000c2c', '#04244c', '#080c1c', ['#0c1c3c', '#000814'], ['#0c1c3c', '#040c1c'], ['#1c2c3c', '#0c1c2c', '#04080c', '#2c2010', '#100c08', '#3c5c7c'], { bubbles: true, stars: true }),
      ] },
  ];
  A.STAGES[0].themes.forEach((t, i) => t.id = 'st0_' + i);
  A.STAGES[1].themes.forEach((t, i) => t.id = 'st1_' + i);
  A.STAGES[2].themes.forEach((t, i) => t.id = 'st2_' + i);
  // ボス戦の 景色（ステージ2・3）
  Object.assign(NV.ADV_BOSS_THEME, {
    seimai: { id: 'b_seimai', sky: '#000c2c', low: '#0c3c6c', far: '#0058c8', hill: ['#0c2c5c', '#04142c'], cloud: ['#3c5c8c', '#1c2c5c'], gnd: SUNA.map(c => c), stars: true, moon: true, river: '#0058c8', bubbles: true, boss: true },
    brom: { id: 'b_brom', sky: '#3c1c1c', low: '#883000', far: '#0058c8', hill: ['#2c3c2c', '#1c2c1c'], cloud: ['#5c3c3c', '#3c1c1c'], gnd: SUNA.map(c => c), embers: true, river: '#0058c8', boss: true },
    utsu: { id: 'b_utsu', sky: '#14002c', low: '#3c1c6c', far: '#0058c8', hill: ['#1c1c3c', '#0c0c1c'], cloud: ['#3c3c7c', '#20205c'], gnd: SUNA.map(c => c), stars: true, river: '#0058c8', lightning: true, boss: true },
  });
  for (const id of ['ogiado', 'nesito', 'onisoius', 'bakapanus'])
    NV.ADV_BOSS_THEME[id] = { id: 'b_' + id, sky: '#08001c', low: '#2c1c3c', far: '#3c2c1c', hill: ['#2c2418', '#140c08'], cloud: ['#3c2c4c', '#1c142c'], gnd: ['#5c4c3c', '#3c3020', '#1c1810', '#7c5c2c', '#2c2010', '#f8b800'], bubbles: true, embers: true, boss: true };
  // いまの ステージの 設定を A に 反映（合目の 数・★・ミッション）
  A.applyStage = i => {
    const S = A.STAGES[i] || A.STAGES[0];
    A.FLOORS = S.floors.length; A.STARS = S.stars; A.MISSION_POOL = S.pool; A.REST_AT = S.rest;
    for (const k in S.goals) A.MISSION[k].goal = S.goals[k];
    return S;
  };
  A.stageTheme = (i, f) => { const S = A.STAGES[i] || A.STAGES[0]; return S.themes[Math.max(0, Math.min(S.themes.length - 1, f))]; };
})((typeof window !== 'undefined' ? window : globalThis).NV);

// ---- アドベンチャーだけの とうし先 ----
(function (NV) {
  Object.assign(NV.EV, {
    hp:     { name: 'たいりょく', icon: 'heart',  per: 0.08, what: 'みかたの 体力' },
    kb:     { name: 'ふっとばし', icon: 'fist',   per: 0.15, what: '敵を ふっとばす きょり' },
    start:  { name: 'じゅんび',   icon: 'bag',    per: 0.10, what: 'はじめの 大豆（さいふの）', pre: true },
  });
})((typeof window !== 'undefined' ? window : globalThis).NV);
