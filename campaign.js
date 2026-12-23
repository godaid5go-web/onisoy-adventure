/* =========================================================================
 *  ぜんこくせいは（ストーリーモード）
 *  A国 から Z国 まで、1つずつ せめていく。
 *  国ごとに きまった デッキがあり、あとの国ほど 強くなる。
 *
 *  国を ふやす・かえる：下の COUNTRIES を 書きかえるだけ。
 *    units / castle … あいての デッキ（5体＋城）
 *    arch          … 一覧に 出す デッキの タイプ（3すくみの ヒントにも 使う）
 *    hard          … 強さを すこし 足す・引く（ふつうは 0。ボスの国は 1 など）
 *  強さ（CPUの レベル・大豆・攻撃力など）は 国の じゅんばんから 自動で きまる（NV.campLevel）。
 * ========================================================================= */
(function (G) {
  const NV = G.NV;

  const COUNTRIES = [
    { id: 'A', arch: 'neutral', castle: 'futsuu',
      units: ['daizuhei', 'kabemame', 'onooni', 'broccoli', 'goutou'], },
    { id: 'B', arch: 'ctrl', castle: 'asashark',
      units: ['tshark', 'gshark', 'kshark', 'shark', 'kabemame'], },
    { id: 'C', arch: 'ramp', castle: 'shachoch',
      units: ['kabemame', 'kanezuru', 'shacho', 'chokkinbako', 'bakapan'], },
    { id: 'D', arch: 'ctrl', castle: 'asashark',
      units: ['kabemame', 'kooorioni', 'sakuranbima', 'daizuhei', 'onooni'], },
    { id: 'E', arch: 'beat', castle: 'moni',
      units: ['daizuhei', 'goutou', 'interimegane', 'yuniyuni', 'sankyoudai'], },
    { id: 'F', arch: 'neutral', castle: 'shiran',
      units: ['daizuhei', 'kabemame', 'yuniyuni', 'shark', 'dancerraji'], },
    { id: 'G', arch: 'combo', castle: 'rajipark',
      units: ['aoraji', 'dancerraji', 'ahoraji', 'seirai', 'rainbowraji'], },
    { id: 'H', arch: 'beat', castle: 'hmarket', hard: 1,
      units: ['daizuhei', 'goutou', 'interimegane', 'yuniyuni', 'fukuramufukurou'], },
    { id: 'I', arch: 'neutral', castle: 'rajipark',
      units: ['aoraji', 'dancerraji', 'kabemame', 'onooni', 'daizuhei'], },
    { id: 'J', arch: 'beat', castle: 'moni',
      units: ['sankyoudai', 'ouendan', 'ouenoni', 'onisoisama', 'onooni'], },
    { id: 'K', arch: 'ramp', castle: 'shachoch',
      units: ['kabemame', 'kanezuru', 'chokkinbako', 'kanisoi', 'daizuhei'], },
    { id: 'L', arch: 'ctrl', castle: 'awani',
      units: ['ishigaki', 'kinkoban', 'sakuranbima', 'noppo', 'maa'], },
    { id: 'M', arch: 'combo', castle: 'futsuu', hard: -2,
      units: ['kabemame', 'wanisoi', 'daizuhei', 'onooni', 'hissatsu'], },
    { id: 'N', arch: 'ctrl', castle: 'awani',
      units: ['kabemame', 'aoraji', 'kooorioni', 'maa', 'iyashi'], },
    { id: 'O', arch: 'beat', castle: 'moni',
      units: ['daizuhei', 'sankyoudai', 'ouendan', 'yuniyuni', 'fukuramufukurou'], },
    { id: 'P', arch: 'ramp', castle: 'pforest', hard: 1,
      units: ['kabemame', 'kanezuru', 'chokkinbako', 'kanisoi', 'awanizaru'], },
    { id: 'Q', arch: 'combo', castle: 'moni',
      units: ['daizuhei', 'sankyoudai', 'bubiuma', 'ouenoni', 'onooni'], },
    { id: 'R', arch: 'ctrl', castle: 'awani',
      units: ['ishigaki', 'kinkoban', 'sakuranbima', 'noppo', 'kooorioni'], },
    { id: 'S', arch: 'beat', castle: 'broco',
      units: ['broccoli', 'brocking', 'daizuhei', 'ouendan', 'onooni'], },
    { id: 'T', arch: 'ramp', castle: 'shachoch', hard: -1,
      units: ['kabemame', 'kanezuru', 'daizuhei', 'noppo', 'jiiya'], },
    { id: 'U', arch: 'combo', castle: 'shisou', hard: -1,
      units: ['kabemame', 'sakuranbima', 'kooorioni', 'maa', 'kaichou'], },
    { id: 'V', arch: 'beat', castle: 'broco',
      units: ['onooni', 'ouenoni', 'sankyoudai', 'wanisoi', 'ouendan'], },
    { id: 'W', arch: 'ramp', castle: 'rajipark', hard: -4,
      units: ['kabemame', 'kanezuru', 'chokkinbako', 'noppo', 'rainbowraji'], },
    { id: 'X', arch: 'combo', castle: 'futsuu', hard: -2,
      units: ['kabemame', 'toomegane', 'noppo', 'metronome', 'daizuhei'], },
    { id: 'Y', arch: 'combo', castle: 'futsuu',
      units: ['bucho', 'sankyoudai', 'daizuhei', 'fukuramufukurou', 'fafa'], },
    { id: 'Z', arch: 'neutral', castle: 'shisou', hard: 2,
      units: ['kabemame', 'sakuranbima', 'noppo', 'shark', 'awanizaru'], },
  ];


  // 国の じゅんばんから 強さを きめる（0 = A国 … 25 = Z国）
  //   cpu   … CPUの うでまえ（0 よわい / 1 ふつう / 2 つよい）
  //   inc   … 大豆の たまる はやさ（+0.2 = 2割 はやい）
  //   atk   … 攻撃力 / def … 受ける ダメージを へらす / money … さいしょの 大豆 / farm … さいしょの とうし Lv
  NV.campLevel = function (i) {
    if (i >= COUNTRIES.length) { const h = NV.HELL[i - COUNTRIES.length]; return Object.assign({}, h ? h.lv : {}); }
    const c = COUNTRIES[i] || {};
    const t = i / (COUNTRIES.length - 1) + (c.hard || 0) * 0.06;
    const r = (a, b) => Math.round((a + (b - a) * t) * 100) / 100;
    return {
      cpu: i < 4 ? 0 : i < 12 ? 1 : 2,
      inc: r(-0.3, 0.2),
      atk: r(-0.2, 0.1),
      def: Math.round(Math.max(0, t - 0.6) * 0.15 * 100) / 100,
      money: Math.round(Math.max(0, t) * 200 / 50) * 50,
      farm: i >= 24 ? 1 : 0,
      stars: 1 + Math.floor(i * 5 / COUNTRIES.length), // ★の数（A〜E ★1 … U〜Z ★5）
    };  };

  COUNTRIES.forEach((c, i) => { c.idx = i; c.name = c.id + '国'; });
  NV.COUNTRIES = COUNTRIES;

  // ---------------------------------------------------------------- 裏ボス：じごく（Z国を せいはすると ひらく）
  //   lv … 強さ（国と ちがい、ここで 直接 きめる）。hint … 説明の ヒント
  const HELL = [
    { id: 'J1', floor: 1, sub: 'ちのいけ じごく', arch: 'beat', castle: 'moni',
      units: ['onidaizuhei', 'sankyoudai', 'ouenoni', 'onisoisama', 'ohnooni'],
      lv: { cpu: 2, inc: 0.2, atk: 0.1, def: 0.08, money: 200, farm: 1 },
      hint: 'おにの むれが 一気に おしよせる。おにだいずへいは たおれると 目の前で ばくはつ。前に 出すぎないで。' },
    { id: 'J2', floor: 2, sub: 'はりのやま じごく', arch: 'ctrl', castle: 'awani',
      units: ['kusogaki', 'turretmame', 'kooorioni', 'sakuranbima', 'chokky'],
      lv: { cpu: 2, inc: 0.4, atk: 0.25, def: 0.15, money: 350, farm: 1 },
      hint: 'かたい 壁と 足どめで じっくり せめてくる。くそガキまめは 前線を とびこえて 後衛の 前に 立ちふさがる。' },
    { id: 'J3', floor: 3, sub: 'さいのかわら', arch: 'ramp', castle: 'shisou',
      units: ['desurura', 'kabemame', 'kanekame', 'chokkingyo', 'mss5rosm'],
      lv: { cpu: 2, inc: 0.5, atk: 0.3, def: 0.2, money: 450, farm: 2 },
      hint: 'デスルーラまめが いる 間は、たおれた キャラが 敵も 味方も 城で ふっかつする。さきに デスルーラまめを ねらおう。' },
    { id: 'J4', floor: 4, sub: 'えんまの 間', arch: 'neutral', castle: 'shisou',
      units: ['daizumond', 'bashmame', 'mss5rosm', 'awanizaru', 'onisoisama'],
      lv: { cpu: 2, inc: 0.65, atk: 0.4, def: 0.25, money: 700, farm: 2 },
      hint: 'さいごの 階層。ダイズモンドが こうげきを ひきつけ、その うしろから 超大型が 2体。大豆を ためて 一気に。' },
  ];
  const KANJI = ['', '一', '二', '三', '四'];
  HELL.forEach((c, i) => { c.idx = COUNTRIES.length + i; c.hell = true; c.name = '第' + KANJI[c.floor] + '階層'; c.lv.stars = 5; });
  NV.HELL = HELL;
  // 国と じごくを つなげた じゅんばん（camp.clear は この 何番目まで すすんだか）
  NV.STAGES = COUNTRIES.concat(HELL);
})(typeof window !== 'undefined' ? window : globalThis);
