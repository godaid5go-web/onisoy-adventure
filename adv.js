/* =========================================================================
 *  アドベンチャーモード — ラン管理・画面（スタート／扉／報酬／ボス前／おわり）・戦闘のフック
 *  ラン：スタート → （扉えらび → 戦闘 → 報酬）×5 → ボス戦
 * ========================================================================= */
(function (G) {
  const NV = G.NV, C = NV.CONFIG, A = NV.ADV;
  const UI = NV.ui;
  const $ = id => document.getElementById(id);
  const el = UI.el;
  const S = UI.S;
  const KEY = 'advRun', BEST = 'advBest';
  let run = UI.store.get(KEY, null);
  if (run && run.v !== 1) run = null;
  A.applyStage(run ? run.stage || 0 : 0);
  if (run && run.relics) run.relics = run.relics.filter(id => NV.ADV_RELIC[id]);
  if (run) {
    if (!NV.CASTLE_INDEX[run.ult]) run.ult = 'futsuu';
    if (run.ult2 && !NV.CASTLE_INDEX[run.ult2]) run.ult2 = null;
    run.ev = (run.ev || []).filter(k => A.EV_KEYS.includes(k));
    for (const k in run.kiso || {}) if (!A.EV_KEYS.includes(k)) delete run.kiso[k];
  }
  const STG = () => A.STAGES[run ? run.stage || 0 : 0];
  const pickBoss = S => S.bosses[Math.floor(rnd() * S.bosses.length)];

  // ------------------------------------------------------------ 小道具
  const rnd = () => Math.random();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickW = (items, w) => { let t = 0; for (const x of items) t += w(x); let r = rnd() * t; for (const x of items) { r -= w(x); if (r <= 0) return x; } return items[items.length - 1]; };
  const save = () => UI.store.set(KEY, run);
  const has = id => !!run && run.relics.includes(id);
  const deckMax = () => 5 + (has('rokuban') ? 1 : 0) + (has('isu') ? 1 : 0) + (has('bench') ? 1 : 0) + (has('gyokuza') ? 2 : 0) + (run && run.slots || 0);
  const ongoing = () => !!run && run.phase !== 'over' && run.phase !== 'clear';
  const U = id => NV.UNIT_INDEX[id];
  const baseId = id => { const d = U(id); return d ? d.evoFrom || d.id : id; };
  const bossDef = () => NV.ADV_BOSSES.find(b => b.id === run.boss) || NV.ADV_BOSSES[0];
  const stars = n => '★'.repeat(n);
  const pct = v => Math.round(v * 100) + '%';
  function btn(label, fn, cls) { const b = el('button', cls || 'btn win', label); b.onclick = () => { S.play('tap'); fn(); }; return b; }
  function archTag(k) { const a = NV.ARCH[k] || NV.ARCH.neutral; const t = el('span', 'tag', a.short); t.style.background = a.color; return t; }

  // ------------------------------------------------------------ ラン開始・つづき
  function newRun() {
    if (ongoing()) {
      UI.overlay('はじめから？', ['いまの ランを すてて、あたらしい ランを はじめます。'], [['はじめから', () => { UI.closeOverlay(); startRun(); }], ['やめる', UI.closeOverlay]]);
      return;
    }
    startRun();
  }
  function startRun() {
    const S0 = A.applyStage(0);
    const starter = ['beat', 'ramp', 'ctrl'].map(k => A.STARTER[k][Math.floor(rnd() * A.STARTER[k].length)]);
    run = {
      v: 1, stage: 0, boss: pickBoss(S0),
      deck: A.START_DECK.slice(), hp: A.START_HP, maxHp: A.START_HP,
      ult: 'futsuu', ult2: null, ev: [], kiso: {}, relics: [],
      floor: 0, phase: 'map', map: { from: -1, to: -1, next: 'intro', first: true }, starter, doors: null, door: null, offer: null,
      t0: Date.now(), wins: 0, beans: 0, shops: {},
    };
    save();
    showAdv();
  }
  function resume() {
    if (!ongoing()) { newRun(); return; }
    A.applyStage(run.stage || 0);
    // 戦闘の とちゅうで とじた ときは 扉えらびから やりなおし
    if (run.phase === 'battle') run.phase = run.isBoss ? 'boss' : 'door';
    run.beans = run.beans || 0; run.shops = run.shops || {};
    save();
    showAdv();
  }
  function updateTitle() {
    const b = $('t-advc');
    if (!b) return;
    b.textContent = '';
    b.appendChild(document.createTextNode('つづきから'));
    b.disabled = !ongoing();
    if (ongoing()) b.appendChild(el('small', null, STG().name + ' ' + (run.floor >= A.FLOORS ? STG().bossTitle + 'の まえ' : floorName(run.floor))));
    const best = UI.store.get(BEST, null);
    const n = $('t-advbest');
    if (n) n.textContent = best ? `ベスト ${best.best || 0}点 ／ クリア ${best.clears}回` : '';
  }
  function showAdv() { UI.show('adv'); render(); }

  // ------------------------------------------------------------ 画面
  function render() {
    const root = $('adv-root');
    root.textContent = '';
    root.appendChild(header());
    const body = el('div', 'abody');
    root.appendChild(body);
    body.classList.toggle('mapb', run.phase === 'map');
    if (run.phase === 'map') renderMap(body);
    else if (run.phase === 'intro') renderIntro(body);
    else if (run.phase === 'door') renderDoors(body);
    else if (run.phase === 'reward') renderReward(body);
    else if (run.phase === 'boss') renderBossGate(body);
    else if (run.phase === 'shop') renderShop(body);
    else if (run.phase === 'penalty') renderPenalty(body);
    else if (run.phase === 'event') renderEvent(body);
    else if (run.phase === 'bossreward') renderBossReward(body);
    else renderEnd(body);
    body.scrollTop = 0;
  }

  function header() {
    const h = el('div', 'ahead');
    h.appendChild(btn('タイトル', () => { UI.show('title'); updateTitle(); }, 'btn win'));
    // フロアの すすみぐあい
    const fl = el('div', 'win afloor');
    fl.appendChild(el('span', 'stg', STG().name));
    for (let i = 0; i < A.FLOORS; i++) {
      const d = el('i', i < run.floor ? 'done' : i === run.floor && run.phase !== 'clear' ? 'now' : '');
      fl.appendChild(d);
    }
    const bt = el('b', run.floor >= A.FLOORS ? 'now' : '', 'ボス');
    fl.appendChild(bt);
    fl.appendChild(el('span', 'fn', run.phase === 'clear' ? 'クリア' : floorName(run.floor)));
    h.appendChild(fl);
    // 城の 体力
    const hp = el('div', 'win ahp');
    hp.appendChild(el('span', null, '城'));
    const bar = el('div', 'hpbar'); const fill = el('i'); fill.style.width = Math.max(0, run.hp / run.maxHp * 100) + '%'; bar.appendChild(fill);
    hp.appendChild(bar);
    hp.appendChild(el('span', 'num', Math.round(run.hp) + '/' + run.maxHp));
    h.appendChild(hp);
    // デッキ（タップで くわしく）
    const dk = el('button', 'btn win adeck');
    for (const id of run.deck) if (U(id)) dk.appendChild(NV.portrait(U(id), 26));
    for (let i = run.deck.length; i < deckMax(); i++) dk.appendChild(el('span', 'empty'));
    dk.onclick = () => { S.play('tap'); showDeck(); };
    h.appendChild(dk);
    const bn = el('div', 'win abean'); bn.appendChild(beanIcon()); bn.appendChild(el('b', null, String(run.beans || 0))); h.appendChild(bn);
    const rl = el('button', 'btn win arel'); rl.appendChild(el('span', null, 'レリック')); rl.appendChild(el('b', null, String(run.relics.length)));
    rl.onclick = () => { S.play('tap'); showRelics(); };
    h.appendChild(rl);
    return h;
  }

  // ユニットの カード
  function unitCard(id, onPick, extra) {
    const def = U(id);
    const b = el('button', 'btn win acard');
    const top = el('div', 'ct');
    top.appendChild(NV.portrait(def, 40));
    const nm = el('div', 'cn');
    nm.appendChild(el('b', null, def.name));
    const tags = el('div', 'tg');
    tags.appendChild(archTag(def.arch));
    if (A.RARE.includes(baseId(id))) { const r = el('span', 'tag', 'レア'); r.style.background = '#ac7c00'; tags.appendChild(r); }
    if (def.evoFrom) { const r = el('span', 'tag', 'しんか'); r.style.background = '#e45c10'; tags.appendChild(r); }
    tags.appendChild(el('span', 'co', NV.costText(def)));
    nm.appendChild(tags);
    top.appendChild(nm);
    b.appendChild(top);
    b.appendChild(el('div', 'cs', def.sum || def.brief || ''));
    b.appendChild(el('div', 'ab', NV.abilityShort(def)));
    if (extra) b.appendChild(el('div', 'ex', extra));
    if (onPick) b.onclick = () => { S.play('tap'); onPick(); };
    return b;
  }
  function infoCard(title, sub, desc, onPick, color) {
    const b = el('button', 'btn win acard');
    if (color) b.style.boxShadow = `0 0 0 .14em #000, inset 0 0 0 .12em #000, inset .45em 0 0 0 ${color}`;
    b.appendChild(el('b', 'ti', title));
    if (sub) b.appendChild(el('div', 'ex', sub));
    if (desc) b.appendChild(el('div', 'cs', desc));
    if (onPick) b.onclick = () => { S.play('tap'); onPick(); };
    return b;
  }
  function relicCard(r, onPick) { return infoCard(r.name, r.kind + (r.rule ? '（レア）' : ''), r.desc, onPick, r.rule ? '#d800cc' : '#9878f8'); }

  // ---- スタート：ボス予告 → さいしょの なかま ----
  // ボスの 予告：名前と「ささる タイプ」だけ（技は 戦って からの おたのしみ）
  function bossPanel(bd) {
    const p = el('div', 'win abossp');
    p.appendChild(el('div', 'lbl', 'ボス'));
    const top = el('div', 'bt');
    if (U(bd.body)) top.appendChild(NV.portrait(U(bd.body), 56, 1));
    const nm = el('div');
    nm.appendChild(el('div', 'bn', bd.name));
    top.appendChild(nm);
    p.appendChild(top);
    return p;
  }
  function rulePanel() {
    const p = el('div', 'win abossp arule');
    p.appendChild(el('div', 'lbl', 'ルール'));
    for (const t of ['道を えらんで 戦い、ステージの おくの ボスを たおす', 'チュンヤス山脈 → オニソイ川 → オニソ遺跡。おくへ 行くほど 鬼畜に なる', '道の ミッションを たっせいか 城を こわせば 勝ち', '城の 体力は もちこし。0で おわり'])
      p.appendChild(el('div', 'rl', t));
    return p;
  }
  function renderIntro(body) {
    const wrap = el('div', 'two');
    wrap.appendChild(rulePanel());
    const right = el('div', 'col');
    right.appendChild(el('h2', 'ah', 'さいしょの なかまを 1体 えらぶ'));
    right.appendChild(el('p', 'note', 'だいずへい・かべまめ に くわえて 3体目。勝つたびに なかまが ふえる（5体まで）。'));
    const cards = el('div', 'cards');
    for (const id of run.starter) cards.appendChild(unitCard(id, () => {
      run.deck.push(id);
      run.phase = 'door'; run.doors = genDoors();
      save(); render();
    }));
    right.appendChild(cards);
    wrap.appendChild(right);
    body.appendChild(wrap);
  }

  // ---- 扉 ----
  const floorName = i => i < A.FLOORS ? STG().floors[i] : STG().bossTitle;
  const floorLabel = (st, f) => { const S = A.STAGES[st || 0] || A.STAGES[0]; return f < S.floors.length ? S.floors[f] : S.bossTitle; };
  const LEAN_A = ['beat', 'ramp', 'ctrl', 'neutral', 'combo'], LEAN_R = ['大豆', 'キャラ', '城', '戦略', 'トリッキー'];
  const leanR = () => STG().weird ? LEAN_R : LEAN_R.filter(k => k !== 'トリッキー');
  const newLean = () => { const R = leanR(); return { a: LEAN_A[Math.floor(rnd() * LEAN_A.length)], r: R[Math.floor(rnd() * R.length)] }; };
  function genDoors() {
    const f = Math.min(run.floor, A.FLOORS - 1);
    const [lo, hi] = A.STARS[f];
    const pool = NV.COUNTRIES.filter(c => { const s = NV.campLevel(c.idx).stars; return s >= lo && s <= hi; });
    // 3つの 扉は なるべく ちがう タイプの 相手に
    const picks = [];
    for (const c of shuffle(pool)) { if (picks.length >= 3) break; if (!picks.some(p => p.arch === c.arch) || pool.length - picks.length <= 3 - picks.length) picks.push(c); }
    for (const c of shuffle(pool)) { if (picks.length >= 3) break; if (!picks.includes(c)) picks.push(c); }
    const colors = [];
    const all = Object.keys(NV.ADV_DOORS).filter(k => k !== 'shop' && !(k === 'green' && run.hp >= run.maxHp * 0.95));
    // なかまの道：さいしょは 出やすく、おくへ 行くほど ふつうに ／ しんかの道は 出にくい
    const stg = run.stage || 0;
    const DW = { gold: stg === 0 ? (f <= 2 ? 3.0 : 2.0) : stg === 1 ? 1.6 : 1.4, purple: 1, blue: stg === 0 ? 1 : 1.3, orange: 0.35, green: 0.7 };
    while (colors.length < 3) { const k = pickW(all, x => DW[x] || 1); if (colors.filter(x => x === k).length < (k === 'orange' ? 1 : 2)) colors.push(k); }
    if (stg === 0 && f <= 1 && !colors.includes('gold')) colors[0] = 'gold';
    const doors = picks.map((c, i) => {
      const mp = A.MISSION_POOL[f];
      const m = mp[Math.floor(rnd() * mp.length)];
      // ミッションと 相手の かみあわせ：大豆を ためる → せめてくる アタック ／ 撃破数 → 数が 出てこない スタミナは さける
      const fit = x => m === 'money' ? x.arch === 'beat' : m === 'kills' ? x.arch !== 'ramp' : true;
      if (!fit(c)) {
        const beats = NV.COUNTRIES.filter(x => fit(x) && !picks.includes(x));
        const dist = x => { const s = NV.campLevel(x.idx).stars; return s < lo ? lo - s : s > hi ? s - hi : 0; };
        beats.sort((a, b2) => dist(a) - dist(b2) || rnd() - 0.5);
        if (beats[0]) { c = beats[0]; picks[i] = c; }
      }
      const st = Math.max(lo, Math.min(hi, NV.campLevel(c.idx).stars));
      return { c: c.idx, color: colors[i], stars: st, bonus: st > lo ? 1 : 0, elite: false, m, goal: A.MISSION[m].goal[f], lean: newLean() };
    });
    const mkElite = e => { e.elite = true; e.color = 'purple'; e.bonus = 0; e.m = 'base'; e.goal = 1; run.eliteSeen = (run.eliteSeen || 0) + 1; };
    // エリート（ルールやぶり レリック）：三合目から ときどき。五合目までに 一度も なければ かならず。七合目は いつも
    if (f === A.FLOORS - 1) mkElite(doors[2]);
    else if (f >= 2 && (rnd() < A.ELITE_CHANCE || (f === A.FLOORS - 3 && !run.eliteSeen))) mkElite(doors[2]);
    // ショップの よりみち（二合目〜六合目に ときどき。一度も 出ていなければ 六合目で かならず）
    if (f >= 1 && f <= A.FLOORS - 2 && (rnd() < A.SHOP_CHANCE || (f === A.FLOORS - 2 && !run.shopSeen))) {
      doors[1] = { shop: true, color: 'shop', lean: newLean() };
      run.shopSeen = true;
    }
    return doors;
  }
  function leanLine(d, relic) {
    const box = el('div', 'lean');
    box.appendChild(el('span', null, '出やすい：'));
    box.appendChild(archTag(d.lean.a));
    if (relic) { const t = el('span', 'tag', d.lean.r + 'の レリック'); t.style.background = '#9878f8'; box.appendChild(t); }
    return box;
  }


  // 扉で もらえる もの（ひとめで わかるように）
  function rewardLine(d) {
    const n = (d.bonus || 0);
    const dr = { gold: 'なかま' + (3 + n + (has('saikoro') ? 1 : 0)) + '択' + ((run.stage || 0) >= 1 || n ? '（レアあり）' : ''), purple: d.elite ? 'ルールやぶり レリック2択' : 'レリック' + (2 + n) + '択', blue: 'ひっさつ か とうし' + (4 + n) + '択', orange: 'しんか', green: 'かいふく' }[d.color];
    const box = el('div', 'get');
    box.appendChild(el('span', null, 'もらえる：'));
    const t = el('b', 'dr', dr); t.style.color = NV.ADV_DOORS[d.color].color; box.appendChild(t);
    return box;
  }

  // ---- チュンヤス山脈の 地図 ----
  function stationPos(i) {
    const N = A.FLOORS, t = (i + 1) / (N + 1), geo = STG().geo;
    if (geo === 'river') return i >= N ? { x: 80, y: 80 } : { x: 50 + Math.sin(t * Math.PI * 2.3) * 32, y: 26 + t * 54 };
    if (geo === 'deep') return i >= N ? { x: 80, y: 78 } : { x: i < 0 ? 18 : 50 + (i % 2 === 0 ? 1 : -1) * (32 - t * 20), y: 28 + t * 50 };
    const amp = 30 * (1 - t) + 4;
    const x = i >= N ? 50 : 50 + (i % 2 === 0 ? 1 : -1) * amp;
    return { x, y: 86 - t * 58 };
  }
  function mapSvg(geo, pts) {
    const head = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="msvg" shape-rendering="crispEdges">';
    const path = '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#fce0a8" stroke-width="2.5" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>';
    if (geo === 'river') return head
      + '<defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3cbcfc"/><stop offset="1" stop-color="#a4e4fc"/></linearGradient></defs>'
      + '<rect width="100" height="100" fill="url(#mg)"/>'
      + '<polygon points="0,30 18,4 34,22 50,0 66,20 82,6 100,26 100,100 0,100" fill="#7c4c18"/>'
      + '<polygon points="34,22 50,0 66,20 58,18 50,8 42,18" fill="#fcfcfc"/>'
      + '<polygon points="0,40 20,30 40,38 60,28 80,36 100,30 100,100 0,100" fill="#00a800"/>'
      + '<polygon points="0,62 30,56 60,62 100,54 100,100 0,100" fill="#58d854"/>'
      + '<rect x="0" y="86" width="100" height="14" fill="#0058f8"/><rect x="0" y="86" width="100" height="1.2" fill="#a4e4fc"/>'
      + '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#3cbcfc" stroke-width="9" vector-effect="non-scaling-stroke"/>'
      + '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#a4e4fc" stroke-width="3" vector-effect="non-scaling-stroke"/>'
      + path + '</svg>';
    if (geo === 'deep') {
      let pil = '';
      for (let k = 0; k < 7; k++) { const x = 6 + k * 14 + (k % 2) * 4, h = 14 + (k * 37 % 22); pil += '<rect x="' + x + '" y="' + (100 - h) + '" width="4" height="' + h + '" fill="#1c3c5c"/><rect x="' + (x - 1) + '" y="' + (100 - h) + '" width="6" height="1.5" fill="#2c5c7c"/>'; }
      let bub = '';
      for (let k = 0; k < 18; k++) bub += '<rect x="' + ((k * 37) % 100) + '" y="' + ((k * 53) % 90) + '" width="0.8" height="0.8" fill="#a4e4fc"/>';
      return head
        + '<defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0078f8"/><stop offset="0.5" stop-color="#002c7c"/><stop offset="1" stop-color="#000814"/></linearGradient></defs>'
        + '<rect width="100" height="100" fill="url(#mg)"/>' + pil + bub
        + '<polygon points="30,100 34,80 66,80 70,100" fill="#3c2c1c"/><rect x="36" y="74" width="28" height="6" fill="#5c4c3c"/>'
        + path + '</svg>';
    }
    return head
      + '<defs><linearGradient id="msky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3cbc"/><stop offset="1" stop-color="#3cbcfc"/></linearGradient></defs>'
      + '<rect width="100" height="100" fill="url(#msky)"/>'
      + '<polygon points="-5,100 12,58 26,100" fill="#2c5c3c"/><polygon points="74,100 90,52 108,100" fill="#2c5c3c"/>'
      + '<polygon points="4,100 50,8 96,100" fill="#503000"/><polygon points="14,100 50,28 86,100" fill="#7c4c18"/>'
      + '<polygon points="0,100 22,74 34,86 50,70 66,86 78,72 100,100" fill="#00a800"/>'
      + '<polygon points="50,8 40,28 45,25 50,30 55,25 60,28" fill="#fcfcfc"/>'
      + path + '</svg>';
  }
  function renderMap(body) {
    const M = run.map || { from: run.floor - 1, to: run.floor, next: 'door' };
    const S = STG(), wrap = el('div', 'amap ' + S.geo);
    const pts = [];
    for (let i = -1; i <= A.FLOORS; i++) { const p = stationPos(i); pts.push(p.x + ',' + p.y); }
    wrap.innerHTML = mapSvg(S.geo, pts);
    const names = [S.start].concat(S.floors).concat([S.goal]);
    for (let i = -1; i <= A.FLOORS; i++) {
      const p = stationPos(i), s = el('div', 'mst' + (i <= M.to ? ' done' : '') + (i === M.to + 1 ? ' next' : '') + (i >= A.FLOORS ? ' top' : ''));
      s.style.left = p.x + '%'; s.style.top = p.y + '%';
      s.appendChild(el('i'));
      s.appendChild(el('span', null, names[i + 1]));
      if (i >= A.FLOORS) {
        // ボスは シルエットだけ（4賢帝は 4人ぶん）
        const ids = S.seq ? [run.boss].concat(run.bossQ || []) : [run.boss];
        const box = el('div', 'msils' + (ids.length > 1 ? ' many' : ''));
        for (const id of ids) { const bd = NV.ADV_BOSSES.find(x => x.id === id); if (bd && U(bd.body)) { const pc = NV.portrait(U(bd.body), 48, 1); pc.className = 'px msil'; box.appendChild(pc); } }
        s.appendChild(box);
      }
      wrap.appendChild(s);
    }
    // 自分の コマ（デッキの 先頭）
    const mk = el('div', 'mme');
    if (U(run.deck[0])) mk.appendChild(NV.portrait(U(run.deck[0]), 32));
    const a = stationPos(M.from), z = stationPos(M.to);
    mk.style.left = a.x + '%'; mk.style.top = a.y + '%';
    wrap.appendChild(mk);
    // 名前
    const tt = el('div', 'mtitle' + (M.first ? ' first' : ''));
    tt.appendChild(el('b', null, S.name));
    tt.appendChild(el('span', null, S.sub));
    wrap.appendChild(tt);
    const lbl = el('div', 'mnow' + (M.first ? ' omen' : ''), M.first ? S.intro : M.next === 'boss' ? S.goal + 'が 見えた！' : floorName(M.to) + ' に とうちゃく');
    wrap.appendChild(lbl);
    const startLbl = { up: 'のぼりはじめる', river: 'くだりはじめる', deep: 'もぐりはじめる' }[S.geo] || 'すすむ';
    const go = btn(M.first ? startLbl : M.next === 'rest' ? 'ひとやすみ' : M.next === 'boss' ? S.goal + 'へ' : 'つぎへ', () => leaveMap(), 'btn win go ready mgo');
    wrap.appendChild(go);
    body.appendChild(wrap);
    if (M.from !== M.to) {
      lbl.style.opacity = '0';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        mk.classList.add('walk'); mk.style.left = z.x + '%'; mk.style.top = z.y + '%';
        setTimeout(() => { lbl.style.opacity = ''; UI.S.play('coin'); }, 1300);
      }));
    }
  }

  // ---- スコア ----
  function calcScore(clear) {
    const SC = A.SCORE, parts = [];
    const isB = g => g.b != null ? !!g.b : g.fi >= 7;
    const fl = (run.log || []).filter(g => g.w && !isB(g));
    if (fl.length) parts.push(['道の しょうり ×' + fl.length, fl.reduce((s, g) => s + SC.floor + SC.floorStep * g.fi + SC.stageStep * (g.st || 0), 0)]);
    const bs = run.beaten || [];
    if (bs.length) parts.push(['ボス げきは ×' + bs.length, bs.reduce((s, id) => s + SC.boss + SC.bossStage * ((NV.ADV_BOSSES.find(x => x.id === id) || {}).stage || 0), 0)]);
    if (clear) {
      parts.push(['城の のこり', Math.round(run.hp)]);
      const tot = (run.log || []).reduce((s, g) => s + g.t, 0);
      const tb = Math.max(0, Math.round((SC.timeBase - tot) * SC.timePer));
      if (tb) parts.push(['タイム ボーナス', tb]);
    }
    if (run.beans) parts.push(['ちょきん', Math.round(run.beans)]);
    return { total: parts.reduce((s, p) => s + p[1], 0), parts };
  }
  let dbP = null, postP = null;
  const getDb = () => dbP || (dbP = (G.claude && typeof G.claude.use === 'function' ? Promise.resolve(G.claude.use('db')) : Promise.resolve(null)).catch(() => null));
  function finishRun(clear) {
    run.score = calcScore(clear);
    const b = UI.store.get(BEST, { clears: 0, runs: 0 });
    b.runs++; if (clear) b.clears++;
    run.newBest = run.score.total > (b.best || 0);
    if (run.newBest) b.best = run.score.total;
    UI.store.set(BEST, b);
    const entry = { name: String(UI.myName ? UI.myName() : 'ななしさん').slice(0, 12), score: run.score.total, clear: !!clear, boss: run.boss, floor: clear ? A.FLOORS + 1 : run.floor, deck: run.deck.slice(0, 6), stage: run.stage || 0, at: Date.now() };
    const loc = UI.store.get('advScores', []); loc.push(entry); loc.sort((p, q) => q.score - p.score); UI.store.set('advScores', loc.slice(0, 20));
    save();
    run.lastEntry = entry;
    postP = getDb().then(db => db && db.collection('advScores').add(entry)).then(() => { run.posted = 1; save(); }, () => { run.posted = -1; save(); });
  }
  async function scoreRows() {
    // じぶんの きろくが 書きこまれてから よむ（まにあわなくても あとで たす）
    if (postP) await Promise.race([postP, new Promise(r => setTimeout(r, 4000))]);
    const db = await getDb();
    if (db) {
      try {
        const snap = await Promise.race([db.collection('advScores').orderBy('score', 'desc').limit(10).get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
        const rows = snap.docs.map(d => d.data()).filter(r => r && typeof r.score === 'number');
        const me = run && run.lastEntry;
        if (me && !rows.some(r => r.at === me.at && r.score === me.score)) { rows.push(me); rows.sort((p, q) => q.score - p.score); rows.splice(10); }
        return { shared: true, rows };
      } catch (e) { /* ローカルへ */ }
    }
    return { shared: false, rows: UI.store.get('advScores', []).slice(0, 10) };
  }
  function scoreTable(box, mine) {
    box.textContent = 'よみこみちゅう…';
    scoreRows().then(({ shared, rows }) => {
      box.textContent = '';
      box.appendChild(el('div', 'sub', shared ? 'みんなの ランキング' : 'この 端末の ランキング'));
      if (!rows.length) { box.appendChild(el('p', 'note', 'まだ 記録が ない')); return; }
      const tb = el('table', 'alog');
      rows.forEach((r, i) => {
        const tr = el('tr', mine && r.at === mine.at && r.score === mine.score ? 'me' : '');
        const bd = NV.ADV_BOSSES.find(x => x.id === r.boss);
        tr.append(el('td', null, (i + 1) + 'い'), el('td', 'm', String(r.name || 'ななしさん')), el('td', null, String(r.score)), el('td', r.clear ? 'w' : 'l', r.clear ? (r.stage != null ? '全ステージ 制覇' : bd ? bd.name + ' げきは' : 'クリア') : A.STAGES[r.stage || 0].name + ' ' + floorLabel(r.stage || 0, r.floor) + 'まで'));
        tb.appendChild(tr);
      });
      box.appendChild(tb);
    });
  }
  function showRanking() {
    const box = el('div');
    scoreTable(box, null);
    const b = UI.store.get(BEST, null);
    UI.overlay('ランキング', [box, el('p', 'note', 'じぶんの ベスト：' + (b && b.best ? b.best : 'まだ なし'))], [['とじる', UI.closeOverlay]], { outside: UI.closeOverlay });
  }

  function renderDoors(body) {
    if (!run.doors) { run.doors = genDoors(); save(); }
    const hd = el('div', 'arow');
    hd.appendChild(el('h2', 'ah', floorName(run.floor) + '：道を えらぶ'));
    hd.appendChild(el('span', 'note', 'アタック → スタミナ → ディフェンス → アタック（→ は 有利）'));
    body.appendChild(hd);
    const cards = el('div', 'cards');
    run.doors.forEach(d => {
      const dc = NV.ADV_DOORS[d.color];
      const b = el('button', 'btn win acard door');
      b.style.setProperty('--dc', dc.color);
      const t = el('div', 'dt');
      t.appendChild(el('b', null, dc.name + 'の ' + (d.shop ? 'よりみち' : 'みち')));
      if (d.elite) { const e = el('span', 'tag', 'エリート'); e.style.background = '#a81000'; t.appendChild(e); }
      b.appendChild(t);
      if (d.shop) {
        b.appendChild(el('div', 'ex', 'もらえる：買いもの（戦わない）'));
        b.appendChild(el('div', 'ms', 'ちょきん ' + (run.beans || 0) + ' 大豆'));
        b.appendChild(leanLine(d, true));
        b.onclick = () => { S.play('tap'); run.door = d; run.phase = 'shop'; run.shop = genShop(d.lean); save(); render(); };
        cards.appendChild(b);
        return;
      }
      const c = NV.COUNTRIES[d.c];
      b.appendChild(rewardLine(d));
      b.appendChild(el('div', 'ms', 'ミッション：' + A.missionText(d.m || 'base', d.goal)));
      if (d.lean) b.appendChild(leanLine(d, d.color === 'purple'));
      const foe = el('div', 'foe');
      const fh = el('div', 'fh');
      fh.appendChild(el('span', null, c.name));
      fh.appendChild(archTag(c.arch));
      fh.appendChild(el('span', 'st', stars(d.stars)));
      foe.appendChild(fh);
      const pi = el('div', 'pi');
      for (const id of c.units) if (U(id)) pi.appendChild(NV.portrait(U(id), 26, 1));
      const cs = NV.CASTLE_INDEX[c.castle];
      if (cs) pi.appendChild(NV.castleIcon(cs, 26, 1));
      foe.appendChild(pi);
      b.appendChild(foe);
      b.onclick = () => { S.play('tap'); run.door = d; startFloorBattle(); };
      cards.appendChild(b);
    });
    body.appendChild(cards);
    body.appendChild(el('p', 'note', 'ミッションを たっせいするか 城を こわせば 勝ち。「出やすい」は その道の ごほうびで 出やすい キャラ・レリック。'));
  }

  // ---- 戦闘 ----
  function configure(boss) {
    C.TIME_LIMIT = boss ? (STG().seq ? A.BOSS_TIME_SEQ : A.BOSS_TIME) : A.TIME;
    C.START_MONEY = boss ? A.BOSS_MONEY : A.MONEY;
  }
  // じゅんび（はじめの 大豆）は 戦闘まえに きくだけなので、戦闘中の とうし先には ならべない
  const battleEv = () => run.ev.filter(k => k !== 'start');
  function setupMyCastle() {
    const me = NV.CASTLE_INDEX.adv_me, src = NV.CASTLE_INDEX[run.ult] || NV.CASTLE_INDEX.futsuu;
    me.ult = Object.assign({}, src.ult);
    me.sup = src.sup ? Object.assign({}, src.sup) : null;
    me.ev = battleEv();
    me.color = src.color;
  }
  const myHandi = () => ({ money: has('mamebukuro') ? 200 : 0 });
  function startFloorBattle() {
    const d = run.door, c = NV.COUNTRIES[d.c], lv = NV.campLevel(d.c);
    configure(false); setupMyCastle();
    const hpF = Math.round(A.FOE_HP[d.stars - 1] * (d.elite ? 1.1 : 1));
    // ぜんこくせいは の 強さを すこし ゆるめて つかう（3分で 決着が つくように）
    const SF = STG().foe;
    const hf = { inc: lv.inc * 0.5 + SF.inc, atk: lv.atk * 0.5 + SF.atk, def: lv.def * 0.5 + SF.def, money: lv.money, farm: 0 };
    if (d.elite) hf.atk += 0.05;
    const cpuLv = Math.min(lv.cpu, run.stage ? SF.cpu : run.floor < 2 ? 0 : 1);
    run.phase = 'battle'; run.isBoss = false; save();
    UI.startBattle({
      mode: 'cpu', me: 0, parties: [battleDeck(), c.units.slice()], castles: ['adv_me', c.castle], cpuLv,
      handi: [myHandi(), hf], foeName: c.name + (d.elite ? '（エリート）' : ''),
      hp: [[Math.max(1, Math.round(run.hp)), run.maxHp], [Math.round(hpF * SF.hp), Math.round(hpF * SF.hp)]], adv: makeHooks(null, { m: d.m || 'base', goal: d.goal || 1 }), advRun: true,
      theme: A.stageTheme(run.stage || 0, run.floor),
      bannerText: floorName(run.floor) + '\n' + A.missionText(d.m || 'base', d.goal) + '！',
    });
    goalSet(floorName(run.floor), d.m || 'base', d.goal);
  }
  function startBossBattle() {
    const bd = bossDef();
    configure(true); setupMyCastle();
    run.phase = 'battle'; run.isBoss = true; save();
    UI.startBattle({
      mode: 'cpu', me: 0, parties: [battleDeck(), bd.units.slice()], castles: ['adv_me', bd.castle], cpuLv: 0,
      handi: [myHandi(), Object.assign({}, STG().boss)], foeName: bd.name,
      hp: [[Math.max(1, Math.round(run.hp)), run.maxHp], [bd.hp, bd.hp]], adv: makeHooks(bd), advRun: true,
      bannerText: STG().bossTitle + '\n' + bd.name + 'を たおせ！', theme: (NV.ADV_BOSS_THEME && NV.ADV_BOSS_THEME[bd.id]) || NV.BG_THEMES.find(t => t.id === bd.theme),
    });
    goalSet(STG().bossTitle, 'boss', 1);
    if (UI.B) UI.B.advBoss = true;
    UI.R.hideBase = 1;   // ボス戦は 城なし：ボス本体が 相手
  }

  // 戦闘の フック（engine から よばれる）
  //   boss：ボスの データ（ボス戦のとき）／ ms：{ m: ミッションの しゅるい, goal }（通常戦）
  function makeHooks(boss, ms) {
    const st = { oni: false, turnUsed: false, concertT: 0, ms: ms || null, kills: 0, tgId: null, tgMax: 0 };
    // リープクネシト：ただ一人の反対票（さいごに とった レリックを この戦いだけ 無効）
    if (boss && boss.id === 'lieb' && run.relics.length) st.vetoed = run.relics[run.relics.length - 1];
    const hv = id => has(id) && id !== st.vetoed;
    st.evoFree = hv('shinkatane');
    let AI = boss ? BOSS_AI[boss.id] : null;
    // アドベンチャーだけの とうし先の 効きぐあい
    const evv = (b, key) => { if (key === 'start') return run.ev.includes('start') ? NV.evVal('start', run.kiso.start || 0) : 0; const s = b.sides[0]; const i = s.castle.ev.indexOf(key); return i >= 0 ? NV.evVal(key, s.ev[i] || 0) : 0; };
    return {
      init(b) {
        b.advS = st;
        const s = b.sides[0];
        s.ev = battleEv().map(k => run.kiso[k] || 0);
        if (!s.ev.length) s.ev = [0, 0];
        s.evFree = s.ev.reduce((a, v) => a + v, 0);   // きそLvの ぶんは とうしの ねだんに かぞえない
        if (hv('chourei')) s.ultT = b.ultCharge(0) * 0.5;
        if (hv('maegari') || hv('kinko')) s.money = b.cap(0);
        if (hv('taiko')) st.oni = true;
        st.boomQ = [];
        if (hv('bakuchi')) s.money = Math.min(b.cap(0), Math.floor(Math.random() * 13) * 100);
        if (evv(b, 'start')) s.money = Math.min(b.cap(0), s.money + b.cap(0) * evv(b, 'start'));
        if (hv('napaeye')) { st.rc = {}; for (const d of s.party) st.rc[d.id] = napaRoll(); }
        if (boss) {
          const body = b.spawn(U(boss.body), 1, C.BASE_X[1] + 200);
          st.bodyId = body.id;
          AI.init(b, st);
        }
        if (st.ms && st.ms.m === 'target') {
          // ターゲット：相手の デッキで いちばん かたい キャラ（大型いがい）を 強くして 出す
          const cands = b.sides[1].party.filter(d => d.speed > 0 && !d.tags.includes('big'));
          const def = cands.sort((a, c) => c.hp - a.hp)[0] || b.sides[1].party[0];
          const u = b.spawn(def, 1, C.BASE_X[1] + 120);
          u.maxHp = u.hp = Math.max(def.hp, st.ms.goal);
          u.noBounty = false;
          st.tgId = u.id; st.tgMax = u.maxHp;
        }
      },
      tick(b) {
        if (!st.oni && b.timeLeft() <= A.ONI_TIME + (hv('enchou') ? 60 : 0)) { st.oni = true; b.event({ k: 'advmsg', side: 0, x: 1350, amt: 1 }); }
        if (st.tgId && b.tick === 20) { const u = b.units.find(v => v.id === st.tgId); if (u) b.event({ k: 'advmsg', side: 1, x: Math.round(u.x), amt: 2 }); }
        if (boss) {
          const s1 = b.sides[1]; s1.baseHp = s1.maxHp; s1.lastBaseHp = s1.maxHp;   // ボスの 城は こわれない（見えない）
          if (st.dying) { bossDying(b, st); return; }
        }
        if (AI) AI.tick(b, st);
        bakaTick(b, st, hv);
        stratTick(b, st, hv, evv);
        if (boss) bossPressure(b, st);
        if (st.ms && !b.over) {
          if (st.ms.m === 'kills' && st.kills >= st.ms.goal) b.finish(0, 'mission');
          if (st.ms.m === 'money' && b.sides[0].money >= st.ms.goal) b.finish(0, 'mission');
        }
      },
      incMul(b, side) {
        let m = A.INC * (st.oni ? 2 : 1);
        if (side === 0) { if (hv('goen')) m *= 1.15; if (hv('glass')) m *= 1.4; if (hv('inflation')) m *= 3; if (hv('rashin')) m *= 1.35; if (hv('fukuri') && b.sides[0].money >= b.cap(0) * 0.5) m *= 1.4; if (hv('maegari') && b.time() < 30) m = 0; }
        if (AI && AI.incMul) m *= AI.incMul(b, side, st);
        return m;
      },
      cdMul(b, side) { return (side === 0 && hv('rojou') && b.sides[0].baseHp < b.sides[0].maxHp * 0.5 ? 2 : 1) * (st.oni ? 2 : 1) / (side === 0 && hv('napaeye') ? 1.5 : 1) / (side === 0 && hv('shousuu') ? 1.5 : 1) / (side === 0 && hv('enzetsu') ? 1.4 : 1); },
      atkMul(b, u) {
        let m = 1;
        if (u.side === 0 && hv('kanabo') && (u.def._base || u.def).arch === 'beat') m *= 1.2;
        if (u.side === 0 && hv('onitsuno')) m *= 1.3;
        if (u.side === 0 && hv('shousuu')) m *= 1.6;
        if (u.side === 0 && hv('kinoko')) m *= 1.5;
        if (u.side === 0 && hv('gunki')) m *= 1.25;
        if (u.side === 0) {
          if (hv('mure') && st.n0 >= 10) m *= 1.3;
          if (hv('kyojin') && st.n0 <= 3) m *= 1.5;
          if (hv('kinkoban2') && b.sides[0].money >= b.cap(0) - 1) m *= 1.25;
          if (hv('yoin') && st.yoinT > 0) m *= 1.4;
          if (hv('shinka2') && (u.def._base || u.def).evoFrom) m *= 1.3;
          if (hv('shudan') && st.allT > 0) m *= 1.5;
          if (hv('kama') && st.cnt && (st.cnt[u.def.id] || 0) >= 3) m *= 1.4;
          if (hv('sente') && b.time() < 20) m *= 1.3;
          if (hv('noroshi') && st.noroT > 0) m *= 1.5;
          if (hv('kazu')) m *= 1 + Math.min(0.4, st.n0 * 0.02);
          if (hv('haisui')) { const s0 = b.sides[0]; m *= 1 + 0.6 * Math.max(0, 1 - s0.baseHp / s0.maxHp); }
          if (hv('enkyori') && u.def.range >= 300) m *= 1.3;
          if (hv('ultchokin') && b.superReady(0)) m *= 1.25;
          if (hv('kunsho') && (u.age || 0) >= 30) m *= 1.3;
        }
        if (u.fmG && !u.fmG.broken) m *= 1.5;
        if (AI && AI.atkMul) m *= AI.atkMul(b, u, st);
        return m;
      },
      spdMul(b, u) { return (AI && AI.spdMul ? AI.spdMul(b, u, st) : 1) * (u.side === 0 && hv('kinoko') ? 0.5 : 1) * (u.side === 0 && hv('sente') && b.time() < 20 ? 1.5 : 1) * (u.side === 0 && hv('chibikko') && (u.def._base || u.def).cost <= 200 ? 1.3 : 1) * (u.side === 1 && hv('toosen') && st.wall0 ? 0.75 : 1); },
      kbMul(b, e) { const kk = e.side === 1 ? 1 + evv(b, 'kb') : 1; if (e.side === 1 && hv('futtobi')) { const s = b.sides[0]; s.money = b.capAdd(0, s.money, 5); } return (hv('juryoku') ? 3 : 1) * kk; },
      capMul(b, side) { return side !== 0 ? 1 : (hv('inflation') ? 3 : 1) * (hv('rashin') ? 1.5 : 1); },
      onSpawn(b, u) {
        if (u.side === 1 && hv('kyouten') && Math.random() < 0.1 && b.time() > 0.5 && !u.def.tags.includes('big') && !BOSS_BODY.includes(u.def.id) && u.id !== st.tgId && u.def.speed > 0) { u.side = 0; ev(b, 0, u.x, 73); return; }
        if (u.side !== 0) return;
        let k = 1;
        if (hv('ishigaki') && u.def.tags.includes('wall')) k *= 1.3;
        if (hv('onitsuno')) k *= 0.7;
        if (hv('shousuu')) k *= 1.6;
        if (hv('kinoko')) { k *= 2; u.giantT = 1e9; }
        if (hv('shinka2') && (u.def._base || u.def).evoFrom) k *= 1.3;
        if (hv('juuryou') && (u.def._base || u.def).cost >= 1000) k *= 1.4;
        if (hv('kinsetsu') && u.def.range <= 150 && u.def.range > 0) k *= 1.3;
        k *= 1 + evv(b, 'hp');
        if (k !== 1) { u.maxHp = Math.max(1, Math.round(u.maxHp * k)); u.hp = u.maxHp; }
        // たろうの地球儀：4体に1体が 地球一周して 相手の 城の 前へ
        if (hv('tarou') && u.def.speed > 0 && !u.globe && !u.def.tags.includes('big') && Math.random() < 0.25) { u.advTrip = true; u.tripped = true; u.globe = { ph: 0, t: 0, away: 20 }; }
      },
      costMul(b, side, def) {
        if (side !== 0) return 1;
        let m = hv('rajihane') && def.tags.includes('raji') ? 0.7 : 1;
        if (hv('kinoko')) m *= 1.5;
        if (st.rc) { if (st.rc[def.id] == null) st.rc[def.id] = napaRoll(); m *= st.rc[def.id]; }
        if (hv('copyki')) { const p = b.sides[0].party; if (p.length > 1 && p.indexOf(def) === p.length - 1) m *= 999; }
        return m;
      },
      evoCost(b, side) { return side === 0 && st.evoFree ? 0 : side === 0 && hv('hayamichi') ? Math.round(C.EVO_COST / 2) : C.EVO_COST; },
      onEvolve(b, side) { if (side === 0) st.evoFree = false; },
      onKill(b, e, src) {
        if (e.side === 1 && !e.ffKill) st.kills++;
        if (e.side === 0 && hv('hanabi') && !e.ffKill) { for (const v of b.units) if (v.side === 1 && v.st !== 'die' && !v.air && Math.abs(v.x - e.x) <= 140) b.damage(v, 100, null, false); ev(b, 0, e.x, 71); }
        if (e.side === 1 && !e.ffKill && hv('kubi')) { const s = b.sides[0]; s.money = b.capAdd(0, s.money, 10); }
        if (e.side === 0 && !e.ffKill && hv('rappa')) {
          st.lost = (st.lost || 0) + 1;
          if (st.lost % 5 === 0 && U('daizuhei')) { for (let k = 0; k < 3 && b.roomFor(0, U('daizuhei')); k++) { const v = b.spawn(U('daizuhei'), 0, C.BASE_X[0] - 20 - k * 16); v.summoned = true; } ev(b, 0, C.BASE_X[0] - 60, 163); }
        }
        if (e.side === 0 && !e.ffKill) {
          const s = b.sides[0], c = (e.def._base || e.def).cost;
          if (hv('sutegoma') && c <= 200) { s.money = b.capAdd(0, s.money, 20); b.event({ k: 'gold', side: 0, x: e.x, amt: 20 }); }
          if (hv('manekineko') && c >= 1000) { const g = Math.round(c / 2); s.money = b.capAdd(0, s.money, g); b.event({ k: 'gold', side: 0, x: e.x, amt: g }); }
        }
        if (e.side === 1 && hv('bakuhatsu') && st.boomQ) st.boomQ.push({ x: e.x, at: b.tick + 5 });
        if (e.side === 1 && hv('nezumi') && Math.random() < 1 / 6 && U('daizuhei') && b.roomFor(0, U('daizuhei'))) b.spawn(U('daizuhei'), 0, e.x);
        if (e.id === st.tgId && !b.over) b.finish(0, 'mission');
        // ボス本体が たおれた：さいごの すがたなら 勝ち（大王は 1度だけ 老フリッツに なって ふっかつ）
        if (boss && e.id === st.bodyId && !b.over) {
          if (!(AI.onBodyDown && AI.onBodyDown(b, st, e))) {
            if (run.bossQ && run.bossQ.length) {
              // 4賢帝：画面を はさまず つぎの 皇帝が その場で あらわれる
              run.beaten = (run.beaten || []).concat(run.boss);
              run.boss = run.bossQ.shift();
              boss = NV.ADV_BOSSES.find(x => x.id === run.boss);
              AI = BOSS_AI[boss.id];
              b.sides[1].party = boss.units.map(U).filter(Boolean);
              st.bodyId = b.spawn(U(boss.body), 1, C.BASE_X[1] + 200).id;
              st.waveNext = b.time() + 20;
              ev(b, 1, C.BASE_X[1] + 200, 150);
              AI.init(b, st);
              for (const k in st.boss) if (/Next$/.test(k) && typeof st.boss[k] === 'number' && st.boss[k] < 1e8) st.boss[k] += b.time();
              st.boss.intro = false; st.boss.introAt = b.time() + 2.4;
            } else { st.dying = { t: b.time(), x: e.x, last: 0 }; ev(b, 0, e.x, 53); }
          }
        }
        if (src && src.side === 0 && e.side === 1 && hv('sharkha') && src.def.tags.includes('shark')) {
          const s = b.sides[0]; s.money = b.capAdd(0, s.money, 30); b.event({ k: 'gold', side: 0, x: e.x, amt: 30 });
        }
      },
      afterSummon(b, side, i, def) {
        if (side === 0 && def.id === 'utsuyu' && U('kirinzou') && b.roomFor(0, U('kirinzou'))) {
          const me = b.units.filter(v => v.side === 0 && v.def === def && v.st !== 'die').pop();
          const x = me ? Math.max(400, me.x - 120) : C.BASE_X[0] - 300;
          const k = b.spawn(U('kirinzou'), 0, x); k.summoned = true;
          ev(b, 0, x, 105 + Math.floor(Math.random() * 3));
        }
        if (side === 0 && st.rc) for (const k in st.rc) st.rc[k] = napaRoll();   // ナパかぶの目：だれかを 出すたび 全員 ひきなおし
        if (side === 0 && hv('copyki') && Math.random() < 0.3 && b.roomFor(0, def)) { const f = b.deploy(0, def); if (f[0]) ev(b, 0, f[0].x, 72); }
        if (side === 0 && AI && AI.onSummon) AI.onSummon(b, def, st);
        if (side === 0 && hv('hitotsume') && def.cost >= 1000) {
          const foes = b.units.filter(v => v.side === 1 && v.st !== 'die' && !v.air);
          if (foes.length) {
            const tg = foes.reduce((a, v) => (v.x > a.x ? v : a));
            b.pending.push({ at: b.tick + Math.round(0.6 * C.TPS), side: 0, x: tg.x, dmg: 300, rad: 90 });
            b.event({ k: 'missile', side: 0, x: Math.round(tg.x), amt: Math.round(0.6 * C.TPS) });
            ev(b, 0, C.BASE_X[0] - 40, 162);
          }
        }
        if (side === 0 && hv('shudan') && !st.allDone) {
          st.dep = st.dep || {}; st.dep[i] = 1;
          if (Object.keys(st.dep).length >= b.sides[0].party.length) { st.allDone = true; st.allT = 30; ev(b, 0, C.BASE_X[0] - 200, 160); }
        }
        if (side === 0 && i === 0 && hv('futago') && b.roomFor(0, def)) { const f = b.deploy(0, def); if (f[0]) b.event({ k: 'advmsg', side: 0, x: f[0].x, amt: 21 }); }
      },
      command(b, side, cmd) { if (cmd.a === 'turn' && side === 0) turnUnit(b, st, +cmd.id); },
      secondUlt(b, side) { return side === 0 && hv('nitou') && run.ult2 ? NV.CASTLE_INDEX[run.ult2] : null; },
      beforeEnd(b) {
        if (AI && AI.beforeEnd) AI.beforeEnd(b, st);
        // ボス げきは：大ばくはつの れんさ
      },
      // ボス戦の バカパンは ボス本体を ねらう
      snipeAt(b, u) { if (!boss || u.side !== 0) return null; const bd = bodyOf(b, st); return bd && bd.st !== 'die' ? bd.x : null; },
      baseDmgMul(b, enemy) {
        if (enemy === 1 && hv('nadare')) { const s = b.sides[0]; s.money = b.capAdd(0, s.money, 15); } return (enemy === 1 && boss ? 0 : enemy === 0 && hv('glass') ? 2 : 1); },
      // ボス戦の じかんぎれは ボスの かち（ボスを たおすまで おわらない）
      timeJudge(b) { return boss ? 1 : null; },
      // じかんぎれで 城の のこりが おなじ → 前線が 前に いる ほうの かち（おなじなら じぶんの かち）
      tieBreak(b) { return boss ? 1 : b.sides[1].front > b.sides[0].front + 1 ? 1 : 0; },
      snap(b) {
        const o = {};
        if (st.ms && st.ms.m !== 'base') {
          o.m = st.ms.m; o.g = st.ms.goal;
          if (st.ms.m === 'kills') o.c = st.kills;
          else if (st.ms.m === 'money') o.c = Math.floor(b.sides[0].money);
          else { const u = b.units.find(v => v.id === st.tgId && v.st !== 'die'); o.c = u ? Math.round(u.hp / st.tgMax * 100) : 0; o.tg = u ? u.id : null; }
        }
        if (st.night) o.n = 1;
        if (boss) {
          const bd = bodyOf(b, st);
          o.bh = st.dying ? 0 : Math.ceil(bodyFrac(b, st) * 1000) / 10; o.bn = bd ? bd.def.id : null;
          if (st.dying) { o.dy = 1; o.dx = Math.round(st.dying.x); }
        }
        return o;
      },
    };
  }
  // 戦略レリック（毎フレーム）
  function stratTick(b, st, hv, evv) {
    const s0 = b.sides[0], dt = 1 / C.TPS;
    st.n0 = 0; st.wall0 = false; st.cnt = {};
    for (const v of b.units) if (v.side === 0 && v.st !== 'die') { st.n0++; st.cnt[v.def.id] = (st.cnt[v.def.id] || 0) + 1; if (v.def.tags.includes('wall')) st.wall0 = true; }
    // ひっさつを つかった しゅんかん
    if (st.pu != null && s0.ultT < st.pu - b.ultCharge(0) * 0.8) {
      if (hv('renda')) s0.ultT = Math.max(s0.ultT, b.ultCharge(0) * 0.3);
      if (hv('yoin')) st.yoinT = 8;
    }
    st.pu = s0.ultT;
    if (st.yoinT > 0) st.yoinT -= dt;
    if (st.allT > 0) st.allT -= dt;
    if (st.noroT > 0) st.noroT -= dt;
    if (hv('noroshi') && !st.noroDone && s0.baseHp < s0.maxHp * 0.3) {
      st.noroDone = true; st.noroT = 15;
      for (const v of b.units) if (v.side === 0 && v.st !== 'die') v.hp = v.maxHp;
      ev(b, 0, C.BASE_X[0] - 300, 161);
    }
  }
  // バカ枠レリック（毎フレーム）
  function bakaTick(b, st, hv) {
    const s0 = b.sides[0], TPS = C.TPS || 30;
    if (hv('mamemaki') && b.tick > 0 && b.tick % Math.round(8 * TPS) === 0 && U('daizuhei')) {
      let n = 0;
      for (let k = 0; k < 2; k++) if (b.roomFor(0, U('daizuhei'))) { const u = b.spawn(U('daizuhei'), 0, C.BASE_X[0] - 20 - k * 16); u.summoned = true; n++; }
      if (n) ev(b, 0, C.BASE_X[0] - 60, 70);
    }
    if (hv('karakuri') && b.tick > 0 && b.tick % Math.round(10 * TPS) === 0) {
      const foes = b.units.filter(v => v.side === 1 && v.st !== 'die' && !v.air && !v.hide);
      if (foes.length) {
        const tg = foes.reduce((a, v) => (v.x > a.x ? v : a));
        b.pending.push({ at: b.tick + Math.round(0.6 * TPS), side: 0, x: tg.x, dmg: 180, rad: 90 });
        b.event({ k: 'missile', side: 0, x: Math.round(tg.x), amt: Math.round(0.6 * TPS) });
        ev(b, 0, C.BASE_X[0] - 40, 74);
      }
    }
    if (hv('chabudai') && !st.chabu && s0.baseHp < s0.maxHp * 0.5) {
      st.chabu = true;
      for (const v of b.units) {
        if (v.side !== 1 || v.st === 'die' || v.air) continue;
        b.damage(v, 300, null, false);
        if (v.st !== 'die' && !b.immune(v, 'knock')) b.knockback(v, v.def.tags.includes('big') ? 200 : 650);
      }
      ev(b, 0, C.BASE_X[0] - 300, 69);
    }
    if (st.boomQ && st.boomQ.length) {
      const now = st.boomQ.filter(q => q.at <= b.tick);
      if (now.length) {
        st.boomQ = st.boomQ.filter(q => q.at > b.tick);
        for (const q of now.slice(0, 12)) {
          for (const v of b.units) if (v.side === 1 && v.st !== 'die' && !v.air && Math.abs(v.x - q.x) <= 110) b.damage(v, 120, null, false);
          ev(b, 0, q.x, 68);
        }
      }
    }
  }
  const battleDeck = () => has('shousuu') ? run.deck.slice(0, 3) : run.deck.slice();
  const napaRoll = () => Math.round((0.1 + Math.random() * 1.5) * 20) / 20;
  const BOSS_BODY = ['usayorihhi', 'oldfritz', 'liebknesit', 'chunbolt', 'seimai_b', 'brom_b', 'utsu_b', 'ogiado_b', 'nesito_b', 'onisoius_b', 'bakapanus_b'];
  const PROPS = ['jagaimo', 'denkiunagi', 'kirinzou', 'choujou', 'kinenchu'];
  const ev = (b, side, x, amt) => b.event({ k: 'advmsg', side, x: Math.round(x), amt });
  const isBig = d => d.tags.includes('big') || d.cost >= 900;
  function turnable(b, u) {
    if (!u || u.st === 'die' || u.side !== 1 || BOSS_BODY.includes(u.def.id) || PROPS.includes(u.def.id) || u.id === b.advS.tgId) return false;
    if (u.def.tags.includes('big') && u.hp > u.maxHp / 2) return false;
    return true;
  }
  function turnUnit(b, st, id) {
    if (!has('hankotsu') || st.vetoed === 'hankotsu' || st.turnUsed) return;
    const u = b.units.find(v => v.id === id);
    if (!turnable(b, u)) return;
    u.side = 0; u.fmG = null; u.atkT = -1; u.st = 'walk'; u.hold = null;
    st.turnUsed = true;
    ev(b, 0, u.x, 20);
  }

  const frontX = b => { let fx = C.BASE_X[0] - 100; for (const v of b.units) if (v.side === 0 && v.st !== 'die' && !v.air && !v.hide) fx = Math.min(fx, v.x); return fx; };
  const bodyOf = (b, st) => b.units.find(v => v.id === st.bodyId && v.st !== 'die') || null;
  const bodyFrac = (b, st) => { const u = bodyOf(b, st); return u ? u.hp / u.maxHp : 0; };
  // ボス げきは：スローモーションで 大ばくはつの れんさ → のこりの 軍も くずれおちる → げきは！！
  function bossDying(b, st) {
    const D = st.dying, dt = b.time() - D.t;
    const s0 = b.sides[0]; s0.baseHp = Math.max(1, s0.baseHp);
    if (dt - D.last >= 0.45) { D.last = dt; ev(b, 0, D.x + (b.rand() - 0.5) * 160, 54); }
    // 敵を 1体ずつ たおしていく
    if (Math.floor(dt * 8) > (D.k || 0)) {
      D.k = Math.floor(dt * 8);
      const u = b.units.find(v => v.side === 1 && v.st !== 'die');
      if (u) { u.noBounty = true; b.kill(u, null); }
    }
    if (dt >= 2.0 && !b.over) {
      for (const u of b.units) if (u.side === 1 && u.st !== 'die') { u.noBounty = true; b.kill(u, null); }
      ev(b, 0, D.x, 50);
      b.finish(0, 'boss');
    }
  }
  // ボス本体の 圧：ゆっくり 前進して、ときどき 衝撃波で まわりを ふっとばして 前に 出る
  function bossPressure(b, st) {
    const t = b.time();
    if (st.waveNext == null) st.waveNext = 20;
    // ずしん ずしん（ボスの 足音）
    if (st.stepNext == null) st.stepNext = 2;
    if (t >= st.stepNext) { st.stepNext = t + 2.2; const bd = b.units.find(v => v.id === st.bodyId && v.st !== 'die'); if (bd && !st.dying) ev(b, 1, bd.x, 55); }
    if (t < st.waveNext) return;
    st.waveNext = t + A.BOSS_WAVE;
    const body = b.units.find(v => v.id === st.bodyId && v.st !== 'die');
    if (!body) return;
    let hit = 0;
    for (const u of b.units.slice()) {
      if (u.side !== 0 || u.st === 'die' || u.air) continue;
      if (u.x < body.x - 60 || u.x > body.x + 480) continue;
      b.damage(u, 45, null, true, C.KB_DIST * 2.4);
      hit++;
    }
    body.x = Math.min(C.BASE_X[0] - 250, body.x + 90);
    ev(b, 1, body.x, 51);
  }

  // ------------------------------------------------------------ ボスの うごき
  const BOSS_AI = {
    // ---- ウサヨリッヒ大王（フリードリヒ大王） ----
    usa: {
      init(b, st) { st.boss = { next: 14, potNext: 20, pots: [], groups: [], concertDone: false, miracle: false, intro: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), s1 = b.sides[1];
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 10); }
        // 斜行戦術
        if (t >= B.next) {
          B.next = t + (B.miracle ? 26 : 32);
          const g = { us: [], broken: false };
          for (let k = 0; k < 5 && b.aliveCount(1) < C.UNIT_CAP; k++) {
            const u = b.spawn(U('usahei'), 1, C.BASE_X[1] + 30 + k * 18);
            u.fmG = g; g.us.push(u);
          }
          if (g.us.length) { B.groups.push(g); ev(b, 1, C.BASE_X[1] + 160, 11); }
        }
        for (const g of B.groups) {
          if (g.broken) continue;
          let alive = null;
          for (const u of g.us) { if (u.st === 'die') continue; alive = alive || u; if (u.st === 'kb' || u.stopT > 0) { g.broken = true; alive = u; break; } }
          if (!alive) g.broken = true;
          else if (g.broken) ev(b, 1, alive.x, 12);
          if (g.broken) for (const u of g.us) u.fmG = null;
        }
        B.groups = B.groups.filter(g => !g.broken);
        // じゃがいも星人令：じぶんの 前線の すぐ 前に 植える
        if (t >= B.potNext) {
          B.potNext = t + 30;
          let mx = 0, fx = 1900;
          for (const v of b.units) if (v.side === 0 && v.st !== 'die' && !v.air) fx = Math.min(fx, v.x);
          for (let k = 0; k < 3; k++) {
            const x = Math.max(600, Math.min(2250, fx - 60 - k * 110 - b.rand() * 60));
            const u = b.spawn(U('jagaimo'), 1, x);
            B.pots.push({ id: u.id, t });
            mx += x / 3;
          }
          ev(b, 1, mx, 13);
        }
        for (const p of B.pots) {
          if (p.done) continue;
          const u = b.units.find(v => v.id === p.id);
          if (!u || u.st === 'die') { p.done = true; continue; }
          if (t - p.t >= 20) {
            p.done = true;
            b.units.splice(b.units.indexOf(u), 1);
            b.spawn(U('jagaseijin'), 1, u.x);
            ev(b, 1, u.x, 14);
          }
        }
        B.pots = B.pots.filter(p => !p.done);
        // フルートの演奏会（城の体力 50%）
        if (!B.concertDone && !B.miracle && bodyFrac(b, st) <= 0.5) {
          B.concertDone = true; st.concertT = 8;
          s1.fx.rate = 2; s1.fx.rateT = 8;
          const body = bodyOf(b, st); if (body) { body.vulnT = 8; body.vulnM = 2; }
          ev(b, 1, body ? body.x : C.BASE_X[1] + 200, 15);
        }
        if (st.concertT > 0) { st.concertT -= 1 / C.TPS; if (st.concertT <= 0) ev(b, 1, C.BASE_X[1] + 200, 17); }
      },
      // デンプンブルクの奇跡：大王が たおれても 1度だけ 老フリッツに なって よみがえる
      onBodyDown(b, st, e) {
        const B = st.boss;
        if (B.miracle || !e || e.def.id !== 'usayorihhi') return false;
        B.miracle = true; st.concertT = 0;
        st.bodyId = b.spawn(U('oldfritz'), 1, e.x).id;
        B.next = b.time() + 6;
        ev(b, 1, e.x, 16);
        return true;
      },
    },
    // ---- リープクネシト（カール・リープクネヒト） ----
    lieb: {
      init(b, st) { st.boss = { strikeNext: 20, strikeT: 0, upNext: 10, decl: false, declT: 0, rage: false, intro: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), s1 = b.sides[1], dt = 1 / C.TPS;
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 30); }
        if (st.vetoed && !B.veto && t >= 3) { B.veto = true; ev(b, 1, C.BASE_X[1] + 200, 31); }
        // ゼネスト：20秒ごとに 自分の 大豆が 5秒 とまる
        if (t >= B.strikeNext) { B.strikeNext = t + (B.rage ? 12 : 25); B.strikeT = 4; ev(b, 0, C.BASE_X[0] - 200, 32); }
        if (B.strikeT > 0) B.strikeT -= dt;
        // コワシタクス団の蜂起
        if (t >= B.upNext) {
          B.upNext = t + (B.rage ? 11 : 22);
          for (let k = 0; k < 5 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('kowahei'), 1, C.BASE_X[1] + 20 + k * 22);
          ev(b, 1, C.BASE_X[1] + 160, 33);
        }
        // 共和国宣言（体力 50%）：10秒間 小型キャラが 手を止める
        if (!B.decl && bodyFrac(b, st) <= 0.5) { B.decl = true; B.declT = 10; ev(b, 1, C.BASE_X[1] + 200, 34); }
        if (B.declT > 0) {
          B.declT -= dt;
          for (const u of b.units) if (u.side === 0 && u.st !== 'die' && !isBig(u.def._base || u.def)) u.stopT = Math.max(u.stopT, Math.min(0.5, B.declT));
        }
        // にもかかわらず！（体力 25%）
        if (!B.rage && bodyFrac(b, st) <= 0.25) {
          B.rage = true;
          B.strikeNext = Math.min(B.strikeNext, t + 10); B.upNext = Math.min(B.upNext, t + 4);
          ev(b, 1, C.BASE_X[1] + 200, 35);
        }
      },
      incMul(b, side, st) { return side === 0 && st.boss.strikeT > 0 ? 0 : 1; },
    },
    // ---- チュンボルト（アレクサンダー・フォン・フンボルト） ----
    chun: {
      init(b, st) {
        st.boss = { measNext: 30, spec: null, specNext: 0, alt: false, flowNext: 40, cosmos: false, counts: {}, intro: false };
        b.spawn(U('denkiunagi'), 1, 1350);
      },
      tick(b, st) {
        const B = st.boss, t = b.time(), s1 = b.sides[1];
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 40); }
        // 万物測定：いちばん 出した キャラを 標本に して、ボスも 出してくる
        if (t >= B.measNext) {
          B.measNext = t + 40;
          let best = null;
          for (const id in B.counts) if (!best || B.counts[id] > B.counts[best]) best = id;
          if (best && B.counts[best] >= 2) { B.spec = best; B.specNext = t + 3; ev(b, 1, C.BASE_X[1] + 200, 41); }
        }
        if (B.spec && t >= B.specNext) {
          B.specNext = t + 14;
          const d = U(B.spec);
          if (d && b.aliveCount(1) < C.UNIT_CAP) { const u = b.spawn(d, 1, C.BASE_X[1] + 60); u.summoned = true; }
        }
        // チュンボラソ登頂：60秒から 小型の 足 -30%
        if (!B.alt && t >= 60) { B.alt = true; ev(b, 0, 1350, 42); }
        // チュンボルト海流：前線を まとめて 押しもどして ペンギン隊
        if (t >= B.flowNext) {
          B.flowNext = t + (B.cosmos ? 25 : 35);
          for (const u of b.units.slice()) if (u.side === 0 && u.st !== 'die' && !u.air) b.damage(u, 40, null, true, C.KB_DIST * 2);
          for (let k = 0; k < 4 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('pengin'), 1, C.BASE_X[1] + 30 + k * 24);
          ev(b, 1, 1350, 43);
        }
        // オニソコスモス（体力 30%）
        if (!B.cosmos && bodyFrac(b, st) <= 0.3) { B.cosmos = true; st.night = true; B.flowNext = Math.min(B.flowNext, t + 8); ev(b, 1, C.BASE_X[1] + 200, 44); }
      },
      onSummon(b, def, st) { const id = def.evoFrom || def.id; st.boss.counts[id] = (st.boss.counts[id] || 0) + 1; },
      spdMul(b, u, st) { return u.side === 0 && st.boss.alt && !isBig(u.def._base || u.def) ? 0.7 : 1; },
      atkMul(b, u, st) {
        if (u.side !== 1 || !st.boss.cosmos) return 1;
        // 星座：近くの 味方の 数だけ 強くなる（さいだい +60%）
        let n = 0;
        for (const v of b.units) if (v !== u && v.side === 1 && v.st !== 'die' && Math.abs(v.x - u.x) < 260) { n++; if (n >= 4) break; }
        return 1 + 0.15 * n;
      },
    },
    // ================= ステージ2：アワニ湾 =================
    // ---- ほんだせいまい（巨大アオラジの 亡霊） ----
    seimai: {
      init(b, st) { st.boss = { intro: false, galeNext: 16, c70: false, c40: false, rage: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time();
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 80); }
        // ホフホフの 暴風：みんな ふっとばして 4秒 足 半分
        if (t >= B.galeNext) {
          B.galeNext = t + (B.rage ? 12 : 18);
          for (const u of b.units.slice()) if (u.side === 0 && u.st !== 'die' && !u.air) b.damage(u, 30, null, true, C.KB_DIST * 2.2);
          const s0 = b.sides[0]; s0.fx.spdDown = 0.5; s0.fx.spdDownT = 4;
          ev(b, 0, 1350, 81);
        }
        const f = bodyFrac(b, st);
        const call = () => {
          if (b.aliveCount(1) < C.UNIT_CAP) b.spawn(U('seirai'), 1, C.BASE_X[1] + 60);
          for (let k = 0; k < 3 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('aoraji'), 1, C.BASE_X[1] + 20 + k * 20);
          ev(b, 1, C.BASE_X[1] + 200, 82);
        };
        if (!B.c70 && f <= 0.7) { B.c70 = true; call(); }
        if (!B.c40 && f <= 0.4) { B.c40 = true; call(); }
        if (!B.rage && f <= 0.35) { B.rage = true; const bd = bodyOf(b, st); ev(b, 1, bd ? bd.x : C.BASE_X[1] + 200, 83); }
      },
      atkMul(b, u, st) { return u.id === st.bodyId && st.boss.rage ? 1.5 : 1; },
      spdMul(b, u, st) { return u.id === st.bodyId && st.boss.rage ? 3 : 1; },
    },
    // ---- ブロムウェル（クロムウェル） ----
    brom: {
      init(b, st) { st.boss = { intro: false, armyNext: 10, execNext: 25, lord: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), s1 = b.sides[1];
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 90); }
        // ニューモデル軍：ブロコリー 6体（ならぶほど 強い）
        if (t >= B.armyNext) {
          B.armyNext = t + (B.lord ? 16 : 22);
          for (let k = 0; k < 6 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('broccoli'), 1, C.BASE_X[1] + 20 + k * 14);
          ev(b, 1, C.BASE_X[1] + 160, 91);
        }
        // 王政廃止：いちばん 高い キャラを 処刑
        if (t >= B.execNext) {
          B.execNext = t + 30;
          let best = null;
          for (const v of b.units) if (v.side === 0 && v.st !== 'die' && (!best || v.def.cost > best.def.cost)) best = v;
          if (best) { const x = best.x; best.noBounty = true; b.kill(best, null); ev(b, 0, x, 92); }
        }
        // 護国卿（体力 50%）
        if (!B.lord && bodyFrac(b, st) <= 0.5) { B.lord = true; s1.fx.guard = 0.3; s1.fx.guardT = 9999; ev(b, 1, C.BASE_X[1] + 200, 93); }
      },
      incMul(b, side, st) { return side === 1 && st.boss.lord ? 2 : 1; },
    },
    // ---- うつゅー人 ----
    utsu: {
      init(b, st) { st.boss = { intro: false, okuNext: 18, okuEnd: 0, kirinNext: 12, abNext: 1e9, half: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), s0 = b.sides[0];
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 100); }
        // 1億円 あげる：さいふ いっぱい → 6秒後に 0
        if (t >= B.okuNext) { B.okuNext = t + 30; s0.money = b.cap(0); B.okuEnd = t + 6; ev(b, 0, 1350, 101); }
        if (B.okuEnd && t >= B.okuEnd) { B.okuEnd = 0; s0.money = 0; ev(b, 0, C.BASE_X[0] - 200, 102); }
        // キリンの像：前線の 前に 2体
        if (t >= B.kirinNext) {
          B.kirinNext = t + 25;
          const fx = frontX(b);
          for (let k = 0; k < 2 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('kirinzou'), 1, Math.max(500, Math.min(2300, fx - 160 - k * 130)));
          ev(b, 1, fx - 200, 103);
        }
        // アブダクション（体力 50%から）：いちばん 高い キャラが さらわれる
        if (!B.half && bodyFrac(b, st) <= 0.5) { B.half = true; B.abNext = t + 2; }
        if (t >= B.abNext) {
          B.abNext = t + 18;
          let best = null;
          for (const v of b.units) if (v.side === 0 && v.st !== 'die' && (!best || v.def.cost > best.def.cost)) best = v;
          if (best) { const x = best.x; b.units.splice(b.units.indexOf(best), 1); ev(b, 0, x, 104); }
        }
      },
    },
    // ================= ステージ3：オニソ遺跡の 4賢帝 =================
    // ---- オギアドゥルガン帝（ハドリアヌス） ----
    ogiado: {
      init(b, st) { st.boss = { intro: false, wallNext: 10, tourNext: 18, pan: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time();
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 110); }
        // 長城：前線の すぐ 前に かべ
        if (t >= B.wallNext) {
          B.wallNext = t + 22;
          const x = Math.max(600, Math.min(2300, frontX(b) - 90));
          if (b.aliveCount(1) < C.UNIT_CAP) b.spawn(U('choujou'), 1, x);
          ev(b, 1, x, 111);
        }
        // 巡幸：皇帝が 前線へ とんで まわりを ふっとばす
        if (t >= B.tourNext) {
          B.tourNext = t + 18;
          const body = bodyOf(b, st);
          if (body) {
            body.x = Math.min(C.BASE_X[0] - 320, Math.max(body.x, frontX(b) - 60));
            for (const u of b.units.slice()) if (u.side === 0 && u.st !== 'die' && !u.air && Math.abs(u.x - body.x) < 320) b.damage(u, 140, null, true, C.KB_DIST * 2);
            ev(b, 1, body.x, 112);
          }
        }
        // パンテオン再建（体力 50%）
        if (!B.pan && bodyFrac(b, st) <= 0.5) {
          B.pan = true;
          const body = bodyOf(b, st);
          if (body) body.hp = Math.min(body.maxHp, body.hp + body.maxHp * 0.25);
          for (const v of b.units) if (v.side === 1 && v.st !== 'die' && v.id !== st.bodyId) v.hp = v.maxHp;
          ev(b, 1, body ? body.x : C.BASE_X[1] + 200, 113);
        }
      },
    },
    // ---- ネシトチュニス帝（アントニヌス・ピウス） ----
    nesito: {
      init(b, st) { st.boss = { intro: false, prayNext: 18, paxNext: 26, reign: false }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), s0 = b.sides[0];
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 120); }
        // ピウスの 祈り：軍を 全回復・皇帝 8% 回復
        if (t >= B.prayNext) {
          B.prayNext = t + 20;
          for (const v of b.units) if (v.side === 1 && v.st !== 'die') v.hp = v.id === st.bodyId ? Math.min(v.maxHp, v.hp + v.maxHp * 0.08) : v.maxHp;
          ev(b, 1, C.BASE_X[1] + 200, 121);
        }
        // パクス・ロマーナ：6秒 召喚できない
        if (t >= B.paxNext) { B.paxNext = t + 30; s0.fx.lockT = Math.max(s0.fx.lockT, 6); ev(b, 0, 1350, 122); }
        if (!B.reign && t >= 40) { B.reign = true; ev(b, 1, C.BASE_X[1] + 200, 123); }
      },
      // 長い 治世：10秒ごとに 軍の 攻撃 +2%（さいだい +60%）
      atkMul(b, u, st) { return u.side === 1 ? 1 + Math.min(0.6, Math.floor(b.time() / 10) * 0.02) : 1; },
    },
    // ---- オニソイウス帝（マルクス・アウレリウス） ----
    onisoius: {
      init(b, st) { st.boss = { intro: false, medNext: 22, medEnd: 0, plNext: 16, plEnd: 0, war: false, warNext: 0 }; },
      tick(b, st) {
        const B = st.boss, t = b.time(), dt = 1 / C.TPS;
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 130); }
        const body = bodyOf(b, st);
        // 自省録：5秒 ダメージ むこう
        if (t >= B.medNext && body) { B.medNext = t + 24; body.vulnT = 5; body.vulnM = 0; body.hp = Math.min(body.maxHp, body.hp + body.maxHp * 0.03); ev(b, 1, body.x, 131); }
        // 疫病：6秒 味方が じわじわ へる（1秒に 4%）
        if (t >= B.plNext) { B.plNext = t + 20; B.plEnd = t + 6; ev(b, 0, 1350, 132); }
        if (B.plEnd > t) for (const u of b.units.slice()) {
          if (u.side !== 0 || u.st === 'die') continue;
          u.hp -= u.maxHp * 0.04 * dt;
          if (u.hp <= 0) { u.hp = 0; b.kill(u, null); }
        }
        // マルコマンニ戦争（体力 50%）：15秒ごとに 鬼の 群れ
        if (!B.war && bodyFrac(b, st) <= 0.5) { B.war = true; B.warNext = t; ev(b, 1, C.BASE_X[1] + 200, 133); }
        if (B.war && t >= B.warNext) {
          B.warNext = t + 15;
          for (let k = 0; k < 4 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('onidaizuhei'), 1, C.BASE_X[1] + 20 + k * 18);
          for (let k = 0; k < 2 && b.aliveCount(1) < C.UNIT_CAP; k++) b.spawn(U('ohnooni'), 1, C.BASE_X[1] + 30 + k * 30);
        }
      },
    },
    // ---- バカパニヌス帝（トラヤヌス） ----
    bakapanus: {
      init(b, st) { st.boss = { intro: false, rockNext: 8, expNext: 26, expEnd: 0, col: false, colId: null }; },
      tick(b, st) {
        const B = st.boss, t = b.time();
        if (!B.intro && t >= (B.introAt || 0.6)) { B.intro = true; ev(b, 1, C.BASE_X[1] + 200, 140); }
        // 大岩の 雨：3発
        if (t >= B.rockNext) {
          B.rockNext = t + 11;
          const mine = b.units.filter(v => v.side === 0 && v.st !== 'die' && !v.air);
          for (let k = 0; k < 3; k++) {
            const x = mine.length ? mine[Math.floor(b.rand() * mine.length)].x : frontX(b) - k * 80;
            const at = Math.round((0.8 + k * 0.25) * C.TPS);
            b.pending.push({ at: b.tick + at, side: 1, x, dmg: 260, rad: 100 });
            b.event({ k: 'missile', side: 1, x: Math.round(x), amt: at });
          }
          ev(b, 1, frontX(b), 141);
        }
        // 最大版図：8秒 軍の 足 1.6倍
        if (t >= B.expNext) { B.expNext = t + 30; B.expEnd = t + 8; ev(b, 1, C.BASE_X[1] + 200, 142); }
        // 記念柱（体力 50%）
        if (!B.col && bodyFrac(b, st) <= 0.5) { B.col = true; B.colId = b.spawn(U('kinenchu'), 1, C.BASE_X[1] + 320).id; ev(b, 1, C.BASE_X[1] + 320, 143); }
      },
      spdMul(b, u, st) { return u.side === 1 && st.boss.expEnd > b.time() ? 1.6 : 1; },
      atkMul(b, u, st) { const c = st.boss.colId; return u.side === 1 && c && b.units.some(v => v.id === c && v.st !== 'die') ? 1.5 : 1; },
    },
  };

  // 戦闘中：敵キャラの せつめいに「寝返らせる」ボタン
  function infoExtra(box, u, B) {
    if (!has('hankotsu') || !B.battle || !B.battle.advS || B.battle.advS.turnUsed || B.over) return;
    const real = B.battle.units.find(v => v.id === u[0]);
    if (!real || real.side !== 1) return;
    const ok = turnable(B.battle, real);
    const b = el('button', 'btn win', ok ? 'はんこつの旗：寝返らせる' : '寝返らせられない（大型は 体力半分いか）');
    b.disabled = !ok;
    b.style.marginTop = '.3em';
    b.onclick = () => { S.play('tap'); UI.sendCmd({ a: 'turn', id: u[0] }); };
    box.appendChild(b);
  }

  function onBattleEnd(over, B) {
    if (!run || run.phase !== 'battle') { UI.show('title'); return; }
    const win = over.winner === 0;
    const s0 = over.sides[0];
    run.hp = Math.max(0, s0.baseHp);
    run.log = run.log || [];
    run.log.push({ st: run.stage || 0, b: run.isBoss ? 1 : 0, fi: run.isBoss ? A.FLOORS : run.floor, f: floorName(run.isBoss ? A.FLOORS : run.floor), m: run.isBoss ? bossDef().name : A.missionText(run.door.m || 'base', run.door.goal), t: over.time, w: win ? 1 : 0, hp: Math.round(s0.baseHp / s0.maxHp * 100) });
    if (!win && over.reason === 'time' && run.hp > 0 && (!run.isBoss || run.hp - A.JUDGE_DMG > 0)) {
      // 判定負け：おわりに しない。合目では ごほうびなしで すすむだけ（頂上決戦は 城に ダメージで やりなおし）
      run.lastPenalty = run.isBoss ? A.JUDGE_DMG : 0;
      run.hp -= run.lastPenalty;
      run.phase = 'penalty';
      save(); showAdv(); return;
    }
    if (!win && has('fushicho') && !run.fushiUsed) {
      // 不死鳥の 羽：1回だけ 半分で ふっかつ（ごほうびなし）
      run.fushiUsed = true; run.hp = Math.round(run.maxHp / 2); run.lastPenalty = 0; run.lastFushi = true;
      run.phase = 'penalty';
      save(); showAdv(); return;
    }
    if (!win) {
      if (over.reason === 'time') run.hp = 0;
      run.phase = 'over';
      run.end = { floor: run.floor, boss: !!run.isBoss, foe: B ? B.names[1] : '' };
      finishRun(false); showAdv(); return;
    }
    run.wins++;
    run.lastBeans = Math.min(A.SAVE_CAP[run.stage || 0] || 600, Math.round(Math.max(0, Math.floor(s0.money || 0)) * A.SAVE_RATE)) * (has('yokubari') ? 2 : 1) + (has('tatsujin') && !run.isBoss && run.door && run.door.m && run.door.m !== 'base' ? 300 : 0);
    run.beans = (run.beans || 0) + run.lastBeans;
    const heal = has('yokubari') ? 0 : run.maxHp * A.WIN_HEAL + (has('chokkin') ? (s0.money || 0) * 0.1 : 0);
    run.lastHeal = Math.round(Math.min(heal, run.maxHp - run.hp));
    run.hp = Math.min(run.maxHp, run.hp + heal);
    if (run.isBoss) {
      run.beaten = (run.beaten || []).concat(run.boss);
      if ((run.stage || 0) < A.STAGES.length - 1) {
        run.phase = 'bossreward';
        run.offer = { step: 'brelic', relics: bossRelicChoices(3), evs: castleChoices(1).evs };
        save(); showAdv(); return;
      }
      run.phase = 'clear'; run.end = { time: Math.round((Date.now() - run.t0) / 1000) };
      finishRun(true); showAdv(); return;
    }
    run.offer = makeOffer(run.door);
    run.floor++;
    run.phase = 'reward';
    save(); showAdv();
  }
  function recordBest(clear) {
    const b = UI.store.get(BEST, { clears: 0, runs: 0 });
    b.runs++; if (clear) b.clears++;
    UI.store.set(BEST, b);
  }

  // ---- ごほうび ----
  function charChoices(n, rareOne, lean) {
    const own = new Set(run.deck.map(baseId));
    const tagN = {};
    for (const id of run.deck) for (const t of (U(id).tags || [])) if (['raji', 'shark', 'broco'].includes(t)) tagN[t] = (tagN[t] || 0) + 1;
    let cand = A.POOL.filter(id => !own.has(id) && U(id));
    const w = id => {
      let v = A.RARE.includes(id) ? 0.35 : 1;
      if (lean && U(id).arch === lean) v *= 3;
      for (const t of U(id).tags) if (tagN[t] >= 2) v *= 2.5;
      return v;
    };
    const out = [];
    while (out.length < n && cand.length) { const x = pickW(cand, w); out.push(x); cand = cand.filter(y => y !== x); }
    if (rareOne && !out.some(id => A.RARE.includes(id))) {
      const rs = A.RARE.filter(id => !own.has(id) && !out.includes(id));
      if (rs.length && out.length) out[out.length - 1] = rs[Math.floor(rnd() * rs.length)];
    }
    return out;
  }
  function relicChoices(n, rule, kind) {
    const free = NV.ADV_RELICS.filter(r => !run.relics.includes(r.id) && !r.boss && (STG().weird || r.kind !== 'トリッキー'));
    let cand = free.filter(r => !!r.rule === !!rule);
    const out = [];
    const w = r => (kind && r.kind === kind ? 3 : 1) * (r.kind === '戦略' ? 1.5 : 1);
    while (out.length < n && cand.length) { const x = pickW(cand, w); out.push(x.id); cand = cand.filter(y => y !== x); }
    if (out.length < n) for (const r of shuffle(free.filter(r => !out.includes(r.id)))) { if (out.length >= n) break; out.push(r.id); }
    return out;
  }
  const BASE_CASTLES = () => NV.CASTLES.filter(c => !c.id.startsWith('adv_') && (STG().weird || !c.id.startsWith('hj_')));
  function makeOffer(door) {
    const ln = door.lean || {};
    const o = { step: 'door', chars: [], dr: null };
    const n = 2 + (door.bonus || 0);
    switch (door.color) {
      case 'gold': o.dr = { type: 'gold', chars: charChoices(3 + (door.bonus || 0) + (has('saikoro') ? 1 : 0), (run.stage || 0) >= 1 || !!door.bonus, ln.a) }; break;
      case 'purple': o.dr = { type: 'relic', relics: relicChoices(n, door.elite, ln.r) }; break;
      case 'blue': o.dr = Object.assign({ type: 'castle' }, castleChoices(door.bonus || 0)); break;
      case 'orange': o.dr = { type: 'evo' }; break;
      default: o.dr = { type: 'heal' };
    }
    return o;
  }
  // 次の 段階へ
  function nextStep() {
    const o = run.offer;
    if (o.step === 'char' || (o.step === 'replace' && o.back !== 'door')) { o.step = 'door'; o.pick = null; }
    else finishReward();
    save(); render();
  }
  // 城の 扉：ひっさつ技 と とうし先 を まぜた 選択肢（同じ とうし先を えらぶと きそLv+1）
  function castleChoices(bonus) {
    const ults = shuffle(BASE_CASTLES().filter(c => c.id !== run.ult && c.id !== run.ult2).map(c => c.id)).slice(0, 1);
    const owned = run.ev.filter(k => (run.kiso[k] || 0) < A.KISO_MAX), fresh = shuffle(A.EV_KEYS.filter(k => !run.ev.includes(k)));
    const evs = [];
    if (owned.length) evs.push(owned[Math.floor(rnd() * owned.length)]);
    for (const k of owned.filter(k => !evs.includes(k))) { if (evs.length >= 2 + bonus) break; evs.push(k); }
    for (const k of fresh) { if (evs.length >= 3 + bonus) break; evs.push(k); }
    return { ults, evs };
  }
  // 合目を ひとつ のぼったら：山の 地図で すすむ アニメ → ひとやすみ／扉／頂上
  function finishReward() {
    run.offer = null; run.shop = null;
    run.rests = run.rests || {};
    let next = run.floor >= A.FLOORS ? 'boss' : 'door';
    if (A.REST_AT.includes(run.floor) && !run.rests[run.floor] && run.floor < A.FLOORS) { run.rests[run.floor] = 1; next = 'rest'; }
    run.phase = 'map'; run.map = { from: run.floor - 1, to: run.floor, next };
  }
  function leaveMap() {
    const next = run.map ? run.map.next : 'door';
    run.map = null;
    if (next === 'intro') run.phase = 'intro';
    else if (next === 'rest') {
      run.restHeal = Math.round(Math.min(run.maxHp - run.hp, run.maxHp * A.REST_HEAL));
      run.hp += run.restHeal;
      // ひとやすみ：ショップ か ふしぎな できごと（同じ できごとは 1ランに 1回）
      const left = REST_EVENTS.filter(e => !(run.evSeen || []).includes(e.id) && (e.id !== 'iseki' || STG().weird));
      if (left.length && rnd() < 0.5) { const e = left[Math.floor(rnd() * left.length)]; (run.evSeen = run.evSeen || []).push(e.id); run.phase = 'event'; run.evt = { id: e.id, res: null }; }
      else { run.phase = 'shop'; run.shopRest = true; run.shop = genShop(newLean()); }
    } else nextFloor();
    save(); render();
  }
  // ---- ひとやすみの できごと ----
  const randomRelic = (filter) => { const c = NV.ADV_RELICS.filter(r => !run.relics.includes(r.id) && filter(r)); return c.length ? c[Math.floor(rnd() * c.length)].id : null; };
  const gainRelic = id => { run.relics.push(id); if (id === 'omochi') { run.maxHp += 1500; run.hp += 1500; } return NV.ADV_RELIC[id].name; };
  function giveChar(id, done) {
    if (run.deck.length < deckMax()) { run.deck.push(id); done(); return; }
    UI.overlay(U(id).name + ' と 入れかえる キャラ', ['デッキが いっぱい。だれと 入れかえる？'], run.deck.map((d, i) => [U(d).name, () => { UI.closeOverlay(); run.deck[i] = id; done(); }]).concat([['いらない', () => { UI.closeOverlay(); done(true); }]]));
  }
  const REST_EVENTS = [
    { id: 'gyoushou', name: 'あやしい 行商人', col: '#f8b800',
      text: '「へっへっへ… いい キャラ ありまっせ。お代は… おたくの 城の 体力で けっこう」',
      opts: [
        { label: '城の 体力 1500 と ひきかえ', ok: () => run.hp > 1500, go: f => { const c = shuffle(A.RARE.filter(id => U(id) && !run.deck.includes(id)))[0]; run.hp -= 1500; giveChar(c, no => f(no ? '…けっきょく いらなかった（体力は とられた）' : U(c).name + ' を 手に入れた！ 城 -1500', c)); } },
        { label: 'ことわる', go: f => f('「ちぇっ」行商人は 霧の なかへ きえた') } ] },
    { id: 'tobaku', name: '鬼の サイコロ賭場', col: '#d82800',
      text: '鬼たちが サイコロを ふっている。「ちょきん ぜんぶ 賭けて いきな！ 半か丁か！」',
      opts: [
        { label: 'ちょきん ぜんぶ 賭ける', ok: () => (run.beans || 0) > 0, go: f => { const b0 = run.beans; if (rnd() < 0.5) { run.beans = b0 * 3; f('大当たり！ ちょきん ' + b0 + ' → ' + run.beans + '！！'); } else { run.beans = 0; f('すってんてん… ちょきんが 0に なった'); } } },
        { label: '見てるだけ', go: f => f('鬼が つまらなそうに こっちを 見た') } ] },
    { id: 'onsen', name: 'チュンヤス温泉', col: '#3cbcfc',
      text: '湯けむりの むこうに 秘湯が ある。チュンヤス帝国の 皇帝も つかったらしい。',
      opts: [
        { label: 'ゆっくり つかる', go: f => { const h = Math.round(run.maxHp - run.hp); run.hp = run.maxHp; f('城が 全回復した！（+' + h + '）'); } },
        { label: '源泉を くんで かえる', go: f => { run.maxHp += 1500; f('城の 最大体力 +1500！'); } } ] },
    { id: 'iseki', name: 'チュンヤス帝国の 遺跡', col: '#ac7c00',
      text: '岩かべに 古い 文字。「ここに 帝国の バカげた 宝を ねむらせる」',
      opts: [
        { label: '掘りおこす（城 -1000）', ok: () => run.hp > 1000 && !!randomRelic(r => !!r.baka), go: f => { run.hp -= 1000; const id = randomRelic(r => !!r.baka); f(gainRelic(id) + ' を 掘りあてた！'); } },
        { label: 'おがむ', go: f => { const h = Math.round(Math.min(run.maxHp - run.hp, run.maxHp * 0.3)); run.hp += h; f('なんだか 力が わいてきた。城 +' + h); } } ] },
    { id: 'hokora', name: '呪いの ほこら', col: '#6844fc',
      text: '「ちからが ほしいか…？」ほこらの 奥から 声が する。',
      opts: [
        { label: 'ほしい！（最大体力 -2000）', ok: () => run.maxHp > 3500 && !!randomRelic(r => r.rule && r.id !== 'nitou'), go: f => { run.maxHp -= 2000; run.hp = Math.min(run.hp, run.maxHp); const id = randomRelic(r => r.rule && r.id !== 'nitou'); f('ルールやぶり！ ' + gainRelic(id) + ' を 手に入れた。城の 最大体力 -2000'); } },
        { label: 'にげる', go: f => f('ふりかえると ほこらは なかった…') } ] },
    { id: 'tamago', name: 'なぞの たまご', col: '#f8b8f8',
      text: '道の まんなかに 大きな たまごが ころがっている。ほんのり あたたかい。',
      opts: [
        { label: 'あたためる', go: f => { const c = shuffle(A.POOL.filter(id => U(id) && !run.deck.includes(id)))[0]; giveChar(c, no => f(no ? 'うまれた ' + U(c).name + ' は どこかへ 行った' : U(c).name + ' が うまれた！ なかまに なった！', c)); } },
        { label: 'たべる', go: f => { const h = Math.round(Math.min(run.maxHp - run.hp, 1000)); run.hp += h; f('おいしかった。城 +' + h); } } ] },
  ];
  function renderEvent(body) {
    if (!run.evt) { nextFloor(); render(); return; }
    const e = REST_EVENTS.find(x => x.id === run.evt.id) || REST_EVENTS[0];
    const p = el('div', 'win aevt');
    p.style.borderColor = e.col;
    p.appendChild(el('div', 'lbl', 'ひとやすみ … ふしぎな できごと'));
    const h = el('h2', 'ah', e.name); h.style.color = e.col; p.appendChild(h);
    if (run.restHeal) p.appendChild(el('p', 'note', '休んで 城が ' + run.restHeal + ' 回復'));
    p.appendChild(el('p', 'etx', e.text));
    if (run.evt.res) {
      if (run.evt.cid && U(run.evt.cid)) { const ic = el('div', 'eicon'); ic.appendChild(NV.portrait(U(run.evt.cid), 56)); p.appendChild(ic); }
      p.appendChild(el('p', 'eres', run.evt.res));
      p.appendChild(btn('つぎへ すすむ', () => { run.evt = null; nextFloor(); save(); render(); }, 'btn win go ready'));
    } else {
      const row = el('div', 'eopts');
      for (const o of e.opts) {
        const can = !o.ok || o.ok();
        const b = btn(o.label, () => o.go((res, cid) => { run.evt.res = res; run.evt.cid = cid || null; save(); render(); }), 'btn win' + (can ? '' : ' dim'));
        if (!can) { b.disabled = true; }
        row.appendChild(b);
      }
      p.appendChild(row);
    }
    body.appendChild(p);
  }
  // 判定負けの 画面
  function renderPenalty(body) {
    const p = el('div', 'win aend');
    p.appendChild(el('div', 'big lose', run.lastFushi ? '不死鳥の 羽で ふっかつ！' : '判定負け…'));
    if (run.lastFushi) p.appendChild(el('p', null, '城が 0に なったが、半分で よみがえった（のこり ' + Math.round(run.hp) + '/' + run.maxHp + '）'));
    if (run.lastPenalty) p.appendChild(el('p', null, '城に ' + run.lastPenalty + ' ダメージ（のこり ' + Math.round(run.hp) + '/' + run.maxHp + '）'));
    p.appendChild(el('p', 'note', run.isBoss ? 'もういちど ' + STG().bossTitle + 'に いどむ。ごほうびは なし。' : 'つぎへ すすむ。ごほうびは なし。'));
    p.appendChild(btn('つぎへ', () => {
      run.lastFushi = false;
      if (run.isBoss) { run.phase = 'boss'; save(); render(); return; }
      run.floor++; finishReward(); save(); render();
    }, 'btn win go ready'));
    body.appendChild(p);
  }
  function nextFloor() {
    run.shop = null;
    if (run.floor >= A.FLOORS) { run.phase = 'boss'; run.doors = null; }
    else { run.phase = 'door'; run.doors = genDoors(); }
  }
  // キャラを デッキに 入れる（いっぱいなら 入れかえ）
  function addChar(id, back) {
    if (run.deck.length < deckMax()) { run.deck.push(id); nextStep(); return; }
    run.offer.pick = id; run.offer.back = back; run.offer.step = 'replace';
    save(); render();
  }

  function renderReward(body) {
    const o = run.offer;
    const top = el('div', 'arow');
    top.appendChild(el('h2', 'ah', 'しょうり！'));
    const lg = run.log && run.log[run.log.length - 1];
    if (lg) top.appendChild(el('span', 'note', 'クリアタイム ' + UI.fmtTime(lg.t)));
    if (run.lastHeal) top.appendChild(el('span', 'note', '城が ' + run.lastHeal + ' 回復'));
    if (run.lastBeans) top.appendChild(el('span', 'note', 'のこりの 大豆 ' + run.lastBeans + ' を ちょきん（ショップの 階で つかえる）'));
    body.appendChild(top);
    if (o.step === 'char') {
      body.appendChild(el('p', 'sub', 'なかまを 1体 えらぶ（' + run.deck.length + '/' + deckMax() + '）'));
      const cards = el('div', 'cards' + (o.chars.length > 3 ? ' four' : ''));
      for (const id of o.chars) cards.appendChild(unitCard(id, () => addChar(id, 'char')));
      body.appendChild(cards);
      body.appendChild(el('div', 'row arow2', null)).appendChild(btn('スキップ（城 5% 回復）', () => { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * A.SKIP_HEAL); nextStep(); }));
      return;
    }
    if (o.step === 'replace') {
      const nd = U(o.pick);
      body.appendChild(el('p', 'sub', `デッキが いっぱい。${nd.name} と 入れかえる キャラを えらぶ`));
      const cards = el('div', 'cards five');
      run.deck.forEach((id, i) => cards.appendChild(unitCard(id, () => { run.deck[i] = o.pick; o.pick = null; nextStep(); })));
      body.appendChild(cards);
      body.appendChild(el('div', 'row arow2')).appendChild(btn('やめる（えらびなおす）', () => { o.step = o.back === 'door' ? 'door' : 'char'; o.pick = null; save(); render(); }));
      return;
    }
    if (o.step === 'kiso') {
      body.appendChild(el('p', 'sub', 'きそ能力を きたえる（とうし先を 1つ えらぶ）'));
      const cards = el('div', 'cards');
      for (const k of o.kevs || []) cards.appendChild(evCard(k, () => takeEv(k)));
      body.appendChild(cards);
      body.appendChild(el('p', 'note', 'とうし先：' + (run.ev.map(k => NV.EV[k].name + 'Lv' + (run.kiso[k] || 0)).join('・') || 'なし')));
      body.appendChild(el('div', 'row arow2')).appendChild(btn('いらない', () => nextStep()));
      return;
    }
    // 扉の ごほうび
    const dr = o.dr, dc = NV.ADV_DOORS[run.door ? run.door.color : 'gold'];
    const sub = el('p', 'sub'); sub.appendChild(el('b', null, dc.name + 'の みちの ごほうび')); sub.style.color = dc.color;
    body.appendChild(sub);
    const cards = el('div', 'cards');
    const skip = btn('いらない', () => nextStep());
    if (dr.type === 'gold') {
      for (const id of dr.chars) cards.appendChild(unitCard(id, () => addChar(id, 'door')));
    } else if (dr.type === 'relic') {
      for (const id of dr.relics) { const r = NV.ADV_RELIC[id]; cards.appendChild(relicCard(r, () => takeRelic(id))); }
    } else if (dr.type === 'castle') {
      for (const cid of dr.ults) {
        const cs = NV.CASTLE_INDEX[cid];
        cards.appendChild(infoCard('ひっさつ：' + cs.ult.name, cs.name + '・' + cs.ult.charge + '秒で たまる', cs.ult.desc, () => takeUlt(cid), cs.color));
      }
      for (const k of dr.evs) cards.appendChild(evCard(k, () => takeEv(k)));
      const cur = NV.CASTLE_INDEX[run.ult];
      body.appendChild(el('p', 'note', 'いまの ひっさつ：' + cur.ult.name + (run.ult2 ? '・' + NV.CASTLE_INDEX[run.ult2].ult.name : '') + '　／　とうし先：' + (run.ev.map(k => NV.EV[k].name + 'Lv' + (run.kiso[k] || 0)).join('・') || 'なし')));
    } else if (dr.type === 'ult') {
      for (const cid of dr.ults) {
        const cs = NV.CASTLE_INDEX[cid];
        cards.appendChild(infoCard(cs.ult.name, cs.name + '・' + cs.ult.charge + '秒で たまる', cs.ult.desc, () => takeUlt(cid), cs.color));
      }
      const cur = NV.CASTLE_INDEX[run.ult];
      body.appendChild(el('p', 'note', 'いまの ひっさつ：' + cur.ult.name + (run.ult2 ? '・' + NV.CASTLE_INDEX[run.ult2].ult.name : '')));
    } else if (dr.type === 'ev') {
      for (const k of dr.evs) cards.appendChild(evCard(k, () => takeEv(k)));
    } else if (dr.type === 'kiso') {
      for (const k of run.ev) {
        const lv = run.kiso[k] || 0, max = lv >= A.KISO_MAX;
        const c = infoCard(NV.EV[k].name + '　きそLv ' + lv + ' → ' + (max ? lv : lv + 1), max ? 'もう さいだい' : '毎戦 この Lv から はじまる', NV.EV[k].what + ' ' + NV.evPct(k, Math.max(1, lv + 1)), max ? null : () => { run.kiso[k] = lv + 1; nextStep(); }, '#0078f8');
        c.disabled = max;
        cards.appendChild(c);
      }
    } else if (dr.type === 'evo') {
      const list = run.deck.map((id, i) => ({ id, i, to: NV.evoOf(U(id)) })).filter(x => x.to);
      if (!list.length) body.appendChild(el('p', 'note', 'しんか できる キャラが いない。かわりに 城が 30% 回復します。'));
      for (const x of list) cards.appendChild(unitCard(x.to.id, () => { run.deck[x.i] = x.to.id; nextStep(); }, U(x.id).name + ' から しんか'));
      if (!list.length) cards.appendChild(infoCard('城を 回復', '', '城の 体力 +30%', () => { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.3); nextStep(); }, '#00a800'));
    } else if (dr.type === 'heal') {
      cards.appendChild(infoCard('城を 回復', '', '城の 体力 +40%・最大体力 +500', () => { run.maxHp += 500; run.hp = Math.min(run.maxHp, run.hp + 500 + run.maxHp * 0.4); nextStep(); }, '#00a800'));
    } else if (dr.type === 'ult2') {
      for (const cid of dr.ults) { const cs = NV.CASTLE_INDEX[cid]; cards.appendChild(infoCard(cs.ult.name, '2つ目の ひっさつ・' + cs.name, cs.ult.desc, () => { run.ult2 = cid; nextStep(); }, cs.color)); }
    }
    body.appendChild(cards);
    if (dr.type !== 'heal') body.appendChild(el('div', 'row arow2')).appendChild(skip);
  }
  // ---- ステージ クリア：ボスの レアレリック → きそ能力 → つぎの ステージへ ----
  function bossRelicChoices(n) {
    const own = new Set(run.relics);
    const bossR = shuffle(NV.ADV_RELICS.filter(r => r.boss && !own.has(r.id)));
    const ruleR = shuffle(NV.ADV_RELICS.filter(r => r.rule && !own.has(r.id) && r.id !== 'nitou'));
    const out = bossR.slice(0, 2).concat(ruleR.slice(0, 1));
    for (const r of bossR.slice(2).concat(ruleR.slice(1))) { if (out.length >= n) break; out.push(r); }
    return out.slice(0, n).map(r => r.id);
  }
  function renderBossReward(body) {
    const o = run.offer, S = STG();
    const top = el('div', 'arow');
    top.appendChild(el('h2', 'ah', S.name + ' クリア！'));
    top.appendChild(el('span', 'note', (run.beaten || []).slice(-1).map(id => (NV.ADV_BOSSES.find(x => x.id === id) || {}).name).join('') + ' を たおした'));
    body.appendChild(top);
    if (o.step === 'brelic') {
      body.appendChild(el('p', 'sub', 'ボスの 宝：1つ えらぶ'));
      const cards = el('div', 'cards' + ((run.beaten || []).slice(-1)[0] === 'utsu' ? ' four' : ''));
      if ((run.beaten || []).slice(-1)[0] === 'utsu' && !run.deck.includes('utsuyu')) {
        cards.appendChild(unitCard('utsuyu', () => giveChar('utsuyu', () => { o.step = 'bkiso'; save(); render(); }), 'なかまに なりたそうに こちらを 見ている'));
      }
      for (const id of o.relics) cards.appendChild(relicCard(NV.ADV_RELIC[id], () => {
        run.relics.push(id);
        if (id === 'omochi') { run.maxHp += 1500; run.hp += 1500; }
        if (id === 'oukan') { run.maxHp += 4000; run.hp += 4000; }
        o.step = 'bkiso'; save(); render();
      }));
      body.appendChild(cards);
      return;
    }
    body.appendChild(el('p', 'sub', 'きそ能力を きたえる'));
    const cards = el('div', 'cards');
    for (const k of o.evs) cards.appendChild(evCard(k, () => takeEv(k, () => {
      o.kn = (o.kn || 0) + 1;
      goNextStage();
    })));
    body.appendChild(cards);
    body.appendChild(el('div', 'row arow2')).appendChild(btn('つぎの ステージへ', () => goNextStage()));
  }
  function goNextStage() {
    run.stage = (run.stage || 0) + 1;
    const S = A.applyStage(run.stage);
    run.floor = 0; run.rests = {}; run.shopSeen = false; run.eliteSeen = 0; run.doors = null; run.door = null; run.offer = null;
    if (S.seq) { run.bossQ = shuffle(S.bosses.slice()); run.boss = run.bossQ.shift(); }
    else { run.bossQ = null; run.boss = pickBoss(S); }
    // ステージの はじめは 城が 半分 回復
    run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.5);
    run.phase = 'map'; run.map = { from: -1, to: -1, next: 'door', first: true };
    save(); render();
  }
  function takeRelic(id) {
    run.relics.push(id);
    if (id === 'omochi') { run.maxHp += 1500; run.hp += 1500; }
    if (id === 'nitou') {
      // 2つ目の ひっさつを その場で えらぶ
      run.offer.dr = { type: 'ult2', ults: shuffle(BASE_CASTLES().filter(c => c.id !== run.ult).map(c => c.id)).slice(0, 3) };
      save(); render(); return;
    }
    nextStep();
  }
  function takeUlt(cid, done) {
    done = done || nextStep;
    if (run.ult2) {
      UI.overlay('どれと 入れかえる？', [], [
        [NV.CASTLE_INDEX[run.ult].ult.name, () => { UI.closeOverlay(); run.ult = cid; done(); }],
        [NV.CASTLE_INDEX[run.ult2].ult.name, () => { UI.closeOverlay(); run.ult2 = cid; done(); }],
        ['やめる', UI.closeOverlay]]);
      return;
    }
    run.ult = cid; done();
  }
  // とうし先の カード（もっていれば きそLv+1、なければ あたらしく Lv1 から）
  function evCard(k, fn) {
    const lv = run.kiso[k] || 0, own = run.ev.includes(k);
    return infoCard('とうし：' + NV.EV[k].name + (own ? '　Lv' + lv + ' → ' + Math.min(A.KISO_MAX, lv + 1) : ''),
      (k === 'start' ? '戦闘まえ だけ きく（戦闘中は のばせない）・' : '') + (own ? '毎戦 この Lv から はじまる' + (k === 'start' ? '' : '（その分の とうしは タダ）') : 'あたらしい とうし先（きそLv1 から）' + (run.ev.length >= A.EV_SLOTS ? '・入れかえ' : '')),
      NV.EV[k].what + ' ' + NV.evPct(k, own ? lv + 1 : 1), fn, '#0078f8');
  }
  function takeEv(k, done) {
    done = done || nextStep;
    if (run.ev.includes(k)) { run.kiso[k] = Math.min(A.KISO_MAX, (run.kiso[k] || 0) + 1); done(); return; }
    if (run.ev.length < A.EV_SLOTS) { run.ev.push(k); run.kiso[k] = 1; done(); return; }
    UI.overlay('どれと 入れかえる？', ['入れかえた とうし先の きそLvは 消えます。'], [
      ...run.ev.map((o, i) => [NV.EV[o].name + '（きそLv' + (run.kiso[o] || 0) + '）', () => { UI.closeOverlay(); delete run.kiso[o]; run.ev[i] = k; run.kiso[k] = 1; done(); }]),
      ['やめる', UI.closeOverlay]]);
  }


  // ---- 大豆アイコン ----
  function beanIcon() {
    const c = document.createElement('canvas'); c.width = 7; c.height = 6; c.className = 'px';
    c.style.width = '1.1em'; c.style.height = 'auto';
    try { c.getContext('2d').drawImage(NV.icon('bean').cv, 0, 0); } catch (e) { /* なし */ }
    return c;
  }
  // ---- レリック一覧 ----
  function relicNodes() {
    const box = el('div', 'rlist');
    if (!run || !run.relics.length) { box.appendChild(el('p', 'note', 'まだ レリックは ない。紫の 道や ショップで 手に はいる。')); return box; }
    for (const id of run.relics) { const r = NV.ADV_RELIC[id]; const q = el('p'); const b = el('b', null, r.name); if (r.rule) b.style.color = '#f878f8'; q.appendChild(b); q.append('：' + r.desc); box.appendChild(q); }
    return box;
  }
  function showRelics() { UI.overlay('レリック（' + run.relics.length + '）', [relicNodes()], [['とじる', UI.closeOverlay]], { outside: UI.closeOverlay }); }
  // 戦闘の ポーズ画面に 出す（レリック・ミッション）
  function pauseNodes() {
    if (!run) return [];
    const n = [el('div', 'sub', 'レリック')];
    n.push(relicNodes());
    return n;
  }

  // ---- ショップの 階 ----
  function genShop(lean) {
    lean = lean || {};
    const items = [], k = 1 + 0.5 * (run.stage || 0), P = x => Math.round(A.SHOP_PRICE[x] * k / 10) * 10;
    for (const id of charChoices(3, true, lean.a)) items.push({ t: 'char', id, p: P(A.RARE.includes(id) ? 'rare' : 'char') });
    for (const id of relicChoices(2, false, lean.r)) items.push({ t: 'relic', id, p: P('relic') });
    items.push({ t: 'heal', p: P('heal') });
    items.push({ t: 'evo', p: P('evo') });
    items.push({ t: 'invest', p: P('invest') });
    items.push({ t: 'invest', p: P('invest') + 100 });
    items.push({ t: 'ult', p: P('ult') });
    if ((run.slots || 0) < 3) items.push({ t: 'slot', p: P('slot') + 400 * (run.slots || 0) });
    return { items };
  }
  function buy(it) {
    if (it.sold || (run.beans || 0) < it.p) { S.play('deny'); return; }
    const pay = () => { run.beans -= it.p; it.sold = true; S.play('coin'); save(); render(); };
    const cancel = ['やめる', UI.closeOverlay];
    if (it.t === 'char') {
      if (run.deck.length < deckMax()) { run.deck.push(it.id); pay(); return; }
      UI.overlay(U(it.id).name + ' と 入れかえる キャラ', [], run.deck.map((id, i) => [U(id).name, () => { UI.closeOverlay(); run.deck[i] = it.id; pay(); }]).concat([cancel]));
    } else if (it.t === 'relic') { run.relics.push(it.id); if (it.id === 'omochi') { run.maxHp += 1500; run.hp += 1500; } pay(); }
    else if (it.t === 'heal') { run.hp = Math.min(run.maxHp, run.hp + run.maxHp * 0.3); pay(); }
    else if (it.t === 'slot') { run.slots = (run.slots || 0) + 1; pay(); }
    else if (it.t === 'evo') {
      const list = run.deck.map((id, i) => ({ id, i, to: NV.evoOf(U(id)) })).filter(x => x.to);
      if (!list.length) { UI.toast('しんか できる キャラが いない'); return; }
      UI.overlay('どの キャラを しんか？', [], list.map(x => [U(x.id).name + ' → ' + x.to.name, () => { UI.closeOverlay(); run.deck[x.i] = x.to.id; pay(); }]).concat([cancel]));
    } else if (it.t === 'invest') {
      const ks = castleChoices(1).evs;
      UI.overlay('とうし先を えらぶ', ['もっている とうし先なら きそLv+1、あたらしければ Lv1 から。'], ks.map(k => [NV.EV[k].name + (run.ev.includes(k) ? '（Lv' + (run.kiso[k] || 0) + '→' + Math.min(A.KISO_MAX, (run.kiso[k] || 0) + 1) + '）' : '（あたらしく）'), () => { UI.closeOverlay(); takeEv(k, pay); }]).concat([cancel]));
    } else if (it.t === 'ult') {
      const us = castleChoices(0).ults.concat(shuffle(BASE_CASTLES().filter(c => c.id !== run.ult && c.id !== run.ult2).map(c => c.id))).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      UI.overlay('ひっさつ技を えらぶ', us.map(cid => { const cs = NV.CASTLE_INDEX[cid]; const p = el('p'); p.appendChild(el('b', null, cs.ult.name)); p.append('：' + cs.ult.desc); return p; }), us.map(cid => [NV.CASTLE_INDEX[cid].ult.name, () => { UI.closeOverlay(); takeUlt(cid, pay); }]).concat([cancel]));
    }
  }
  function renderShop(body) {
    const top = el('div', 'arow');
    top.appendChild(el('h2', 'ah', run.shopRest ? 'ひとやすみ！ ショップ！' : floorName(run.floor) + '：ショップの 階'));
    if (run.shopRest && run.restHeal) top.appendChild(el('span', 'note', '城が ' + run.restHeal + ' 回復'));
    top.appendChild(el('span', 'note', 'ちょきんした 大豆で 買いもの。いくつでも OK。'));
    body.appendChild(top);
    const cards = el('div', 'cards four');
    for (const it of run.shop.items) {
      let c;
      if (it.t === 'char') c = unitCard(it.id, () => buy(it));
      else if (it.t === 'relic') c = relicCard(NV.ADV_RELIC[it.id], () => buy(it));
      else if (it.t === 'heal') c = infoCard('城を なおす', '', '城の 体力 +30%', () => buy(it), '#00a800');
      else if (it.t === 'evo') c = infoCard('しんかの くすり', '', 'デッキの 1体を しんか後の すがたに', () => buy(it), '#e45c10');
      else if (it.t === 'invest') c = infoCard('とうしの くんれん', '', 'とうし先を 1つ（もっていれば きそLv+1）', () => buy(it), '#0078f8');
      else if (it.t === 'slot') c = infoCard('召喚枠の 増築', '', '召喚枠 +1（ずっと）', () => buy(it), '#f8b800');
      else c = infoCard('ひっさつの 巻物', '', 'ひっさつ技を 3択で 入れかえ', () => buy(it), '#0078f8');
      c.appendChild(el('div', 'price', it.sold ? 'うりきれ' : it.p + ' 大豆'));
      if (it.sold) { c.classList.add('sold'); c.disabled = true; }
      else if ((run.beans || 0) < it.p) c.style.filter = 'grayscale(.6) brightness(.75)';
      cards.appendChild(c);
    }
    body.appendChild(cards);
    body.appendChild(el('div', 'row arow2')).appendChild(btn('つぎへ すすむ', () => { if (run.shopRest) { run.shopRest = false; nextFloor(); } else { run.floor++; finishReward(); } save(); render(); }, 'btn win go ready'));
  }

  // ---- ボス前・おわり ----
  function renderBossGate(body) {
    const bd = bossDef();
    const wrap = el('div', 'two');
    wrap.appendChild(bossPanel(bd));
    const right = el('div', 'col');
    const S = STG();
    if (S.seq) {
      const n = S.bosses.length - (run.bossQ ? run.bossQ.length : 0);
      right.appendChild(el('h2', 'ah', S.bossTitle + '！' + (n > 1 ? '　のこり ' + (S.bosses.length - n + 1) + '人' : '')));
      right.appendChild(el('p', 'note', '4人の 皇帝と 休みなしの 連戦。1人 たおすと すぐ つぎの 皇帝が あらわれる。順番は ランダム。じかんは ' + Math.round(A.BOSS_TIME_SEQ / 60) + '分。'));
    } else {
      right.appendChild(el('h2', 'ah', S.bossTitle + '！'));
      right.appendChild(el('p', 'note', 'ボス戦は 7分。ボス本体を たおせば 勝ち。じかんぎれは 判定負け。'));
    }
    const pi = el('div', 'pi big');
    for (const id of run.deck) pi.appendChild(NV.portrait(U(id), 40));
    right.appendChild(pi);
    const go = btn('ボスに いどむ！', () => { run.nextEmp = false; startBossBattle(); }, 'btn win go ready');
    right.appendChild(go);
    wrap.appendChild(right);
    body.appendChild(wrap);
  }
  function renderEnd(body) {
    const clear = run.phase === 'clear';
    const p = el('div', 'win aend');
    p.appendChild(el('div', 'big' + (clear ? '' : ' lose'), clear ? '全ステージ 制覇！' : 'ラン しっぱい…'));
    if (clear) p.appendChild(el('p', null, '4人の 皇帝を たおし、全ステージ 制覇！ ／ じかん ' + UI.fmtTime(run.end.time)));
    else p.appendChild(el('p', null, STG().name + ' ' + (run.end.boss ? STG().bossTitle : floorName(run.end.floor)) + 'で ' + (run.end.foe || 'あいて') + ' に まけた'));
    const pi = el('div', 'pi big');
    for (const id of run.deck) pi.appendChild(NV.portrait(U(id), 40));
    p.appendChild(pi);
    if (run.log && run.log.length) {
      const tb = el('table', 'alog');
      for (const g of run.log) { const tr = el('tr'); tr.append(el('td', null, g.f), el('td', 'm', g.m), el('td', null, UI.fmtTime(g.t)), el('td', g.w ? 'w' : 'l', g.w ? 'かち' : 'まけ'), el('td', null, '城 ' + g.hp + '%')); tb.appendChild(tr); }
      const tot = run.log.reduce((a, g) => a + g.t, 0);
      const tr = el('tr'); tr.append(el('td', null, 'ごうけい'), el('td'), el('td', null, UI.fmtTime(tot)), el('td'), el('td')); tb.appendChild(tr);
      p.appendChild(tb);
    }
    if (run.score) {
      const sc = el('div', 'ascore');
      sc.appendChild(el('div', 'tot', 'スコア ' + run.score.total + (run.newBest ? '　じこベスト！' : '')));
      const ul = el('div', 'parts');
      for (const [k, v] of run.score.parts) ul.appendChild(el('span', null, k + ' ' + v));
      sc.appendChild(ul);
      p.appendChild(sc);
      const rk = el('div', 'arank'); p.appendChild(rk);
      scoreTable(rk, run.lastEntry || { at: null, score: run.score.total });
    }
    if (run.relics.length) p.appendChild(el('p', 'note', 'レリック：' + run.relics.map(id => NV.ADV_RELIC[id].name).join('・')));
    p.appendChild(el('p', 'note', 'ひっさつ：' + NV.CASTLE_INDEX[run.ult].ult.name + (run.ult2 ? '・' + NV.CASTLE_INDEX[run.ult2].ult.name : '') + ' ／ とうし先：' + (run.ev.map(k => NV.EV[k].name + 'Lv' + (run.kiso[k] || 0)).join('・') || 'なし')));
    const row = el('div', 'row');
    row.appendChild(btn('あたらしい ラン', () => startRun(), 'btn win go ready'));
    row.appendChild(btn('タイトルへ', () => { UI.show('title'); updateTitle(); }));
    p.appendChild(row);
    body.appendChild(p);
  }

  // デッキ・城・レリックの まど
  function showDeck() {
    const nodes = [];
    const pi = el('div', 'pi big');
    for (const id of run.deck) pi.appendChild(NV.portrait(U(id), 36));
    nodes.push(pi);
    const ul = el('ul', 'dlist');
    for (const id of run.deck) { const d = U(id); const li = el('li'); li.appendChild(el('b', null, d.name)); li.append('：' + (d.sum || '')); ul.appendChild(li); }
    nodes.push(ul);
    nodes.push(el('div', 'sub', '城'));
    nodes.push(el('p', null, 'ひっさつ：' + NV.CASTLE_INDEX[run.ult].ult.name + (run.ult2 ? '・' + NV.CASTLE_INDEX[run.ult2].ult.name : '')));
    nodes.push(el('p', null, 'とうし先：' + (run.ev.map(k => NV.EV[k].name + '（きそLv' + (run.kiso[k] || 0) + '）').join('・') || 'さいふ だけ')));
    nodes.push(el('div', 'sub', 'レリック'));
    if (!run.relics.length) nodes.push(el('p', 'note', 'まだ ない'));
    for (const id of run.relics) { const r = NV.ADV_RELIC[id]; const q = el('p'); q.appendChild(el('b', null, r.name)); q.append('：' + r.desc); nodes.push(q); }
    UI.overlay('デッキ', nodes, [['とじる', UI.closeOverlay], ['ランを やめる', () => UI.overlay('ランを やめる？', ['この ランは しっぱい あつかいに なります。'], [['やめる', () => { UI.closeOverlay(); run.phase = 'over'; run.end = { floor: run.floor, foe: '（ギブアップ）' }; finishRun(false); render(); }], ['つづける', UI.closeOverlay]])]], { outside: UI.closeOverlay });
  }
  function help() {
    UI.overlay('アドベンチャーの あそびかた', [
      'だいずへい・かべまめ と えらんだ 1体から スタート。チュンヤス山脈を 道を えらびながら のぼり、七合目の 先の 頂上で ボス戦。',
      'ステージは チュンヤス山脈 → オニソイ川（アワニ湾で ボス）→ オニソ遺跡（4人の 皇帝と 4連戦）。おくへ 行くほど 敵が 強くなる。ボスを たおすと レアレリックと きそ能力アップ。城の道は オニソイ川から 出やすい。トリッキーな レリックと ハジケひっさつは オニソイ川から 出る。',
      '道ごとに ミッションが ある（敵を N体 たおせ・大豆を N ためろ・ターゲットを たおせ・城を こわせ）。たっせいするか 城を こわせば 勝ち。',
      '道には 相手の デッキと「もらえる もの」が 見えている。3すくみ（アタック → スタミナ → ディフェンス → アタック）で 有利な 相手を えらぶか、ほしい ごほうびを とりに いくか。',
      '勝つと 道の ごほうび（なかま・レリック・城・しんか・かいふく）。なかまの道は さいしょの うちは 出やすい。紫の エリートの 道は 強いが「ルールやぶり」レリックが 出る（三合目から ときどき、七合目は かならず）。',
      '勝ったとき のこっていた 大豆は ちょきん。ときどき 出る「ショップの よりみち」と、二合目・四合目・六合目の あとの「ひとやすみ」で つかえる。ひとやすみは ショップか、ふしぎな できごと（行商人・賭場・温泉・遺跡・呪いの ほこら・なぞの たまご）。',
      '城の 体力は ラン全体で もちこし。0に なったら おわり。勝つと 10% 回復。じかんぎれの 判定負けは おわりに ならず、ごほうび なしで つぎの 合目へ（頂上決戦だけは 城に 3000 ダメージで やりなおし）。',
      '戦闘は 3分（ボスは 7分）。のこり 1分から「おにそいタイム」で 大豆と 再生産が 2倍。右上の ×1 で 倍速（3倍速まで）。',
      'ボス戦に 城は ない。ボス本体を たおせば 勝ち。バカパンの 岩は ボスを ねらう。',
      '城は「ひっさつ技」1つと「とうし先」2つ。城の 道で ひっさつ技か とうし先を えらぶ。同じ とうし先を えらぶと きそLvが 上がり、毎戦 その Lv から タダで はじまる。',
      'おわると スコア（のぼった 合目・ボス・城の のこり・タイム・ちょきん）。タイトルの ランキングで くらべられる。',
      'コントローラー（せってい の「そうさ」）：十字キーで えらんで A けってい／B もどる／ZR ひっさつ／ZL とうし／X しんか／Y 前線へ／L・R カメラ／＋ ポーズ',
    ], [['とじる', UI.closeOverlay]], { outside: UI.closeOverlay });
  }

  // 倍速ボタン
  $('b-speed').onclick = () => {
    const B = UI.B; if (!B || !B.advRun) return;
    S.play('tap');
    const opts = [1, 1.5, 2, 3];
    const i = opts.indexOf(B.speed);
    B.speed = opts[(i + 1) % opts.length];
    $('b-speed').textContent = '×' + B.speed;
    UI.store.set('advSpeed', B.speed);
  };

  // 戦闘中の HUD：目的（ずっと 表示）・ターゲットの 目印・夜空・レリック ボタン
  let goal = { floor: '', m: 'base', goal: 1 };
  function goalSet(floor, m, g) {
    goal = { floor, m, goal: g };
    const e = $('b-goal'); if (e) e.dataset.k = '';
    const bx = $('b-boss'); bx.dataset.n = ''; bx.classList.remove('dead', 'hit', 'phase'); $('bb-lag').style.width = '100%'; $('bb-cur').style.width = '100%';
  }
  function hud(sn, B) {
    const ad = sn.ad || {};
    UI.R.advTarget = ad.tg || null;
    const e = $('b-goal');
    if (e) {
      let txt = goal.m === 'boss' ? bossDef().name + 'を たおせ　のこり ' + (ad.bh != null ? ad.bh : 100) + '%' : A.missionText(goal.m, goal.goal);
      if (ad.m === 'kills' || ad.m === 'money') txt += '　' + Math.min(ad.c, ad.g) + '/' + ad.g;
      else if (ad.m === 'target') txt += '　のこり ' + ad.c + '%';
      const k = goal.floor + '|' + txt;
      if (e.dataset.k !== k) { e.dataset.k = k; e.textContent = ''; e.appendChild(el('b', null, goal.floor)); e.append(txt); }
    }
    bossBar(ad, B);
    // ボス戦：上の 相手の バーも ボスの 体力
    if (goal.m === 'boss' && ad.bh != null) {
      const bar = $('hp-en'); bar.style.width = ad.bh + '%'; bar.style.background = '#f83800';
      const lb = $('lb-en'); const nm = bossDef().name; if (lb.textContent !== nm) lb.textContent = nm;
    } else if (B.mLabel !== 1) { $('hp-en').style.background = ''; B.mLabel = 1; }
    const rb = $('b-relic');
    if (rb && rb.style.display === 'none') rb.style.display = '';
    if (ad.n && !B.night) { B.night = true; UI.R.theme = NV.BG_THEMES.find(t => t.id === 'yoru') || UI.R.theme; }
  }
  // ボスの 大きな 体力バー（格ゲーふう。へった ぶんは 白く のこって あとから へる）
  const TICKS = { usa: [50], lieb: [50, 25], chun: [30], seimai: [70, 40], brom: [50], utsu: [50], ogiado: [50], nesito: [], onisoius: [50], bakapanus: [50] };
  function bossBar(ad, B) {
    const box = $('b-boss'), gl = $('b-goal');
    const on = goal.m === 'boss' && ad.bh != null;
    box.classList.remove('on');   // 体力バーは ボスの 頭上に ちいさく（render）
    if (!on) UI.R.bossHp = null;
    if (gl) gl.style.display = on ? 'none' : '';
    if (!on) { const sc = $('s-battle'); if (sc) sc.classList.remove('bossrage'); return; }
    // 召喚ボタンの 真上（マイクラの 経験値バーの 位置）
    const hb = $('hud-bot'), par = box.parentNode;
    if (hb && par && hb.offsetWidth) {
      // 回転した 画面でも くるわないように offset で はかる
      let top = 0, left = 0, n = hb;
      while (n && n !== par) { top += n.offsetTop; left += n.offsetLeft; n = n.offsetParent; }
      const key = left + ',' + hb.offsetWidth + ',' + top + ',' + par.clientHeight;
      if (n === par && box.dataset.k !== key) { box.dataset.k = key; box.style.left = left + 'px'; box.style.width = hb.offsetWidth + 'px'; box.style.bottom = Math.max(0, par.clientHeight - top + 3) + 'px'; }
      else if (n !== par && !box.dataset.k) { box.dataset.k = 'css'; box.style.left = '2%'; box.style.width = '96%'; box.style.bottom = '5.6em'; }
    }
    // ボスが ピンチ（25%いか）：画面の ふちが 赤く 脈うつ
    const scr = $('s-battle'); if (scr) scr.classList.toggle('bossrage', ad.bh < 25 && !ad.dy);
    const bd = bossDef(), nm = ad.bn && U(ad.bn) ? U(ad.bn).name : box.dataset.n || bd.name;
    const tip = $('b-tip'); if (tip) tip.style.display = 'none';
    if (box.dataset.n !== nm) {
      box.dataset.n = nm; $('bb-name').textContent = nm;
      const tk = $('bb-ticks'); tk.textContent = '';
      for (const p of (ad.bn === 'oldfritz' ? [] : TICKS[bd.id] || [])) { const i = el('i'); i.style.left = p + '%'; tk.appendChild(i); }
      box.classList.remove('hit'); void box.offsetWidth;
      if (B.bbLast != null) box.classList.add('phase');
      B.bbLast = 100;
    }
    const v = Math.max(0, ad.bh);
    B.lagV = B.lagV == null ? v : v > B.lagV ? v : Math.max(v, B.lagV - 0.35);
    UI.R.bossHp = { bn: ad.bn, v, lag: B.lagV, ticks: ad.bn === 'oldfritz' ? [] : (TICKS[bd.id] || []) };
    $('bb-cur').style.width = v + '%';
    $('bb-pct').textContent = (v >= 10 ? Math.round(v) : v.toFixed(1)) + '%';
    if (B.bbLast == null) B.bbLast = v;
    if (v < B.bbLast - 0.05) {
      // フェーズの さかいめを こえたら 大きく ゆらす
      const cross = (TICKS[bd.id] || []).some(p => B.bbLast > p && v <= p) && ad.bn !== 'oldfritz';
      const now = performance.now();
      if (cross || now - (B.bbHitAt || 0) > 260) { B.bbHitAt = now; box.classList.remove('hit', 'phase'); void box.offsetWidth; box.classList.add(cross ? 'phase' : 'hit'); }
      clearTimeout(B.bbTm);
      B.bbTm = setTimeout(() => { $('bb-lag').style.width = $('bb-cur').style.width; }, 500);
      B.bbLast = v;
    } else if (v > B.bbLast + 0.5) { $('bb-lag').style.width = v + '%'; B.bbLast = v; }
    // げきは：スローモーションで ボスを 映す
    if (ad.dy && !B.slow) { B.slow = true; B.speed = 0.45; UI.R.endFocus = ad.dx; UI.R.advFocusX = ad.dx; UI.R.followFront = false; box.classList.add('dead'); }
  }

  $('b-relic').onclick = () => {
    const B = UI.B; if (!B || !B.advRun || B.over) return;
    S.play('tap');
    B.paused = true;
    const close = () => { UI.closeOverlay(); B.paused = false; };
    UI.overlay('レリック（' + run.relics.length + '）', [relicNodes()], [['とじる', close]], { outside: close });
  };

  NV.Adv = { _shop: l => genShop(l), hud, pauseNodes, showRanking, newRun, resume, updateTitle, onBattleEnd, infoExtra, help, get run() { return run; }, render, _hooks: makeHooks, _cfg: configure };
})(window);
