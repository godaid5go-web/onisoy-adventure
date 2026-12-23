/* =========================================================================
 *  バトルエンジン（画面に依存しない純粋な計算部分）
 *  ホスト（またはCPU戦の自分）だけがこれを動かし、ゲストには状態を送る。
 *  side 0 = 右側の軍（ホスト） / side 1 = 左側の軍（ゲスト/CPU）
 * ========================================================================= */
(function (G) {
  const NV = G.NV;
  const C = NV.CONFIG;
  const DT = 1 / C.TPS;
  // モノマネで うつせない とくちょう
  const NO_COPY = ['limit', 'swarm', 'copy', 'rescue', 'portal', 'assassin', 'roman', 'evolve', 'costDown', 'investUp', 'resetRight', 'intimidate', 'ultFill', 'hitIncome', 'magmaWipe', 'orb', 'cure', 'payAtk', 'revive'];
  const copyable = def => (def._base ? def._base : def).abilities.filter(a => !NO_COPY.includes(a.type));
  // とくちょうを 足した キャラデータ（ユニットごとの コピー）
  function withAbilities(def, abs, area) {
    const list = def.abilities.slice();
    for (const a of abs) if (!list.some(b => b.type === a.type)) list.push(a);
    const nd = Object.assign({}, def, { abilities: list, area: def.area || !!area, _base: def._base || def });
    nd.attacks = nd.atk > 0 || list.some(a => a.type === 'knock' || a.type === 'burn' || a.type === 'steal');
    return nd;
  }
  const BACK = 30;           // 少し後ろまで攻撃が届く
  const HIT_GAP = 0.12;      // Nかいヒットの間隔（秒）
  const ST = { walk: 0, atk: 1, idle: 2, kb: 3, die: 4 };
  NV.ST = ST;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  NV.mulberry32 = mulberry32;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function newStats() {
    return { dmgUnits: 0, dmgBase: 0, kills: 0, losses: 0, summons: 0, spent: 0, farmSpent: 0,
             income: 0, bounty: 0, stolen: 0, lostToSteal: 0, healed: 0, maxFarm: 1, byUnit: {} };
  }

  class Battle {
    // handi … ぜんこくせいは の 強さ [side0, side1]：{ atk, def, inc, money, farm }
    constructor({ parties, castles = ['futsuu', 'futsuu'], seed = 1, names = ['あなた', 'あいて'], handi = [], hp = null, adv = null }) {
      this.adv = adv;
      this.rand = mulberry32(seed >>> 0);
      this.tick = 0;
      this.units = [];
      this.nextId = 1;
      this.events = [];
      this.pending = []; // あとで 起きる こと（ミサイルの 着弾など）
      this.orbs = [];    // いぬの 玉
      this.orbId = 1;
      this.evId = 1;
      this.queue = [];
      this.over = null;
      this.names = names;
      this.sides = [0, 1].map(s => ({
        side: s,
        handi: Object.assign({ atk: 0, def: 0, inc: 0, money: 0, farm: 0 }, handi[s] || {}),
        party: parties[s].map(id => NV.UNIT_INDEX[id]).filter(Boolean),
        party0: parties[s].map(id => NV.UNIT_INDEX[id]).filter(Boolean),   // しんか前の デッキ（きろく用）
        castle: NV.CASTLE_INDEX[castles[s]] || NV.CASTLE_INDEX.futsuu,
        ultT: 0,
        fx: { atk: 0, atkT: 0, inc: 0, incT: 0, sale: 0, saleT: 0, saleCd: 1, spdDown: 0, spdDownT: 0, rate: 1, rateT: 0, guard: 0, guardT: 0, lockT: 0, cdUp: 0, cdUpT: 0 },
        fm: { cd: 0, spd: 0, atk: 0, def: 0, bounty: 0, ult: 0, inc: 0 },
        money: C.START_MONEY,
        farm: 0,              // さいふの Lv（0〜7）
        ev: [0, 0],           // 城の とくい 2つの Lv（0〜EV_MAX）
        evo: parties[s].map(() => false),   // しんか ずみの わく
        capBonus: 0,
        incBonus: 0,
        cds: parties[s].map(() => 0),
        autoCd: parties[s].map(() => 0),
        baseHp: hp && hp[s] ? hp[s][0] : C.BASE_HP,
        maxHp: hp && hp[s] ? hp[s][1] : C.BASE_HP,
        mods: { inc: 0, discount: 0, cdBoost: 0, bounty: 1, guard: false, tagDisc: {} },
        ctr: { deaths: 0, disrupt: 0 }, // 値段が かわる キャラ用の カウント（たおれた味方・妨害の数）
        orbN: 0, wish: false,           // いぬ：あつめた 玉の 数・ねがいを かなえられる
        stats: newStats(),
      }));
      for (const s of this.sides) {
        s.money += s.handi.money;
        s.farm = Math.max(0, Math.min(C.FARM.length - 1, s.handi.farm | 0));
        s.stats.maxFarm = s.farm + 1;
      }
      if (adv && adv.init) adv.init(this);
    }

    // ---------- 公開API ----------
    dir(side) { return side === 0 ? -1 : 1; }
    time() { return this.tick / C.TPS; }
    timeLeft() { return Math.max(0, C.TIME_LIMIT - this.time()); }
    cap(side) { const s = this.sides[side]; const c = C.FARM[s.farm].cap + s.capBonus; return this.adv && this.adv.capMul ? Math.round(c * this.adv.capMul(this, side)) : c; }
    // 大豆を ふやす（上限まで。ナパかぶで 上限を こえている 時は へらさない）
    // ちょっきんぎょが 場に いる間は 上限の 何倍かまで ためられる
    moneyMax(side) { const s = this.sides[side]; return this.cap(side) * (s.mods && s.mods.overCap ? s.mods.overCap : 1); }
    capAdd(side, cur, amt) { const cap = this.moneyMax(side); return cur >= cap ? cur : Math.min(cap, cur + amt); }
    incomePerSec(side) {
      const s = this.sides[side];
      const base = C.FARM[s.farm].inc * (1 + s.fm.inc);
      return (base + s.incBonus + s.mods.inc) * (s.fx.incT > 0 ? 1 + s.fx.inc : 1) * (1 + s.handi.inc) * (this.adv && this.adv.incMul ? this.adv.incMul(this, side) : 1);
    }
    ultCharge(side) { return this.sides[side].castle.ult.charge; }
    // ゲージは 200%まで たまる（100%で ひっさつ、200%で 超ひっさつ）
    ultMax(side) { return this.ultCharge(side) * 2; }
    ultReady(side) { return this.sides[side].ultT >= this.ultCharge(side); }
    superReady(side) { return this.sides[side].ultT >= this.ultMax(side) - 1e-6; }
    // 場にいる 数（ひっさつ厨・しゅぎのぶた など）
    countAb(side, type) { let n = 0; for (const u of this.units) if (u.side === side && u.st !== 'die' && NV.ab(u.def, type)) n++; return n; }
    // とうしさき b（0:さいふ 1,2:城の とくい）を まだ 上げられるか
    canInvest(side, b) {
      const s = this.sides[side];
      return b === 0 ? s.farm < C.FARM.length - 1 : b >= 1 && b <= s.castle.ev.length && !!s.castle.ev[b - 1] && (s.ev[b - 1] || 0) < C.EV_MAX;
    }
    investLv(side) { const s = this.sides[side]; return Math.max(0, s.farm + s.ev.reduce((a, v) => a + (v || 0), 0) - (s.evFree || 0)); }
    // つぎの とうしの ねだん（3つ どれでも 同じ。合計Lvで 上がる）。もう どこも 上げられなければ 0
    farmCost(side) {
      let any = false; for (let i = 0; i <= this.sides[side].castle.ev.length; i++) if (this.canInvest(side, i)) { any = true; break; }
      if (!any) return 0;
      // とうし半額：かさねると 1/2 → 1/3 → 1/4（ランク補正ふう）
      return Math.max(1, Math.round(Math.min(C.INVEST_MAX, C.INVEST_STEP * (this.investLv(side) + 1)) * NV.downMul(this.countAb(side, 'cheapInvest'))));
    }
    // ひっさつ技の 数字の 倍率（ひっさつ厨 1体で 2倍、2体で 3倍、3体で 4倍 …さいだい 4倍）
    ultMul(side) { return NV.buffMul(this.countAb(side, 'ultDouble')); }
    // 値段が かわる キャラ（場の なかまの数・たおれた味方・妨害の数で 安くなる）
    costCount(side, a) {
      if (a.by === 'tag') { let n = 0; for (const u of this.units) if (u.side === side && u.st !== 'die' && u.def.tags.includes(a.tag)) n++; return n; }
      if (a.by === 'foes') { let n = 0; for (const u of this.units) if (u.side !== side && u.st !== 'die') n++; return n; }
      if (a.by === 'all') { let n = 0; for (const u of this.units) if (u.st !== 'die') n++; return n; }   // 敵も 味方も ぜんぶ
      if (a.by === 'ult') return Math.floor(Math.min(1, this.sides[side].ultT / this.ultCharge(side)) * 100);
      return this.sides[side].ctr[a.by] || 0;
    }
    baseCost(side, def) {
      const a = NV.ab(def, 'costDown');
      if (!a) return def.cost;
      const n = this.costCount(side, a);
      // need：その数を こえたら ズバッと 安くなる（ほんだせいらい）
      if (a.need != null) return n >= a.need ? a.min : def.cost;
      return Math.max(a.min, def.cost - a.per * n);
    }
    cost(side, def) {
      const s = this.sides[side];
      let disc = Math.max(s.mods.discount, s.fx.saleT > 0 ? s.fx.sale : 0);
      const td = s.mods.tagDisc;
      for (const t in td) if (def.tags.includes(t)) disc = 1 - (1 - disc) * (1 - td[t]);
      return Math.round(this.baseCost(side, def) * (1 - disc) * (this.adv && this.adv.costMul ? this.adv.costMul(this, side, def) : 1));
    }
    // れんだし：味方の 攻撃が 当たるたびに 大豆（1回の 攻撃で 1回。はんい攻撃でも 1回）
    hitGain(u) {
      const s = this.sides[u.side], g = s.mods.hitInc;
      if (!g) return;
      const before = s.money;
      s.money = this.capAdd(u.side, s.money, g);
      s.stats.income += s.money - before;
      s.stats.renda = (s.stats.renda || 0) + (s.money - before);
      s.rendaAcc = (s.rendaAcc || 0) + (s.money - before);
    }
    // 味方が 妨害を 当てた（壊したい会長の カウント）
    disrupted(side, n = 1) { if (n > 0) this.sides[side].ctr.disrupt += n; }
    // 弱体（すでに もっと強い 弱体が かかっていれば そちらを のこす）
    weaken(e, mult, dur) { e.weakM = e.weakT > 0 ? Math.min(e.weakM, mult) : mult; e.weakT = Math.max(e.weakT, dur); }
    // 妨害を うけている（鈍足・停止・弱体・のけぞり中）
    hampered(e) { return e.slowT > 0 || e.stopT > 0 || e.weakT > 0 || e.auraSlowM < 1 || e.st === 'kb'; }
    aliveCount(side) { let n = 0; for (const u of this.units) if (u.side === side && u.st !== 'die') n++; return n; }
    command(side, cmd) { this.queue.push({ side, cmd }); }

    canSummon(side, i) {
      if (this.sides[side].fx.lockT > 0) return false;
      const s = this.sides[side];
      const def = s.party[i];
      if (!def || this.over) return false;
      if (s.cds[i] > 0) return false;
      if (s.money < this.cost(side, def)) return false;
      if (NV.wishy(def) && s.wish) return false; // いぬ・けんけん：ねがいの 時は wish で
      if (NV.ab(def, 'orb')) return true;
      return this.roomFor(side, def);
    }
    // いぬ：玉が そろって ねがいを かなえられる
    canWish(side, i) {
      const s = this.sides[side], def = s.party[i];
      if (!def || this.over || !NV.wishy(def) || !s.wish || s.fx.lockT > 0) return false;
      return s.cds[i] <= 0 && s.money >= this.cost(side, def);
    }
    roomFor(side, def) {
      const sw = NV.ab(def, 'swarm');
      const n = sw ? sw.n : 1;
      if (this.aliveCount(side) + n > C.UNIT_CAP) return false;
      const lim = NV.ab(def, 'limit');
      if (lim) {
        // しんか前と しんか後は おなじ キャラとして かぞえる
        const fam = def.evoFrom || def.id;
        let c = 0; for (const u of this.units) if (u.side === side && u.st !== 'die' && ((u.def._base || u.def).evoFrom || (u.def._base || u.def).id) === fam) c++;
        if (c >= lim.n) return false;
      }
      return true;
    }

    // ---------- 1ステップ ----------
    step() {
      if (this.over) return;
      // ラストスパート：のこり 1ぷんは キャラの 攻撃も 強く なる（せりあいが うごく）
      this.spurtU = this.spurt() > 1 ? 1.3 : 1;
      // コマンド
      const q = this.queue; this.queue = [];
      for (const { side, cmd } of q) this.applyCommand(side, cmd);
      if (this.over) return;
      if (this.adv && this.adv.tick) this.adv.tick(this);
      // ミサイルの 着弾
      if (this.pending.length) {
        const now = this.pending.filter(p => p.at <= this.tick);
        this.pending = this.pending.filter(p => p.at > this.tick);
        for (const p of now) {
          if (p.ult) { this.ult(p.side, p.ult); continue; }   // ガチャ：あとから 出る ひっさつ
          if (p.msg) { this.event({ k: 'advmsg', side: p.side, x: C.BASE_X[p.side], amt: p.msg }); continue; }
          for (const e of this.units) {
            if (e.side === p.side || e.st === 'die' || e.air || Math.abs(e.x - p.x) > p.rad) continue;
            this.damage(e, p.dmg, null, false);
            this.sides[p.side].stats.dmgUnits += p.dmg;
          }
          const en = 1 - p.side;
          if (Math.abs(C.BASE_X[en] - p.x) <= p.rad + 60) { const bd = Math.round(p.dmg * 0.5 * this.spurt()); this.sides[en].baseHp = Math.max(0, this.sides[en].baseHp - bd); this.sides[p.side].stats.dmgBase += bd; }
        }
      }

      // ブラックホール：敵を すいよせて さいごに 大ばくはつ
      if (this.bholes && this.bholes.length) {
        for (const h of this.bholes) {
          h.t += DT;
          for (const e of this.units) {
            if (e.side === h.side || e.st === 'die' || e.air || e.hide) continue;
            const dx = h.x - e.x;
            if (Math.abs(dx) > h.pull) continue;
            const sp = (e.def.tags.includes('big') ? 50 : 240) * DT;
            e.x += Math.sign(dx) * Math.min(Math.abs(dx), sp);
          }
          if (h.t >= h.dur && !h.done) {
            h.done = true;
            for (const e of this.units) {
              if (e.side === h.side || e.st === 'die' || e.air || Math.abs(e.x - h.x) > h.rad) continue;
              this.damage(e, h.dmg, null, false); this.sides[h.side].stats.dmgUnits += h.dmg;
              if (e.st !== 'die' && !this.immune(e, 'knock') && !e.def.tags.includes('big')) this.knockback(e, 260);
            }
            this.event({ k: 'advmsg', side: h.side, x: Math.round(h.x), amt: 67 });
          }
        }
        this.bholes = this.bholes.filter(h => !h.done);
      }

      this.updateMods();

      // 経済
      for (const s of this.sides) {
        // 城が けずられるほど ひっさつ技が たまる（城の 体力1%ぶんで ゲージ C.BASE_ULT%）
        const full = s.castle.ult.charge, top = full * 2;
        if (s.lastBaseHp == null) s.lastBaseHp = s.baseHp;
        const lost = s.lastBaseHp - s.baseHp;
        s.lastBaseHp = s.baseHp;
        if (lost > 0 && s.baseHp > 0) {
          const add = full * lost / s.maxHp * C.BASE_ULT;
          if (s.ultT < top) {
            s.ultT = Math.min(top, s.ultT + add);
            s.baseUltAcc = (s.baseUltAcc || 0) + add / full;
            if (s.baseUltAcc >= 0.05) { this.event({ k: 'ultgain', side: s.side, x: C.BASE_X[s.side], amt: Math.round(s.baseUltAcc * 100) }); s.baseUltAcc = 0; }
          }
        }
        // ピンチ（城の体力35%いか）：演出だけ
        if (!s.pinch && s.baseHp > 0 && s.baseHp < s.maxHp * 0.35) {
          s.pinch = true;
          this.event({ k: 'pinch', side: s.side, x: C.BASE_X[s.side] });
        }
        if (s.ultT < top) s.ultT = Math.min(top, s.ultT + DT * (s.um ? s.um.rate : 1) * (1 + s.fm.ult));
        for (const k of ['atkT', 'incT', 'saleT', 'spdDownT', 'rateT', 'guardT', 'lockT', 'cdUpT']) if (s.fx[k] > 0) s.fx[k] -= DT;
        const inc = this.incomePerSec(s.side) * DT;
        const cap = this.moneyMax(s.side);
        const before = s.money;
        if (s.money < cap) s.money = Math.min(cap, s.money + inc);
        s.stats.income += Math.max(0, s.money - before);
        if (s.rendaAcc > 0 && this.tick % C.TPS === 0) {
          this.event({ k: 'renda', side: s.side, x: s.mods.hitX != null ? s.mods.hitX : C.BASE_X[s.side], amt: Math.round(s.rendaAcc) });
          s.rendaAcc = 0;
        }
        const advCd = this.adv && this.adv.cdMul ? this.adv.cdMul(this, s.side) : 1;
        for (let i = 0; i < s.party.length; i++) {
          if (s.cds[i] > 0) s.cds[i] = Math.max(0, s.cds[i] - DT * advCd * NV.buffMul(s.mods.cdBoost + s.fm.cd + (s.fx.cdUpT > 0 ? s.fx.cdUp : 0)) * (s.fx.saleT > 0 ? s.fx.saleCd : 1));
          if (s.autoCd[i] > 0) s.autoCd[i] -= DT;
        }
      }

      // ユニット
      const list = this.units.slice();
      for (const u of list) this.updateUnit(u);
      this.updateOrbs();
      this.units = this.units.filter(u => !u.dead);

      this.tick++;
      if (this.events.length && this.events[0].t < this.tick - 90) {
        this.events = this.events.filter(e => e.t >= this.tick - 90);
      }
      this.checkEnd();
    }

    applyCommand(side, cmd) {
      if (!cmd) return;
      if (cmd.a === 'sum') this.summon(side, cmd.i | 0);
      else if (cmd.a === 'farm') this.farmUp(side, cmd.b | 0);
      else if (cmd.a === 'evo') this.evolve(side, cmd.i | 0);
      else if (cmd.a === 'surr') this.finish(1 - side, 'surrender');
      else if (cmd.a === 'ult') this.ult(side);
      else if (cmd.a === 'wish') this.wish(side, cmd.i | 0, cmd.c | 0);
      else if (cmd.a === 'mark') this.sides[side].mark = cmd.id == null ? null : +cmd.id; // 暗殺のシャークが ねらう相手
      else if (cmd.a === 'look') this.sides[side].look = cmd.id == null ? null : +cmd.id; // 説明を 見ている キャラ
      else if (this.adv && this.adv.command) this.adv.command(this, side, cmd);
    }

    event(e) { e.id = this.evId++; e.t = this.tick; this.events.push(e); }

    summon(side, i) {
      if (!this.canSummon(side, i)) return false;
      const s = this.sides[side];
      const def = s.party[i];
      const cost = this.cost(side, def);
      s.money -= cost;
      s.cds[i] = def.cd;
      s.stats.spent += cost;
      s.stats.summons++;
      // たおれた数・妨害の数で 安くなる キャラは、出すと カウントが 0に もどる
      const cdn = NV.ab(def, 'costDown');
      if (cdn && cdn.by === 'ult') s.ultT = Math.max(0, s.ultT - this.ultCharge(side)); // ひっさつ厨：ゲージを 100%ぶん つかう
      else if (cdn && cdn.by !== 'tag') s.ctr[cdn.by] = 0;
      // いぬ：キャラでは なく 玉に なって とんでいく
      if (NV.ab(def, 'orb')) { this.throwOrb(side, def); return true; }
      const fresh = this.deploy(side, def);
      if (this.adv && this.adv.afterSummon) this.adv.afterSummon(this, side, i, def);
      // ブチョー：へんせいで 右どなりの キャラの 再生産を すぐ 終わらせる
      const rra = NV.ab(def, 'resetRight');
      if (rra) {
        const j = i + (rra.left ? -1 : 1), nd = s.party[j];
        if (nd) { s.cds[j] = 0; this.event({ k: 'reset', side, x: fresh[0].x, amt: j + 10 * nd.idx }); }
        else this.event({ k: 'reset', side, x: fresh[0].x, amt: 9 });
      }
      return true;
    }

    deploy(side, def) {
      const s = this.sides[side];
      const sw = NV.ab(def, 'swarm');
      const n = sw ? sw.n : 1;
      const d = this.dir(side);
      const fresh = [];
      for (let k = 0; k < n; k++) {
        let x = C.BASE_X[side] - d * k * 26;
        if (def.speed === 0) {
          let c = 0; for (const u of this.units) if (u.side === side && u.def.id === def.id) c++;
          x = C.BASE_X[side] + d * (NV.ab(def, 'baseSnipe') ? 40 : 70 + (c % 3) * 45);
        }
        fresh.push(this.spawn(def, side, x));
      }
      // 超大型の しゅつげき（演出用）
      if (def.tags.includes('big') && def.cost >= 1500) this.event({ k: 'bigin', side, x: fresh[0].x, n: def.idx });
      const wc = NV.ab(def, 'warcry');
      if (wc) {
        for (const u of this.units) if (u.side === side && u.st !== 'die') u.buffs.push({ atk: wc.atk, spd: wc.spd, t: wc.dur });
        this.event({ k: 'warcry', side, x: fresh[0].x });
      }
      const bk = NV.ab(def, 'bank');
      if (bk) {
        s.capBonus += bk.cap; s.incBonus += bk.income;
        this.event({ k: 'bank', side, x: fresh[0].x, amt: bk.cap });
      }
      // 巨大溶岩龍：体力の すくない キャラを 敵も 味方も ぜんぶ たおす
      const mw = NV.ab(def, 'magmaWipe');
      if (mw) {
        let nf = 0, nm = 0;
        for (const v of this.units.slice()) {
          if (v.st === 'die' || fresh.includes(v) || v.hp > mw.hp) continue;
          if (v.side === side) { v.ffKill = true; v.noBounty = true; nm++; } else nf++;
          this.kill(v, v.side === side ? null : fresh[0]);
        }
        this.event({ k: 'magma', side, x: fresh[0].x, amt: nf * 100 + Math.min(99, nm) });
      }
      // 牙のシャーク：いかく（場の 相手 全員の 攻撃ダウン）
      const im = NV.ab(def, 'intimidate');
      if (im) {
        let n = 0;
        for (const v of this.units) {
          if (v.side === side || v.st === 'die' || v.air || this.immune(v, 'weaken')) continue;
          this.weaken(v, im.mult, im.dur); n++;
        }
        this.disrupted(side, n);
        this.event({ k: 'intim', side, x: fresh[0].x, amt: n });
      }
      // いしゃ：味方 ぜんいんの デバフ・状態異常を なおし、しばらく かからなくする
      const cu = NV.ab(def, 'cure');
      if (cu) {
        let n = 0;
        for (const v of this.units) {
          if (v.side !== side || v.st === 'die') continue;
          n += this.cleanse(v);
          v.cureT = cu.dur;
        }
        if (s.fx.spdDownT > 0) { s.fx.spdDownT = 0; n++; }
        this.event({ k: 'cure', side, x: fresh[0].x, amt: n });
      }
      // ネズてん：ひっさつ技の ゲージが まんたんに なる
      // すーぱーいんてりじぇんす：出た しゅんかんから しばらく 再生産 アップ
      const bb = NV.ab(def, 'brainBoost');
      if (bb) { s.fx.cdUp = bb.cd; s.fx.cdUpT = bb.dur; this.event({ k: 'brain', side, x: fresh[0].x, amt: bb.dur }); }
      if (NV.ab(def, 'ultFill')) {
        s.ultT = Math.min(this.ultMax(side), s.ultT + s.castle.ult.charge);   // ネズてん：ひっさつゲージ +100%
        this.event({ k: 'ultfill', side, x: fresh[0].x });
      }
      // おにそいしゅぎのぶた：とうしが タダで 1Lv 上がる
      if (NV.ab(def, 'investUp')) {
        const up = s.farm < C.FARM.length - 1;
        if (up) { s.farm++; s.stats.maxFarm = Math.max(s.stats.maxFarm, s.farm + 1); }
        this.event({ k: 'invest', side, x: fresh[0].x, amt: up ? s.farm + 1 : 0 });
      }
      return fresh;
    }

    // ---------- いぬの 玉 ----------
    throwOrb(side, def) {
      const ob = NV.ab(def, 'orb'), d = this.dir(side);
      const a = C.BASE_X[side] + d * 220, b = C.BASE_X[1 - side] - d * 220;
      const to = a + (b - a) * this.rand();
      const o = { id: this.orbId++, side, from: C.BASE_X[side], to, x: C.BASE_X[side], st: 'fly', t: 0, dur: ob.land, by: null, grace: 0 };
      this.orbs.push(o);
      this.event({ k: 'orbthrow', side, x: C.BASE_X[side], amt: Math.round(to) });
    }
    updateOrbs() {
      if (!this.orbs.length) return;
      const R = 16;
      for (const o of this.orbs) {
        if (o.st === 'fly') {
          o.t += DT; const p = Math.min(1, o.t / o.dur);
          o.x = o.from + (o.to - o.from) * p;
          if (p >= 1) { o.st = 'ground'; o.x = o.to; this.event({ k: 'orbland', side: o.side, x: o.x }); }
          continue;
        }
        if (o.st === 'held') {
          const c = this.units.find(u => u.id === o.by);
          if (!c || c.st === 'die' || c.dead) {
            if (c) o.x = c.x;
            // たおしても かならず おとすとは かぎらない（半分は くだける）
            if (this.rand() < 0.5) { o.st = 'ground'; o.by = null; o.grace = 0.4; this.event({ k: 'orbdrop', side: o.side, x: o.x }); }
            else { o.gone = true; this.event({ k: 'orbbreak', side: o.side, x: o.x }); }
          } else o.x = c.x;
          continue;
        }
        if (o.grace > 0) { o.grace -= DT; continue; }
        // 味方が ふれたら ゲット（さきに しらべる）、敵が ふれたら もっていかれる
        let mine = null, foe = null;
        for (const u of this.units) {
          if (u.st === 'die' || u.air || Math.abs(u.x - o.x) > R) continue;
          if (u.side === o.side) { mine = u; break; }
          if (!foe) foe = u;
        }
        if (mine) {
          o.gone = true;
          this.gainOrb(o.side, o.x, false);
        } else if (foe) {
          o.st = 'held'; o.by = foe.id;
          this.event({ k: 'orbsteal', side: o.side, x: o.x });
        }
      }
      this.orbs = this.orbs.filter(o => !o.gone);
    }
    // 玉を 1こ ゲット（7こで ねがい）。dig：けんけんが ほりあてた
    gainOrb(side, x, dig) {
      const s = this.sides[side];
      if (s.wish) { this.event({ k: 'orbget', side, x: Math.round(x), amt: 7 }); return; }
      s.orbN = Math.min(7, s.orbN + 1);
      this.event({ k: dig ? 'dig' : 'orbget', side, x: Math.round(x), amt: s.orbN });
      if (s.orbN >= 7) { s.wish = true; this.event({ k: 'dragon', side, x: C.BASE_X[side] }); }
    }
    // いぬの ねがい：0 てきを ふきとばせ／1 しろを こわせ／2 なかまを むてきに
    wish(side, i, c) {
      if (!this.canWish(side, i)) return false;
      const s = this.sides[side], def = s.party[i], en = 1 - side, cost = this.cost(side, def);
      s.money -= cost; s.cds[i] = def.cd; s.stats.spent += cost; s.stats.summons++;
      c = clamp(c | 0, 0, 2);
      if (c === 0) {
        for (const e of this.units.slice()) {
          if (e.side === side || e.st === 'die') continue;
          this.damage(e, 3000, null, true, C.KB_DIST * 2.5);
          s.stats.dmgUnits += 3000;
        }
      } else if (c === 1) {
        const dmg = Math.round(this.sides[en].maxHp * 0.35);
        this.sides[en].baseHp = Math.max(0, this.sides[en].baseHp - dmg);
        s.stats.dmgBase += dmg;
      } else {
        for (const u of this.units) {
          if (u.side !== side || u.st === 'die') continue;
          u.hp = u.maxHp; u.healFx = 1.2;
          u.slowT = 0; u.stopT = 0; u.weakT = 0;
          u.buffs.push({ atk: 1, spd: 0.5, t: 20 });
        }
        for (let k = 0; k < s.party.length; k++) if (k !== i) s.cds[k] = 0;
      }
      s.orbN = 0; s.wish = false;
      this.event({ k: 'wish', side, x: C.BASE_X[en], amt: c });
      return true;
    }
    // ナパかぶ：いい 結果が 出る かくりつ（とうしLv・強化・体力で かわる）
    gambleP(u) {
      const s = this.sides[u.side];
      const p = 0.4 + 0.035 * s.farm + 0.25 * (this.atkMult(u) - 1) - 0.2 * (1 - u.hp / u.maxHp);
      return clamp(p, 0.15, 0.85);
    }
    // ナパかぶの 勝負の けっか（大豆は 上限の 3倍まで）
    resolveGamble(u, gb) {
      const s = this.sides[u.side];
      const pg = this.gambleP(u);
      const r1 = this.rand(), r2 = this.rand();
      const good = r1 < pg, big = r2 < (good ? gb.up : gb.down);
      let kind, k = 0;
      const before = s.money;
      if (good) {
        k = big ? 3 : 1 + 2 * this.rand();
        s.money = Math.min(this.cap(u.side) * 3, Math.round(s.money * k));
        kind = big ? 3 : 2;
        if (big) for (const v of this.units) if (v.side === u.side && v.st !== 'die') v.buffs.push({ atk: 1, spd: 0.5, t: 15 });
      } else {
        s.money = 0;
        kind = big ? 0 : 1;
        if (big) for (const v of this.units) {
          if (v.side !== u.side || v.st === 'die') continue;
          v.weakT = Math.max(v.weakT, 12); v.weakM = Math.min(v.weakM === 1 ? 1 : v.weakM, 0.5);
          v.slowT = Math.max(v.slowT, 12); v.slowM = Math.min(v.slowT > 0 && v.slowM < 1 ? v.slowM : 1, 0.6);
        }
      }
      s.stats.income += Math.max(0, s.money - before);
      this.event({ k: 'gamble', side: u.side, x: u.x, amt: kind * 1000 + Math.round(k * 100) });
      u.gbDone = true;
    }
    gambleAct(u, gb, d) {
      const base = C.BASE_X[u.side], s = this.sides[u.side];
      if (u.gbDone) {
        // 勝負が おわったら 城へ かえって いなくなる
        u.back = true; u.st = 'walk';
        u.x -= d * u.def.speed * this.spdMult(u) * DT;
        if ((u.x - base) * d <= 20) { u.dead = true; u.st = 'die'; }
        return;
      }
      if (u.gbT > 0) {
        u.st = 'idle'; u.gbT -= DT;
        if (u.gbT > 0) return;
        this.resolveGamble(u, gb);
        return;
      }
      // 前線の うしろまで すすむ（敵が 近いか、いちばん前の 味方の すこし うしろで とまる）
      let front = 200;
      for (const v of this.units) if (v.side === u.side && v !== u && v.st !== 'die' && !v.air && !NV.ab(v.def._base || v.def, 'gamble')) front = Math.max(front, (v.x - base) * d - 90);
      u.back = false;
      if (this.nearest(u) <= gb.stop || (u.x - base) * d >= front) { u.gbT = gb.time; u.st = 'idle'; this.event({ k: 'gbstart', side: u.side, x: u.x }); return; }
      u.st = 'walk';
      u.x += d * u.def.speed * this.spdMult(u) * DT;
      u.x = clamp(u.x, C.BASE_X[1], C.BASE_X[0]);
    }

    farmUp(side, b = 0) {
      const s = this.sides[side];
      if (!this.canInvest(side, b)) return false;
      const cost = this.farmCost(side);
      if (s.money < cost) return false;
      s.money -= cost;
      let lv;
      if (b === 0) { s.farm++; lv = s.farm + 1; s.stats.maxFarm = Math.max(s.stats.maxFarm, s.farm + 1); }
      else lv = s.ev[b - 1] = (s.ev[b - 1] || 0) + 1;
      s.stats.farmSpent += cost;
      // amt：とうしさき×10 ＋ その Lv（表示用）
      this.event({ k: 'farm', side, lv: b * 10 + lv });
      return true;
    }

    // しんか：大豆を はらうと、その わくは つぎに 出す ぶんから しんか後の すがたに なる（場に いる ぶんは そのまま）
    evoCost(side) { return this.adv && this.adv.evoCost ? this.adv.evoCost(this, side) : C.EVO_COST; }
    canEvolve(side, i) { const s = this.sides[side], d = s.party[i]; return !!d && !s.evo[i] && !!NV.evoOf(d); }
    evolve(side, i) {
      const s = this.sides[side];
      const ec = this.evoCost(side);
      if (this.over || !this.canEvolve(side, i) || s.money < ec) return false;
      s.money -= ec;
      if (this.adv && this.adv.onEvolve) this.adv.onEvolve(this, side);
      const od = s.party[i], nd = NV.evoOf(od);
      const r = od.cd > 0 ? s.cds[i] / od.cd : 0;      // 再生産の のこりは わりあいで ひきつぐ
      s.party[i] = nd; s.evo[i] = true; s.cds[i] = r * nd.cd;
      s.stats.evos = (s.stats.evos || 0) + 1;
      this.event({ k: 'evo', side, x: C.BASE_X[side], amt: i * 1000 + nd.idx });
      return true;
    }

    kbThresholds(def) {
      const hp = def.hp;
      const n = def.kb != null ? def.kb : Math.min(C.KB_MAX_AUTO, Math.floor((hp - 1) / C.KB_STEP));
      const th = [];
      if (def.kb == null && n <= C.KB_MAX_AUTO && n * C.KB_STEP < hp) {
        for (let k = 1; k <= n; k++) th.push(hp - k * C.KB_STEP);
      } else {
        for (let k = 1; k <= n; k++) th.push(hp * (1 - k / (n + 1)));
      }
      return th;
    }

    // カリフラー提督の 銃：てきを カリフラーに かえてしまう
    polymorph(e, intoId) {
      const nd = NV.UNIT_INDEX[intoId];
      if (!nd || e.st === 'die' || e.def.id === intoId || e.cureT > 0 || this.immune(e, 'poly')) return;
      if (!e.origDef) e.origDef = e.def._base || e.def;
      const ratio = e.hp / e.maxHp;
      e.def = nd; e.maxHp = nd.hp; e.hp = Math.max(1, Math.round(nd.hp * ratio));
      e.th = this.kbThresholds(nd).filter(t => t < e.hp); e.kbIdx = 0;
      e.ghost = false; e.infected = -1; e.planted = false; e.charge = 0; e.copyAbs = null; e.atkT = -1; e.evo = 0;
      this.event({ k: 'poly', side: e.side, x: e.x });
    }

    // ブビウマー：ゲージが たまったら 全回復して スイカマーに かくせい
    evoGain(u, amt) {
      const ev = NV.ab(u.def, 'evolve');
      if (!ev || u.st === 'die') return;
      u.evo += amt;
      if (u.evo < 1) return;
      const nd = NV.UNIT_INDEX[ev.into];
      if (!nd) return;
      u.def = nd; u.maxHp = nd.hp; u.hp = nd.hp; u.evo = 0;
      u.th = this.kbThresholds(nd); u.kbIdx = 0;
      u.slowT = 0; u.stopT = 0; u.weakT = 0; u.infected = -1;
      u.st = 'idle'; u.atkT = -1; u.atkCd = 0.6;
      this.event({ k: 'evolve', side: u.side, x: u.x, amt: nd.idx });
    }

    spawn(def, side, x) {
      const hp = def.hp;
      const th = this.kbThresholds(def);
      const u = {
        id: this.nextId++, def, side, x, hp, maxHp: hp, st: 'walk',
        atkCd: 0, atkT: -1, hitsDone: 0, th, kbIdx: 0, kbT: 0, kbFrom: x, kbTo: x, dieT: 0,
        slowT: 0, slowM: 1, stopT: 0, weakT: 0, weakM: 1, buffs: [], auraAtk: 0, auraSpd: 0,
        healT: 0, healFx: 0, kbGrace: 0, packAtk: 0, packSpd: 0, spT: 0, back: false, survived: false, grow: 1, hc: 0, dmg: 0, kills: 0, born: this.tick,
        ghost: !!NV.ab(def, 'ghost'), noBounty: false, dead: false,
        rngMul: 1, rateMul: 1, hpCap: 1, spdX: 1, air: null, charge: 0, planted: false, warped: false, infected: -1,
        auraSlowM: 1, breakM: 1, evo: 0, vulnT: 0, vulnM: 1,
      };
      this.units.push(u);
      // たろうきしゃ：出た しゅんかんから 地球一周（ワープなどに まきこまれない ように すぐ きめる）
      const tp = NV.ab(def, 'trip');
      if (tp && def.speed > 0) { u.tripped = true; u.globe = { ph: 0, t: 0, away: tp.away }; }
      // モノマネ：いちばん近くの味方の とくちょうを コピー
      const cp = NV.ab(def, 'copy');
      if (cp) {
        const best = this.copySource(u, 1e9);
        if (best) { u.copyAbs = copyable(best.def); u.copyArea = best.def.area; u.copyFrom = best.def.idx; u.infected = best.def.idx; }
      }
      if (this.adv && this.adv.onSpawn) this.adv.onSpawn(this, u);
      return u;
    }

    // 戦闘中の 変化（バフ・デバフ・うつされた とくちょう）。説明ウィンドウ用
    detail(id) {
      const u = this.units.find(v => v.id === id && v.st !== 'die');
      if (!u) return null;
      const base = u.def._base || u.def;
      const r2 = v => Math.round(v * 100) / 100;
      const sd = this.sides[u.side];
      let atkBuff = u.auraAtk + u.packAtk + sd.fm.atk + sd.handi.atk + (sd.fx.atkT > 0 ? sd.fx.atk : 0);
      for (const b of u.buffs) atkBuff += b.atk || 0;
      let spdBuff = u.auraSpd + u.packSpd + sd.fm.spd + (u.hasteB || 0);
      for (const b of u.buffs) spdBuff += b.spd || 0;
      const top = v => 1 + v >= NV.BUFF_MAX - 1e-6;   // さいだい（4倍）に たっしている
      return {
        id, hp: Math.round(u.hp), max: Math.round(u.maxHp), cap: r2(u.hpCap),
        atk: r2(NV.buffMul(atkBuff) - 1), spd: r2(NV.buffMul(spdBuff) - 1), rng: r2(u.rngMul), rate: r2(u.rateMul), grow: r2(u.grow),
        top: { atk: top(atkBuff), spd: top(spdBuff), rng: top(u.rngB || 0), rate: top(u.rateB || 0) },
        slow: r2(Math.max(0, u.slowT)), stop: r2(Math.max(0, u.stopT)), weak: r2(Math.max(0, u.weakT)), weakM: r2(u.weakM),
        enemySlow: sd.fx.spdDownT > 0 ? r2(sd.fx.spdDown) : 0,
        xab: u.def.abilities.filter(a => !base.abilities.some(b => b.type === a.type)),
        xarea: !!(u.def.area && !base.area), inf: u.infected,
        carry: u.copyAbs ? u.copyAbs : null, carryArea: !!u.copyArea,
        charge: Math.round(u.charge || 0), survived: !!u.survived,
        gate: u.planted ? { left: Math.max(0, Math.ceil(NV.ab(u.def, 'portal').life - u.portalT)), ok: !!u.gateOk } : null,
        evo: NV.ab(u.def, 'evolve') ? Math.round(Math.min(1, u.evo) * 100) : -1,
        luck: NV.ab(u.def, 'gamble') && !u.gbDone ? Math.round(this.gambleP(u) * 100) : -1,
        behind: !!u.behind,
        vuln: u.vulnT > 0 ? r2(u.vulnM) : 0,
        aslow: u.auraSlowM < 1 ? r2(u.auraSlowM) : 0,
        brk: u.breakM > 1 ? r2(u.breakM) : 0,
      };
    }

    // 暗殺のシャークが ねらう相手（説明ウィンドウで えらんだキャラ）
    markTarget(u) {
      const id = this.sides[u.side].mark;
      if (id == null) return null;
      const t = this.units.find(v => v.id === id && v.st !== 'die' && !v.air && v !== u);
      return t || null;
    }

    // コンボ系キャラの とくしゅな うごき（ふつうの こうげき・いどうの かわりに 動いたら true）
    comboAct(u) {
      // コロシマスヨTV：前線の 手前で とまって、さいふの 大豆で 三脚を 組みたてる
      const tpd = NV.ab(u.def, 'tripod');
      if (tpd) {
        if (!u.bst) {
          if (this.nearest(u) > tpd.plant) return false;
          u.bst = 'build'; u.bp = 0;
          this.event({ k: 'tbuild', side: u.side, x: Math.round(u.x) });
        }
        u.st = 'idle'; u.atkT = -1;
        const s = this.sides[u.side], pay = Math.min(s.money, tpd.rate * DT, tpd.pay - u.bp);
        if (pay > 0) { s.money -= pay; s.stats.spent += pay; u.bp += pay; }
        if (u.bp >= tpd.pay - 0.01) {
          const nd = NV.UNIT_INDEX.sankyaku;
          u.baseDef = u.def; u.def = nd; u.maxHp = nd.hp; u.hp = nd.hp;
          u.th = this.kbThresholds(nd); u.kbIdx = 0; u.bst = 'done';
          this.event({ k: 'tdone', side: u.side, x: Math.round(u.x) });
        }
        return true;
      }
      const def = u.def, d = this.dir(u.side), enemy = 1 - u.side;
      // つれかえる：前線で いちばん 体力の へった 味方を かついで 城へ。ついたら 全回復
      const rs = NV.ab(def, 'rescue');
      if (rs) { this.rescueAct(u, rs, d); return true; }
      const gb = NV.ab(def, 'gamble');
      if (gb) {
        if (NV.ab(def._base || def, 'gamble')) { this.gambleAct(u, gb, d); return true; }
        // ダイズウイルスで うつされた：たたかいながら 1回だけ 勝負する（かえらない）
        if (!u.gbDone) {
          if (!(u.gbT > 0)) { u.gbT = gb.time; this.event({ k: 'gbstart', side: u.side, x: u.x }); }
          else { u.gbT -= DT; if (u.gbT <= 0) { u.gbT = 0; this.resolveGamble(u, gb); } }
        }
      }
      // アホラジ：しばらくすると 近くの味方を つれて とびあがり、相手の前線の 奥に 着地
      const ca = NV.ab(def, 'carry');
      if (ca && ca.shuttle) {
        // 城の前で まつ（のる 味方が くるまで）
        const home = C.BASE_X[u.side] + d * 60;
        if ((u.x - home) * d > 40) { u.air = { to: home, back: true, crow: true }; u.atkT = -1; return true; }
        u.st = 'idle'; u.atkT = -1;
        if (u.restT > 0) { u.restT -= DT; return true; }
        const pass = this.units.filter(v => v !== u && v.side === u.side && v.st !== 'die' && !v.air && !v.behind && !v.globe && v.st !== 'kb' && Math.abs(v.x - u.x) <= ca.radius && !NV.ab(v.def._base || v.def, 'carry') && !NV.ab(v.def, 'portal') && !NV.ab(v.def, 'commute') && !NV.ab(v.def, 'tripod') && !NV.ab(v.def, 'tail') && (v.x - u.x) * d > -ca.radius);
        // のる 味方が きてから すこし まって（あとから くる 味方も いっしょに）とぶ
        if (!pass.length) { u.waitT = 0; return true; }
        u.waitT = (u.waitT || 0) + DT;
        if (u.waitT < ca.after) return true;
        u.waitT = 0;
        let ef = null;
        for (const e of this.units) if (e.side === enemy && e.st !== 'die' && !e.air) { const r = (e.x - u.x) * d; if (r > 0 && (ef === null || r > ef)) ef = r; }
        const maxR = (C.BASE_X[enemy] - u.x) * d - 140;
        const to = Math.max(200, Math.min(ef === null ? 1100 : ef + ca.over, maxR));
        pass.forEach((v, k) => { v.air = { to: u.x + d * (to - 20 - (k % 4) * 22), carrier: false }; v.atkT = -1; });
        u.air = { to: u.x + d * to, carrier: false, crow: true }; u.atkT = -1;
        this.event({ k: 'carry', side: u.side, x: u.x, amt: pass.length });
        return true;
      }
      if (ca && !u.carried && u.age >= ca.after) {
        u.carried = true;
        // 着地点：相手の いちばん奥の キャラより さらに 奥（城の すこし手前まで）
        let ef = null;
        for (const e of this.units) if (e.side === enemy && e.st !== 'die' && !e.air) { const r = (e.x - u.x) * d; if (r > 0 && (ef === null || r > ef)) ef = r; }
        const maxR = (C.BASE_X[enemy] - u.x) * d - 140;
        const to = Math.max(200, Math.min(ef === null ? 1100 : ef + ca.over, maxR));
        // もとから アホラジの キャラは はこばない。ダイズウイルスで うつされた 運び屋は はこべる（ついた先で また とぶ＝連鎖）
        // 動かない キャラ（かねづる・ブロコリー王 など）も はこべる。ついた先で そのまま 仕事する
        const group = this.units.filter(v => v !== u && v.side === u.side && v.st !== 'die' && !v.air && !v.behind && !v.globe && Math.abs(v.x - u.x) <= ca.radius && !NV.ab(v.def._base || v.def, 'carry') && !NV.ab(v.def, 'portal') && !NV.ab(v.def, 'commute'));
        group.forEach((v, k) => { v.air = { to: u.x + d * (to - 20 - (k % 4) * 22), carrier: false }; v.atkT = -1; });
        // もとから アホラジの キャラだけ 着地で たおれる（うつされた 運び屋は たおれない）
        u.air = { to: u.x + d * to, carrier: !!NV.ab(def._base || def, 'carry') }; u.atkT = -1;
        this.event({ k: 'carry', side: u.side, x: u.x, amt: group.length });
        return true;
      }
      // ダイズウイルス：近くの味方に 一定の確率で とくちょうを うつす（ウイルス自身は もたない）
      const cp = NV.ab(def, 'copy');
      if (cp) {
        if (!u.copyAbs) {
          // まだ 何も もっていなければ、はんいの 中で いちばん 近い 味方から コピーする
          const v = this.copySource(u, cp.radius);
          if (v) {
            u.copyAbs = copyable(v.def); u.copyArea = v.def.area; u.copyFrom = v.def.idx; u.infected = v.def.idx;
            this.event({ k: 'infect', side: u.side, x: u.x, amt: 0 });
          }
        }
        u.cpT = (u.cpT || 0) + DT;
        if (u.copyAbs && u.cpT >= cp.every) {
          u.cpT = 0;
          let n = 0;
          for (const v of this.units) {
            if (v === u || v.side !== u.side || v.st === 'die' || v.infected === u.copyFrom || NV.ab(v.def, 'copy') || v.cureT > 0 || Math.abs(v.x - u.x) > cp.radius) continue;
            if (this.rand() >= cp.chance) continue;
            // ちがう ウイルスに うつされたら、前に うつった とくちょうは けして うわがき
            const base = v.def._base || v.def;
            v.def = withAbilities(base, u.copyAbs, u.copyArea); v.infected = u.copyFrom; v.ghost = !!NV.ab(base, 'ghost') || !!NV.ab(v.def, 'ghost'); n++;
          }
          if (n) this.event({ k: 'infect', side: u.side, x: u.x, amt: n });
        }
      }
      // ワープまめ：前線で とまって ポータルになる。城の前の 味方を 前線へ、近づいた敵を こちらの城の前へ
      const pt = NV.ab(def, 'portal');
      if (pt) {
        if (!u.planted) {
          if (this.nearest(u) > pt.plant) return false;
          u.planted = true; u.portalT = u.portalT || 0;
          this.event({ k: 'portal', side: u.side, x: u.x });
        }
        u.st = 'idle';
        // 時間切れで きえる
        u.portalT += DT;
        if (u.portalT >= pt.life) { u.noBounty = true; u.ffKill = true; this.event({ k: 'portalEnd', side: u.side, x: u.x }); this.kill(u, null); return true; }
        // ゲートの まわり（clear 以内）に 相手側の キャラが いると、その側は つかえない
        let mineNear = false, foeNear = false;
        for (const v of this.units) {
          if (v === u || v.st === 'die' || v.air || Math.abs(v.x - u.x) > pt.clear) continue;
          if (v.side === u.side) mineNear = true; else foeNear = true;
        }
        const base = C.BASE_X[u.side];
        // 城の前に 敵が いる 時は 味方は ワープしない（城を まもる）
        let foeAtHome = false;
        for (const v of this.units) if (v.side !== u.side && v.st !== 'die' && !v.air && Math.abs(v.x - base) < 450) { foeAtHome = true; break; }
        u.gateOk = !foeNear && !foeAtHome;
        for (const v of this.units) {
          if (v === u || v.st === 'die' || v.air || v.warped || v.globe || v.def.speed <= 0 || v.st === 'kb') continue;
          if (v.side === u.side) {
            if (!u.gateOk) continue;
            if ((v.age || 0) < 1.5 && Math.abs(v.x - base) <= 140 && (v.x - u.x) * d < -200) { v.x = u.x - d * 30; v.warped = true; v.rooted = false; this.event({ k: 'warp', side: u.side, x: v.x }); }
          } else if (!mineNear && u.portalT >= 3 && Math.abs(v.x - u.x) <= pt.grab) {
            // できてすぐ（3秒）は 敵は つかえない（ワープまめは 足が はやく、ひとりで 先に つくため）
            v.x = base + d * 260; v.warped = true; v.rooted = false; this.event({ k: 'warp', side: v.side, x: v.x });
          }
        }
        return true;
      }
      // ロマン砲：前線の手前で とまり、まわりの味方の 体力を すって ためて だいず砲を うつ
      const rm = NV.ab(def, 'roman');
      if (rm) {
        if (this.nearest(u) > rm.stop) return false;
        u.st = 'idle';
        for (const v of this.units) {
          if (v === u || v.side !== u.side || v.st === 'die' || v.air || Math.abs(v.x - u.x) > rm.radius) continue;
          const room = v.hp - v.maxHp * rm.floor;
          if (room <= 0) continue;
          const take = Math.min(room, v.maxHp * rm.drain * DT);
          v.hp -= take; u.charge += take;
        }
        // 自分の 城の 体力も すう
        {
          const sd = this.sides[u.side], room = sd.baseHp - sd.maxHp * rm.floor;
          if (room > 0) { const take = Math.min(room, sd.maxHp * rm.castle * DT); sd.baseHp -= take; u.charge += take; }
        }
        if (u.charge >= rm.need) {
          const dmg = Math.round(u.charge * rm.dmgRate);
          const rr = Math.min(C.FIELD, rm.range * (u.rngMul || 1));
          u.charge = 0;
          for (const e of this.units) {
            if (e.side === u.side || e.st === 'die' || e.air) continue;
            const r = (e.x - u.x) * d;
            if (r < -40 || r > rr) continue;
            this.damage(e, dmg, u, !this.immune(e, 'knock') && !e.def.tags.includes('big'), 200);
            this.sides[u.side].stats.dmgUnits += dmg; this.credit(u, dmg);
          }
          if ((C.BASE_X[enemy] - u.x) * d <= rr) { const bd = Math.round(dmg / 2 * this.spurt()); this.sides[enemy].baseHp = Math.max(0, this.sides[enemy].baseHp - bd); this.sides[u.side].stats.dmgBase += bd; }
          this.event({ k: 'roman', side: u.side, x: u.x, amt: Math.round(rr) });
        }
        return true;
      }
      return false;
    }

    rescueAct(u, rs, d) {
      const base = C.BASE_X[u.side];
      u.st = 'walk';
      if (u.hold != null) {
        const v = this.units.find(w => w.id === u.hold);
        if (!v || v.st === 'die' || !v.air || v.air.by !== u.id) { u.hold = null; u.back = false; return; }
        // 城へ もどる
        u.back = true;
        u.x -= d * u.def.speed * this.spdMult(u) * rs.carrySpd * DT;
        if ((u.x - base) * d <= 30) {
          u.x = base + d * 30;
          const before = v.hp;
          v.hp = v.maxHp; v.healFx = 1.2;
          v.air = null; v.x = u.x + d * 12; v.st = 'walk'; v.atkT = -1;
          const got = Math.round(v.hp - before);
          this.sides[u.side].stats.healed += got;
          this.event({ k: 'rescue', side: u.side, x: v.x, amt: got });
          u.hold = null; u.back = false; u.rsWait = 0.8;
        } else v.x = u.x;
        return;
      }
      u.back = false;
      if (u.rsWait > 0) { u.rsWait -= DT; return; }
      // いちばん 体力の へった 味方を さがす
      let best = null, br = rs.below;
      for (const v of this.units) {
        if (v === u || v.side !== u.side || v.st === 'die' || v.st === 'kb' || v.air || v.globe || v.def.speed <= 0 || Math.abs(v.x - u.x) > rs.radius) continue;
        if (NV.ab(v.def, 'rescue') || NV.ab(v.def, 'commute') || NV.ab(v.def, 'portal') || NV.ab(v.def, 'carry') || v.planted) continue;
        const r = v.hp / v.maxHp;
        if (r <= br) { br = r; best = v; }
      }
      if (best) {
        u.hold = best.id;
        best.air = { by: u.id }; best.atkT = -1; best.st = 'walk';
        this.event({ k: 'grab', side: u.side, x: u.x });
        return;
      }
      // 前線（いちばん 前の 味方）の すこし うしろまで すすむ。敵の 近くには 出ない
      let front = 150;
      for (const v of this.units) if (v.side === u.side && v !== u && v.st !== 'die' && !v.air && !NV.ab(v.def, 'rescue')) front = Math.max(front, (v.x - base) * d - 50);
      if (this.nearest(u) <= rs.stop || (u.x - base) * d >= front) { u.st = 'idle'; return; }
      u.x += d * u.def.speed * this.spdMult(u) * DT;
      u.x = clamp(u.x, C.BASE_X[1], C.BASE_X[0]);
    }

    // 射程（とおめがねで のびる）
    range(u) { return Math.min(C.FIELD, u.def.range * (u.rngMul || 1)); }

    // 場にいるユニットからの効果
    updateMods() {
      for (const s of this.sides) {
        s.mods = { inc: 0, discount: 0, cdBoost: 0, bounty: 1, guard: false, tagDisc: {}, hitInc: 0, hitX: null, overCap: 0 };
        // 城の とくい（とうしさき）：Lvごとに たしざん
        s.fm = { cd: 0, spd: 0, atk: 0, def: 0, bounty: 0, ult: 0, inc: 0 };
        s.castle.ev.forEach((k, i) => { if (k in s.fm) s.fm[k] += NV.evVal(k, s.ev[i]); });
        // ひっさつ技にも のる 強化（城の 近くの 火力アップ・射程アップ・攻撃速度アップ と 城の 軍備など）
        // （ランク補正ふう：同じ ステータスの アップは たしざんで かさなる。あとで NV.buffMul で 倍率に する）
        s.umB = { atk: s.fm.atk + s.handi.atk + (s.fx.atkT > 0 ? s.fx.atk : 0), rng: 0, rate: 0 };
        // 前線（いちばん前のキャラ）までの距離
        let front = 0;
        for (const u of this.units) if (u.side === s.side && u.st !== 'die') front = Math.max(front, (u.x - C.BASE_X[s.side]) * this.dir(s.side));
        s.front = front;
      }
      for (const u of this.units) {
        const fx = this.sides[u.side].fx;
        u.auraAtk = 0; u.auraSpd = 0; u.packAtk = 0; u.packSpd = 0; u.auraSlowM = 1; u.breakM = 1;
        // 射程・攻撃の はやさ・足の はやさ・体力上限の かさなり（たしざんで ためて、さいごに 倍率へ）
        u.rngB = 0; u.rateB = fx.rateT > 0 ? NV.buffPts(fx.rate) : 0; u.hasteB = 0; u.capP = 0;
        u.kbRes = 0; u.knockP = 0;   // おぶちキンの 熟語（のけぞり むし・のけぞらせ）
      }
      for (const u of this.units) {
        if (u.st === 'die') continue;
        const m = this.sides[u.side].mods;
        for (const a of u.def.abilities) {
          // ひっさつ技への のりは、その キャラの はんいに 自分の 城が 入っている時だけ
          if ((a.type === 'aura' || a.type === 'rangeAura' || a.type === 'rateAura') && Math.abs(u.x - C.BASE_X[u.side]) <= a.radius) {
            const ub = this.sides[u.side].umB;
            if (a.type === 'aura') ub.atk += a.atk || 0;
            else if (a.type === 'rangeAura') ub.rng += NV.buffPts(a.mult);
            else ub.rate += NV.buffPts(a.mult);
          }
          switch (a.type) {
            case 'income': m.inc += a.perSec; break;
            case 'hitIncome': m.hitInc += a.amt; if (m.hitX == null) m.hitX = u.x; break;
            // 同じキャラの効果も 重ねがけ OK
            case 'discount': m.discount = Math.min(0.9, m.discount + a.pct); break;
            case 'cdBoost': m.cdBoost += a.pct; break;
            case 'bountyUp': m.bounty += NV.buffPts(a.mult); break;   // 2体で 3倍、3体で 4倍
            // ほんだせいらい：味方の ラジが 安くなる（かさねると ねびきの のびは へっていく。さいごに わりあいへ）
            case 'tagDiscount': m.tagDisc[a.tag] = (m.tagDisc[a.tag] || 0) + NV.downPts(1 - a.pct); break;
            // ファファファファッ君：まわりの 敵の 足を おそくする
            case 'slowAura':
              for (const v of this.units) {
                if (v.side === u.side || v.st === 'die' || v.air || Math.abs(v.x - u.x) > a.radius || this.immune(v, 'slow')) continue;
                v.auraSlowM = Math.min(v.auraSlowM, a.mult);
              }
              break;
            // 壊したい会長：まわりの 味方が 妨害中の 敵に 大ダメージ
            case 'breakAura':
              for (const v of this.units) {
                if (v.side !== u.side || v.st === 'die' || Math.abs(v.x - u.x) > a.radius) continue;
                v.breakM = Math.max(v.breakM, a.mult);
              }
              break;
            case 'rangeAura': case 'hasteAura': case 'rateAura':
              for (const v of this.units) {
                if (v === u || v.side !== u.side || v.st === 'die' || Math.abs(v.x - u.x) > a.radius) continue;
                if (a.type === 'rangeAura') v.rngB += NV.buffPts(a.mult);
                else if (a.type === 'rateAura') v.rateB += NV.buffPts(a.mult);
                else { v.hasteB += NV.buffPts(a.spd); v.capP += NV.downPts(a.hp); v.auraAtk += a.atk || 0; }
              }
              break;
            case 'era': {
              // おぶちキン：かかげている 熟語で まわりの 味方に 効果（0 平静・1 伐殺・2 鬼大豆）
              const e = u.era | 0;
              for (const v of this.units) {
                if (v.side !== u.side || v.st === 'die' || Math.abs(v.x - u.x) > a.radius) continue;
                if (e === 0) { v.rngB += NV.buffPts(1.5); v.kbRes = Math.max(v.kbRes, 0.5); }
                else if (e === 1) { v.rngB += NV.buffPts(0.75); v.knockP = Math.max(v.knockP, 0.25); }
                else { v.kbRes = Math.max(v.kbRes, 0.5); v.knockP = Math.max(v.knockP, 0.25); }
              }
              break;
            }
            case 'overCap': m.overCap = Math.max(m.overCap, a.mult); break;
            case 'guardMoney': {
              const dist = (u.x - C.BASE_X[u.side]) * this.dir(u.side);
              if (this.sides[u.side].front - dist <= 200) m.guard = true;
              break;
            }
            case 'pack': {
              let n = 0;
              for (const v of this.units) {
                if (v === u || v.side !== u.side || v.st === 'die' || Math.abs(v.x - u.x) > a.radius) continue;
                // same：同じ とくちょう（なかまで 強くなる）を もつ 味方を かぞえる（ウイルスで うつった 味方も）
                if (a.same ? NV.ab(v.def, 'pack') && NV.ab(v.def, 'pack').same : v.def.tags.includes(a.tag)) n++;
              }
              n = Math.min(a.max, n);
              u.packAtk = n * (a.atk || 0); u.packSpd = n * (a.spd || 0);
              break;
            }
            case 'aura':
              for (const v of this.units) {
                if (v.side !== u.side || v.st === 'die' || Math.abs(v.x - u.x) > a.radius) continue;
                v.auraAtk += a.atk || 0;
                v.auraSpd += a.spd || 0;
              }
              break;
            case 'healAura':
              u.healT += DT;
              if (u.healT >= a.every) {
                u.healT -= a.every;
                let list = this.units.filter(v => v.side === u.side && v.st !== 'die' && Math.abs(v.x - u.x) <= a.radius && v.hp < v.maxHp * (v.hpCap || 1));
                if (a.max) list = list.sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp).slice(0, a.max);
                for (const v of list) {
                  // いやしまめを かさねると 2体目からは 効果が 半分ずつ へる
                  v.healN = (v.healWin > 0) ? (v.healN || 0) + 1 : 0;
                  v.healWin = a.every;
                  const h = Math.min(a.amt * Math.pow(0.5, v.healN), v.maxHp * (v.hpCap || 1) - v.hp);
                  if (h <= 0) continue;
                  v.hp += h; v.healFx = 0.5;
                  this.sides[u.side].stats.healed += h;
                }
              }
              break;
          }
        }
      }
      // ためた ぶんを 倍率に（さいだい 4倍）
      for (const u of this.units) {
        u.rngMul = NV.buffMul(u.rngB); u.rateMul = NV.buffMul(u.rateB);
        u.hpCap = NV.downMul(u.capP); u.spdX = NV.buffMul(u.hasteB);
      }
      for (const s of this.sides) {
        s.um = { atk: NV.buffMul(s.umB.atk), rng: NV.buffMul(s.umB.rng), rate: NV.buffMul(s.umB.rate) };
        for (const t in s.mods.tagDisc) s.mods.tagDisc[t] = 1 - NV.downMul(s.mods.tagDisc[t]);
      }
    }

    atkMult(u) {
      const sd = this.sides[u.side];
      // 攻撃アップは ぜんぶ たしざんで かさなる（さいだい 4倍）
      let b = u.auraAtk + u.packAtk + sd.fm.atk + sd.handi.atk + (sd.fx.atkT > 0 ? sd.fx.atk : 0);
      for (const f of u.buffs) b += f.atk || 0;
      let m = NV.buffMul(b) * (this.spurtU || 1);
      if (u.weakT > 0) m *= u.weakM;
      // もってけてけ：大豆を はらえなかった 攻撃は よわい
      if (u.unpaid) { const pa = NV.ab(u.def, 'payAtk'); if (pa) m *= pa.weak; }
      if (this.adv && this.adv.atkMul) m *= this.adv.atkMul(this, u);
      return m * u.grow;
    }
    spdMult(u) {
      const sd = this.sides[u.side];
      // 足の はやさアップも たしざんで かさなる（いちばんやりの 2倍も 「+100%」として 足す。さいだい 4倍）
      let b = u.auraSpd + u.packSpd + sd.fm.spd + (u.hasteB || 0);
      for (const f of u.buffs) b += f.spd || 0;
      let m = NV.buffMul(b);
      m *= Math.min(u.slowT > 0 ? u.slowM : 1, u.auraSlowM || 1);
      if (sd.fx.spdDownT > 0 && !(u.cureT > 0)) m *= 1 - sd.fx.spdDown;
      if (this.adv && this.adv.spdMul) m *= this.adv.spdMul(this, u);
      return m;
    }
    immune(u, what) {
      // いしゃの まもり：デバフ・状態異常・ふっとばし に かからない
      if (u.cureT > 0 && (what === 'slow' || what === 'stop' || what === 'weaken' || what === 'knock' || what === 'poly')) return true;
      const im = NV.ab(u.def, 'immune'); return !!(im && im.list.includes(what));
    }
    // いしゃ：デバフと 状態異常を なおす（うつされた とくちょう・カリフラー化も もどす）
    cleanse(v) {
      let n = 0;
      if (v.slowT > 0 || v.stopT > 0 || v.weakT > 0 || v.vulnT > 0 || v.auraSlowM < 1) n++;
      v.slowT = 0; v.slowM = 1; v.stopT = 0; v.weakT = 0; v.weakM = 1; v.vulnT = 0; v.vulnM = 1; v.auraSlowM = 1;
      if (v.origDef && v.def !== v.origDef) {
        const od = v.origDef, ratio = v.hp / v.maxHp;
        v.def = od; v.maxHp = od.hp; v.hp = Math.max(1, Math.round(od.hp * ratio));
        v.th = this.kbThresholds(od).filter(t => t < v.hp); v.kbIdx = 0; v.atkT = -1;
        v.origDef = null; n++;
      }
      if (v.def._base && v.infected >= 0) {
        v.def = v.def._base; v.infected = -1; v.ghost = !!NV.ab(v.def, 'ghost'); n++;
      }
      return n;
    }

    // e が u から見てどれだけ前にいるか。すりぬけてきた敵は後ろにいても「ふりむいて」攻撃できる
    rel(u, e, d) { const r = (e.x - u.x) * d; return e.ghost && r < 0 ? -r : r; }

    // 前方でいちばん近い敵（ユニット or 本拠地）までの距離
    // ダイズウイルスが コピーする あいて：いちばん 近い 味方（コピーできる とくちょうが ある キャラだけ）
    copySource(u, radius) {
      let best = null, bd = 1e9;
      for (const v of this.units) {
        if (v === u || v.side !== u.side || v.st === 'die' || v.hide || NV.ab(v.def, 'copy')) continue;
        const dd = Math.abs(v.x - u.x);
        if (dd > radius || dd >= bd) continue;
        if (!copyable(v.def).length && !v.def.area) continue;
        best = v; bd = dd;
      }
      return best;
    }
    // コロシマスヨTVの 三脚が たおれる。fwd：敵の ほうへ（こわれた）／ 味方の ほうへ（組みたて中に 攻撃された）
    tripodFall(u, fwd) {
      const ab = NV.ab(NV.UNIT_INDEX.sankyaku, 'tripodDone');
      const d = this.dir(u.side) * (fwd ? 1 : -1);
      u.bst = 'fell';
      this.event({ k: 'tfall', side: u.side, x: Math.round(u.x), amt: fwd ? 1 : 0 });
      for (const v of this.units) {
        if (v === u || v.st === 'die' || v.air || v.hide) continue;
        if (fwd ? v.side === u.side : v.side !== u.side) continue;
        const t = (v.x - u.x) * d;
        if (t < -20 || t > ab.len) continue;
        this.damage(v, fwd ? ab.dmg : ab.back, null, !this.immune(v, 'knock'), C.KB_DIST);
      }
    }

    // たろうきしゃ：0 うしろへ 走りさる → 1 地球一周（場に いない）→ 2 あいての 城の うしろから 城の 前へ
    tripAct(u) {
      // 画面の はし（ステージの 外）まで ちゃんと 走って いく。どの 画面の はばでも 見えなく なる くらい 外へ
      const T = u.globe, d = this.dir(u.side), sp = Math.max(40, u.def.speed) * 2 * DT;
      const ownEdge = d < 0 ? C.FIELD : 0, foeEdge = d < 0 ? 0 : C.FIELD;
      if (!NV.ab(u.def, 'trip') && !u.advTrip) { u.globe = null; u.air = null; u.hide = false; u.back = false; return false; }
      u.atkT = -1; u.st = 'walk';
      if (T.ph === 0) {
        u.back = true; u.x -= d * sp;
        if ((u.x - ownEdge) * -d > 400) { T.ph = 1; T.t = 0; u.air = { trip: true }; u.hide = true; this.event({ k: 'tripout', side: u.side, x: Math.round(C.BASE_X[u.side]), amt: u.advTrip ? 1 : 0 }); }
        return true;
      }
      if (T.ph === 1) {
        T.t += DT;
        if (T.t >= T.away) { T.ph = 2; u.hide = false; u.x = foeEdge + d * 350; this.event({ k: 'tripin', side: u.side, x: Math.round(C.BASE_X[1 - u.side]), amt: u.advTrip ? 1 : 0 }); }
        return true;
      }
      u.back = true; u.air = { trip: true }; u.x -= d * sp;
      const goal = C.BASE_X[1 - u.side] - d * 70;
      if ((u.x - goal) * -d >= 0) { u.x = goal; u.globe = null; u.air = null; u.back = false; }
      return true;
    }

    // とびこえ：敵に ぶつかった ときに たまに 前線の かたまりを とびこえる（城は こえない）
    tryLeap(u, lp, r) {
      if ((u.leapCd || 0) > 0) return false;
      u.leapCd = lp.cd;
      const d = this.dir(u.side), eb = C.BASE_X[1 - u.side];
      if ((eb - u.x) * d <= r + 40) return false;               // 目の前が 城
      if (this.rand() >= lp.chance) return false;
      let far = r;
      for (const e of this.units) {
        if (e.side === u.side || e.st === 'die' || e.air) continue;
        const rr = this.rel(u, e, d);
        if (rr >= r && rr <= r + lp.over) far = Math.max(far, rr);
      }
      let to = u.x + d * (far + 60);
      const lim = eb - d * 60;
      if ((to - lim) * d > 0) to = lim;
      if ((to - u.x) * d <= 40) return false;
      u.air = { to, carrier: false }; u.atkT = -1; u.st = 'walk';
      this.event({ k: 'leap', side: u.side, x: Math.round(u.x) });
      return true;
    }

    nearest(u) {
      const d = this.dir(u.side);
      const enemy = 1 - u.side;
      let best = (C.BASE_X[enemy] - u.x) * d;
      if (!u.ghost) {
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die' || e.air) continue;
          const r = this.rel(u, e, d);
          if (r >= -BACK && r < best) best = r;
        }
      }
      return best;
    }

    updateUnit(u) {
      if (u.healWin > 0) u.healWin -= DT;
      if (u.hpCap < 1 && u.st !== 'die' && u.hp > u.maxHp * u.hpCap) u.hp = Math.max(1, u.maxHp * u.hpCap);
      if (u.slowT > 0) u.slowT -= DT;
      if (u.weakT > 0) u.weakT -= DT;
      if (u.vulnT > 0) { u.vulnT -= DT; if (u.vulnT <= 0) u.vulnM = 1; }
      if (u.healFx > 0) u.healFx -= DT;
      if (u.kbGrace > 0) u.kbGrace -= DT;
      if (u.leapCd > 0) u.leapCd -= DT;
      // おぶちキン：きまった 時間ごとに 熟語が かわる（平静・伐殺・たまに 鬼大豆）
      const era = NV.ab(u.def, 'era');
      if (era && u.st !== 'die') {
        u.eraT = (u.eraT || 0) + DT;
        if (u.eraT >= era.every) {
          u.eraT = 0;
          const r = this.rand();
          u.era = r < 0.1 ? 2 : r < 0.55 ? 0 : 1;
          this.event({ k: 'era', side: u.side, x: Math.round(u.x), amt: u.era });
        }
      }
      // いしゃの まもり中は デバフ・状態異常が つかない
      if (u.cureT > 0) { u.cureT -= DT; u.slowT = 0; u.stopT = 0; u.weakT = 0; u.vulnT = 0; u.vulnM = 1; u.auraSlowM = 1; }
      if (u.buffs.length) { for (const b of u.buffs) b.t -= DT; u.buffs = u.buffs.filter(b => b.t > 0); }
      if (u.giantT > 0) u.giantT -= DT;

      if (u.st === 'die') {
        u.dieT -= DT;
        const p = 1 - Math.max(0, u.dieT) / C.DIE_TIME;
        u.x = u.kbFrom + (u.kbTo - u.kbFrom) * Math.min(1, p * 1.6);
        if (u.dieT <= 0) u.dead = true;
        return;
      }
      // たろうきしゃ：出ると うしろへ 走りさる（地球一周）。コピーで うつされた キャラも 1回だけ
      if (!u.tripped && !u.air && !u.behind && !u.planted && u.st !== 'kb' && u.def.speed > 0) {
        const tp = NV.ab(u.def, 'trip');
        if (tp) { u.tripped = true; u.rooted = false; u.globe = { ph: 0, t: 0, away: tp.away }; }
      }
      if (u.globe && this.tripAct(u)) return;
      // アホラジに つれられて 空を とんでいる
      // 城の うらに いる：うごかない・こうげきしない
      if (u.behind) { u.st = 'idle'; u.atkT = -1; return; }
      if (u.air && u.air.by != null) {
        // つれかえるに はこばれている（カエルが いなくなったら その場に おちる）
        const c = this.units.find(w => w.id === u.air.by);
        u.st = 'walk'; u.atkT = -1;
        if (!c || c.st === 'die' || c.hold !== u.id) { u.air = null; this.event({ k: 'land', side: u.side, x: u.x }); }
        else u.x = c.x;
        return;
      }
      if (u.air) {
        const d = this.dir(u.side), dd = u.air.back ? -d : d;   // back：カラスが 城へ もどる
        u.st = 'walk'; u.atkT = -1; if (u.air.crow) u.back = !!u.air.back;
        u.x += dd * 560 * DT;
        if ((u.x - u.air.to) * dd >= 0) {
          u.x = u.air.to;
          const carrier = u.air.carrier;
          // カラス：おろしたら すぐ 城へ もどる ／ 城に ついたら まつ
          if (u.air.crow) {
            if (u.air.back) { u.air = null; u.back = false; u.waitT = 0; u.restT = (NV.ab(u.def, 'carry') || {}).rest || 0; this.event({ k: 'land', side: u.side, x: u.x }); }
            else { this.event({ k: 'land', side: u.side, x: u.x }); u.air = { to: C.BASE_X[u.side] + d * 60, back: true, crow: true }; }
            return;
          }
          u.air = null;
          this.event({ k: 'land', side: u.side, x: u.x });
          // あいての 城を とびこえた：城の うらで まつ（たたかわないが、場に いる間の とくちょうは 効く）
          const eb = C.BASE_X[1 - u.side];
          if (!carrier && (u.x - eb) * d > 0) {
            u.behind = true; u.carried = true;
            u.x = clamp(eb + d * (25 + (u.id % 5) * 22), 10, C.FIELD - 10);
            this.event({ k: 'behind', side: u.side, x: u.x });
          }
          if (carrier) { u.noBounty = true; u.ffKill = true; this.event({ k: 'kujiki', side: u.side, x: u.x }); this.kill(u, null); }
        }
        return;
      }
      if (u.st === 'kb') {
        u.kbT -= DT;
        const p = 1 - Math.max(0, u.kbT) / C.KB_TIME;
        const e = 1 - (1 - p) * (1 - p);
        u.x = u.kbFrom + (u.kbTo - u.kbFrom) * e;
        if (u.kbT <= 0) u.st = 'walk';
        return;
      }
      if (u.stopT > 0) { u.stopT -= DT; return; }
      if (u.atkCd > 0) u.atkCd -= DT * u.rateMul;

      const def = u.def;
      u.age = (u.age || 0) + DT;
      // コンボ系の とくしゅな うごき
      if (this.comboAct(u)) return;
      const sp = NV.ab(def, 'spawner');
      if (sp) {
        u.spT += DT;
        const need = u.spawned ? sp.every : (sp.first != null ? sp.first : sp.every);
        if (u.spT >= need) {
          const cd = NV.UNIT_INDEX[sp.unit];
          if (cd && this.aliveCount(u.side) < C.UNIT_CAP) {
            u.spT = 0; u.spawned = true;
            let n = sp.n || 1;
            if (sp.max) { let have = 0; for (const v of this.units) if (v.side === u.side && v.st !== 'die' && v.def.id === cd.id) have++; n = Math.min(n, sp.max - have); }
            for (let k = 0; k < n && this.aliveCount(u.side) < C.UNIT_CAP; k++) this.spawn(cd, u.side, u.x + this.dir(u.side) * (8 + k * 18)).summoned = true;
            if (n > 0) this.event({ k: 'spawn', side: u.side, x: u.x });
          }
        }
      }
      if (NV.ab(def, 'commute')) { this.commute(u); return; }
      if (u.atkT >= 0) {
        u.atkT += DT * u.rateMul;
        const mh = NV.ab(def, 'multiHit');
        const nh = mh ? mh.n : 1;
        while (u.hitsDone < nh && u.atkT >= def.pre + u.hitsDone * HIT_GAP && u.st !== 'die') {
          u.hitsDone++;
          this.doHit(u, u.hitsDone === nh && nh > 1 ? nh : 0);
          if (NV.ab(def, 'kamikaze')) { this.vanish(u); return; }
        }
        if (u.st !== 'atk') return;
        const end = Math.min(def.rate * 0.9, def.pre + (nh - 1) * HIT_GAP + 0.3);
        if (u.atkT >= end && u.hitsDone >= nh) { u.atkT = -1; u.st = 'idle'; }
        return;
      }

      const r = this.nearest(u);
      const as = NV.ab(def, 'assassin');
      // 前に出る：射程が 長くても 敵の 目の前まで 歩く
      const fr = NV.ab(def, 'front');
      const inRange = (fr ? r <= Math.min(fr.stop, this.range(u)) : r <= this.range(u)) || (as && this.markTarget(u));
      // すわりこみ：前線で 止まったら その場に すわる。まわりに 敵が いなく なって 1.5秒 たったら 立ちあがって 前へ すすむ
      if (u.rooted) {
        if (inRange) u.rootIdle = 0; else u.rootIdle = (u.rootIdle || 0) + DT;
        if (u.rootIdle < 1.5) {
          if (inRange && def.attacks && u.atkCd <= 0) { u.st = 'atk'; u.atkT = 0; u.hitsDone = 0; u.atkCd = def.rate; }
          else u.st = 'idle';
          return;
        }
        u.rooted = false; u.rootIdle = 0;
      }
      if (inRange && NV.ab(def, 'root')) u.rooted = true;
      // けんけん：前線で 止まったら ほる（玉が そろっている 間は おやすみ）
      const dg = NV.ab(def, 'dig');
      u.digging = !!(dg && (inRange || u.digT > 0) && !this.sides[u.side].wish);
      if (u.digging) {
        u.st = 'idle';
        u.digT = (u.digT || 0) + DT * (u.rateMul || 1);
        if (u.digT >= dg.every * def.rate) { u.digT = 0; this.gainOrb(u.side, u.x, true); }
        return;
      }
      if (inRange) {
        const lp = NV.ab(def, 'leap');
        if (lp && this.tryLeap(u, lp, r)) return;
        if (def.attacks && u.atkCd <= 0) {
          u.st = 'atk'; u.atkT = 0; u.hitsDone = 0; u.atkCd = def.rate;
        } else {
          u.st = 'idle';
        }
      } else if (def.speed > 0) {
        const d = this.dir(u.side);
        let nx = u.x + d * def.speed * this.spdMult(u) * DT;
        const tl = NV.ab(def, 'tail');
        if (tl) {
          // 味方の いちばん前（自分 以外）より tl.gap うしろまでしか すすまない。味方が いなければ 城の 前で まつ
          let fr = C.BASE_X[u.side] + d * 120;
          for (const v of this.units) if (v !== u && v.side === u.side && v.st !== 'die' && !v.air && !v.behind && !v.hide && !NV.ab(v.def, 'tail') && (v.x - fr) * d > 0) fr = v.x;
          const lim = fr - d * tl.gap;
          if ((nx - lim) * d > 0) nx = (u.x - lim) * d > 0 ? u.x : lim;
        }
        u.st = nx === u.x ? 'idle' : 'walk';
        u.x = clamp(nx, C.BASE_X[1], C.BASE_X[0]);
      } else {
        u.st = 'idle';
      }
    }

    // シャチョー：前線と本拠地をいったりきたり
    commute(u) {
      const d = this.dir(u.side), base = C.BASE_X[u.side];
      const a = NV.ab(u.def, 'commute');
      const dist = (u.x - base) * d;
      const sp = u.def.speed * this.spdMult(u) * DT;
      u.st = 'walk';
      if (!u.back) {
        let front = 0;
        for (const v of this.units) if (v.side === u.side && v !== u && v.st !== 'die' && !NV.ab(v.def, 'commute')) front = Math.max(front, (v.x - base) * d);
        const turnAt = clamp(front, 700, 1100);
        u.trip = Math.max(u.trip || 0, dist);
        if (dist >= turnAt || this.nearest(u) < 260) u.back = true;
        else u.x += d * sp;
      } else {
        u.x -= d * sp;
        if ((u.x - base) * d <= 20) {
          u.x = base + d * 20; u.back = false;
          // 遠くまで歩いたほど たくさん かせぐ（城の近くで 往復しても ほとんど もうからない）
          const k = clamp(((u.trip || 0) - 200) / 900, 0, 1);
          const got = Math.round(a.amt * k / 5) * 5;
          u.trip = 0;
          if (got > 0) {
            const s = this.sides[u.side];
            const before = s.money;
            s.money = this.capAdd(u.side, s.money, got);
            s.stats.income += s.money - before;
            this.event({ k: 'commute', side: u.side, x: u.x, amt: got });
          }
        }
      }
      u.x = clamp(u.x, C.BASE_X[1], C.BASE_X[0]);
    }

    takeMoney(fromSide, amt) {
      const vs = this.sides[fromSide];
      if (vs.mods.guard) return 0;
      const n = Math.min(Math.floor(vs.money), amt);
      if (n > 0) vs.money -= n;
      return Math.max(0, n);
    }

    doHit(u, multiDone) {
      const def = u.def;
      const d = this.dir(u.side);
      const enemy = 1 - u.side;
      const ld = NV.ab(def, 'ld');
      const lo = ld ? ld.min : -BACK;
      const hi = this.range(u);
      const baseR = (C.BASE_X[enemy] - u.x) * d;
      const baseIn = baseR >= lo && baseR <= hi;
      if (NV.ab(def, 'assassin')) {
        // 暗殺のシャーク：えらんだ相手（敵でも味方でも）か、前線の敵を ねらいうち
        let t = this.markTarget(u);
        if (!t) {
          let bd = 1e9;
          for (const e of this.units) {
            if (e.side === u.side || e.st === 'die' || e.air) continue;
            const r = (e.x - u.x) * d;
            if (r >= -BACK && r <= hi && r < bd) { bd = r; t = e; }
          }
        }
        if (t) {
          if (t.side === u.side && t.hp <= def.atk * this.atkMult(u)) { t.noBounty = true; t.ffKill = true; }
          this.hitUnit(u, t);
          this.event({ k: 'shot', side: u.side, x: u.x, amt: Math.round(t.x) });
          this.hitGain(u);
        }
        u.hc++;
        return;
      }
      const sn = NV.ab(def, 'baseSnipe');
      if (sn && sn.rock) {
        // バカパン：岩の 大きさ（小・中・大）と 落ちる 場所は ランダム。城の 近くに 落ちれば 城に 当たる
        const aim = this.adv && this.adv.snipeAt ? this.adv.snipeAt(this, u) : null;   // アドベンチャー：ねらう 場所
        const eb = aim != null ? aim : C.BASE_X[enemy], ed = this.dir(enemy);
        const r0 = this.rand(), size = r0 < 0.4 ? 1 : r0 < 0.8 ? 2 : 3;
        const mul = [0, 0.5, 1, 1.6][size], rad = [0, 60, 80, 110][size];
        const off = (aim != null ? 0.35 : 1) * sn.spread * Math.pow(this.rand(), 3);          // 城の 近くに 落ちやすい
        const lx = eb + ed * off;
        const dmg = this.baseDamage(u) * mul;
        let hitCastle = aim == null && off <= 90;
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die' || e.air || e.behind || Math.abs(e.x - lx) > rad) continue;
          if ((e.age || 0) < sn.safe) continue;                     // 出てきた ばかりの 敵は まもられる
          this.damage(e, Math.round(dmg * 0.6), u, false);
          this.sides[u.side].stats.dmgUnits += Math.round(dmg * 0.6);
        }
        if (hitCastle) {
          const s2 = this.sides[enemy], bd = Math.round(dmg * this.spurt());
          s2.baseHp = Math.max(0, s2.baseHp - bd);
          this.sides[u.side].stats.dmgBase += bd; this.credit(u, bd);
          if (bd >= 300) this.event({ k: 'bighit', side: u.side, x: eb, amt: bd, base: 1 });
        }
        this.hitGain(u);
        u.hc++;
        // つぎの 岩までの 時間も すこし ばらばらに
        u.atkCd = (u.atkCd || def.rate) + (this.rand() - 0.5) * 2;   // 6〜8秒
        this.event({ k: 'snipe', side: u.side, x: lx, amt: size + (hitCastle ? 10 : 0) });
        return;
      }
      if (sn && sn.area) {
        // バカパン：大岩は かならず 本拠地に 当たり、本拠地の まわりの 敵 全員も まきこむ
        const eb = C.BASE_X[enemy];
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die' || e.air || Math.abs(e.x - eb) > sn.guard) continue;
          this.hitUnit(u, e);
        }
        this.hitBase(u, enemy);
        this.hitGain(u);
        u.hc++;
        this.event({ k: 'snipe', side: u.side, x: eb + d * 40, amt: 1 });
        return;
      }
      if (sn) {
        const eb = C.BASE_X[enemy];
        let g = null, gd = 1e9;
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die') continue;
          const dd = Math.abs(e.x - eb);
          if (dd <= sn.guard && dd < gd) { g = e; gd = dd; }
        }
        if (g) this.hitUnit(u, g); else this.hitBase(u, enemy);
        this.hitGain(u);
        u.hc++;
        this.event({ k: 'snipe', side: u.side, x: g ? g.x : eb + d * 40 });
        return;
      }
      // だいてんしの ひとりごと（ときどき）
      if (def.mutter && this.rand() < def.mutter.chance) this.event({ k: 'mutter', side: u.side, x: Math.round(u.x), amt: def.idx });
      // ガブリえる：場で いちばん 高い（コスト）敵に 空から かみなり
      const jd = NV.ab(def, 'judge');
      if (jd && !u.ghost) {
        let g = null;
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die' || e.air || e.hide) continue;
          if (!g || e.def.cost > g.def.cost || (e.def.cost === g.def.cost && e.hp > g.hp)) g = e;
        }
        if (g) {
          this.hitUnit(u, g, jd.pct);
          this.event({ k: 'judge', side: u.side, x: Math.round(g.x) });
          this.hitGain(u); u.hc++;
          return;
        }
      }
      let targets = [];
      if (!u.ghost) {
        for (const e of this.units) {
          if (e.side === u.side || e.st === 'die' || e.air) continue;
          const r = this.rel(u, e, d);
          if (r >= lo && r <= hi) targets.push({ e, r });
        }
      }
      // もってけてけ：攻撃の たびに 大豆を はらう（はらえないと よわい）
      const pay = NV.ab(def, 'payAtk');
      if (pay && (targets.length || baseIn)) {
        const ps = this.sides[u.side];
        u.unpaid = ps.money < pay.cost;
        if (!u.unpaid) { ps.money -= pay.cost; ps.stats.spent += pay.cost; this.event({ k: 'pay', side: u.side, x: Math.round(u.x), amt: pay.cost }); }
      }
      // ちょっきー：さけぶ
      if (NV.ab(def, 'shout') && (targets.length || baseIn)) this.event({ k: 'shout', side: u.side, x: Math.round(u.x), amt: def.idx });
      if (!def.area) {
        let best = null;
        // かばう：射程の 中に かばう キャラが いれば そちらを ねらう
        const tt = targets.filter(t => NV.ab(t.e.def, 'taunt'));
        const far = NV.ab(def, 'farTarget');
        for (const t of tt.length ? tt : targets) if (!best || (far ? t.r > best.r : t.r < best.r)) best = t;
        if (baseIn && (!best || (!far && !tt.length && baseR <= best.r))) { targets = []; best = null; }
        if (best && far && best.r > 200) this.event({ k: 'shot', side: u.side, x: u.x, amt: Math.round(best.e.x) });
        targets = best ? [best] : [];
        if (!best && !baseIn) return;
        if (best) this.hitUnit(u, best.e);
        else this.hitBase(u, enemy);
      } else {
        if (!targets.length && !baseIn) return;
        for (const t of targets) this.hitUnit(u, t.e);
        if (baseIn) this.hitBase(u, enemy);
        // じばく：近くの味方も まきぞえ（半分のダメージ）
        if (NV.ab(def, 'kamikaze')) {
          const cx = u.x + d * (hi / 2), rad = hi / 2 + 60, ff = Math.round(def.atk * this.atkMult(u) * 0.5);
          let hit = false;
          for (const v of this.units) {
            if (v.side !== u.side || v === u || v.st === 'die' || Math.abs(v.x - cx) > rad) continue;
            if (ff >= v.hp) { v.noBounty = true; v.ffKill = true; }
            this.damage(v, ff, null, false);
            hit = true;
          }
          if (hit) this.event({ k: 'ff', side: u.side, x: cx });
        }
      }
      this.hitGain(u);
      u.hc++;
      const st = NV.ab(def, 'steal');
      if (st && !st.onKill && baseIn) {
        const vs = this.sides[enemy];
        const amt = this.takeMoney(enemy, st.amt);
        if (amt > 0) {
          const me = this.sides[u.side];
          me.money = this.capAdd(u.side, me.money, amt);
          me.stats.stolen += amt; vs.stats.lostToSteal += amt;
          this.event({ k: 'steal', side: u.side, x: u.x + d * 40, amt });
        } else if (vs.mods.guard) this.event({ k: 'guard', side: enemy, x: u.x + d * 40 });
      }
      const bn = NV.ab(def, 'burn');
      if (bn && !bn.onKill) {
        const vs = this.sides[enemy];
        const amt = this.takeMoney(enemy, bn.amt);
        if (amt > 0) {
          this.sides[u.side].stats.burned = (this.sides[u.side].stats.burned || 0) + amt;
          vs.stats.lostToSteal += amt;
          this.event({ k: 'burn', side: u.side, x: u.x + d * 60, amt });
        } else if (vs.mods.guard) this.event({ k: 'guard', side: enemy, x: u.x + d * 60 });
      }
      if (multiDone) this.event({ k: 'mh', side: u.side, x: u.x + d * (ld ? (ld.min + hi) / 2 : hi / 2), n: multiDone });
    }

    // ラストスパート：のこり 1ぷんから 城への ダメージが 1.5倍、そこから だんだん ふえて さいごは 3倍。決着が つきやすく なる
    spurt() {
      const tl = C.TIME_LIMIT - this.time();
      return tl < 60 ? 1.5 + 1.5 * Math.min(1, (60 - tl) / 60) : 1;
    }
    baseDamage(u) {
      let dmg = u.def.atk * this.atkMult(u);
      const bd = NV.ab(u.def, 'baseDmg');
      if (bd) dmg *= bd.mult;
      return dmg;
    }

    hitBase(u, enemy) {
      const s = this.sides[enemy];
      const dmg = Math.round(this.baseDamage(u) * this.spurt() * (this.adv && this.adv.baseDmgMul ? this.adv.baseDmgMul(this, enemy) : 1));
      s.baseHp = Math.max(0, s.baseHp - dmg);
      if (dmg >= 300) this.event({ k: 'bighit', side: u.side, x: C.BASE_X[enemy], amt: dmg, base: 1 });
      this.sides[u.side].stats.dmgBase += dmg;
      this.credit(u, dmg);
      const evb = NV.ab(u.def, 'evolve');
      if (evb) this.evoGain(u, 1 / evb.hits);
      // 城がダメージを受けたら自動出撃するキャラ
      s.party.forEach((def, i) => {
        const ad = NV.ab(def, 'autoDeploy');
        if (!ad || s.autoCd[i] > 0 || s.baseHp <= 0) return;
        if (this.rand() >= ad.chance || !this.roomFor(enemy, def)) return;
        s.autoCd[i] = ad.cd;
        const f = this.deploy(enemy, def);
        if (f && f[0]) this.event({ k: 'auto', side: enemy, x: f[0].x });
      });
    }

    credit(u, dmg) {
      u.dmg += dmg;
      const bu = this.sides[u.side].stats.byUnit;
      bu[u.def.id] = (bu[u.def.id] || 0) + dmg;
    }

    hitUnit(u, e, pct) {
      const def = u.def;
      const pm = NV.ab(def, 'polymorph');
      if (pm && e.side !== u.side && this.rand() < pm.chance) { this.polymorph(e, pm.into); }
      const uc = NV.ab(def, 'ultCharge');
      if (uc) this.chargeUlt(u.side, uc.hit);
      let dmg = def.atk * this.atkMult(u);
      if (pct) dmg = Math.max(dmg, e.maxHp * pct * this.atkMult(u));
      const cr = NV.ab(def, 'crit');
      if (cr && this.rand() < cr.chance) { dmg *= 2; this.event({ k: 'crit', side: u.side, x: e.x }); }
      const sg = NV.ab(def, 'strong');
      if (sg && e.def.tags.includes(sg.tag)) dmg *= sg.mult;
      // 壊したい会長の そば：妨害中の 敵に 大ダメージ
      if (u.breakM > 1 && dmg > 0 && this.hampered(e)) {
        dmg *= u.breakM;
        if (u._brk !== this.tick && dmg >= 60) { u._brk = this.tick; this.event({ k: 'break', side: u.side, x: e.x }); }
      }
      dmg = Math.round(dmg);
      const real = Math.min(dmg, e.hp);
      this.sides[u.side].stats.dmgUnits += real;
      this.credit(u, real);
      // 状態異常
      let dis = false;
      for (const a of def.abilities) {
        if (a.type === 'slow' && !this.immune(e, 'slow') && this.rand() < a.chance) { e.slowT = Math.max(e.slowT, a.dur); e.slowM = a.mult; dis = true; }
        if (a.type === 'stop' && !this.immune(e, 'stop') && this.rand() < a.chance) { e.stopT = Math.max(e.stopT, a.dur); dis = true; }
        if (a.type === 'weaken' && !this.immune(e, 'weaken') && this.rand() < a.chance) { this.weaken(e, a.mult, a.dur); dis = true; }
      }
      const kn = NV.ab(def, 'knock');
      let forceKb = kn && (kn.sure || e.kbGrace <= 0) && !this.immune(e, 'knock') && this.rand() < kn.chance;
      // ひろし：ランダムな 妨害を ふりまく（鈍足・停止・弱体・ふっとばし の どれか）
      const ch = NV.ab(def, 'chaos');
      if (ch && e.side !== u.side && this.rand() < ch.chance) {
        const r = Math.floor(this.rand() * 4);
        let ok = false;
        if (r === 0 && !this.immune(e, 'slow')) { e.slowT = Math.max(e.slowT, 3); e.slowM = 0.5; ok = true; }
        if (r === 1 && !this.immune(e, 'stop')) { e.stopT = Math.max(e.stopT, 1.2); ok = true; }
        if (r === 2 && !this.immune(e, 'weaken')) { this.weaken(e, 0.5, 4); ok = true; }
        if (r === 3 && !this.immune(e, 'knock') && e.kbGrace <= 0) { forceKb = true; ok = true; }
        if (ok) { dis = true; this.event({ k: 'chaos', side: u.side, x: Math.round(e.x), amt: r }); }
      }
      // 伐殺・鬼大豆：攻撃で ときどき 敵を のけぞらせる
      if (!forceKb && u.knockP > 0 && e.kbGrace <= 0 && !this.immune(e, 'knock') && !e.def.tags.includes('big') && this.rand() < u.knockP) forceKb = true;
      if (dis || forceKb) this.disrupted(u.side, 1);
      // ちょっきー：さけびで のけぞった 敵に しるし
      if (forceKb && NV.ab(def, 'shout')) this.event({ k: 'shoved', side: u.side, x: Math.round(e.x) });
      const evh = NV.ab(def, 'evolve');
      if (evh) this.evoGain(u, 1 / evh.hits);
      let kbDist = C.KB_DIST;
      if (forceKb) {
        if (!kn || !kn.sure) e.kbGrace = C.KNOCK_GRACE;
        if (kn && kn.dist) kbDist += kn.dist;
        if (kn && kn.perTag) {
          let n = 0; for (const v of this.units) if (v.side === u.side && v.st !== 'die' && v.def.tags.includes(kn.perTag)) n++;
          kbDist += Math.min(kn.perMax || 999, n * kn.per);
        }
      }
      this.damage(e, dmg, u, forceKb, kbDist);
    }

    chargeUlt(side, sec) { const s = this.sides[side]; s.ultT = Math.min(this.ultMax(side), s.ultT + sec); }
    damage(e, dmg, src, forceKb, kbDist) {
      if (e.st === 'die' || e.air) return;
      if (e.bst === 'build' && dmg > 0) {
        this.tripodFall(e, false);
        e.hp = 0; this.kill(e, src);
        return;
      }
      const ucv = NV.ab(e.def, 'ultCharge');
      if (ucv && dmg > 0) this.chargeUlt(e.side, ucv.hurt);
      dmg *= 1 - Math.min(0.5, this.sides[e.side].fm.def + this.sides[e.side].handi.def);
      if (e.vulnT > 0) dmg *= e.vulnM;
      const ef = this.sides[e.side].fx;
      if (ef.guardT > 0) dmg *= 1 - ef.guard;
      // パッパラパリピ：まわりの 味方が 多いほど かたい
      const cg = NV.ab(e.def, 'crowdGuard');
      if (cg) { let n = 0; for (const v of this.units) if (v !== e && v.side === e.side && v.st !== 'die' && Math.abs(v.x - e.x) <= cg.radius) n++; dmg *= 1 - Math.min(cg.max, n * cg.per); }
      if (src && dmg >= 300 && src._bh !== this.tick) { src._bh = this.tick; this.event({ k: 'bighit', side: src.side, x: e.x, amt: Math.round(dmg) }); }
      e.hp -= dmg;
      if (e.hp <= 0) {
        if (NV.ab(e.def, 'survive') && !e.survived) {
          e.survived = true; e.hp = 1; this.knockback(e); return;
        }
        // きしだん：まわりの 味方は たおれる 一撃を かくりつで こらえる（ひとり 1回まで）
        if (!e.gutsUsed && !e.bst) {
          let gc = 0;
          for (const v of this.units) {
            if (v.side !== e.side || v.st === 'die' || v.air || v.hide) continue;
            const g = NV.ab(v.def, 'guts');
            if (g && Math.abs(v.x - e.x) <= g.radius) gc = Math.max(gc, g.chance);
          }
          if (gc > 0 && this.rand() < gc) {
            e.gutsUsed = true; e.hp = 1;
            this.event({ k: 'guts', side: e.side, x: Math.round(e.x) });
            return;
          }
        }
        this.kill(e, src);
        return;
      }
      let kb = false;
      while (e.kbIdx < e.th.length && e.hp <= e.th[e.kbIdx]) { e.kbIdx++; kb = true; }
      if ((kb || forceKb) && (e.st !== 'kb' || forceKb)) {
        // 平静・鬼大豆：ときどき のけぞりを むしする
        if (e.kbRes > 0 && this.rand() < e.kbRes) { this.event({ k: 'kbres', side: e.side, x: Math.round(e.x) }); return; }
        this.knockback(e, forceKb ? kbDist : C.KB_DIST);
      }
    }

    knockback(e, dist = C.KB_DIST) {
      if (this.adv && this.adv.kbMul) dist *= this.adv.kbMul(this, e);
      const d = this.dir(e.side);
      e.st = 'kb'; e.kbT = C.KB_TIME; e.atkT = -1;
      e.kbFrom = e.x;
      e.kbTo = clamp(e.x - d * dist, C.BASE_X[1], C.BASE_X[0]);
    }

    vanish(u) {
      u.noBounty = true;
      this.sides[u.side].ctr.deaths++;
      u.st = 'die'; u.dieT = C.DIE_TIME * 0.6; u.kbFrom = u.x; u.kbTo = u.x; u.atkT = -1; u.hp = 0;
      this.event({ k: 'boom', side: u.side, x: u.x + this.dir(u.side) * 60 });
    }

    kill(e, src) {
      const d = this.dir(e.side);
      e.hp = 0;
      e.st = 'die'; e.dieT = C.DIE_TIME; e.atkT = -1;
      e.kbFrom = e.x; e.kbTo = clamp(e.x - d * C.KB_DIST * 1.3, C.BASE_X[1], C.BASE_X[0]);
      const killer = 1 - e.side;
      const ks = this.sides[killer];
      if (!e.ffKill) ks.stats.kills++;
      this.sides[e.side].stats.losses++;
      this.sides[e.side].ctr.deaths++;
      // 逆転要素：味方が たおれると 重さに おうじて ひっさつゲージが たまる（自分で まきこんだ 分は のぞく）
      if (!e.ffKill) {
        const os = this.sides[e.side], full = this.ultCharge(e.side);
        const pct = NV.DEATH_ULT[NV.costTier(e.def.cost)] * (e.summoned ? 0.25 : 1);
        if (os.ultT < full * 2) {
          os.ultT = Math.min(full * 2, os.ultT + full * pct);
          if (pct >= 0.05) this.event({ k: 'ultgain', side: e.side, x: e.x, amt: Math.round(pct * 100) });
        }
      }
      if (src) {
        src.kills++;
        const evk = src.side !== e.side && NV.ab(src.def, 'evolve');
        if (evk) this.evoGain(src, 1 / evk.kills);
        const gr = NV.ab(src.def, 'grow');
        if (gr) src.grow = Math.min(gr.max, src.grow + gr.atk);
        const st = NV.ab(src.def, 'steal'), bn = NV.ab(src.def, 'burn');
        if (st && st.onKill) {
          const got = this.takeMoney(e.side, st.amt);
          if (got > 0) {
            ks.money = this.capAdd(killer, ks.money, got);
            ks.stats.stolen += got; this.sides[e.side].stats.lostToSteal += got;
            this.event({ k: 'steal', side: killer, x: e.x, amt: got });
          } else if (this.sides[e.side].mods.guard) this.event({ k: 'guard', side: e.side, x: e.x });
        }
        if (bn && bn.onKill) {
          const got = this.takeMoney(e.side, bn.amt);
          if (got > 0) {
            ks.stats.burned = (ks.stats.burned || 0) + got; this.sides[e.side].stats.lostToSteal += got;
            this.event({ k: 'burn', side: killer, x: e.x, amt: got });
          } else if (this.sides[e.side].mods.guard) this.event({ k: 'guard', side: e.side, x: e.x });
        }
      }
      if (!e.noBounty) {
        // よびだされた キャラは 撃破大豆 1/4
        const amt = Math.round(e.def.bounty * NV.buffMul(ks.mods.bounty - 1 + ks.fm.bounty) * (e.summoned ? 0.25 : 1));
        const before = ks.money;
        ks.money = this.capAdd(killer, ks.money, amt);
        ks.stats.bounty += Math.max(0, ks.money - before);
        this.event({ k: 'gold', side: killer, x: e.x, amt });
      }
      if (this.adv && this.adv.onKill) this.adv.onKill(this, e, src);
      const rf = NV.ab(e.def, 'refund');
      if (rf) { const os = this.sides[e.side]; os.money = this.capAdd(e.side, os.money, rf.amt); }
      const ex = NV.ab(e.def, 'explode');
      if (ex) {
        // ばくはつの 中心は すこし 前（目の前の 敵に とどく ように）
        const cx = e.x + this.dir(e.side) * (ex.fwd || 0);
        this.event({ k: 'boom', side: e.side, x: Math.round(cx), amt: 1 });
        for (const v of this.units) {
          if (v.side === e.side || v.st === 'die' || v.air || Math.abs(v.x - cx) > ex.radius) continue;
          this.damage(v, ex.dmg, null, false);
        }
      }
      if (e.bst === 'done') this.tripodFall(e, true);
      // デスルーラまめ：場に いる間、たおれた キャラ（敵も 味方も）が かくりつで 自分の 城で ふっかつ（全回復）
      if (!e.ffKill) {
        let rv = 0;
        for (const v of this.units) if (v !== e && v.st !== 'die') { const a = NV.ab(v.def, 'revive'); if (a) rv = Math.max(rv, a.chance); }
        const nd = e.baseDef || e.origDef || e.def._base || e.def;
        if (rv > 0 && this.rand() < rv && this.roomFor(e.side, nd)) {
          const nu = this.spawn(nd, e.side, C.BASE_X[e.side]);
          nu.summoned = e.summoned;
          this.event({ k: 'revive', side: e.side, x: C.BASE_X[e.side], amt: nd.idx });
        }
      }
    }

    // 城のひっさつ技
    ult(side, alt) {
      const s = this.sides[side];
      if (!alt && (!this.ultReady(side) || this.over)) return false;
      // 200%まで たまっていたら 超ひっさつ。そうでなければ ひっさつ。どちらも ゲージは 0に もどる
      const bcs = alt ? alt.cs : s.castle;
      const sup = alt ? alt.sup && !!bcs.sup : this.superReady(side) && !!s.castle.sup;
      if (!alt) { s.ultT = 0; s.stats.ults = (s.stats.ults || 0) + 1; }
      // ひっさつ厨：待ち時間 いがいの 数字を ぜんぶ 2倍（機械的に）
      const mul = this.ultMul(side);
      const u = Object.assign({}, bcs.ult, sup ? bcs.sup : null);
      if (mul > 1) for (const k in u) if (typeof u[k] === 'number' && k !== 'charge') u[k] *= mul;
      if (u.slow != null) u.slow = Math.min(0.9, u.slow);
      if (u.pct != null && u.type === 'sale') u.pct = Math.min(1, u.pct);
      if (u.guard != null) u.guard = Math.min(0.8, u.guard);
      if (u.lock != null) u.lock = Math.min(20, u.lock);
      // 城の 近くの 火力アップ・射程アップが ひっさつ技にも のる
      const um = s.um || { atk: 1, rng: 1 };
      if (u.dmg != null) u.dmg = Math.round(u.dmg * um.atk);
      if (u.range != null) u.range = Math.min(C.FIELD * 2, u.range * um.rng);
      if (u.type === 'missile') u.radius = Math.min(400, u.radius * um.rng);
      this.event({ k: 'ultm', side, x: C.BASE_X[side], amt: Math.round(um.atk * 100) * 1000 + Math.min(999, Math.round(um.rng * 10)) });
      const enemy = 1 - side;
      const foes = this.units.filter(v => v.side === enemy && v.st !== 'die');
      const mine = this.units.filter(v => v.side === side && v.st !== 'die');
      switch (u.type) {
        case 'rally':
          for (const v of mine) v.buffs.push({ atk: u.atk, spd: u.spd, t: u.dur });
          { const d = NV.UNIT_INDEX[u.unit]; for (let k = 0; k < u.n && this.aliveCount(side) < C.UNIT_CAP; k++) { const nv = this.spawn(d, side, C.BASE_X[side] + this.dir(side) * k * 20); nv.summoned = true; nv.buffs.push({ atk: u.atk, spd: u.spd, t: u.dur }); } }
          break;
        case 'overtime':
          // ざんぎょう命令：再生産 すぐ終わる＋攻撃速度アップ＋大豆アップ
          s.cds = s.cds.map(() => 0); s.fx.inc = u.inc; s.fx.incT = u.dur;
          s.fx.rate = u.rate; s.fx.rateT = u.dur;
          break;
        case 'sale': s.fx.sale = u.pct; s.fx.saleT = u.dur; s.fx.saleCd = u.cdx || 1; break;
        case 'superchat': {
          // スパチャの嵐：大豆＋とうしLv＋投げ銭の雨
          const lvUp = Math.min(Math.round(u.inv || 0), C.FARM.length - 1 - s.farm);
          if (lvUp > 0) { s.farm += lvUp; s.stats.maxFarm = Math.max(s.stats.maxFarm, s.farm + 1); }
          const add = Math.round(this.cap(side) * u.pct); s.money = this.capAdd(side, s.money, add); s.stats.income += add;
          this.event({ k: 'invest', side, x: C.BASE_X[side], amt: lvUp > 0 ? s.farm + 1 : 0 });
          const n = Math.round(u.n || 0);
          for (let i = 0; i < n; i++) {
            const tgt = foes.length ? foes[Math.floor(this.rand() * foes.length)] : null;
            const x = tgt ? tgt.x + (this.rand() - 0.5) * 100 : C.BASE_X[enemy] + this.dir(enemy) * (this.rand() * 600);
            const delay = Math.round((0.6 + i * 0.12) * C.TPS);
            this.pending.push({ at: this.tick + delay, side, x, dmg: u.dmg, rad: u.radius });
            this.event({ k: 'missile', side, x: Math.round(x), amt: delay + 10000 });
          }
          break;
        }
        case 'heal':
          for (const v of mine) { const h = Math.min(v.maxHp - v.hp, v.maxHp * u.pct); v.hp += h; v.healFx = 0.8; s.stats.healed += h; }
          s.baseHp = Math.min(s.maxHp, s.baseHp + u.base);
          s.fx.guard = u.guard || 0; s.fx.guardT = u.dur || 0;
          break;
        case 'flock':
          for (const v of foes) {
            if (!this.immune(v, 'slow')) { v.slowT = Math.max(v.slowT, u.slow); v.slowM = 0.35; this.disrupted(side, 1); }
            this.damage(v, u.dmg, null, false);
            s.stats.dmgUnits += u.dmg;
          }
          break;
        case 'cannon':
          for (const v of foes) {
            if ((v.x - C.BASE_X[side]) * this.dir(side) > u.range) continue;
            this.damage(v, u.dmg, null, false);
            s.stats.dmgUnits += u.dmg;
            if (v.st !== 'die' && !this.immune(v, 'knock') && !v.def.tags.includes('big')) this.knockback(v, 200);
          }
          // 射程が 相手の城の 奥まで とどけば 城にも 当たる（ぼうえんきょうと 2体ぶん くらい）
          if (u.range >= C.ULT_BASE_REACH) {
            const ed = this.sides[enemy];
            const sd2 = Math.round(u.dmg * this.spurt());
            ed.baseHp = Math.max(0, ed.baseHp - sd2);
            s.stats.dmgBase += sd2;
            this.event({ k: 'ultbase', side, x: C.BASE_X[enemy], amt: u.dmg });
          }
          break;
        case 'missile': {
          // おにそミサイル：敵の いる場所に ランダムに 落ちる（かたまっている所ほど 何発も 当たる）
          const n = Math.round(u.n);
          for (let i = 0; i < n; i++) {
            const tgt = foes.length ? foes[Math.floor(this.rand() * foes.length)] : null;
            const x = tgt ? tgt.x + (this.rand() - 0.5) * 120 : C.BASE_X[enemy] + this.dir(enemy) * (this.rand() * 600);
            const delay = Math.round((0.8 + i * 0.18) * C.TPS);
            this.pending.push({ at: this.tick + delay, side, x, dmg: u.dmg, rad: u.radius });
            this.event({ k: 'missile', side, x: Math.round(x), amt: delay });
          }
          break;
        }
        case 'wave':
          for (const v of foes) {
            this.damage(v, u.dmg, null, false);
            s.stats.dmgUnits += u.dmg;
            if (v.st !== 'die' && !this.immune(v, 'knock') && (u.big || !v.def.tags.includes('big'))) { this.knockback(v, u.push || 170); this.disrupted(side, 1); }
          }
          break;
        case 'freeze':
          // 朝礼：止まっている 間は 受ける ダメージが ふえる
          for (const v of foes) {
            const t = v.def.tags.includes('big') && !u.big ? u.dur / 2 : u.dur;
            v.stopT = Math.max(v.stopT, t);
            v.vulnT = Math.max(v.vulnT, t); v.vulnM = Math.max(v.vulnM > 1 && v.vulnT > 0 ? v.vulnM : 1, u.vuln || 1);
          }
          this.disrupted(side, foes.length);
          break;
        case 'warp':
          // 全軍 地球一周：味方（大型いがい）が きえて、すこし あとに 相手の 城の 前に あらわれる
          { let n = 0;
            for (const v of mine) {
              if (v.air || v.hide || v.globe || v.def.speed <= 0 || v.def.tags.includes('big')) continue;
              v.advTrip = true; v.tripped = true; v.globe = { ph: 1, t: 0, away: u.away || 3 }; v.air = { trip: true }; v.hide = true;
              if (u.atk) v.buffs.push({ atk: u.atk, t: (u.away || 3) + 10 });
              n++;
            }
            if (n) this.event({ k: 'tripout', side, x: Math.round(C.BASE_X[side]), amt: 1 });
          }
          break;
        case 'giant':
          // きょだいか：味方が でっかく なって 強くなる
          for (const v of mine) { v.giantT = Math.max(v.giantT || 0, u.dur); v.buffs.push({ atk: u.atk, t: u.dur }); }
          s.fx.guard = Math.max(s.fx.guard || 0, u.guard || 0); s.fx.guardT = Math.max(s.fx.guardT || 0, u.dur);
          break;
        case 'blackhole': {
          const tg = foes.filter(v => !v.air && !v.hide);
          const cx = tg.length ? tg.reduce((a, v) => a + v.x, 0) / tg.length : C.BASE_X[side] + this.dir(side) * 700;
          (this.bholes = this.bholes || []).push({ side, x: cx, t: 0, dur: u.dur, dmg: u.dmg, rad: u.radius, pull: u.pull });
          this.event({ k: 'advmsg', side, x: Math.round(cx), amt: 64 });
          break;
        }
        case 'gacha': {
          // おにそいガチャ：ほかの 城の ひっさつが ランダムに 出る（ときどき 超ひっさつ）
          const pool = NV.CASTLES.filter(c => c.ult && !c.id.startsWith('adv_') && c.ult.type !== 'gacha');
          const cs = pool[Math.floor(this.rand() * pool.length)];
          const big = this.rand() < (u.jackpot || 0.3) && !!cs.sup;
          this.pending.push({ at: this.tick + Math.round(1.1 * C.TPS), side, ult: { cs, sup: big } });
          if (big) this.pending.push({ at: this.tick + Math.round(1.0 * C.TPS), side, x: -99999, dmg: 0, rad: 0, msg: 66 });
          break;
        }
        case 'decree':
          // 非常事態宣言：味方 攻撃アップ・敵 足ダウン・相手は しばらく キャラを 出せない
          s.fx.atk = u.atk; s.fx.atkT = u.dur;
          this.sides[enemy].fx.spdDown = u.slow; this.sides[enemy].fx.spdDownT = u.dur;
          this.sides[enemy].fx.lockT = Math.max(this.sides[enemy].fx.lockT, u.lock || 0);
          break;
      }
      this.event({ k: 'ult', side, x: C.BASE_X[side], n: bcs.idx + 100 * Math.round(mul - 1) + (sup ? 1000 : 0) });
      if (u.fx) this.event({ k: 'advmsg', side, x: Math.round(C.BASE_X[side] + this.dir(side) * 300), amt: u.fx });
      if (!alt && this.adv && this.adv.secondUlt) { const cs2 = this.adv.secondUlt(this, side); if (cs2) this.ult(side, { cs: cs2, sup }); }
      return true;
    }

    checkEnd() {
      if (this.over) return;
      if (this.adv && this.adv.beforeEnd) this.adv.beforeEnd(this);
      const h0 = this.sides[0].baseHp, h1 = this.sides[1].baseHp;
      if (h0 <= 0 || h1 <= 0) {
        this.finish(h0 <= 0 && h1 <= 0 ? -1 : h0 <= 0 ? 1 : 0, 'base');
      } else if (this.time() >= C.TIME_LIMIT) {
        const r0 = h0 / this.sides[0].maxHp, r1 = h1 / this.sides[1].maxHp;
        let wt = Math.abs(r0 - r1) < 1e-6 ? -1 : r0 > r1 ? 0 : 1;
        if (this.adv && this.adv.timeJudge) { const j = this.adv.timeJudge(this); if (j != null) wt = j; }
        if (wt === -1 && this.adv && this.adv.tieBreak) wt = this.adv.tieBreak(this);
        this.finish(wt, 'time');
      }
    }

    finish(winner, reason) {
      if (this.over) return;
      this.over = {
        winner, reason, time: Math.round(this.time()),
        sides: this.sides.map(s => {
          let mvp = null;
          for (const id in s.stats.byUnit) if (!mvp || s.stats.byUnit[id] > mvp.dmg) mvp = { id, dmg: s.stats.byUnit[id] };
          const st = Object.assign({}, s.stats);
          for (const k in st) if (typeof st[k] === 'number') st[k] = Math.round(st[k]);
          return { party: s.party0.map(d => d.id), castle: s.castle.id, evo: s.evo.slice(), baseHp: Math.round(s.baseHp), maxHp: s.maxHp, money: Math.floor(s.money), stats: st, mvp };
        }),
      };
      this.event({ k: 'end', winner });
    }

    // ---------- 描画/通信用の状態 ----------
    flags(u) {
      let f = 0;
      if (u.slowT > 0 || u.auraSlowM < 1) f |= 1;
      if (u.stopT > 0) f |= 2;
      if (u.weakT > 0) f |= 4;
      if (u.auraAtk > 0 || u.packAtk > 0 || u.buffs.length) f |= 8;
      if (u.back) f |= 64;
      if (u.healFx > 0) f |= 16;
      if (u.survived) f |= 32;
      if (u.rngMul > 1 || u.rateMul > 1 || u.spdX > 1) f |= 8;
      if (u.air && !u.air.trip) f |= 128;
      if (u.hide) f |= 1 << 17;
      if (u.giantT > 0) f |= 1 << 23;   // きょだいか
      if (u.digging && u.st === 'idle') f |= 1 << 16;   // けんけん：ほっている
      // コロシマスヨTV：三脚を 組みたて中（bit22）＋ すすみぐあい 0〜15（bit18〜21）
      if (u.bst === 'build') { const tp = NV.ab(u.def, 'tripod'); f |= (1 << 22) | (Math.min(15, Math.floor(u.bp / tp.pay * 16)) << 18); }          // たろうきしゃ：地球一周中（見えない）
      if (u.infected >= 0) f |= 256;
      if (u.planted) f |= 512;
      if (u.charge > 0) f |= 1024;
      if (u.gbT > 0) f |= 4096;          // ナパかぶ：勝負中
      if (u.cureT > 0) f |= 8192;        // いしゃの まもり
      if (NV.ab(u.def, 'era')) f |= ((u.era | 0) + 1) << 14;   // おぶちキンの 熟語（1 平静・2 伐殺・3 鬼大豆）
      if (u.planted && (u.portalT > NV.ab(u.def, 'portal').life - 5 || !u.gateOk)) f |= 2048;
      return f;
    }

    // side から見た状態（自分の大豆などは見えるが、相手のは含まない）
    snapshot(side, evWindow = 30) {
      const s = this.sides[side];
      const ev = [];
      for (const e of this.events) {
        if (e.t < this.tick - evWindow) continue;
        if (e.k === 'gold' && e.side !== side) continue;
        if ((e.k === 'farm' || e.k === 'bank' || e.k === 'commute' || e.k === 'renda' || e.k === 'ultgain') && e.side !== side) continue;
        ev.push([e.id, e.k, e.side, Math.round(e.x || 0), e.amt || e.n || e.lv || 0, e.winner == null ? 0 : e.winner]);
      }
      return {
        t: this.tick,
        tl: Math.ceil(this.timeLeft()),
        b: [Math.round(this.sides[0].baseHp), Math.round(this.sides[1].baseHp)],
        bm: [this.sides[0].maxHp, this.sides[1].maxHp],
        ad: this.adv && this.adv.snap ? this.adv.snap(this, side) : null,
        m: Math.floor(s.money),
        cap: this.moneyMax(side),
        oc: s.mods.overCap ? 1 : 0,       // ちょっきんぎょで 上限が のびている
        inc: Math.round(this.incomePerSec(side) * 10) / 10,
        fl: s.farm,
        ef: this.sides[1 - side].farm,   // あいての さいふLv
        ev: s.ev.slice(),                // じぶんの 城の とくいLv
        sv: s.party.map(d => d.idx),     // わくの キャラ（しんかすると かわる）
        eev: this.sides[1 - side].ev.slice(),
        fc: this.farmCost(side),
        cd: s.party.map((d, i) => Math.round(s.cds[i] / d.cd * 100)),
        co: s.party.map(d => this.cost(side, d)),
        cx: s.party.map(d => { const a = NV.ab(d, 'costDown'); return a ? this.costCount(side, a) : -1; }),
        ok: s.party.map((d, i) => this.canSummon(side, i) || this.canWish(side, i) ? 1 : 0),
        on: this.sides.map(x => x.party.some(d => NV.wishy(d)) ? (x.wish ? 8 : x.orbN) : -1), // いぬの 玉（8＝ねがい OK）
        ob: this.orbs.map(o => [o.id, o.side, Math.round(o.x), o.st === 'fly' ? 0 : o.st === 'ground' ? 1 : 2, o.st === 'fly' ? Math.round(Math.min(1, o.t / o.dur) * 100) : 0]),
        ul: Math.round(Math.min(2, s.ultT / s.castle.ult.charge) * 100),   // 0〜200（200で 超ひっさつ）
        cs: [this.sides[0].castle.idx, this.sides[1].castle.idx],
        sale: s.fx.saleT > 0 ? 1 : 0,
        lk: s.fx.lockT > 0 ? Math.ceil(s.fx.lockT) : 0,
        um: this.ultMul(side),
        uf: s.um ? [Math.round(s.um.atk * 100) / 100, Math.round(s.um.rng * 100) / 100, Math.round(s.um.rate * 100) / 100] : [1, 1, 1],
        dt: s.look != null ? this.detail(s.look) : null,
        u: this.units.map(u => {
          const a = [u.id, u.def.idx, u.side, Math.round(u.x), Math.max(0, Math.ceil(u.hp / u.maxHp * 100)),
            ST[u.st], this.flags(u), u.hc % 1000, u.atkT >= 0 ? Math.min(250, Math.round(u.atkT * 30)) : -1];
          if (NV.ab(u.def, 'evolve')) a.push(Math.round(Math.min(1, u.evo) * 100)); // かくせいゲージ
          return a;
        }),
        e: ev,
      };
    }
  }

  NV.Battle = Battle;
})(typeof window !== 'undefined' ? window : globalThis);
