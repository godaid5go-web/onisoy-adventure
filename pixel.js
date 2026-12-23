/* =========================================================================
 *  ファミコン風ドット絵スプライト（仮グラフィック）
 *  図形を点で塗って黒フチをつける方式なので、キャラを増やしても look を書くだけで絵が出る。
 *  色は NES（ファミコン）のパレットに寄せる。すべて「左向き」。
 * ========================================================================= */
(function (G) {
  const NV = G.NV;

  // ファミコンのパレット（2C02 近似）
  const NES = ['#7c7c7c', '#0000fc', '#0000bc', '#4428bc', '#940084', '#a80020', '#a81000', '#881400', '#503000', '#007800', '#006800', '#005800', '#004058',
    '#bcbcbc', '#0078f8', '#0058f8', '#6844fc', '#d800cc', '#e40058', '#f83800', '#e45c10', '#ac7c00', '#00b800', '#00a800', '#00a844', '#008888',
    '#f8f8f8', '#3cbcfc', '#6888fc', '#9878f8', '#f878f8', '#f85898', '#f87858', '#fca044', '#f8b800', '#b8f818', '#58d854', '#58f898', '#00e8d8', '#787878',
    '#fcfcfc', '#a4e4fc', '#b8b8f8', '#d8b8f8', '#f8b8f8', '#f8a4c0', '#f0d0b0', '#fce0a8', '#f8d878', '#d8f878', '#b8f8b8', '#b8f8d8', '#00fcfc', '#d8d8d8', '#000000'];
  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const NESRGB = NES.map(hex);
  function snap(h) {
    const [r, g, b] = hex(h);
    let best = NES[0], bd = 1e9;
    NESRGB.forEach((c, i) => { const d = (c[0] - r) ** 2 * 0.3 + (c[1] - g) ** 2 * 0.59 + (c[2] - b) ** 2 * 0.11; if (d < bd) { bd = d; best = NES[i]; } });
    return best;
  }
  function lighten(h, k) { const [r, g, b] = hex(h); return '#' + [r, g, b].map(v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join(''); }

  const FIXED = {
    k: '#000000', w: '#fcfcfc', g: '#bcbcbc', d: '#7c7c7c', b: '#ac7c00', B: '#503000',
    y: '#f8b800', Y: '#fce0a8', r: '#f83800', R: '#a81000', o: '#fca044', O: '#e45c10',
    l: '#00b800', L: '#005800', c: '#a4e4fc', C: '#3cbcfc', u: '#0078f8', U: '#0000bc',
    p: '#f8b8f8', P: '#f878f8', v: '#d8b8f8', V: '#6844fc', s: '#f0d0b0', G: '#b8f818',
  };
  NV.NES = FIXED;
  NV.TEAM_COL = ['#0078f8', '#f83800'];

  // ------------------------------------------------------------ グリッド
  class Grid {
    constructor(w, h) { this.w = w; this.h = h; this.a = new Array(w * h).fill('.'); }
    get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '.' : this.a[y * this.w + x]; }
    set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = c; }
    ell(cx, cy, rx, ry, c, shade = true) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        let col = c;
        if (shade && c === '1') {
          if (dx * 0.5 + dy * 0.85 > 0.48) col = '2';
          else if (dx < -0.05 && dy < -0.3 && dx + dy < -0.75 && d < 0.8) col = '3';
        }
        this.set(x, y, col);
      }
      return this;
    }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      return this;
    }
    // 体の部分だけ色を置き換える（バンドなど）
    rowIn(y, c, x0 = 0, x1 = this.w) { for (let x = x0; x < x1; x++) { const v = this.get(x, y); if (v !== '.' && v !== 'k') this.set(x, y, c); } return this; }
    outline(c = 'k') {
      const add = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== '.') continue;
        const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)];
        if (n.some(v => v !== '.' && v !== c)) add.push([x, y]);
      }
      for (const [x, y] of add) this.set(x, y, c);
      return this;
    }
    blit(src, ox, oy) { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.a[y * src.w + x]; if (v !== '.') this.set(ox + x, oy + y, v); } return this; }
    static from(rows) { const g = new Grid(rows[0].length, rows.length); rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.' && ch !== ' ') g.set(x, y, ch); })); return g; }
    rotL() { const g = new Grid(this.h, this.w); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) g.set(y, this.w - 1 - x, this.get(x, y)); return g; }
  }
  NV.Grid = Grid;

  // ------------------------------------------------------------ 小物（道具）
  const P = rows => Grid.from(rows);
  const PROPS = {
    axe: { g: P(['......', '.ggg..', '.gggb.', '..g.b.', '....b.', '....b.', '....b.', '....b.', '....b.', '......']), grip: [4, 7], swing: true },
    hammer: { g: P(['.......', '.ddddd.', '.ddddd.', '...b...', '...b...', '...b...', '...b...', '...b...', '.......']), grip: [3, 6], swing: true },
    sword: { g: P(['.....', '..w..', '..w..', '..w..', '..w..', '..w..', '.yyy.', '..b..', '.....']), grip: [2, 7], swing: true },
    staff: { g: P(['.....', '.vv..', '.vv..', '..b..', '..b..', '..b..', '..b..', '..b..', '..b..', '.....']), grip: [2, 7], swing: true },
    ice: { g: P(['.....', '..c..', '.cwc.', '..c..', '..b..', '..b..', '..b..', '..b..', '.....']), grip: [2, 6], swing: true },
    flag: { g: P(['........', '.tttttb.', '.ttwttb.', '.tttttb.', '......b.', '......b.', '......b.', '......b.', '......b.', '........']), grip: [6, 7], swing: false },
    shield: { g: P(['.......', '..ggg..', '.ggtgg.', '.gtttg.', '.ggtgg.', '..ggg..', '.......']), grip: [3, 3], swing: false },
    stone: { g: P(['.......', '.ddddd.', '.dgddd.', '.ddddd.', '.dddgd.', '.ddddd.', '.......']), grip: [3, 3], swing: false },
    drum: { g: P(['.......', '.Yrrrr.', '.Yrwrr.', '.Yrrrr.', '.......']), grip: [3, 2], swing: false },
    bag: { g: P(['......', '..b...', '.yyyy.', '.yyyy.', '.yyyy.', '......']), grip: [2, 2], at: 'back' },
    tea: { g: P(['........', '..c..c..', '...c..c.', '..c..c..', '.wwwwww.', '.wllllw.', '.wwwwww.', '..wwww..', '........']), grip: [6, 5] },
    phone: { g: P(['.....', '.kkk.', '.kCk.', '.kCk.', '.kck.', '.kkk.', '.....']), grip: [3, 2] },
    hammer: { g: P(['........', '.dggggd.', '.gggggg.', '...bb...', '...b....', '...b....', '...b....', '...b....', '........']), grip: [3, 6], swing: true },
    shovel: { g: P(['.....', '.yyy.', '..b..', '..b..', '..b..', '..b..', '.ggg.', '.ggg.', '..g..', '.....']), grip: [2, 3], swing: true },
    coffin: { g: P(['.......', '..bbb..', '.bbybb.', '.byyyb.', 'bbbybbb', 'bbbybbb', 'bbbbbbb', '.bbbbb.', '.bbbbb.', '.bbbbb.', '..bbb..', '.......']), grip: [1, 6], at: 'back' },
    clock: { g: P(['.......', '..www..', '.wwkww.', '.wwkkw.', '.wwwww.', '..www..', '.......']), grip: [3, 3], swing: false },
    basket: { g: P(['.......', '.y.y.y.', '.bbbbb.', '.bbbbb.', '..bbb..', '.......']), grip: [3, 3], swing: false },
    coin: { g: P(['......', '..yy..', '.yyYy.', '.yyyy.', '..yy..', '......']), grip: [3, 5], at: 'head' },
    mirror: { g: P(['......', '.ggg..', 'gcccg.', 'gcwcg.', 'gcccg.', '.ggg..', '..b...', '..b...']), grip: [2, 7], swing: false },
    scope: { g: P(['...........', '.dd........', 'dcgdddddd..', 'dggggggggb.', 'dcgdddddd..', '.dd........', '...........']), grip: [9, 3], swing: false },
    metro: { g: P(['....y....', '...bkb...', '...bkb...', '..bbkbb..', '..bbkbb..', '.bbbybbb.', 'bbbbbbbbb', '.........']), grip: [4, 7], swing: false },
    rifle: { g: P(['.............', '........kk...', 'kkkkkkkkkkkb.', '......kk.bbb.', '...........b']), grip: [10, 3], swing: false },
    cannonL: { g: P(['...............', '.kkkkkkkkkkk...', 'kddddddddddkk..', 'kgwgggggggddk..', 'kddddddddddkk..', '.kkkkkkkkkkk...', '.......kk......', '......kddk.....', '.....kddddk....']), grip: [8, 4], at: 'head' },
    spear: { g: P(['..w..', '.wgw.', '.wgw.', '..g..', '..d..', '..b..', '..b..', '..b..', '..b..', '..b..', '..b..', '..b..', '..b..', '..b..']), grip: [2, 10], swing: true },
    goen: { g: P(['.......', '..yyy..', '.yY.yy.', '.y...y.', '.yy.yy.', '..yyy..', '.......']), grip: [3, 1], at: 'hand', swing: false },
    crown: { g: P(['.......', '.y.y.y.', '.yyyyy.', '.yrrry.', '.......']), grip: [3, 4], at: 'head' },
    crownL: { g: P(['...........', '.y...y...y.', '.yy..y..yy.', '.yyyyyyyyy.', '.yryyuyyry.', '.yyyyyyyyy.', '...........']), grip: [5, 6], at: 'head' },
    leaf: { g: P(['......', '...l..', '..ll..', '.lll..', '.ll...', '..b...', '......']), grip: [2, 5], swing: false },
    fuse: { g: P(['.....', '..o..', '..b..', '.b...', '.....']), grip: [1, 3], at: 'head' },
    cross: { g: P(['.....', '..y..', '.yyy.', '..y..', '..y..', '..y..', '..b..', '..b..', '.....']), grip: [2, 6], swing: true },
    glove: { g: P(['.......', '.rrr...', 'rrrrr..', 'rrrrrw.', 'rrrrr..', '.rrr...', '.......']), grip: [5, 3], swing: true },
    brief: { g: P(['.......', '..BB...', '.bbbbb.', '.bbybb.', '.bbbbb.', '.......']), grip: [3, 1], swing: false },
    ribbon: { g: P(['.......', '.pp.pp.', '.ppPpp.', '.pp.pp.', '.......']), grip: [3, 3], at: 'head' },
    flame: { g: P(['........', '...y....', '..yo..y.', '..oro.o.', '.orrroo.', '.orRro..', '........']), grip: [4, 6], at: 'head' },
    lid: { g: P(['.........', '....d....', '...ddd...', '.ggggggg.', 'gwgggggdg', 'ggggggggg', '.gggggdg.', '..ddddd..', '.........']), grip: [4, 4], swing: false },
    brainpc: { g: P(['...k......', '...k.ddd..', '.dddddddd.', '.dkkkkkkd.', '.dkGkGGkd.', '.dkkGkkkd.', '.dkkkkkkd.', '.dddddddd.', '..k....k..']), grip: [5, 8], at: 'head' },
    club: { g: P(['......', '.d..d.', 'dgggd.', '.gwg..', 'dgggd.', '.ggg..', '..b...', '..b...', '..b...', '..b...', '......']), grip: [2, 8], swing: true },
    bash: { g: P(['.........', '...gwg...', '..gdddg..', '.gdgggdg.', 'wdgwwwgdw', '.gdgggdg.', '..gdddg..', '...gwg...', '.........']), grip: [4, 4], swing: false },
    fireball: { g: P(['.........', '....y....', '...yoy.y.', '..yorooy.', '.yorrRoy.', '.yorRRro.', '..oRRro..', '...ooo...']), grip: [4, 6], at: 'hand' },
  };
  for (const k in PROPS) {
    const p = PROPS[k];
    p.g.outline();
    if (p.swing) { p.s = p.g.rotL(); p.sgrip = [p.grip[1], p.g.w - 1 - p.grip[0]]; }
  }

  // ------------------------------------------------------------ 体の形
  // 返り値: { g: Grid, hand:[x,y], head:[x,y], back:[x,y] }
  // f: 'w0' | 'w1' | 'wind' | 'hit'
  const SHAPES = {
    bean(f, L) {
      const g = new Grid(16, 17);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 8 + lean;
      g.ell(cx, 7.5, 6.4, 5.6, '1');
      g.rowIn(4, 't'); g.set(cx + 6, 4, 't'); g.set(cx + 7, 5, 't');
      if (L && L.horns) { for (const [x, y] of [[-4, 0], [-4, 1], [-3, 1], [2, 0], [2, 1], [1, 1]]) g.set(cx + x, y, 'Y'); }
      g.outline();
      if (L && L.horns) { g.line(cx - 5, 5, cx - 3, 6, 'k'); g.line(cx, 6, cx + 1, 5, 'k'); }
      g.set(cx - 4, 7, 'k'); g.set(cx - 4, 8, 'k'); g.set(cx - 1, 7, 'k'); g.set(cx - 1, 8, 'k');
      g.set(cx - 3, 10, 'k'); g.set(cx - 2, 10, 'k');
      legs(g, cx, 14, f, 3);
      return { g, hand: [cx - 6, 9], head: [cx, 1], back: [cx + 6, 7], eyes: [[cx - 4, 7], [cx - 1, 7]] };
    },
    regentBean(f) {
      // きしだん：リーゼントが はえた 豆（つやつやの かみが 前に ぐいっと）
      const g = new Grid(19, 20);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 10 + lean, oy = 3;
      g.ell(cx, oy + 7.5, 6.4, 5.6, '1');
      g.rowIn(oy + 10, 't');
      g.ell(cx + 1, oy + 2.8, 6, 2.8, '4', false);
      g.ell(cx - 3.5, oy + 0.6, 5.4, 2.2, '4', false);
      g.ell(cx - 8, oy + 0.8, 1.6, 1.7, '4', false);
      g.outline();
      for (let x = cx - 8; x <= cx - 2; x++) g.set(x, oy - 1 + (x < cx - 6 ? 1 : 0), 'd');
      // にらむ 目・への字の 口
      g.line(cx - 5, oy + 6, cx - 3, oy + 7, 'k'); g.set(cx - 4, oy + 8, 'k');
      g.line(cx - 2, oy + 7, cx, oy + 6, 'k'); g.set(cx - 1, oy + 8, 'k');
      g.rect(cx - 4, oy + 11, 3, 1, 'k'); g.set(cx - 5, oy + 12, 'k');
      legs(g, cx, oy + 13, f, 3);
      return { g, hand: [cx - 6, oy + 9], head: [cx, 0], back: [cx + 6, oy + 7], eyes: [[cx - 4, oy + 8], [cx - 1, oy + 8]] };
    },
    beanS(f) {
      const g = new Grid(12, 13);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 6 + lean;
      g.ell(cx, 5.5, 4.8, 4.4, '1');
      g.rowIn(3, 't'); g.set(cx + 5, 3, 't');
      g.outline();
      g.set(cx - 3, 5, 'k'); g.set(cx - 1, 5, 'k'); g.set(cx - 2, 7, 'k');
      legs(g, cx, 11, f, 2);
      return { g, hand: [cx - 4, 7], head: [cx, 0], back: [cx + 4, 5] };
    },
    wall(f) {
      const g = new Grid(20, 21);
      const lean = f === 'hit' ? -1 : 0;
      const cx = 10 + lean;
      g.ell(cx, 9.5, 8.4, 8, '1');
      g.rowIn(4, 't'); g.rowIn(5, 't');
      g.outline();
      for (const [x, y] of [[cx - 5, 8], [cx - 5, 9], [cx - 1, 8], [cx - 1, 9], [cx - 3, 12], [cx - 2, 12]]) g.set(x, y, 'k');
      legs(g, cx, 18, f, 4);
      return { g, hand: [cx - 8, 12], head: [cx, 1], back: [cx + 8, 9], eyes: [[cx - 5, 8], [cx - 1, 8]] };
    },
    oni(f) {
      const g = new Grid(16, 19);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 8 + lean;
      g.ell(cx, 9.5, 6.4, 5.6, '1');
      g.set(cx - 4, 2, 'Y'); g.set(cx - 4, 3, 'Y'); g.set(cx - 3, 3, 'Y');
      g.set(cx + 3, 2, 'Y'); g.set(cx + 3, 3, 'Y'); g.set(cx + 2, 3, 'Y');
      g.rowIn(6, 't');
      g.outline();
      g.set(cx - 4, 9, 'k'); g.set(cx - 4, 10, 'k'); g.set(cx - 1, 9, 'k'); g.set(cx - 1, 10, 'k');
      g.set(cx - 3, 12, 'k'); g.set(cx - 2, 12, 'k'); g.set(cx - 3, 13, 'w');
      legs(g, cx, 16, f, 3);
      return { g, hand: [cx - 6, 11], head: [cx, 3], back: [cx + 6, 9], eyes: [[cx - 4, 9], [cx - 1, 9]] };
    },
    tall(f) {
      const g = new Grid(16, 34);
      const a = f === 'w0' ? 2 : f === 'w1' ? -2 : 0;
      const lean = f === 'hit' ? -1 : 0;
      g.line(6 + lean, 10, 5 + a, 31, '2'); g.line(10 + lean, 10, 11 - a, 31, '2');
      g.ell(8 + lean, 6, 5.6, 5, '1');
      g.rowIn(3, 't');
      g.outline();
      g.set(5 + lean, 6, 'k'); g.set(8 + lean, 6, 'k'); g.set(6 + lean, 8, 'k');
      g.rect(3 + a, 32, 3, 1, 'k'); g.rect(10 - a, 32, 3, 1, 'k');
      return { g, hand: [3, 7], head: [8, 0], back: [13, 6] };
    },
    quad(f) {
      const g = new Grid(26, 17);
      const lean = f === 'hit' ? -1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      for (const [x, ph] of [[9, 1], [12, -1], [18, 1], [21, -1]]) g.line(x + lean, 9, x + lean + a * ph * 2, 15, '1');
      g.ell(15 + lean, 7, 8.6, 4.6, '1');
      g.ell(17 + lean, 6, 2.5, 1.8, '2', false); g.ell(12 + lean, 8, 1.6, 1.4, '2', false);
      g.ell(6 + lean, 5, 3.8, 3.4, '1');
      g.rect(2 + lean, 5, 3, 3, 'p');
      g.set(7 + lean, 1, 'Y'); g.set(8 + lean, 0, 'Y');
      g.rect(9 + lean, 3, 2, 6, 't');
      g.outline();
      g.set(5 + lean, 4, 'k');
      return { g, hand: [3, 6], head: [6, 1], back: [20, 4] };
    },
    unicorn(f) {
      const g = new Grid(30, 23);
      const lean = f === 'hit' ? -2 : f === 'wind' ? 1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      for (const [x, ph] of [[11, 1], [14, -1], [20, 1], [23, -1]]) g.line(x + lean, 16, x + lean + a * ph * 2, 21, '1');
      g.ell(17 + lean, 13, 8.6, 4.8, '1');
      g.line(8 + lean, 7, 11 + lean, 12, '1'); g.line(9 + lean, 7, 12 + lean, 12, '1'); g.line(10 + lean, 7, 13 + lean, 11, '1');
      g.ell(6 + lean, 7, 4, 3.2, '1');
      g.rect(1 + lean, 7, 3, 2, 'p');
      // ツノ
      g.line(6 + lean, 4, 3 + lean, 0, 'y');
      // たてがみ（にじ色）
      [['r', 10, 4], ['y', 11, 5], ['l', 12, 7], ['u', 13, 9], ['V', 14, 10]].forEach(([c, x, y]) => { g.set(x + lean, y, c); g.set(x + lean + 1, y, c); });
      // しっぽ
      [['r', 26, 10], ['y', 27, 11], ['l', 27, 12], ['u', 28, 13], ['V', 28, 14]].forEach(([c, x, y]) => { g.set(x + lean, y, c); g.set(x + lean + 1, y, c); });
      g.rect(10 + lean, 9, 2, 4, 't');
      g.outline();
      g.set(5 + lean, 6, 'k');
      return { g, hand: [2, 6], head: [6, 1], back: [22, 9] };
    },
    monkey(f, L) {
      const g = new Grid(38, 50);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      if (!(L && L.angry)) { g.line(29, 36, 34, 30, '2'); g.line(34, 30, 34, 23, '2'); g.line(34, 23, 32, 21, '2'); }
      g.ell(14 + a, 43, 4.2, 5, '1'); g.ell(23 - a, 43, 4.2, 5, '1');
      g.ell(19, 30, 11, 12.5, '1');
      g.ell(17, 33, 6, 7.5, 'Y', false);
      g.ell(24, 11, 2.8, 3.2, 's', false);
      g.ell(16, 12, 8.4, 7.6, '1');
      g.ell(14, 14, 5.8, 4.6, 's', false);
      g.rowIn(6, 't', 8, 25);
      if (f === 'wind') g.ell(8, 17, 3.6, 8.5, '1');
      else if (f === 'hit') g.ell(5, 31, 8.5, 3.6, '1');
      else g.ell(9, 30, 3.8, 10, '1');
      g.outline();
      g.rect(11, 12, 1, 2, 'k'); g.rect(15, 12, 1, 2, 'k');
      if (L && L.angry) {
        g.set(10, 10, 'k'); g.set(11, 11, 'k'); g.set(12, 11, 'k'); g.set(16, 10, 'k'); g.set(15, 11, 'k'); g.set(14, 11, 'k');
        g.rect(10, 17, 6, 1, 'w'); g.rect(10, 18, 6, 1, 'k'); g.set(10, 16, 'k'); g.set(15, 16, 'k');
      } else { g.rect(11, 17, 5, 1, 'k'); }
      g.set(12, 15, 'k'); g.set(14, 15, 'k');
      g.rect(10 + a, 48, 8, 1, 'k'); g.rect(19 - a, 48, 8, 1, 'k');
      return { g, hand: [6, 30], head: [16, 3], back: [29, 26] };
    },
    broco(f, L) { return brocoGen(f, 1, L); },
    brocoL(f, L) { return brocoGen(f, 1.35, L); },
    crabbox(f) {
      const g = new Grid(20, 17);
      const lean = f === 'hit' ? -1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      for (let i = 0; i < 3; i++) { g.line(6 + i * 3, 12, 5 + i * 3 + a * (i % 2 ? 1 : -1), 15, '2'); }
      g.rect(5 + lean, 4, 11, 9, '1'); g.set(5 + lean, 4, '.'); g.set(15 + lean, 4, '.');
      g.rect(6 + lean, 11, 9, 1, '2'); g.rect(14 + lean, 5, 1, 6, '2');
      const up = f === 'wind' ? -2 : f === 'hit' ? 1 : 0;
      g.ell(2.5 + lean, 7 + up, 2.6, 2.2, '1'); g.set(1 + lean, 7 + up, '.'); g.set(0 + lean, 7 + up, '.');
      g.line(4 + lean, 9, 3 + lean, 8 + up, '1');
      g.ell(17.5 + lean, 9, 1.8, 1.6, '1');
      g.line(8 + lean, 3, 8 + lean, 1, '2'); g.line(12 + lean, 3, 12 + lean, 1, '2');
      g.rowIn(6, 't', 5, 16);
      g.outline();
      g.set(8 + lean, 0, 'w'); g.set(12 + lean, 0, 'w');
      g.rect(9 + lean, 4, 3, 1, 'k');
      g.set(8 + lean, 8, 'k'); g.set(11 + lean, 8, 'k'); g.set(9 + lean, 10, 'k'); g.set(10 + lean, 10, 'k');
      return { g, hand: [2, 7], head: [10, 0], back: [16, 7] };
    },
    shark(f) { return sharkGen(f, 1); },
    sharkUp(f) {
      // シャシャシャシャーク：すこし 姿勢を おこした シャーク（35°）
      const g = new Grid(27, 27);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const th = 35 * Math.PI / 180, ux = -Math.cos(th), uy = -Math.sin(th), nx = uy, ny = -ux; // u：あたまの 向き ／ n：おなか側
      const cx = 13 + lean, cy = 12;
      const rot = (ox, oy, rx, ry, c) => {
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
          const dx = x + 0.5 - ox, dy = y + 0.5 - oy, p = dx * ux + dy * uy, q = dx * nx + dy * ny;
          if ((p / rx) ** 2 + (q / ry) ** 2 <= 1) g.set(x, y, c);
        }
      };
      // あし
      g.line(11, 16, 10 + a, 25, '2'); g.line(16, 18, 17 - a, 25, '2');
      // せびれ（せなか側）・しっぽ
      const fx = cx - nx * 4.2, fy = cy - ny * 4.2;
      for (let i = 0; i < 5; i++) g.line(Math.round(fx + i), Math.round(fy - 4 + i), Math.round(fx + i), Math.round(fy + 1), '1');
      const tx = cx - ux * 10, ty = cy - uy * 10;
      for (let i = 0; i < 4; i++) g.line(Math.round(tx + i), Math.round(ty - 3 - i * 0.5), Math.round(tx + i), Math.round(ty + 2 + i * 0.5), '1');
      rot(cx, cy, 10.5, 4.8, '1');
      rot(cx + nx * 2.4, cy + ny * 2.4, 7.5, 2.1, 'w');
      // えら（チームの 色）
      for (let t = -4; t <= 4; t++) { const bx = cx + ux * 3.2 + nx * t, by = cy + uy * 3.2 + ny * t; g.set(Math.round(bx), Math.round(by), 't'); g.set(Math.round(bx + 1), Math.round(by), 't'); }
      g.outline();
      // 目・口（は）
      const ex = Math.round(cx + ux * 6.6 - nx * 1.4), ey = Math.round(cy + uy * 6.6 - ny * 1.4);
      g.set(ex, ey, 'k');
      for (let t = 0; t < 5; t++) { const mx = Math.round(cx + ux * (6 + t * 0.8) + nx * 1.6), my = Math.round(cy + uy * (6 + t * 0.8) + ny * 1.6); g.set(mx, my, 'k'); if (t % 2 === 0) g.set(mx, my - 1, 'w'); }
      return { g, hand: [Math.round(cx + ux * 9), Math.round(cy + uy * 9) + 2], head: [ex, ey - 3], back: [Math.round(fx), Math.round(fy)] };
    },
    sharkman(f) {
      const g = new Grid(18, 23);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.line(7, 15, 6 + a, 21, '2'); g.line(10, 15, 11 - a, 21, '2');
      g.rect(6 + lean, 9, 6, 7, '1');
      g.rect(6 + lean, 13, 6, 1, 't');
      g.line(6 + lean, 10, 3 + lean + (f === 'hit' ? -2 : 0), 13 + (f === 'wind' ? -3 : 0), '1');
      g.ell(8 + lean, 5.5, 5.2, 3.6, '1');
      g.rect(2 + lean, 6, 4, 2, '1');
      g.rect(7 + lean, 0, 2, 3, 'r'); g.rect(9 + lean, 1, 2, 2, 'r'); g.rect(11 + lean, 2, 1, 2, 'r');
      g.outline();
      g.set(5 + lean, 4, 'k');
      g.rect(2 + lean, 7, 4, 1, 'k'); g.set(3 + lean, 6, 'w'); g.set(5 + lean, 6, 'w');
      g.rect(5 + a, 22, 3, 1, 'k'); g.rect(10 - a, 22, 3, 1, 'k');
      return { g, hand: [3, 12], head: [8, 0], back: [12, 10] };
    },
    owl(f, L) {
      const g = new Grid(20, 19);
      const big = (f === 'wind' || f === 'hit') && !(L && L.noPuff) ? 2 : 0;
      g.ell(10, 9, 6.5 + big, 6.5 + big, '1');
      g.ell(9, 11, 4 + big * 0.6, 3.6 + big * 0.6, '2', false);
      g.set(5 - big, 2 - big, '1'); g.set(6 - big, 3 - big, '1'); g.set(14 + big, 2 - big, '1'); g.set(13 + big, 3 - big, '1');
      g.rowIn(5, 't');
      g.outline();
      g.ell(7, 7.5, 1.8, 1.8, 'w', false); g.ell(11.5, 7.5, 1.8, 1.8, 'w', false);
      g.set(6, 7, 'k'); g.set(11, 7, 'k');
      g.set(9, 9, 'o'); g.set(9, 10, 'o');
      g.set(8, 16 + big, 'o'); g.set(11, 16 + big, 'o');
      return { g, hand: [4, 10], head: [10, 1], back: [16, 9] };
    },
    human(f, L) { return humanGen(f, L || {}, 1); },
    humanL(f, L) { return humanGen(f, L || {}, 1.45); },
    cyclist(f) {
      // クソデカ自転車の じいや（ふくみみサイクリングじいや）
      const g = new Grid(50, 47);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const lean = f === 'hit' ? -2 : f === 'wind' ? 1 : 0;
      const wheel = (cx, cy, rot) => {
        g.ell(cx, cy, 9.6, 9.6, 'k', false); g.ell(cx, cy, 7.4, 7.4, '.', false);
        for (let i = 0; i < 4; i++) {
          const ang = rot + i * Math.PI / 4;
          g.line(cx - Math.cos(ang) * 7, cy - Math.sin(ang) * 7, cx + Math.cos(ang) * 7, cy + Math.sin(ang) * 7, 'g');
        }
        g.rect(cx - 1, cy - 1, 2, 2, 'd');
      };
      const rot = f === 'w1' ? Math.PI / 8 : 0;
      wheel(11, 37, rot); wheel(38, 37, rot);
      // フレーム（チームの色）
      const fr = (x0, y0, x1, y1) => { g.line(x0, y0, x1, y1, 't'); g.line(x0, y0 + 1, x1, y1 + 1, 't'); };
      fr(38, 36, 31, 25); fr(31, 25, 26, 36); fr(16, 25, 26, 36); fr(16, 25, 31, 26); fr(16, 24, 11, 36); fr(26, 36, 38, 36);
      g.line(16, 25, 15, 20, 'd'); g.rect(12, 19, 6, 1, 'k');
      g.rect(28, 23, 7, 2, 'k');
      // ペダル
      g.line(26, 37, 26 + 3 * a, 40, 'd'); g.line(26, 37, 26 - 3 * a, 34, 'd');
      // 足（ズボン）
      g.line(31, 22, 24 + lean, 28, 'U'); g.line(31, 23, 24 + lean, 29, 'U'); g.line(24 + lean, 28, 26 + 3 * a, 39, 'U'); g.line(25 + lean, 28, 27 + 3 * a, 39, 'U');
      g.rect(25 + 3 * a, 39, 4, 2, 'k');
      // からだ・うで
      g.ell(30 + lean, 18, 5.6, 6.6, '2');
      g.line(26 + lean, 14, 17, 19, '2'); g.line(27 + lean, 15, 17, 20, '2');
      g.ell(16, 19.5, 1.8, 1.8, '1', false);
      // あたま・ぼうし
      g.ell(27 + lean, 8.5, 7.4, 7, '1');
      g.ell(33 + lean, 9.5, 1.6, 2.2, '1', false);
      g.ell(28 + lean, 3, 8, 3.4, '4', false);
      g.rect(19 + lean, 4, 18, 2, '4');
      g.outline();
      // めがね（ぶあつい黒ぶち）
      const ex = 19 + lean;
      g.rect(ex, 6, 5, 4, 'k'); g.rect(ex + 1, 7, 3, 2, 'w'); g.set(ex + 2, 7, 'B'); g.set(ex + 2, 8, 'B');
      g.rect(ex + 6, 6, 5, 4, 'k'); g.rect(ex + 7, 7, 3, 2, 'w'); g.set(ex + 8, 7, 'B'); g.set(ex + 8, 8, 'B');
      g.rect(ex + 5, 7, 1, 1, 'k');
      // あごひげ・ピアス・金のイヤリング
      g.ell(23 + lean, 13.5, 3.4, 2.4, 'B', false);
      g.rect(21 + lean, 11, 4, 1, 'k'); g.set(22 + lean, 12, 'g');
      g.rect(33 + lean, 11, 2, 1, 'y'); g.rect(33 + lean, 12, 1, 2, 'y'); g.set(34 + lean, 13, 'y');
      return { g, hand: [16, 19], head: [27, 0], back: [36, 16] };
    },
    seirai(f) {
      // アオラジの コスプレを した じじい（ほんだせいらい）
      const g = new Grid(36, 44);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const up = f === 'wind' ? -2 : f === 'hit' ? 1 : 0;
      // うで（おてあげ）
      g.line(10, 25, 4, 19 + up, '1'); g.line(10, 26, 4, 20 + up, '1');
      g.line(26, 25, 32, 19 + up, '1'); g.line(26, 26, 32, 20 + up, '1');
      g.ell(3.5, 17.5 + up, 2.6, 2.2, '3', false); g.ell(32.5, 17.5 + up, 2.6, 2.2, '3', false);
      // からだ（ながいローブ）
      g.ell(18, 31, 9.5, 12, '1');
      g.rect(9, 38, 18, 4, '1');
      g.rowIn(39, 't', 9, 27);
      // えり・フード
      g.ell(18, 22, 11, 4, '2', false);
      g.ell(18, 12, 9.5, 10, '1');
      g.ell(18, 2.5, 2.2, 2.4, 'U', false); g.ell(22, 3.5, 1.8, 2, 'U', false);
      // かお
      g.ell(16.5, 13.5, 6.4, 6.6, '3', false);
      g.outline();
      g.rect(12, 11, 3, 2, 'w'); g.set(13, 12, 'k'); g.set(12, 10, 'k'); g.set(13, 10, 'k');
      g.rect(18, 11, 3, 2, 'w'); g.set(19, 12, 'k'); g.set(19, 10, 'k'); g.set(20, 10, 'k');
      g.set(16, 14, '2');
      // 黄色い くちばし（ぐにゃっとした口）
      g.rect(12, 16, 8, 2, 'y'); g.set(11, 17, 'y'); g.set(20, 17, 'y');
      g.set(13, 16, 'b'); g.set(15, 17, 'b'); g.set(17, 16, 'b'); g.set(19, 17, 'b');
      g.rect(11 + a, 43, 5, 1, 'k'); g.rect(20 - a, 43, 5, 1, 'k');
      return { g, hand: [3, 17], head: [18, 0], back: [28, 24] };
    },
    suika(f) {
      // スイカ頭の ムキムキの化け物（スイカマー）
      const g = new Grid(42, 56);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const stripes = (x0, x1, y0, y1, ph) => {
        for (let y = y0; y <= y1; y++) for (let sx = x0 + ph; sx <= x1; sx += 5) {
          const x = Math.round(sx + Math.sin(y * 0.55) * 0.9);
          if (g.get(x, y) === '1') g.set(x, y, '2');
          if (g.get(x + 1, y) === '1' && (y % 3)) g.set(x + 1, y, '2');
        }
      };
      // あし
      g.ell(15 - a, 47, 5, 8, '1', false); g.ell(27 + a, 47, 5, 8, '1', false);
      // うで
      if (f === 'hit') { g.ell(9, 31, 6, 3.6, '1', false); g.ell(2.6, 32, 3.4, 3.4, '1', false); }
      else if (f === 'wind') { g.ell(7, 24, 3.8, 6.5, '1', false); g.ell(6, 16, 3.6, 3.6, '1', false); }
      else { g.ell(7, 31, 4.4, 7, '1', false); g.ell(6, 40, 3.8, 3.8, '1', false); }
      g.ell(35, 31, 4.4, 7, '1', false); g.ell(36, 40, 3.8, 3.8, '1', false);
      // どう（まん中は 赤い 果肉）
      g.ell(21, 33, 12, 9.5, '1', false);
      g.ell(21, 34, 8, 8.4, 'r', false);
      g.rect(14, 41, 15, 3, 'r');
      stripes(2, 40, 22, 55, 0);
      // あたま（スイカ）
      g.ell(21, 12, 12.6, 11.8, '1', false);
      stripes(9, 34, 0, 23, 2);
      g.ell(14, 5, 3, 2, '3', false);
      g.rect(21, 0, 2, 1, 'L'); g.set(23, 0, 'L');
      g.rowIn(41, 't', 13, 30);
      g.outline();
      // 腹筋・むね
      g.line(21, 29, 21, 40, 'R');
      for (const y of [30, 34, 37]) g.line(15, y, 27, y, 'R');
      g.line(15, 27, 20, 29, 'R'); g.line(27, 27, 22, 29, 'R');
      // かお：赤い目・ギザギザの口・ひび
      g.line(10, 8, 15, 10, 'k'); g.line(19, 10, 24, 8, 'k');
      g.rect(11, 10, 4, 2, 'r'); g.set(12, 10, 'Y'); g.rect(19, 10, 4, 2, 'r'); g.set(20, 10, 'Y');
      g.rect(9, 14, 17, 5, 'k'); g.rect(10, 15, 15, 3, 'R');
      for (let x = 10; x < 25; x += 2) { g.set(x, 15, 'w'); g.set(x + 1, 17, 'w'); }
      g.line(28, 4, 26, 9, 'k'); g.line(26, 9, 27, 13, 'k');
      g.rect(10 - a, 55, 9, 1, 'k'); g.rect(23 + a, 55, 9, 1, 'k');
      return { g, hand: [4, 38], head: [21, 0], back: [33, 24] };
    },
    crane(f) {
      // 五円玉を くわえた 鶴（タンチョウ）
      const g = new Grid(25, 28);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const L = (f === 'hit' ? 1 : f === 'wind' ? -1 : 0) + 4;
      g.line(11 + 3, 19, 10 + 3 + a, 26, 'd'); g.line(13 + 3, 19, 14 + 3 - a, 26, 'd');
      g.ell(16 + L, 15, 3.6, 3.2, 'k', false);
      g.ell(12 + L, 15, 6.4, 4.4, '1');
      g.ell(13 + L, 14, 4, 2.4, '3', false);
      g.line(8 + L, 13, 6 + L, 5, '1'); g.line(7 + L, 13, 5 + L, 5, '1');
      g.line(6 + L, 7, 6 + L, 10, 'd');
      g.rect(7 + L, 12, 3, 1, 't');
      g.ell(5 + L, 4, 2.4, 2.1, '1');
      g.rect(L - 4, 4, 6, 1, 'Y'); g.rect(L - 2, 5, 3, 1, 'Y');
      g.outline();
      g.rect(4 + L, 1, 3, 1, 'r'); g.set(5 + L, 2, 'r');
      g.set(4 + L, 3, 'k');
      g.rect(9 + 3 + a, 27, 3, 1, 'k'); g.rect(13 + 3 - a, 27, 3, 1, 'k');
      return { g, hand: [L - 3, 6], head: [5 + L, 0], back: [16 + L, 12] };
    },
    dancer(f) {
      const g = new Grid(22, 29);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      // 足（長い）
      g.line(9, 15, 8 + a * 2, 26, 'o'); g.line(12, 15, 13 - a * 2, 26, 'o');
      // はっぱの羽
      const fl = f === 'w1' ? 1 : 0;
      g.ell(14 + fl, 3, 1.8, 3.6, 'l', false); g.ell(18, 7 - fl, 3.6, 1.8, 'l', false); g.ell(17, 13 + fl, 3.4, 1.6, 'l', false);
      g.set(14 + fl, 2, 'G'); g.set(18, 7 - fl, 'G'); g.set(17, 13 + fl, 'G');
      // 体と頭
      g.ell(11 + lean, 11, 6.2, 5.4, '1');
      g.ell(6 + lean, 6, 3.6, 3.4, '1');
      g.ell(10 + lean, 14.5, 2.6, 1.6, '2', false);
      // くちばし
      g.rect(1 + lean, 5, 3, 2, 'y'); g.set(1 + lean, 7, 'y'); g.set(2 + lean, 7, 'y');
      g.rowIn(10, 't', 4 + lean, 9 + lean);
      g.outline();
      g.rect(5 + lean, 4, 2, 2, 'w'); g.set(5 + lean, 5, 'k');
      g.rect(6 + a * 2, 27, 3, 1, 'k'); g.rect(12 - a * 2, 27, 3, 1, 'k');
      return { g, hand: [4, 11], head: [7, 2], back: [16, 8] };
    },
    bread(f) {
      const g = new Grid(46, 33);
      const lean = f === 'hit' ? -1 : 0;
      g.rect(4 + lean, 12, 38, 16, '1');
      g.ell(23 + lean, 13, 20, 10, '2');
      g.ell(23 + lean, 14, 18.5, 8.5, '1', false);
      g.ell(23 + lean, 9, 17, 6, '2', false);
      for (const x of [13, 21, 29, 36]) g.line(x + lean, 5, x - 3 + lean, 10, 'Y');
      g.rowIn(26, 't', 4, 42);
      g.ell(2 + lean, 22, 2, 3, '1');
      g.outline();
      g.rect(11 + lean, 17, 2, 3, 'k'); g.rect(17 + lean, 17, 2, 3, 'k');
      g.rect(12 + lean, 22, 5, 1, 'k'); g.set(11 + lean, 21, 'k'); g.set(17 + lean, 21, 'k');
      g.rect(9 + lean, 31, 5, 1, 'k'); g.rect(32 + lean, 31, 5, 1, 'k');
      g.rect(10 + lean, 29, 3, 2, 'B'); g.rect(33 + lean, 29, 3, 2, 'B');
      return { g, hand: [3, 22], head: [23, 3], back: [40, 18] };
    },
    cherry(f) {
      const g = new Grid(18, 21);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 9 + lean;
      g.rect(cx - 3, 10, 6, 6, 'Y');
      g.line(cx - 3, 5, cx, 1, 'L'); g.line(cx + 3, 4, cx, 1, 'L');
      g.rect(cx, 0, 3, 1, 'l');
      g.ell(cx - 3, 7.5, 3.6, 3.4, '1');
      g.ell(cx + 3.5, 7, 3.6, 3.4, '1');
      g.rowIn(11, 't', cx - 3, cx + 3);
      g.outline();
      g.set(cx - 2, 13, 'k'); g.set(cx + 1, 13, 'k');
      legs(g, cx, 17, f, 2);
      return { g, hand: [cx - 5, 12], head: [cx, 0], back: [cx + 5, 10] };
    },
    monkeyS(f) {
      const g = new Grid(17, 18);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 8 + lean;
      g.line(cx + 5, 12, cx + 7, 9, '2'); g.line(cx + 7, 9, cx + 7, 7, '2');
      g.ell(cx + 0.5, 11, 4.6, 4, '1');
      g.ell(cx + 4.5, 4.5, 1.6, 1.8, 's', false);
      g.ell(cx, 5.5, 4.4, 4, '1');
      g.ell(cx - 1, 6.5, 3, 2.6, 's', false);
      g.rowIn(2, 't', cx - 4, cx + 5);
      g.outline();
      g.set(cx - 2, 7, 'k');
      legs(g, cx, 15, f, 2);
      return { g, hand: [cx - 4, 11], head: [cx, 1], back: [cx + 4, 9], eyes: [[cx - 3, 5], [cx, 5]] };
    },
    safe(f) {
      const g = new Grid(16, 17);
      const lean = f === 'hit' ? -1 : 0;
      g.rect(2 + lean, 2, 12, 11, '1');
      g.rect(3 + lean, 3, 10, 9, '2');
      g.rect(4 + lean, 4, 8, 7, '1');
      g.rowIn(3, 't', 3, 13);
      g.outline();
      g.ell(9.5 + lean, 8.5, 1.8, 1.8, 'w', false); g.set(9 + lean, 7, 'k');
      g.rect(12 + lean, 6, 1, 4, 'd');
      g.set(5 + lean, 6, 'k'); g.set(7 + lean, 6, 'k');
      legs(g, 8 + lean, 14, f, 3);
      return { g, hand: [2, 8], head: [8, 1], back: [14, 7] };
    },
    ghost(f, L) {
      const g = new Grid(16, 18);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 8 + lean;
      g.ell(cx, 7, 6, 5.8, '1');
      if (L && L.horns) { g.set(cx - 4, 0, 'Y'); g.set(cx - 4, 1, 'Y'); g.set(cx - 3, 1, 'Y'); g.set(cx + 3, 0, 'Y'); g.set(cx + 3, 1, 'Y'); g.set(cx + 2, 1, 'Y'); }
      g.rect(cx - 6, 7, 12, 7, '1');
      for (let x = cx - 6; x < cx + 6; x++) if ((x + (f === 'w1' ? 1 : 0)) % 3 === 0) g.set(x, 13, '.');
      for (let x = cx - 6; x < cx + 6; x++) g.set(x, 12, g.get(x, 12) === '1' && x > cx + 1 ? '2' : g.get(x, 12));
      g.rowIn(3, 't');
      g.outline();
      g.set(cx - 4, 6, 'k'); g.set(cx - 4, 7, 'k'); g.set(cx - 1, 6, 'k'); g.set(cx - 1, 7, 'k');
      g.rect(cx - 3, 9, 2, 2, 'k');
      return { g, hand: [cx - 6, 8], head: [cx, 0], back: [cx + 6, 6] };
    },
    box(f) {
      const g = new Grid(18, 15);
      const lean = f === 'hit' ? -1 : 0;
      g.rect(3 + lean, 2, 12, 9, '1'); g.set(3 + lean, 2, '.'); g.set(14 + lean, 2, '.'); g.set(3 + lean, 10, '.'); g.set(14 + lean, 10, '.');
      g.rect(4 + lean, 9, 10, 1, '2'); g.rect(13 + lean, 3, 1, 7, '2');
      g.rect(1 + lean, 5, 2, 3, 'p');
      g.rowIn(4, 't');
      g.outline();
      g.rect(7 + lean, 2, 4, 1, 'k');
      g.set(5 + lean, 6, 'k'); g.set(8 + lean, 6, 'k');
      legs(g, 9 + lean, 12, f, 4);
      return { g, hand: [2, 8], head: [9, 1], back: [15, 6] };
    },
    crab(f) {
      const g = new Grid(34, 23);
      const lean = f === 'hit' ? -1 : 0;
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      for (let i = 0; i < 3; i++) {
        g.line(13 + i * 3, 15, 10 + i * 3 + a * (i % 2 ? 1 : -1), 21, '2');
        g.line(21 + i * 3, 15, 24 + i * 3 - a * (i % 2 ? 1 : -1), 21, '2');
      }
      g.ell(19 + lean, 12, 10.5, 6, '1');
      for (const [x, y] of [[15, 11], [21, 9], [24, 13], [18, 14]]) g.ell(x + lean, y, 1.6, 1.2, '2', false);
      g.rowIn(8, 't');
      // ハサミ
      const up = f === 'wind' ? -2 : f === 'hit' ? 1 : 0;
      g.line(10 + lean, 12, 7 + lean, 11 + up, '1');
      g.ell(4.5 + lean, 10 + up, 4.2, 3, '1');
      g.rect(1 + lean, 10 + up, 3, 1, '.');
      // 目の棒
      g.line(14 + lean, 6, 14 + lean, 2, '2'); g.line(18 + lean, 6, 18 + lean, 2, '2');
      g.outline();
      g.set(14 + lean, 1, 'w'); g.set(18 + lean, 1, 'w'); g.set(14 + lean, 0, 'k'); g.set(18 + lean, 0, 'k');
      return { g, hand: [3, 10], head: [16, 0], back: [28, 10] };
    },
    giant(f) {
      const g = new Grid(34, 50);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.rect(11 + a, 36, 5, 12, '2'); g.rect(19 - a, 36, 5, 12, '2');
      g.ell(17, 25, 10.5, 12.5, '1');
      g.ell(15, 9, 6.6, 6, '1');
      for (const [x, y] of [[22, 20], [12, 31], [21, 32]]) g.ell(x, y, 2.4, 1.4, 'l', false);
      g.rowIn(5, 't');
      // 腕
      if (f === 'wind') g.ell(9, 14, 3.6, 8, '1');
      else if (f === 'hit') g.ell(5, 30, 7.5, 3.4, '1');
      else g.ell(8, 26, 3.6, 9, '1');
      g.outline();
      g.rect(11, 9, 1, 2, 'k'); g.rect(15, 9, 1, 2, 'k'); g.rect(11, 13, 4, 1, 'k');
      g.rect(10 + a, 48, 7, 1, 'k'); g.rect(18 - a, 48, 7, 1, 'k');
      return { g, hand: [6, 30], head: [15, 2], back: [26, 22] };
    },
    mouse(f) {
      // ひっさつ厨：ヒーローの かっこうの ネズミ
      const g = new Grid(24, 30);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.line(18, 22, 23, 18, 'p'); g.line(23, 18, 22, 14, 'p');
      // マント
      for (let y = 12; y < 26; y++) g.rect(13, y, 4 + Math.floor((y - 12) / 3), 1, 'r');
      g.line(9, 23, 8 + a, 27, '2'); g.line(13, 23, 14 - a, 27, '2');
      g.ell(11, 18.5, 5, 5.6, '2');
      g.ell(10, 18, 2.2, 2, 'y', false); g.set(10, 18, 'r');
      g.ell(6, 3.5, 3.4, 3.4, '1'); g.ell(16, 3.5, 3.4, 3.4, '1');
      g.ell(6, 3.5, 1.8, 1.8, 'p', false); g.ell(16, 3.5, 1.8, 1.8, 'p', false);
      g.ell(11, 9.5, 6, 5, '1');
      g.ell(5, 11, 3.2, 2.2, '1', false);
      g.rowIn(13, 't', 6, 17);
      g.outline();
      g.rect(5, 7, 10, 2, 'k');
      g.set(7, 7, 'w'); g.set(8, 8, 'w'); g.set(11, 7, 'w'); g.set(12, 8, 'w');
      g.set(2, 11, 'k'); g.set(3, 11, 'k'); g.rect(5, 13, 3, 1, 'k');
      g.rect(7 + a, 29, 3, 1, 'k'); g.rect(13 - a, 29, 3, 1, 'k');
      return { g, hand: [6, 19], head: [11, 0], back: [17, 16] };
    },
    pig(f) {
      // しゅぎのぶた：スーツの ぶた
      const g = new Grid(22, 32);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.line(9, 24, 8 + a, 30, 'k'); g.line(13, 24, 14 - a, 30, 'k');
      g.ell(11, 20, 6.4, 6.2, '2', false);
      g.line(5, 17, 3 - a, 23, '2'); g.line(17, 17, 19 + a, 23, '2');
      g.ell(3 - a, 23.5, 1.5, 1.5, '1', false); g.ell(19 + a, 23.5, 1.5, 1.5, '1', false);
      g.rect(9, 14, 5, 7, 'w'); g.rect(10, 15, 3, 5, 'r'); g.set(11, 14, 'r');
      g.line(3, 1, 5, 5, '1'); g.line(4, 1, 6, 5, '1'); g.line(18, 1, 16, 5, '1'); g.line(19, 1, 17, 5, '1');
      g.ell(11, 8, 7.4, 6.4, '1');
      g.ell(6, 10, 3, 2.3, 'p', false);
      g.rowIn(14, 't', 4, 8); g.rowIn(14, 't', 14, 18);
      g.outline();
      g.set(5, 10, 'R'); g.set(7, 10, 'R');
      g.set(8, 6, 'k'); g.set(13, 6, 'k');
      g.rect(7 + a, 31, 3, 1, 'k'); g.rect(13 - a, 31, 3, 1, 'k');
      return { g, hand: [3, 23], head: [11, 0], back: [17, 18] };
    },
    croc(f, L = {}) {
      // わにそい：ワニ（angel：ガブリえる。天使の わっかと つばさ）
      const g = new Grid(34, 18);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const open = f === 'wind' ? 2 : 0;
      if (L.angel) {
        const fl = f === 'w1' || f === 'wind' ? -1 : 0;
        g.ell(17, 3.4 + fl, 5.6, 2.6, 'w', false); g.ell(22, 2.4 + fl, 4, 2.2, 'w', false);
        g.set(14, 4 + fl, 'g'); g.set(17, 4 + fl, 'g'); g.set(20, 3 + fl, 'g'); g.set(23, 2 + fl, 'g');
      }
      g.line(7 + a, 12, 6 + a, 16, '2'); g.line(12 - a, 12, 13 - a, 16, '2'); g.line(19 + a, 12, 18 + a, 16, '2'); g.line(24 - a, 12, 25 - a, 16, '2');
      g.ell(16, 9.5, 10, 4, '1');
      for (let i = 0; i < 8; i++) g.set(26 + i, 9 + Math.floor(i / 3), '1'), g.set(26 + i, 10 + Math.floor(i / 3), '1');
      g.rect(1, 7 - open, 9, 2, '1'); g.rect(1, 10, 9, 2, '1');
      g.ell(8, 6, 2, 1.6, '1', false);
      for (let x = 10; x < 25; x += 3) g.set(x, 5, '2');
      g.rowIn(11, 't', 10, 22);
      g.outline();
      for (let x = 2; x < 9; x += 2) { g.set(x, 9 - open, 'w'); g.set(x + 1, 10, 'w'); }
      g.set(8, 5, 'y'); g.set(8, 6, 'k');
      g.set(1, 7 - open, 'k');
      if (L.angel) { g.rect(5, 1, 6, 1, 'y'); g.set(4, 2, 'y'); g.set(11, 2, 'y'); g.rect(5, 3, 6, 1, 'y'); }
      return { g, hand: [3, 9], head: [8, 3], back: [22, 6] };
    },
    virus(f) {
      // モノマネまめ：ウイルスみたいな とげとげ
      const g = new Grid(22, 22);
      const w = f === 'w1' ? 0.6 : 0, rot = f === 'w1' ? 0.16 : 0;
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + rot;
        const x1 = 11 + Math.cos(a) * (9 + w), y1 = 11 + Math.sin(a) * (9 + w);
        g.line(11 + Math.cos(a) * 6, 11 + Math.sin(a) * 6, x1, y1, '2');
        g.ell(x1 + 0.5, y1 + 0.5, 1.4, 1.4, '2', false);
      }
      g.ell(11, 11, 6.8, 6.8, '1');
      g.rowIn(16, 't', 5, 17);
      g.outline();
      g.line(7, 7, 9, 8, 'k'); g.line(15, 7, 13, 8, 'k');
      g.set(8, 9, 'w'); g.set(9, 9, 'k'); g.set(13, 9, 'w'); g.set(14, 9, 'k');
      g.rect(8, 12, 6, 2, 'k'); g.set(9, 12, 'w'); g.set(12, 12, 'w');
      return { g, hand: [3, 12], head: [11, 1], back: [19, 11] };
    },
    lanky(f) {
      // せっかちまめ：手足が ひょろ長いだけの まめ
      const g = new Grid(20, 31);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.line(8, 11, 6 + a * 3, 29, '1'); g.line(12, 11, 14 - a * 3, 29, '1');
      g.line(5, 8, 2 - a, 19, '1'); g.line(15, 8, 18 + a, 19, '1');
      g.ell(10, 7, 6, 5.4, '1');
      g.rowIn(4, 't', 4, 16);
      g.outline();
      g.rect(6, 6, 2, 2, 'w'); g.set(6, 7, 'k'); g.rect(10, 6, 2, 2, 'w'); g.set(10, 7, 'k'); g.rect(7, 9, 3, 1, 'k');
      g.rect(4 + a * 3, 30, 4, 1, 'k'); g.rect(13 - a * 3, 30, 4, 1, 'k');
      return { g, hand: [2, 19], head: [10, 1], back: [16, 8] };
    },
    gnome(f) {
      // めとろノーム：とんがり帽子と 白ひげの ノーム
      const g = new Grid(18, 27);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      for (let y = 0; y < 10; y++) { const hw = y * 0.75; g.rect(Math.round(9 - hw), y, Math.max(1, Math.round(hw * 2 + 1)), 1, 'r'); }
      g.ell(9, 19.5, 5.4, 4.6, '1');
      g.line(7, 23, 6 + a, 25, 'B'); g.line(11, 23, 12 - a, 25, 'B');
      g.ell(9, 12.5, 4.4, 3.4, 's', false);
      g.ell(9, 16, 5.2, 3.8, 'w', false);
      g.rowIn(9, 't', 0, 18);
      g.outline();
      g.set(7, 11, 'k'); g.set(11, 11, 'k');
      g.ell(6, 13, 1.4, 1.2, 'o', false);
      g.rect(5 + a, 26, 3, 1, 'k'); g.rect(10 - a, 26, 3, 1, 'k');
      return { g, hand: [4, 19], head: [9, 0], back: [14, 18] };
    },
    portal(f) {
      // ワープまめ：たって あるく ワープゲート
      const g = new Grid(18, 25);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.line(7, 19, 6 + a, 23, 'k'); g.line(11, 19, 12 - a, 23, 'k');
      g.ell(9, 10.5, 7.6, 10, '1', false);
      g.ell(9, 10.5, 5.4, 7.8, '2', false);
      g.ell(9, 10.5, 3.4, 5.4, 'p', false);
      const ph = f === 'w1' || f === 'hit' ? 1 : 0;
      for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3 + ph * 0.5; g.set(Math.round(9 + Math.cos(ang) * 2.4), Math.round(10.5 + Math.sin(ang) * 4), i % 2 ? 'w' : 'P'); }
      g.rowIn(18, 't', 0, 18);
      g.outline();
      g.set(4, 6, 'w'); g.set(4, 7, 'k'); g.set(13, 6, 'w'); g.set(13, 7, 'k');
      g.rect(5 + a, 24, 3, 1, 'k'); g.rect(11 - a, 24, 3, 1, 'k');
      return { g, hand: [2, 12], head: [9, 0], back: [15, 10] };
    },
    bird(f, L) {
      const g = new Grid(22, 19);
      const fl = f === 'w0' ? -1 : f === 'w1' ? 1 : 0;
      const lean = f === 'hit' ? -1 : 0;
      g.ell(13 + lean, 4 + fl, 2.4, 4, '2', false);
      g.ell(11 + lean, 10, 6.6, 5.6, '1');
      g.ell(17 + lean, 8 - fl, 4.2, 2.4, '2', false);
      g.ell(16 + lean, 14 + fl, 3.4, 2.2, '2', false);
      g.rowIn(7, 't', 0, 15 + lean);
      g.rect(2 + lean, 10, 3, 1, 'o'); g.set(3 + lean, 11, 'o');
      g.outline();
      if (L && L.aho) {
        // アホっぽい顔：ぐるぐるの白目・ちいさい黒目・あいた口・よだれ
        g.rect(6 + lean, 7, 3, 3, 'w'); g.set(8 + lean, 9, 'k'); g.set(5 + lean, 6, 'k'); g.set(6 + lean, 6, 'k');
        g.rect(2 + lean, 11, 3, 1, 'r'); g.set(3 + lean, 12, 'c');
      } else { g.set(7 + lean, 8, 'k'); g.set(7 + lean, 9, 'k'); }
      g.set(10, 16, 'o'); g.set(12, 16, 'o'); g.set(10, 17, 'k'); g.set(12, 17, 'k');
      return { g, hand: [4, 10], head: [11, 3], back: [18, 10] };
    },
    birdL(f) {
      const g = new Grid(30, 26);
      const fl = f === 'w0' ? -2 : f === 'w1' ? 2 : 0;
      const lean = f === 'hit' ? -1 : 0;
      const wing = (cx, cy, rx, ry) => { g.ell(cx, cy, rx, ry, 'r', false); g.ell(cx, cy, rx * 0.75, ry * 0.75, 'y', false); g.ell(cx, cy, rx * 0.5, ry * 0.5, 'l', false); g.ell(cx, cy, rx * 0.25, ry * 0.3, 'u', false); };
      wing(18 + lean, 6 + fl, 3.6, 6);
      g.ell(15 + lean, 14, 9, 7.6, '1');
      wing(24 + lean, 11 - fl, 6, 3.4);
      wing(22 + lean, 20 + fl, 5, 3);
      g.rowIn(10, 't', 0, 21 + lean);
      g.rect(2 + lean, 14, 5, 2, 'o'); g.rect(3 + lean, 16, 2, 1, 'o');
      g.outline();
      g.rect(9 + lean, 11, 1, 2, 'k'); g.set(10 + lean, 11, 'w');
      g.set(14, 23, 'o'); g.set(17, 23, 'o'); g.set(14, 24, 'k'); g.set(17, 24, 'k');
      return { g, hand: [5, 14], head: [15, 5], back: [24, 14] };
    },
    fafa(f) {
      // ファファファファッ君：つるつる頭・むらさきの目・にっこり 手をふる 超大型
      const g = new Grid(38, 54);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const lean = f === 'hit' ? -2 : f === 'wind' ? 1 : 0;
      // あし
      g.ell(14 - a, 47.5, 3.8, 5.5, 'U', false); g.ell(24 + a, 47.5, 3.8, 5.5, 'U', false);
      // ふる 手（うしろの うで）
      const wy = f === 'w1' ? 1 : 0;
      g.line(28, 29, 33, 17 + wy, 'g'); g.line(29, 29, 34, 17 + wy, 'g'); g.line(30, 30, 35, 18 + wy, 'g');
      g.ell(34.5, 13.5 + wy, 2.8, 3.4, '1', false);
      for (let i = 0; i < 4; i++) g.line(32.5 + i * 1.3, 11 + wy, 32 + i * 1.6, 8 + wy + (i === 0 ? 2 : 0), '1');
      // どう（白い シャツ）
      g.ell(19 + lean, 34, 11.5, 11, 'w', false);
      g.ell(24 + lean, 36, 6, 8, 'g', false);
      g.ell(19 + lean, 34, 11.5, 11, 'w', false);
      for (let y = 28; y < 45; y++) for (let x = 25; x < 31; x++) if (g.get(x + lean, y) === 'w' && (x - 25) + (y - 28) * 0.3 > 3) g.set(x + lean, y, 'g');
      g.rowIn(42, 't', 8, 31);
      // まえの うで
      if (f === 'hit') { g.line(10 + lean, 28, 1, 31, 'w'); g.line(10 + lean, 30, 1, 33, 'w'); g.ell(1.5, 32, 2.6, 2.6, '1', false); }
      else if (f === 'wind') { g.line(10 + lean, 28, 5, 18, 'w'); g.line(11 + lean, 29, 6, 18, 'w'); g.ell(5, 16, 2.6, 2.8, '1', false); }
      else { g.line(9 + lean, 28, 6, 40, 'w'); g.line(10 + lean, 28, 7, 40, 'w'); g.line(11 + lean, 29, 8, 40, 'w'); g.ell(6.5, 41.5, 2.6, 2.6, '1', false); }
      // くび・あたま
      g.rect(14 + lean, 21, 8, 4, '1');
      g.rect(13 + lean, 24, 10, 1, 'd');
      g.ell(26 + lean, 13.5, 2.2, 3, '1', false);
      g.ell(16 + lean, 12, 10.5, 10.5, '1', false);
      g.outline();
      // つるつるの ひかり
      g.set(11 + lean, 4, '3'); g.set(12 + lean, 3, '3'); g.set(13 + lean, 3, '3'); g.set(10 + lean, 5, '3');
      // 目（むらさき）
      for (const ex of [8, 15]) { g.rect(ex + lean, 10, 4, 4, 'w'); g.rect(ex + lean, 11, 2, 3, 'e'); g.set(ex + lean, 11, 'k'); g.rect(ex + lean, 9, 4, 1, 'k'); }
      g.set(13 + lean, 14, 'd'); g.set(13 + lean, 15, 'd');
      // にっこり 口（歯と した）
      g.rect(8 + lean, 17, 10, 4, 'k');
      g.rect(9 + lean, 17, 8, 1, 'w');
      g.rect(10 + lean, 19, 6, 2, 'r');
      g.set(8 + lean, 16, 'k'); g.set(17 + lean, 16, 'k');
      g.rect(11 - a, 52, 6, 1, 'k'); g.rect(21 + a, 52, 6, 1, 'k');
      return { g, hand: [5, 40], head: [16, 1], back: [30, 30] };
    },
    grape(f) {
      // ブビウマー：ブドウ頭の ムキムキ（赤く ひかる目・きずあと）
      const g = new Grid(26, 36);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const lean = f === 'hit' ? -2 : f === 'wind' ? 1 : 0;
      // あし
      g.ell(10 - a, 30.5, 2.8, 4.5, '1', false); g.ell(16 + a, 30.5, 2.8, 4.5, '1', false);
      g.ell(11 - a, 31, 1, 3.5, '2', false); g.ell(17 + a, 31, 1, 3.5, '2', false);
      // うしろの うで
      g.ell(20.5, 22, 2.6, 5, '2', false);
      // どう（ムキムキ）
      g.ell(13 + lean, 22, 7, 6.5, '1');
      g.rowIn(27, 't', 6, 21);
      // まえの うで
      if (f === 'hit') { g.ell(3.5, 21, 4.5, 2.4, '1', false); g.ell(0.8, 21, 2, 2, '1', false); }
      else if (f === 'wind') { g.ell(5.5 + lean, 15, 2.5, 4.5, '1', false); g.ell(5.5 + lean, 11, 2.2, 2.2, '1', false); }
      else { g.ell(6 + lean, 22, 2.6, 5, '1', false); g.ell(5.5 + lean, 27, 2.2, 2.2, '1', false); }
      // あたま：ブドウの つぶを たくさん
      const balls = [[12, 4], [8, 6], [16, 6], [5, 10], [10, 9], [15, 10], [19, 9], [7, 13], [12, 14], [17, 13], [10, 17], [15, 17]];
      for (const [bx, by] of balls) g.ell(bx + lean + 0.5, by + 0.5, 2.6, 2.6, '1', false);
      g.line(13 + lean, 0, 13 + lean, 2, 'B'); g.ell(16 + lean, 1, 2.2, 1.2, 'l', false);
      g.outline();
      // つぶの かげと ひかり
      for (const [bx, by] of balls) { g.set(bx + lean - 1, by - 1, '3'); if (g.get(bx + lean + 2, by + 2) === '1') g.set(bx + lean + 2, by + 2, '2'); }
      // 腹筋
      g.line(13 + lean, 19, 13 + lean, 26, '2'); for (const y of [20, 23]) g.line(10 + lean, y, 16 + lean, y, '2');
      // 赤く ひかる 目・いかりの まゆ・ギザギザの 口・きずあと
      g.line(5 + lean, 8, 9 + lean, 10, 'k'); g.line(16 + lean, 10, 19 + lean, 8, 'k');
      g.rect(6 + lean, 10, 3, 2, 'r'); g.set(7 + lean, 10, 'y');
      g.rect(15 + lean, 10, 3, 2, 'r'); g.set(16 + lean, 10, 'y');
      g.rect(6 + lean, 14, 11, 2, 'r'); for (let x = 6; x < 17; x += 2) { g.set(x + lean, 13, 'r'); g.set(x + 1 + lean, 16, 'r'); }
      g.line(17 + lean, 6, 15 + lean, 12, 'R'); g.line(18 + lean, 6, 16 + lean, 12, 'R');
      g.rect(7 - a, 35, 4, 1, 'k'); g.rect(15 + a, 35, 4, 1, 'k');
      return { g, hand: [4, 27], head: [12, 0], back: [21, 20] };
    },
    dragon(f) {
      // 巨大溶岩龍：赤い ドラゴン（左むき。口から ブレス）
      const g = new Grid(56, 44);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const fire = f === 'hit', open = f === 'hit' || f === 'wind';
      const fan = (ox, oy, pts, col) => { for (let i = 0; i < pts.length - 1; i++) for (let t = 0; t <= 1; t += 0.08) g.line(ox, oy, Math.round(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t), Math.round(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t), col); };
      // うしろの つばさ
      const wy = f === 'w1' ? 2 : 0;
      fan(32, 18, [[38, 1 + wy], [46, 0 + wy], [54, 6 + wy], [48, 12], [42, 16]], '2');
      for (const [ex, ey] of [[46, 0 + wy], [54, 6 + wy]]) g.line(32, 18, ex, ey, 'R');
      // しっぽ
      g.line(36, 32, 46, 30, '1'); g.line(36, 33, 47, 31, '1'); g.line(46, 30, 52, 24, '1'); g.line(47, 31, 53, 25, '1'); g.line(52, 24, 54, 19, '1');
      g.set(55, 18, 'O'); g.set(54, 18, 'O');
      // うしろあし
      g.ell(36 + a, 35, 4, 5.5, '2', false); g.rect(36 + a, 39, 6, 2, '2');
      // どう
      g.ell(31, 28, 11, 8.5, '1');
      g.ell(27, 31, 7, 5, 'Y', false);
      for (const y of [28, 31, 34]) g.line(22, y, 32, y, 'b');
      // まえあし
      g.ell(24 - a, 36, 3.6, 5, '1', false); g.rect(20 - a, 40, 6, 2, '1');
      // まえの つばさ（小さめ）
      fan(30, 20, [[33, 8 + wy], [38, 6 + wy], [40, 12], [36, 18]], '2');
      // くび
      for (let i = 0; i <= 8; i++) g.ell(23 - i * 1.1, 21 - i * 1.0, 3.6, 3.6, '1', false);
      g.rect(18, 17, 5, 2, 't');
      // あたま
      g.ell(15, 10, 6.5, 5, '1', false);
      g.ell(9, 12, 5, 3, '1', false);
      if (open) g.ell(9, 15.5, 4.5, 1.8, '1', false);
      // つの
      g.line(17, 6, 22, 0, 'w'); g.line(18, 6, 23, 1, 'w'); g.line(14, 5, 16, 0, 'w');
      g.outline();
      // せなかの トゲ
      for (const [sx, sy] of [[27, 19], [31, 19], [35, 20], [39, 22], [20, 13], [22, 16]]) { g.set(sx, sy, 'O'); g.set(sx, sy - 1, 'y'); }
      // 目・はな・口
      g.rect(13, 8, 3, 2, 'y'); g.set(13, 9, 'k'); g.line(12, 7, 16, 6, 'k');
      g.set(5, 11, 'k');
      if (open) { g.rect(5, 13, 9, 2, 'k'); for (let x = 6; x < 14; x += 2) { g.set(x, 13, 'w'); g.set(x + 1, 14, 'w'); } }
      else { g.line(5, 13, 13, 13, 'k'); g.set(7, 14, 'w'); g.set(10, 14, 'w'); }
      // 溶岩の ブレス
      if (fire) {
        g.ell(3, 14, 3, 2.2, 'O', false); g.ell(1, 14, 1.5, 1.5, 'y', false); g.set(0, 13, 'w'); g.set(4, 12, 'y');
      }
      return { g, hand: [6, 14], head: [16, 0], back: [36, 18] };
    },
    turnip(f) {
      // ナパかぶ：サルの なかまの 白い カブ（左むき）。サルの 顔と しっぽ
      const g = new Grid(24, 28);
      const step = f === 'w1' ? 1 : 0;
      // しっぽ（くるん）
      g.line(17, 18, 21, 16, 'B'); g.line(21, 16, 22, 12, 'B'); g.set(21, 11, 'B'); g.set(20, 11, 'B'); g.set(20, 12, 'B');
      // あし
      g.rect(7 - step, 21, 2, 4, 's'); g.rect(14 + step, 21, 2, 4, 's');
      g.rect(6 - step, 24, 3, 1, 's'); g.rect(13 + step, 24, 3, 1, 's');
      // カブ（上が ふくらんで 下へ ほそくなる）
      g.ell(11, 14, 7.5, 6.5, '1', false);
      for (let y = 19; y <= 25; y++) { const w = Math.max(0, Math.round((25 - y) * 0.9)); g.rect(11 - w, y, w * 2 + 1, 1, '1'); }
      g.set(11, 26, '1');
      // 葉っぱ
      g.ell(8, 5, 1.6, 3, '2', false); g.ell(11.5, 4, 1.8, 3.6, '2', false); g.ell(15, 5.5, 1.6, 3, '2', false);
      g.rect(9, 7, 6, 2, '2');
      // 耳（サル）
      g.ell(3.5, 12, 1.5, 1.8, 's', false);
      // うで
      if (f === 'wind') { g.line(5, 15, 2, 9, 's'); g.line(17, 15, 20, 9, 's'); }
      else if (f === 'hit') { g.line(5, 16, 0, 15, 's'); g.line(17, 16, 19, 20, 's'); }
      else { g.line(5, 16, 3, 20 - step, 's'); g.line(17, 16, 19, 19 + step, 's'); }
      g.outline();
      // かげ・すじ
      for (let y = 10; y < 21; y++) g.set(Math.min(18, 17 + ((y - 10) >> 3)) - Math.max(0, (y - 17)), y, 'g');
      g.set(14, 22, 'g'); g.set(12, 24, 'g');
      g.set(9, 5, 'l'); g.set(12, 3, 'l'); g.set(15, 5, 'l');
      // サルの 顔（目の まわり＋口もと）
      g.ell(5.5, 12, 2, 2, 's', false); g.ell(9, 12, 2, 2, 's', false); g.ell(7, 15.5, 3, 1.8, 's', false);
      g.set(5, 12, 'k'); g.set(9, 12, 'k');
      g.set(6, 15, 'B'); g.set(8, 15, 'B');
      g.line(6, 17, 8, 17, 'k');
      // 勝負中：大豆を にぎっている
      if (f === 'wind') { g.ell(2, 8, 1.5, 1.5, 'y', false); g.set(1, 7, 'w'); }
      if (f === 'hit') { g.ell(0, 14, 1.5, 1.5, 'y', false); }
      return { g, hand: [3, 19], head: [11, 1], back: [17, 12] };
    },
    serpent(f) {
      // いぬ（ずかん・ボタン用）：まきついた みどりの 龍
      const g = new Grid(30, 26);
      const pts = [];
      for (let i = 0; i <= 26; i++) { const t = i / 26; pts.push([25 - t * 18 + Math.sin(t * 9) * 3, 22 - t * 12 + Math.cos(t * 9) * 4]); }
      for (let i = 0; i < pts.length; i++) { const r = 2.6 - i * 0.03; g.ell(pts[i][0], pts[i][1], r, r, '1', false); }
      // あたま
      g.ell(6, 8, 4.5, 3.5, '1', false); g.rect(1, 8, 5, 3, '1');
      // つの・ひげ
      g.line(7, 4, 9, 0, 'y'); g.line(9, 5, 12, 1, 'y');
      g.outline();
      for (let i = 2; i < pts.length; i += 3) g.set(Math.round(pts[i][0]), Math.round(pts[i][1]) - 2, '2');
      for (let i = 1; i < pts.length; i += 2) g.set(Math.round(pts[i][0]), Math.round(pts[i][1]) + 1, '3');
      g.set(6, 7, 'r'); g.set(5, 7, 'k');
      g.line(1, 11, 0, 15, 'w'); g.line(3, 11, 3, 15, 'w');
      g.set(1, 9, 'k');
      return { g, hand: [4, 14], head: [7, 2], back: [20, 14] };
    },
    frog(f) {
      // つれかえる：ぴょんぴょん はねる カエル（左むき）。せなかに 背負いひも
      const g = new Grid(24, 22);
      const hop = f === 'w1' ? -3 : 0;          // はねている
      const y = 2 + hop + 3;
      // うしろあし（はねる時は のびる）
      if (hop) { g.line(16, y + 11, 21, y + 15, '1'); g.line(21, y + 15, 23, y + 15, '1'); }
      else { g.ell(17, y + 12, 4.5, 3, '1', false); g.rect(13, y + 14, 8, 1, '1'); }
      // からだ
      g.ell(11, y + 9, 8.5, 5.8, '1', false);
      // まえあし
      g.line(6, y + 12, 5, y + 15 - (hop ? 1 : 0), '1'); g.line(9, y + 13, 9, y + 15 - (hop ? 1 : 0), '1');
      // 目（あたまの 上に とびだす）
      g.ell(6, y + 2, 3, 3, '1', false); g.ell(12, y + 2, 3, 3, '1', false);
      g.outline();
      // おなか・目・口・ほっぺ・ひも
      g.ell(9, y + 12, 5, 2, '3', false);
      g.ell(6, y + 2, 1.8, 1.8, 'e', false); g.ell(12, y + 2, 1.8, 1.8, 'e', false);
      g.set(5, y + 2, 'k'); g.set(11, y + 2, 'k');
      g.line(3, y + 8, 9, y + 9, 'k');
      g.set(4, y + 10, 'p');
      for (const [sx, sy] of [[14, y + 6], [17, y + 8], [15, y + 10]]) g.set(sx, sy, '2');
      g.line(11, y + 5, 17, y + 13, 't'); g.line(12, y + 5, 18, y + 13, 't');
      return { g, hand: [5, y + 13], head: [9, y - 2], back: [17, y + 6] };
    },
    rat(f) {
      // ネズてん：エプロンすがたの ネズミの 店長（ネコカフェ）。コーヒーを もっている
      const g = new Grid(22, 30);
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      // しっぽ
      g.line(16, 24, 20, 22, 'p'); g.line(20, 22, 21, 18, 'p');
      // あし
      g.line(9, 25, 8 + a, 28, '1'); g.line(13, 25, 14 - a, 28, '1');
      // からだ
      g.ell(11 + lean, 20, 5.4, 6, '1', false);
      // エプロン（白・むねあて・ピンクの ひも）
      g.rect(7 + lean, 16, 7, 10, 'w'); g.rect(8 + lean, 14, 5, 2, 'w');
      g.line(8 + lean, 14, 11 + lean, 12, '2'); g.line(12 + lean, 14, 14 + lean, 12, '2');
      g.rect(7 + lean, 19, 8, 1, '2');
      g.rowIn(25, 't', 6, 17);
      // まえの うで（カップを もつ）
      const hy = f === 'wind' ? 14 : f === 'hit' ? 18 : 19;
      const hx = f === 'hit' ? 2 : 4;
      g.line(8 + lean, 17, hx + 1, hy, '1'); g.ell(hx + 0.5, hy + 0.5, 1.4, 1.4, '1', false);
      g.rect(hx - 2, hy - 3, 3, 3, 'w'); g.set(hx - 2, hy - 3, 'B'); g.set(hx - 1, hy - 3, 'B'); g.set(hx + 1, hy - 2, 'w');
      // あたま・はな・みみ
      g.ell(8 + lean, 3.5, 3.2, 3.2, '1', false); g.ell(15 + lean, 3.5, 3.2, 3.2, '1', false);
      g.ell(11 + lean, 9, 6, 5.4, '1', false);
      g.ell(5 + lean, 10.5, 2.8, 2, '1', false);
      g.outline();
      g.ell(8 + lean, 3.5, 1.7, 1.7, 'p', false); g.ell(15 + lean, 3.5, 1.7, 1.7, 'p', false);
      g.set(2 + lean, 10, 'p'); g.set(2 + lean, 11, 'p');
      g.rect(8 + lean, 8, 2, 2, 'k'); g.set(8 + lean, 8, 'w');
      g.line(3 + lean, 12, 6 + lean, 12, 'd');
      // エプロンの ネコの マーク
      g.set(9 + lean, 20, 'k'); g.set(12 + lean, 20, 'k'); g.rect(9 + lean, 21, 4, 3, 'k'); g.set(10 + lean, 22, 'y'); g.set(12 + lean, 22, 'y');
      g.rect(6 + a, 29, 4, 1, 'k'); g.rect(13 - a, 29, 4, 1, 'k');
      return { g, hand: [hx, hy], head: [11, 0], back: [17, 18] };
    },
    cabinet(f) {
      // れんだし：ゲームの きょうたいを のせた 山車
      const g = new Grid(28, 37);
      const rot = f === 'w1';
      // 台（木）と くるま
      g.rect(1, 26, 26, 5, 'b'); g.rect(1, 30, 26, 1, 'B');
      for (let x = 2; x < 26; x += 4) { g.set(x, 27, 'r'); g.set(x + 2, 27, 'w'); }
      for (const cx of [6, 21]) {
        g.ell(cx, 32.5, 3.6, 3.6, 'k', false); g.ell(cx, 32.5, 2.2, 2.2, 'd', false);
        if (rot) { g.set(cx, 31, 'k'); g.set(cx, 34, 'k'); } else { g.set(cx - 1, 32, 'k'); g.set(cx + 2, 32, 'k'); }
      }
      // きょうたい
      g.rect(7, 3, 15, 23, '1');
      g.rect(20, 4, 2, 22, '2');
      g.rect(6, 1, 17, 4, 'y'); g.rect(6, 4, 17, 1, 'O');
      // がめん（ドットが 光る）
      const hit = f === 'hit';
      g.rect(9, 8, 10, 8, 'k');
      if (hit) g.rect(10, 9, 8, 6, 'w');
      else {
        g.set(rot ? 11 : 15, 11, 'l'); g.set(rot ? 12 : 16, 11, 'l'); g.set(13, 13, 'c'); g.set(rot ? 16 : 10, 10, 'y'); g.set(14, 14, 'p');
      }
      // そうさばん：レバーと ボタン
      g.rect(5, 18, 18, 3, 'd'); g.rect(5, 21, 18, 1, 'k');
      const lv = f === 'wind' ? -1 : 0;
      g.line(9 + lv, 15, 9, 18, 'k'); g.ell(9 + lv, 15, 1.3, 1.3, 'r', false);
      g.set(13, f === 'wind' || hit ? 19 : 18, 'y'); g.set(15, hit ? 19 : 18, 'c'); g.set(17, f === 'wind' ? 19 : 18, 'p');
      g.rowIn(24, 't', 7, 22);
      g.outline();
      g.set(8, 2, 'w'); g.set(12, 2, 'r'); g.set(16, 2, 'r'); g.set(20, 2, 'w');
      return { g, hand: [6, 18], head: [14, 0], back: [22, 12] };
    },
    mush(f) {
      const g = new Grid(18, 19);
      const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
      const cx = 9 + lean;
      g.rect(cx - 3, 8, 6, 7, 'Y');
      g.ell(cx, 8, 8, 6, '1');
      g.rect(cx - 8, 8, 17, 6, '.');
      g.rect(cx - 3, 8, 6, 7, 'Y');
      for (const [x, y] of [[cx - 4, 4], [cx + 1, 3], [cx + 4, 6]]) { g.set(x, y, 'w'); g.set(x + 1, y, 'w'); }
      g.rowIn(8, 't');
      g.outline();
      g.set(cx - 2, 10, 'k'); g.set(cx + 1, 10, 'k'); g.set(cx - 1, 12, 'k');
      legs(g, cx, 16, f, 2);
      return { g, hand: [cx - 4, 11], head: [cx, 1], back: [cx + 4, 10] };
    },
  };

  // 人型（メモジ風の大きな頭）：hair = mohawk / sides / cap(L.cap) / ふつう
  function humanGen(f, L, k) {
    const W = Math.round(16 * k), H = Math.round(26 * k);
    const g = new Grid(W, H);
    const X = v => Math.round(v * k), Y = v => Math.round(v * k);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    g.line(X(7), Y(18), X(6) + a, H - 2, 'd'); g.line(X(10), Y(18), X(11) - a, H - 2, 'd');
    g.rect(X(5) + lean, Y(13), X(7), Y(L.coat ? 9 : 6), '2');   // coat：ながい 特攻服
    g.rect(X(7) + lean, Y(12), X(3), Y(1), '1');
    g.rect(X(5) + lean, Y(17), X(7), Math.max(1, Y(1)), 't');
    const ax = f === 'hit' ? -3 : 0, ay = f === 'wind' ? -3 : 0;
    if (L.wave && f !== 'hit') {
      // 手を ふる（うでを 上げて ゆらす）
      const wx = f === 'w1' ? 1 : 0;
      g.line(X(5) + lean, Y(13), X(2) + lean + wx, Y(9), '2');
      g.ell(X(2) + lean + wx, Y(8.2), 1.3 * k, 1.3 * k, '1', false);
    } else {
      g.line(X(5) + lean, Y(13), X(3 + ax) + lean, Y(16 + ay), '2');
      g.ell(X(3 + ax) + lean, Y(16.5 + ay), 1.2 * k, 1.2 * k, '1', false);
    }
    // 頭（たまご形）
    if (L.hair === 'sides') g.ell(X(9) + lean, Y(7), 5.4 * k, 5.6 * k, '4', false);
    if (L.hair === 'long') { g.ell(X(10) + lean, Y(8.6), 4.8 * k, 6.2 * k, '4', false); }
    g.ell(X(8) + lean, Y(7.5), 5 * k, 5.6 * k, '1', !L.noShade);
    g.ell(X(12.6) + lean, Y(8), 1.3 * k, 1.7 * k, '1', false);
    if (L.hair === 'mohawk') { g.rect(X(7) + lean, Y(0.5), Math.max(2, X(2)), Y(2.5), '4'); g.set(X(7.5) + lean, 0, '4'); }
    if (L.hair === 'spiky') {
      // つんつんに 逆立った かみ（うしろ むきに はねる）
      g.ell(X(8.6) + lean, Y(3.6), 5.2 * k, 2.6 * k, '4', false);
      for (const [x0, y0, x1, y1] of [[3, 3, 1, 0], [5, 2, 4.5, 0], [7.5, 2, 8, 0], [10, 2, 12, 0], [12, 3, 15, 1], [13, 5, 15.5, 4], [13, 7, 15, 8]]) {
        g.line(X(x0) + lean, Y(y0), X(x1) + lean, Y(y1), '4'); g.line(X(x0) + lean + 1, Y(y0), X(x1) + lean, Y(y1) + 1, '4');
      }
      g.line(X(3) + lean, Y(4), X(2) + lean, Y(6), '4');
    }
    if (L.hair === 'long') { g.ell(X(8.6) + lean, Y(3), 4.8 * k, 2 * k, '4', false); g.rect(X(10) + lean, Y(3), X(3), Y(3), '4'); }
    if (L.hair === 'regent') {
      // リーゼント：前に ぐいっと つきだした かみ（つやつや）
      g.ell(X(10.5) + lean, Y(4.6), 4.2 * k, 3.6 * k, '4', false);
      g.ell(X(6) + lean, Y(2.4), 6 * k, 2.4 * k, '4', false);
      g.ell(X(1.4) + lean, Y(2.6), 1.8 * k, 1.9 * k, '4', false);
    }
    if (L.hair === 'curly') {
      for (let i = 0; i < 6; i++) g.ell(X(3.6 + i * 1.75) + lean, Y(2.6 + (i % 2) * 0.6), 1.35 * k, 1.35 * k, '4', false);
      for (let i = 0; i < 4; i++) g.ell(X(9 + i * 1.3) + lean, Y(5 + i * 0.9), 1.3 * k, 1.3 * k, '4', false);
    }
    if (L.cap) { g.rect(X(4) + lean, Y(1.5), X(9), Y(2.5), 'k'); g.rect(X(1.5) + lean, Y(3.6), X(5), Math.max(1, Y(1)), 'k'); }
    else if (L.beanie) { g.ell(X(8.6) + lean, Y(1.6), 3.6 * k, 1.6 * k, 'w', false); }
    else if (!L.hair) g.rect(X(5) + lean, Y(2), X(7), Y(2), 'B');
    g.outline();
    if (L.hair === 'curly') for (let i = 0; i < 6; i += 2) g.set(X(3.2 + i * 1.75) + lean, Y(2.2), 'Y');
    if (L.hair === 'regent') { for (let x = X(2); x <= X(8); x++) g.set(x + lean, Y(1.4), 'd'); g.set(X(1.2) + lean, Y(2), 'd'); }
    // 目・口
    const ey = Y(7);
    const eyes = [[X(4.5) + lean, ey], [X(8) + lean, ey]];
    for (const [ex, yy] of eyes) {
      g.rect(ex, yy, Math.max(1, X(1.6)), Math.max(2, Y(2)), 'w');
      g.rect(ex, yy, Math.max(1, X(0.9)), Math.max(2, Y(2)), 'e');
    }
    const my = Y(10.5);
    if (L.fang) {
      // キバ：大きく あけた口に とがった 白い歯
      g.rect(X(3.5) + lean, my - 1, X(5.5), Y(2.5), 'k');
      for (let x = X(3.5) + lean; x < X(3.5) + lean + X(5.5); x += 2) { g.set(x, my - 1, 'w'); g.set(x + 1, my + Y(2.5) - 2, 'w'); }
      g.set(X(3.5) + lean, my, 'w'); g.set(X(3.5) + lean + X(5.5) - 1, my, 'w');
    } else if (L.mouth === 'open') { g.rect(X(4.5) + lean, my, X(4), Y(2), 'k'); g.rect(X(5) + lean, my + Y(1), X(3), 1, 'R'); }
    else if (L.grin) { g.rect(X(4.5) + lean, my, X(4), 1, 'w'); g.rect(X(4.5) + lean, my + 1, X(4), 1, 'R'); }
    else if (L.hair === 'long') { g.rect(X(5) + lean, my, X(3), 1, 'r'); g.set(X(4.5) + lean, my - 1, 'r'); g.set(X(8) + lean, my - 1, 'r'); }
    else g.rect(X(5) + lean, my, X(3), 1, 'k');
    if (L.freckle) for (const [fx, fy] of [[3.6, 9.4], [8.6, 9.4]]) g.set(X(fx) + lean, Y(fy), 'O');
    if (L.hair === 'spiky') { g.set(X(5) + lean, Y(1), 'Y'); g.set(X(9) + lean, Y(1), 'Y'); g.set(X(13) + lean, Y(3), 'Y'); }
    if (L.tie) {
      // ネクタイ（白い シャツの えりと 赤い ネクタイ）
      g.set(X(7) + lean, Y(13), 'w'); g.set(X(9) + lean, Y(13), 'w');
      g.line(X(8) + lean, Y(13), X(8) + lean, Y(16), 'r');
    }
    if (L.headset) {
      // ヘッドセット（頭の上の わっかと 口もとの マイク）
      g.line(X(4) + lean, Y(3), X(12) + lean, Y(3), 'k');
      g.rect(X(11.5) + lean, Y(6), 2, 3, 'k');
      g.line(X(12) + lean, Y(9), X(8) + lean, Y(11), 'k'); g.set(X(7.5) + lean, Y(11), 'd');
    }
    if (L.coat) {
      // 白衣：えりと 聴診器
      g.line(X(8) + lean, Y(13), X(8) + lean, Y(17), 'g');
      g.set(X(7) + lean, Y(13), 'u'); g.set(X(9) + lean, Y(13), 'u');
      g.line(X(6) + lean, Y(13), X(6) + lean, Y(15), 'k'); g.line(X(10) + lean, Y(13), X(10) + lean, Y(15), 'k');
      g.set(X(7) + lean, Y(16), 'k'); g.set(X(9) + lean, Y(16), 'k'); g.set(X(8) + lean, Y(16), 'd');
    }
    g.rect(X(5) + a, H - 1, X(3), 1, 'k'); g.rect(X(9) - a, H - 1, X(3), 1, 'k');
    return { g, hand: [X(3) + lean, Y(16)], head: [X(8) + lean, Y(1)], back: [X(12), Y(13)], eyes: eyes.map(([x, y]) => [x, y]) };
  }

  function brocoGen(f, k, L) {
    const W = Math.round(17 * k), H = Math.round(19 * k);
    const g = new Grid(W, H);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const cx = W / 2 + lean;
    const sy = Math.round(10 * k);
    g.rect(Math.round(cx - 3 * k), sy, Math.round(6 * k), Math.round(5 * k), (L && L.stem) || 'G');
    for (const [dx, dy, r, c] of [[-4, 6, 3.2, '1'], [0, 4.5, 3.6, '1'], [4, 6, 3.2, '2'], [-2, 8, 3, '2'], [2.5, 8.2, 3, '1']]) g.ell(cx + dx * k, dy * k, r * k, r * 0.9 * k, c, false);
    g.rowIn(sy, 't', Math.round(cx - 3 * k), Math.round(cx + 3 * k));
    g.outline();
    g.set(cx - 2 * k, sy + 2 * k, 'k'); g.set(cx + 1 * k, sy + 2 * k, 'k');
    legs(g, Math.round(cx), sy + Math.round(5 * k) + 1, f, Math.round(2 * k));
    return { g, hand: [Math.round(cx - 4 * k), sy + 2], head: [Math.round(cx), 1], back: [Math.round(cx + 4 * k), sy], eyes: [[Math.round(cx - 2 * k), sy + Math.round(2 * k)], [Math.round(cx + k), sy + Math.round(2 * k)]] };
  }
  function sharkGen(f, k) {
    const W = Math.round(26 * k), H = Math.round(17 * k);
    const g = new Grid(W, H);
    const lean = f === 'hit' ? -1 : 0;
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const X = v => Math.round(v * k) + lean, Y = v => Math.round(v * k);
    g.line(X(10), Y(12), X(10) + a, Y(16), '2'); g.line(X(16), Y(12), X(16) - a, Y(16), '2');
    g.ell(X(12), Y(8.5), 9.5 * k, 4.6 * k, '1');
    g.ell(X(11), Y(10.5), 6.5 * k, 2 * k, 'w', false);
    for (let i = 0; i < Math.round(4 * k); i++) g.line(X(13) + i, Y(4) - i, X(13) + i, Y(5), '1');
    for (let i = 0; i < Math.round(4 * k); i++) g.line(X(21) + i, Y(8) - i - 1, X(21) + i, Y(9) + i, '1');
    g.rect(X(8), Y(4.5), Math.max(2, Math.round(2 * k)), Y(7.5), 't');
    g.outline();
    g.set(X(5), Y(7), 'k');
    g.rect(X(3), Y(10), Math.round(4 * k), 1, 'k');
    for (let i = 0; i < Math.round(4 * k); i += 2) g.set(X(3) + i, Y(10) - 1, 'w');
    return { g, hand: [X(3), Y(10)], head: [X(12), Y(3)], back: [X(16), Y(5)] };
  }

  // 顔の小物（サングラス・メガネ）
  function face(body, kind) {
    const e = body.eyes; if (!e || !kind) return;
    const g = body.g;
    const x0 = Math.min(e[0][0], e[1][0]), x1 = Math.max(e[0][0], e[1][0]), y = e[0][1];
    if (kind === 'sunglasses') {
      g.rect(x0 - 1, y, x1 - x0 + 3, 2, 'k');
      g.set(x0, y, 'w');
    } else if (kind === 'mustache') {
      g.rect(x0 - 1, y + 2, x1 - x0 + 3, 1, 'k'); g.set(x0 - 2, y + 3, 'k'); g.set(x1 + 2, y + 3, 'k');
    } else if (kind === 'megane') {
      for (const [ex, ey] of e) { g.rect(ex - 1, ey - 1, 3, 1, 'k'); g.rect(ex - 1, ey + 2, 3, 1, 'k'); g.set(ex - 1, ey, 'k'); g.set(ex - 1, ey + 1, 'k'); g.set(ex + 1, ey, 'k'); g.set(ex + 1, ey + 1, 'k'); g.set(ex, ey, 'w'); g.set(ex, ey + 1, 'k'); }
    }
  }

  function legs(g, cx, y, f, spread) {
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const l = cx - spread, r = cx + spread - 1;
    g.set(l, y, 'k'); g.set(r, y, 'k');
    g.set(l - a, y + 1, 'k'); g.set(r + a, y + 1, 'k');
    g.set(l - a - 1, y + 2, 'k'); g.set(l - a, y + 2, 'k');
    g.set(r + a, y + 2, 'k'); g.set(r + a + 1, y + 2, 'k');
  }

  // うつゅー人：紫の 大きな あたま・チョコの ツノ・左右で ちがう 目の 色・白い シャツ
  SHAPES.utsuyu = function (f) {
    const g = new Grid(20, 34);
    const o = f === 'hit' ? -1 : f === 'wind' ? 1 : 0, cx = 10 + o, Y = 3;
    // ツノ（チョコの コーン）
    for (let y = 0; y <= 8; y++) { const h = Math.floor(y * 0.42); for (let x = cx - h; x <= cx + h; x++) g.set(x, y, x === cx - h && y > 2 ? 'b' : 'B'); }
    // あたま と 耳
    g.ell(cx, 13 + Y, 8.6, 7.6, '1');
    g.rect(cx - 10, 11 + Y, 2, 4, '2'); g.rect(cx + 8, 11 + Y, 2, 4, '2');
    // くび と シャツ
    g.rect(cx - 2, 21 + Y, 4, 2, '2');
    g.rect(cx - 6, 23 + Y, 12, 5, 'w'); g.rect(cx + 4, 23 + Y, 2, 5, 'g'); g.rowIn(27 + Y, 't');
    g.outline();
    // ツノの つぶつぶ
    g.set(cx, 4, 'Y'); g.set(cx - 1, 6, 'Y'); g.set(cx + 1, 7, 'Y');
    // まゆ
    g.rect(cx - 6, 10 + Y, 3, 1, 'k'); g.rect(cx + 3, 10 + Y, 3, 1, 'k');
    // 目（左は 青・右は 緑）
    g.rect(cx - 7, 12 + Y, 4, 2, 'w'); g.set(cx - 6, 12 + Y, 'C'); g.set(cx - 5, 12 + Y, 'k'); g.set(cx - 6, 13 + Y, 'u'); g.set(cx - 5, 13 + Y, 'C');
    g.rect(cx + 3, 12 + Y, 4, 2, 'w'); g.set(cx + 4, 12 + Y, 'k'); g.set(cx + 5, 12 + Y, 'l'); g.set(cx + 4, 13 + Y, 'l'); g.set(cx + 5, 13 + Y, 'L');
    // はな・ほっぺ・くち
    g.set(cx - 1, 15 + Y, '2'); g.set(cx, 15 + Y, '2');
    g.rect(cx - 8, 15 + Y, 2, 1, 'P'); g.rect(cx + 6, 15 + Y, 2, 1, 'P');
    g.rect(cx - 3, 17 + Y, 6, 1, 'U'); g.set(cx - 3, 18 + Y, 'U'); g.rect(cx - 2, 18 + Y, 4, 1, 'w'); g.set(cx + 2, 18 + Y, 'U'); g.rect(cx - 2, 19 + Y, 4, 1, 'U');
    legs(g, cx, 28 + Y, f, 3);
    return { g, hand: [cx - 6, 24 + Y], head: [cx, 0], back: [cx + 6, 22 + Y] };
  };

  // しんか用の 体
  SHAPES.turret = function (f) {
    // 三脚に のった 砲台まめ（銃身は まえ向き）
    const g = new Grid(24, 23);
    const rec = f === 'hit' ? 1 : 0;
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    g.line(13, 14, 7 + a, 21, 'd'); g.line(13, 14, 19 - a, 21, 'd'); g.line(13, 14, 13, 21, 'd');
    g.rect(9, 13, 8, 2, 'd');
    g.ell(13 + rec, 8, 6.4, 5.6, '1');
    g.rowIn(3, 't'); g.rowIn(4, 't');
    g.outline();
    g.set(10 + rec, 7, 'k'); g.set(10 + rec, 8, 'k'); g.set(13 + rec, 7, 'k'); g.set(13 + rec, 8, 'k');
    // 銃身
    g.rect(0 + rec, 9, 8, 3, 'k'); g.rect(1 + rec, 10, 7, 1, 'g'); g.rect(6 + rec, 8, 3, 5, 'd');
    if (f === 'hit') { g.set(0, 9, 'y'); g.set(0, 11, 'y'); g.set(0, 10, 'o'); }
    for (const [x, y] of [[6, 22], [12, 22], [19, 22]]) g.set(x, y, 'k');
    return { g, hand: [8, 10], head: [13, 2], back: [19, 8], eyes: [[10 + rec, 7], [13 + rec, 7]] };
  };
  SHAPES.turtle = function (f) {
    // 甲らの 亀（五円玉を くわえる）
    const g = new Grid(28, 17);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const lean = f === 'hit' ? -1 : 0;
    for (const [x, ph] of [[9, 1], [12, -1], [18, 1], [21, -1]]) g.rect(x + a * ph, 12, 3, 3, '1');
    g.ell(15 + lean, 8, 9.6, 6, '2');
    g.rect(6 + lean, 12, 19, 1, 'Y');
    for (const [x, y] of [[12, 5], [18, 5], [15, 9], [10, 9], [20, 9]]) g.ell(x + lean, y, 1.8, 1.4, 'B', false);
    g.ell(4 + lean, 9, 3.6, 3, '1');
    g.outline();
    g.set(3 + lean, 8, 'k');
    return { g, hand: [2 + lean, 10], head: [5, 4], back: [19, 3], eyes: [[3 + lean, 8], [3 + lean, 8]] };
  };
  SHAPES.panda = function (f) {
    // たろうきしゃ：スーツの パンダ記者（ネクタイは チームの 色）。手に マイク
    const g = new Grid(30, 32);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const L = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    // あし（くろ）・うしろの うで（スーツの そで）
    g.ell(10 - a, 28, 3.6, 3.4, 'k', false); g.ell(20 + a, 28, 3.6, 3.4, 'k', false);
    g.ell(23 + L, 20, 3, 4.6, 'U', false); g.ell(23 + L, 24.5, 2, 1.6, 'k', false);
    // からだ：スーツ＋白い シャツ＋ネクタイ
    g.ell(15 + L, 20, 9, 8.4, 'U', false);
    for (let y = 12; y <= 20; y++) { const w = Math.max(0, Math.floor((20 - y) / 2)); for (let x = -w; x <= w; x++) g.set(15 + L + x, y, 'w'); }
    g.rect(14 + L, 13, 3, 1, 't'); g.rect(15 + L, 14, 1, 5, 't'); g.set(14 + L, 16, 't'); g.set(16 + L, 16, 't'); g.set(14 + L, 17, 't'); g.set(16 + L, 17, 't');
    g.rect(20 + L, 16, 2, 2, 'w');
    // まえの うで（マイクを もつ）
    if (f === 'hit') { g.ell(5, 18, 4.4, 2.6, 'U', false); g.ell(2, 18, 1.8, 1.8, 'k', false); }
    else { g.ell(7 + L, 20, 3, 4.6, 'U', false); g.ell(6 + L, 24, 2, 1.6, 'k', false); }
    // みみ・あたま
    g.ell(7 + L, 3.8, 2.8, 2.6, 'k', false); g.ell(21 + L, 3.8, 2.8, 2.6, 'k', false);
    g.ell(14 + L, 10, 8.6, 7.4, '1');
    g.outline();
    // 目の まわりの もよう・目・はな
    g.ell(9.5 + L, 10, 2.3, 2, 'k', false); g.ell(16.5 + L, 10, 2.3, 2, 'k', false);
    g.set(9 + L, 10, 'w'); g.set(16 + L, 10, 'w');
    g.rect(12 + L, 13, 3, 1, 'k'); g.set(13 + L, 14, 'k');
    // マイク
    const mx = f === 'hit' ? 0 : 4 + L, my = f === 'hit' ? 14 : 20;
    g.rect(mx, my, 2, 2, 'g'); g.rect(mx + (f === 'hit' ? 1 : 0), my + 2, 1, 2, 'd');
    return { g, hand: [mx, my + 2], head: [14, 0], back: [24, 18], eyes: [[9 + L, 10], [16 + L, 10]] };
  };
  SHAPES.crowman = function (f) {
    // カラス：黒い フードの 人（白い 目・あごひげ・グッ👍）
    const g = new Grid(22, 26);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const L = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    // マント（くろ）
    g.ell(11.5, 20, 8.4, 6, 'k', false);
    g.rect(7 - a, 24, 3, 2, 'k'); g.rect(13 + a, 24, 3, 2, 'k');
    g.rect(14, 19, 3, 2, 't');
    // フード（くろ）＋ ふちの ひかり
    g.ell(11 + L, 10.5, 8.6, 8.8, 'k', false);
    g.outline();
    g.ell(10 + L, 11.5, 5.6, 6, 'd', false);
    // かお（まっくろな 羽毛）
    g.ell(10 + L, 11.8, 4.8, 5.2, 'k', false);
    // 目（白目＋黒目）
    g.rect(6 + L, 9, 3, 2, 'w'); g.set(6 + L, 10, 'k');
    g.rect(11 + L, 9, 3, 2, 'w'); g.set(11 + L, 10, 'k');
    // くちばし（こい はいいろ）＋くち
    g.rect(5 + L, 12, 3, 2, 'd'); g.set(4 + L, 13, 'd'); g.rect(8 + L, 14, 4, 1, 'R');
    // グッ（親指を 立てた 手）
    const hx = f === 'hit' ? 1 : 2 + L;
    g.rect(hx, 17, 3, 3, 'd'); g.rect(hx + 1, 14, 1, 3, 'd');
    g.set(hx - 1, 17, 'k'); g.set(hx - 1, 18, 'k'); g.set(hx - 1, 19, 'k'); g.rect(hx, 20, 3, 1, 'k'); g.set(hx + 3, 17, 'k'); g.set(hx + 3, 18, 'k'); g.set(hx + 3, 19, 'k');
    g.set(hx + 1, 13, 'k'); g.set(hx, 14, 'k'); g.set(hx, 15, 'k'); g.set(hx + 2, 14, 'k'); g.set(hx + 2, 15, 'k');
    return { g, hand: [hx + 1, 18], head: [11, 1], back: [18, 16], eyes: [[7 + L, 10], [12 + L, 10]] };
  };
  SHAPES.strawman = function (f) {
    // イチゴマー：イチゴの あたま＋ムキムキの からだ（こわい 顔に ひっかき傷）
    const g = new Grid(21, 32);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const L = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    // あし
    g.rect(6 - a, 22, 3, 8, '1'); g.rect(12 + a, 22, 3, 8, '1');
    g.rect(5 - a, 30, 4, 1, '2'); g.rect(12 + a, 30, 4, 1, '2');
    // うしろの うで
    g.ell(17 + L, 19, 2.2, 4.6, '2', false);
    // からだ（むね・おなか）
    g.ell(10.5 + L, 18.5, 6.4, 5.2, '1', false);
    g.rect(6, 22, 9, 2, '1'); g.rowIn(23, 't', 6, 15);
    // まえの うで（こぶし）
    if (f === 'hit') { g.ell(3.4, 17, 3.6, 2, '1', false); g.ell(1, 17, 1.6, 1.8, '1', false); }
    else { g.ell(4 + L, 19, 2.2, 4.6, '1', false); g.ell(4 + L, 23.4, 1.8, 1.5, '1', false); }
    // イチゴの あたま（上が ひろく 下が とがる）
    g.ell(10.5 + L, 7.6, 7.8, 5.8, 'r', false);
    for (let y = 12; y <= 15; y++) { const w = Math.round((16 - y) * 1.7); for (let x = -w; x <= w; x++) g.set(Math.round(10.5 + L) + x, y, 'r'); }
    // へた（みどりの はっぱ）
    g.rect(5 + L, 1, 11, 2, 'l'); g.set(4 + L, 2, 'l'); g.set(16 + L, 2, 'l'); g.set(7 + L, 3, 'l'); g.set(13 + L, 3, 'l'); g.rect(10 + L, 0, 1, 2, 'L');
    g.outline();
    // むねと おなかの すじ
    g.rect(10 + L, 15, 1, 3, '2'); g.rect(7 + L, 17, 3, 1, '2'); g.rect(11 + L, 17, 3, 1, '2');
    g.rect(8 + L, 19, 1, 1, '2'); g.rect(12 + L, 19, 1, 1, '2'); g.rect(8 + L, 21, 1, 1, '2'); g.rect(12 + L, 21, 1, 1, '2');
    // たね
    for (const [x, y] of [[14, 5], [17, 7], [15, 11], [12, 13], [6, 4], [9, 3], [12, 3], [16, 9], [8, 13]]) g.set(x + L, y, 'y');
    // こわい 顔（つりあがった 目・ギザギザの 口）
    g.rect(5 + L, 6, 3, 1, 'k'); g.rect(4 + L, 7, 4, 2, 'k'); g.set(6 + L, 7, 'R');
    g.rect(9 + L, 6, 3, 1, 'k'); g.rect(9 + L, 7, 4, 2, 'k'); g.set(10 + L, 7, 'R');
    g.rect(4 + L, 10, 9, 2, 'k'); for (let x = 4; x <= 12; x += 2) g.set(x + L, x % 4 ? 10 : 11, 'r');
    // ひっかき傷
    for (let i = 0; i < 3; i++) g.line(14 + i * 2 + L, 4, 13 + i * 2 + L, 10, 'k');
    return { g, hand: [4 + L, 23], head: [10, 0], back: [17, 16], eyes: [[6 + L, 7], [10 + L, 7]] };
  };
  SHAPES.tripod = function (f) {
    // コロシマスヨTVの 巨大三脚：上に スマホ（赤い 録画ランプ）
    const g = new Grid(26, 64);
    // あし（3本）
    g.line(13, 18, 2, 62, '2'); g.line(13, 18, 3, 62, '2');
    g.line(13, 18, 24, 62, '2'); g.line(13, 18, 23, 62, '2');
    g.line(13, 18, 13, 62, '1'); g.line(12, 18, 12, 62, '1');
    g.rect(9, 40, 8, 2, '1');
    // 雲台
    g.rect(9, 15, 8, 4, '1'); g.rect(11, 12, 4, 3, '2');
    // スマホ（よこ向き）
    g.rect(3, 2, 20, 10, 'k');
    g.outline();
    g.rect(4, 3, 18, 8, 'C'); g.rect(5, 4, 3, 2, 'w'); g.rect(18, 4, 2, 2, 'r');
    g.rect(9, 7, 8, 2, 'c');
    return { g, hand: [13, 14], head: [13, 0], back: [13, 30], eyes: [[13, 6], [13, 6]] };
  };
  SHAPES.dogman = function (f) {
    // けんけん：二本足で 立つ しば犬。チームの 色の Tシャツ（ほねの もよう）に 半ズボン
    const g = new Grid(22, 28);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const L = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    // しっぽ（くるん）
    g.ell(17.5, 18, 2.4, 2.4, '1', false); g.set(17, 18, '2'); g.set(18, 18, '2');
    // あし・半ズボン
    g.rect(8 - a, 23, 3, 4, '1'); g.rect(12 + a, 23, 3, 4, '1');
    g.rect(7 - a, 26, 4, 1, 'w'); g.rect(12 + a, 26, 4, 1, 'w');
    g.rect(7, 21, 9, 3, 'B');
    // うしろの うで・Tシャツ
    g.ell(15.5, 17, 1.8, 3.4, '2', false);
    g.ell(11, 17, 5.4, 5, 't', false);
    g.rect(10, 17, 3, 1, 'w'); g.set(9, 16, 'w'); g.set(9, 18, 'w'); g.set(13, 16, 'w'); g.set(13, 18, 'w');
    // まえの うで
    g.ell(6.5 + L, 17.5, 1.8, 3.2, '1', false);
    // あたま・みみ・マズル
    g.rect(5 + L, 2, 3, 2, '1'); g.set(5 + L, 1, '1'); g.rect(12 + L, 2, 3, 2, '1'); g.set(14 + L, 1, '1');
    g.ell(10 + L, 8, 6.4, 5.6, '1');
    g.ell(6.6 + L, 10.2, 3.2, 2.4, 'w', false);
    g.outline();
    g.set(8 + L, 7, 'k'); g.set(9 + L, 5, 'w'); g.set(4 + L, 9, 'k'); g.set(5 + L, 11, 'k');
    return { g, hand: [6 + L, 20], head: [10, 1], back: [16, 15], eyes: [[8 + L, 7], [8 + L, 7]] };
  };
  SHAPES.brat = function (f) {
    // くそガキまめ：うしろむきの 赤い ぼうし・ほっぺに ばんそうこう・はの かけた にやり
    const g = new Grid(18, 19);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const cx = 9 + lean;
    g.ell(cx, 9, 7, 6.2, '1');
    g.rowIn(6, 't');
    // ぼうし（つばが うしろ）
    g.ell(cx, 3.4, 5.6, 2.6, 'r', false); g.rect(cx + 3, 3, 5, 2, 'r'); g.set(cx - 1, 1, 'w');
    g.outline();
    g.set(cx - 4, 8, 'k'); g.set(cx - 4, 9, 'k'); g.set(cx - 1, 8, 'k'); g.set(cx - 1, 9, 'k');
    g.line(cx - 5, 7, cx - 3, 6, 'k'); g.line(cx - 2, 6, cx, 7, 'k');
    g.rect(cx - 5, 11, 5, 2, 'k'); g.rect(cx - 4, 11, 3, 1, 'w'); g.set(cx - 3, 11, 'k');
    g.rect(cx + 1, 10, 3, 2, 'Y'); g.set(cx + 2, 10, 'O');
    legs(g, cx, 15, f, 3);
    return { g, hand: [cx - 7, 11], head: [cx, 1], back: [cx + 7, 9], eyes: [[cx - 4, 8], [cx - 1, 8]] };
  };
  SHAPES.goldfish = function (f) {
    // ちょっきんぎょ：金魚の ちょきんばこ（せなかに 大豆の 入り口・ひらひらの しっぽ）
    const g = new Grid(26, 18);
    const lean = f === 'hit' ? -1 : 0;
    const sw = f === 'w1' ? 1 : f === 'w0' ? -1 : 0;
    // しっぽ（ひらひら）
    g.ell(21 + lean, 8 + sw, 3.6, 5.4, '2', false); g.ell(23 + lean, 6 + sw, 2.4, 3.2, '2', false); g.ell(23 + lean, 11 + sw, 2.4, 3, '2', false);
    // からだ
    g.ell(11 + lean, 9, 8.4, 6.2, '1');
    // ひれ
    g.ell(12 + lean, 14.5, 2.6, 1.6, '2', false); g.ell(11 + lean, 3, 2.8, 1.4, '2', false);
    g.rowIn(12, 't', 4, 18);
    g.outline();
    // せなかの 入り口・目・口
    g.rect(9 + lean, 4, 5, 1, 'k');
    g.ell(6 + lean, 7.5, 1.6, 1.6, 'w', false); g.set(5 + lean, 7, 'k'); g.set(5 + lean, 8, 'k');
    g.set(3 + lean, 10, 'k'); g.set(4 + lean, 10, 'r');
    for (const [x, y] of [[13, 8], [16, 10], [10, 11]]) g.set(x + lean, y, 'Y');
    return { g, hand: [3 + lean, 10], head: [11, 2], back: [18, 7], eyes: [[5 + lean, 7], [5 + lean, 7]] };
  };
  SHAPES.thaicrab = function (f) {
    // ちょっきー：タイの 金の かんむり（チャダー）を かぶった 小さな カニ。こうらは タイの 旗の しま
    const g = new Grid(28, 24);
    const lean = f === 'hit' ? -1 : 0;
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const up = f === 'hit' || f === 'wind' ? -3 : 0;
    for (const [x0, x1] of [[8, 4], [10, 7], [12, 10], [16, 18], [18, 21], [20, 24]]) g.line(x0, 17, x1 + (x0 < 14 ? -a : a), 22, '2');
    g.ell(14 + lean, 15, 8.4, 4.8, '1');
    for (const [y, c] of [[13, 'w'], [14, 'u'], [15, 'u'], [16, 'w']]) g.rowIn(y, c);
    // うでと はさみ
    g.line(8 + lean, 14, 5, 11 + up, '1'); g.line(20 + lean, 14, 23, 11 + up, '1');
    g.ell(4, 8 + up, 3.4, 2.8, '1', false); g.ell(24, 8 + up, 3.4, 2.8, '1', false);
    g.set(3, 6 + up, '.'); g.set(4, 6 + up, '.'); g.set(24, 6 + up, '.'); g.set(25, 6 + up, '.');
    // 目
    g.line(11 + lean, 11, 11 + lean, 8, 'k'); g.line(16 + lean, 11, 16 + lean, 8, 'k');
    // かんむり（チャダー）
    g.rect(12 + lean, 7, 4, 2, 'y'); g.rect(13 + lean, 4, 2, 3, 'y'); g.set(13 + lean, 2, 'y'); g.set(13 + lean, 3, 'Y'); g.set(14 + lean, 3, 'y'); g.set(13 + lean, 1, 'y');
    g.rowIn(18, 't', 8, 21);
    g.outline();
    g.set(11 + lean, 7, 'w'); g.set(16 + lean, 7, 'w'); g.set(14 + lean, 8, 'r');
    return { g, hand: [4, 9], head: [14, 1], back: [22, 12] };
  };
  SHAPES.safeGhost = function (f) {
    // とびらが あいた ゆうれいの 金庫（中から 大豆が こぼれる。足の かわりに ゆらゆらの しっぽ）
    const g = new Grid(22, 20);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    g.rect(6 + lean, 2, 12, 11, '1');
    g.rect(7 + lean, 3, 10, 9, '2');
    for (const [x, y] of [[9, 7], [12, 8], [14, 6], [10, 10], [15, 10]]) { g.set(x + lean, y, 'y'); g.set(x + lean + 1, y, 'Y'); }
    // あいた とびら（ひだりに ひらく）
    g.rect(1 + lean, 3, 5, 9, '1'); g.rect(2 + lean, 4, 3, 7, '3');
    g.ell(3.5 + lean, 7.5, 1.2, 1.2, 'd', false);
    // ゆうれいの しっぽ
    for (let x = 7; x < 18; x++) { const h = ((x + (f === 'w1' ? 1 : 0)) % 3 === 0) ? 2 : 4; g.rect(x + lean, 13, 1, h, '1'); }
    g.rowIn(2, 't', 6, 18);
    g.outline();
    // かお（ふた の うえ）
    g.set(10 + lean, 4, 'k'); g.set(10 + lean, 5, 'k'); g.set(14 + lean, 4, 'k'); g.set(14 + lean, 5, 'k');
    if (f === 'hit') for (const [x, y] of [[0, 9], [1, 12], [0, 14]]) g.set(x, y, 'y');
    return { g, hand: [1 + lean, 8], head: [12, 1], back: [18, 7], eyes: [[10 + lean, 4], [14 + lean, 4]] };
  };
  SHAPES.unihuman = function (f) {
    // ユニコーン頭の とりたて屋（黒シャツ・サングラス・金の くさり）
    const g = new Grid(20, 31);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    g.line(8, 21, 7 + a, 29, 'd'); g.line(11, 21, 12 - a, 29, 'd');
    g.rect(6 + lean, 14, 8, 8, '2');
    const ax = f === 'hit' ? -3 : 0, ay = f === 'wind' ? -3 : 0;
    g.line(6 + lean, 15, 3 + ax + lean, 19 + ay, '2');
    g.ell(3 + ax + lean, 19.5 + ay, 1.3, 1.3, '1', false);
    // ユニコーンの あたま
    g.ell(10 + lean, 8, 4.4, 4, '1');
    g.ell(5 + lean, 10, 3, 2.4, '1');
    g.line(9 + lean, 12, 10 + lean, 13, '1');
    g.line(8 + lean, 4, 5 + lean, 0, 'y'); g.set(9 + lean, 4, 'y');
    g.set(12 + lean, 3, '1'); g.set(12 + lean, 4, '1');
    [['r', 13, 4], ['y', 14, 6], ['l', 14, 8], ['u', 14, 10], ['V', 13, 12]].forEach(([c, x, y]) => { g.set(x + lean, y, c); g.set(x + lean + 1, y, c); g.set(x + lean, y + 1, c); });
    g.rowIn(21, 't', 6, 14);
    g.outline();
    g.rect(3 + lean, 10, 2, 2, 'p');
    g.rect(5 + lean, 6, 6, 2, 'k'); g.set(6 + lean, 6, 'g');
    g.line(7 + lean, 15, 12 + lean, 17, 'y');
    g.rect(5 + a, 30, 3, 1, 'k'); g.rect(11 - a, 30, 3, 1, 'k');
    return { g, hand: [3 + lean, 19], head: [9 + lean, 0], back: [13, 15] };
  };
  SHAPES.mushman = function (f) {
    // キノコの アフロ頭の 超大型（灰色と みどり。白衣に ゴーグル）
    const g = new Grid(44, 58);
    const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
    g.ell(16 - a, 49, 5, 8, '2', false); g.ell(28 + a, 49, 5, 8, '2', false);
    if (f === 'hit') { g.ell(10, 34, 6, 3.6, '1', false); g.ell(3.6, 35, 3.4, 3.4, '1', false); }
    else if (f === 'wind') { g.ell(8, 27, 3.8, 6.5, '1', false); g.ell(7, 19, 3.6, 3.6, '1', false); }
    else { g.ell(8, 34, 4.4, 7, '1', false); g.ell(7, 43, 3.8, 3.8, '1', false); }
    g.ell(36, 34, 4.4, 7, '1', false); g.ell(37, 43, 3.8, 3.8, '1', false);
    // 白衣の どう
    g.ell(22, 36, 12, 9.5, 'w', false);
    g.rect(15, 42, 15, 4, 'w');
    g.line(22, 28, 22, 45, 'g');
    // かお
    g.ell(22, 22, 8, 6.5, '1', false);
    // キノコの アフロ（もこもこの ふち）
    g.ell(22, 11, 17, 10, '4', false);
    for (let i = 0; i < 9; i++) g.ell(7 + i * 3.8, 19 + (i % 2), 2.4, 2.2, '4', false);
    for (const [x, y, r] of [[13, 7, 2.6], [24, 5, 3], [32, 10, 2.4], [18, 13, 1.8], [29, 15, 1.6]]) g.ell(x, y, r, r * 0.85, '3', false);
    g.rowIn(44, 't', 14, 31);
    g.outline();
    // 目（ぎょろっと）と にやり
    g.rect(15, 20, 4, 3, 'w'); g.rect(16, 21, 2, 2, 'k'); g.rect(24, 20, 4, 3, 'w'); g.rect(25, 21, 2, 2, 'k');
    g.line(14, 18, 19, 19, 'k'); g.line(24, 19, 29, 17, 'k');
    g.rect(17, 26, 9, 2, 'k'); g.rect(18, 26, 7, 1, 'w');
    // フラスコ
    if (f !== 'hit') { g.rect(37, 38, 3, 2, 'g'); g.ell(38.5, 42, 2.6, 2.4, 'G', false); }
    g.rect(11 - a, 57, 9, 1, 'k'); g.rect(24 + a, 57, 9, 1, 'k');
    return { g, hand: [5, 41], head: [22, 0], back: [34, 27] };
  };
  SHAPES.gem = function (f) {
    // ダイヤの 体
    const g = new Grid(20, 22);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const cx = 10 + lean;
    for (let y = 2; y <= 16; y++) {
      const w = y < 6 ? 3 + (y - 2) * 1.6 : Math.max(0, 9.4 - (y - 6) * 0.94);
      for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) g.set(x, y, y < 6 ? '3' : (x < cx ? '1' : '2'));
    }
    g.line(cx - 4, 6, cx, 16, '3'); g.line(cx + 4, 6, cx, 16, '2');
    g.rowIn(6, 't');
    g.outline();
    g.set(cx - 4, 9, 'k'); g.set(cx - 4, 10, 'k'); g.set(cx - 1, 9, 'k'); g.set(cx - 1, 10, 'k');
    g.set(cx - 3, 12, 'k'); g.set(cx - 2, 12, 'k');
    g.set(cx + 2, 3, 'w'); g.set(cx + 3, 4, 'w');
    legs(g, cx, 18, f, 3);
    return { g, hand: [cx - 9, 10], head: [cx, 1], back: [cx + 9, 7], eyes: [[cx - 4, 9], [cx - 1, 9]] };
  };

  // ---- アドベンチャー：ウサヨリッヒ大王の 軍（うさぎ・じゃがいも） ----
  SHAPES.rabbit = function (f, L) {
    // うさぎ擲弾兵（L.king：大王・L.old：老フリッツ）。size が 大きいと 点を ふやして 大きく 描く
    L = L || {};
    const k = (L.size || 1) >= 1.8 ? 2 : 1;
    const q = v => Math.round(v * k);
    const g = new Grid(q(20), q(28));
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const cx = 10 + lean;
    const dot = (x, y, c) => g.rect(q(x), q(y), k, k, c);
    const ell = (x, y, rx, ry, c, sh) => g.ell(x * k, y * k, rx * k, ry * k, c, sh);
    // 耳
    ell(cx - 3, 5.5, 1.7, 5.4, '1', false); ell(cx + 2, 5.5, 1.7, 5.4, '1', false);
    ell(cx - 3, 6, 0.8, 3.8, 'p', false); ell(cx + 2, 6, 0.8, 3.8, 'p', false);
    // からだ（上着の 色 = 4）
    ell(cx, 19.5, 6.2, 5.2, '4', false);
    ell(cx, 13.5, 5.6, 4.8, '1');
    for (let y = q(22); y < q(24); y++) g.rowIn(y, 't');
    // しっぽ
    ell(cx + 6, 20, 1.8, 1.8, 'w', false);
    if (L.king) { g.rect(q(cx - 4), q(8), q(6), q(2), 'y'); dot(cx - 4, 7, 'y'); dot(cx - 1, 7, 'y'); dot(cx + 1, 7, 'y'); dot(cx - 2, 8, 'r'); }
    if (L.old) { g.rect(q(cx - 4), q(16), q(4), k, 'w'); }
    g.outline();
    dot(cx - 3, 12, 'k'); dot(cx - 3, 13, L.old ? 'k' : 'e'); dot(cx, 12, 'k'); dot(cx, 13, L.old ? 'k' : 'e');
    dot(cx - 5, 15, 'p'); dot(cx - 4, 16, 'k');
    dot(cx - 1, 19, 'y'); dot(cx - 1, 21, 'y');
    if (k === 1) legs(g, cx, 25, f, 3);
    else {
      const a = f === 'w0' ? 1 : f === 'w1' ? -1 : 0;
      g.rect(q(cx - 3) - a * 2, q(25), 3, q(3) - 1, 'k'); g.rect(q(cx + 2) + a * 2, q(25), 3, q(3) - 1, 'k');
    }
    return { g, hand: [q(cx - 6), q(19)], head: [q(cx - 1), q(1)], back: [q(cx + 6), q(17)], eyes: [[q(cx - 3), q(12)], [q(cx), q(12)]] };
  };
  SHAPES.potato = function (f) {
    // 植えられた じゃがいも（芽が 出ている）
    const g = new Grid(16, 12);
    const w = f === 'w0' ? 0 : 1;
    g.line(8, 1, 8, 3, 'l'); g.set(7 - w, 1, 'l'); g.set(9, 0, 'l');
    g.ell(8, 7.5, 6.6, 4.2, '1');
    g.outline();
    g.set(5, 6, '2'); g.set(10, 8, '2'); g.set(7, 9, '2'); g.set(12, 6, '2');
    return { g, hand: [3, 7], head: [8, 0], back: [13, 7] };
  };
  SHAPES.potatoMan = function (f) {
    // じゃがいも星人（アンテナつき）
    const g = new Grid(18, 22);
    const lean = f === 'hit' ? -1 : f === 'wind' ? 1 : 0;
    const cx = 9 + lean;
    g.line(cx - 2, 0, cx - 1, 4, 'G'); g.line(cx + 3, 0, cx + 2, 4, 'G');
    g.set(cx - 2, 0, 'r'); g.set(cx + 3, 0, 'r');
    g.ell(cx, 11, 7, 7, '1');
    g.outline();
    g.set(cx - 4, 8, '2'); g.set(cx + 3, 14, '2'); g.set(cx + 4, 9, '2');
    g.ell(cx - 3, 10, 1.4, 1.4, 'w', false); g.ell(cx + 1, 10, 1.4, 1.4, 'w', false);
    g.set(cx - 3, 10, 'k'); g.set(cx + 1, 10, 'k');
    g.rect(cx - 3, 14, 4, 1, 'k');
    legs(g, cx, 18, f, 3);
    return { g, hand: [cx - 7, 12], head: [cx, 1], back: [cx + 7, 10], eyes: [[cx - 3, 10], [cx + 1, 10]] };
  };
  PROPS.flute = { g: P(['...........', '.wwwwwwwwy.', '.wkwkwkwwy.', '.wwwwwwwwy.', '...........']), grip: [8, 2], swing: false };
  PROPS.cane = { g: P(['.....', '.bbb.', '.b.b.', '...b.', '...b.', '...b.', '...b.', '...b.', '...b.', '...b.', '...b.', '.....']), grip: [3, 6], swing: true };
  PROPS.miter = { g: P(['.....', '..y..', '.yyy.', '.yty.', '.yyy.', 'yyyyy', '.....']), grip: [2, 6], at: 'head' };
  PROPS.tricorn = { g: P(['...........', '....kkk....', '..kkkkkkk..', '.kkkyyykkk.', 'kkkkkkkkkkk', '...........']), grip: [5, 5], at: 'head' };
  for (const k of ['flute', 'cane', 'miter', 'tricorn']) { const p = PROPS[k]; p.g.outline(); if (p.swing) { p.s = p.g.rotL(); p.sgrip = [p.grip[1], p.g.w - 1 - p.grip[0]]; } }

  function shapeOf(def) {
    const L = def.look || {};
    let s = L.shape || 'bean';
    if (s === 'bean' && (L.size || 1) < 0.85) s = 'beanS';
    if (s === 'bird' && (L.size || 1) > 1.2) s = 'birdL';
    if (s === 'broco' && (L.size || 1) > 1.25) s = 'brocoL';
    if (s === 'shark' && (L.size || 1) > 1.3) s = 'sharkL';
    if (s === 'human' && (L.size || 1) > 1.3) s = 'humanL';
    if (!SHAPES[s]) s = 'bean';
    return s;
  }

  // 1キャラ1フレームのグリッド（小物込み）
  function build(def, f) {
    const L = def.look || {};
    const body = SHAPES[shapeOf(def)](f, L);
    face(body, L.face);
    const prop = PROPS[L.prop];
    if (!prop) return body;
    const pad = 10;
    const g = new Grid(body.g.w + pad * 2, body.g.h + pad);
    g.blit(body.g, pad, pad);
    const at = prop.at || 'hand';
    const anchor = at === 'head' ? body.head : at === 'back' ? body.back : body.hand;
    const striking = f === 'hit' && prop.swing;
    const pg = striking ? prop.s : prop.g;
    const gr = striking ? prop.sgrip : prop.grip;
    let ox = anchor[0] + pad - gr[0], oy = anchor[1] + pad - gr[1];
    if (at === 'head') oy -= 2;
    if (f === 'wind' && prop.swing) oy -= 2;
    const front = new Grid(g.w, g.h);
    front.blit(pg, ox, oy);
    if (at === 'back') { const bg = new Grid(g.w, g.h); bg.blit(front, 0, 0); bg.blit(body.g, pad, pad); return { g: bg, pad }; }
    g.blit(front, 0, 0);
    return { g, pad };
  }

  // パレット
  function paletteFor(def, team, mode) {
    const L = def.look || {};
    const c1 = snap(L.color || '#f2d27a');
    const c2 = snap(L.color2 || '#c99a3a');
    const pal = Object.assign({}, FIXED, { 1: c1, 2: c2 === c1 ? snap(lighten(c1, -0.3)) : c2, 3: snap(lighten(c1, 0.55)), t: team,
      4: snap(L.color3 || '#503000'), e: L.eye ? snap(L.eye) : '#000000' });
    if (L.hi) pal[3] = snap(L.hi);
    if (mode === 'flash') for (const k in pal) if (k !== 'k') pal[k] = '#fcfcfc';
    if (mode === 'ice') for (const k in pal) if (k !== 'k') pal[k] = k === 't' ? team : '#a4e4fc';
    return pal;
  }

  function toCanvas(g, pal) {
    const cv = document.createElement('canvas');
    cv.width = g.w; cv.height = g.h;
    const c = cv.getContext('2d');
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const v = g.a[y * g.w + x];
      if (v === '.') continue;
      c.fillStyle = pal[v] || '#ff00ff';
      c.fillRect(x, y, 1, 1);
    }
    return cv;
  }

  // 足元の位置（キャンバス内の座標）
  const cache = new Map();
  NV.sprite = function (def, team, f, mode = '') {
    const key = def.id + '|' + team + '|' + f + '|' + mode;
    let s = cache.get(key);
    if (s) return s;
    const b = build(def, f);
    const g = b.g;
    // 足元 = いちばん下の行、中央は本体の中心
    const body = SHAPES[shapeOf(def)]('w0', def.look || {}).g;
    const pad = b.pad || 0;
    s = { cv: toCanvas(g, paletteFor(def, team, mode)), fx: pad + body.w / 2, fy: (b.pad ? pad : 0) + body.h, w: g.w, h: g.h, bodyH: body.h, bodyW: body.w };
    cache.set(key, s);
    return s;
  };

  // ------------------------------------------------------------ いぬ（空に あらわれる 大きな 龍）と 玉
  const skyCache = new Map();
  NV.skyDragon = function (face, phase) {
    // face: -1＝左むき／1＝右むき。phase：からだの うねり（0〜3）
    const key = face + '|' + phase;
    if (skyCache.has(key)) return skyCache.get(key);
    const W = 170, H = 72, g = new Grid(W, H);
    const pts = [];
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push([22 + t * 140, 40 + Math.sin(t * 7.5 + phase * 0.8) * 16 * (0.4 + t * 0.6) - t * 6]);
    }
    for (let i = N; i >= 0; i--) { const r = 8.5 - i * 0.09; g.ell(pts[i][0], pts[i][1], r, r, '1', false); }
    // あし（つめ）
    for (const i of [12, 30]) { const [x, y] = pts[i]; g.line(x, y + 6, x - 3, y + 13, '1'); g.line(x - 3, y + 13, x - 6, y + 13, 'y'); g.line(x - 3, y + 13, x - 3, y + 16, 'y'); }
    // あたま
    const [hx, hy] = pts[0];
    g.ell(hx - 6, hy - 2, 11, 8, '1', false);
    g.rect(hx - 24, hy - 2, 14, 8, '1');
    g.ell(hx - 23, hy + 1, 3, 4, '1', false);
    // つの
    g.line(hx - 4, hy - 9, hx + 2, hy - 20, 'y'); g.line(hx + 2, hy - 20, hx + 6, hy - 22, 'y');
    g.line(hx + 1, hy - 8, hx + 9, hy - 17, 'y'); g.line(hx + 9, hy - 17, hx + 13, hy - 17, 'y');
    g.outline();
    // うろこ・おなか・せびれ
    for (let i = 2; i <= N; i += 2) { const [x, y] = pts[i]; g.set(x, y + 5, '3'); g.set(x + 1, y + 5, '3'); }
    for (let i = 3; i <= N; i += 4) { const [x, y] = pts[i]; g.set(x, y - 8, '2'); g.set(x, y - 9, '2'); g.set(x + 1, y - 8, '2'); }
    for (let i = 5; i <= N; i += 6) { const [x, y] = pts[i]; g.set(x, y - 2, '2'); g.set(x - 1, y - 1, '2'); }
    // 目・はな・口・ひげ
    g.ell(hx - 8, hy - 3, 2.2, 1.8, 'w', false); g.set(hx - 9, hy - 3, 'r'); g.set(hx - 8, hy - 3, 'r');
    g.line(hx - 12, hy - 6, hx - 4, hy - 7, 'k');
    g.set(hx - 23, hy - 1, 'k');
    g.line(hx - 24, hy + 4, hx - 12, hy + 4, 'k');
    g.line(hx - 22, hy + 1, hx - 34, hy - 6, 'w'); g.line(hx - 34, hy - 6, hx - 40, hy - 3, 'w');
    g.line(hx - 21, hy + 3, hx - 32, hy + 10, 'w'); g.line(hx - 32, hy + 10, hx - 38, hy + 9, 'w');
    // しっぽの さき
    const [tx, ty] = pts[N];
    g.ell(tx + 5, ty, 3, 4, '2', false);
    let out = g;
    if (face > 0) { out = new Grid(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out.a[y * W + (W - 1 - x)] = g.a[y * W + x]; }
    const pal = Object.assign({}, FIXED, { 1: '#58d854', 2: '#00a800', 3: '#b8f818', 4: '#005800', t: '#fcfcfc', e: '#000000' });
    const cv = toCanvas(out, pal);
    skyCache.set(key, cv);
    return cv;
  };
  let orbCv = null;
  NV.orbSprite = function () {
    if (orbCv) return orbCv;
    const g = new Grid(9, 9);
    g.ell(4, 4, 3.6, 3.6, 'o', false);
    g.outline();
    g.set(5, 5, 'O'); g.set(6, 4, 'O'); g.set(4, 6, 'O'); g.set(5, 6, 'O'); g.set(6, 5, 'O');
    g.set(3, 2, 'w'); g.set(2, 3, 'w'); g.set(3, 3, 'Y');
    orbCv = toCanvas(g, FIXED);
    return orbCv;
  };

  // ------------------------------------------------------------ 本拠地
  const baseCache = new Map();
  // style：'castle' 城 ／ 'building' ビル ／ 'tree' 木 ／ 'tower' タワー
  NV.baseSprite = function (team, roof, style) {
    style = style || 'castle';
    const key = team + '|' + (roof || '') + '|' + style;
    if (baseCache.has(key)) return baseCache.get(key);
    const g = new Grid(56, 74);
    const stone = () => {
      for (let y = 52; y < 74; y++) { const inset = Math.floor((y - 52) * -0.3 + 7); g.rect(inset, y, 56 - inset * 2, 1, 'd'); }
      for (let y = 55; y < 74; y += 4) for (let x = (y % 8 ? 6 : 10); x < 50; x += 8) g.set(x, y, 'g');
    };
    const flag = (x, top) => { g.line(x, top + 10, x, top, 'B'); g.rect(x - 7, top, 7, 5, 't'); };
    if (style === 'building') {
      // ビル：まどが ならんだ 四角い 建物と 屋上の アンテナ
      for (let y = 66; y < 74; y++) g.rect(6, y, 44, 1, 'd');
      g.rect(10, 14, 36, 52, 'g');
      g.rect(10, 14, 36, 3, '4');
      for (let y = 20; y < 58; y += 7) for (let x = 13; x < 43; x += 7) { g.rect(x, y, 5, 4, 'C'); g.set(x, y, 'w'); }
      g.rect(23, 58, 10, 8, 'k'); g.rect(24, 59, 3, 7, 'c'); g.rect(29, 59, 3, 7, 'c');
      g.rect(10, 56, 36, 1, '4');
      g.line(38, 14, 38, 6, 'd'); g.set(38, 5, 'r');
      flag(18, 2);
      g.outline();
      g.rect(10, 65, 36, 1, 'k');
    } else if (style === 'tree') {
      // 木：大きな 木の みきに ドアと まど（ツリーハウス）
      g.ell(28, 72, 26, 5, 'L', false);
      g.rect(20, 36, 16, 34, 'b'); g.rect(17, 64, 22, 6, 'b');
      for (let y = 40; y < 66; y += 5) g.set(22 + (y % 3), y, 'B'), g.set(32 - (y % 2), y + 2, 'B');
      g.rect(24, 56, 8, 10, 'B'); g.ell(28, 56, 4, 2, 'B', false);
      g.ell(28, 22, 24, 15, '4', false); g.ell(14, 30, 11, 8, '4', false); g.ell(42, 30, 11, 8, '4', false); g.ell(28, 12, 15, 9, '4', false);
      g.rect(25, 44, 6, 5, 'y'); g.line(28, 44, 28, 48, 'B');
      flag(29, 0);
      g.outline();
      for (const [x, y] of [[16, 22], [34, 14], [40, 26], [22, 32], [30, 26]]) { g.set(x, y, 'w'); g.set(x + 1, y + 1, 'L'); }
    } else if (style === 'tower') {
      // タワー：ほそくて 高い 塔と 展望台
      for (let y = 64; y < 74; y++) { const inset = Math.floor((y - 64) * -0.5 + 10); g.rect(inset, y, 56 - inset * 2, 1, 'd'); }
      for (let y = 22; y < 64; y++) { const w = Math.round(5 + (y - 22) * 0.22); g.rect(28 - w, y, w * 2, 1, 'g'); }
      for (let y = 26; y < 64; y += 6) { const w = Math.round(5 + (y - 22) * 0.22); g.rect(28 - w, y, w * 2, 1, '4'); }
      g.rect(14, 18, 28, 7, '4'); g.rect(16, 20, 24, 3, 'C'); for (let x = 18; x < 40; x += 4) g.set(x, 21, 'w');
      g.rect(18, 15, 20, 3, 'w');
      g.rect(25, 56, 6, 8, 'B');
      g.line(28, 15, 28, 3, 'd'); g.set(28, 2, 'r');
      flag(36, 4);
      g.outline();
    } else {
      stone();
      // 建物
      g.rect(12, 30, 32, 22, 'w');
      g.rect(24, 40, 8, 12, 'B');
      g.rect(15, 34, 4, 4, 'k'); g.rect(37, 34, 4, 4, 'k');
      // 屋根
      for (let i = 0; i < 9; i++) g.rect(6 + i, 30 - i, 44 - i * 2, 1, '4');
      for (let i = 0; i < 8; i++) g.rect(15 + i, 20 - i, 26 - i * 2, 1, '4');
      g.rect(14, 21, 28, 1, 'w');
      g.ell(28, 16, 4, 3, 'y', false);
      // 旗
      g.line(28, 12, 28, 2, 'B');
      g.rect(21, 2, 7, 5, 't');
      g.outline();
      // 影の線
      g.rect(12, 51, 32, 1, 'k');
    }
    const pal = Object.assign({}, FIXED, { t: team, 4: roof ? snap(roof) : team });
    const s = { cv: toCanvas(g, pal), w: g.w, h: g.h };
    baseCache.set(key, s);
    return s;
  };

  // 小さなアイコン
  const ICONS = {
    bean: P(['.......', '..yyy..', '.yyYyy.', '.yyyyy.', '..yyy..', '.......']),
    up: P(['.....', '..r..', '.rrr.', '..r..', '..r..', '.....']),
    slow: P(['......', '.vvv..', '.v.v..', '.vvvV.', '.VVVVV', '......']),
    stop: P(['.....', '.ccc.', '.cwc.', '.ccc.', '.....']),
    weak: P(['.....', '..V..', '..V..', '.VVV.', '..V..', '.....']),
    heal: P(['.....', '..l..', '.lll.', '..l..', '.....']),
    copy: P(['.....', '..P..', '.PwP.', '..P..', '.....']),
    // とうしさき（努力値）
    sword: P(['........', '.....ww.', '....wgw.', '...wgw..', '.bbgw...', '..bb....', '.b..b...', '........']),
    shield: P(['........', '.wwwwww.', '.wuuuuw.', '.wuCCuw.', '.wuuuuw.', '..wuuw..', '...ww...', '........']),
    clock: P(['........', '.bbbbbb.', '..yyyy..', '...yy...', '...cc...', '..cyyc..', '.bbbbbb.', '........']),
    dash: P(['........', '.G..G...', '..G..G..', '...G..G.', '..G..G..', '.G..G...', '........']),
    bolt: P(['........', '....oo..', '...oo...', '..ooooo.', '....oo..', '...oo...', '..oo....', '........']),
    sprout: P(['........', '.ll..ll.', '..lLLl..', '...LL...', '...L....', '..bbbb..', '.bBBBBb.', '........']),
    coin: P(['........', '.r......', 'rrr.yy..', '.r.yYyy.', '...yyyy.', '....yy..', '........']),
    heart: P(['........', '.rr.rr..', 'rwrrrrr.', 'rrrrrrr.', '.rrrrr..', '..rrr...', '...r....', '........']),
    tag: P(['........', '..yyyyy.', '.yyyyyy.', 'yykyyyy.', '.yyyyyy.', '..yyyyy.', '........', '........']),
    wall: P(['........', '.ggdggd.', '.dddddd.', '.gdggdg.', '.dddddd.', '.ggdggd.', '........', '........']),
    fist: P(['........', '..ssss..', '.sssssk.', '.ssssss.', '.sssss..', '..sss...', '..ooo...', '........']),
    wrench: P(['........', '.g...g..', '.gg.gg..', '..ggg...', '...g....', '...g....', '...g....', '........']),
    bag: P(['........', '...bb...', '..yyyy..', '.yyYyyy.', '.yyyyyy.', '.yyyyyy.', '..yyyy..', '........']),
  };
  for (const k in ICONS) ICONS[k].outline();
  const iconCache = {};
  NV.icon = function (name) {
    if (!iconCache[name]) { const g = ICONS[name]; iconCache[name] = { cv: toCanvas(g, FIXED), w: g.w, h: g.h }; }
    return iconCache[name];
  };
  // とうしさきの アイコン（DOM 用。ドットを 整数倍に）
  NV.evIcon = function (key, size = 16) {
    const ic = NV.icon((NV.EV[key] || NV.EV.wallet).icon);
    const cv = document.createElement('canvas');
    cv.className = 'px evic';
    cv.width = cv.height = size;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const k = Math.max(1, Math.floor(size / Math.max(ic.w, ic.h)));
    c.drawImage(ic.cv, Math.floor((size - ic.w * k) / 2), Math.floor((size - ic.h * k) / 2), ic.w * k, ic.h * k);
    return cv;
  };

  // DOM 用アイコン（ドットを整数倍に拡大）
  // 城のアイコン（屋根が城の色・旗がチームの色）
  NV.castleIcon = function (cs, size = 48, teamIdx = 0) {
    const sp = NV.baseSprite(NV.TEAM_COL[teamIdx], cs.color, cs.style);
    const cv = document.createElement('canvas');
    cv.className = 'px';
    cv.width = cv.height = size;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const k = Math.min(size / sp.w, size / sp.h);
    c.drawImage(sp.cv, (size - sp.w * k) / 2, (size - sp.h * k) / 2, sp.w * k, sp.h * k);
    return cv;
  };

  NV.portrait = function (def, size = 64, teamIdx = 0) {
    const img = NV.Assets && NV.Assets.unitImg(def.id, 'icon');
    const cv = document.createElement('canvas');
    cv.className = 'px';
    if (img) {
      cv.width = cv.height = size;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      const cfg = NV.Assets.unitCfg(def.id) || {};
      const fr = cfg.icon ? 1 : (cfg.frames || 1);
      const sw = img.width / fr, sh = img.height;
      const k = Math.min(size / sw, size / sh);
      c.drawImage(img, 0, 0, sw, sh, (size - sw * k) / 2, (size - sh * k) / 2, sw * k, sh * k);
      return cv;
    }
    const sp = NV.sprite(def, NV.TEAM_COL[teamIdx], 'w0');
    // どのキャラも同じ倍率で描く（小さいキャラは小さく見える）
    const k = Math.max(1, Math.floor(size / 20));
    const box = Math.max(sp.bodyW, sp.bodyH + 2);
    const dk = box * k > size ? Math.min(k, size / box) : k;
    cv.width = size; cv.height = size;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const dx = Math.round(size / 2 - sp.fx * dk), dy = Math.round(size - 2 - sp.fy * dk);
    c.drawImage(sp.cv, dx, dy, Math.round(sp.w * dk), Math.round(sp.h * dk));
    return cv;
  };
})(window);
