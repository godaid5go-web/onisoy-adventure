/* =========================================================================
 *  タイトル画面：たからの 地図（チュンヤス山脈 → オニソイ川 → アワニ湾 → オニソ遺跡）
 *  ひくい 解像度で ドット絵の 地図を かいて、拡大して はる。文字だけ ふつうの 解像度。
 * ========================================================================= */
(function (G) {
  const NV = G.NV;
  const LW = 256;                       // 地図の よこの ドット数
  const INK = '#5a3412', INK2 = '#3a2410', PAPER = '#e8d29c';
  let cv = null, ctx = null, lo = null, lc = null, base = null, W = 0, H = 0, LH = 0, t = 0, walker = null, route = null;

  // かんたんな 乱数（毎回 おなじ 地図に なるように）
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const P = (x, y) => [Math.round(x * LW), Math.round(y * LH)];

  // なめらかな 道すじ（点を つないで こまかく する）
  function smooth(pts, n) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const u = k / n, u2 = u * u, u3 = u2 * u;
        out.push([0, 1].map(j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u3)));
      }
    }
    out.push(pts[pts.length - 1]);
    // 長さで ならす
    let L = 0; const acc = [0];
    for (let i = 1; i < out.length; i++) { L += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); acc.push(L); }
    return { pts: out, acc, L };
  }
  function at(r, d) {
    d = Math.max(0, Math.min(r.L, d));
    let i = 1; while (i < r.acc.length - 1 && r.acc[i] < d) i++;
    const a = r.acc[i - 1], b = r.acc[i], f = b > a ? (d - a) / (b - a) : 0;
    const p = r.pts[i - 1], q = r.pts[i];
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  }

  function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
  function tri(c, cx, by, w, h, fill, shade, snow) {
    // 山：ドットで 三角を ぬる（右がわは かげ）
    for (let y = 0; y < h; y++) {
      const half = Math.round((y + 1) / h * w / 2);
      const yy = by - h + y;
      px(c, cx - half, yy, half, 1, fill);
      px(c, cx, yy, half, 1, shade);
      if (snow && y < h * 0.28) { px(c, cx - half, yy, half * 2, 1, y < h * 0.2 || (y & 1) ? '#fcfcfc' : '#dcdcdc'); }
      px(c, cx - half - 1, yy, 1, 1, INK); px(c, cx + half, yy, 1, 1, INK);
    }
    px(c, cx - Math.round(w / 2) - 1, by, Math.round(w) + 2, 1, INK);
  }
  function tree(c, x, y, r) {
    px(c, x, y + 2, 1, 2, '#6a4420');
    px(c, x - 1, y - 1, 3, 3, '#3c7c28'); px(c, x - 2, y, 5, 2, '#3c7c28'); px(c, x - 1, y - 1, 1, 1, '#68a838');
  }

  function buildBase() {
    const c = base.getContext('2d'), R = rng(20261223);
    c.imageSmoothingEnabled = false;
    // 机（地図の うら）
    px(c, 0, 0, LW, LH, '#2a180a');
    // 羊皮紙：ふちを ぎざぎざに
    for (let y = 0; y < LH; y++) {
      const l = 2 + Math.floor(R() * 3), r = 2 + Math.floor(R() * 3);
      px(c, l, y, LW - l - r, 1, PAPER);
    }
    for (let x = 0; x < LW; x++) {
      const tp = Math.floor(R() * 3), bt = Math.floor(R() * 3);
      px(c, x, 0, 1, 2 + tp, '#2a180a'); px(c, x, LH - 2 - bt, 1, 2 + bt, '#2a180a');
    }
    // しみ と ざらざら
    for (let i = 0; i < 26; i++) {
      const x = R() * LW, y = R() * LH, rr = 3 + R() * 9;
      c.fillStyle = 'rgba(160,110,50,0.10)';
      c.beginPath(); c.ellipse(x, y, rr, rr * (0.6 + R() * 0.6), 0, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < LW * LH * 0.06; i++) px(c, R() * LW, R() * LH, 1, 1, R() < 0.5 ? 'rgba(150,100,40,0.18)' : 'rgba(255,245,215,0.35)');
    // ふちの こげ
    for (let k = 0; k < 6; k++) {
      c.strokeStyle = `rgba(110,60,20,${0.22 - k * 0.03})`; c.lineWidth = 1;
      c.strokeRect(4 + k + 0.5, 3 + k + 0.5, LW - 9 - 2 * k, LH - 7 - 2 * k);
    }

    // ---- アワニ湾（右下の 海） ----
    c.fillStyle = '#4c8cc8';
    c.beginPath();
    const bay = [[0.56, 1.02], [0.58, 0.90], [0.64, 0.84], [0.72, 0.83], [0.80, 0.86], [0.90, 0.83], [0.97, 0.86], [1.02, 1.02]];
    bay.forEach((p, i) => { const q = P(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
    c.closePath(); c.fill();
    c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
    // ---- オニソイ川（山から 湾へ） ----
    const riv = smooth([P(0.16, 0.42), P(0.20, 0.62), P(0.17, 0.78), P(0.26, 0.90), P(0.40, 0.88), P(0.50, 0.93), P(0.60, 0.90)], 10);
    for (const w of [[5, INK], [4, '#4c8cc8'], [1, '#9cc8f0']]) {
      c.strokeStyle = w[1]; c.lineWidth = w[0]; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); riv.pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
    }
    // ---- チュンヤス山脈（左） ----
    const mts = [[0.09, 0.56, 26, 22, 0], [0.20, 0.50, 30, 26, 0], [0.145, 0.46, 40, 38, 1], [0.05, 0.72, 20, 15, 0], [0.24, 0.68, 22, 16, 0], [0.12, 0.70, 18, 12, 0]];
    for (const m of mts) { const q = P(m[0], m[1]); tri(c, q[0], q[1], m[2], m[3], '#b88c50', '#8c6430', true); }
    // 頂上の はた
    { const q = P(0.145, 0.46); const top = q[1] - 38; px(c, q[0], top - 7, 1, 7, INK2); px(c, q[0] + 1, top - 7, 4, 3, '#d82800'); }
    // 森
    for (let i = 0; i < 14; i++) { const q = P(0.03 + R() * 0.24, 0.76 + R() * 0.10); tree(c, q[0], q[1]); }
    for (let i = 0; i < 6; i++) { const q = P(0.30 + R() * 0.2, 0.80 + R() * 0.05); tree(c, q[0], q[1]); }
    // ---- オニソ遺跡（右） ----
    {
      const q = P(0.87, 0.60), x0 = q[0] - 16, y0 = q[1];
      px(c, x0 - 2, y0, 36, 3, '#8c8c8c'); px(c, x0 - 2, y0 + 3, 36, 1, INK);
      for (let i = 0; i < 5; i++) {
        const hh = [16, 20, 9, 20, 14][i];
        px(c, x0 + i * 7, y0 - hh, 4, hh, '#bcbcbc'); px(c, x0 + i * 7 + 3, y0 - hh, 1, hh, '#8c8c8c');
        px(c, x0 + i * 7 - 1, y0 - hh - 1, 6, 1, INK);
      }
      // くずれた 屋根
      c.fillStyle = '#a8a8a8'; c.beginPath(); c.moveTo(x0 - 3, y0 - 21); c.lineTo(x0 + 12, y0 - 30); c.lineTo(x0 + 22, y0 - 24); c.lineTo(x0 + 14, y0 - 22); c.closePath(); c.fill();
      c.strokeStyle = INK; c.stroke();
      // たおれた 柱
      px(c, x0 + 26, y0 + 6, 12, 3, '#bcbcbc'); px(c, x0 + 26, y0 + 9, 12, 1, INK);
    }
    // ---- コンパス（右上） ----
    {
      const q = P(0.93, 0.17);
      c.strokeStyle = INK; c.lineWidth = 1;
      c.beginPath(); c.arc(q[0] + 0.5, q[1] + 0.5, 9, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#d82800'; c.beginPath(); c.moveTo(q[0] + 0.5, q[1] - 12); c.lineTo(q[0] + 3, q[1] + 0.5); c.lineTo(q[0] - 2, q[1] + 0.5); c.closePath(); c.fill();
      c.fillStyle = INK; c.beginPath(); c.moveTo(q[0] + 0.5, q[1] + 13); c.lineTo(q[0] + 3, q[1] + 0.5); c.lineTo(q[0] - 2, q[1] + 0.5); c.closePath(); c.fill();
      px(c, q[0] - 12, q[1], 25, 1, INK);
    }
    // ---- 探検の 道（ふもと → 頂上 → 川ぞい → 湾 → 遺跡） ----
    route = smooth([P(0.04, 0.93), P(0.08, 0.80), P(0.11, 0.62), P(0.145, 0.36), P(0.20, 0.58), P(0.23, 0.80), P(0.33, 0.95), P(0.48, 0.97), P(0.62, 0.95), P(0.74, 0.92), P(0.80, 0.80), P(0.87, 0.67)], 12);
  }

  function setup() {
    cv = document.getElementById('tmap'); if (!cv) return false;
    ctx = cv.getContext('2d');
    lo = document.createElement('canvas'); lc = lo.getContext('2d');
    base = document.createElement('canvas');
    const R = rng(7);
    walker = { ids: ['sankyoudai', 'kabemame', 'aoraji'].filter(id => NV.UNIT_INDEX && NV.UNIT_INDEX[id]), pics: null, R };
    return true;
  }
  function resize() {
    // 画面が 90度 まわっていても、まわす まえの 大きさで かく
    const rw = cv.offsetWidth, rh = cv.offsetHeight, dpr = Math.min(2, G.devicePixelRatio || 1);
    if (!rw || !rh) return false;
    const w = Math.round(rw * dpr), h = Math.round(rh * dpr);
    if (w === W && h === H) return true;
    W = cv.width = w; H = cv.height = h;
    LH = Math.max(90, Math.round(LW * h / w));
    lo.width = base.width = LW; lo.height = base.height = LH;
    buildBase();
    return true;
  }

  function label(text, x, y, size, col) {
    const k = W / LW;
    ctx.font = `${Math.round(size * k)}px "DotGothic16", "MS Gothic", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, k * 1.4); ctx.strokeStyle = 'rgba(240,222,170,0.9)';
    ctx.strokeText(text, x * W, y * H);
    ctx.fillStyle = col || INK2; ctx.fillText(text, x * W, y * H);
  }

  function draw(dt) {
    if (!cv && !setup()) return;
    if (!resize()) return;
    t += dt;
    lc.imageSmoothingEnabled = false;
    lc.drawImage(base, 0, 0);
    // 道の 点線（すこしずつ ながれる）
    const off = (t * 6) % 6;
    for (let d = off; d < route.L; d += 6) { const p = at(route, d); px(lc, p[0], p[1], 2, 2, '#b82000'); }
    // 湾の なみ
    for (let i = 0; i < 9; i++) {
      const x = (0.62 + (i % 5) * 0.075) * LW + Math.sin(t * 1.3 + i) * 2, y = (0.90 + Math.floor(i / 5) * 0.05) * LH;
      px(lc, x, y, 3, 1, '#c8e4fc'); px(lc, x + 1, y - 1, 1, 1, '#c8e4fc');
    }
    // 海の かいぶつ（ときどき 顔を だす）
    {
      const s = Math.sin(t * 0.9), x = 0.70 * LW, y = 0.955 * LH;
      if (s > 0) {
        const h = Math.round(s * 5);
        px(lc, x, y - h, 3, h, '#38a838'); px(lc, x + 1, y - h, 1, 1, '#fcfcfc');
        px(lc, x + 6, y - Math.round(h * 0.6), 3, Math.round(h * 0.6), '#38a838');
        px(lc, x + 11, y - Math.round(h * 0.3), 2, Math.round(h * 0.3), '#38a838');
      }
    }
    // たからの ×（ちかちか）
    {
      const q = P(0.87, 0.70);
      const col = Math.floor(t * 3) % 2 ? '#d82800' : '#a81000';
      for (let i = -4; i <= 4; i++) { px(lc, q[0] + i, q[1] + i, 2, 2, col); px(lc, q[0] + i, q[1] - i, 2, 2, col); }
    }
    // 雲の かげ
    for (let i = 0; i < 3; i++) {
      const x = ((t * 3 + i * 97) % (LW + 60)) - 30, y = (0.18 + i * 0.22) * LH;
      lc.fillStyle = 'rgba(80,50,20,0.07)'; lc.beginPath(); lc.ellipse(x, y, 22, 7, 0, 0, Math.PI * 2); lc.fill();
    }
    // 探検たい：道を すすむ（足あとを のこす）
    if (!walker.pics && NV.portrait && walker.ids.length) walker.pics = walker.ids.map(id => NV.portrait(NV.UNIT_INDEX[id], 14));
    const loop = 26, prog = (t % loop) / loop * (route.L + 40);
    for (let d = Math.max(0, prog - 60); d < Math.min(prog, route.L); d += 3) { const p = at(route, d); px(lc, p[0] - 1, p[1] + 2, 1, 1, 'rgba(90,52,18,0.55)'); }
    if (walker.pics) walker.pics.forEach((pic, i) => {
      const d = prog - i * 13; if (d < 0 || d > route.L) return;
      const p = at(route, d), bob = Math.abs(Math.sin(t * 8 + i)) * 2;
      lc.drawImage(pic, Math.round(p[0] - 7), Math.round(p[1] - 13 - bob));
    });
    // 拡大して はる
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lo, 0, 0, LW, LH, 0, 0, W, H);
    // 地名
    label('チュンヤス山脈', 0.145, 0.27, 5.2);
    label('オニソイ川', 0.47, 0.875, 4.6, '#204c88');
    label('アワニ湾', 0.68, 0.955, 4.6, '#204c88');
    label('オニソ遺跡', 0.87, 0.36, 5.2);
    label('ふもと', 0.065, 0.955, 4);
  }

  NV.TitleMap = { draw };
})(window);
