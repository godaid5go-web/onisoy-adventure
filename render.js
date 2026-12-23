/* =========================================================================
 *  描画（ファミコン風）
 *  低解像度のバッファにドットで描いて、整数倍に拡大して表示する。
 *  文字だけは拡大後の画面にドットフォント（DotGothic16）で描く。
 * ========================================================================= */
(function (G) {
  const NV = G.NV;
  const C = NV.CONFIG;
  const F = NV.NES;
  const PX = 0.22;                      // ステージ座標 → ドット
  const FONT = "'DotGothic16','MS Gothic',monospace";
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  // 奥行き（レーン）：出した順に前後にずらして、重なっても見えるようにする
  const LANES = [0, 1, -1, 0, 1, -1, 2];
  const zOf = id => LANES[id % LANES.length];
  const onScreenX = (r, x) => Math.abs(r.sxv(r.vx(x)) - r.Wv / 2) < r.Wv * 0.7;
  const FLY = 13; // 飛んでいるキャラの高さ
  NV.PX = PX;

  // ---------------------------------------------------------- 背景パーツ
  let BG = null;
  // 背景の しゅるい（たたかい ごとに ランダム。オンラインは 2人とも 同じ）
  const THEMES = [
    { id: 'kusa', sky: '#3cbcfc', low: '#a4e4fc', far: '#58d854', hill: ['#00b800', '#005800'], cloud: ['#fcfcfc', '#a4e4fc'], gnd: ['#b8f818', '#00b800', '#005800', '#ac7c00', '#503000', '#fce0a8'] },
    { id: 'yuu', sky: '#f87858', low: '#fca044', far: '#883000', hill: ['#6c3800', '#3c1c00'], cloud: ['#fcb8a8', '#f87858'], gnd: ['#e45c10', '#a84000', '#503000', '#7c4800', '#3c2000', '#fca044'], sun: true },
    { id: 'yoru', sky: '#000040', low: '#0000a8', far: '#002c00', hill: ['#005800', '#002800'], cloud: ['#3c3c7c', '#20205c'], gnd: ['#00a800', '#005800', '#002800', '#503000', '#2c1800', '#7c7c7c'], stars: true, moon: true },
    { id: 'yuki', sky: '#a4c4fc', low: '#e4f0fc', far: '#fcfcfc', hill: ['#fcfcfc', '#a4c4fc'], cloud: ['#fcfcfc', '#bcbcbc'], gnd: ['#fcfcfc', '#e4f0fc', '#a4c4fc', '#7c7c7c', '#503000', '#fcfcfc'], snow: true },
    { id: 'suna', sky: '#58b8f8', low: '#fce0a8', far: '#e4a050', hill: ['#f8b800', '#ac7c00'], cloud: ['#fcfcfc', '#fce0a8'], gnd: ['#fce0a8', '#f8d878', '#e4a050', '#e4a050', '#ac7c00', '#fcfcfc'], cactus: true },
    { id: 'sakura', sky: '#a4e4fc', low: '#fcd8f8', far: '#58d854', hill: ['#f8b8f8', '#d878d8'], cloud: ['#fcfcfc', '#fcd8f8'], gnd: ['#b8f818', '#00b800', '#005800', '#ac7c00', '#503000', '#f8b8f8'], petals: true },
  ];
  NV.BG_THEMES = THEMES;
  // じごく（ぜんこくせいはの 裏ボス）だけの 景色。ふだんの ランダムには 入らない
  NV.HELL_THEME = { id: 'jigoku', sky: '#000000', low: '#881400', far: '#3c0c00', hill: ['#503000', '#2c1800'], cloud: ['#5c5c5c', '#3c3c3c'], gnd: ['#f83800', '#a81000', '#503000', '#881400', '#2c1800', '#fca044'], embers: true };
  const BGC = {};
  function bgParts(th) {
    th = th || THEMES[0];
    if (BGC[th.id]) return BGC[th.id];
    const mk = (g, pal) => { const cv = document.createElement('canvas'); cv.width = g.w; cv.height = g.h; const c = cv.getContext('2d'); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const v = g.get(x, y); if (v !== '.') { c.fillStyle = pal[v] || v; c.fillRect(x, y, 1, 1); } } return cv; };
    const cloud = new NV.Grid(34, 14);
    cloud.ell(9, 9, 7, 4.5, 'w', false); cloud.ell(17, 6, 8, 5.5, 'w', false); cloud.ell(25, 9, 7, 4.5, 'w', false);
    cloud.rect(4, 10, 26, 2, 'c');
    cloud.outline();
    const hill = new NV.Grid(64, 30);
    hill.ell(32, 30, 30, 25, 'l', false);
    if (th.cactus) {
      // さぼてん
      for (const [x, y] of [[22, 10], [42, 13]]) { hill.rect(x, y - 6, 2, 9, 'L'); hill.rect(x - 2, y - 3, 2, 1, 'L'); hill.rect(x - 2, y - 5, 1, 3, 'L'); hill.rect(x + 2, y - 2, 2, 1, 'L'); hill.rect(x + 3, y - 4, 1, 3, 'L'); }
    } else for (const [x, y] of [[24, 14], [38, 18], [30, 22], [44, 24]]) { hill.rect(x, y, 1, 3, 'L'); hill.rect(x + 3, y + 1, 1, 2, 'L'); }
    hill.outline();
    const far = new NV.Grid(90, 34);
    far.ell(45, 34, 44, 30, 'G', false);
    const ground = new NV.Grid(16, 16);
    ground.rect(0, 0, 16, 16, 'b');
    ground.rect(0, 0, 16, 1, 'G'); ground.rect(0, 1, 16, 2, 'l'); ground.rect(0, 3, 16, 1, 'L');
    for (const [x, y] of [[2, 6], [9, 8], [5, 12], [13, 13], [12, 5], [1, 14]]) { ground.set(x, y, 'B'); ground.set(x + 1, y, 'B'); }
    for (const [x, y] of [[6, 6], [14, 10], [3, 10]]) ground.set(x, y, 'Y');
    const g = th.gnd;
    const out = {
      cloud: mk(cloud, Object.assign({}, F, { w: th.cloud[0], c: th.cloud[1] })),
      hill: mk(hill, Object.assign({}, F, { l: th.hill[0], L: th.hill[1] })),
      far: mk(far, { G: th.far }),
      ground: mk(ground, Object.assign({}, F, { G: g[0], l: g[1], L: g[2], b: g[3], B: g[4], Y: g[5] })),
    };
    // 火花
    const sp1 = NV.Grid.from(['.......', '...w...', '...y...', '.wyyyw.', '...y...', '...w...', '.......']);
    const sp2 = NV.Grid.from(['.........', '.w.....w.', '..y...y..', '...yoy...', '....w....', '...yoy...', '..y...y..', '.w.....w.', '.........']);
    out.spark = [mk(sp1, F), mk(sp2, F)];
    BGC[th.id] = out;
    return out;
  }

  // ドットの丸
  function pcircle(c, cx, cy, r, col) {
    c.fillStyle = col;
    cx = Math.round(cx); cy = Math.round(cy); r = Math.max(1, Math.round(r));
    for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); c.fillRect(cx - w, cy + y, w * 2 + 1, 1); }
  }
  function pring(c, cx, cy, rx, ry, col, step = 1) {
    c.fillStyle = col;
    const n = Math.max(12, Math.round((rx + ry) * 1.6));
    for (let i = 0; i < n; i += step) { const a = i / n * Math.PI * 2; c.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1); }
  }

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      this.c = canvas.getContext('2d');
      this.buf = document.createElement('canvas');
      this.b = this.buf.getContext('2d');
      this.me = 0;
      this.k = 2;
      this.Wv = 400; this.Hv = 200;
      this.cam = 500;
      this.fx = []; this.pop = [];
      this.prev = new Map(); this.seen = new Map();
      this.lastEv = 0; this.lastBase = null;
      this.baseShake = [0, 0];
      this.shakeT = 0; this.shakeA = 0; this.leader = 0; this.leadAt = -99; this.smokeAcc = [0, 0];
      this.t = 0; this.flash = 0;
      this.followFront = true;
      this.zoom = 1;          // 2本指で ぎゅっと した 拡大率（1＝ふつう）
      this.onGold = null;
      this.moneyPos = null;
    }

    reset(me) {
      this.me = me; this.fx = []; this.pop = []; this.prev = new Map(); this.seen = new Map();
      this.lastEv = 0; this.lastBase = null; this.flash = 0; this.followFront = true; this.hideBase = null; this.advFocusX = null;
      this.cs = null; this.shakeT = 0; this.leader = 0; this.leadAt = -99; this.endFocus = null; this.ended = false;
      this.cam = C.FIELD * PX; this.clampCam();
    }

    resize(w, h, top, bottom) {
      this.W = w; this.H = h; this.lastSz = [w, h, top, bottom];
      const dpr = Math.min(3, G.devicePixelRatio || 1);
      const k0 = clamp(Math.round(Math.min(h / 170, w / 330)), 1, 8);
      // 拡大率：画面の ドットが にじまないよう、実際の 画素 1つぶん きざみに そろえる
      const lim = this.zoomLimits(w, k0, dpr);
      const kd = clamp(Math.round(k0 * this.zoom * dpr), lim[0], lim[1]);
      const k = kd / dpr;
      this.k0 = k0; this.k = k;
      this.Wv = Math.ceil(w / k); this.Hv = Math.ceil(h / k);
      this.buf.width = this.Wv; this.buf.height = this.Hv;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.dpr = dpr;
      this.topV = Math.ceil(top / k);
      this.groundV = this.Hv - Math.ceil(bottom / k) - 6;
      this.clampCam();
    }

    // 拡大率の はんい（画素 単位）：ちいさく するのは ステージ ぜんぶが 見えるまで、大きく するのは ふつうの 1.6倍まで
    zoomLimits(w, k0, dpr) {
      const L = C.FIELD * PX + 12;
      const lo = Math.max(1, Math.min(Math.round(k0 * dpr), Math.floor(w * dpr / L)));
      const hi = Math.max(lo, Math.round(k0 * 1.6 * dpr));
      return [lo, hi];
    }
    // ax（画面の 横いち）の 下に ある 場所が うごかないように 拡大率を かえる
    setZoom(z, ax) {
      if (!this.lastSz) return false;
      const [w, h, top, bottom] = this.lastSz, dpr = Math.min(3, G.devicePixelRatio || 1), k0 = this.k0 || 2;
      const lim = this.zoomLimits(w, k0, dpr);
      z = clamp(z, lim[0] / (k0 * dpr), lim[1] / (k0 * dpr));
      const kdOld = Math.round(this.k * dpr);
      this.zoom = z;
      const kdNew = clamp(Math.round(k0 * z * dpr), lim[0], lim[1]);
      if (kdNew === kdOld) return false;
      if (ax == null) ax = w / 2;
      const wv = this.cam - this.Wv / 2 + ax / this.k;
      this.resize(w, h, top, bottom);
      this.cam = wv - ax / this.k + this.Wv / 2;
      this.followFront = false; this.clampCam();
      return true;
    }
    vx(x) { return (this.me === 0 ? x : C.FIELD - x) * PX; }
    sxv(v) { return Math.round(v - this.cam + this.Wv / 2); }
    clampCam() {
      const half = this.Wv / 2, L = C.FIELD * PX;
      if (half * 2 >= L + 10) { this.cam = L / 2; return; }
      this.cam = clamp(this.cam, half - 6, L + 6 - half);
    }
    panBy(dxCss) { this.cam -= dxCss / this.k; this.followFront = false; this.clampCam(); }
    centerOnFrac(f) { this.cam = f * C.FIELD * PX; this.followFront = false; this.clampCam(); }
    minimapRect() {
      // 拡大縮小しても 画面の上での 横はばは かわらない ように
      const w = Math.round(Math.min(170 * (this.k0 || this.k), this.W * 0.42) / this.k);
      const x = Math.round((this.Wv - w) / 2), y = this.topV + 2;
      return { x: x * this.k, y: y * this.k, w: w * this.k, h: 7 * this.k, vx: x, vy: y, vw: w };
    }

    // ----------------------------------------------- スナップショット受信時
    ingest(sn) {
      const S = NV.Sound, me = this.me;
      const cur = new Map();
      for (const a of sn.u) cur.set(a[0], a);
      if (this.lastBase) for (let s = 0; s < 2; s++) if (sn.b[s] < this.lastBase[s]) {
        this.baseShake[s] = 0.25;
        if (performance.now() - (this._bh || 0) > 280) { this._bh = performance.now(); S.play('baseHit', s === me ? 0.9 : 0.45); }
      }
      this.lastBase = sn.b.slice();
      // 大逆転：城の体力の リードが 入れかわったら
      {
        const bm = sn.bm || [C.BASE_HP, C.BASE_HP];
        const diff = sn.b[me] / bm[me] - sn.b[1 - me] / bm[1 - me];
        const ld = diff > 0.08 ? 1 : diff < -0.08 ? -1 : 0;
        if (ld && this.leader && ld !== this.leader && this.t - this.leadAt > 12 && Math.min(sn.b[0], sn.b[1]) > 0) {
          this.leadAt = this.t;
          this.cutin('大逆転！', ld > 0 ? 'じぶんが リード！' : 'あいてが リード…', ld > 0 ? '#58d854' : '#f83800', ld > 0, 2);
          this.shake(2, 0.5); this.flash = Math.max(this.flash, 0.35);
          S.play('gyakuten', 1);
        }
        if (ld) this.leader = ld;
      }
      for (const a of sn.u) {
        const [id, di, side, x, , st, , hc] = a;
        const p = this.prev.get(id);
        if (p && st === 1 && p[5] !== 1 && NV.ab(NV.UNITS[di], 'kamikaze') && onScreenX(this, x)) S.play('inflate', 0.9);
        const onScreen = Math.abs(this.sxv(this.vx(x)) - this.Wv / 2) < this.Wv * 0.7;
        if (!p) {
          if (!this.seen.has(id)) { this.seen.set(id, {}); this.puff(x, F.w, 5, 6); S.play('summon', side === me ? 1 : 0.35); this.voice(di, side, x, 'in', sn); }
        } else {
          if (hc !== p[7]) this.onHit(a, sn, onScreen);
          if (st === 3 && p[5] !== 3) { this.dust(x, side); if (onScreen) S.play('kb', 0.5); }
          if (st === 4 && p[5] !== 4) { const sd = this.seen.get(id); if (sd) sd.dieAt = this.t; this.puff(x, F.w, 8, 9); if (onScreen) S.play('death', 0.7); this.voice(di, side, x, 'out', sn); }
        }
      }
      this.prev = cur;
      for (const e of sn.e) {
        const [eid, k, side, x, amt] = e;
        if (eid <= this.lastEv) continue;
        this.lastEv = eid;
        if (k === 'gold') {
          this.popText(x, 26, '+' + amt, '#fce0a8', true);
          S.play('coin', 0.9);
          this.fx.push({ k: 'coin', x, t: 0, life: 0.7 });
          if (this.onGold) this.onGold(amt);
        } else if (k === 'steal') {
          this.popText(x, 30, side === me ? '+' + amt + ' ぬすんだ' : '-' + amt + ' ぬすまれた', side === me ? '#a4e4fc' : '#f87858');
          S.play('steal', 0.8);
        } else if (k === 'warcry') {
          this.fx.push({ k: 'ring', x, t: 0, life: 0.9, col: side === me ? F.y : F.r });
          this.popText(x, 34, side === me ? 'ぜんいん パワーアップ！' : 'あいてが パワーアップ', '#fcfcfc');
          S.play('warcry', 0.9);
        } else if (k === 'boom') {
          // amt 1：おにだいずへいの ばくはつ（大きめ）
          this.fx.push({ k: 'boom', x, t: 0, life: amt === 1 ? 0.9 : 0.6, big: amt === 1 });
          if (amt === 1) this.shake(2, 0.25);
          S.play('boom', 0.9);
        } else if (k === 'mh') {
          this.fx.push({ k: 'mhwin', x, n: amt, t: 0, life: 1.1 });
          S.play('multi', 0.7);
        } else if (k === 'crit') {
          this.popText(x, 24, 'かいしん！', '#f87858');
          S.play('crit', 0.8);
        } else if (k === 'farm') {
          // amt：とうしさき×10 ＋ Lv
          const ecs = this.cs ? NV.CASTLES[this.cs[me]] : null, keys = NV.evKeys(ecs || NV.CASTLE_INDEX.futsuu);
          const ek = keys[Math.floor(amt / 10)] || 'wallet';
          this.popText(C.BASE_X[me], 70, NV.EV[ek].name + ' Lv' + (amt % 10) + '！', '#b8f818');
          S.play('farm', 1);
        } else if (k === 'snipe') {
          // バカパンが岩をなげる（なげた本人の位置から放物線）
          let fx0 = C.BASE_X[side];
          for (const a of sn.u) if (a[2] === side && NV.ab(NV.UNITS[a[1]], 'baseSnipe')) { fx0 = a[3]; break; }
          // amt：岩の 大きさ（1小 2中 3大）＋ 城に 当たったら 10
          const size = amt % 10 || 2, onCastle = amt >= 10;
          this.fx.push({ k: 'rock', x, from: fx0, t: 0, life: 0.6, r: [0, 4, 6, 9][size] });
          this.fx.push({ k: 'boom', x, t: 0, d: 0.55, life: 1.35, big: size >= 2 });
          if (onCastle) this.fx.push({ k: 'shake', side: 1 - side, t: 0, d: 0.55, life: 0.6 });
          this.fx.push({ k: 'ring', x, t: 0, d: 0.55, life: 1.3, col: F.O });
          setTimeout(() => this.shake(size, 0.35), 550);
          S.play('summon', 0.4);
          setTimeout(() => S.play('boom', 1), 550);
        } else if (k === 'spawn') {
          this.puff(x, F.G, 4, 5);
        } else if (k === 'auto') {
          this.popText(x, 40, side === me ? 'じどう しゅつげき！' : 'あいてが じどう しゅつげき', '#a4e4fc');
          S.play('summon', 1);
        } else if (k === 'commute') {
          this.popText(x, 26, '+' + amt, '#fce0a8', true);
          S.play('coin', 0.7);
          this.fx.push({ k: 'coin', x, t: 0, life: 0.7 });
          if (this.onGold) this.onGold(amt);
        } else if (k === 'burn') {
          this.popText(x, 30, side === me ? '-' + amt + ' もやした' : '-' + amt + ' もやされた', side === me ? '#fca044' : '#f87858');
          S.play('steal', 0.7);
        } else if (k === 'bighit') {
          this.popText(x, 34, String(amt), amt >= 1000 ? '#f83800' : '#f8b800', false, true);
          this.shake(amt >= 1000 ? 3 : amt >= 600 ? 2 : 1, amt >= 1000 ? 0.45 : 0.25);
          if (amt >= 600) this.fx.push({ k: 'ring', x, t: 0, life: 0.4, col: '#fcfcfc' });
        } else if (k === 'bigin') {
          const d = NV.UNITS[amt];
          const mineSide = side === me;
          this.cutin((d ? d.name : '超大型') + ' しゅつげき！', mineSide ? '超大型' : 'あいての 超大型が きた！', mineSide ? '#0078f8' : '#f83800', mineSide, 1.9);
          this.shake(3, 0.6);
          this.puff(x, F.Y, 14, 20);
          S.play('bigin', 1);
        } else if (k === 'pinch') {
          const mineSide = side === me;
          this.cutin(mineSide ? 'ピンチ！' : 'あいてが ピンチ！', mineSide ? '城を けずられるほど ひっさつが たまる！' : 'いまが チャンス！', mineSide ? '#f83800' : '#58d854', mineSide, 2.2);
          this.shake(2, 0.5);
          S.play('pinch', 1);
        } else if (k === 'end') {
          this.endBoom(e[5]);
        } else if (k === 'carry') {
          this.popText(x, 40, amt ? `${amt}体 つれて とぶ！` : 'ひとりで とぶ！', '#f8b800');
          this.puff(x, F.w, 10, 14);
          S.play('summon', 0.8);
        } else if (k === 'evo') {
          // しんか：わく番号×1000 ＋ しんか後の キャラ
          const nd = NV.UNITS[amt % 1000], mineSide = side === me;
          const od = nd && NV.UNIT_INDEX[nd.evoFrom];
          if (nd) {
            // 「〇〇が」（上の 小さい 字）＋「△△に しんか！」（大きい 字）
            this.cutin(nd.evoLine || nd.name + 'に しんか！', (mineSide ? '' : 'あいての ') + (od ? od.name + 'が' + (nd.evoLine ? ' ' + nd.name + 'に しんか' : '') : ''), mineSide ? '#f8b800' : '#f87858', mineSide, nd.evoLine ? 2.2 : 1.6);
            this.fx.push({ k: 'ring', x, t: 0, life: 1, col: '#f8b800' });
            S.play('magic', 0.9); S.play('farm', 0.6);
            if (nd.evoLine2) setTimeout(() => this.cutin(nd.evoLine2, '', mineSide ? '#f8b800' : '#f87858', mineSide, 1.8), 1500);
          }
        } else if (k === 'era') {
          // おぶちキン：新しい 熟語
          const w = ['平静', '伐殺', '鬼大豆'][amt] || '平静';
          this.popText(x, 64, '新しい元号は「' + w + '」であります', ['#a4e4fc', '#f87858', '#f8b800'][amt] || '#fcfcfc', amt === 2, amt === 2);
          S.play('magic', amt === 2 ? 1 : 0.5);
        } else if (k === 'brain') {
          this.popText(x, 56, (side === me ? '' : 'あいての ') + '再生産 2.5倍速！（' + amt + '秒）', side === me ? '#b8f818' : '#f87858', false, true);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.9, col: '#b8f818' });
          S.play('zap', 0.8);
        } else if (k === 'pay') {
          // もってけてけ：大豆を ばらまく
          for (let i = 0; i < 4; i++) this.fx.push({ k: 'coin', x: x + (i - 1.5) * 14, t: 0, d: i * 0.04, life: 0.55 + i * 0.04 });
          if (side === me) this.popText(x, 40, '-' + amt, '#fce0a8', true);
        } else if (k === 'shout') {
          // ちょっきー：大きな さけび声＋音の 波（敵の ほうへ ひろがる）
          const d = NV.UNITS[amt], sh = d && NV.ab(d, 'shout');
          if (sh) this.popText(x, 58, sh.text, '#fcfc00', false, true);
          const dd = side === me ? -1 : 1;
          for (let i = 0; i < 3; i++) this.fx.push({ k: 'ring', x: x + dd * (40 + i * 55), t: 0, d: i * 0.09, life: 0.55 + i * 0.09, col: i % 2 ? '#fcfc00' : '#f87858' });
          this.shake(2, 0.25);
          S.play('wind', 0.9); S.play('crit', 0.5);
        } else if (k === 'shoved') {
          this.popText(x, 34, '！！', '#fcfc00');
          this.puff(x, '#fcfc00', 4, 8);
        } else if (k === 'kbres') {
          this.popText(x, 36, 'へいき', '#a4e4fc');
        } else if (k === 'tripout' && amt === 1) {
          // たろうの地球儀：アナウンスなしで しずかに 出発
          this.popText(x, 60, '地球一周へ！', '#a4e4fc');
        } else if (k === 'tripout') {
          this.popText(x, 70, side === me ? 'あれ？ そっちじゃない…' : 'あいての パンダが どこかへ…', '#fcfcfc', false, true);
          // 場内アナウンス
          setTimeout(() => { this.cutin('たろうきしゃ どこ いってるんですか', '〈アナウンス〉', '#d8d8d8', side === me, 1.9); S.play('farm', 0.5); }, 700);
          setTimeout(() => { this.cutin('真面目に やってください', '〈アナウンス〉', '#d8d8d8', side === me, 2.2); }, 2400);
        } else if (k === 'tripin' && amt === 1) {
          this.popText(x, 60, 'ただいま！', '#b8f818');
        } else if (k === 'tripin') {
          // 地球を 一周して あいての 城の うしろから
          this.popText(x, 80, side === me ? 'ただいま！ 地球 一周！' : 'うしろから パンダが！', side === me ? '#b8f818' : '#f87858', false, true);
          this.shake(2, 0.3); S.play('bigin', 0.8);
        } else if (k === 'leap') {
          this.popText(x, 46, 'とびこえ！', '#fce0a8');
          S.play('wind', 0.6);
        } else if (k === 'land') {
          this.dust(x, side);
        } else if (k === 'orbthrow') {
          // いぬ：玉に なって とんでいく
          this.puff(x, '#fca044', 6, 10);
          S.play('summon', 0.6);
        } else if (k === 'orbland') {
          this.puff(x, '#fca044', 5, 8);
        } else if (k === 'dig') {
          // けんけん：ここほれけんけん
          const mineSide = side === me;
          this.popText(x, 46, 'ここほれけんけん！', '#fcfcfc');
          this.popText(x, 30, amt >= 7 ? '玉 7/7！' : '玉 ' + amt + '/7', mineSide ? '#fca044' : '#bcbcbc', false, amt >= 7);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.5, col: '#fca044' });
          this.puff(x, '#ac7c00', 6, 10);
          S.play('coin', mineSide ? 0.9 : 0.4);
        } else if (k === 'orbget') {
          const mineSide = side === me;
          this.popText(x, 30, amt >= 7 ? '玉 7/7！' : '玉 ' + amt + '/7', mineSide ? '#fca044' : '#bcbcbc', false, amt >= 7);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.5, col: '#fca044' });
          S.play('coin', mineSide ? 0.9 : 0.4);
        } else if (k === 'orbsteal') {
          const mineSide = side === me;
          this.popText(x, 34, mineSide ? '玉を とられた！' : '玉を うばった！', mineSide ? '#f83800' : '#58d854');
          S.play('steal', 0.6);
        } else if (k === 'behind') {
          this.popText(x, 36, '城の うらに ついた！', side === me ? '#fce0a8' : '#f83800');
        } else if (k === 'orbbreak') {
          this.popText(x, 30, '玉が くだけた…', '#bcbcbc');
          this.puff(x, '#e45c10', 6, 10);
        } else if (k === 'cure') {
          // いしゃ：味方の 妨害を ぜんぶ なおす
          const mineSide = side === me;
          this.popText(x, 40, amt ? 'ぜんいん しんさつ！ ' + amt + 'たい なおった' : 'ぜんいん しんさつ！', '#a4e4fc', false, true);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.8, col: '#a4e4fc' });
          this.fx.push({ k: 'tint', t: 0, life: 0.5, col: '#fcfcfc' });
          if (amt >= 3) this.cutin((mineSide ? '' : 'あいての ') + 'いしゃが きた！', mineSide ? '妨害を ぜんぶ なおした！ 15秒間 かからない' : '妨害が きかない！', mineSide ? '#3cbcfc' : '#f83800', mineSide, 1.8);
          S.play('warcry', 0.8);
        } else if (k === 'orbdrop') {
          this.popText(x, 30, '玉が おちた！', '#fca044');
          this.puff(x, '#fca044', 5, 8);
        } else if (k === 'dragon') {
          const mineSide = side === me;
          this.cutin(mineSide ? 'いぬが あらわれた！' : 'あいての いぬが あらわれた！', mineSide ? 'もう1回 いぬを 出すと ねがいが かなう' : 'ねがいが くる！ 気をつけて！', mineSide ? '#00a800' : '#f83800', mineSide, 2.4);
          this.shake(2, 0.6);
          S.play('bigin', 1);
        } else if (k === 'wish') {
          // いぬの ねがい
          const mineSide = side === me, W = ['てきを ふきとばせ！', 'しろを こわせ！', 'なかまを むてきに！'];
          this.cutin((mineSide ? '' : 'あいての ') + 'ねがい「' + W[amt].replace('！', '') + '」', mineSide ? 'いぬが かなえてくれた！' : 'いぬが かなえてしまった…', mineSide ? '#00a800' : '#f83800', mineSide, 2.4);
          if (amt === 0) {
            this.flash = Math.max(this.flash, 0.7); this.shake(5, 1.0);
            const en = 1 - side, d = en === 0 ? -1 : 1;
            for (let i = 0; i < 14; i++) this.fx.push({ k: 'boom', x: C.BASE_X[en] - d * (200 + i * 160), t: 0, d: 0.1 + i * 0.05, life: 0.8 + i * 0.05, big: i % 2 === 0 });
            S.play('boom', 1); setTimeout(() => S.play('boom', 0.9), 250);
          } else if (amt === 1) {
            this.flash = Math.max(this.flash, 0.5); this.shake(6, 1.0);
            for (let i = 0; i < 6; i++) this.fx.push({ k: 'boom', x: x + (i - 2.5) * 40, t: 0, d: 0.15 + i * 0.07, life: 0.9, big: true });
            this.baseShake[1 - side] = 1.0;
            S.play('boom', 1); setTimeout(() => S.play('crit', 1), 200);
          } else {
            this.fx.push({ k: 'tint', t: 0, life: 0.9, col: '#b8f818' });
            S.play('warcry', 1);
          }
        } else if (k === 'gbstart') {
          this.popText(x, 34, 'ひと勝負！', '#fce0a8');
        } else if (k === 'gamble') {
          // ナパかぶの 勝負の けっか
          const mineSide = side === me, kind = Math.floor(amt / 1000), kk = (amt % 1000) / 100;
          if (kind === 3) {
            this.popText(x, 40, 'だいぼうとう！！', '#f8b800', true, true);
            this.cutin((mineSide ? '' : 'あいてが ') + 'だいぼうとう！！', '大豆 3倍＋味方 ぜんいん 大強化', '#f8b800', mineSide, 2.2);
            S.play('gyakuten', 1);
          } else if (kind === 2) {
            this.popText(x, 40, 'ぼうとう ×' + kk.toFixed(1), '#58d854', false, true);
            S.play('coin', 1);
          } else if (kind === 1) {
            this.popText(x, 40, 'ぼうらく… 大豆 0', '#3cbcfc', false, true);
            S.play('death', 0.6);
          } else {
            this.popText(x, 40, 'だいぼうらく……', '#d8b8f8', false, true);
            this.cutin((mineSide ? '' : 'あいてが ') + 'だいぼうらく……', '大豆 0＋味方 ぜんいん 大弱体', '#6844fc', mineSide, 2.2);
            this.fx.push({ k: 'tint', t: 0, life: 0.8, col: '#6844fc' });
            S.play('pinch', 0.8);
          }
        } else if (k === 'grab') {
          // つれかえる：かつぐ
          this.popText(x, 34, 'よいしょ！', '#58d854');
          this.puff(x, F.w, 6, 10);
          S.play('tap', 0.6);
        } else if (k === 'rescue') {
          // つれかえる：城で 全回復
          this.popText(x, 34, '全回復！' + (amt ? ' +' + amt : ''), '#58d854');
          this.fx.push({ k: 'ring', x, t: 0, life: 0.8, col: '#58d854' });
          S.play('farm', 0.5);
        } else if (k === 'kujiki') {
          this.popText(x, 36, 'グキッ！', '#f87858');
          S.play('kb', 0.8);
        } else if (k === 'infect') {
          this.popText(x, 40, amt ? `かんせん！×${amt}` : 'とりこみ！', '#f878f8');
          this.fx.push({ k: 'ring', x, t: 0, life: 0.6, col: '#f878f8' });
          S.play('multi', 0.6);
        } else if (k === 'revive') {
          // デスルーラ：城で ふっかつ
          const nd = NV.UNITS[amt];
          this.popText(x, 64, 'デスルーラ！', '#d8b8f8', false, true);
          if (nd) this.popText(x, 46, nd.name + ' ふっかつ', side === me ? '#a4e4fc' : '#f87858');
          for (let i = 0; i < 2; i++) this.fx.push({ k: 'ring', x, t: 0, d: i * 0.15, life: 0.6 + i * 0.15, col: '#d8b8f8' });
          this.puff(x, '#fcfcfc', 8, 12);
          S.play('magic', 0.6);
        } else if (k === 'portal') {
          this.popText(x, 40, 'ゲート！', '#d8b8f8');
          this.puff(x, '#f878f8', 10, 14);
        } else if (k === 'missile') {
          // おにそミサイル：ねらいの 印 → 空から 落ちて 爆発（10000いじょうは スパチャの 投げ銭）
          const coin = amt >= 10000;
          const land = (amt % 10000) / C.TPS / C.TEMPO;
          if (!coin) this.fx.push({ k: 'lock', x, t: 0, life: land });
          this.fx.push({ k: 'missile', x, t: 0, d: Math.max(0, land - 0.5), life: land, coin });
          this.fx.push({ k: 'boom', x, t: 0, d: land, life: land + 0.6, big: false });
          setTimeout(() => { if (onScreenX(this, x)) S.play(coin ? 'coin' : 'boom', 0.6); if (!coin) this.shake(1, 0.15); }, land * 1000);
        } else if (k === 'poly') {
          this.popText(x, 40, 'カリフラー化！', '#fcfcfc');
          this.puff(x, '#fcfcfc', 12, 14);
          S.play('steal', 0.7);
        } else if (k === 'portalEnd') {
          this.popText(x, 40, 'ゲート きえた', '#d8b8f8');
          this.puff(x, '#f878f8', 12, 16);
        } else if (k === 'warp') {
          this.puff(x, '#d8b8f8', 6, 8);
          if (onScreenX(this, x)) S.play('steal', 0.4);
        } else if (k === 'roman') {
          this.fx.push({ k: 'cannon', from: side, x0: x, range: amt, t: 0, life: 0.9 });
          this.popText(x, 46, 'だいず砲！', '#f8b800');
          this.shake(3, 0.6); this.flash = Math.max(this.flash, 0.3);
          S.play('boom', 1);
        } else if (k === 'chaos') {
          // ひろし：デジタルな ノイズ
          this.popText(x, 34, ['ノロノロ', 'フリーズ', 'ヨワヨワ', 'ドーン'][amt] || 'ザザッ', ['#a4e4fc', '#3cbcfc', '#d8b8f8', '#b8f818'][amt] || '#a4e4fc');
          this.fx.push({ k: 'glitch', x, t: 0, life: 0.45, s: (this.t * 997) % 97 });
          S.play('zap', 0.35);
        } else if (k === 'tbuild') {
          this.popText(x, 44, side === me ? '三脚 けんせつ中…' : 'あいての 三脚 けんせつ中…', '#fce0a8');
        } else if (k === 'tdone') {
          this.popText(x, 70, '三脚 かんせい！', '#fcfcfc', false, true);
          this.puff(x, '#bcbcbc', 6, 10); S.play('farm', 0.7);
        } else if (k === 'tfall') {
          // 巨大三脚が たおれる（amt 1：敵の ほうへ ／ 0：味方の ほうへ）
          const dw = (side === 0 ? -1 : 1) * (amt ? 1 : -1);   // 世界の 向き（0は 左へ すすむ）
          const dv = Math.sign(this.vx(x + dw * 10) - this.vx(x)) || 1;
          this.fx.push({ k: 'tfall', x, t: 0, life: 1.5, dv, team: side === me ? NV.TEAM_COL[0] : NV.TEAM_COL[1] });
          for (let i = 1; i <= 4; i++) this.fx.push({ k: 'ring', x: x + dw * i * 70, t: 0, d: 0.32, life: 0.8, col: '#bcbcbc' });
          this.popText(x, 64, 'あ゛あ゛ーっ', '#fcfcfc', false, true);
          setTimeout(() => { this.shake(5, 0.4); S.play('boom', 1); }, 320);
        } else if (k === 'judge') {
          // ガブリえる：空から かみなり
          this.fx.push({ k: 'judge', x, t: 0, life: 0.45, s: (this.t * 991) % 89 });
          this.fx.push({ k: 'ring', x, t: 0, life: 0.4, col: '#fce0a8' });
          S.play('zap', 0.8);
        } else if (k === 'guts') {
          // きしだん：こんじょう
          this.popText(x, 46, 'こんじょう！', side === me ? '#fcfcfc' : '#f87858');
          this.fx.push({ k: 'ring', x, t: 0, life: 0.45, col: '#fcfcfc' });
          S.play('crit', 0.5);
        } else if (k === 'advmsg') {
          const m = NV.ADV_MSG && NV.ADV_MSG[amt];
          if (m) {
            if (m.pop) this.popText(x, m.h || 70, m.pop, m.col || '#fcfc00', false, true);
            if (m.cut) this.cutin(m.cut, m.sub || '', m.col || '#f83800', m.mine != null ? m.mine : side === me, m.life || 2.4);
            if (m.shake) this.shake(m.shake, m.shakeT || 0.5);
            // 大ばくはつの れんさ（ボス げきは）
            if (m.booms) for (let i = 0; i < m.booms; i++) setTimeout(() => { this.fx.push({ k: 'boom', x: x + (Math.random() - 0.3) * 420, t: 0, life: 1, big: true }); this.shake(4, 0.3); this.flash = Math.max(this.flash, 0.3); S.play('boom', 1); }, i * 260);
            if (m.flash) this.flash = Math.max(this.flash, m.flash);
            if (m.tint) this.fx.push({ k: 'tint', t: 0, life: 1.4, col: m.tint });
            if (m.quake) this.quake(m.quake, m.quakeT || 0.6);
            if (m.letter) this.fx.push({ k: 'letter', t: 0, life: m.letter });
            if (m.dust) { for (let i = 0; i < 6; i++) this.fx.push({ k: 'smoke', x: x + (i - 2.5) * 14, y: -2, vx: (i - 2.5) * 30, vy: -6, r: 4, col: '#bcbcbc', t: 0, life: 0.6 }); }
            if (m.hole) this.fx.push({ k: 'bhole', x, t: 0, life: m.hole / Math.max(1, (NV.ui && NV.ui.B && NV.ui.B.speed) || 1) });
            if (m.boom) { this.fx.push({ k: 'boom', x, t: 0, life: 0.6, big: false }); this.shake(1, 0.15); S.play('boom', 0.4); }
            if (m.sound) S.play(m.sound, 1);
          }
        } else if (k === 'mutter') {
          const md = NV.UNITS[amt];
          if (md && md.mutter) this.popText(x, 64, md.mutter.text, '#fce0a8');
        } else if (k === 'shot') {
          this.fx.push({ k: 'tracer', x, x1: amt, t: 0, life: 0.35 });
          S.play('crit', 0.9);
        } else if (k === 'ff') {
          this.popText(x, 44, 'まきぞえ！', '#fca044');
        } else if (k === 'guard') {
          this.popText(x, 30, side === me ? 'きんこが まもった！' : 'まもられた！', '#d8d8d8');
        } else if (k === 'ultbase') {
          // だいず砲が 相手の城まで とどいた
          const mineSide = side === me;
          setTimeout(() => {
            this.fx.push({ k: 'boom', x, t: 0, life: 0.8, big: true });
            this.fx.push({ k: 'shake', side: 1 - side, t: 0, life: 0.6 });
            this.popText(x, 60, (mineSide ? '城に 命中！ -' : 'こちらの 城に 命中… -') + amt, mineSide ? '#b8f818' : '#f83800', false, true);
            this.shake(3, 0.5); S.play('boom', 1);
          }, 350);
        } else if (k === 'ultm') {
          // ひっさつ技に のった 強化（威力・射程）
          this.ultM = this.ultM || [];
          this.ultM[side] = { atk: Math.floor(amt / 1000) / 100, rng: (amt % 1000) / 10 };
        } else if (k === 'ult') {
          // amt：城 ＋ 100×(ひっさつ厨の 倍率−1) ＋ 1000（超ひっさつ）
          const sup = amt >= 1000, ua = amt % 1000;
          const cs = NV.CASTLES[ua % 100] || NV.CASTLES[0];
          {
            const mine2 = side === me;
            const extraTxt = { decree: mine2 ? 'あいては 外出禁止！' : '外出禁止…', freeze: '止まっている 敵は ダメージ2倍！', heal: sup ? (mine2 ? 'しばらく ダメージ70%カット' : 'あいては しばらく ダメージ70%カット') : (mine2 ? 'しばらく ダメージ半分' : 'あいては しばらく ダメージ半分'), overtime: mine2 ? '攻撃が 速くなった！' : 'あいての 攻撃が 速くなった', sale: sup ? (mine2 ? '4分の1＆再生産 4倍速！' : 'あいては 閉店セール中') : (mine2 ? '半額＆再生産 はやい！' : 'あいては 大安売り中') }[cs.ult.type];
            if (extraTxt) setTimeout(() => this.popText(x, 50, extraTxt, mine2 ? '#b8f818' : '#f83800', false, true), 900);
          }
          const mul = 1 + Math.floor(ua / 100);
          const u = Object.assign({}, cs.ult, sup ? cs.sup : null), mineSide = side === me;
          const um = (this.ultM && this.ultM[side]) || { atk: 1, rng: 1 };
          const fmt = v => Math.round(v * 100) / 100;
          const extra = [];
          if (mul > 1) extra.push('ひっさつ厨で 数字' + mul + '倍');
          if (u.dmg != null && Math.abs(um.atk - 1) > 0.01) extra.push('威力×' + fmt(um.atk));
          if ((u.range != null || u.type === 'missile') && um.rng > 1.01) extra.push((u.type === 'missile' ? 'はんい' : '射程') + '×' + fmt(um.rng));
          this.shake(2, 0.6); this.flash = Math.max(this.flash, 0.3);
          this.fx.push({ k: 'cutin', t: 0, life: sup ? 2.4 : 1.8, text: (mineSide ? '' : 'あいての ') + u.name + (mul > 1 ? '×' + mul : '') + '！', sub: (sup ? '超ひっさつ！ ' : '') + cs.name + (extra.length ? '（' + extra.join('・') + '）' : ''), col: sup ? '#f8b800' : cs.color, mine: mineSide });
          S.play('ult', 1);
          if (sup) { this.shake(4, 1); this.flash = Math.max(this.flash, 0.6); setTimeout(() => S.play('ult', 0.8), 250); this.fx.push({ k: 'tint', t: 0, life: 0.7, col: '#f8b800' }); }
          const col = { cannon: F.y, rally: F.G, overtime: F.y, sale: F.y, superchat: F.y, heal: F.G, flock: '#f878f8', wave: '#0058f8', freeze: '#a4e4fc', decree: '#f87858' }[u.type] || F.w;
          if (u.type === 'wave' || u.type === 'flock') this.fx.push({ k: 'sweep', from: side, t: 0, life: 1.4, col, flock: u.type === 'flock' });
          else if (u.type === 'cannon') {
            this.fx.push({ k: 'cannon', from: side, range: Math.min(C.FIELD, u.range * mul * um.rng), t: 0, life: 0.9 });
            S.play('boom', 1);
          } else this.fx.push({ k: 'ring', x, t: 0, life: 1.2, col });
          if (u.type === 'freeze' || u.type === 'decree') this.fx.push({ k: 'tint', t: 0, life: u.type === 'freeze' ? u.dur * mul / C.TEMPO : 0.8, col });
          if (u.type === 'superchat' || u.type === 'overtime' || u.type === 'sale') for (let i = 0; i < 6; i++) this.fx.push({ k: 'coin', x: x + (i - 3) * 40, t: 0, d: i * 0.08, life: 0.8 + i * 0.08 });
          if (u.type === 'wave' || u.type === 'flock') this.baseShake[1 - side] = 0.3;
        } else if (k === 'bank') {
          this.popText(x, 34, 'さいふ +' + amt, '#fce0a8');
          S.play('coin', 1);
        } else if (k === 'magma') {
          // 巨大溶岩龍：溶岩の ブレスで 体力の すくない キャラを ぜんぶ やく
          const mineSide = side === me, nf = Math.floor(amt / 100), nm = amt % 100;
          const d = side === 0 ? -1 : 1;
          this.cutin((mineSide ? '' : 'あいての ') + '溶岩ブレス！', `体力300いかを ぜんぶ やいた（敵 ${nf}体・味方 ${nm}体）`, '#d82800', mineSide, 2.2);
          this.fx.push({ k: 'tint', t: 0, life: 0.9, col: '#f83800' });
          for (let i = 0; i < 12; i++) this.fx.push({ k: 'boom', x: x + d * (60 + i * 130), t: 0, d: 0.15 + i * 0.06, life: 0.85 + i * 0.06, big: i % 3 === 0 });
          this.shake(4, 0.9); this.flash = Math.max(this.flash, 0.4);
          S.play('boom', 1); setTimeout(() => S.play('boom', 0.8), 300);
        } else if (k === 'ultgain') {
          // 大きい 味方が たおれて ひっさつゲージが たまった
          this.popText(x, 52, 'ひっさつ +' + amt + '%', '#f878f8');
        } else if (k === 'renda') {
          // れんだし：1秒ぶんの こうげき大豆
          this.popText(x, 34, '+' + amt, '#fce0a8', true);
          S.play('coin', 0.45);
        } else if (k === 'ultfill') {
          // ネズてん：ひっさつ技 まんたん
          const mineSide = side === me;
          this.cutin(mineSide ? 'ひっさつ まんたん！' : 'あいての ひっさつが まんたん！', mineSide ? 'ネズてんの おかげ' : '気をつけて！', mineSide ? '#f878f8' : '#f83800', mineSide, 1.6);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.8, col: '#f878f8' });
          S.play('farm', 1);
        } else if (k === 'intim') {
          // 牙のシャーク：いかく（場の 相手 全員の 攻撃ダウン）
          const mineSide = side === me;
          this.fx.push({ k: 'ring', x, t: 0, life: 0.8, col: '#f83800' });
          this.fx.push({ k: 'ring', x, t: 0, d: 0.15, life: 0.95, col: '#f87858' });
          this.fx.push({ k: 'tint', t: 0, life: 0.5, col: '#f83800' });
          this.popText(x, 46, mineSide ? 'いかく！ 攻撃ダウン' : 'あいての いかく！', mineSide ? '#f87858' : '#f83800', false, true);
          if (amt) this.popText(x, 30, (mineSide ? 'あいて ' : 'みかた ') + amt + '体の 攻撃ダウン', '#fcfcfc');
          this.shake(1, 0.3);
          S.play('warcry', 1);
        } else if (k === 'reset') {
          // ブチョー：右どなりの キャラが すぐ 出せる
          const mineSide = side === me, slot = amt % 10, d = slot < 9 ? NV.UNITS[Math.floor(amt / 10)] : null;
          if (d) this.popText(x, 44, mineSide ? d.name + ' もう1回 出せる！' : 'あいての ' + d.name + 'が もう1回 来る！', '#f8b800', false, true);
          else this.popText(x, 44, mineSide ? '右どなりが いない…' : 'ブチョー しっぱい', '#bcbcbc');
          this.fx.push({ k: 'ring', x, t: 0, life: 0.6, col: F.y });
          S.play('farm', 0.9);
          if (mineSide && d && this.onReset) this.onReset(slot);
        } else if (k === 'invest') {
          // おにそいしゅぎのぶた：とうし Lv+1
          const mineSide = side === me;
          this.popText(x, 44, amt ? (mineSide ? 'さいふ Lv' + amt + '！（タダ）' : 'あいての さいふ Lv' + amt) : 'さいふ もう MAX', '#b8f818', false, !!amt);
          for (let i = 0; i < 4; i++) this.fx.push({ k: 'coin', x: x + (i - 1.5) * 30, t: 0, d: i * 0.07, life: 0.7 + i * 0.07 });
          S.play('farm', 1);
        } else if (k === 'evolve') {
          // ブビウマー → スイカマー
          const mineSide = side === me, d = NV.UNITS[amt];
          this.cutin((mineSide ? '' : 'あいての ') + (d ? d.name : '') + 'に かくせい！', mineSide ? 'ブビウマーの ゲージが たまった！' : 'ブビウマーが 化けた！', mineSide ? '#00a800' : '#f83800', mineSide, 2);
          this.shake(3, 0.6); this.flash = Math.max(this.flash, 0.35);
          this.puff(x, '#9878f8', 16, 22); this.puff(x, F.G, 10, 18);
          this.fx.push({ k: 'ring', x, t: 0, life: 0.9, col: '#58d854' });
          S.play('bigin', 1);
        } else if (k === 'break') {
          // 壊したい会長の そば：妨害中の 敵に 大ダメージ
          if (this.t - (this._brkAt || -9) > 0.45) { this._brkAt = this.t; this.popText(x, 30, 'こわす！', '#f87858'); }
          this.fx.push({ k: 'status', x, t: 0, life: 0.35, col: '#f83800' });
        }
      }
    }

    onHit(a, sn, onScreen) {
      const [, di, side, x] = a;
      const def = NV.UNITS[di];
      if (NV.ab(def, 'baseSnipe')) return; // 'snipe' イベントで描く
      const d = side === 0 ? -1 : 1;
      const ld = NV.ab(def, 'ld');
      const lo = ld ? ld.min : -30, hi = def.range;
      const enemy = 1 - side;
      const tg = [];
      for (const b of sn.u) {
        if (b[2] === side || b[5] === 4) continue;
        const r = (b[3] - x) * d;
        if (r >= lo && r <= hi) tg.push({ x: b[3], r, h: 10 });
      }
      const br = (C.BASE_X[enemy] - x) * d;
      if (br >= lo && br <= hi) tg.push({ x: C.BASE_X[enemy] + d * 60, r: br, h: 30 });
      tg.sort((p, q) => p.r - q.r);
      const list = def.area ? tg : tg.slice(0, 1);
      if (!list.length) list.push({ x: x + d * Math.min(hi, 120), h: 10 });
      if (def.area) this.fx.push({ k: 'arc', x: x + d * ((Math.max(0, lo) + hi) / 2), w: Math.max(80, hi - Math.max(0, lo)), t: 0, life: 0.24 });
      // 攻撃の しゅるいで 見た目と 音を かえる（炎・氷・斬る・銃 など）
      const style = NV.hitStyle(def), rich = this.fx.length < 320;
      const sdir = this.vx(x + d) > this.vx(x) ? 1 : -1; // 画面の上での 向き
      for (const q of (rich ? list : list.slice(0, 2))) {
        const h = q.h;
        if (style === 'fire') {
          this.fx.push({ k: 'flame', x: q.x, h, t: 0, life: 0.5, s: Math.random() * 10 });
          if (rich) for (let i = 0; i < 3; i++) this.fx.push({ k: 'smoke', x: q.x + (Math.random() - 0.5) * 20, y: -h, vx: (Math.random() - 0.5) * 20, vy: -18 - Math.random() * 12, r: 1 + Math.random(), t: 0, life: 0.35, col: Math.random() < 0.5 ? F.O : F.y });
        } else if (style === 'ice') this.fx.push({ k: 'shard', x: q.x, h, t: 0, life: 0.35 });
        else if (style === 'slash') this.fx.push({ k: 'slash', x: q.x, h, dir: sdir, t: 0, life: 0.18 });
        else if (style === 'shot') { this.fx.push({ k: 'tracer', x: q.x, from: x, h, t: 0, life: 0.14 }); this.fx.push({ k: 'spark', x: q.x, h, t: 0, life: 0.16 }); }
        else if (style === 'goo') this.fx.push({ k: 'goo', x: q.x, h, t: 0, life: 0.5, col: def.id === 'sakuranbima' ? F.r : F.P });
        else if (style === 'wind') this.fx.push({ k: 'wind', x: q.x, h, dir: sdir, t: 0, life: 0.3 });
        else if (style === 'zap') this.fx.push({ k: 'zap', x: q.x, h, t: 0, life: 0.2, s: Math.random() * 10 });
        else if (style === 'magic') this.fx.push({ k: 'magic', x: q.x, h, t: 0, life: 0.45, s: Math.random() * 6 });
        else if (style === 'heavy') {
          this.fx.push({ k: 'spark', x: q.x, h, t: 0, life: 0.26 });
          if (rich) for (const sx of [-1, 1]) this.fx.push({ k: 'smoke', x: q.x + sx * 6, y: -1, vx: sx * 30, vy: -6, r: 1.6, t: 0, life: 0.4, col: '#ac7c00' });
        } else this.fx.push({ k: 'spark', x: q.x, h, t: 0, life: 0.22 });
      }
      if (style === 'heavy' && onScreen && def.atk >= 300) this.shake(1.2, 0.12);
      if (onScreen) NV.Sound.play(style === 'punch' ? (def.area ? 'hitArea' : 'hit') : style, 0.5);
      const st = def.abilities.find(q => q.type === 'stop' || q.type === 'slow' || q.type === 'weaken');
      if (st) for (const q of list) this.fx.push({ k: 'status', x: q.x, t: 0, life: 0.45, col: st.type === 'stop' ? F.c : st.type === 'slow' ? F.v : F.p });
    }

    puff(x, col, n, spread) { for (let i = 0; i < n; i++) this.fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * spread / PX, y: -Math.random() * spread, vx: (Math.random() - 0.5) * 30, vy: -8 - Math.random() * 10, r: 1 + Math.random() * 2, t: 0, life: 0.4 + Math.random() * 0.3, col }); }
    dust(x, side) { const d = side === 0 ? 1 : -1; for (let i = 0; i < 3; i++) this.fx.push({ k: 'smoke', x, y: -1, vx: d * (20 + Math.random() * 20), vy: -4, r: 1, t: 0, life: 0.35, col: F.Y }); }
    // 城が こわれる：連続爆発（ゲストは 結果を うけとった時にも よぶ）
    endBoom(winner) {
      if (this.ended) return;
      this.ended = true;
      const S = NV.Sound;
      for (let s = 0; s < 2; s++) {
        if (winner !== -1 && s === winner) continue;
        if (this.hideBase === s) continue;
        for (let i = 0; i < 9; i++) this.fx.push({ k: 'boom', x: C.BASE_X[s] + (Math.random() - 0.5) * 220, t: 0, d: i * 0.16, life: i * 0.16 + 0.6, big: i % 3 === 0 });
        this.baseShake[s] = 2;
      }
      this.shake(4, 1.6); this.flash = Math.max(this.flash, 0.5);
      // こわれる城を 映す
      if (winner !== -1) { this.followFront = false; this.endFocus = this.hideBase === 1 - winner && this.advFocusX != null ? this.advFocusX : C.BASE_X[1 - winner]; }
      S.play('boom', 1); setTimeout(() => S.play('boom', 1), 400); setTimeout(() => S.play('boom', 1), 800);
    }

    // ひとこと（出た とき・たおれた ときに ときどき）
    voice(di, side, x, when, sn) {
      const d = NV.UNITS[di], L = d && NV.VOICE && NV.VOICE[d.id];
      // 安くて たくさん 出る キャラは しゃべる かくりつ 半分（うるさく ならない ように）
      if (!L || Math.random() > (when === 'in' ? 0.3 : 0.45) * (d.cost < 120 ? 0.5 : 1)) return;
      const c = L.filter(v => v.w === 'both' || v.w === when);
      if (!c.length) return;
      let t = c[Math.floor(Math.random() * c.length)].t;
      if (t.includes('{n}')) { let n = 0; for (const u of sn.u) if (u[2] !== side && u[5] !== 4) n++; t = t.replace('{n}', n); }
      // 近くで しゃべっている 人が いれば 1だん 上に
      const n = this.pop.filter(q => q.say && q.t < 1.2 && Math.abs(q.x - x) < 120).length;
      this.pop.push({ x, y: (when === 'in' ? 40 : 26) + n * 14, text: t, col: side === this.me ? '#fcfcfc' : '#fce0a8', say: true, t: 0, life: 1.9 });
    }
    popText(x, y, text, col, gold, big) { this.pop.push({ x, y, text, col, gold, big, t: 0, life: gold ? 1.3 : big ? 1.4 : 1.1 }); }
    shake(a, t) { this.shakeA = Math.max(this.shakeT > 0 ? this.shakeA : 0, a); this.shakeT = Math.max(this.shakeT, t); }
    // 画面ぜんたい（ボタンも ふくめて）を ゆらす
    quake(a, t) {
      const sc = document.getElementById('s-battle');
      if (!sc || !sc.animate) return;
      const n = Math.max(4, Math.round(t * 28)), kf = [];
      for (let i = 0; i < n; i++) { const k = (1 - i / n) * a; kf.push({ transform: `translate(${((Math.random() * 2 - 1) * k).toFixed(1)}px,${((Math.random() * 2 - 1) * k).toFixed(1)}px)` }); }
      kf.push({ transform: 'none' });
      try { if (this._qk) this._qk.cancel(); this._qk = sc.animate(kf, { duration: t * 1000 }); } catch (e) { /* なし */ }
    }
    // さいごの 10びょう：画面の まんなかに 大きな 数字
    countdown(n) { this.cdn = { n, t: this.t }; }
    cutin(text, sub, col, mine, life = 1.8) {
      // 同時に出すのは 2まいまで（古いものから 消す）
      const act = this.fx.filter(f => f.k === 'cutin' && f.t < f.life);
      while (act.length >= 2) { const o = act.shift(); o.t = Math.max(o.t, o.life * 0.88); }
      this.fx.push({ k: 'cutin', t: 0, life, text, sub, col, mine });
    }

    // ----------------------------------------------- 描画
    draw(vm, dt) {
      this.t += dt;
      const b = this.b;
      if (this.followFront && vm) this.autoCam(vm, dt);
      if (this.endFocus != null) { this.cam += (this.vx(this.endFocus) - this.cam) * Math.min(1, dt * 5); this.clampCam(); }
      b.imageSmoothingEnabled = false;
      this.drawBg();
      if (vm) this.drawWishSky(vm);
      if (vm && vm.cs) this.cs = vm.cs;
      for (let s = 0; s < 2; s++) { if (this.hideBase === s) continue; this.drawBase(s); if (this.baseShake[s] > 0) this.baseShake[s] -= dt; }
      this._labs = []; this._eras = [];
      if (vm) {
        const list = vm.u.slice().sort((p, q) => (zOf(p[0]) - zOf(q[0])) || (p[0] - q[0]));
        // 場に いる間 ずっと 効く 効果の はんい（地面に 点線の わ）
        for (const u of list) {
          if (u[5] === 4) continue;
          const dd = NV.UNITS[u[1]];
          const au = dd.abilities.find(a => a.type === 'slowAura' || a.type === 'breakAura');
          if (!au) continue;
          const ax = this.sxv(this.vx(u[3]));
          const col = au.type === 'slowAura' ? '#d8b8f8' : '#f87858';
          const ph = Math.floor(this.t * 6) % 3;
          const rx = au.radius * PX, gy0 = this.groundV - 2;
          b.fillStyle = col;
          for (let xx = -rx + ph; xx <= rx; xx += 3) { const yy = Math.round(gy0 - Math.sqrt(Math.max(0, 1 - (xx / rx) ** 2)) * 3); b.fillRect(Math.round(ax + xx), yy, 2, 1); }
          b.fillRect(Math.round(ax - rx), gy0 - 4, 1, 5); b.fillRect(Math.round(ax + rx), gy0 - 4, 1, 5);
        }
        for (const u of list) this.drawUnit(u);
        this.drawOrbs(vm);
        // ワープまめの ゲート：城の前にも もう ひとつ
        for (const u of list) {
          if (!(u[6] & 512) || u[5] === 4) continue;
          if ((u[6] & 2048) && Math.floor(this.t * 6) % 2) continue;
          const d = u[2] === 0 ? -1 : 1;
          const hx = this.sxv(this.vx(C.BASE_X[u[2]] + d * 260));
          const sp = NV.sprite(NV.UNITS[u[1]], u[2] === this.me ? NV.TEAM_COL[0] : NV.TEAM_COL[1], Math.floor(this.t * 4) % 2 ? 'w1' : 'w0');
          b.globalAlpha = 0.8; b.drawImage(sp.cv, hx - Math.round(sp.fx), this.groundV - sp.fy); b.globalAlpha = 1;
        }
      }
      // こわれかけの城から 煙と火
      if (vm) for (let s = 0; s < 2; s++) {
        const r = vm.b[s] / (vm.bm ? vm.bm[s] : C.BASE_HP);
        if (r >= 0.5 || r <= 0 || this.hideBase === s) continue;
        this.smokeAcc[s] += dt;
        const every = r < 0.25 ? 0.09 : 0.22;
        while (this.smokeAcc[s] > every) {
          this.smokeAcc[s] -= every;
          const fire = r < 0.25 && Math.random() < 0.5;
          this.fx.push({ k: 'smoke', x: C.BASE_X[s] + (Math.random() - 0.5) * 140, y: -30 - Math.random() * 30, vx: (Math.random() - 0.5) * 6, vy: -14 - Math.random() * 10, r: fire ? 1.5 + Math.random() : 2 + Math.random() * 2.5, t: 0, life: 0.9 + Math.random() * 0.6, col: fire ? (Math.random() < 0.5 ? F.O : F.y) : (Math.random() < 0.5 ? '#7c7c7c' : '#bcbcbc') });
        }
      }
      this.drawFx(dt);
      if (vm && !this.noMap) this.drawMinimap(vm);
      // 拡大して表示（ゆれ つき）
      const c = this.c, k = this.k;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.imageSmoothingEnabled = false;
      let ox = 0, oy = 0;
      if (this.shakeT > 0) {
        this.shakeT -= dt;
        const a = this.shakeA * Math.min(1, this.shakeT * 3);
        ox = Math.round((Math.random() * 2 - 1) * a) * k; oy = Math.round((Math.random() * 2 - 1) * a) * k;
        c.fillStyle = '#000'; c.fillRect(0, 0, this.W, this.H);
      }
      c.drawImage(this.buf, ox, oy, this.Wv * k, this.Hv * k);
      this.drawText(vm, dt);
      if (this.flash > 0) { c.fillStyle = `rgba(252,252,252,${Math.min(1, this.flash)})`; c.fillRect(0, 0, this.W, this.H); this.flash -= dt * 2.5; }
    }

    autoCam(vm, dt) {
      let front = C.BASE_X[this.me];
      const d = this.me === 0 ? -1 : 1;
      for (const u of vm.u) if (u[2] === this.me && u[5] !== 4 && (u[3] - front) * d > 0) front = u[3];
      const target = this.vx(front) - this.Wv * 0.22;
      this.cam = lerp(this.cam, target, Math.min(1, dt * 2));
      this.clampCam();
    }

    // いぬ：玉が そろうと 空が くらくなり、おくに いぬが あらわれる
    drawWishSky(vm) {
      const on = vm.on || [-1, -1], b = this.b, gy = this.groundV;
      const any = on[0] === 8 || on[1] === 8;
      this.skyDark = Math.max(0, Math.min(1, (this.skyDark || 0) + (any ? 0.03 : -0.03)));
      if (this.skyDark <= 0) return;
      b.fillStyle = `rgba(8,0,40,${0.62 * this.skyDark})`; b.fillRect(0, 0, this.Wv, gy);
      for (let s = 0; s < 2; s++) {
        if (on[s] !== 8) continue;
        const d = s === 0 ? -1 : 1;
        // じぶんの 陣地の おく（すこし ゆっくり うごく）
        const wx = C.BASE_X[s] + d * C.FIELD * 0.3;
        const face = (this.vx(C.BASE_X[1 - s]) > this.vx(C.BASE_X[s])) ? 1 : -1;
        const cv = NV.skyDragon(face, Math.floor(this.t * 2) % 4);
        const sx = Math.round((this.vx(wx) - this.cam) * 0.6 + this.Wv / 2 - cv.width / 2);
        const yy = Math.round(this.topV + 8 + Math.sin(this.t * 1.3 + s) * 3);
        b.globalAlpha = 0.95 * this.skyDark; b.drawImage(cv, sx, yy); b.globalAlpha = 1;
      }
    }
    // いぬの 玉（とんでいる・おちている・敵が もっている）と、城の 上の 玉の 数
    drawOrbs(vm) {
      const b = this.b, cv = NV.orbSprite(), gy = this.groundV;
      for (const o of vm.ob || []) {
        const [id, side, x, st, prog] = o;
        const sx = this.sxv(this.vx(x));
        if (sx < -20 || sx > this.Wv + 20) continue;
        let y = gy - 9;
        if (st === 0) y -= Math.round(Math.sin(prog / 100 * Math.PI) * 70);
        else if (st === 1) {
          y -= Math.round(Math.abs(Math.sin(this.t * 3 + id)) * 2);
          if (Math.floor(this.t * 4 + id) % 2) { b.fillStyle = 'rgba(252,160,68,.35)'; b.fillRect(sx - 6, gy - 2, 13, 2); }
        } else y -= 30 + Math.round(Math.sin(this.t * 6 + id) * 1.5);
        b.drawImage(cv, sx - 4, y);
        // だれの 玉か わかるように 小さな しるし（ふれると ゲットできる がわ）
        if (st !== 0) { b.fillStyle = side === this.me ? NV.TEAM_COL[0] : NV.TEAM_COL[1]; b.fillRect(sx - 1, y - 2, 3, 1); }
      }
      const on = vm.on || [];
      for (let s = 0; s < 2; s++) {
        if (on[s] == null || on[s] < 0) continue;
        const bx = this.sxv(this.vx(C.BASE_X[s]));
        if (bx < -40 || bx > this.Wv + 40) continue;
        const n = on[s] === 8 ? 7 : on[s], y = this.groundV - 101;
        for (let i = 0; i < 7; i++) {
          const xx = Math.round(bx - 24 + i * 7);
          if (i < n) {
            if (on[s] === 8 && Math.floor(this.t * 6 + i) % 2) { b.fillStyle = '#b8f818'; b.fillRect(xx, y - 2, 5, 1); }
            b.drawImage(cv, 0, 0, 9, 9, xx, y, 5, 5);
          } else { b.fillStyle = 'rgba(0,0,0,.55)'; b.fillRect(xx, y, 5, 5); b.fillStyle = '#7c7c7c'; b.fillRect(xx + 1, y + 1, 3, 3); }
        }
      }
    }

    // 背景の かざり（星・月・夕日・雪・花びら）。つぶは 時間だけで きめるので おもくならない
    // ボスの まわりの 黒い もや と 足もとの 影（大きさと 重さを 出す）
    drawBossAura(sx, y, L, id) {
      const b = this.b, t = this.t, sc = L.drawScale || 1;
      const R = Math.round(22 * sc);
      b.fillStyle = 'rgba(0,0,0,.35)'; b.fillRect(sx - R, y - 1, R * 2, 3); b.fillRect(sx - R + 4, y - 2, R * 2 - 8, 1);
      for (let i = 0; i < 26; i++) {
        const p = (t * (0.5 + (i % 5) * 0.12) + i * 0.137) % 1;
        const x = sx + Math.round(Math.sin(i * 2.3 + t * 1.7) * R * (0.5 + p * 0.6));
        const yy = Math.round(y - p * R * 2.6);
        if (p > 0.85 && i % 2) continue;
        b.fillStyle = i % 3 === 0 ? L.bossAura : i % 3 === 1 ? '#000000' : '#3c0c3c';
        const s = p < 0.5 ? 2 : 1; b.fillRect(x, yy, s, s);
      }
    }

    drawSkyExtra(th, W, gy, layer) {
      const b = this.b, t = this.t;
      if (layer === 'back') {
        if (th.stars) for (let i = 0; i < 46; i++) {
          const x = ((i * 97 + 13) % 997) / 997 * W, y = this.topV + ((i * 61) % 89) / 89 * (gy - this.topV - 40);
          if ((Math.floor(t * 2 + i) % 7) === 0) continue;
          b.fillStyle = i % 5 ? '#fcfcfc' : '#fce0a8'; b.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
        if (th.rays) {
          // 海の 中に さしこむ 光
          b.globalAlpha = 0.13;
          b.fillStyle = '#a4e4fc';
          for (let i = 0; i < 5; i++) {
            const x0 = Math.round(((i * 173 - this.cam * 0.15 + t * 6) % (W + 120) + W + 120) % (W + 120)) - 60;
            for (let y = this.topV; y < gy; y += 2) b.fillRect(x0 + Math.round((y - this.topV) * 0.35), y, 10 + (i % 2) * 6, 2);
          }
          b.globalAlpha = 1;
        }
        if (th.moon) { const mx = Math.round(W * 0.78 - this.cam * 0.05 % 40), my = this.topV + 16; pcircle(b, mx, my, 9, '#fce0a8'); pcircle(b, mx + 4, my - 2, 8, th.sky); }
        if (th.sun) { const sx = Math.round(W * 0.3 - (this.cam * 0.08) % 60); pcircle(b, sx, gy - 34, 16, '#fca044'); pcircle(b, sx, gy - 34, 13, '#f8d878'); }
      } else {
        if (th.snow) {
          b.fillStyle = '#fcfcfc';
          for (let i = 0; i < 60; i++) {
            const sp = 8 + (i % 4) * 5, x = ((i * 53 + t * (6 + i % 3) * 2) % W + W) % W, y = this.topV + ((i * 29 + t * sp) % (gy - this.topV + 10));
            b.fillRect(Math.round(x + Math.sin(t * 2 + i) * 2), Math.round(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
          }
        }
        if (th.river) {
          // 川（地面の 手前を ながれる）
          const ry = gy - 7;
          b.fillStyle = th.river; b.fillRect(0, ry, W, 7);
          b.fillStyle = '#fcfcfc';
          for (let i = 0; i < 26; i++) {
            const x = Math.round(((i * 41 + t * 30 - this.cam * 0.6) % W + W) % W), yy = ry + 1 + (i * 3) % 5;
            if ((Math.floor(t * 3 + i) % 4) === 0) continue;
            b.fillRect(x, yy, 3 + (i % 3), 1);
          }
        }
        if (th.bubbles) {
          for (let i = 0; i < 30; i++) {
            const H = gy - this.topV + 20, x = ((i * 67 - this.cam * 0.3) % W + W) % W + Math.sin(t * 2 + i) * 3;
            const y = gy - ((i * 29 + t * (14 + (i % 4) * 6)) % H);
            b.fillStyle = i % 3 ? '#a4e4fc' : '#fcfcfc';
            const r = i % 5 === 0 ? 2 : 1;
            b.fillRect(Math.round(x), Math.round(y), r, r);
            if (r === 2) { b.fillStyle = '#3cbcfc'; b.fillRect(Math.round(x) + 1, Math.round(y) + 1, 1, 1); }
          }
        }
        if (th.rain) {
          b.fillStyle = 'rgba(164,196,252,.55)';
          for (let i = 0; i < 70; i++) {
            const H = gy - this.topV + 10, x = ((i * 53 - t * 40) % W + W) % W, y = this.topV + ((i * 37 + t * (120 + (i % 3) * 30)) % H);
            b.fillRect(Math.round(x), Math.round(y), 1, 4); b.fillRect(Math.round(x) - 1, Math.round(y) + 4, 1, 2);
          }
        }
        if (th.lightning) {
          const cyc = t % 7.3;
          if (cyc < 0.35 && Math.floor(cyc * 20) % 2 === 0) {
            b.fillStyle = 'rgba(252,252,252,.28)'; b.fillRect(0, 0, W, gy);
            const lx = Math.round(((Math.floor(t / 7.3) * 157) % 100) / 100 * W);
            b.fillStyle = '#fcfcfc'; let xx = lx;
            for (let yy = this.topV; yy < gy - 40; yy += 4) { b.fillRect(xx, yy, 2, 4); xx += ((yy * 7) % 5) - 2; }
          }
        }
        if (th.blizzard) {
          b.fillStyle = '#e4f0fc';
          for (let i = 0; i < 80; i++) {
            const H = gy - this.topV + 10, x = ((i * 41 - t * (70 + (i % 4) * 25)) % W + W) % W, y = this.topV + ((i * 23 + t * (14 + i % 5 * 4)) % H);
            b.fillRect(Math.round(x), Math.round(y + Math.sin(t * 3 + i) * 3), i % 4 ? 2 : 3, 1);
          }
        }
        if (th.embers) {
          // ひのこ：下から 上へ
          for (let i = 0; i < 34; i++) {
            const sp = 10 + (i % 4) * 6, H = gy - this.topV + 10, x = ((i * 67 + Math.sin(t * 1.3 + i) * 6) % W + W) % W, y = gy - ((i * 41 + t * sp) % H);
            b.fillStyle = i % 3 ? '#f83800' : '#fca044'; b.fillRect(Math.round(x), Math.round(y), i % 4 ? 1 : 2, 1);
          }
        }
        if (th.petals) {
          for (let i = 0; i < 26; i++) {
            const sp = 6 + (i % 3) * 4, x = ((i * 71 - t * (10 + i % 4 * 3)) % W + W) % W, y = this.topV + ((i * 37 + t * sp) % (gy - this.topV + 10));
            b.fillStyle = i % 2 ? '#f8b8f8' : '#f878f8'; b.fillRect(Math.round(x + Math.sin(t * 3 + i) * 3), Math.round(y), 2, 1);
          }
        }
      }
    }

    drawBg() {
      const b = this.b, th = this.theme || THEMES[0], P = bgParts(th), W = this.Wv, gy = this.groundV;
      const sky = NV.Assets.img['bg:sky'];
      if (sky) { b.drawImage(sky, 0, 0, W, gy); }
      else {
        b.fillStyle = th.sky; b.fillRect(0, 0, W, gy);
        b.fillStyle = th.low; b.fillRect(0, gy - 30, W, 30);
        for (let x = 0; x < W; x += 2) b.fillRect(x, gy - 31 - ((x / 2) % 2), 1, 1);
        this.drawSkyExtra(th, W, gy, 'back');
        // 遠景
        const off1 = Math.round(this.cam * 0.25);
        for (let i = -1; i < W / 110 + 2; i++) b.drawImage(P.far, Math.round(i * 110 - (off1 % 110)), gy - 34);
        // 雲
        const off2 = this.cam * 0.4 - this.t * 3;
        for (let i = -1; i < W / 120 + 2; i++) {
          const x = Math.round(i * 120 - (((off2 % 120) + 120) % 120));
          b.drawImage(P.cloud, x + (i % 2) * 30, this.topV + 12 + ((i + 10) % 3) * 9);
        }
        // 丘
        const off3 = Math.round(this.cam * 0.6);
        for (let i = -1; i < W / 150 + 2; i++) b.drawImage(P.hill, Math.round(i * 150 - (off3 % 150)) + ((i * 37) % 40), gy - 29);
        this.drawSkyExtra(th, W, gy, 'front');
      }
      // 地面
      const ground = NV.Assets.img['bg:ground'];
      const gimg = ground || P.ground;
      const gh = ground ? Math.max(16, this.Hv - gy) : 16;
      const gw = ground ? Math.round(ground.width * gh / ground.height) : 16;
      const off = Math.round(this.cam) % gw;
      for (let y = gy; y < this.Hv; y += gh) for (let x = -off - gw; x < W + gw; x += gw) b.drawImage(gimg, x, y, gw, gh);
    }

    drawBase(side) {
      const b = this.b;
      const mine = side === this.me;
      const team = mine ? NV.TEAM_COL[0] : NV.TEAM_COL[1];
      const x = this.sxv(this.vx(C.BASE_X[side])) + (this.baseShake[side] > 0 ? ((this.t * 40 | 0) % 2 ? 1 : -1) : 0);
      const img = NV.Assets.img[mine ? 'base:mine' : 'base:enemy'];
      const gy = this.groundV + 3;
      if (img) {
        const h = Math.round(NV.Assets.manifest.bases && NV.Assets.manifest.bases.height || img.height);
        const w = Math.round(img.width * h / img.height);
        b.drawImage(img, x - (w >> 1), gy - h, w, h);
        this._baseTop = gy - h;
        return;
      }
      const cs = this.cs ? NV.CASTLES[this.cs[side]] : null;
      const s = NV.baseSprite(team, cs && cs.color, cs && cs.style);
      if (x < -s.w || x > this.Wv + s.w) return;
      b.save();
      if (!mine) { b.translate(x, 0); b.scale(-1, 1); b.drawImage(s.cv, -(s.w >> 1), gy - s.h); }
      else b.drawImage(s.cv, x - (s.w >> 1), gy - s.h);
      b.restore();
      this._baseTop = gy - s.h;
    }

    drawUnit(u) {
      const [id, di, side, x, hp, st, flags, , atk] = u;
      if (flags & (1 << 17)) return;   // 地球一周中（見えない）
      const def = NV.UNITS[di];
      const sx = this.sxv(this.vx(x));
      if (sx < -140 || sx > this.Wv + 140) return;
      const b = this.b;
      const mine = side === this.me;
      const team = mine ? NV.TEAM_COL[0] : NV.TEAM_COL[1];
      const faceLeft = mine !== !!(flags & 64);
      let y = this.groundV + zOf(id);
      const L0 = def.look || {};
      // アホラジに つれられて 空を とんでいる
      if (flags & 128) {
        b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(sx - 4, y - 1, 9, 2);
        y -= 30 + Math.round(Math.sin(this.t * 10 + id) * 2);
      }
      if (L0.fly && st !== 4) {
        // 地面に影
        b.fillStyle = 'rgba(0,0,0,.25)';
        b.fillRect(sx - 4, y - 1, 9, 2);
        y -= FLY + Math.round(Math.sin(this.t * 4 + id) * 1.5);
      }
      let f = 'w0', mode = '';
      if (st === 0) f = Math.floor(this.t * (3 + def.speed / 35) + id) % 2 ? 'w1' : 'w0';
      if (st === 1 && atk >= 0) { const at = atk / 30; f = at < def.pre ? 'wind' : at < def.pre + 0.25 ? 'hit' : 'w0'; }
      if (flags & 4096 && st !== 1) f = Math.floor(this.t * 5 + id) % 2 ? 'wind' : 'hit'; // ナパかぶ：勝負中
      if (flags & (1 << 16)) {
        // けんけん：ほりほり（土が とぶ）
        f = Math.floor(this.t * 8 + id) % 2 ? 'wind' : 'hit';
        b.fillStyle = '#ac7c00';
        for (let i = 0; i < 3; i++) { const p = (this.t * 2.2 + i / 3 + id * 0.17) % 1; b.fillRect(Math.round(sx + (faceLeft ? 4 : -4) + (faceLeft ? 1 : -1) * p * 10), Math.round(y - 2 - Math.sin(p * Math.PI) * 9), 2, 2); }
      }
      if (st === 3) { y -= 3; mode = Math.floor(this.t * 20) % 2 ? 'flash' : ''; }
      if (st === 4 && def.id === 'sankyaku') return;
      // コロシマスヨTV：組みたて中の 三脚（下から だんだん）
      if (flags & (1 << 22) && st !== 4) {
        const pr = (((flags >> 18) & 15) + 1) / 16, sp = NV.sprite(NV.UNIT_INDEX.sankyaku, team, 'w0');
        const hh = Math.max(1, Math.round(sp.h * pr)), tx = sx + (faceLeft ? -10 : 10);
        b.drawImage(sp.cv, 0, sp.h - hh, sp.w, hh, Math.round(tx - sp.fx), y - hh, sp.w, hh);
        if (Math.floor(this.t * 6) % 2) { b.fillStyle = '#fce0a8'; b.fillRect(tx - 1, y - hh - 2, 3, 1); }
      }
      if (st === 4) {
        const sd = this.seen.get(id) || {};
        const p = sd.dieAt != null ? (this.t - sd.dieAt) / C.DIE_TIME : 0.5;
        if (Math.floor(this.t * 16) % 2) return;
        y -= Math.round(p * 8);
        mode = 'flash';
      }
      if (flags & 2 && st !== 4) mode = 'ice';
      const L = L0;
      if (L.shape === 'ghost') y -= 3 + Math.round(Math.sin(this.t * 4 + id) * 1.5);
      const img = NV.Assets.unitImg(def.id, f === 'hit' || f === 'wind' ? 'attack' : 'walk');
      let topY;
      if (img) {
        const cfg = NV.Assets.unitCfg(def.id) || {};
        const fr = cfg.frames || 1;
        const fi = fr > 1 ? Math.floor(this.t * (cfg.fps || 8) + id) % fr : 0;
        const fw = img.width / fr, fh = img.height;
        const h = Math.round(cfg.height || fh);
        const w = Math.round(fw * h / fh);
        const foot = Math.round((cfg.footY || 0) * h);
        b.save();
        b.translate(sx, 0); if (!faceLeft) b.scale(-1, 1);
        b.drawImage(img, fi * fw, 0, fw, fh, -(w >> 1), y - h + foot, w, h);
        b.restore();
        b.fillStyle = team; b.fillRect(sx - 3, y - h - 2, 6, 1);
        topY = y - h;
      } else {
        // ふくらむふくろう：爆発の前に ぷくーっと ふくらむ
        let sc = (L.drawScale || 1) * (flags & (1 << 23) ? 1.9 : 1);
        if (L.bossAura && st !== 4) this.drawBossAura(sx, y, L, id);
        if (st === 1 && atk >= 0 && NV.ab(def, 'kamikaze')) {
          const q = Math.min(1, atk / 30 / def.pre);
          sc = 1 + q * 0.9 + Math.sin(this.t * 30) * 0.04 * q;
          if (q > 0.45 && Math.floor(this.t * (6 + q * 18)) % 2) mode = 'flash';
          f = 'w0';
        }
        const s = NV.sprite(def, team, f, mode);
        b.save();
        b.translate(sx, y); if (!faceLeft) b.scale(-1, 1);
        if (sc !== 1) b.scale(sc, sc);
        b.drawImage(s.cv, -Math.round(s.fx), -s.fy);
        b.restore();
        topY = y - s.bodyH * sc;
      }
      if (st === 4) return;
      // アドベンチャー：ボスの 頭上の ちいさな 体力バー
      const bhp = this.bossHp;
      if (bhp && def.id === bhp.bn) {
        const w = 46, h = 4, bx = Math.round(sx - w / 2), by = Math.round(topY - 8);
        b.fillStyle = '#000000'; b.fillRect(bx - 1, by - 1, w + 2, h + 2);
        b.fillStyle = '#fcfcfc'; b.fillRect(bx, by, Math.round(w * Math.min(100, bhp.lag) / 100), h);
        b.fillStyle = '#d82800'; b.fillRect(bx, by, Math.round(w * bhp.v / 100), h);
        b.fillStyle = '#f87858'; b.fillRect(bx, by, Math.round(w * bhp.v / 100), 1);
        b.fillStyle = '#f8b800'; for (const tk of bhp.ticks) b.fillRect(bx + Math.round(w * tk / 100), by - 1, 1, h + 2);
      }
      // ひろし：デジタルな オーラ（ちらちら する 四角）
      if (L.aura === 'digital') {
        const hh = y - topY;
        for (let i = 0; i < 5; i++) {
          const q = Math.floor(this.t * 9 + i * 3 + id) % 7;
          if (q > 3) continue;
          b.fillStyle = (i + q) % 2 ? '#00e8d8' : '#b8f818';
          b.fillRect(sx + ((i * 5 + q * 3) % 19) - 9, Math.round(topY + hh * (((i * 3 + q) % 8) / 8)), 1 + (i % 2), 1 + (q % 2));
        }
      }
      // しんかした キャラ：からだの まわりに きらきら
      if (def.evoFrom) {
        const ph = Math.floor(this.t * 4 + id * 3) % 4;
        const hh = y - topY;
        const px = [[-9, 0.3], [8, 0.6], [-6, 0.85], [9, 0.15]][ph];
        b.fillStyle = '#fce0a8'; b.fillRect(sx + px[0], Math.round(topY + hh * px[1]), 1, 3); b.fillRect(sx + px[0] - 1, Math.round(topY + hh * px[1]) + 1, 3, 1);
      }
      // おぶちキンの 額縁（熟語）
      const era = (flags >> 14) & 3;
      if (era) {
        const es = this._eraSeen || (this._eraSeen = new Map()), o = es.get(id);
        if (!o || o.era !== era) es.set(id, { era, t: this.t });
        this._eras.push({ sx, topY, era, faceLeft, y, age: this.t - es.get(id).t });
      }
      if (this.showNames) this._labs.push({ sx, topY, mine, name: def.name, z: zOf(id) });
      if (id === this.selId && Math.floor(this.t * 4) % 2 === 0) {
        const ay = topY - 14;
        b.fillStyle = '#000'; for (let i = 0; i < 5; i++) b.fillRect(sx - 4 + i, ay + i, 9 - i * 2, 1);
        b.fillStyle = '#fcfcfc'; for (let i = 0; i < 4; i++) b.fillRect(sx - 3 + i, ay + i, 7 - i * 2, 1);
      }
      // アドベンチャー：ターゲット（赤い 大きな 矢じるし）
      if (id === this.advTarget) {
        const ay = topY - 22 - (Math.floor(this.t * 4) % 2) * 2;
        b.fillStyle = '#000'; for (let i = 0; i < 7; i++) b.fillRect(sx - 6 + i, ay + i, 13 - i * 2, 1);
        b.fillStyle = '#f83800'; for (let i = 0; i < 6; i++) b.fillRect(sx - 5 + i, ay + i, 11 - i * 2, 1);
      }
      // ブビウマーの かくせいゲージ（HPバーの 上。むらさきの 5マス）
      const evo = u[9] != null;
      if (evo) {
        const gy = topY - 10, near = u[9] >= 80 && Math.floor(this.t * 8) % 2;
        b.fillStyle = '#000'; b.fillRect(sx - 9, gy, 19, 4);
        for (let i = 0; i < 5; i++) {
          const f = Math.max(0, Math.min(1, u[9] / 20 - i));
          b.fillStyle = '#3c1c5c'; b.fillRect(sx - 8 + i * 4, gy + 1, 3, 2);
          if (f > 0) { b.fillStyle = near ? '#fcfcfc' : '#f878f8'; b.fillRect(sx - 8 + i * 4, gy + 1, Math.max(1, Math.round(3 * f)), 2); }
        }
      }
      if (hp < 100) {
        b.fillStyle = '#000'; b.fillRect(sx - 6, topY - 4, 12, 3);
        b.fillStyle = hp > 50 ? '#58d854' : hp > 25 ? '#f8b800' : '#f83800';
        b.fillRect(sx - 5, topY - 3, Math.max(1, Math.round(10 * hp / 100)), 1);
      }
      let ix = sx - 8;
      const icy = topY - 6 - (evo ? 6 : 0);
      const icon = n => { const ic = NV.icon(n); b.drawImage(ic.cv, ix, icy - ic.h); ix += ic.w; };
      if (flags & 8) icon('up');
      if (flags & 1) icon('slow');
      if (flags & 2) icon('stop');
      if (flags & 4) icon('weak');
      if (flags & 16) icon('heal');
      if (flags & 256) icon('copy');
      // いしゃの まもり：白い 十字
      if (flags & 8192) { b.fillStyle = '#000'; b.fillRect(ix, icy - 6, 6, 6); b.fillStyle = '#fcfcfc'; b.fillRect(ix + 1, icy - 5, 4, 4); b.fillStyle = '#f83800'; b.fillRect(ix + 2, icy - 5, 2, 4); b.fillRect(ix + 1, icy - 4, 4, 2); ix += 6; }
      // ナパかぶ：勝負中（グラフが 上がったり 下がったり・大豆が とぶ）
      if (flags & 4096) {
        const up = Math.floor(this.t * 3 + id) % 2 === 0, gx = sx - 6, gy = topY - 16;
        b.fillStyle = '#000'; b.fillRect(gx - 1, gy - 1, 14, 10);
        b.fillStyle = '#fcfcfc'; b.fillRect(gx, gy, 12, 8);
        b.fillStyle = up ? '#00a800' : '#f83800';
        const pts = up ? [6, 5, 6, 3, 4, 1] : [1, 3, 2, 5, 6, 7];
        for (let i = 0; i < 6; i++) { b.fillRect(gx + 1 + i * 2, gy + pts[i], 2, 1); if (i) { const a = pts[i - 1], c = pts[i]; for (let yy = Math.min(a, c); yy <= Math.max(a, c); yy++) b.fillRect(gx + 1 + i * 2, gy + yy, 1, 1); } }
        if (Math.random() < 0.25) this.fx.push({ k: 'smoke', x: this.me === 0 ? x : x, y: -(y - topY) * 0.6, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 20, r: 1, t: 0, life: 0.5, col: F.y });
      }
      // ロマン砲：ためている間 光る
      if (flags & 1024 && Math.floor(this.t * 8) % 2) { b.fillStyle = F.y; for (let i = 0; i < 4; i++) { const a = this.t * 6 + i * Math.PI / 2; b.fillRect(Math.round(sx + Math.cos(a) * 9), Math.round(topY + 6 + Math.sin(a) * 5), 2, 2); } }
      // 暗殺のシャークの ねらい（えらんだ キャラに 赤い照準）
      if (this.markOn && id === this.selId) {
        const cy = Math.round((topY + y) / 2), r = 7 + (Math.floor(this.t * 6) % 2);
        b.fillStyle = '#f83800';
        b.fillRect(sx - r, cy, r - 2, 1); b.fillRect(sx + 3, cy, r - 2, 1); b.fillRect(sx, cy - r, 1, r - 2); b.fillRect(sx, cy + 3, 1, r - 2);
      }
    }

    drawFx(dt) {
      const b = this.b, P = bgParts(this.theme), gy = this.groundV;
      const keep = [];
      for (const f of this.fx) {
        f.t += dt;
        if (f.t >= f.life) continue;
        keep.push(f);
        if (f.t < (f.d || 0)) continue;
        const p = (f.t - (f.d || 0)) / (f.life - (f.d || 0));
        const x = this.sxv(this.vx(f.x || 0));
        if (f.k === 'spark') {
          const sp = P.spark[p < 0.5 ? 0 : 1];
          b.drawImage(sp, x - (sp.width >> 1), gy - (f.h || 10) - (sp.height >> 1));
        } else if (f.k === 'flame') {
          // 炎：ゆらゆら 上に のびる ほのお
          const cy = gy - (f.h || 10);
          for (let i = 0; i < 5; i++) {
            const ox = (i - 2) * 3 + Math.round(Math.sin(this.t * 20 + i + f.s) * 1.5), up = p * 14 + (i % 2) * 3;
            const r = Math.max(1, 3.2 - Math.abs(i - 2) * 0.7 - p * 2);
            pcircle(b, x + ox, cy - up + 2, r + 1, p < 0.6 ? F.r : F.O);
            pcircle(b, x + ox, cy - up + 2, r, p < 0.4 ? F.y : F.O);
            if (p < 0.5) b.fillStyle = F.w, b.fillRect(x + ox, cy - up + 2, 1, 1);
          }
        } else if (f.k === 'shard') {
          // 氷：とがった かけらが とびちる
          const cy = gy - (f.h || 10);
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2 + 0.3, r0 = 2 + p * 9;
            b.fillStyle = i % 2 ? F.c : F.w;
            for (let k2 = 0; k2 < 3; k2++) b.fillRect(Math.round(x + Math.cos(a) * (r0 + k2)), Math.round(cy + Math.sin(a) * (r0 + k2) * 0.8), k2 ? 1 : 2, k2 ? 1 : 2);
          }
          if (p < 0.3) pcircle(b, x, cy, 2, F.c);
        } else if (f.k === 'slash') {
          // 斬る：三日月の すじ
          const cy = gy - (f.h || 10), rr = 11 + p * 4;
          for (let i = 0; i <= 10; i++) {
            const a = -1.2 + i / 10 * 2.4;
            b.fillStyle = i > 2 && i < 8 ? F.w : F.Y;
            b.fillRect(Math.round(x - f.dir * 6 + f.dir * Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), 2, i > 3 && i < 7 ? 2 : 1);
          }
        } else if (f.k === 'tracer') {
          // 銃：たまの すじ
          const fx0 = this.sxv(this.vx(f.from)), y0 = gy - 12, y1 = gy - (f.h || 10);
          const n = Math.max(2, Math.round(Math.abs(x - fx0) / 3));
          b.fillStyle = p < 0.5 ? F.w : F.y;
          for (let i = Math.floor(n * p); i <= n; i += 2) b.fillRect(Math.round(fx0 + (x - fx0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 2, 1);
        } else if (f.k === 'goo') {
          // 胞子・ねばねば：しぶきが とんで おちる
          const cy = gy - (f.h || 10);
          for (let i = 0; i < 6; i++) {
            const a = i * 1.05 + 0.4;
            pcircle(b, x + Math.cos(a) * p * 11, cy - Math.abs(Math.sin(a)) * p * 8 + p * p * 14, Math.max(1, 2 - p * 1.5), i % 2 ? f.col : F.w);
          }
        } else if (f.k === 'wind') {
          // 風：前へ ながれる すじ
          const cy = gy - (f.h || 10);
          b.fillStyle = F.w;
          for (let i = 0; i < 3; i++) { const len = 5 + i * 2, xx = Math.round(x - f.dir * 6 + f.dir * p * 20 + f.dir * i * 2); b.fillRect(Math.min(xx, xx + f.dir * len), cy - 5 + i * 4, len, 1); }
        } else if (f.k === 'tfall') {
          // 巨大三脚：根元を 中心に くるっと たおれる
          if (p > 0.75 && Math.floor(this.t * 16) % 2) continue;
          const q = Math.min(1, p / 0.22), sp = NV.sprite(NV.UNIT_INDEX.sankyaku, f.team, 'w0');
          b.save(); b.translate(Math.round(x), gy); b.rotate(f.dv * q * q * Math.PI / 2);
          b.drawImage(sp.cv, -Math.round(sp.fx), -sp.fy);
          b.restore();
        } else if (f.k === 'judge') {
          // 空から まっすぐ おちる かみなり
          if (Math.floor(this.t * 30) % 3 !== 0) {
            b.fillStyle = p < 0.4 ? F.w : F.y;
            let px = x, py = 0;
            for (let i = 0; i < 12; i++) {
              const nx = x + ((i * 5 + Math.floor(f.s)) % 7 - 3) * 2, ny = py + (gy - 10) / 12;
              for (let k2 = 0; k2 <= 5; k2++) b.fillRect(Math.round(px + (nx - px) * k2 / 5) - 1, Math.round(py + (ny - py) * k2 / 5), 3, 1);
              px = nx; py = ny;
            }
          }
        } else if (f.k === 'glitch') {
          // ひろし：デジタルな ノイズの 四角
          for (let i = 0; i < 6; i++) {
            if ((Math.floor(this.t * 20) + i) % 3 === 0) continue;
            b.fillStyle = i % 2 ? '#00e8d8' : '#b8f818';
            b.fillRect(Math.round(x + ((i * 7 + Math.floor(f.s)) % 15) - 7), Math.round(gy - 6 - ((i * 11 + Math.floor(f.s)) % 18)), 2 + i % 2, 2);
          }
        } else if (f.k === 'zap') {
          // 電気：ジグザグの いなずま
          if (Math.floor(this.t * 30) % 3 !== 0) {
            const cy = gy - (f.h || 10);
            let px = x, py = cy - 22;
            b.fillStyle = p < 0.5 ? F.w : F.y;
            for (let i = 0; i < 6; i++) {
              const nx = x + ((i * 7 + Math.floor(f.s)) % 5 - 2) * 2, ny = py + 4;
              for (let k2 = 0; k2 <= 4; k2++) b.fillRect(Math.round(px + (nx - px) * k2 / 4), Math.round(py + (ny - py) * k2 / 4), 1, 1);
              px = nx; py = ny;
            }
          }
        } else if (f.k === 'magic') {
          // にじ：いろとりどりの きらきら
          const cy = gy - (f.h || 10), cols = [F.r, F.o, F.y, F.l, F.C, F.u, F.P];
          for (let i = 0; i < 7; i++) {
            const a = i / 7 * Math.PI * 2 + p * 3 + f.s, r0 = 2 + p * 12;
            b.fillStyle = cols[i]; b.fillRect(Math.round(x + Math.cos(a) * r0), Math.round(cy + Math.sin(a) * r0 * 0.7), 2, 2);
          }
        } else if (f.k === 'arc') {
          const rx = f.w * PX / 2;
          b.fillStyle = (this.t * 30 | 0) % 2 ? F.w : F.Y;
          for (let i = 0; i <= 20; i++) { const a = Math.PI + i / 20 * Math.PI; b.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(gy - 8 + Math.sin(a) * 7 * (1 - p * 0.3)), 2, 1); }
        } else if (f.k === 'smoke') {
          const xx = this.sxv(this.vx(f.x + (f.vx || 0) * f.t / PX * 0.2));
          pcircle(b, xx, gy + f.y + (f.vy || 0) * f.t, f.r * (1 - p * 0.6), f.col);
        } else if (f.k === 'status') {
          pring(b, x, gy - 8, 3 + p * 8, 2 + p * 5, f.col, 2);
        } else if (f.k === 'ring') {
          pring(b, x, gy - 6, 8 + p * 150, 4 + p * 26, f.col);
        } else if (f.k === 'letter') {
          // 映画みたいな 黒い 帯（ボス 登場）
          const q = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1, hh = Math.round(this.Hv * 0.13 * q);
          b.fillStyle = '#000000'; b.fillRect(0, 0, this.Wv, hh); b.fillRect(0, this.Hv - hh, this.Wv, hh);
          b.globalAlpha = 0.35 * q; b.fillRect(0, hh, this.Wv, this.Hv - hh * 2); b.globalAlpha = 1;
        } else if (f.k === 'bhole') {
          // ブラックホール：まわりの 光の つぶが うずを まいて すいこまれる
          const R = Math.round(6 + Math.min(1, p * 5) * 22 * (p > 0.92 ? Math.max(0, (1 - p) / 0.08) : 1)), cy = gy - 34;
          pcircle(b, x, cy, R + 4, '#3c0c6c'); pcircle(b, x, cy, R + 2, '#9878f8'); pcircle(b, x, cy, R, '#000000');
          for (let i = 0; i < 40; i++) {
            const q = ((i * 0.137 + this.t * 0.9) % 1), a = i * 2.39 + q * 7;
            const rr = R + 4 + (1 - q) * 90;
            b.fillStyle = i % 4 === 0 ? '#fcfcfc' : i % 2 ? '#9878f8' : '#f8b8f8';
            b.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr * 0.55), q > 0.7 ? 1 : 2, 1);
          }
        } else if (f.k === 'rock') {
          // バカパンの岩：放物線でとんでいく
          const fromX = this.sxv(this.vx(f.from));
          const cx = lerp(fromX, x, p), cy = lerp(gy - 60, gy - 10, p) - Math.sin(p * Math.PI) * 70;
          const rr = f.r || 6;
          pcircle(b, cx + 1, cy + 1, rr + 1, '#000000');
          pcircle(b, cx, cy, rr, '#7c7c7c');
          pcircle(b, cx - rr / 3, cy - rr / 3, rr * 0.4, '#bcbcbc');
          b.fillStyle = '#503000'; b.fillRect(Math.round(cx + 1), Math.round(cy + 2), 2, 1); b.fillRect(Math.round(cx - 3), Math.round(cy + 1), 1, 2);
        } else if (f.k === 'shake') {
          this.baseShake[f.side] = Math.max(this.baseShake[f.side], 0.05);
        } else if (f.k === 'sweep') {
          // 大津波・ラジの大群：自分の城から相手の城へ画面をよこぎる
          const fromX = this.sxv(this.vx(C.BASE_X[f.from])), toX = this.sxv(this.vx(C.BASE_X[1 - f.from]));
          const fx1 = lerp(fromX, toX, p);
          if (f.flock) {
            for (let i = 0; i < 14; i++) {
              const bx = fx1 - (fromX < toX ? 1 : -1) * ((i * 37) % 90), by = gy - 20 - ((i * 23) % 40) + Math.sin(this.t * 12 + i) * 2;
              const rx = Math.round(bx), ry = Math.round(by), fw = ((this.t * 14 + i) | 0) % 2;
              b.fillStyle = '#000'; b.fillRect(rx - 1, ry - 1, 8, 5);
              b.fillStyle = i % 3 ? f.col : '#fcfcfc'; b.fillRect(rx, ry, 6, 3);
              b.fillStyle = i % 2 ? '#3cbcfc' : '#b8f818'; b.fillRect(rx + 2, fw ? ry - 3 : ry + 2, 2, 3);
              b.fillStyle = F.y; b.fillRect(fromX < toX ? rx + 6 : rx - 2, ry + 1, 2, 1);
              b.fillStyle = '#000'; b.fillRect(fromX < toX ? rx + 4 : rx + 1, ry, 1, 1);
            }
          } else {
            const w = 70, dirn = fromX < toX ? 1 : -1;
            for (let i = 0; i < w; i++) {
              const xx = Math.round(fx1 - dirn * i);
              const crest = i < 12 ? Math.sin(i / 12 * Math.PI / 2) : 1;
              const hh = Math.round(crest * (1 - Math.max(0, i - 12) / (w - 12)) * 46 + Math.sin(this.t * 10 + i * 0.5) * 2);
              if (hh <= 0) continue;
              b.fillStyle = '#0058f8'; b.fillRect(xx, gy + 3 - hh, 1, hh);
              b.fillStyle = '#0078f8'; b.fillRect(xx, gy + 3 - hh, 1, Math.max(1, hh >> 1));
              b.fillStyle = i < 4 || (i + (this.t * 20 | 0)) % 9 < 2 ? '#fcfcfc' : '#a4e4fc'; b.fillRect(xx, gy + 3 - hh, 1, 2);
            }
          }
        } else if (f.k === 'cannon') {
          // だいず砲：城から 地面ぞいに 光の弾が はしる
          const d = f.from === 0 ? -1 : 1;
          const sx0 = f.x0 != null ? f.x0 : C.BASE_X[f.from] + d * 60;
          const x0 = this.sxv(this.vx(sx0));
          const x1 = this.sxv(this.vx(sx0 + d * f.range * Math.min(1, p * 1.6)));
          const lo = Math.min(x0, x1), w = Math.abs(x1 - x0);
          const fade = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
          const hh = Math.max(1, Math.round(12 * fade));
          b.fillStyle = (this.t * 30 | 0) % 2 ? F.y : F.O;
          b.fillRect(Math.round(lo), gy - 10 - (hh >> 1), Math.round(w), hh);
          b.fillStyle = '#fcfcfc';
          b.fillRect(Math.round(lo), gy - 10 - (hh >> 2), Math.round(w), Math.max(1, hh >> 1));
          if (p < 0.65) pcircle(b, x1, gy - 10, 9 + (this.t * 30 | 0) % 2 * 2, '#fcfcfc');
        } else if (f.k === 'lock') {
          // 着弾地点の 印
          if (Math.floor(this.t * 8) % 2) {
            b.fillStyle = '#f83800';
            b.fillRect(Math.round(x) - 6, gy + 1, 12, 1); b.fillRect(Math.round(x), gy - 3, 1, 6);
          }
        } else if (f.k === 'missile' && f.coin) {
          // 投げ銭：くるくる まわる 大豆
          const my = lerp(-10, gy - 6, p * p);
          const ic = NV.icon('bean');
          b.drawImage(ic.cv, Math.round(x) - (ic.w >> 1), Math.round(my) - ic.h);
          b.fillStyle = '#fce0a8'; if ((this.t * 14 | 0) % 2) b.fillRect(Math.round(x) + 3, Math.round(my) - ic.h - 2, 1, 1);
        } else if (f.k === 'missile') {
          const my = lerp(-10, gy - 6, p * p);
          b.fillStyle = '#000'; b.fillRect(Math.round(x) - 2, Math.round(my) - 7, 5, 9);
          b.fillStyle = '#d800cc'; b.fillRect(Math.round(x) - 1, Math.round(my) - 6, 3, 6);
          b.fillStyle = '#fcfcfc'; b.fillRect(Math.round(x) - 1, Math.round(my), 3, 1);
          b.fillStyle = (this.t * 30 | 0) % 2 ? F.y : F.O; b.fillRect(Math.round(x) - 1, Math.round(my) - 9, 3, 2);
        } else if (f.k === 'tracer') {
          // 暗殺のシャークの 一撃：細い光の線
          const x1 = this.sxv(this.vx(f.x1));
          b.fillStyle = p < 0.5 ? '#fcfcfc' : '#f83800';
          const lo = Math.min(x, x1), w = Math.abs(x1 - x);
          b.fillRect(Math.round(lo), gy - 12, Math.round(w), 1);
          if (p < 0.4) pcircle(b, x1, gy - 12, 4, '#fcfcfc');
        } else if (f.k === 'tint') {
          b.globalAlpha = 0.22 * (1 - p * 0.6);
          b.fillStyle = f.col; b.fillRect(0, 0, this.Wv, this.Hv);
          b.globalAlpha = 1;
        } else if (f.k === 'boom') {
          const r = (f.big ? 8 : 4) + p * (f.big ? 40 : 24);
          pcircle(b, x, gy - 8, r, p < 0.3 ? F.w : p < 0.6 ? F.y : F.O);
          if (p > 0.3) pcircle(b, x, gy - 8, r * 0.55, F.r);
        } else if (f.k === 'coin') {
          const tx = this.moneyPos ? this.moneyPos.x / this.k : this.Wv - 50, ty = this.moneyPos ? this.moneyPos.y / this.k : 10;
          const e = p * p;
          const cx = lerp(x, tx, e), cy = lerp(gy - 14, ty, e) - Math.sin(p * Math.PI) * 24;
          const ic = NV.icon('bean'); b.drawImage(ic.cv, Math.round(cx - 3), Math.round(cy - 3));
        }
      }
      this.fx = keep;
    }

    drawMinimap(vm) {
      const b = this.b, r = this.minimapRect();
      const L = C.FIELD * PX;
      b.fillStyle = '#000'; b.fillRect(r.vx - 2, r.vy - 1, r.vw + 4, 9);
      b.fillStyle = '#0000bc'; b.fillRect(r.vx - 1, r.vy, r.vw + 2, 7);
      const mx = v => Math.round(r.vx + v / L * r.vw);
      const half = this.Wv / 2;
      b.fillStyle = '#3cbcfc';
      const x0 = mx(clamp(this.cam - half, 0, L)), x1 = mx(clamp(this.cam + half, 0, L));
      b.fillRect(x0, r.vy, 1, 7); b.fillRect(x1, r.vy, 1, 7); b.fillRect(x0, r.vy, x1 - x0, 1); b.fillRect(x0, r.vy + 6, x1 - x0, 1);
      for (const u of vm.u) {
        if (u[5] === 4 || (u[6] & (1 << 17)) || u[3] < 0 || u[3] > C.FIELD) continue;
        b.fillStyle = u[2] === this.me ? '#a4e4fc' : '#f87858';
        b.fillRect(mx(this.vx(u[3])), r.vy + 3 + (zOf(u[0]) > 0 ? 1 : 0) - (u[2] === this.me ? 1 : 0), 1, 1);
      }
      b.fillStyle = NV.TEAM_COL[1]; b.fillRect(r.vx - 1, r.vy + 1, 2, 5);
      b.fillStyle = NV.TEAM_COL[0]; b.fillRect(r.vx + r.vw - 1, r.vy + 1, 2, 5);
    }

    // タップした場所のキャラ（なければ null）
    pick(x, y, sn) {
      const vx = x / this.k, vy = y / this.k;
      let best = null, bd = 1e9;
      for (const u of sn.u) {
        if (u[5] === 4) continue;
        const def = NV.UNITS[u[1]];
        const sx = this.sxv(this.vx(u[3]));
        const sp = NV.sprite(def, NV.TEAM_COL[0], 'w0');
        const feet = this.groundV + zOf(u[0]) - (def.look && def.look.fly ? FLY : 0);
        const top = feet - sp.bodyH - (def.look && def.look.shape === 'ghost' ? 4 : 0);
        const half = Math.max(7, sp.bodyW / 2) + 3;
        if (vx < sx - half || vx > sx + half || vy < top - 8 || vy > feet + 5) continue;
        const d = Math.abs(vx - sx) + Math.abs(vy - (top + feet) / 2) * 0.5;
        if (d < bd) { bd = d; best = u[0]; }
      }
      return best;
    }

    // ----------------------------------------------- 文字（拡大後の画面）
    text(t, x, y, col, size, align = 'center') {
      const c = this.c, k = this.k;
      c.font = `${size}px ${FONT}`;
      c.textAlign = align; c.textBaseline = 'alphabetic';
      const o = Math.max(1, Math.round(size / 16));
      c.fillStyle = '#000';
      for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [o, o]]) c.fillText(t, x + dx, y + dy);
      c.fillStyle = col; c.fillText(t, x, y);
      void k;
    }

    drawText(vm, dt) {
      const k = this.k, c = this.c;
      const fs = Math.max(12, 8 * k);
      // 城のHP
      for (let s = 0; s < 2; s++) {
        const x = this.sxv(this.vx(C.BASE_X[s]));
        if (x < -30 || x > this.Wv + 30 || this.hideBase === s) continue;
        const hp = vm ? vm.b[s] : C.BASE_HP;
        this.text(`${Math.max(0, Math.round(hp))}/${vm && vm.bm ? vm.bm[s] : C.BASE_HP}`, x * k, (this._baseTop - 3) * k, '#fcfcfc', fs);
        const cs = vm && vm.cs ? NV.CASTLES[vm.cs[s]] : null;
        if (cs) this.text(cs.name, x * k, (this._baseTop - 11) * k, s === this.me ? '#a4e4fc' : '#f8b8b0', Math.max(11, Math.round(6 * k)));
      }
      // おぶちキンの 額縁：たて長の 金の わくに 白い 紙、黒い 字で たて書き（顔の よこに かかげる）
      if (this._eras && this._eras.length) {
        const es = Math.max(10, Math.round(5.2 * k));
        c.font = `${es}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const e of this._eras) {
          const w = ['平静', '伐殺', '鬼大豆'][e.era - 1].split('');
          const pw = es * 1.5, ph = es * (w.length * 1.08 + 0.7);
          // 頭の 上に。かかげて 2.5秒は くっきり、そのあとは うすく（うしろが 見える）
          const bx = e.sx * k, by = (e.topY - 4) * k - ph / 2;
          const fw = Math.max(2, Math.round(k * 1.2));
          c.globalAlpha = e.age < 2.5 ? 1 : e.age < 3 ? 1 - (e.age - 2.5) * 1.3 : 0.35;
          c.fillStyle = '#000'; c.fillRect(bx - pw / 2 - fw - 1, by - ph / 2 - fw - 1, pw + fw * 2 + 2, ph + fw * 2 + 2);
          c.fillStyle = e.era === 3 ? '#f8b800' : '#ac7c00'; c.fillRect(bx - pw / 2 - fw, by - ph / 2 - fw, pw + fw * 2, ph + fw * 2);
          c.fillStyle = '#fcfcfc'; c.fillRect(bx - pw / 2, by - ph / 2, pw, ph);
          c.fillStyle = e.era === 2 ? '#a81000' : '#000';
          w.forEach((ch, i) => c.fillText(ch, bx, by - ph / 2 + es * (0.85 + i * 1.08)));
          c.globalAlpha = 1;
        }
        c.textBaseline = 'alphabetic';
      }
      // なまえ
      if (this.showNames && this._labs) {
        const ns = Math.max(11, Math.round(6 * k));
        const c2 = this.c;
        c2.font = `${ns}px ${FONT}`;
        const rows = [[], [], []];
        const shown = [];
        for (const l of this._labs.sort((p, q) => p.sx - q.sx)) {
          const w = c2.measureText(l.name).width / k + 3;
          const x0 = l.sx - w / 2, x1 = l.sx + w / 2;
          if (shown.some(o => o.name === l.name && o.mine === l.mine && Math.abs(o.sx - l.sx) < w * 0.8)) continue;
          shown.push(l);
          // 重ならない段をさがす（3段まで。入らなければ省略）
          const r = rows.findIndex(row => !row.some(o => x0 < o[1] && x1 > o[0]));
          if (r < 0) continue;
          rows[r].push([x0, x1]);
          // 段をそろえて重ならないように（地面からの高さで決める）
          const base = Math.min(l.topY - 8, this.groundV - 30);
          this.text(l.name, l.sx * k, (base - r * 9) * k, l.mine ? '#a4e4fc' : '#f8b8b0', ns);
        }
      }
      // ポップ
      const keep = [];
      for (const q of this.pop) {
        q.t += dt; if (q.t >= q.life) continue; keep.push(q);
        const p = q.t / q.life;
        if (p > 0.7 && Math.floor(this.t * 16) % 2) continue;
        const x = this.sxv(this.vx(q.x)) * k;
        const rise = q.gold ? Math.min(1, p * 4) * 10 + p * 6 : q.say ? p * 6 : p * 14;
        const y = (this.groundV - q.y - rise) * k;
        const size = q.gold ? Math.round(fs * 1.5) : q.big ? Math.round(fs * (1.6 + Math.max(0, 0.25 - p) * 2)) : fs;
        if (q.gold) {
          const ic = NV.icon('bean');
          c.font = `${size}px ${FONT}`;
          const w = c.measureText(q.text).width;
          c.imageSmoothingEnabled = false;
          const ik = Math.max(2, Math.round(size / 8));
          c.drawImage(ic.cv, x - w / 2 - ic.w * ik - 2, y - size * 0.7, ic.w * ik, ic.h * ik);
          this.text(q.text, x + 2, y, q.col, size);
        } else if (q.say) {
          // セリフ：ふきだし（白い わくに 黒い 字。しっぽは キャラの ほうへ）。アナウンスや お知らせの 字と 見分けられる ように
          const sz = Math.round(fs * 0.95);
          c.font = `${sz}px ${FONT}`;
          const tw = c.measureText(q.text).width, pad = Math.round(sz * 0.35), bw = Math.round(tw + pad * 2), bh = Math.round(sz + pad * 1.3);
          const bx = Math.round(Math.max(4, Math.min(this.W - bw - 4, x - bw / 2))), by = Math.round(y - sz - pad);
          const lw = Math.max(2, Math.round(k * 0.7)), ts = Math.max(2, Math.round(k * 0.8));
          const tx = Math.round(Math.max(bx + ts * 4, Math.min(bx + bw - ts * 4, x)));
          c.fillStyle = '#000';
          c.fillRect(bx - lw, by - lw, bw + lw * 2, bh + lw * 2);
          for (let i = 0; i < 3; i++) c.fillRect(tx - (3 - i) * ts - lw, by + bh + i * ts, (3 - i) * ts * 2 + lw * 2, ts + lw);
          c.fillStyle = q.col;
          c.fillRect(bx, by, bw, bh);
          for (let i = 0; i < 3; i++) c.fillRect(tx - (3 - i) * ts + (i ? 0 : 0), by + bh - 1 + i * ts, (3 - i) * ts * 2, ts);
          c.fillStyle = '#000'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
          c.fillText(q.text, bx + bw / 2, by + pad * 0.55 + sz * 0.88);
        } else {
          // 画面の はしで 切れないように
          c.font = `${size}px ${FONT}`;
          const hw = c.measureText(q.text).width / 2 + 6;
          this.text(q.text, Math.max(hw, Math.min(this.W - hw, x)), y, q.col, size);
        }
      }
      this.pop = keep;
      // カウントダウン（のこり 10びょう）
      if (this.cdn && this.t - this.cdn.t < 0.95 && !this.ended) {
        const p = (this.t - this.cdn.t) / 0.95, sz = Math.round(fs * (7.5 - p * 2));
        c.globalAlpha = p < 0.7 ? 0.9 : 0.9 * (1 - (p - 0.7) / 0.3);
        this.text(String(this.cdn.n), this.W / 2, this.H * 0.56, this.cdn.n <= 3 ? '#f87858' : '#fcfcfc', sz);
        c.globalAlpha = 1;
      }
      // 城のひっさつ技 カットイン
      let ci = 0;
      for (const f of this.fx) {
        if (f.k !== 'cutin') continue;
        const row = ci++;
        const p = f.t / f.life;
        const big = Math.round(fs * 1.6);
        c.font = `${big}px ${FONT}`;
        const w = Math.max(c.measureText(f.text).width, fs * 8) + big * 1.6, h = big * 2.6;
        const slide = p < 0.12 ? (1 - p / 0.12) : p > 0.88 ? -(p - 0.88) / 0.12 : 0;
        const x = this.W / 2 + slide * this.W * (f.mine ? -1 : 1), y = (this.topV + 34) * k + row * (h + k * 4);
        NV.ffBox(c, x - w / 2, y - h / 2, w, h, k);
        c.fillStyle = f.col; c.fillRect(x - w / 2 + k * 3, y - h / 2 + k * 3, Math.max(2, k * 2), h - k * 6);
        this.text(f.sub, x, y - big * 0.35, f.mine ? '#a4e4fc' : '#f8b8b0', Math.round(fs * 0.9));
        this.text(f.text, x, y + big * 0.75, '#fcfcfc', big);
      }
      // Nかいヒット ウィンドウ
      for (const f of this.fx) {
        if (f.k !== 'mhwin') continue;
        const x = this.sxv(this.vx(f.x)) * k;
        const y = (this.groundV - 48) * k;
        const t = `${f.n}かいヒット`;
        c.font = `${fs}px ${FONT}`;
        const w = c.measureText(t).width + fs * 1.2, h = fs * 1.7;
        NV.ffBox(c, x - w / 2, y - h / 2, w, h, k);
        this.text(t, x, y + fs * 0.35, '#fcfcfc', fs);
      }
    }
  }

  // FF3風の青いウィンドウ（キャンバス版）
  NV.ffBox = function (c, x, y, w, h, k) {
    const u = Math.max(1, Math.round(k / 1.5));
    c.fillStyle = '#000'; c.fillRect(x - u, y - u, w + u * 2, h + u * 2);
    c.fillStyle = '#fcfcfc'; c.fillRect(x, y, w, h);
    c.fillStyle = '#000'; c.fillRect(x + u, y + u, w - u * 2, h - u * 2);
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#2038ec'); g.addColorStop(1, '#0000a8');
    c.fillStyle = g; c.fillRect(x + u * 2, y + u * 2, w - u * 4, h - u * 4);
  };

  NV.Renderer = Renderer;
})(window);
