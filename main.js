/* =========================================================================
 *  画面の流れ・入力・ゲームループ
 *  タイトル → (CPU / オンライン) → 編成 → バトル → 結果 → タイトル
 * ========================================================================= */
(function (G) {
  const NV = G.NV, C = NV.CONFIG;
  const $ = id => document.getElementById(id);
  const root = $('root');
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('onisoi.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('onisoi.' + k, JSON.stringify(v)); } catch (e) { /* なし */ } },
  };
  const S = NV.Sound;
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ------------------------------------------------------------ 画面の向き
  let rotated = false, RW = 800, RH = 400;
  function layout() {
    const vw = G.innerWidth, vh = G.innerHeight;
    rotated = vh > vw;
    RW = rotated ? vh : vw; RH = rotated ? vw : vh;
    root.style.width = RW + 'px'; root.style.height = RH + 'px';
    root.style.transform = rotated ? `translateX(${vw}px) rotate(90deg)` : 'none';
    root.style.fontSize = Math.max(13, Math.min(24, Math.round(Math.min(RH * 0.041, RW * 0.021)))) + 'px';
    requestAnimationFrame(sizeCanvases);
  }
  function toLocal(e) { return rotated ? { x: e.clientY, y: G.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }
  function localRect(node) {
    let x = 0, y = 0, n = node;
    while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return { x, y, w: node.offsetWidth, h: node.offsetHeight };
  }

  // ------------------------------------------------------------ 状態
  const app = {
    screen: 'title',
    party: store.get('party', NV.PRESETS[0].units.slice()),
    cpuLv: store.get('cpuLv', 1),
    cpuArch: store.get('cpuArch', 'random'),
    cpuDeck: store.get('cpuDeck', null), // カスタム：あいての デッキ（{ name, units, castle }）
    filter: 'all',
    detail: null,
    mode: null,       // 'cpu' | 'host' | 'guest'
    net: null,
    code: null,
    ready: false,
    B: null,          // バトル中の情報
  };
  app.party = [...new Set(app.party.map(NV.fixId))].filter(id => NV.UNIT_INDEX[id]).slice(0, 5);
  app.castle = store.get('castle', NV.PRESETS[0].castle);
  if (!NV.CASTLE_INDEX[app.castle]) app.castle = 'futsuu';
  const castleOk = id => NV.CASTLE_INDEX[id] ? id : 'futsuu';
  app.showNames = store.get('showNames', false);
  app.adv = store.get('adv', false); // くわしいステータス（上級者むけ）

  // ------------------------------------------------------------ プレイヤー名・成績・ランキング
  // 自分の成績は自分の端末が持つ。対戦のたびに相手と「知っている人の成績」を交換して、ランキングに反映する。
  const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 8);
  const PK = G.NV_PROFILE_KEY || 'profile'; // テストで2タブを別人にするため
  const prof = Object.assign({ id: Math.random().toString(36).slice(2, 10), name: '', w: 0, l: 0, d: 0, cw: 0, cl: 0, t: 0 }, store.get(PK, {}));
  store.set(PK, prof);
  const KK = PK === 'profile' ? 'known' : PK + '.known';
  let known = store.get(KK, {});
  const saveProf = () => { prof.t = Date.now(); store.set(PK, prof); };
  const myName = () => prof.name || 'ななしさん';
  function publicProf() { return { id: prof.id, name: myName(), w: prof.w, l: prof.l, d: prof.d, t: prof.t }; }
  function mergeKnown(list) {
    let changed = false;
    for (const r of list || []) {
      if (!r || typeof r.id !== 'string' || r.id === prof.id || r.id.length > 12) continue;
      const rec = { id: r.id, name: cleanName(r.name) || 'ななしさん', w: r.w | 0, l: r.l | 0, d: r.d | 0, t: +r.t || 0 };
      const old = known[rec.id];
      if (!old || rec.t >= old.t) { known[rec.id] = rec; changed = true; }
    }
    if (changed) {
      const ids = Object.keys(known).sort((a, b) => known[b].t - known[a].t).slice(0, 40);
      const k2 = {}; for (const id of ids) k2[id] = known[id]; known = k2;
      store.set(KK, known);
    }
  }
  function knownList() { return Object.values(known).sort((a, b) => b.t - a.t).slice(0, 12); }

  // ---- デッキ登録（じぶんの デッキ と、オンラインで もらった かぞくの デッキ） ----
  const DK = PK === 'profile' ? 'decks' : PK + '.decks';
  const FK = PK === 'profile' ? 'fdecks' : PK + '.fdecks';
  let myDecks = store.get(DK, []);
  let famDecks = store.get(FK, {});
  const okDeck = d => d && Array.isArray(d.u) && d.u.length >= 1 && d.u.length <= 5 && d.u.every(id => NV.UNIT_INDEX[NV.fixId(id)] && !NV.UNIT_INDEX[NV.fixId(id)].hidden);
  function mergeDecks(list, by) {
    if (!Array.isArray(list)) return;
    let changed = false;
    for (const d of list.slice(0, 8)) {
      if (!okDeck(d) || typeof d.i !== 'string' || myDecks.some(m => m.id === d.i)) continue;
      const old = famDecks[d.i];
      if (old && old.t >= d.t) continue;
      famDecks[d.i] = { id: d.i, by: String(by || '？').slice(0, 8), name: String(d.n || '').slice(0, 12), note: String(d.c || '').slice(0, 40), units: d.u.map(NV.fixId), castle: NV.CASTLE_INDEX[d.k] ? d.k : 'futsuu', t: +d.t || Date.now() };
      changed = true;
    }
    if (changed) {
      const ids = Object.keys(famDecks).sort((a, b) => famDecks[b].t - famDecks[a].t).slice(0, 30);
      const f2 = {}; for (const id of ids) f2[id] = famDecks[id]; famDecks = f2;
      store.set(FK, famDecks);
    }
  }
  // ---- たたかった デッキの りれき（試合の たびに じどうで きろく。同じ くみあわせは まとめて 戦績を たす） ----
  const HK = PK === 'profile' ? 'hist' : PK + '.hist';
  const HIST_MAX = 30;
  let hist = store.get(HK, []);
  if (!Array.isArray(hist)) hist = [];
  const cleanUnits = p => [...new Set((Array.isArray(p) ? p : []).map(NV.fixId))].filter(id => NV.UNIT_INDEX[id] && !NV.UNIT_INDEX[id].hidden).slice(0, 5);
  const deckKey = d => d.units.slice().sort().join(',') + '|' + d.castle;
  function recordHist(B, over) {
    try {
      const me = B.me, a = over.sides && over.sides[me], b = over.sides && over.sides[1 - me];
      if (!a || !b) return;
      const op = { units: cleanUnits(b.party), castle: castleOk(b.castle) };
      const my = { units: cleanUnits(a.party), castle: castleOk(a.castle) };
      if (!op.units.length) return;
      const mode = B.camp != null ? 'camp' : B.mode === 'cpu' ? 'cpu' : 'net';
      const foe = String(B.names[1] || 'あいて').slice(0, 12);
      const key = [mode, foe, deckKey(op), deckKey(my)].join('/');
      const r = over.winner === me ? 'w' : over.winner === -1 ? 'd' : 'l';
      let h = hist.find(x => x.key === key);
      if (h) hist = hist.filter(x => x !== h);
      else h = { key, mode, foe, op, my, w: 0, l: 0, d: 0 };
      h[r] = (h[r] | 0) + 1; h.last = r; h.t = Date.now();
      hist.unshift(h);
      hist = hist.slice(0, HIST_MAX);
      store.set(HK, hist);
    } catch (e) { /* きろく できなくても ゲームは つづける */ }
  }
  function rankingRows() {
    const rows = [Object.assign(publicProf(), { me: true })].concat(Object.values(known));
    rows.sort((a, b) => (b.w - a.w) || ((b.w / Math.max(1, b.w + b.l)) - (a.w / Math.max(1, a.w + a.l))) || (a.l - b.l));
    return rows;
  }

  function show(name) {
    app.screen = name;
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === 's-' + name);
    S.bgm(name === 'battle' ? 'battle' : name === 'result' ? 'result' : 'menu');
    sizeCanvases();
  }

  // ------------------------------------------------------------ オーバーレイ
  function overlay(title, bodyNodes, buttons, opt) {
    app.ovOutside = opt && opt.outside || null;
    app.ovOpenedAt = performance.now();
    const box = $('ov-box');
    box.textContent = '';
    box.scrollTop = 0;
    if (title) box.appendChild(el('h2', null, title));
    for (const n of bodyNodes || []) box.appendChild(typeof n === 'string' ? el('p', null, n) : n);
    if (buttons && buttons.length) {
      const row = el('div', 'row'); row.style.marginTop = '.6em';
      for (const [label, fn] of buttons) { const b = el('button', 'btn win', label); b.onclick = () => { S.play('tap'); fn(); }; row.appendChild(b); }
      box.appendChild(row);
    }
    $('ov').classList.add('on');
  }
  const closeOverlay = () => { $('ov').classList.remove('on'); app.ovOutside = null; app.ovClosedAt = performance.now(); };
  // ウィンドウの外をタップしたら とじる（とじても だいじょうぶな ウィンドウだけ）
  $('ov').addEventListener('click', e => {
    if (e.target !== $('ov') || !app.ovOutside) return;
    if (performance.now() - (app.ovOpenedAt || 0) < 400) return; // ひらいた時の タップで すぐ とじない
    S.play('tap'); app.ovOutside();
  });
  // とじた直後の「おくれて とどくタップ」で もう一度 ひらかないように
  const openGuard = fn => () => {
    if ($('ov').classList.contains('on')) return;
    if (performance.now() - (app.ovClosedAt || 0) < 500) return;
    fn();
  };
  const OUT = { outside: () => closeOverlay() };

  function triNode() {
    const d = el('div', 'tri');
    const add = (k) => { const s = el('span', null, NV.ARCH[k].short); s.style.background = NV.ARCH[k].color; d.appendChild(s); };
    add('beat'); d.append(' ▶ '); add('ramp'); d.append(' ▶ '); add('ctrl'); d.append(' ▶ '); add('beat');
    return d;
  }

  function showHelp() {
    overlay('あそびかた', [
      '大豆（だいず）は じどうで たまる。下の キャラを タップすると 自分の しろから 出げき！',
      'キャラは 自動で すすんで たたかう。ダメージを うけると のけぞり、たいりょくが 0で きえる。たおすと 大豆が もらえる。',
      '「とうし」は のばす ところを 3つから えらぶ：さいふ（大豆の たまる はやさ・さいふの 大きさ）か、城ごとの とくい 2つ。とうしする たびに ねだんが 上がるので、どこに ふるかが 作戦に なる。',
      `あいての しろを こわせば かち。${C.TIME_LIMIT / 60}ふん たったら しろの のこりが 多いほうの かち。`,
      'デッキには 3すくみ が ある（▶ は「つよい」）：',
      triNode(),
      'アタック＝はやく せめる / スタミナ＝大豆を ためて 大がたキャラ / ディフェンス＝かたい壁・はんい こうげき・あしどめ。バランス＝どれにも 有利・不利が つきにくい。あいての キャラと 大豆は 見えない。',
      '城が けずられるほど ひっさつ技が たまる（城の 体力が 1% へるごとに ゲージ 1.5%）。おされている ほうが 大逆転を ねらいやすい！',
      'ひっさつゲージは 100%で ひっさつ。つかわずに 200%まで ためると、もっと強い「超ひっさつ」に なる。すぐ うつか、ためるかは じぶんで きめる。',
      'デッキは キャラ5たい ＋ 城ひとつ。城で「ひっさつ技」（たまったら 右はしの ボタンで いつでも はつどう）と「とうしさき」（とくい 2つ）が かわる。',
      '味方が たおれると、重さに おうじて ひっさつゲージが すこし たまる（かるい 1%・ふつう 2.5%・おもい 5%・ちょうおもい 12%）。おされている ほうが 逆転しやすい。',
      'たたかいの 画面は 2本指で ぎゅっと ひろげる・ちぢめると 拡大縮小できる（パソコンは ホイール）。',
      'バフは 重ねがけ できるが、同じ ステータスの アップは たしざんで かさなる（射程2倍を 2つで 3倍、3つで 4倍）。かさねるほど 1回あたりの のびは へり、さいだいは もとの 4倍。',
      '「ぜんこくせいは」：A国から Z国まで じゅんばんに せめていく。国ごとに デッキが きまっていて、あとの国ほど 強い。あいての デッキを 見てから へんせい しよう。',
    ], [['とじる', closeOverlay]], OUT);
  }

  function showSettings() {
    const make = () => [
      [`こうかおん：${S.prefs.se ? 'ON' : 'OFF'}`, () => { S.setSe(!S.prefs.se); showSettings(); }],
      [`BGM：${S.prefs.bgm ? 'ON' : 'OFF'}`, () => { S.unlock(); S.setBgm(!S.prefs.bgm); showSettings(); }],
      [`BGMの おおきさ：${['小', '中', '大'][S.bgmLevel()]}`, () => { S.unlock(); S.setBgmLevel((S.bgmLevel() + 1) % 3); showSettings(); }],
    ];
    const btns = make();
    if (NV.Pad) btns.unshift([`そうさ：${NV.Pad.on() ? 'コントローラー' : 'タップ'}`, () => { NV.Pad.toggle(); showSettings(); }]);
    if (document.fullscreenEnabled) btns.push(['ぜんがめん', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); closeOverlay(); }]);
    // ボタンは 2れつで ならべる（よこに ながく ならぶと くずれるので）
    const grid = el('div', 'set-grid');
    for (const [label, fn] of btns) { const b = el('button', 'btn win', label); b.onclick = () => { S.play('tap'); fn(); }; grid.appendChild(b); }
    const list = el('div', 'note');
    list.append('おとの ファイル：assets/se/なまえ.mp3 と assets/bgm/なまえ.mp3 に おくと なります（.m4a でも OK）。');
    const tb = el('table', 'rank');
    for (const [k, d] of NV.SOUND_LIST.se) { const tr = el('tr'); tr.append(el('td', 'nm', 'se/' + k + '.mp3'), el('td', 'nm', d)); tb.appendChild(tr); }
    for (const [k, d] of NV.SOUND_LIST.bgm) { const tr = el('tr'); tr.append(el('td', 'nm', 'bgm/' + k + '.mp3'), el('td', 'nm', d)); tb.appendChild(tr); }
    const det = el('details'); det.appendChild(el('summary', null, 'おとの ファイル名 いちらん')); det.appendChild(tb);
    overlay('せってい', [grid, el('p', 'note', 'キャラの くわしい 説明（しゃてい・はやさ・こまかい しくみ）は、へんせい画面の 説明欄の「くわしく」で 切りかえられます。'), list, det], [['とじる', closeOverlay]], OUT);
  }

  function askName(after) {
    const inp = el('input');
    inp.type = 'text'; inp.maxLength = 8; inp.value = prof.name; inp.placeholder = 'なまえ（8もじまで）';
    inp.className = 'name-in'; inp.setAttribute('aria-label', 'プレイヤーの なまえ');
    const ok = () => { const n = cleanName(inp.value); if (!n) { inp.focus(); return; } prof.name = n; saveProf(); closeOverlay(); updateTitleName(); if (after) after(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    overlay('プレイヤーの なまえ', ['ランキングや たいせん中に でる なまえ です。', inp], [['けってい', ok], ['やめる', closeOverlay]]);
    setTimeout(() => { try { inp.focus(); } catch (e) { /* なし */ } }, 50);
  }
  function updateTitleName() { const b = $('t-name'); if (b) b.textContent = 'なまえ：' + myName(); }

  function showRanking() {
    const rows = rankingRows();
    const tb = el('table', 'rank');
    const hr = el('tr');
    for (const h of ['', 'なまえ', 'かち', 'まけ', 'しょうりつ']) hr.appendChild(el('th', null, h));
    tb.appendChild(hr);
    let rank = 0, prevKey = null;
    rows.forEach((r, i) => {
      const key = r.w + ':' + r.l;
      if (key !== prevKey) rank = i + 1;
      prevKey = key;
      const tr = el('tr', r.me ? 'me' : '');
      const games = r.w + r.l + r.d;
      tr.appendChild(el('td', null, rank + 'い'));
      tr.appendChild(el('td', 'nm', (r.me ? '▶' : '') + r.name));
      tr.appendChild(el('td', null, String(r.w)));
      tr.appendChild(el('td', null, String(r.l)));
      tr.appendChild(el('td', null, games ? Math.round(r.w / Math.max(1, r.w + r.l) * 100) + '%' : '—'));
      tb.appendChild(tr);
    });
    const wrap = el('div', 'rank-wrap'); wrap.appendChild(tb);
    overlay('ランキング（オンライン たいせん）', [
      wrap,
      el('p', 'note', `CPUせん：${prof.cw}かち ${prof.cl}まけ`),
      el('p', 'note', 'ほかの人の せいせきは、その人と たいせんした ときに とどきます（その人が しっている人の ぶんも）。'),
    ], [['なまえを かえる', () => askName(showRanking)], ['とじる', closeOverlay]], OUT);
  }

  // ------------------------------------------------------------ タイトル（デモ対戦）
  const demoR = new NV.Renderer($('bgcv'));
  let demo = null;
  function newDemo() {
    const r = NV.mulberry32(Date.now() & 0xffff);
    const a = NV.PRESETS[Math.floor(r() * NV.PRESETS.length)], b = NV.PRESETS[Math.floor(r() * NV.PRESETS.length)];
    const battle = new NV.Battle({ parties: [a.units, b.units], castles: [a.castle, b.castle], seed: (Date.now() & 0xffff) + 1 });
    // タイトルですぐ見どころが出るように、真ん中に何体か置いておく
    battle.sides.forEach(sd => { sd.money = 1200; sd.farm = 3; });
    [a, b].forEach((p, side) => p.units.slice(0, 4).forEach((id, i) => {
      const def = NV.UNIT_INDEX[id];
      if (def.speed > 0 && def.cost < 1000) battle.spawn(def, side, side === 0 ? 1560 + i * 70 : 1140 - i * 70);
    }));
    demo = { battle, ai: [new NV.Cpu(battle, 0, 1, 3), new NV.Cpu(battle, 1, 1, 9)], acc: 0, prev: null, cur: battle.snapshot(0), endT: 0 };
    demoR.reset(0);
    demoR.followFront = false;
    demoR.noMap = true;
  }
  function stepDemo(dt) {
    if (!demo) newDemo();
    const D = demo;
    D.acc += dt * 1.5;
    const step = 1 / C.TPS;
    S.silent = true;
    while (D.acc >= step) {
      D.acc -= step;
      if (!D.battle.over) { D.ai[0].update(); D.ai[1].update(); D.battle.step(); }
      D.prev = D.cur; D.cur = D.battle.snapshot(0);
      demoR.ingest(D.cur);
    }
    S.silent = false;
    if (D.battle.over) { D.endT += dt; if (D.endT > 3) newDemo(); }
    // カメラは前線の真ん中あたりをゆっくり追う
    let lo = C.FIELD, hi = 0;
    for (const u of D.cur.u) { lo = Math.min(lo, u[3]); hi = Math.max(hi, u[3]); }
    const mid = D.cur.u.length ? (lo + hi) / 2 : C.FIELD / 2;
    demoR.cam += (mid * NV.PX - demoR.cam) * Math.min(1, dt * 0.8);
    demoR.clampCam();
    demoR.draw(interp(D.prev, D.cur, D.acc / step), dt);
  }

  // ------------------------------------------------------------ スナップショット補間
  const idMaps = new WeakMap(); // 受け取ったスナップショットは凍結されていることがあるので外に持つ
  function interp(prev, cur, a) {
    if (!cur) return null;
    if (!prev || a >= 1) return cur;
    let m = idMaps.get(prev);
    if (!m) { m = new Map(); for (const u of prev.u) m.set(u[0], u); idMaps.set(prev, m); }
    const u = cur.u.map(c => { const p = m.get(c[0]); if (!p) return c; const v = c.slice(); v[3] = p[3] + (c[3] - p[3]) * a; return v; });
    return Object.assign({}, cur, { u });
  }

  // ------------------------------------------------------------ 編成画面
  function kbCount(d) { return d.kb != null ? d.kb : Math.min(C.KB_MAX_AUTO, Math.floor((d.hp - 1) / C.KB_STEP)); }
  function archTag(k) { const t = el('span', 'tag', NV.ARCH[k].short); t.style.background = NV.ARCH[k].color; return t; }

  function statLines(def, box) {
    const add = (k, v, c) => { const d = el('span', 'sl' + (c ? ' ' + c : '')); d.appendChild(el('span', 'k', k)); d.appendChild(el('span', 'v', v)); box.appendChild(d); };
    add('たいりょく', String(def.hp));
    add('こうげき', NV.attackText(def));
    add('のうりょく', NV.abilityShort(def));
    if (app.adv) {
      const ld = NV.ab(def, 'ld');
      add('しゃてい', def.range >= C.FIELD ? 'ぜんいき' : (ld ? ld.min + '〜' : '') + def.range, 'adv');
      add('はやさ', def.speed ? String(def.speed) : 'うごかない', 'adv');
      add('のけぞり', kbCount(def) + 'かい', 'adv');
    }
  }
  function typeText(def) {
    const t = [];
    if (def.tags.includes('big')) t.push('大型'); else if (def.tags.includes('small')) t.push('小型'); else t.push('ふつう');
    if (def.tags.includes('broco')) t.push('ブロコリー'); if (def.tags.includes('shark')) t.push('シャーク'); if (def.tags.includes('raji')) t.push('ラジ');
    const L = def.look || {}; if (L.fly) t.push('とんでいる');
    return t.join('・');
  }
  function kbHps(def) {
    const n = kbCount(def), hp = def.hp, out = [];
    if (def.kb == null && n * C.KB_STEP < hp) for (let k = 1; k <= n; k++) out.push(hp - k * C.KB_STEP);
    else for (let k = 1; k <= n; k++) out.push(Math.round(hp * (1 - k / (n + 1))));
    return out.length ? 'のこりHP ' + out.join('・') + ' で' : 'なし（たおれる時だけ）';
  }

  function renderDetail(def) {
    const box = $('p-detail');
    box.textContent = '';
    box.scrollTop = 0;
    $('p-match').classList.toggle('sel', !!app.showMu);
    $('p-match').textContent = app.showMu ? 'あいしょうを とじる' : 'デッキの あいしょう';
    if (app.showMu) { for (const n of matchupNodes()) if (n) box.appendChild(typeof n === 'string' ? el('p', null, n) : n); return; }
    // 何もえらんでいない時は、へんせいの 1たいめ（いなければ城）を見せる
    if (!def) def = app.party.length ? NV.UNIT_INDEX[app.party[0]] : NV.CASTLE_INDEX[app.castle];
    // かんたん ／ くわしく の きりかえ（くわしく＝こまかい しくみ・数字も ぜんぶ）
    const tg = el('button', 'btn win dtoggle' + (app.adv ? ' sel' : ''), app.adv ? 'かんたんに' : 'くわしく');
    tg.onclick = () => { S.play('tap'); app.adv = !app.adv; store.set('adv', app.adv); renderDetail(def); };
    box.appendChild(tg);
    if (def.ult) { box.appendChild(castleInfo(def)); return; }
    const h = el('h3');
    h.appendChild(NV.portrait(def, 40));
    h.append(def.name + ' ');
    h.appendChild(archTag(def.arch));
    h.appendChild(el('span', 'co', NV.costText(def) + '大豆'));
    box.appendChild(h);
    // まず ひとことで どんなキャラか
    box.appendChild(el('p', 'sum', def.sum));
    if (!app.adv) {
      // かんたん：みじかい 説明と 大きな 数字だけ
      box.appendChild(el('p', 'desc', def.brief || def.desc || ''));
      const big0 = el('div', 'stat3');
      statLines(def, big0);
      box.appendChild(big0);
      evoCard(def, box);
      return;
    }
    if (def.abilities.length) {
      const ul = el('ul');
      for (const a of def.abilities) ul.appendChild(el('li', null, NV.abilityText(a)));
      box.appendChild(ul);
    }
    box.appendChild(el('p', 'desc note', def.desc || ''));
    // こまかい数字は あとで
    box.appendChild(el('div', 'sub', 'ステータス'));
    const big = el('div', 'stat3');
    statLines(def, big);
    box.appendChild(big);
    const st = el('div', 'stats');
    const ld = NV.ab(def, 'ld');
    const rows = [
      ['まいびょう', def.atk ? NV.dps(def) + 'ダメージ' : '—'], ['しゃてい', def.range ? (ld ? ld.min + '〜' : '') + def.range : '—'],
      ['はやさ', def.speed], ['さいせいさん', def.cd + 'びょう'], ['げきは大豆', def.bounty], ['のけぞり', kbCount(def) + 'かい'],
    ];
    if (app.adv) {
      const lim = NV.ab(def, 'limit');
      rows.push(['はつどう', def.attacks ? def.pre + 'びょう' : '—'], ['タイプ', typeText(def)], ['ふっとび', C.KB_DIST + 'くらい'], ['でる数', lim ? lim.n + 'たいまで' : 'せいげんなし']);
    }
    for (const [k, v] of rows) { const d = el('div'); d.appendChild(el('span', null, k)); d.appendChild(el('span', null, String(v))); st.appendChild(d); }
    box.appendChild(st);
    if (app.adv) {
      box.appendChild(el('p', 'note', 'しゃてい＝この きょりに 敵が入ると 止まって こうげきする（前線から どれだけ うしろで まつか）。のけぞり：' + kbHps(def)));
    }
    evoCard(def, box);
  }
  // しんか先（または しんか前）：おすと その キャラの せつめいへ
  function evoCard(def, box) {
    const to = NV.evoOf(def), from = def.evoFrom && NV.UNIT_INDEX[def.evoFrom];
    const other = to || from; if (!other) return;
    box.appendChild(el('div', 'sub', to ? `しんか（たたかいの 中で ${C.EVO_COST}大豆）` : 'しんか前'));
    const b = el('button', 'win evocard');
    b.appendChild(NV.portrait(other, 36));
    const t = el('span', 'et'); t.appendChild(el('b', null, other.name)); t.appendChild(el('small', null, other.sum));
    b.appendChild(t);
    b.onclick = () => { S.play('tap'); app.detail = other; renderDetail(other); };
    box.appendChild(b);
  }

  // デッキ帳
  function deckRow(d, onLoad, onDel, by) {
    const row = el('div', 'deckrow');
    const b = el('button', 'win preset');
    const t = el('span', 'pt'); t.append(d.name || 'むめい'); if (by) t.appendChild(el('span', 'by', ' by ' + by)); b.appendChild(t);
    const icons = el('span', 'pi');
    for (const id of d.units) if (NV.UNIT_INDEX[id]) icons.appendChild(NV.portrait(NV.UNIT_INDEX[id], 32));
    const cs = NV.CASTLE_INDEX[d.castle]; if (cs) icons.appendChild(NV.castleIcon(cs, 32));
    b.appendChild(icons);
    if (d.note) b.appendChild(el('span', 'pd', d.note));
    b.onclick = onLoad;
    row.appendChild(b);
    if (onDel) { const x = el('button', 'btn win del', 'けす'); x.onclick = onDel; row.appendChild(x); }
    return row;
  }
  function loadDeck(d) {
    if (app.ready) return;
    S.play('tap');
    app.party = d.units.filter(id => NV.UNIT_INDEX[id]).slice(0, 5); store.set('party', app.party);
    app.castle = castleOk(d.castle); store.set('castle', app.castle);
    app.detail = null; closeOverlay(); renderParty();
  }
  // みじかい おしらせ（画面の 下に 少しだけ 出る）
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = el('div', 'toast'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.remove('on'), 1600);
  }
  // デッキちょう：スロット式。からの わくを おすと いまの デッキを ほぞん、うまった わくを おすと メニュー（つかう・なまえ・せつめい・ふくせい・けす）
  const SLOTS = 10;
  const deckName = units => { const top = units.map(id => NV.UNIT_INDEX[id]).filter(Boolean).sort((a, b) => b.cost - a.cost)[0]; return top ? top.name.slice(0, 9) + 'デッキ' : 'デッキ'; };
  const sameDeck = d => d.castle === app.castle && d.units.length === app.party.length && d.units.every(id => app.party.includes(id));
  const cleanText = (v, n) => String(v || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\n{2,}/g, '\n').trim().slice(0, n);
  const NAME_MAX = 12, NOTE_MAX = 60;
  function slotDecks() {
    const arr = new Array(SLOTS).fill(null);
    for (const d of myDecks) if (d.slot != null && d.slot < SLOTS && !arr[d.slot]) arr[d.slot] = d;
    for (const d of myDecks) if ((d.slot == null || arr[d.slot] !== d) && arr.indexOf(null) >= 0) { d.slot = arr.indexOf(null); arr[d.slot] = d; }
    return arr;
  }
  const saveDecks = () => store.set(DK, myDecks);
  // あいている わくに デッキを 入れる（なければ -1）
  function putDeck(src, name, note) {
    const j = slotDecks().indexOf(null);
    if (j < 0) return -1;
    myDecks.push({ id: (prof.id || 'p') + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36), name: cleanText(name, NAME_MAX) || deckName(src.units), note: cleanText(note, NOTE_MAX), units: src.units.slice(0, 5), castle: castleOk(src.castle), slot: j, t: Date.now() });
    saveDecks();
    return j;
  }
  function saveSlot(i) {
    if (app.party.length < 5) { S.play('deny'); toast('キャラを 5たい えらんでから ほぞんしてね'); return; }
    const d = { id: (prof.id || 'p') + '-' + Date.now().toString(36), name: deckName(app.party), note: '', units: app.party.slice(), castle: app.castle, slot: i, t: Date.now() };
    myDecks = myDecks.filter(m => m.slot !== i).concat([d]);
    saveDecks();
    S.play('farm'); toast((i + 1) + 'ばんに ほぞんしました');
    showDecks('mine');
  }
  function deckIcons(d, size, side) {
    const icons = el('span', 'pi');
    for (const id of d.units) if (NV.UNIT_INDEX[id]) icons.appendChild(NV.portrait(NV.UNIT_INDEX[id], size, side || 0));
    const cs = NV.CASTLE_INDEX[d.castle]; if (cs) icons.appendChild(NV.castleIcon(cs, size, side || 0));
    return icons;
  }
  function deckTabs(tab) {
    const tabs = el('div', 'row filters dtabs');
    for (const [k, n] of [['mine', 'じぶんの デッキ'], ['hist', 'たたかった デッキ' + (hist.length ? '（' + hist.length + '）' : '')]]) {
      const b = el('button', 'btn win' + (k === tab ? ' sel' : ''), n);
      b.onclick = () => { if (k === tab) return; S.play('tap'); showDecks(k); };
      tabs.appendChild(b);
    }
    return tabs;
  }
  // 2回 おして かくにんする ボタン
  function confirmBtn(label, ask, fn, cls) {
    const b = el('button', 'btn win' + (cls ? ' ' + cls : ''), label);
    b.onclick = () => { if (b.dataset.c) { fn(); return; } S.play('tap', 0.5); b.dataset.c = 1; b.textContent = ask; b.classList.add('warn'); };
    return b;
  }
  function showDecks(tab) {
    tab = tab || app.deckTab || 'mine'; app.deckTab = tab;
    if (tab === 'hist') return showHist();
    const slots = slotDecks();
    const grid = el('div', 'deckslots');
    slots.forEach((d, i) => {
      const b = el('div', 'dslot win' + (d ? '' : ' empty') + (d && sameDeck(d) ? ' cur' : ''));
      b.appendChild(el('span', 'no', String(i + 1)));
      if (!d) {
        b.appendChild(el('span', 'nm', '＋ いまの デッキを ほぞん'));
        b.onclick = () => saveSlot(i);
      } else {
        b.appendChild(deckIcons(d, 26));
        b.appendChild(el('span', 'nm', (sameDeck(d) ? '★ ' : '') + (d.name || 'デッキ')));
        if (d.note) b.appendChild(el('span', 'nt', d.note));
        b.onclick = e => { if (e.target.closest('.sx')) return; S.play('tap'); showDeckMenu(d); };
        // よく つかう「よびだし」だけは わくの 中に のこす（1タップ）
        if (!sameDeck(d)) {
          const use = el('button', 'btn sx', 'つかう');
          use.onclick = () => loadDeck(d);
          b.appendChild(use);
        }
      }
      grid.appendChild(b);
    });
    const io = el('div', 'row io');
    const ex = el('button', 'btn win', 'ファイルに 保存'); ex.onclick = () => { S.play('tap'); exportSave(); };
    const im = el('button', 'btn win', 'ファイルから よみこむ'); im.onclick = () => { S.play('tap'); importDialog(); };
    io.append(ex, im);
    overlay('デッキちょう', [deckTabs('mine'), el('p', 'note', 'からの わくを おすと いまの デッキを ほぞん。うまった わくを おすと なまえ・せつめい・ふくせい・けす が えらべます。'), grid, io], [['とじる', closeOverlay]], OUT);
  }
  // うまった わくを おした時の メニュー
  function showDeckMenu(d) {
    const i = d.slot;
    const nm = el('input'); nm.type = 'text'; nm.maxLength = NAME_MAX; nm.value = d.name || ''; nm.placeholder = 'なまえ（' + NAME_MAX + 'もじまで）';
    nm.className = 'name-in'; nm.setAttribute('aria-label', 'デッキの なまえ');
    const nt = el('textarea'); nt.maxLength = NOTE_MAX; nt.rows = 2; nt.value = d.note || ''; nt.placeholder = 'せつめい・メモ（なくても OK）';
    nt.className = 'name-in note-in'; nt.setAttribute('aria-label', 'デッキの せつめい');
    const commit = () => {
      if (!myDecks.includes(d)) return;
      const n = cleanText(nm.value, NAME_MAX), c = cleanText(nt.value, NOTE_MAX);
      if ((n || deckName(d.units)) === d.name && c === (d.note || '')) return;
      d.name = n || deckName(d.units); d.note = c; saveDecks();
    };
    let tm = 0;
    const later = () => { clearTimeout(tm); tm = setTimeout(commit, 400); };
    nm.addEventListener('input', later); nt.addEventListener('input', later);
    nm.addEventListener('change', commit); nt.addEventListener('change', commit);
    nm.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nm.blur(); } });
    const back = () => { commit(); showDecks('mine'); };
    const ops = el('div', 'dmenu three');
    const cur = sameDeck(d);
    const use = el('button', 'btn win go', cur ? '★ いま つかっている デッキ' : 'この デッキを つかう');
    use.disabled = cur || app.ready;
    use.onclick = () => { commit(); loadDeck(d); };
    const dup = el('button', 'btn win', 'ふくせい');
    dup.onclick = () => {
      commit();
      const j = putDeck(d, (d.name || '').slice(0, NAME_MAX - 1) + '2', d.note);
      if (j < 0) { S.play('deny'); toast('あいている わくが ありません'); return; }
      S.play('farm'); toast((j + 1) + 'ばんに ふくせいしました'); showDecks('mine');
    };
    const ow = confirmBtn('いまの デッキで うわがき', 'うわがき する？', () => {
      if (app.party.length < 5) { S.play('deny'); toast('キャラを 5たい えらんでから ほぞんしてね'); return; }
      commit();
      const auto = d.name === deckName(d.units);
      d.units = app.party.slice(); d.castle = app.castle; d.t = Date.now();
      if (auto) d.name = deckName(d.units);
      saveDecks(); S.play('farm'); toast((i + 1) + 'ばんを うわがき しました'); showDeckMenu(d);
    });
    ow.disabled = cur;
    const del = confirmBtn('けす', 'ほんとに けす？', () => { S.play('tap'); myDecks = myDecks.filter(m => m !== d); saveDecks(); toast((i + 1) + 'ばんを けしました'); showDecks('mine'); });
    ops.append(dup, ow, del);
    const head = el('div', 'dhead'); head.appendChild(deckIcons(d, 36));
    overlay((i + 1) + 'ばんの デッキ', [head, use, ops, el('div', 'sub', 'なまえ'), nm, el('div', 'sub', 'せつめい'), nt],
      [['もどる', back]], { outside: () => { commit(); closeOverlay(); } });
  }
  // ---- たたかった デッキ（りれき） ----
  const HIST_MODE = { cpu: 'CPU', net: 'オンライン', camp: 'ぜんこく' };
  const histRec = h => [h.w ? h.w + 'かち' : '', h.l ? h.l + 'まけ' : '', h.d ? h.d + 'ひきわけ' : ''].filter(Boolean).join(' ');
  const histDate = t => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
  function showHist() {
    const list = el('div', 'hlist');
    if (!hist.length) list.appendChild(el('p', 'note', 'まだ きろくが ありません。CPUや オンラインで たたかうと、あいての デッキが ここに のこります。'));
    for (const h of hist) {
      const b = el('div', 'hrow win');
      const top = el('div', 'ht');
      top.appendChild(el('span', 'hm ' + h.mode, HIST_MODE[h.mode] || ''));
      top.appendChild(el('b', 'hf', h.mode === 'cpu' ? h.foe.replace(/^CPU（(.+)）$/, '$1') : h.foe));
      top.appendChild(el('span', 'hr ' + (h.last || ''), histRec(h)));
      top.appendChild(el('span', 'hd', histDate(h.t)));
      b.appendChild(top);
      b.appendChild(deckIcons(h.op, 26, 1));
      const mine = el('div', 'hmine'); mine.append('じぶん'); mine.appendChild(deckIcons(h.my, 18));
      b.appendChild(mine);
      b.onclick = () => { S.play('tap'); showHistMenu(h); };
      list.appendChild(b);
    }
    overlay('デッキちょう', [deckTabs('hist'), el('p', 'note', 'たたかった あいての デッキを じどうで きろくします（さいきんの ' + HIST_MAX + 'こ）。おすと つかいみちを えらべます。'), list], [['とじる', closeOverlay]], OUT);
  }
  function setCpuDeck(d) {
    const units = cleanUnits(d.units);
    if (!units.length) { S.play('deny'); return false; }
    app.cpuDeck = { name: String(d.name || 'カスタム').slice(0, 12), units, castle: castleOk(d.castle) };
    app.cpuArch = 'custom';
    store.set('cpuDeck', app.cpuDeck); store.set('cpuArch', 'custom');
    return true;
  }
  function showHistMenu(h) {
    const back = () => showDecks('hist');
    const box = el('div', 'hdetail');
    const r1 = el('div', 'hside'); r1.appendChild(el('span', 'hl', 'あいて')); r1.appendChild(deckIcons(h.op, 32, 1));
    const r2 = el('div', 'hside'); r2.appendChild(el('span', 'hl', 'じぶん')); r2.appendChild(deckIcons(h.my, 32));
    box.append(r1, r2);
    box.appendChild(el('div', 'note', (HIST_MODE[h.mode] || '') + ' ・ ' + histRec(h) + ' ・ さいごに たたかった日 ' + histDate(h.t)));
    const ops = el('div', 'dmenu');
    const useOp = el('button', 'btn win', 'あいての デッキを つかう');
    useOp.disabled = app.ready; useOp.onclick = () => loadDeck(h.op);
    const saveOp = el('button', 'btn win', 'あいての デッキを ほぞん');
    saveOp.onclick = () => {
      const j = putDeck(h.op, '', h.foe + 'と たたかった デッキ');
      if (j < 0) { S.play('deny'); toast('デッキちょうに あいている わくが ありません'); return; }
      S.play('farm'); toast('デッキちょうの ' + (j + 1) + 'ばんに ほぞんしました');
    };
    ops.append(useOp, saveOp);
    if (app.mode === 'cpu') {
      const cpu = el('button', 'btn win', 'CPUに この デッキを つかわせる');
      cpu.onclick = () => { if (!setCpuDeck({ name: h.mode === 'cpu' ? deckName(h.op.units) : (h.foe + 'の デッキ').slice(0, 12), units: h.op.units, castle: h.op.castle })) return; S.play('farm'); toast('CPUの あいてに セットしました'); closeOverlay(); renderPartyInfo(); };
      ops.appendChild(cpu);
    }
    const useMy = el('button', 'btn win', 'この時の じぶんの デッキを つかう');
    useMy.disabled = app.ready || !h.my.units.length || sameDeck(h.my); useMy.onclick = () => loadDeck(h.my);
    ops.appendChild(useMy);
    ops.appendChild(confirmBtn('りれきから けす', 'ほんとに けす？', () => { S.play('tap'); hist = hist.filter(x => x !== h); store.set(HK, hist); back(); }));
    overlay(h.foe, [box, ops], [['もどる', back]], { outside: () => closeOverlay() });
  }
  // ---- セーブデータを ファイルに 保存・ファイルから 読みこみ ----
  function saveData() {
    return { app: 'onisoi', v: 1, at: Date.now(), prof, known, decks: myDecks, fdecks: famDecks, hist, party: app.party, castle: app.castle, camp };
  }
  function exportSave() {
    const text = JSON.stringify(saveData());
    const name = 'onisoi-save-' + (myName() || 'player') + '.json';
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    } catch (e) { /* ダウンロードできない 環境 */ }
    const ta = el('textarea', 'savecode'); ta.readOnly = true; ta.value = text; ta.rows = 4;
    const copy = el('button', 'btn win', 'もじを コピー');
    copy.onclick = () => { S.play('tap'); ta.select(); try { navigator.clipboard.writeText(text).then(() => { copy.textContent = 'コピーしました'; }, () => document.execCommand('copy')); } catch (e) { try { document.execCommand('copy'); } catch (e2) { /* なし */ } } };
    overlay('セーブデータを 保存', [
      `「${name}」を ダウンロードしました（iPhone は「ファイル」アプリの ダウンロードに 入ります）。`,
      'ダウンロード できなかった時は、下の もじを コピーして メモなどに 貼っておいてね。', ta, copy,
    ], [['とじる', closeOverlay]], OUT);
  }
  function importSave(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { d = null; }
    if (!d || d.app !== 'onisoi') { overlay('よみこみ', ['セーブデータでは ないみたい…'], [['もどる', importDialog]]); return; }
    const msgs = [];
    // じぶんの デッキ：かさならない ものを 足す
    let addD = 0;
    for (const x of Array.isArray(d.decks) ? d.decks : []) {
      if (!x || !Array.isArray(x.units) || myDecks.some(m => m.id === x.id)) continue;
      const units = x.units.map(NV.fixId).filter(id => NV.UNIT_INDEX[id] && !NV.UNIT_INDEX[id].hidden).slice(0, 5);
      if (!units.length) continue;
      myDecks.push({ id: String(x.id || Date.now()), name: cleanText(x.name, NAME_MAX), note: cleanText(x.note, NOTE_MAX), units, castle: NV.CASTLE_INDEX[x.castle] ? x.castle : 'futsuu', slot: x.slot != null && !myDecks.some(m => m.slot === x.slot) ? +x.slot : null, t: +x.t || Date.now() });
      addD++;
    }
    myDecks = myDecks.slice(0, 30); slotDecks(); store.set(DK, myDecks);
    if (addD) msgs.push(`じぶんの デッキ ${addD}こ`);
    // たたかった デッキの りれき：ない ものを 足して あたらしい じゅん
    let addH = 0;
    for (const x of Array.isArray(d.hist) ? d.hist : []) {
      if (!x || typeof x.key !== 'string' || hist.some(h => h.key === x.key) || !x.op || !x.my) continue;
      const op = { units: cleanUnits(x.op.units), castle: castleOk(x.op.castle) }, my = { units: cleanUnits(x.my.units), castle: castleOk(x.my.castle) };
      if (!op.units.length) continue;
      hist.push({ key: x.key, mode: HIST_MODE[x.mode] ? x.mode : 'cpu', foe: cleanText(x.foe, 12) || 'あいて', op, my, w: x.w | 0, l: x.l | 0, d: x.d | 0, last: x.last, t: +x.t || 0 });
      addH++;
    }
    if (addH) { hist.sort((a, b) => b.t - a.t); hist = hist.slice(0, HIST_MAX); store.set(HK, hist); msgs.push(`たたかった デッキ ${addH}こ`); }
    if (d.fdecks && typeof d.fdecks === 'object') {
      const n0 = Object.keys(famDecks).length;
      mergeDecks(Object.values(d.fdecks).map(x => ({ i: x.id, n: x.name, c: x.note, u: x.units, k: x.castle, t: x.t })).filter(x => x.u), '？');
      for (const x of Object.values(d.fdecks)) if (famDecks[x.id] && x.by) famDecks[x.id].by = String(x.by).slice(0, 8);
      store.set(FK, famDecks);
      const n1 = Object.keys(famDecks).length; if (n1 > n0) msgs.push(`かぞくの デッキ ${n1 - n0}こ`);
    }
    if (d.known && typeof d.known === 'object') mergeKnown(Object.values(d.known));
    // なまえと 戦績：この 端末が まだ 遊んでいなければ、そのまま ひきつぐ
    const fresh = !prof.name && !(prof.w + prof.l + prof.d + prof.cw + prof.cl);
    if (d.prof && typeof d.prof === 'object' && typeof d.prof.id === 'string') {
      if (fresh || d.prof.id === prof.id) {
        for (const k of ['id', 'name', 'w', 'l', 'd', 'cw', 'cl']) if (d.prof[k] != null) prof[k] = d.prof[k];
        saveProf(); updateTitleName(); msgs.push('なまえと 戦績');
      } else msgs.push('（この 端末には もう 別の なまえと 戦績が あるので、それは そのまま）');
    }
    if (Array.isArray(d.party) && d.party.length) { app.party = d.party.map(NV.fixId).filter(id => NV.UNIT_INDEX[id] && !NV.UNIT_INDEX[id].hidden).slice(0, 5); store.set('party', app.party); }
    if (d.castle) { app.castle = castleOk(d.castle); store.set('castle', app.castle); }
    // ぜんこくせいは：すすんでいる ほうを のこす
    if (d.camp && typeof d.camp === 'object') {
      const c0 = camp.clear;
      camp.clear = Math.max(camp.clear, Math.min(NV.STAGES.length, +d.camp.clear || 0));
      for (const k in d.camp.best || {}) { const v = +d.camp.best[k]; if (v > 0 && (!camp.best[k] || v < camp.best[k])) camp.best[k] = v; }
      saveCamp(); updateTitleCamp();
      if (camp.clear > c0) msgs.push('ぜんこくせいは（' + camp.clear + 'か国）');
    }
    S.play('farm');
    overlay('よみこみ かんりょう', [msgs.length ? msgs.join('・') + ' を よみこみました。' : 'あたらしい データは ありませんでした。'], [['とじる', () => { closeOverlay(); if (app.screen === 'party') renderParty(); if (app.screen === 'camp') renderCamp(); }]]);
  }
  function importDialog() {
    const file = el('input'); file.type = 'file'; file.accept = '.json,application/json,text/plain';
    file.onchange = () => { const f = file.files && file.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importSave(String(r.result || '')); r.readAsText(f); };
    const pick = el('button', 'btn win', 'ファイルを えらぶ'); pick.onclick = () => { S.play('tap'); file.click(); };
    const ta = el('textarea', 'savecode'); ta.rows = 4; ta.placeholder = 'または ここに セーブの もじを 貼る';
    overlay('セーブデータを よみこむ', ['保存した ファイルを えらぶか、コピーした もじを 貼ってね。デッキは 足され、今の デッキは 消えません。', pick, ta], [['もじを よみこむ', () => importSave(ta.value)], ['やめる', closeOverlay]]);
  }

  // 城の説明
  function castleInfo(cs, small) {
    const d = el('div', 'cinfo');
    const h = el('h3');
    h.appendChild(NV.castleIcon(cs, small ? 32 : 40));
    h.append(cs.name + ' ');
    h.appendChild(archTag(cs.arch));
    d.appendChild(h);
    const u = el('p', 'cu');
    u.appendChild(el('b', null, 'ひっさつ「' + cs.ult.name + '」'));
    u.append(' ' + cs.ult.desc + (app.adv ? `（${cs.ult.charge}びょうで たまる）` : ''));
    d.appendChild(u);
    if (cs.sup) {
      const u2 = el('p', 'cu');
      u2.appendChild(el('b', null, '超ひっさつ「' + cs.sup.name + '」'));
      u2.append(' ' + cs.sup.desc + (app.adv ? `（ゲージを 200%まで ためる）` : ''));
      d.appendChild(u2);
    }
    const f = el('p', 'cf');
    f.appendChild(el('b', null, 'とうしさき '));
    f.appendChild(evRow(cs));
    d.appendChild(f);
    if (app.adv) d.appendChild(el('p', 'note', cs.ev.map(k => `${NV.EV[k].name}：Lv1 ${evPct(k, 1)} → Lv5 ${evPct(k, 5)}（上限なし）`).join('　')));
    return d;
  }
  // とうしさき 3つを アイコンつきで
  function evRow(cs, lv) {
    const r = el('span', 'evrow');
    NV.evKeys(cs).forEach((k, i) => {
      const it = el('i'); it.appendChild(NV.evIcon(k, 16)); it.append(NV.EV[k].name + (lv ? ' ' + lv[i] : ''));
      r.appendChild(it);
    });
    return r;
  }
  const evPct = NV.evPct;
  // さいふ Lv の 中身
  const walletText = lv => `上限 ${C.FARM[lv].cap}・大豆 ${C.FARM[lv].inc}/びょう`;
  function showPresets() {
    const list = el('div', 'preset-list');
    for (const p of NV.PRESETS) {
      const b = el('button', 'win preset');
      const top = el('span', 'pt'); top.appendChild(archTag(p.arch)); top.append(' ' + p.name); b.appendChild(top);
      const icons = el('span', 'pi'); for (const id of p.units) icons.appendChild(NV.portrait(NV.UNIT_INDEX[id], 36));
      const pc = NV.CASTLE_INDEX[p.castle];
      if (pc) { icons.appendChild(NV.castleIcon(pc, 36)); icons.append(pc.name); }
      b.appendChild(icons);
      b.appendChild(el('span', 'pd', p.desc || ''));
      b.onclick = () => {
        if (app.ready) return;
        S.play('tap'); app.party = p.units.slice(); store.set('party', app.party);
        if (p.castle) { app.castle = castleOk(p.castle); store.set('castle', app.castle); }
        app.detail = null; closeOverlay(); renderParty();
      };
      list.appendChild(b);
    }
    overlay('おすすめ へんせい', ['えらぶと いまの へんせい（城も）と いれかわります。', list], [['とじる', closeOverlay]], OUT);
  }

  // デッキの あいしょう（ウィンドウではなく 説明欄に 出す）
  function matchupNodes() {
    const A = NV.ARCH;
    const card = (k, win, strong, weak, keys) => {
      const d = el('div', 'mu');
      const h = el('div', 'mu-h'); h.appendChild(archTag(k)); if (A[k].name !== A[k].short) h.append(' ' + A[k].name); d.appendChild(h);
      d.appendChild(el('p', null, win));
      const r = el('p', 'note'); r.append('つよい：' + strong + ' ／ よわい：' + weak); d.appendChild(r);
      const ic = el('div', 'pi'); for (const id of keys) ic.appendChild(NV.portrait(NV.UNIT_INDEX[id], 32)); d.appendChild(ic);
      return d;
    };
    return [
      el('h3', null, 'デッキの あいしょう'),
      triNode(),
      el('p', 'note', '▶ の さきの デッキに つよい。じゃんけんの ように、どれも どれかに つよくて どれかに よわい。'),
      card('beat', '安くて速いキャラで はやめに せめて、相手が 大豆を ためきる前に 城を こわす。', 'スタミナ（とうしに お金を つかって 守りが うすい）', 'ディフェンス（はんい攻撃で まとめて やられる）', ['sankyoudai', 'broccoli', 'ouendan', 'onisoisama', 'goutou']),
      card('ramp', 'とうしと 大豆かせぎキャラで 大豆を ふやし、超大型キャラで 押しつぶす。', 'ディフェンス（大型には 足止めが きかない）', 'アタック（そだつ前に せめられる）', ['kanezuru', 'shacho', 'chokkinbako', 'awanizaru', 'bakapan']),
      card('ctrl', 'かたい壁・はんい攻撃・鈍足や ふっとばしで、前線を うごかさない。', 'アタック（小さいキャラの むれに つよい）', 'スタミナ（大型に 足止めが きかず、火力も たりない）', ['ishigaki', 'sakuranbima', 'aoraji', 'gshark', 'fshark']),
      card('neutral', 'きほんキャラと 対策キャラで、あいてを 見てから 出しわける。', 'とくに なし（どれとも ごぶ）', 'とくに なし', ['daizuhei', 'kabemame', 'onooni', 'noppo', 'kinkoban']),
      card('combo', 'ひとりでは 弱いが、組み合わせて 化ける。射程3倍の のっぽまめ、空から とびこむ ユニユニ、アワニザルに コピー… など。同じキャラの 効果は 重ねがけ OK。', '組み合わせ しだい', '組み合わせ しだい', ['ahoraji', 'monomane', 'warpmame', 'romanhou', 'toomegane']),
      el('p', 'note', 'まぜても OK：スタミナ対策に「シャーク」（大型に3倍）、ためこむ相手に「ごうとう」や「強盗のシャーク」（たおした時に 大豆を うばう）など、対策キャラを 1〜2体 入れるのも 作戦。'),
      app.adv ? el('p', 'note', 'メタ（ふだんは割高）：「盾のシャーク」は 城がたたかれると 自動で出てくる 速攻対策。「きんこばん」は 前線に いる間だけ 大豆を ぬすまれたり もやされたり しなくなる。') : '',
      el('p', 'note', '城も デッキの いちぶ：ひっさつ技と とうしさき（とくい 2つ）で、同じ キャラでも 戦いかたが かわる。'),
    ];
  }

  function renderParty() {
    app.showMu = false;
    // わく
    const sl = $('p-slots');
    sl.textContent = '';
    for (let i = 0; i < 5; i++) {
      const id = app.party[i];
      const b = el('button', 'slot' + (id ? ' filled' : ''));
      b.appendChild(el('span', 'n', String(i + 1)));
      if (id) { b.appendChild(NV.portrait(NV.UNIT_INDEX[id], 48)); b.setAttribute('aria-label', NV.UNIT_INDEX[id].name + ' をはずす'); }
      b.onclick = () => {
        if (!id || app.ready) return;
        S.play('tap');
        app.party.splice(i, 1); store.set('party', app.party);
        app.detail = NV.UNIT_INDEX[id];
        renderParty();
      };
      sl.appendChild(b);
    }
    {
      const cs = NV.CASTLE_INDEX[app.castle];
      const b = el('button', 'slot filled castle');
      b.appendChild(el('span', 'n', '城'));
      b.appendChild(NV.castleIcon(cs, 48));
      b.setAttribute('aria-label', cs.name + '（城を えらぶ）');
      // 城の わくを おすと 一覧が「しろ」に かわる（キャラと 同じように えらべる）
      b.onclick = openGuard(() => { S.play('tap'); app.detail = cs; app.showMu = false; if (app.ready) { renderDetail(cs); return; } app.filter = 'castle'; renderParty(); });
      sl.appendChild(b);
    }
    // フィルタ
    const fl = $('p-filters');
    fl.textContent = '';
    for (const t of NV.COST_TABS) {
      const k = t.k;
      const b = el('button', 'btn win' + (app.filter === k ? ' sel' : ''));
      b.appendChild(el('span', null, t.label));
      if (t.sub) b.appendChild(el('small', null, t.sub));
      b.onclick = () => { S.play('tap'); app.filter = k; renderParty(); };
      fl.appendChild(b);
    }
    {
      const b = el('button', 'btn win tab-castle' + (app.filter === 'castle' ? ' sel' : ''));
      b.appendChild(el('span', null, 'しろ'));
      b.appendChild(el('small', null, NV.CASTLE_INDEX[app.castle].name));
      b.onclick = () => { S.play('tap'); app.filter = 'castle'; app.detail = NV.CASTLE_INDEX[app.castle]; renderParty(); };
      fl.appendChild(b);
    }
    // 一覧
    const gr = $('p-grid');
    const keep = gr.scrollTop;
    gr.textContent = '';
    if (app.filter === 'castle') {
      // 城の 一覧（キャラと 同じ 見た目。えらぶと その城に なる）
      const order = ['beat', 'ramp', 'ctrl', 'neutral'];
      for (const cs of NV.CASTLES.slice().sort((a, b) => (b.id === 'futsuu') - (a.id === 'futsuu') || order.indexOf(a.arch) - order.indexOf(b.arch))) {
        const on = cs.id === app.castle;
        const b = el('button', 'card win castle' + (on ? ' in' : ''));
        b.style.setProperty('--ac', NV.ARCH[cs.arch].color);
        const cin = el('span', 'cin');
        const pic = el('span', 'pic'); pic.appendChild(NV.castleIcon(cs, 40)); cin.appendChild(pic);
        const body = el('span', 'cb');
        body.appendChild(el('span', 'nm', cs.name));
        body.appendChild(el('span', 'cs', 'ひっさつ「' + cs.ult.name + '」'));
        // とくい 2つ（さいふは どの城も 同じ なので 出さない）
        const ce = el('span', 'cev');
        for (const k of cs.ev) { const it = el('i'); it.appendChild(NV.evIcon(k, 16)); it.append(NV.EV[k].name); ce.appendChild(it); }
        body.appendChild(ce);
        cin.appendChild(body);
        b.appendChild(cin);
        if (on) b.appendChild(el('span', 'chk', '城'));
        b.onclick = () => {
          app.detail = cs; app.showMu = false;
          if (app.ready || on) { renderDetail(cs); return; }
          S.play('tap'); app.castle = cs.id; store.set('castle', cs.id);
          renderParty();
        };
        gr.appendChild(b);
      }
      gr.scrollTop = keep;
      renderDetail(app.detail);
      renderPartyInfo();
      return;
    }
    const tab = NV.COST_TABS.find(t => t.k === app.filter) || NV.COST_TABS[0];
    const list = NV.UNITS.filter(d => !d.hidden && (tab.k === 'all' || (d.cost >= tab.min && d.cost <= tab.max))).sort((a, b) => a.cost - b.cost);
    for (const def of list) {
      const inP = app.party.indexOf(def.id);
      const b = el('button', 'card win' + (inP >= 0 ? ' in' : ''));
      b.style.setProperty('--ac', NV.ARCH[def.arch].color);
      const cin = el('span', 'cin');
      const pic = el('span', 'pic'); pic.appendChild(NV.portrait(def, 40)); pic.appendChild(el('span', 'co', NV.costShort(def) + '大豆')); cin.appendChild(pic);
      const body = el('span', 'cb');
      body.appendChild(el('span', 'nm', def.name));
      body.appendChild(el('span', 'cs', def.sum));
      cin.appendChild(body);
      b.appendChild(cin);
      if (inP >= 0) b.appendChild(el('span', 'chk', String(inP + 1)));
      b.onclick = () => {
        if (app.ready) { app.detail = def; app.showMu = false; renderDetail(def); return; }
        const i = app.party.indexOf(def.id);
        if (i >= 0) app.party.splice(i, 1);
        else if (app.party.length < 5) app.party.push(def.id);
        else { S.play('deny'); app.detail = def; app.showMu = false; renderDetail(def); return; }
        S.play('tap');
        store.set('party', app.party);
        app.detail = def;
        renderParty();
      };
      gr.appendChild(b);
    }
    gr.scrollTop = keep;
    renderDetail(app.detail);
    renderPartyInfo();
  }

  function renderPartyInfo() {
    const info = $('p-info');
    info.textContent = '';
    const go = $('p-go');
    const full = app.party.length === 5;
    if (app.mode === 'camp') {
      const c = NV.STAGES[app.campIdx];
      const t = el('span'); t.appendChild(el('b', null, c.name)); t.append(c.hell ? ' に おりる' : ' に いどむ');
      const foe = el('span', 'foe');
      for (const id of c.units) if (NV.UNIT_INDEX[id]) foe.appendChild(NV.portrait(NV.UNIT_INDEX[id], 28, 1));
      foe.appendChild(NV.castleIcon(NV.CASTLE_INDEX[c.castle], 28, 1));
      info.append(t, foe);
      setGo(go, full);
    } else if (app.mode === 'cpu') {
      const lv = ['よわい', 'ふつう', 'つよい'];
      const b1 = el('button', 'btn win'); b1.style.minHeight = '36px';
      b1.append('CPU：'); b1.appendChild(el('b', null, lv[app.cpuLv]));
      b1.onclick = () => { S.play('tap'); app.cpuLv = (app.cpuLv + 1) % 3; store.set('cpuLv', app.cpuLv); renderPartyInfo(); };
      const b2 = el('button', 'btn win'); b2.style.minHeight = '36px';
      const cd = app.cpuArch === 'custom' && app.cpuDeck;
      b2.append('あいてのデッキ：'); b2.appendChild(el('b', null, cd ? (app.cpuDeck.name || 'カスタム') : CPU_ARCH_NAME[app.cpuArch] || 'おまかせ'));
      b2.onclick = () => { S.play('tap'); showCpuDeckPick(); };
      info.append(b1, b2);
      // カスタムの 時は あいての デッキを 小さく 見せる
      if (cd) {
        const foe = el('span', 'foe');
        for (const id of app.cpuDeck.units) if (NV.UNIT_INDEX[id]) foe.appendChild(NV.portrait(NV.UNIT_INDEX[id], 26, 1));
        const ccs = NV.CASTLE_INDEX[app.cpuDeck.castle]; if (ccs) foe.appendChild(NV.castleIcon(ccs, 26, 1));
        info.appendChild(foe);
      }
      setGo(go, full);
    } else {
      const th = app.net && app.net.theirs;
      info.appendChild(el('span', null, app.code === 'free' ? 'フリーマッチ' : 'へや ' + app.code));
      const st = el('span'); st.append('あいて：' + (th ? theirName(th) + ' ' : '')); st.appendChild(el('b', null, th ? (th.ready ? 'じゅんびOK！' : 'えらびちゅう…') : 'まちぼうけ…'));
      info.appendChild(st);
      info.appendChild(el('span', 'dim', app.net ? app.net.kind : ''));
      go.disabled = !full;
      go.textContent = '';
      go.append(app.ready ? 'じゅんびOK！（とりけす）' : full ? 'じゅんびOK' : `あと ${5 - app.party.length}たい`);
      if (full) go.appendChild(goCastle());
      go.classList.toggle('ready', app.ready);
    }
  }
  // しゅつげきボタンに いまの 城を 出す（城の かえわすれ ぼうし）
  function goCastle() {
    const cs = NV.CASTLE_INDEX[app.castle], t = el('small', 'gocs');
    t.appendChild(NV.castleIcon(cs, 22)); t.append(cs.name);
    return t;
  }
  function setGo(go, full) {
    go.textContent = '';
    go.append(full ? 'しゅつげき！' : `あと ${5 - app.party.length}たい`);
    if (full) go.appendChild(goCastle());
    go.disabled = !full;
    go.classList.remove('ready');
  }

  $('p-go').onclick = () => {
    if (app.party.length !== 5) return;
    S.play('tap');
    if (app.mode === 'cpu') return startCpuBattle();
    if (app.mode === 'camp') return startCampBattle(app.campIdx);
    app.ready = !app.ready;
    if (app.mode === 'guest') app.net.setMine({ ready: app.ready, party: app.ready ? app.party.slice() : null, castle: app.ready ? app.castle : null });
    else app.net.setMine({ ready: app.ready });
    renderParty();
    tryStartHost();
  };
  $('p-back').onclick = () => { S.play('tap'); leaveOnline(); if (app.mode === 'camp') showCamp(app.campIdx); else show('title'); };
  $('p-preset').onclick = openGuard(() => { S.play('tap'); showPresets(); });
  $('p-decks').onclick = openGuard(() => { S.play('tap'); showDecks(); });
  $('p-match').onclick = () => { S.play('tap'); app.showMu = !app.showMu; renderDetail(app.detail); };
  const theirName = th => cleanName(th && th.prof && th.prof.name) || 'あいて';

  function openParty(mode) {
    app.mode = mode;
    app.ready = false;
    app.detail = null;
    show('party');
    renderParty();
  }

  // ------------------------------------------------------------ ぜんこくせいは
  //   camp.clear … せいはした 国の 数（つぎに いどめる 国の 番号） / camp.best … 国ごとの いちばん 速い クリア（秒）
  const CK = 'camp';
  const camp = Object.assign({ clear: 0, best: {} }, store.get(CK, {}));
  const saveCamp = () => store.set(CK, camp);
  const NC = NV.COUNTRIES.length;
  const campDone = () => camp.clear >= NC;                    // Z国まで せいは（じごくが ひらく）
  const hellDone = () => camp.clear >= NV.STAGES.length;      // じごくも ぜんぶ
  const maxSel = () => Math.min(camp.clear, NV.STAGES.length - 1);
  function updateTitleCamp() {
    const b = $('t-camp'); if (!b) return;
    b.textContent = 'ぜんこくせいは';
    const c = NV.STAGES[maxSel()];
    b.appendChild(el('small', null, hellDone() ? 'じごくも せいは！' : campDone() ? 'じごく ' + c.name : camp.clear ? c.name + 'から' : 'A国から はじめる'));
  }
  function showCamp(sel) {
    app.mode = null;
    app.campSel = Math.max(0, Math.min(sel != null ? sel : Math.min(camp.clear, NC - 1), maxSel()));
    app.campView = app.campSel >= NC ? 'hell' : 'map';
    show('camp');
    renderCamp();
  }
  function renderCamp() {
    const info = $('c-info');
    info.textContent = '';
    const map = $('c-map');
    map.textContent = '';
    const hell = app.campView === 'hell' && campDone();
    map.classList.toggle('hell', hell);
    $('s-camp').classList.toggle('hell', hell);
    if (hell) {
      // じごく：4つの 階層
      const n = Math.max(0, Math.min(camp.clear - NC, NV.HELL.length));
      info.append('じごく とっぱ '); info.appendChild(el('b', null, n + ' / ' + NV.HELL.length)); info.append(hellDone() ? '　じごくも せいは！' : '　ふかく おりていこう');
      const up = el('button', 'ctile up', '▲ 地上へ もどる');
      up.onclick = () => { S.play('tap'); app.campView = 'map'; app.campSel = NC - 1; renderCamp(); };
      map.appendChild(up);
      for (const c of NV.HELL) {
        const lock = c.idx > camp.clear, clear = c.idx < camp.clear, now = c.idx === camp.clear;
        const t = el('button', 'ctile hl' + (lock ? ' lock' : '') + (clear ? ' clear' : '') + (now ? ' now' : '') + (c.idx === app.campSel ? ' sel' : ''));
        t.setAttribute('aria-label', c.name + (lock ? '（まだ いけない）' : ''));
        const l = el('span', 'l'); l.append(c.name); t.appendChild(l);
        if (!lock) { t.appendChild(NV.castleIcon(NV.CASTLE_INDEX[c.castle], 32, 1)); t.appendChild(el('span', 'sub', c.sub)); }
        t.onclick = () => { if (lock) { S.play('deny', 0.6); return; } S.play('tap'); app.campSel = c.idx; renderCamp(); };
        map.appendChild(t);
      }
      renderCampDetail();
      return;
    }
    const n = Math.min(camp.clear, NC);
    info.append('せいは '); info.appendChild(el('b', null, n + ' / ' + NC)); info.append(campDone() ? '　ぜんこく せいは！ おめでとう！' : '　国を えらんで いどもう');
    for (const c of NV.COUNTRIES) {
      const lock = c.idx > camp.clear, clear = c.idx < camp.clear, now = c.idx === camp.clear;
      const t = el('button', 'ctile' + (lock ? ' lock' : '') + (clear ? ' clear' : '') + (now ? ' now' : '') + (c.idx === app.campSel ? ' sel' : ''));
      t.setAttribute('aria-label', c.name + (lock ? '（まだ いけない）' : ''));
      const l = el('span', 'l'); l.append(lock ? '？' : c.id); if (!lock) l.appendChild(el('small', null, '国')); t.appendChild(l);
      if (!lock) t.appendChild(NV.castleIcon(NV.CASTLE_INDEX[c.castle], 32, 1));
      t.appendChild(el('span', 'st', '★'.repeat(NV.campLevel(c.idx).stars)));
      t.onclick = () => { if (lock) { S.play('deny', 0.6); return; } S.play('tap'); app.campSel = c.idx; renderCamp(); };
      map.appendChild(t);
    }
    // Z国を せいはすると あらわれる じごくの 入り口（あいている 2マス）
    if (campDone()) {
      const g = el('button', 'ctile gate' + (hellDone() ? ' clear' : ' now'));
      g.setAttribute('aria-label', 'じごくへの 入り口');
      const l = el('span', 'l'); l.append('じごく'); g.appendChild(l);
      g.appendChild(el('span', 'sub', hellDone() ? 'せいは' : '▼ 入り口'));
      g.onclick = () => { S.play('tap'); app.campView = 'hell'; app.campSel = Math.max(NC, maxSel()); renderCamp(); };
      map.appendChild(g);
    }
    renderCampDetail();
  }
  function campLvLines(lv) {
    const L = [];
    const cpu = ['よわい', 'ふつう', 'つよい'][lv.cpu];
    L.push(['CPUの うでまえ：' + cpu, lv.cpu === 2 ? 'up' : lv.cpu === 0 ? 'down' : '']);
    const p = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
    if (lv.inc) L.push(['大豆の たまる はやさ ' + p(lv.inc), lv.inc > 0 ? 'up' : 'down']);
    if (lv.atk) L.push(['攻撃力 ' + p(lv.atk), lv.atk > 0 ? 'up' : 'down']);
    if (lv.def) L.push(['受ける ダメージ -' + Math.round(lv.def * 100) + '%', 'up']);
    if (lv.money) L.push(['さいしょの 大豆 +' + lv.money, 'up']);
    if (lv.farm) L.push(['さいしょから さいふ Lv' + (lv.farm + 1), 'up']);
    return L;
  }
  function campHint(c) {
    if (c.hint) return 'ヒント：' + c.hint;
    if (c.arch === 'neutral') return 'ヒント：バランス型。あいしょうで 勝ちにくいので、キャラの 強さで しょうぶ。';
    if (c.arch === 'combo') return 'ヒント：コンボ型。かなめの キャラを はやめに たおすか、そろう前に せめよう。';
    const k = Object.keys(NV.ARCH).find(a => NV.ARCH[a].beats === c.arch);
    return k ? `ヒント：${NV.ARCH[c.arch].name} には ${NV.ARCH[k].name} が つよい。` : '';
  }
  function renderCampDetail() {
    const c = NV.STAGES[app.campSel], lv = NV.campLevel(c.idx);
    const box = $('c-detail');
    box.textContent = '';
    box.scrollTop = 0;
    const h = el('h3');
    h.appendChild(NV.castleIcon(NV.CASTLE_INDEX[c.castle], 36, 1));
    h.append(c.name + ' ');
    if (c.hell) h.appendChild(el('span', 'hsub', c.sub + ' '));
    h.appendChild(archTag(c.arch));
    if (!c.hell) h.appendChild(el('span', 'stars', '★'.repeat(lv.stars) + '☆'.repeat(5 - lv.stars)));
    box.appendChild(h);
    // あいての デッキ（タップで ひとこと）
    const foe = el('div', 'foe');
    const say = el('p', 'note', 'あいての デッキ（タップで せつめい）');
    c.units.forEach(id => {
      const d = NV.UNIT_INDEX[id]; if (!d) return;
      const b = el('button'); b.appendChild(NV.portrait(d, 40, 1));
      b.onclick = () => { S.play('tap'); for (const x of foe.children) x.classList.remove('sel'); b.classList.add('sel'); say.textContent = `${d.name}（${NV.costText(d)}大豆）：${d.sum}`; };
      foe.appendChild(b);
    });
    const cs = NV.CASTLE_INDEX[c.castle];
    const cb = el('button'); cb.appendChild(NV.castleIcon(cs, 40, 1));
    cb.onclick = () => { S.play('tap'); for (const x of foe.children) x.classList.remove('sel'); cb.classList.add('sel'); say.textContent = `${cs.name}：ひっさつ「${cs.ult.name}」 ${cs.ult.desc}`; };
    foe.appendChild(cb);
    box.appendChild(foe);
    box.appendChild(say);
    const ul = el('ul', 'lv');
    for (const [t, k] of campLvLines(lv)) ul.appendChild(el('li', k || null, t));
    box.appendChild(ul);
    box.appendChild(el('p', 'hint', campHint(c)));
    const best = camp.best[c.id];
    if (c.idx < camp.clear) box.appendChild(el('p', 'note', (c.hell ? 'とっぱ ずみ' : 'せいは ずみ') + (best ? `（いちばん はやい クリア ${fmtTime(best)}）` : '')));
    const go = $('c-go');
    go.textContent = c.idx < camp.clear ? 'もういちど いどむ' : c.hell ? 'へんせいして おりる！' : 'へんせいして いどむ！';
    go.onclick = () => { S.play('tap'); openCampParty(c.idx); };
  }
  function openCampParty(i) {
    leaveOnline();
    app.campIdx = i;
    openParty('camp');
  }
  $('c-back').onclick = () => { S.play('tap'); show('title'); updateTitleCamp(); };
  $('c-save').onclick = openGuard(() => {
    S.play('tap');
    overlay('セーブ・ロード', ['ぜんこくせいは の すすみぐあいも いっしょに 保存・よみこみ されます。'], [
      ['ファイルに 保存', () => exportSave()],
      ['よみこむ', () => importDialog()],
      ['とじる', closeOverlay],
    ], OUT);
  });
  app.showCamp = i => showCamp(i); // テスト用

  // ------------------------------------------------------------ オンライン（ロビー）
  function onlineBox(nodes) { const b = $('online-box'); b.textContent = ''; for (const n of nodes) b.appendChild(typeof n === 'string' ? el('p', null, n) : n); }
  function btnRow(list) { const r = el('div', 'row'); r.style.marginTop = '.5em'; for (const [t, f, dis] of list) { const b = el('button', 'btn win', t); b.disabled = !!dis; b.onclick = () => { S.play('tap'); f(); }; r.appendChild(b); } return r; }

  function openOnline() {
    leaveOnline();
    if (!prof.name) return askName(openOnline);
    show('online');
    const art = NV.Net.inArtifact();
    onlineBox([
      el('h2', null, 'オンライン たいせん'),
      el('p', null, myName() + ' さん、どうやって あいてを さがす？'),
      btnRow([['すぐに たいせん（ばんごう なし）', freeMatch]]),
      el('p', 'note', '「すぐに たいせん」を 2人が おすと、自動で つながります。おなじ時間に ほかの人も さがしているときは ばんごうで。'),
      btnRow([['ばんごうで へやを つくる', hostRoom], ['ばんごうで へやに はいる', joinPad]]),
      el('p', 'note', 'つうしん：' + NV.Net.kindName() + (art ? '（Claude に サインインして この ページを ひらいている ひと どうし）' : '（インターネット ごしに 2だいを つなぐ）')),
      btnRow([['もどる', () => show('title')]]),
    ]);
  }

  async function freeMatch() {
    onlineBox([el('h2', null, 'あいてを さがしています…')]);
    try {
      const net = await NV.Net.open('w', 'free');
      app.net = net; app.code = 'free';
      wireNet(net);
      net.setMine({ ph: 'wait', prof: publicProf(), known: knownList() });
      const dots = el('div', 'code', '・・・');
      let i = 0;
      app.searchTimer = setInterval(() => { i = (i + 1) % 4; dots.textContent = '・'.repeat(i + 1); }, 400);
      onlineBox([
        el('h2', null, 'あいてを さがしています'),
        dots,
        el('p', 'note', 'もうひとりも「すぐに たいせん」を おしてね。 ／ つうしん：' + net.kind),
        btnRow([['やめる', () => { leaveOnline(); openOnline(); }]]),
      ]);
    } catch (e) { netFail(e); }
  }

  async function hostRoom() {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    onlineBox([el('h2', null, 'へやを じゅんびちゅう…')]);
    try {
      const net = await NV.Net.open('h', code);
      app.net = net; app.code = code;
      wireNet(net);
      net.setMine({ ph: 'wait', prof: publicProf(), known: knownList() });
      onlineBox([
        el('h2', null, 'へやを つくったよ'),
        'あいてに この ばんごうを つたえてね',
        el('div', 'code', code),
        el('p', 'note', 'あいてを まっています… ／ つうしん：' + net.kind),
        btnRow([['やめる', () => { leaveOnline(); openOnline(); }]]),
      ]);
    } catch (e) {
      if (e && e.message === 'code-taken') return hostRoom();
      netFail(e);
    }
  }

  function joinPad() {
    let code = '';
    const disp = el('div', 'code', '____');
    const pad = el('div', 'keypad');
    const upd = () => { disp.textContent = (code + '____').slice(0, 4); ok.disabled = code.length !== 4; };
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'けす', '0']) {
      const b = el('button', 'btn win', k);
      b.onclick = () => { S.play('tap'); if (k === 'けす') code = code.slice(0, -1); else if (code.length < 4) code += k; upd(); };
      pad.appendChild(b);
    }
    const ok = el('button', 'btn win', 'はいる');
    ok.onclick = () => { S.play('tap'); joinRoom(code); };
    pad.appendChild(ok);
    onlineBox([el('h2', null, 'へやの ばんごうを いれてね'), disp, pad, btnRow([['もどる', openOnline]])]);
    upd();
  }

  async function joinRoom(code) {
    onlineBox([el('h2', null, 'へや ' + code + ' を さがしています…')]);
    try {
      const net = await NV.Net.open('g', code);
      app.net = net; app.code = code;
      wireNet(net);
      net.setMine({ ph: 'join', prof: publicProf(), known: knownList() });
      app.joinTimer = setTimeout(() => {
        if (app.net === net && !net.theirs) { leaveOnline(); onlineBox([el('h2', null, 'へやが みつからない…'), 'ばんごうを たしかめて もう一度。あいてが「へやを つくる」に なっているか かくにんしてね。', btnRow([['もどる', openOnline]])]); }
      }, 12000);
    } catch (e) { netFail(e); }
  }

  function netFail(e) {
    console.warn(e);
    const art = NV.Net.inArtifact();
    const msg = art
      ? 'この ひらきかたでは オンライン たいせんが できません。Claude に サインインして、この ページを きょうゆう された ひと どうしで ひらいてね。'
      : 'つうしんの じゅんびに しっぱいしました。インターネットに つながっているか たしかめてね。';
    onlineBox([el('h2', null, 'つながらなかった…'), msg, el('p', 'note', 'エラー：' + (e && e.message || e)), btnRow([['もどる', openOnline]])]);
  }

  function leaveOnline() {
    clearTimeout(app.joinTimer); clearInterval(app.searchTimer);
    if (app.net) { try { app.net.close(); } catch (e) { /* なし */ } }
    app.net = null; app.ready = false;
  }

  function wireNet(net) {
    net.onStatus(s => {
      if (net !== app.net) return;
      if (s === 'left') disconnected('あいてが いなくなりました');
      if (s === 'notfound' && !net.theirs) { leaveOnline(); onlineBox([el('h2', null, 'へやが みつからない…'), 'ばんごうを たしかめて もう一度。', btnRow([['もどる', openOnline]])]); }
    });
    net.onTheirs(th => {
      if (net !== app.net) return;
      clearInterval(app.searchTimer);
      if (th.prof) { app.oppProf = th.prof; mergeKnown([th.prof].concat(Array.isArray(th.known) ? th.known : [])); }
      if (app.mode === 'host' || net.role === 'h') onHostTheirs(th); else onGuestTheirs(th);
    });
  }

  function disconnected(msg) {
    if (app.screen === 'result') { leaveOnline(); updateRematch(); return; }
    const B = app.B;
    if (B) B.dead = true;
    leaveOnline();
    overlay('つうしん', [msg], [['メニューへ', () => { closeOverlay(); show('title'); }]]);
  }

  // もういちど：ふたりとも「もういちど」を おしたら へんせい画面へ（デッキは そのまま。かえても いい）
  function updateRematch() {
    if (app.screen !== 'result') return;
    const btn = $('r-again'), note = $('r-again-note');
    if (!btn || !note) return;
    const net = app.net, th = net && net.theirs;
    if (!net) {
      btn.disabled = true; btn.textContent = 'もういちど できない';
      note.textContent = 'あいてが いなくなった';
      return;
    }
    const theyWant = !!th && th.again === app.lastBid;
    const go = app.again && (theyWant || (app.mode === 'guest' && th && th.ph === 'party'));
    if (go) {
      S.play('farm');
      app.B = null;
      if (app.mode === 'host') { net.setMine({ ph: 'party', res: null }); openParty('host'); }
      else openParty('guest');
      return;
    }
    btn.disabled = app.again;
    btn.textContent = app.again ? 'まっています…' : 'もういちど';
    note.textContent = theyWant ? 'あいては さいせんきぼうだ！' : app.again ? 'あいても「もういちど」を おすと へんせい画面へ' : '同じ あいてと もういちど たたかえる（デッキは かえても いい）';
  }

  // ホスト側：相手（ゲスト）の状態
  function onHostTheirs(th) {
    if (th.role !== 'g') return;
    if (app.screen === 'result') { updateRematch(); return; }
    if (app.screen === 'online') { S.play('farm'); app.net.setMine({ ph: 'party' }); openParty('host'); return; }
    if (app.screen === 'party') { renderPartyInfo(); tryStartHost(); return; }
    if (app.screen === 'battle' && app.B && th.in && th.in.b === app.B.bid) {
      for (const it of th.in.l || []) {
        if (it.s > app.B.lastSeq) { app.B.lastSeq = it.s; app.B.battle.command(1, it.c); }
      }
    }
  }
  function tryStartHost() {
    if (app.mode !== 'host' || !app.ready || !app.net) return;
    const th = app.net.theirs;
    if (!th || !th.ready) return;
    let gp = Array.isArray(th.party) ? th.party.filter(id => NV.UNIT_INDEX[id]) : [];
    gp = [...new Set(gp)].slice(0, 5);
    if (gp.length < 5) gp = NV.PRESETS[0].units.slice();
    startBattle({ mode: 'host', me: 0, parties: [app.party.slice(), gp], castles: [app.castle, castleOk(th.castle)] });
  }

  // ゲスト側：相手（ホスト）の状態
  function onGuestTheirs(th) {
    if (th.role !== 'h') return;
    clearTimeout(app.joinTimer);
    if (app.screen === 'result') { updateRematch(); return; }
    if (app.screen === 'online' && (th.ph === 'party' || th.ph === 'wait')) { S.play('farm'); openParty('guest'); return; }
    if (app.screen === 'party') {
      renderPartyInfo();
      if (th.ph === 'battle' && th.bid && th.sn) startBattle({ mode: 'guest', me: 1, bid: th.bid, parties: [[], app.party.slice()], castles: [null, app.castle] });
      return;
    }
    const B = app.B;
    if (app.screen === 'battle' && B && B.mode === 'guest') {
      if (th.bid !== B.bid) return;
      if (th.sn && (!B.cur || th.sn.t > B.cur.t)) {
        const now = performance.now();
        if (B.recvAt) B.gap = B.gap * 0.8 + Math.min(300, now - B.recvAt) * 0.2;
        B.prev = B.cur; B.cur = th.sn; B.recvAt = now;
        R.ingest(B.cur);
      }
      if (th.ph === 'end' && th.res && !B.over) { B.over = th.res; R.endBoom(th.res.winner); finishBattle(th.res); }
    }
  }

  // ------------------------------------------------------------ バトル
  const R = new NV.Renderer($('cv'));
  R.zoom = +store.get('zoom', 1) || 1;
  R.onGold = () => { const m = $('b-money'); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); };

  // CPU戦の あいての デッキを えらぶ（タイプで おおまかに ／ デッキを そのまま 指定）
  const CPU_ARCH_NAME = { random: 'おまかせ', beat: 'アタック', ramp: 'スタミナ', ctrl: 'ディフェンス', neutral: 'バランス', combo: 'コンボ' };
  function showCpuDeckPick(tab) {
    tab = tab || app.cpuDeckTab || 'preset'; app.cpuDeckTab = tab;
    const setArch = k => { S.play('tap'); app.cpuArch = k; store.set('cpuArch', k); closeOverlay(); renderPartyInfo(); };
    const setDeck = d => {
      if (!setCpuDeck(d)) return;
      S.play('tap');
      closeOverlay(); renderPartyInfo();
    };
    // タイプで えらぶ（おすすめデッキの 中から ランダム）
    const grid = el('div', 'set-grid');
    for (const k of ['random', 'beat', 'ramp', 'ctrl', 'neutral', 'combo']) {
      const b = el('button', 'btn win' + (app.cpuArch === k ? ' sel' : ''));
      if (k !== 'random') b.appendChild(archTag(k)); else b.append('おまかせ');
      b.onclick = () => setArch(k);
      grid.appendChild(b);
    }
    // デッキを そのまま えらぶ（カスタム）
    const tabs = el('div', 'row filters');
    for (const [k, n] of [['preset', 'おすすめ'], ['mine', 'じぶん'], ['hist', 'たたかった']]) {
      const b = el('button', 'btn win' + (k === tab ? ' sel' : ''), n);
      b.onclick = () => { S.play('tap'); showCpuDeckPick(k); };
      tabs.appendChild(b);
    }
    const list = el('div', 'preset-list decks');
    if (tab === 'preset') {
      for (const p of NV.PRESETS) list.appendChild(deckRow({ name: p.name, units: p.units, castle: p.castle, note: p.desc }, () => setDeck(p)));
    } else if (tab === 'mine') {
      if (app.party.length) list.appendChild(deckRow({ name: 'いまの じぶんの デッキ（ミラー）', units: app.party, castle: app.castle }, () => setDeck({ name: 'ミラー', units: app.party, castle: app.castle })));
      if (!myDecks.length) list.appendChild(el('p', 'note', 'デッキちょうに ほぞんした デッキは まだ ありません。'));
      for (const d of slotDecks().filter(Boolean)) list.appendChild(deckRow(d, () => setDeck(d)));
    } else if (tab === 'hist') {
      // たたかった あいての デッキ（同じ デッキは 1つに まとめる）
      const seen = new Set();
      for (const h of hist) {
        const k = deckKey(h.op); if (seen.has(k)) continue; seen.add(k);
        const nm = h.mode === 'cpu' ? deckName(h.op.units) : (h.foe + 'の デッキ').slice(0, 12);
        list.appendChild(deckRow({ name: nm, units: h.op.units, castle: h.op.castle, note: (HIST_MODE[h.mode] || '') + '・' + h.foe + '・' + histRec(h) }, () => setDeck({ name: nm, units: h.op.units, castle: h.op.castle })));
      }
      if (!seen.size) list.appendChild(el('p', 'note', 'まだ たたかった デッキの きろくが ありません。'));
    }
    overlay('あいての デッキ', [el('div', 'sub', 'タイプで えらぶ（その タイプの おすすめデッキから ランダム）'), grid, el('div', 'sub', 'デッキを えらぶ（カスタム：その デッキと たたかう）'), tabs, list], [['とじる', closeOverlay]], OUT);
  }
  function startCpuBattle() {
    const cp = app.cpuArch === 'custom' && app.cpuDeck && app.cpuDeck.units && app.cpuDeck.units.length
      ? { units: app.cpuDeck.units.filter(id => NV.UNIT_INDEX[id]), castle: castleOk(app.cpuDeck.castle) }
      : NV.pickCpuParty(app.cpuArch === 'custom' ? 'random' : app.cpuArch);
    startBattle({ mode: 'cpu', me: 0, parties: [app.party.slice(), cp.units], castles: [app.castle, cp.castle] });
  }
  function startCampBattle(i) {
    const c = NV.STAGES[i], lv = NV.campLevel(i);
    startBattle({ mode: 'cpu', me: 0, parties: [app.party.slice(), c.units.slice()], castles: [app.castle, c.castle], cpuLv: lv.cpu, handi: [null, lv], camp: i, foeName: c.name });
  }

  function startBattle(o) {
    const B = {
      mode: o.mode, me: o.me, party: o.me === 0 ? o.parties[0] : o.parties[1],
      castle: NV.CASTLE_INDEX[castleOk((o.castles || [])[o.me])],
      acc: 0, prev: null, cur: null, recvAt: 0, gap: 66, seq: 0, list: [], lastSeq: 0, pub: 0, over: null, dead: false,
      bid: o.bid || Math.random().toString(36).slice(2, 8), t0: performance.now(),
      seen: new Set(), sel: null,
      names: [myName(), o.foeName || (o.mode === 'cpu' ? 'CPU（' + ['よわい', 'ふつう', 'つよい'][app.cpuLv] + '）' : theirName(app.net && app.net.theirs))],
      camp: o.camp != null ? o.camp : null,
      advRun: !!o.advRun, speed: o.advRun ? (store.get('advSpeed', 1) || 1) : 1,
      oppId: o.mode === 'cpu' ? null : (app.oppProf && app.oppProf.id) || null,
    };
    if (o.mode !== 'guest') {
      B.battle = new NV.Battle({ parties: o.parties, castles: (o.castles || []).map(castleOk), seed: (Math.random() * 1e9) | 0, handi: o.handi || [], hp: o.hp || null, adv: o.adv || null });
      if (o.mode === 'cpu') B.cpu = new NV.Cpu(B.battle, 1, o.cpuLv != null ? o.cpuLv : app.cpuLv, (Math.random() * 1e6) | 0);
      B.cur = B.battle.snapshot(B.me);
    }
    app.B = B;
    show('battle');
    buildHud(B);
    R.reset(B.me);
    // 背景：たたかいの ID から きめる（オンラインは 2人とも 同じ 景色）
    { let h = 7; for (const ch of String(B.bid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; R.theme = NV.BG_THEMES[h % NV.BG_THEMES.length]; }
    if (o.camp != null && NV.STAGES[o.camp].hell) R.theme = NV.HELL_THEME;   // じごくは いつも じごくの 景色
    if (o.theme) R.theme = o.theme;
    sizeCanvases();
    app.again = false;
    if (o.mode === 'host') app.net.setMine({ ph: 'battle', bid: B.bid, ready: false, sn: fitSn(B.battle.snapshot(1)), res: null, known: null, decks: null, again: null });
    if (o.mode === 'guest') app.net.setMine({ ready: false, in: { b: B.bid, l: [] }, known: null, decks: null, again: null });
    $('lb-me').textContent = B.names[0] + 'の しろ';
    $('lb-en').textContent = B.names[1] + 'の しろ';
    closeInfo();
    $('b-pinch').classList.remove('on');
    R.showNames = app.showNames;
    R.markOn = hasAssassin(B);
    $('b-names').classList.toggle('sel', app.showNames);
    $('b-pause').textContent = o.mode === 'cpu' ? 'II' : 'こうさん';
    const cs0 = o.camp != null ? NV.STAGES[o.camp] : null;
    banner(o.bannerText || (cs0 ? (cs0.hell ? cs0.name + '「' + cs0.sub + '」へ…' : cs0.name + ' に しんこう！') : 'バトル スタート！'), 1600);
    const sp = $('b-speed'); if (sp) { sp.style.display = B.advRun ? '' : 'none'; sp.textContent = '×' + B.speed; }
    S.play('start');
    $('b-tip').style.display = '';
    setTimeout(() => { $('b-tip').style.display = 'none'; }, 6000);
  }

  function fitSn(sn) {
    let s = JSON.stringify(sn);
    if (s.length > 3300) { sn.e = sn.e.slice(-8); s = JSON.stringify(sn); }
    if (s.length > 3300) { sn.u = sn.u.filter(u => u[5] !== 4); }
    return sn;
  }

  function banner(text, ms) {
    const b = $('banner');
    b.textContent = text; b.classList.add('on');
    clearTimeout(banner.t);
    if (ms) banner.t = setTimeout(() => b.classList.remove('on'), ms);
  }

  const hud = { slots: [], last: {} };
  function buildHud(B) {
    const wrap = $('b-slots');
    wrap.textContent = '';
    hud.slots = [];
    hud.last = {}; hud.efPrev = null; closeInv();
    B.party.forEach((id, i) => {
      const def = NV.UNIT_INDEX[id];
      const b = el('button', 'btn win uslot');
      b.setAttribute('aria-label', def.name);
      const pic = NV.portrait(def, 44);
      b.appendChild(pic);
      const cost = el('span', 'cost', String(def.cost));
      b.appendChild(cost);
      const cd = el('div', 'cd'); cd.style.height = '0%';
      b.appendChild(cd);
      // 値段が かわる キャラ：数えている ものを 表示（ラジ3・たおれ12 など）
      const cdn = NV.ab(def, 'costDown');
      const cnt = cdn ? el('span', 'cnt', NV.costDownLabel(cdn) + ' 0' + (cdn.by === 'ult' ? '%' : '') + (cdn.need != null ? '/' + cdn.need : '')) : null;
      if (cnt) b.appendChild(cnt);
      // いぬ：あつめた 玉の 数
      const orb = NV.wishy(def) ? el('span', 'cnt orb', '玉 0/7') : null;
      if (orb) b.appendChild(orb);
      // ブチョー：右どなりに 効く しるし
      const rrMark = d => { const a = NV.ab(d, 'resetRight'); return a ? el('span', 'rr' + (a.left ? ' left' : ''), a.left ? '◀' : '▶') : null; };
      const rr = rrMark(def);
      if (rr) b.appendChild(rr);
      // しんか：右上の ↑ を おすと しんかの まど（召喚とは べつ）
      const ev = NV.evoOf(def) ? el('span', 'evb', '↑') : null;
      if (ev) {
        ev.setAttribute('role', 'button'); ev.setAttribute('aria-label', 'しんか');
        const stop = e => e.stopPropagation();
        ev.addEventListener('pointerdown', stop); ev.addEventListener('pointerup', stop); ev.addEventListener('contextmenu', e => e.preventDefault());
        ev.addEventListener('click', e => { e.stopPropagation(); openEvo(i); });
        b.appendChild(ev);
      }
      // タップで召喚／長押しで名前と能力
      longPress(b, () => tapSlot(i, b), () => showSlotTip(hud.slots[i].def, b, i));
      wrap.appendChild(b);
      hud.slots.push({ b, cost, cd, def, cnt, cdn, orb, pic, ev, rr, rrMark });
    });
    $('b-evo').classList.remove('on');
    // ブチョーで 右どなりが リセットされたら ボタンを 光らせる
    // ブチョー：もう1回 出せる わくを ぴかぴか（.go は 大きい ボタン用の クラスなので つかわない）
    R.onReset = slot => { const h = hud.slots[slot]; if (!h) return; h.b.classList.remove('rgo'); void h.b.offsetWidth; h.b.classList.add('rgo'); setTimeout(() => h.b.classList.remove('rgo'), 1000); };
    // 城：ひっさつ技
    const cs = B.castle || NV.CASTLE_INDEX.futsuu;
    $('u-name').textContent = cs.ult.name;
    $('b-ult').style.setProperty('--uc', cs.color);
    const ic = $('bean-ic');
    const c = ic.getContext('2d'); c.clearRect(0, 0, 7, 6); c.drawImage(NV.icon('bean').cv, 0, 0);
  }

  // タップ／長押し（長押しの間だけ せつめいを 出す）
  function longPress(b, onTap, onLong) {
    b.dataset.lp = '1';
    let lp = null, shown = false;
    b.addEventListener('pointerdown', () => {
      shown = false;
      clearTimeout(lp);
      lp = setTimeout(() => { shown = true; onLong(); }, 380);
    });
    const end = () => { clearTimeout(lp); hideSlotTip(); };
    b.addEventListener('pointerup', () => { const wasShown = shown; end(); if (!wasShown) onTap(); });
    b.addEventListener('pointerleave', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } else if (e.key === 'ContextMenu') { e.preventDefault(); onLong(); } });
    b.addEventListener('keyup', e => { if (e.key === 'ContextMenu') hideSlotTip(); });
  }

  function showSlotTip(def, btn, i) {
    const box = $('b-slottip');
    box.textContent = '';
    const cur = app.B && app.B.cur && i != null ? app.B.cur.co[i] : def.cost;
    const h = el('div', 'ih'); h.appendChild(NV.portrait(def, 40)); h.appendChild(el('span', null, def.name)); h.appendChild(el('span', 'co', cur + '大豆'));
    box.appendChild(h);
    box.appendChild(el('p', 'sum', def.sum));
    const cdn = NV.ab(def, 'costDown');
    if (cdn) box.appendChild(el('p', 'note', NV.abilityText(cdn)));
    const rra = NV.ab(def, 'resetRight');
    if (rra) {
      const j = i + (rra.left ? -1 : 1);
      const nd = app.B && app.B.party[j] && NV.UNIT_INDEX[app.B.party[j]];
      box.appendChild(el('p', 'note', nd ? `出すと ${nd.name} が すぐ 出せる` : (rra.left ? '左' : '右') + 'どなりに キャラが いない'));
    }
    const ev = NV.evoOf(def);
    if (ev) box.appendChild(el('p', 'note', `右上の ↑ で しんか（${C.EVO_COST}大豆）→ ${ev.name}：${ev.sum}`));
    placeTip(box, btn);
  }
  // ひっさつ技に のっている 強化（城の 近くの 火力アップ・射程アップ・攻撃速度アップ・軍備）
  function ultModText(uf) {
    if (!uf) return '';
    const cs = (app.B && app.B.castle) || NV.CASTLE_INDEX.futsuu, u = cs.ult, t = [];
    const f = v => Math.round(v * 100) / 100;
    if (u.dmg != null && Math.abs(uf[0] - 1) > 0.01) t.push('威力×' + f(uf[0]));
    if ((u.range != null || u.type === 'missile') && uf[1] > 1.01) t.push((u.type === 'missile' ? 'はんい' : '射程') + '×' + f(uf[1]));
    if (uf[2] > 1.01) t.push('たまる はやさ×' + f(uf[2]));
    return t.join('・');
  }
  function showCastleTip(kind, btn) {
    const B = app.B; if (!B) return;
    const cs = B.castle, box = $('b-slottip');
    box.textContent = '';
    const h = el('div', 'ih'); h.appendChild(NV.castleIcon(cs, 36)); h.appendChild(el('span', null, cs.name));
    box.appendChild(h);
    box.appendChild(el('p', null, `ひっさつ「${cs.ult.name}」 ${cs.ult.desc}`));
    if (cs.sup) box.appendChild(el('p', null, `超ひっさつ「${cs.sup.name}」 ${cs.sup.desc}`));
    box.appendChild(el('p', 'note', 'ゲージ 100%で ひっさつ。つかわずに 200%まで ためると 超ひっさつに なる。'));
    const mt = ultModText(B.cur && B.cur.uf);
    box.appendChild(el('p', 'note', mt ? 'いま のっている 強化：' + mt : '城の 近くに 火力アップ・射程アップ・攻撃速度アップの キャラが いると、ひっさつ技も 強くなる'));
    placeTip(box, btn);
  }
  function placeTip(box, btn) {
    box.classList.add('on');
    const r = localRect(btn), W = root.offsetWidth;
    const w = box.offsetWidth;
    box.style.left = Math.max(6, Math.min(W - w - 6, r.x + r.w / 2 - w / 2)) + 'px';
    box.style.bottom = (root.offsetHeight - r.y + 8) + 'px';
  }
  function hideSlotTip() { $('b-slottip').classList.remove('on'); }

  function sendCmd(cmd) {
    const B = app.B;
    if (!B || B.over) return;
    if (B.mode === 'guest') {
      B.seq++;
      B.list.push({ s: B.seq, c: cmd });
      if (B.list.length > 12) B.list.shift();
      app.net.setMine({ in: { b: B.bid, l: B.list.slice() } });
    } else B.battle.command(B.me, cmd);
  }

  // しんかの まど：しんか後の すがたと かわる ところを 見せて、もう1回 おすと けってい
  function openEvo(i) {
    S.unlock();
    const B = app.B; if (!B || !B.cur || B.over) return;
    const h = hud.slots[i]; if (!h) return;
    const nd = NV.evoOf(h.def); if (!nd) return;
    closeInv(); $('b-wish').classList.remove('on');
    const box = $('b-evo');
    box.textContent = '';
    const top = el('div', 'et');
    top.appendChild(NV.portrait(h.def, 36)); top.appendChild(el('span', 'ar', '▶')); top.appendChild(NV.portrait(nd, 48));
    const nm = el('div', 'en'); nm.appendChild(el('b', null, nd.name)); nm.appendChild(el('small', null, nd.sum));
    top.appendChild(nm);
    box.appendChild(top);
    box.appendChild(el('p', 'note', 'つぎに 出す ぶんから この すがたに なる（場に いる ぶんは そのまま）。もどせない。'));
    const row = el('div', 'row');
    const evc = app.B && app.B.battle ? app.B.battle.evoCost(app.B.me) : C.EVO_COST;
    const go = el('button', 'btn win go', 'しんか ' + evc + '大豆');
    go.onclick = () => {
      const cur = app.B && app.B.cur;
      if (!cur || cur.m < evc) { S.play('deny', 0.6); go.classList.remove('deny'); void go.offsetWidth; go.classList.add('deny'); return; }
      S.play('tap', 0.6); sendCmd({ a: 'evo', i }); box.classList.remove('on');
    };
    const x = el('button', 'btn win', 'やめる'); x.onclick = () => { S.play('tap', 0.5); box.classList.remove('on'); };
    row.append(go, x); box.appendChild(row);
    box.classList.add('on');
    // ボタンの 上に
    const r = localRect(h.b), W = root.offsetWidth, w = box.offsetWidth;
    box.style.left = Math.max(6, Math.min(W - w - 6, r.x + r.w / 2 - w / 2)) + 'px';
    box.style.bottom = (root.offsetHeight - r.y + 8) + 'px';
  }
  function tapSlot(i, b) {
    S.unlock();
    const B = app.B; if (!B || !B.cur || B.over) return;
    if (!B.cur.ok[i]) { S.play('deny', 0.6); b.classList.remove('deny'); void b.offsetWidth; b.classList.add('deny'); return; }
    S.play('tap', 0.6);
    // いぬ：玉が そろっていたら ねがいを えらぶ
    const def = NV.UNIT_INDEX[B.party[i]];
    if (NV.wishy(def) && B.cur.on && B.cur.on[B.me] === 8) { openWish(i); return; }
    sendCmd({ a: 'sum', i });
  }
  // いぬの ねがい（たたかいは 止まらない）
  const WISHES = [
    ['てきを ふきとばせ', '場の 敵 ぜんいんに 3000ダメージ＋ふっとばし'],
    ['しろを こわせ', `あいての 城に ${Math.round(C.BASE_HP * 0.35)}ダメージ`],
    ['なかまを むてきに', '味方 全回復＋20秒 攻撃2倍・足1.5倍＋ほかの キャラが すぐ 出せる'],
  ];
  function openWish(i) {
    const box = $('b-wish');
    box.textContent = '';
    box.appendChild(el('div', 'wt', 'いぬ「ねがいを 1つ かなえてやろう」'));
    WISHES.forEach(([t, sub], c) => {
      const btn = el('button', 'btn win wb');
      btn.appendChild(el('b', null, t)); btn.appendChild(el('small', null, sub));
      btn.onclick = () => { S.play('tap'); box.classList.remove('on'); sendCmd({ a: 'wish', i, c }); };
      box.appendChild(btn);
    });
    const x = el('button', 'btn win wx', 'やめる');
    x.onclick = () => { S.play('tap', 0.5); box.classList.remove('on'); };
    box.appendChild(x);
    box.classList.add('on');
  }
  // とうし：ボタンで 3つの とうしさきを ひらく → えらんだ ところを 1Lv
  const openInv = () => {
    S.unlock();
    const B = app.B; if (!B || !B.cur || B.over) return;
    if ($('b-inv').classList.contains('on')) { closeInv(); S.play('tap', 0.4); return; }
    if (!B.cur.fc) { S.play('deny', 0.6); return; }
    S.play('tap', 0.6);
    $('b-wish').classList.remove('on');
    $('b-inv').classList.add('on'); $('b-farm').classList.add('open');
    renderInv(B.cur);
  };
  longPress($('b-farm'), openInv, openInv);
  function closeInv() { $('b-inv').classList.remove('on'); $('b-farm').classList.remove('open'); }
  // [さいふLv(1〜8), とくい1, とくい2]
  const invLevels = sn => sn ? [sn.fl + 1].concat(sn.ev || [0, 0]) : [1, 0, 0];
  function renderInv(sn) {
    const B = app.B, box = $('b-inv');
    if (!B || !sn || !box.classList.contains('on')) return;
    box.textContent = '';
    const cs = B.castle || NV.CASTLE_INDEX.futsuu;
    box.classList.toggle('many', NV.evKeys(cs).length > 3);
    const lv = invLevels(sn), afford = sn.fc > 0 && sn.m >= sn.fc;
    const top = el('div', 'it'); top.append('どれを のばす？'); top.appendChild(el('b', null, sn.fc ? sn.fc + '大豆' : 'MAX'));
    box.appendChild(top);
    NV.evKeys(cs).forEach((k, i) => {
      const wallet = k === 'wallet', max = wallet ? lv[0] >= C.FARM.length : lv[i] >= C.EV_MAX;
      const btn = el('button', 'btn win ib' + (max ? ' max' : !afford ? ' poor' : ''));
      btn.appendChild(NV.evIcon(k, 24));
      btn.appendChild(el('span', 'n', NV.EV[k].name));
      btn.appendChild(el('span', 'l', max ? 'MAX' : wallet ? `Lv${lv[0]}→${lv[0] + 1}` : `Lv${lv[i]}→${lv[i] + 1}`));
      const eff = wallet ? (max ? walletText(lv[0] - 1) : `上限 ${C.FARM[lv[0] - 1].cap}→${C.FARM[lv[0]].cap}・大豆 ${C.FARM[lv[0] - 1].inc}→${C.FARM[lv[0]].inc}/びょう`)
        : NV.EV[k].what + ' ' + (max || !lv[i] ? evPct(k, Math.max(1, lv[i])) : evPct(k, lv[i]) + '→' + evPct(k, lv[i] + 1));
      btn.appendChild(el('span', 'e', eff));
      btn.onclick = () => {
        S.unlock();
        const cur = app.B && app.B.cur;
        if (max || !cur || !cur.fc || cur.m < cur.fc) { S.play('deny', 0.6); btn.classList.remove('deny'); void btn.offsetWidth; btn.classList.add('deny'); return; }
        S.play('tap', 0.6);
        sendCmd({ a: 'farm', b: i });
        closeInv();
      };
      box.appendChild(btn);
    });
  }
  // たたかいの 画面を さわったら とじる
  $('cv').addEventListener('pointerdown', () => { if ($('b-inv').classList.contains('on')) closeInv(); $('b-evo').classList.remove('on'); });
  longPress($('b-ult'), () => {
    S.unlock();
    const B = app.B; if (!B || !B.cur || B.over) return;
    const u = $('b-ult');
    if ((B.cur.ul || 0) < 100) { S.play('deny', 0.6); u.classList.remove('deny'); void u.offsetWidth; u.classList.add('deny'); return; }
    sendCmd({ a: 'ult' });
  }, () => showCastleTip('ult', $('b-ult')));
  $('b-pause').onclick = () => {
    S.play('tap');
    const B = app.B; if (!B || B.over) return;
    if (B.mode === 'cpu') {
      B.paused = true;
      // やめる ときは こうさん だけ（まけに なって 結果画面から メニュー・ちずへ もどれる）
      overlay('ポーズ', [el('p', 'note', 'やめる ときは「こうさん」。まけに なって 結果画面へ すすみます。')].concat(B.advRun && NV.Adv ? NV.Adv.pauseNodes() : []), [['つづける', () => { B.paused = false; closeOverlay(); }], ['こうさん', () => { B.paused = false; closeOverlay(); sendCmd({ a: 'surr' }); }]]);
    } else {
      overlay('こうさん する？', ['こうさん すると まけに なります。'], [['こうさんする', () => { closeOverlay(); sendCmd({ a: 'surr' }); }], ['やめる', closeOverlay]]);
    }
  };

  // アイコン＋Lv を 3つ ならべる（さいふは Lv1 から、とくいは 0 から）
  function fillEv(box, keys, lv, size) {
    box.textContent = '';
    keys.forEach((k, i) => {
      const it = el('i', lv[i] > (k === 'wallet' ? 1 : 0) ? '' : 'z');
      it.appendChild(NV.evIcon(k, size)); it.appendChild(el('b', null, String(lv[i])));
      box.appendChild(it);
    });
  }
  function updateHud(sn) {
    updateHud0(sn);
    if (sn && app.B && app.B.advRun && NV.Adv && NV.Adv.hud) NV.Adv.hud(sn, app.B);
  }
  function updateHud0(sn) {
    if (!sn) return;
    const Bx = app.B;
    for (const u of sn.u) if (u[2] !== Bx.me) Bx.seen.add(u[1]);
    if (Bx.sel != null) updateInfo(sn);
    const L = hud.last;
    const set = (k, v, fn) => { if (L[k] !== v) { L[k] = v; fn(v); } };
    const me = app.B.me;
    set('m', sn.m, v => { $('m-now').textContent = v; });
    set('cap', sn.cap, v => { $('m-cap').textContent = '/' + v; });
    set('oc', sn.oc || 0, v => { $('b-money').classList.toggle('ocap', !!v); });
    set('time', sn.tl, v => {
      $('b-time').textContent = fmtTime(v); $('b-time').style.color = v <= 30 ? '#f87858' : '';
      // じかんぎれが ちかい：のこり 1ぷん・30びょうで おしらせ（いま どちらが リードか）、さいごの 10びょうは カウントダウン
      if (!app.B || app.B.over || sn.over) return;
      const lead = () => {
        const a = Math.max(0, Math.round(sn.b[me] / (sn.bm ? sn.bm[me] : C.BASE_HP) * 100)), b = Math.max(0, Math.round(sn.b[1 - me] / (sn.bm ? sn.bm[1 - me] : C.BASE_HP) * 100));
        return 'しろの のこり　' + a + '% ： ' + b + '%　' + (a > b ? 'いま リード！' : a < b ? 'いま まけてる…' : 'いま おなじ');
      };
      if (v === 60) { R.cutin('のこり 1ぷん', 'じかんぎれは しろの のこりが 多いほうの かち', '#fcfcfc', true, 2.4); S.play('pinch', 0.6); }
      if (v === 30) { R.cutin('のこり 30びょう', lead(), '#f8b800', true, 2.4); S.play('pinch', 0.6); }
      if (v <= 10 && v > 0) { R.countdown(v); S.play('tap', 0.8); }
    });
    const bm = sn.bm || [C.BASE_HP, C.BASE_HP];
    set('hpm', sn.b[me], v => { $('hp-me').style.width = Math.max(0, v / bm[me] * 100) + '%'; $('b-pinch').classList.toggle('on', v > 0 && v < bm[me] * 0.35); });
    set('hpe', sn.b[1 - me], v => { $('hp-en').style.width = Math.max(0, Math.min(100, v / bm[1 - me] * 100)) + '%'; });
    // あいての とうしLv（上がったら 光る＋城の上に 小さく 出す）
    // あいての とうし（上がったら 光る＋城の上に 小さく 出す）
    const elv = [(sn.ef || 0) + 1].concat(sn.eev || [0, 0]);
    set('ef', elv.join('|'), () => {
      const e = $('lv-en'), prev = hud.efPrev;
      const ecs = NV.CASTLES[sn.cs[1 - me]] || NV.CASTLE_INDEX.futsuu;
      fillEv(e, NV.evKeys(ecs), elv, 16);
      if (prev) {
        const i = elv.findIndex((v, j) => v > prev[j]);
        if (i >= 0) { e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); R.popText(C.BASE_X[1 - me], 70, NV.EV[NV.evKeys(ecs)[i]].name + ' Lv' + elv[i] + '！', '#fce0a8'); }
      }
      hud.efPrev = elv;
    });
    const mlv = invLevels(sn);
    set('fl', mlv.join('|') + '|' + sn.fc + '|' + (sn.m >= sn.fc), () => {
      fillEv($('f-ev'), NV.evKeys(app.B.castle || NV.CASTLE_INDEX.futsuu), mlv, 16);
      $('f-cost').textContent = sn.fc ? sn.fc + '大豆' : 'MAX';
      $('b-farm').classList.toggle('no', !sn.fc || sn.m < sn.fc);
      $('b-farm').style.filter = !sn.fc || sn.m < sn.fc ? 'grayscale(.8) brightness(.7)' : '';
      renderInv(sn);
    });
    // ひっさつ：100%で ひっさつ、200%まで ためると 超ひっさつ（ボタンの 名前も かわる）
    set('um', (sn.um || 1) + '|' + ((sn.ul || 0) >= 200), () => {
      const cs = app.B.castle || NV.CASTLE_INDEX.futsuu, v = sn.um || 1;
      $('u-name').textContent = ((sn.ul || 0) >= 200 && cs.sup ? cs.sup.name : cs.ult.name) + (v > 1 ? '×' + v : '');
    });
    set('ul', sn.ul || 0, v => {
      $('u-fill').style.height = Math.max(0, 100 - v) + '%';
      $('u-sup').style.height = Math.max(0, Math.min(100, v - 100)) + '%';
      $('b-ult').classList.toggle('sup', v >= 200);
      $('b-ult').classList.toggle('full', v >= 100);
      $('u-st').textContent = v >= 200 ? '超！' : v >= 100 ? 'はつどう！' : v + '%';
    });
    set('lk', sn.lk || 0, v => {
      const l = $('b-lock'); l.classList.toggle('on', v > 0); l.textContent = v > 0 ? `外出禁止！ あと ${v}びょう キャラを 出せない` : '';
      if (v > 0 && hud.slots.length) {
        // 召喚ボタンの 上だけ おおう（とうし・ひっさつは つかえる）
        const pr = $('hud-bot').getBoundingClientRect(), a = hud.slots[0].b.getBoundingClientRect(), z = hud.slots[hud.slots.length - 1].b.getBoundingClientRect();
        l.style.left = (a.left - pr.left) + 'px'; l.style.right = (pr.right - z.right) + 'px';
      }
    });
    hud.slots.forEach((s, i) => {
      // しんかした わく：絵と なまえを かえる
      if (sn.sv) set('sv' + i, sn.sv[i], v => {
        const nd = NV.UNITS[v];
        if (!nd || nd === s.def) return;
        s.def = nd; app.B.party[i] = nd.id;
        const np = NV.portrait(nd, 44); s.pic.replaceWith(np); s.pic = np;
        s.b.setAttribute('aria-label', nd.name); s.b.classList.add('evolved');
        if (s.rr) { s.rr.remove(); s.rr = null; }
        s.rr = s.rrMark(nd); if (s.rr) s.b.appendChild(s.rr);
        if (s.ev) { s.ev.remove(); s.ev = null; }
      });
      if (s.ev) set('e' + i, sn.m >= (app.B && app.B.battle ? app.B.battle.evoCost(app.B.me) : C.EVO_COST) ? 1 : 0, v => { s.ev.classList.toggle('ok', !!v); });
      set('c' + i, sn.co[i], v => { s.cost.textContent = v; s.cost.classList.toggle('cheap', v < s.def.cost); });
      if (s.cnt && sn.cx) set('x' + i, sn.cx[i], v => { s.cnt.textContent = NV.costDownLabel(s.cdn) + ' ' + v + (s.cdn.by === 'ult' ? '%' : '') + (s.cdn.need != null ? '/' + s.cdn.need : ''); s.cnt.classList.toggle('ok', (s.cdn.need != null && v >= s.cdn.need) || (s.cdn.by === 'ult' && v >= 100)); });
      set('cd' + i, sn.cd[i], v => { s.cd.style.height = v + '%'; });
      set('ok' + i, sn.ok[i], v => { s.b.classList.toggle('no', !v); });
      if (s.orb && sn.on) set('o' + i, sn.on[me], v => {
        s.orb.textContent = v === 8 ? 'ねがい！' : '玉 ' + Math.max(0, v) + '/7';
        s.orb.classList.toggle('ok', v === 8); s.b.classList.toggle('wishgo', v === 8);
        if (v !== 8) $('b-wish').classList.remove('on');
      });
    });
    // ナパかぶで 上限を こえた 大豆
    set('ov', sn.m > sn.cap ? 1 : 0, v => { $('b-money').classList.toggle('over', !!v); });
  }

  // ---- キャラ情報（タップで表示） ----
  // 暗殺のシャークが デッキにいる時は、説明を出した キャラを ねらう
  const hasAssassin = B => !!(B && B.party.some(id => NV.UNIT_INDEX[id] && NV.ab(NV.UNIT_INDEX[id], 'assassin')));
  function closeInfo() {
    $('b-info').classList.remove('on');
    if (app.B) {
      if (app.B.marked != null && !app.B.over) sendCmd({ a: 'mark', id: null });
      if (app.B.looking != null && !app.B.over) sendCmd({ a: 'look', id: null });
      app.B.marked = null; app.B.looking = null; app.B.sel = null;
    }
    R.selId = null;
  }
  function openInfo(id) {
    const B = app.B; if (!B) return;
    B.sel = id; R.selId = id;
    if (hasAssassin(B) && !B.over) { B.marked = id; sendCmd({ a: 'mark', id }); }
    if (B.mode === 'guest' && !B.over) { B.looking = id; sendCmd({ a: 'look', id }); }
    B.selDef = null;
    $('b-info').classList.add('on');
    updateInfo(B.cur, true);
  }
  app.openInfo = id => openInfo(id); // テスト用
  function updateInfo(sn, force) {
    const B = app.B;
    const u = sn.u.find(x => x[0] === B.sel);
    const box = $('b-info-body');
    if (!u || u[5] === 4) {
      if (!B.selGone) B.selGone = performance.now();
      if (performance.now() - B.selGone > 1200) closeInfo();
      return;
    }
    B.selGone = 0;
    const def = NV.UNITS[u[1]];
    const dt = B.battle ? B.battle.detail(B.sel) : (sn.dt && sn.dt.id === B.sel ? sn.dt : null);
    const key = u[0] + '|' + JSON.stringify(detailLines(dt));
    if (!force && box.dataset.k === key) return;
    box.dataset.k = key;
    box.textContent = '';
    const mine = u[2] === B.me;
    const h = el('div', 'ih');
    h.appendChild(NV.portrait(def, 40, mine ? 0 : 1));
    const nm = el('span', null, def.name); nm.style.color = mine ? '#a4e4fc' : '#f87858';
    h.appendChild(nm);
    h.appendChild(el('span', 'note', mine ? 'じぶん' : 'あいて'));
    box.appendChild(h);
    box.appendChild(el('p', 'sum', def.sum));
    // 戦闘が はじまってからの 変化（バフ・デバフ・うつされた とくちょう）
    const lines = detailLines(dt);
    if (lines.length) {
      const ul = el('ul', 'dl');
      for (const [k, v, good] of lines) { const li = el('li', good === true ? 'up' : good === false ? 'down' : null); li.appendChild(el('b', null, k)); if (v) li.append(' ' + v); ul.appendChild(li); }
      box.appendChild(ul);
    }
    if (B.advRun && NV.Adv && NV.Adv.infoExtra) NV.Adv.infoExtra(box, u, B);
    box.appendChild(el('p', 'note', 'くわしくは「ずかん」で'));
  }
  function detailLines(dt) {
    const L = [];
    if (!dt) return L;
    const pct = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
    const sec = v => Math.ceil(v) + '秒';
    L.push(['体力', `${dt.hp} / ${Math.round(dt.max * dt.cap)}` + (dt.cap < 0.999 ? `（上限 ${Math.round(dt.cap * 100)}%）` : ''), dt.cap < 0.999 ? false : null]);
    const tp = k => (dt.top && dt.top[k] ? '（さいだい）' : '');
    if (Math.abs(dt.atk) >= 0.01) L.push(['攻撃力', pct(dt.atk) + tp('atk'), dt.atk > 0]);
    if (dt.grow > 1.001) L.push(['成長', '攻撃 ×' + dt.grow, true]);
    if (Math.abs(dt.spd) >= 0.01) L.push(['速さ', pct(dt.spd) + tp('spd'), dt.spd > 0]);
    if (dt.rng !== 1) L.push(['射程', '×' + dt.rng + tp('rng'), true]);
    if (dt.rate !== 1) L.push(['攻撃の はやさ', '×' + dt.rate + tp('rate'), true]);
    if (dt.slow > 0) L.push(['鈍足', sec(dt.slow), false]);
    if (dt.stop > 0) L.push(['停止', sec(dt.stop), false]);
    if (dt.weak > 0) L.push(['弱体', `攻撃 ${Math.round(dt.weakM * 100)}%・${sec(dt.weak)}`, false]);
    if (dt.enemySlow) L.push(['非常事態宣言', `速さ -${Math.round(dt.enemySlow * 100)}%`, false]);
    if (dt.survived) L.push(['1回 たえた', '', null]);
    if (dt.charge) L.push(['だいず砲', `${dt.charge} たまった`, true]);
    if (dt.gate) L.push(['ゲート', `のこり ${dt.gate.left}秒・` + (dt.gate.ok ? 'つかえる' : 'まわりに 敵が いて つかえない'), dt.gate.ok]);
    if (dt.evo >= 0) L.push(['かくせい ゲージ', dt.evo + '%', true]);
    if (dt.luck >= 0) L.push(['いい結果の かくりつ', dt.luck + '%', dt.luck >= 50]);
    if (dt.behind) L.push(['城の うら', 'たたかわないが、場に いる間の とくちょうは 効く', null]);
    if (dt.vuln) L.push(['朝礼で 停止中', `受ける ダメージ ×${dt.vuln}`, false]);
    if (dt.aslow) L.push(['足が おそい', `ファファファファッ君の そば（速さ ${Math.round(dt.aslow * 100)}%）`, false]);
    if (dt.brk) L.push(['こわす', `妨害中の 敵に ×${dt.brk}（会長の そば）`, true]);
    const src = dt.inf >= 0 && NV.UNITS[dt.inf] ? `（${NV.UNITS[dt.inf].name}から）` : '';
    for (const a of dt.xab) L.push(['うつされた' + src, NV.abilityText(a), true]);
    if (dt.xarea) L.push(['うつされた' + src, 'はんい攻撃', true]);
    if (dt.carry) {
      const t = dt.carry.map(a => NV.abilityText(a)); if (dt.carryArea) t.push('はんい攻撃');
      L.push(['はこんでいる' + src, t.join('・') || 'なし', null]);
    }
    return L;
  }

  function showZukan() {
    const B = app.B; if (!B) return;
    const sec = (title, defs, team) => {
      const d = el('div', 'zk');
      d.appendChild(el('h3', null, title));
      if (!defs.length) d.appendChild(el('p', 'note', 'まだ でてきていません。しゅつげき すると ここに でます。'));
      for (const def of defs) {
        const r = el('div', 'zr');
        r.appendChild(NV.portrait(def, 36, team));
        const b = el('div', 'cb');
        const top = el('div', 'ct'); top.appendChild(el('span', 'nm', def.name)); top.appendChild(el('span', 'co', NV.costText(def) + '大豆')); b.appendChild(top);
        b.appendChild(el('div', 'sum', def.sum));
        statLines(def, b);
        for (const a of def.abilities) if (a.type !== 'limit') b.appendChild(el('div', 'sl', '・' + NV.abilityText(a)));
        r.appendChild(b);
        d.appendChild(r);
      }
      return d;
    };
    const mine = B.party.map(id => NV.UNIT_INDEX[id]);
    const theirs = [...B.seen].map(i => NV.UNITS[i]);
    const wrap = el('div', 'zk-wrap');
    wrap.append(sec('じぶんの キャラ', mine, 0), sec('あいての キャラ（でてきた ぶん）', theirs, 1));
    overlay('ずかん', [wrap], [['とじる', closeOverlay]], OUT);
  }
  $('b-zukan').onclick = openGuard(() => { S.play('tap'); showZukan(); });
  $('b-names').onclick = () => {
    S.play('tap');
    app.showNames = !app.showNames; store.set('showNames', app.showNames);
    R.showNames = app.showNames;
    $('b-names').classList.toggle('sel', app.showNames);
  };
  $('b-info-x').onclick = () => { S.play('tap'); closeInfo(); };

  function battleFrame(dt, now) {
    const B = app.B;
    if (!B || B.dead) return;
    const step = 1 / C.TPS;
    let alpha = 1;
    if (B.mode !== 'guest') {
      if (!B.paused && !B.over) {
        B.acc += Math.min(dt, 0.25) * (C.TEMPO || 1) * (B.speed || 1);
        while (B.acc >= step) {
          B.acc -= step;
          if (B.cpu) B.cpu.update();
          B.battle.step();
          B.prev = B.cur; B.cur = B.battle.snapshot(B.me);
          R.ingest(B.cur);
          if (B.mode === 'host' && ++B.pub % 2 === 0) app.net.setMine({ sn: fitSn(B.battle.snapshot(1)) });
          if (B.battle.over) {
            B.over = B.battle.over;
            if (B.mode === 'host') app.net.setMine({ ph: 'end', res: B.over, sn: null, in: null });
            finishBattle(B.over);
            break;
          }
        }
      }
      alpha = B.acc / step;
    } else {
      // ゲストは届いた状態を少し速めに補間（ホストのテンポに合わせる）
      alpha = B.recvAt ? Math.min(1, (now - B.recvAt) / Math.max(33, B.gap)) : 1;
      if (B.recvAt && now - B.recvAt > 10000 && !B.over) disconnected('つうしんが とぎれました');
    }
    R.draw(interp(B.prev, B.cur, alpha), dt);
    updateHud(B.cur);
  }

  function finishBattle(over) {
    const B = app.B;
    const me = B.me;
    const win = over.winner === me, draw = over.winner === -1;
    if (B.advRun) {
      closeInfo();
      if (over.reason === 'time') {
        const a = Math.round(over.sides[me].baseHp / over.sides[me].maxHp * 100), b = Math.round(over.sides[1 - me].baseHp / over.sides[1 - me].maxHp * 100);
        R.cutin('じかんぎれ！', 'はんてい：しろの のこり　' + a + '% ： ' + b + '%', '#fcfcfc', true, 2.2);
      }
      // ボス げきはは 戦闘中の「げきは！！」だけで じゅうぶん
      if (over.reason !== 'boss') banner(over.reason === 'mission' ? 'ミッション クリア！' : over.reason === 'time' ? (win ? 'はんてい がち！' : 'はんてい まけ…') : win ? 'しょうり！' : 'はいぼく…', 0);
      S.play(win ? 'win' : 'lose');
      if (win) R.flash = 0.8;
      setTimeout(() => { $('banner').classList.remove('on'); const bb = app.B; app.B = null; NV.Adv.onBattleEnd(over, bb); }, B.advBoss && win ? 3600 : 2400);
      return;
    }
    recordHist(B, over);
    // 成績
    if (B.mode === 'cpu') { if (win) prof.cw++; else if (!draw) prof.cl++; saveProf(); }
    if (B.camp != null && win) {
      const c = NV.STAGES[B.camp];
      B.campFirst = B.camp >= camp.clear;
      camp.clear = Math.max(camp.clear, B.camp + 1);
      if (!camp.best[c.id] || over.time < camp.best[c.id]) camp.best[c.id] = over.time;
      saveCamp(); updateTitleCamp();
    }
    else {
      if (win) prof.w++; else if (draw) prof.d++; else prof.l++;
      saveProf();
      if (B.oppId && known[B.oppId]) {
        const o = known[B.oppId];
        if (win) o.l++; else if (draw) o.d++; else o.w++;
        o.t = Date.now(); store.set(KK, known);
      }
      try { app.net && app.net.setMine({ prof: publicProf() }); } catch (e) { /* なし */ }
    }
    closeInfo();
    if (over.reason === 'time') {
      // じかんぎれ：しろの のこりで はんてい
      const a = Math.round(over.sides[me].baseHp / C.BASE_HP * 100), b = Math.round(over.sides[1 - me].baseHp / C.BASE_HP * 100);
      R.cutin('じかんぎれ！', 'はんてい：しろの のこり　' + a + '% ： ' + b + '%', '#fcfcfc', true, 2.2);
    }
    banner(over.reason === 'time' ? (draw ? 'はんてい ひきわけ' : win ? 'はんてい がち！' : 'はんてい まけ…') : draw ? 'ひきわけ' : win ? 'しょうり！' : 'はいぼく…', 0);
    S.play(win ? 'win' : 'lose');
    if (win) R.flash = 0.8;
    setTimeout(() => {
      $('banner').classList.remove('on');
      // オンラインは つながった まま（同じ あいてと もういちど たたかえる）
      if (B.mode !== 'cpu') { app.lastBid = B.bid; app.again = false; }
      showResult(over, me);
    }, 2200);
  }

  // ------------------------------------------------------------ 結果
  function showResult(over, me) {
    show('result');
    const head = $('r-head');
    head.textContent = '';
    const win = over.winner === me, draw = over.winner === -1;
    const B = app.B || { names: [myName(), 'あいて'] };
    const cc = app.B && app.B.camp != null ? NV.STAGES[app.B.camp] : null;
    const tj = over.reason === 'time' && !cc;
    head.appendChild(el('div', 'big' + (win || draw ? '' : ' lose') + (cc && cc.hell || tj ? ' hl' : ''), cc ? (win ? cc.name + (cc.hell ? ' とっぱ！' : ' せいは！') : draw ? 'ひきわけ…' : cc.name + 'に まけた…') : tj ? (draw ? 'はんてい ひきわけ' : win ? 'はんてい がち！' : 'はんてい まけ…') : draw ? 'ひきわけ' : win ? 'しょうり！' : 'はいぼく…'));
    head.appendChild(el('div', 'vs', `${B.names[0]}  VS  ${B.names[1]}`));
    const pa = Math.round(over.sides[me].baseHp / C.BASE_HP * 100), pb = Math.round(over.sides[1 - me].baseHp / C.BASE_HP * 100);
    const why = { base: win ? 'あいての しろを こわした！' : draw ? 'りょうほうの しろが こわれた' : 'しろを こわされた…', time: 'じかんぎれ → はんてい（しろの のこり ' + pa + '% ： ' + pb + '%）', surrender: win ? 'あいてが こうさんした' : 'こうさんした' }[over.reason];
    head.appendChild(el('div', null, why + ' ／ ' + fmtTime(over.time)));
    const mv = el('div', 'mvp');
    [me, 1 - me].forEach((s, k) => {
      const sd = over.sides[s];
      const d = el('div');
      d.appendChild(el('span', null, (k === 0 ? B.names[0] : B.names[1]) + 'の MVP'));
      if (sd.mvp && NV.UNIT_INDEX[sd.mvp.id]) { const def = NV.UNIT_INDEX[sd.mvp.id]; d.appendChild(NV.portrait(def, 56, k)); d.appendChild(el('span', null, `${def.name} ${sd.mvp.dmg}ダメージ`)); }
      else d.appendChild(el('span', 'dim', 'なし'));
      mv.appendChild(d);
    });
    head.appendChild(mv);
    [me, 1 - me].forEach((s, k) => {
      const row = el('div', 'party-row');
      row.appendChild(el('span', 'note', (k === 0 ? B.names[0] : B.names[1]) + ' '));
      for (const id of over.sides[s].party) if (NV.UNIT_INDEX[id]) row.appendChild(NV.portrait(NV.UNIT_INDEX[id], 28, k));
      const cs = NV.CASTLE_INDEX[over.sides[s].castle];
      if (cs) { const ci = NV.castleIcon(cs, 28, k); ci.title = cs.name; row.appendChild(ci); }
      head.appendChild(row);
    });
    if (app.B && app.B.mode !== 'cpu') head.appendChild(el('div', 'note', `${myName()}：${prof.w}かち ${prof.l}まけ（オンライン）`));
    if (cc) {
      // ぜんこくせいは：つぎの国へ／もういちど／ちずへ
      const row = el('div', 'row'); row.style.marginTop = '.3em';
      const mk = (t, fn) => { const b = el('button', 'btn win go', t); b.onclick = () => { S.play('tap'); app.B = null; fn(); }; row.appendChild(b); };
      const nx = NV.STAGES[cc.idx + 1];
      if (win && nx) mk(nx.hell ? (cc.hell ? nx.name + 'へ' : 'じごくへ…') : 'つぎの 国へ（' + nx.name + '）', () => showCamp(cc.idx + 1));
      if (!win) mk('もういちど', () => openCampParty(cc.idx));
      mk('ちずへ', () => showCamp(cc.idx));
      head.appendChild(row);
      if (win && cc.idx === NC - 1 && app.B && app.B.campFirst) {
        setTimeout(() => overlay('ぜんこく せいは！', ['A国から Z国まで ぜんぶ せいはした。', '…と おもったら、ちずの すみに じごくへの 入り口が ひらいた。'], [['とじる', closeOverlay]]), 600);
      }
      if (win && cc.idx === NV.STAGES.length - 1 && app.B && app.B.campFirst) {
        setTimeout(() => overlay('じごく せいは！', ['えんまの 間を とっぱした。', 'ほんとうに ぜんぶ せいは！ おめでとう！'], [['とじる', closeOverlay]]), 600);
      }
    } else if (app.B && app.B.mode !== 'cpu') {
      // オンライン：同じ あいてと もういちど／メニューへ
      const row = el('div', 'row'); row.style.marginTop = '.3em';
      const again = el('button', 'btn win go', 'もういちど');
      again.style.whiteSpace = 'nowrap';
      again.id = 'r-again';
      again.onclick = () => {
        if (!app.net || app.again) return;
        S.play('tap'); app.again = true;
        app.net.setMine({ again: app.lastBid });
        updateRematch();
      };
      const back = el('button', 'btn', 'メニューへ');
      back.onclick = () => { S.play('tap'); app.B = null; leaveOnline(); show('title'); };
      row.append(again, back);
      head.appendChild(row);
      head.appendChild(el('div', 'note', '')).id = 'r-again-note';
      updateRematch();
    } else {
      // CPU：同じ あいてと 再戦／デッキを 変えて 再戦（あいては さっきの デッキ）／メニューへ
      const foe = { units: over.sides[1].party.filter(id => NV.UNIT_INDEX[id]), castle: castleOk(over.sides[1].castle) };
      const row = el('div', 'row'); row.style.marginTop = '.3em';
      const mk = (t, fn, cls) => { const b = el('button', cls || 'btn win go', t); b.onclick = () => { S.play('tap'); app.B = null; fn(); }; row.appendChild(b); return b; };
      mk('同じ あいてと 再戦', () => startBattle({ mode: 'cpu', me: 0, parties: [app.party.slice(), foe.units.slice()], castles: [app.castle, foe.castle] }));
      mk('デッキを 変えて 再戦', () => { setCpuDeck({ name: 'さっきの あいて', units: foe.units, castle: foe.castle }); openParty('cpu'); });
      head.appendChild(row);
      const btn = el('button', 'btn', 'メニューへ');
      btn.style.marginTop = '.3em';
      btn.onclick = () => { S.play('tap'); app.B = null; leaveOnline(); show('title'); };
      head.appendChild(btn);
    }

    const st = $('r-stats');
    st.textContent = '';
    const tb = el('table');
    const th = el('thead'); const tr0 = el('tr');
    tr0.append(el('th', null, ''), el('th', null, B.names[0]), el('th', null, ''), el('th', null, B.names[1]));
    th.appendChild(tr0); tb.appendChild(th);
    const a = over.sides[me].stats, b = over.sides[1 - me].stats;
    const rows = [
      ['キャラへの ダメージ', 'dmgUnits'], ['しろへの ダメージ', 'dmgBase'], ['たおした かず', 'kills'], ['たおされた かず', 'losses'],
      ['しょうかん かいすう', 'summons'], ['つかった 大豆（キャラ）', 'spent'], ['とうしに つかった 大豆', 'farmSpent'],
      ['しぜんに たまった 大豆', 'income'], ['げきはで もらった 大豆', 'bounty'], ['ぬすんだ 大豆', 'stolen'], ['もやした 大豆', 'burned'], ['かいふく した りょう', 'healed'], ['ひっさつ技', 'ults'], ['しんか', 'evos'], ['さいふ さいだい Lv', 'maxFarm'],
    ];
    const tbody = el('tbody');
    for (const [label, key] of rows) {
      // 小数点は きりすて
      const va = Math.floor(a[key] || 0), vb = Math.floor(b[key] || 0);
      if ((key === 'stolen' || key === 'burned') && !va && !vb) continue;
      if ((key === 'healed' || key === 'evos') && !va && !vb) continue;
      const tr = el('tr');
      tr.appendChild(el('th', null, label));
      tr.appendChild(el('td', null, String(va)));
      const bar = el('td', 'bar'); const b2 = el('div', 'b2');
      const tot = va + vb || 1;
      const i1 = el('i'); i1.style.width = (va / tot * 100) + '%'; i1.style.background = NV.TEAM_COL[0];
      const i2 = el('i'); i2.style.width = (vb / tot * 100) + '%'; i2.style.background = NV.TEAM_COL[1];
      b2.append(i1, i2); bar.appendChild(b2); tr.appendChild(bar);
      tr.appendChild(el('td', null, String(vb)));
      tbody.appendChild(tr);
    }
    const trT = el('tr'); trT.appendChild(el('th', null, 'しろの のこり')); trT.appendChild(el('td', null, String(Math.floor(over.sides[me].baseHp)))); trT.appendChild(el('td')); trT.appendChild(el('td', null, String(Math.floor(over.sides[1 - me].baseHp))));
    tbody.appendChild(trT);
    tb.appendChild(tbody);
    st.appendChild(tb);
  }

  // ------------------------------------------------------------ キャンバスのサイズ
  function sizeCanvases() {
    if (app.screen === 'title') demoR.resize(RW, RH, Math.round(RH * 0.12), Math.round(RH * 0.04));
    if (app.screen === 'battle') {
      const top = $('hud-top'), bot = $('hud-bot');
      R.resize(RW, RH, top.offsetHeight + 4, bot.offsetHeight + 2);
      const m = localRect($('b-money'));
      R.moneyPos = { x: m.x + m.w * 0.3, y: m.y + m.h / 2 };
      const mm = R.minimapRect();
      $('b-tip').style.top = (mm.y + mm.h + 6) + 'px';
    }
  }

  // ------------------------------------------------------------ ステージのドラッグ・2本指で 拡大縮小
  const cv = $('cv');
  let drag = null, pinch = null;
  const pts = new Map();   // さわっている 指
  const pinchInfo = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2 };
  };
  const zoomTo = (z, ax) => {
    if (R.setZoom(z, ax)) { sizeCanvases(); store.set('zoom', Math.round(R.zoom * 100) / 100); }
  };
  cv.addEventListener('pointerdown', e => {
    S.unlock();
    const p = toLocal(e);
    // 1本めの 指（あたらしい タッチの はじまり）なら、前の 指の 記録を けす
    // （Safari では 指を はなした 合図が こない ことが あり、2本指あつかいの まま かたまる）
    if (e.isPrimary || pts.size >= 2) { pts.clear(); pinch = null; }
    pts.set(e.pointerId, p);
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* なし */ }
    if (pts.size === 2) {
      // 2本め の 指：ドラッグを やめて 拡大縮小へ（タップ あつかい しない）
      const pi = pinchInfo();
      pinch = { d0: pi.d, z0: R.zoom, mx: pi.mx };
      drag = null;
      return;
    }
    if (pts.size > 2) return;
    const mm = R.minimapRect();
    const onMap = p.x >= mm.x - 10 && p.x <= mm.x + mm.w + 10 && p.y >= mm.y - 10 && p.y <= mm.y + mm.h + 14;
    drag = { x: p.x, y: p.y, sx: p.x, moved: 0, map: onMap, t: performance.now() };
    if (onMap) R.centerOnFrac((p.x - mm.x) / mm.w);
  });
  cv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, toLocal(e));
    if (pinch && pts.size >= 2) {
      const pi = pinchInfo();
      R.panBy(pi.mx - pinch.mx); pinch.mx = pi.mx;   // 2本指の まま よこに うごかすと スクロール
      zoomTo(pinch.z0 * pi.d / pinch.d0, pi.mx);
      return;
    }
    if (!drag) return;
    const p = toLocal(e);
    if (drag.map) { const mm = R.minimapRect(); R.centerOnFrac((p.x - mm.x) / mm.w); return; }
    const dx = p.x - drag.x;
    drag.moved += Math.abs(dx);
    drag.x = p.x;
    if (drag.moved > 6) R.panBy(dx);
  });
  const endDrag = e => {
    pts.delete(e.pointerId);
    if (pinch) {
      // 拡大縮小の あとは のこった 指で そのまま ドラッグ（タップには しない）
      if (pts.size < 2) {
        pinch = null;
        const rest = [...pts.values()][0];
        drag = rest ? { x: rest.x, y: rest.y, sx: rest.x, moved: 99, map: false, t: 0 } : null;
      }
      return;
    }
    if (drag && !drag.map && drag.moved < 8 && performance.now() - drag.t < 450) {
      const B = app.B;
      const id = B && B.cur ? R.pick(drag.sx, drag.y, B.cur) : null;
      if (id != null) { S.play('tap', 0.5); openInfo(id); }
      else { R.followFront = true; closeInfo(); }
    }
    if (!pts.size) drag = null;
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; });
  // 画面の 外で 指を はなした 時や、つかんでいた 指を 見うしなった 時も わすれない
  window.addEventListener('pointerup', e => { if (pts.has(e.pointerId)) endDrag(e); });
  cv.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; } });
  // ダブルタップで ページが 拡大しないように
  cv.addEventListener('dblclick', e => e.preventDefault());
  // パソコンでは ホイールで 拡大縮小
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const p = toLocal(e);
    zoomTo(R.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), p.x);
  }, { passive: false });
  // iPhone の Safari が ページごと 拡大しないように
  document.addEventListener('gesturestart', e => e.preventDefault());
  root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('pointerdown', () => S.unlock(), { capture: true });

  // ------------------------------------------------------------ タイトルのメニュー
  for (const b of document.querySelectorAll('#s-title .item')) {
    b.onclick = () => {
      if ($('ov').classList.contains('on') || performance.now() - (app.ovClosedAt || 0) < 500) return;
      S.unlock(); S.play('tap');
      const a = b.dataset.act;
      if (a === 'adv') NV.Adv.newRun();
      else if (a === 'advc') NV.Adv.resume();
      else if (a === 'cpu') { leaveOnline(); openParty('cpu'); }
      else if (a === 'camp') { leaveOnline(); showCamp(); }
      else if (a === 'online') openOnline();
      else if (a === 'help') showHelp();
      else if (a === 'advhelp') NV.Adv.help();
      else if (a === 'settings') showSettings();
      else if (a === 'rank') showRanking();
      else if (a === 'name') askName();
      else if (a === 'advrank') NV.Adv.showRanking();
    };
  }

  // ------------------------------------------------------------ ループ
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    try {
      if (app.screen === 'title') { if (NV.TitleMap) NV.TitleMap.draw(dt); else stepDemo(dt); }
      else if (app.screen === 'battle') battleFrame(dt, now);
    } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  }

  G.addEventListener('resize', layout);
  G.addEventListener('pagehide', () => { if (app.net) app.net.close(); });
  G.addEventListener('orientationchange', () => setTimeout(layout, 120));
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.B && app.B.mode === 'cpu' && !app.B.over) { app.B.paused = true; $('b-pause').click(); } });

  layout();
  NV.Assets.findSounds().catch(() => {});
  NV.Assets.load().then(async () => {
    try { if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load('16px DotGothic16'), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* なし */ }
    $('loading').remove();
    show('title');
    updateTitleName();
    updateTitleCamp();
    if (NV.Adv) NV.Adv.updateTitle();
    layout();
    requestAnimationFrame(loop);
  });

  NV.ui = { myName, startBattle, show, openInfo: id => openInfo(id), closeInfo: () => closeInfo(), overlay, closeOverlay, el, store, S, R, banner, toast, sendCmd, fmtTime, get B() { return app.B; } };
  NV.app = app; // デバッグ用
  app.R = R;
  NV.dbg = { get demo() { return demo; }, demoR, R };
})(window);
