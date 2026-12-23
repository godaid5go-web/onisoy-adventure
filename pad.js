/* =========================================================================
 *  コントローラー操作（Switch プロコン など。Gamepad API の 標準配置）
 *  せってい「そうさ」で タップ ⇔ コントローラー を きりかえる（タップは どちらでも つかえる）
 *
 *  ボタン（Switch の 表記）
 *    十字キー／Lスティック … カーソル移動        A … けってい        B … もどる・とじる
 *    ZR … ひっさつ        ZL … とうし（長押し＋十字で えらんで はなすと のばす）        X … えらんでいる キャラを しんか
 *    − … おしている あいだ えらんでいる キャラの せつめい
 *    Rスティック 左右 … 場の キャラを えらぶ（暗殺のシャークは その相手を ねらう）　R押しこみ／B … やめる
 *    Y … 前線へ カメラを もどす        L / R … カメラを 左右に うごかす        ＋ … ポーズ
 * ========================================================================= */
(function (G) {
  const NV = G.NV;
  const UI = NV.ui;
  const $ = id => document.getElementById(id);
  const BTN = { B: 0, A: 1, Y: 2, X: 3, L: 4, R: 5, ZL: 6, ZR: 7, MINUS: 8, PLUS: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  let enabled = !!UI.store.get('padMode', false);
  let cur = null;
  const prev = {};
  const rep = {};
  let told = false;
  let zlAt = 0, zlHold = false, zlMoved = false;   // ZL 長押しで とうし（はなすと きまる）
  let minusOn = null;
  // Rスティック 左右：場の キャラを じゅんばんに えらぶ（説明が 出る。暗殺のシャークは その相手を ねらう）
  function pickUnit(dir) {
    const B = UI.B, R = UI.R; if (!B || !B.cur || !R) return;
    const list = B.cur.u.filter(a => a[5] !== 4).map(a => ({ id: a[0], sx: R.vx(a[3]) })).sort((p, q) => p.sx - q.sx);
    if (!list.length) return;
    let i = list.findIndex(o => o.id === B.sel);
    if (i < 0) { const c = R.cam; i = list.reduce((bi, o, k) => Math.abs(o.sx - c) < Math.abs(list[bi].sx - c) ? k : bi, 0); }
    else i = (i + dir + list.length) % list.length;
    UI.openInfo(list[i].id);
    R.cam = list[i].sx; R.followFront = false; R.clampCam();
    NV.Sound.play('tap', 0.3);
  }
              // −を おしている あいだ せつめい
  // ボタンの なまえを 画面に だす（コントローラー そうさ の ときだけ 見える）
  function badge(id, t) { const e = $(id); if (!e || e.querySelector('.pb')) return; const s = document.createElement('i'); s.className = 'pb'; s.textContent = t; e.appendChild(s); }
  badge('b-ult', 'ZR'); badge('b-farm', 'ZL');
  const hint = document.createElement('div'); hint.id = 'padhint'; ($('root') || document.body).appendChild(hint);
  let hintKey = '';
  function setHint(key) {
    if (key === hintKey) return; hintKey = key;
    const H = {
      battle: [['A', 'しょうかん'], ['X', 'しんか'], ['−', 'せつめい'], ['RS', 'キャラを えらぶ'], ['L/R', 'カメラ'], ['Y', '前線へ'], ['＋', 'ポーズ']],
      inv: [['十字', 'えらぶ'], ['A', 'のばす'], ['ZL', 'はなして のばす'], ['B', 'とじる']],
      ov: [['十字', 'えらぶ'], ['A', 'けってい'], ['B', 'とじる']],
      menu: [['十字', 'えらぶ'], ['A', 'けってい'], ['B', 'もどる']],
    }[key] || [];
    hint.textContent = '';
    for (const [b, t] of H) { const e = document.createElement('b'); e.textContent = b; hint.appendChild(e); hint.appendChild(document.createTextNode(t)); }
    hint.classList.toggle('bt', key === 'battle' || key === 'inv');
  }
  const applyMode = () => document.body.classList.toggle('padmode', enabled);
  applyMode();

  function setCur(e) {
    if (cur === e) return;
    if (cur) cur.classList.remove('padfocus');
    cur = e;
    if (cur) { cur.classList.add('padfocus'); try { cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (er) { /* なし */ } }
  }
  const on = () => enabled;
  function toggle() {
    enabled = !enabled;
    UI.store.set('padMode', enabled);
    if (!enabled) setCur(null);
    applyMode();
    UI.toast(enabled ? 'コントローラー そうさ：A けってい／B もどる／ZR ひっさつ／ZL とうし' : 'タップ そうさ に しました');
  }

  // いま そうさできる ボタンの はんい
  function scope() {
    if ($('ov').classList.contains('on')) return $('ov-box');
    const scr = document.querySelector('.screen.on');
    if (!scr) return null;
    if (scr.id === 's-battle') {
      for (const id of ['b-evo', 'b-wish', 'b-inv']) if ($(id).classList.contains('on')) return $(id);
    }
    return scr;
  }
  const visible = e => !!(e.offsetWidth || e.offsetHeight) && getComputedStyle(e).visibility !== 'hidden';
  function cands(sc) {
    let list = [...sc.querySelectorAll('button, summary, .uslot')].filter(e => visible(e) && !e.disabled);
    if (sc.id === 's-battle') list = list.filter(e => !e.closest('#b-info') && !e.closest('#b-evo') && !e.closest('#b-wish') && !e.closest('#b-inv'));
    return [...new Set(list)];
  }
  // 画面が 90度 まわっている ときも「ゲームの 画面での 上下左右」に なるように
  function center(e) {
    const r = e.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const rot = ($('root').style.transform || '').includes('rotate');
    return rot ? { x: cy, y: G.innerWidth - cx } : { x: cx, y: cy };
  }
  function move(dir) {
    const sc = scope(); if (!sc) return;
    const list = cands(sc); if (!list.length) return;
    if (!cur || !list.includes(cur)) { setCur(defaultOf(sc, list)); return; }
    const a = center(cur);
    let best = null, bs = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const b = center(e), dx = b.x - a.x, dy = b.y - a.y;
      const along = dir === 'r' ? dx : dir === 'l' ? -dx : dir === 'd' ? dy : -dy;
      const side = dir === 'r' || dir === 'l' ? Math.abs(dy) : Math.abs(dx);
      if (along <= 4) continue;
      const s = along + side * 2.2;
      if (s < bs) { bs = s; best = e; }
    }
    if (best) { setCur(best); NV.Sound.play('tap', 0.3); if (zlHold) zlMoved = true; }
  }
  function defaultOf(sc, list) {
    if (sc.id === 's-battle') return sc.querySelector('.uslot') || list[0];
    return sc.querySelector('.acard:not([disabled]), .go, .item:not([disabled])') || list[0];
  }
  function press(e) {
    if (!e) return;
    if (e.dataset.lp) e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    else e.click();
  }
  function back() {
    if ($('ov').classList.contains('on')) {
      const bs = [...$('ov-box').querySelectorAll('.row button')];
      const b = bs.find(x => /とじる|やめる|つづける|もどる|いいえ/.test(x.textContent)) || null;
      if (b) b.click();
      return;
    }
    for (const id of ['b-evo', 'b-wish']) if ($(id).classList.contains('on')) { $(id).classList.remove('on'); return; }
    if ($('b-inv').classList.contains('on')) { $('b-inv').classList.remove('on'); $('b-farm').classList.remove('open'); return; }
    if ($('b-info').classList.contains('on')) { $('b-info-x').click(); return; }
  }

  function edge(gp, i) { const p = !!(gp.buttons[i] && gp.buttons[i].pressed); const was = prev[i]; prev[i] = p; return p && !was; }
  function held(gp, i) { return !!(gp.buttons[i] && gp.buttons[i].pressed); }
  function repeatDir(name, down, now) {
    const r = rep[name] || (rep[name] = { on: false, next: 0 });
    if (!down) { r.on = false; return false; }
    if (!r.on) { r.on = true; r.next = now + 330; return true; }
    if (now >= r.next) { r.next = now + 110; return true; }
    return false;
  }

  function loop(now) {
    requestAnimationFrame(loop);
    let gp = null;
    try { for (const g of (navigator.getGamepads ? navigator.getGamepads() : [])) if (g && g.connected) { gp = g; break; } } catch (e) { /* なし */ }
    if (!gp) return;
    if (!enabled) {
      if (!told && gp.buttons.some(b => b.pressed)) { told = true; UI.toast('コントローラーを みつけました。せっていの「そうさ」で きりかえられます'); }
      return;
    }
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (repeatDir('l', held(gp, BTN.LEFT) || ax < -0.55, now)) move('l');
    if (repeatDir('r', held(gp, BTN.RIGHT) || ax > 0.55, now)) move('r');
    if (repeatDir('u', held(gp, BTN.UP) || ay < -0.55, now)) move('u');
    if (repeatDir('d', held(gp, BTN.DOWN) || ay > 0.55, now)) move('d');
    const sc = scope();
    setHint($('ov').classList.contains('on') ? 'ov' : sc && sc.id === 's-battle' ? 'battle' : sc && /^b-/.test(sc.id) ? 'inv' : 'menu');
    if (sc && (!cur || !sc.contains(cur) || !visible(cur))) { const l = cands(sc); setCur(l.length ? defaultOf(sc, l) : null); }
    if (edge(gp, BTN.A)) { if (!cur && sc) { const l = cands(sc); if (l.length) setCur(defaultOf(sc, l)); } else press(cur); }
    if (edge(gp, BTN.B)) back();
    const battle = UI.B && document.querySelector('.screen.on') && document.querySelector('.screen.on').id === 's-battle';
    const zr = edge(gp, BTN.ZR), zl = edge(gp, BTN.ZL), x = edge(gp, BTN.X), y = edge(gp, BTN.Y), plus = edge(gp, BTN.PLUS);
    if (battle && !$('ov').classList.contains('on')) {
      if (zr) press($('b-ult'));
      // ZL：ちょい押しで ひらく／とじる。長押し中に 十字で えらんで、はなすと その とうしを のばす
      const zlDown = held(gp, BTN.ZL), invOn = $('b-inv').classList.contains('on');
      if (zl) {
        if (invOn) { back(); zlHold = false; }
        else { press($('b-farm')); zlAt = now; zlHold = true; zlMoved = false; }
      } else if (zlHold && !zlDown) {
        zlHold = false;
        // 長押しの あいだに えらび直した ときだけ のばす（何も えらばずに はなしたら ひらいた まま）
        if (zlMoved && now - zlAt >= 300 && $('b-inv').classList.contains('on')) {
          if (cur && $('b-inv').contains(cur)) press(cur);
          if ($('b-inv').classList.contains('on')) back();
        }
      }
      // −：おしている あいだ えらんでいる ものの せつめい（タップの 長押しと おなじ）
      const mDown = held(gp, BTN.MINUS);
      if (mDown && !minusOn && cur && cur.dataset.lp) { minusOn = cur; cur.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true })); }
      else if (!mDown && minusOn) { minusOn.dispatchEvent(new KeyboardEvent('keyup', { key: 'ContextMenu', bubbles: true })); minusOn = null; }
      if (x && cur && cur.classList.contains('uslot')) { const e = cur.querySelector('.evb'); if (e) e.click(); }
      if (y) UI.R.followFront = true;
      const rx = gp.axes[2] || 0;
      if (repeatDir('rl', rx < -0.55, now)) pickUnit(-1);
      if (repeatDir('rr', rx > 0.55, now)) pickUnit(1);
      if (edge(gp, 11) && $('b-info').classList.contains('on')) back();
      if (plus) $('b-pause').click();
      if (held(gp, BTN.L)) UI.R.panBy(14);
      if (held(gp, BTN.R)) UI.R.panBy(-14);
    } else if (plus && $('ov').classList.contains('on')) back();
  }
  requestAnimationFrame(loop);
  G.addEventListener('gamepadconnected', () => { if (enabled) UI.toast('コントローラー つながりました'); });

  NV.Pad = { on, toggle };
})(window);
