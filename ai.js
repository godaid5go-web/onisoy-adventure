/* =========================================================================
 *  CPU（練習用の対戦相手）
 *  level: 0 よわい / 1 ふつう / 2 つよい
 * ========================================================================= */
(function (G) {
  const NV = G.NV;
  const C = NV.CONFIG;

  // CPUが 城の とくいを えらぶ ときの おもみ（デッキの タイプ別）
  const EV_W = {
    base: { atk: 1, def: 0.8, cd: 0.9, spd: 0.7, ult: 0.8, inc: 0.6, bounty: 0.6 },
    beat: { spd: 1, bounty: 0.8, def: 0.6 },
    ramp: { inc: 1.1, def: 0.9, ult: 0.9 },
    ctrl: { def: 1.1, ult: 0.9, atk: 0.9 },
  };

  class Cpu {
    constructor(battle, side, level = 1, seed = 7) {
      this.b = battle;
      this.side = side;
      this.level = level;
      this.rand = NV.mulberry32(seed);
      this.wait = 30;
      const s = battle.sides[side];
      const cnt = { beat: 0, ramp: 0, ctrl: 0, neutral: 0 };
      s.party.forEach(d => cnt[d.arch]++);
      this.arch = ['beat', 'ramp', 'ctrl'].sort((a, b) => cnt[b] - cnt[a])[0];
      if (cnt[this.arch] === 0) this.arch = 'neutral';
      this.farmTarget = { beat: 3, ramp: 8, ctrl: 5, neutral: 4 }[this.arch] - (level === 0 ? 1 : 0);
      this.interval = [32, 16, 8][level];
      this.noise = [1.6, 0.6, 0.25][level];
      this.bombIdx = s.party.findIndex(d => d.ai === 'bomb');
      this.burst = 0;
      this.evReserve = { beat: 100, ramp: 300, ctrl: 0, neutral: 50 }[this.arch];
      this.evTarget = { beat: 2, ramp: 4, ctrl: 3, neutral: 3 }[this.arch];   // 城の とくいに ふる 目安（合計Lv）
      this.ecoFirst = { beat: 3, ramp: 6, ctrl: 4, neutral: 3 }[this.arch];  // ここまでは さいふ だけ
      // しんか：試合ごとに「どの わくを しんか させるか」を きめておく（つよい CPUほど よく つかう）
      this.evoPlan = s.party.map(d => !!NV.evoOf(d) && level > 0 && this.rand() < [0, 0.45, 0.6][level]);
      this.evoAt = 25 + this.rand() * 30;     // さいしょの しんかは この 秒数より あと
    }

    // 城の とくいから デッキに あう ものを（すこしずつ ばらけて）えらぶ。ない時は -1
    pickBranch() {
      const b = this.b, side = this.side, s = b.sides[side];
      const W = EV_W[this.arch] || {};
      let best = -1, bs = -1;
      s.castle.ev.forEach((k, i) => {
        if (!b.canInvest(side, i + 1)) return;
        const sc = (W[k] != null ? W[k] : EV_W.base[k]) / (1 + 0.4 * s.ev[i]);
        if (sc > bs) { bs = sc; best = i + 1; }
      });
      return best;
    }
    // つぎに ねらう とうしさき（0:さいふ / 1,2:城の とくい / -1:いまは しない）
    nextInvest() {
      const b = this.b, side = this.side, s = b.sides[side];
      const W = s.farm + 1, evSum = s.ev[0] + s.ev[1];
      const wallet = W < this.farmTarget && b.canInvest(side, 0);
      const br = evSum < this.evTarget ? this.pickBranch() : -1;
      if (wallet && (W < this.ecoFirst || evSum >= W - this.ecoFirst + 1 || br < 0)) return 0;
      return br;
    }

    update() {
      if (this.b.over) return;
      if (--this.wait > 0) return;
      this.wait = this.interval + Math.floor(this.rand() * this.interval * 0.6);
      this.think();
    }

    think() {
      const b = this.b, side = this.side, s = b.sides[side];
      const d = b.dir(side);
      const myBase = C.BASE_X[side];
      let eta = 999, enemyThief = false;
      let nearest = 9999, enemyCount = 0, enemyBig = 0, enemyPower = 0;
      let mine = 0, walls = 0, supports = 0, myFront = 0;
      const myCount = {};
      for (const u of b.units) {
        if (u.st === 'die') continue;
        const distToMyBase = (myBase - u.x) * d * -1; // 自陣からの距離
        if (u.side !== side) {
          enemyCount++;
          if (u.def.tags.includes('big')) enemyBig++;
          if (NV.ab(u.def, 'steal') || NV.ab(u.def, 'burn')) enemyThief = true;
          enemyPower += u.def.cost;
          nearest = Math.min(nearest, Math.abs(u.x - myBase));
          eta = Math.min(eta, Math.max(0, Math.abs(u.x - myBase) - 150) / Math.max(20, u.def.speed));
        } else {
          mine++;
          myCount[u.def.id] = (myCount[u.def.id] || 0) + 1;
          if (u.def.ai === 'wall' || u.def.ai === 'bigwall' || u.def.ai === 'fodder') walls++;
          if (u.def.ai === 'support') supports++;
          myFront = Math.max(myFront, Math.abs(u.x - myBase));
        }
        void distToMyBase;
      }
      const danger = nearest < 420 || eta < 5 ? 2 : eta < 16 ? 1 : 0;
      const money = s.money;
      const cap = b.cap(side);
      const farmCost = b.farmCost(side);

      // ひっさつ厨：ゲージが まんたんなら ひっさつ技を つかう 前に 安く 出す
      const hs = s.party.findIndex(d => { const a = NV.ab(d, 'costDown'); return a && a.by === 'ult'; });
      if (hs >= 0 && b.ultReady(side) && danger < 2 && b.canSummon(side, hs) && !b.countAb(side, 'ultDouble')) {
        b.command(side, { a: 'sum', i: hs }); return;
      }
      // いぬの ねがい：城が よわっていたら しろを こわせ、敵が 多ければ ふきとばせ、味方が 多ければ むてき
      const wi = s.party.findIndex((d, i) => b.canWish(side, i));
      if (wi >= 0) {
        const en = 1 - side;
        let ehp = 0, ecount = 0;
        for (const v of b.units) if (v.side === en && v.st !== 'die') { ehp += v.hp; ecount++; }
        let c;
        if (b.sides[en].baseHp <= b.sides[en].maxHp * 0.35) c = 1;
        else if (ehp >= 2500 || ecount >= 6 || danger >= 2) c = 0;
        else if (mine >= 4) c = 2;
        else c = 1;
        b.command(side, { a: 'wish', i: wi, c }); return;
      }
      // 城のひっさつ技（100%に なった ときに「超ひっさつまで ためるか」を 1回 きめる）
      if (!b.ultReady(side)) this.holdSup = null;
      else if (this.holdSup == null) this.holdSup = this.level > 0 && this.rand() < [0, 0.45, 0.6][this.level] * ({ beat: 0.4, ramp: 1, ctrl: 0.8, neutral: 0.8 }[this.arch] || 1);
      if (b.ultReady(side) && (!this.holdSup || b.superReady(side) || danger >= 2 || s.baseHp < s.maxHp * 0.3)) {
        const t = s.castle.ult.type;
        let use;
        if (t === 'superchat') use = money < cap * 0.5;
        else if (t === 'overtime') use = s.cds.filter(c => c > 1).length >= 2 || money > cap * 0.6;
        else if (t === 'sale') use = money >= 300;
        else if (t === 'heal') use = s.baseHp < s.maxHp * 0.8 || danger >= 2;
        else if (t === 'rally' || t === 'decree') use = mine >= 4 || danger >= 2;
        else if (t === 'freeze') use = enemyCount >= 3 && mine >= 2 || danger >= 2;
        else if (t === 'cannon') { const rng = b.superReady(side) && s.castle.sup && s.castle.sup.range || s.castle.ult.range; use = danger >= 2 || b.units.filter(v => v.side !== side && v.st !== 'die' && Math.abs(v.x - myBase) < rng).length >= 3; }
        else use = enemyCount >= 3 || danger >= 2;
        if (use) { b.command(side, { a: 'ult' }); return; }
      }

      // 大豆をかせぐキャラ（かねづる・シャチョーなど）は余裕があれば先に出す
      if (danger === 0) {
        const ei = s.party.findIndex(d => (NV.ab(d, 'income') || NV.ab(d, 'commute')) && !myCount[d.id]);
        if (ei >= 0 && b.canSummon(side, ei)) { b.command(side, { a: 'sum', i: ei }); return; }
      }

      // とうし：さいふを ある Lvまで → そのあとは さいふと 城の とくいを こうごに
      const nx = this.nextInvest();
      if (nx >= 0) {
        const allowed = danger === 0 || (danger === 1 && (this.arch === 'ramp' || walls >= 2));
        if (allowed && money >= farmCost + (nx > 0 ? this.evReserve : 0)) { b.command(side, { a: 'farm', b: nx }); return; }
        if (nx === 0 && this.arch === 'ramp' && danger === 0 && mine >= 1) return; // 畑のためにためる
      }

      // しんかで 切り札（超大型）に なった わくも 切り札として あつかう
      if (this.bombIdx < 0) this.bombIdx = s.party.findIndex(d => d.ai === 'bomb');
      // しんか：よゆうが ある 時に、きめておいた わくを しんか
      if (danger === 0 && b.time() >= this.evoAt && money >= C.EVO_COST + 150) {
        const i = this.evoPlan.findIndex((w, j) => w && b.canEvolve(side, j));
        if (i >= 0) { this.evoAt = b.time() + 15; b.command(side, { a: 'evo', i }); return; }
      }

      // ナパかぶ：大豆が たまっている 時に ひと勝負（切り札を ためている 時も。あたれば 上限を こえて はやく 出せる）
      const gi = s.party.findIndex(d => NV.ab(d, 'gamble'));
      if (gi >= 0) {
        // 勝負中は 大豆を つかわずに 待つ（かける 大豆を へらさない）
        const betting = b.units.some(v => v.side === side && v.st !== 'die' && NV.ab(v.def, 'gamble') && !v.gbDone);
        if (betting && danger < 2) return;
        if (!myCount[s.party[gi].id] && danger === 0 && s.farm >= 1 && money >= Math.max(350, cap * 0.3) && b.canSummon(side, gi)) {
          b.command(side, { a: 'sum', i: gi }); return;
        }
      }

      // 切り札（大型）をためる
      let budget = money;
      if (this.bombIdx >= 0) {
        const bomb = s.party[this.bombIdx];
        // 切り札が さいふに 入りきらない時は とうしする
        if (b.cost(side, bomb) > cap && farmCost > 0 && danger === 0 && s.farm + 1 >= this.farmTarget) {
          if (money >= farmCost && b.canInvest(side, 0)) { b.command(side, { a: 'farm', b: 0 }); return; }
        }
        if (b.canSummon(side, this.bombIdx)) { b.command(side, { a: 'sum', i: this.bombIdx }); return; }
        const cost = b.cost(side, bomb);
        // 上限を こえて 大豆が ある時（ナパかぶの ぼうとう）は ためずに つかう
        // のこり 1ぷん（ラストスパート）は ためずに ぜんぶ つかう
        const saving = b.timeLeft() > 60 && money <= cap && cap >= cost && s.farm + 1 >= Math.min(this.farmTarget, 6) && b.roomFor(side, bomb);
        if (saving) {
          if (money - cost >= 150) budget = money - cost;   // 切り札の ぶんは もう ある：あまりで 出す（再生産まちの 間に ためこまない）
          else {
            // 基本はためる。城の目の前に敵がいて壁がいない時だけ安い壁を出す
            if (!(danger === 2 && walls === 0)) return;
            budget = Math.min(money, 160);
          }
        }
      }

      // アタック型：少しずつ出すと各個撃破されるので、相手が守っている時は ためてから まとめて出す
      if (this.arch === 'beat' && this.level >= 1) {
        if (danger === 2 || money < 60) this.burst = 0;
        if (this.burst <= 0 && danger < 2 && mine <= 2 && enemyCount >= 2) {
          const goal = Math.min(cap * 0.85, 420 + s.farm * 110);
          if (money < goal) return;
          this.burst = 5;
        }
      }

      // 候補を採点（お金が足りなくても「次に出したいもの」を決めて、ためる）
      let best = -1, bestScore = 0;
      const scores = [];
      s.party.forEach((def, i) => {
        if (i === this.bombIdx) return;
        if (s.cds[i] > 0.5) return;
        if (!b.canSummon(side, i) && s.money >= b.cost(side, def)) return; // 上限などで出せない
        let sc = 1;
        // アホラジ・ダイズウイルス：ひとりで 出しても 意味がない。城の前に なかまが いる時だけ いっしょに 出す
        const cr = NV.ab(def, 'carry') || NV.ab(def, 'copy');
        if (cr) {
          const near = b.units.filter(v => v.side === side && v.st !== 'die' && !v.air && !NV.ab(v.def, 'carry') && !NV.ab(v.def, 'copy') && Math.abs(v.x - C.BASE_X[side]) <= cr.radius * 0.8);
          const ok = NV.ab(def, 'carry') ? near.length >= 2 : near.length >= 2 && near.some(v => v.def.abilities.length || v.def.area);
          if (!ok) return;
          sc = 3.2;
        }
        else switch (def.ai) {
          case 'fodder': sc = danger ? 1.5 : enemyCount ? 1.0 : 0.6; break;
          case 'wall': sc = danger ? (walls === 0 ? 3 : walls === 1 ? 1.3 : 0.5) : enemyCount ? (walls === 0 ? 1.5 : 0.6) : 0.4; break;
          case 'bigwall': sc = enemyCount ? 1.8 : 0.7; break;
          case 'dps': sc = 1.4 + (walls ? 0.3 : 0); break;
          case 'ranged': sc = 1.5 + (walls ? 0.5 : -0.4); break;
          case 'control': sc = 1.4 + (walls ? 0.4 : -0.3) + (enemyCount > 4 ? 0.4 : 0); break;
          case 'rush': sc = 1.3 + (danger ? 0.3 : 0); break;
          case 'swarm': sc = b.time() < 70 ? 1.9 : 1.2; break;
          case 'support': sc = mine >= 3 && supports < 2 ? 1.8 : 0.2; break;
          // いしゃ：妨害を うけている 味方が 多い 時（カリフラーに された・ウイルスで 変な 動きを している 味方も）
          case 'cure': {
            let n = 0;
            for (const v of b.units) if (v.side === side && v.st !== 'die' && (v.slowT > 0 || v.stopT > 0 || v.weakT > 0 || v.vulnT > 0 || v.auraSlowM < 1 || v.origDef)) n++;
            sc = n >= 3 ? 2.6 : n >= 2 ? 1.2 : 0.15;
            break;
          }
          // いぬ：玉を なげる（場に 玉が たくさん ある時は ひかえる）
          case 'orb': {
            const onField = b.orbs.filter(o => o.side === side).length;
            sc = s.wish ? 0 : s.orbN + onField >= 9 ? 0.05 : 0.9;
            break;
          }
          // けんけん：前線を まもる 味方が いる 時に 出す（ねがい 待ちの 間は 出さない）
          case 'dig': sc = s.wish ? 0 : mine >= 2 && danger < 2 ? 1.4 : 0.2; break;
          // ナパかぶ：大豆が それなりに ある時に 勝負（とうしLvが 高いほど 強気）
          case 'gamble': sc = danger < 2 && money >= cap * 0.5 && s.farm >= 1 && !myCount[def.id] ? 0.8 + s.farm * 0.15 : 0.05; break;
          // つれかえる：体力の へった 味方（それなりに 高い キャラ）が いて、カエルが まだ 少ない 時
          case 'rescue': {
            let hurt = 0;
            for (const v of b.units) if (v.side === side && v.st !== 'die' && !v.air && v.def.speed > 0 && v.def.cost >= 200 && v.hp < v.maxHp * 0.6) hurt++;
            sc = hurt && (myCount[def.id] || 0) < Math.min(2, hurt) ? 1.6 + hurt * 0.3 : 0.1;
            break;
          }
          case 'warcry': sc = mine >= 6 ? 2.2 : 0.3; break;
          case 'siege': sc = 1.5 + (enemyCount < 4 ? 0.5 : 0); break;
          case 'econ': {
            const ab = def.abilities.map(a => a.type);
            if (ab.includes('income') || ab.includes('commute')) sc = danger ? 0.2 : 2.2;
            else if (ab.includes('bank')) sc = s.farm >= 3 && danger < 2 ? 1.9 : 0.4;
            else sc = (myCount[def.id] ? 0.1 : enemyCount ? 1.4 : 0.6);
            break;
          }
          case 'antibig': sc = enemyBig ? 2.6 : 0.8; break;
          case 'meta': sc = enemyThief && !myCount[def.id] ? 2.4 : 0.15; break;
          // 牙のシャーク：敵が 多い時に いかく
          case 'intim': sc = enemyCount >= 4 ? 2.4 : enemyCount >= 2 ? 1.0 : 0.2; break;
          // ブチョー：右どなりが 再生産中で、両方 出せる 大豆が ある時
          case 'reset': {
            const rj = i + ((NV.ab(def, 'resetRight') || {}).left ? -1 : 1), nd = s.party[rj];
            sc = nd && s.cds[rj] > 3 && money >= b.cost(side, def) + b.cost(side, nd) && b.roomFor(side, nd) ? 2.6 : 0.05;
            break;
          }
          // おにそいしゅぎのぶた：とうしを 上げる
          case 'invest': sc = s.farm < C.FARM.length - 1 && danger < 2 ? 2.2 : 0.05; break;
          // ネズてん：ひっさつ技が まだ 半分も たまっていない時
          case 'hissatsu': sc = 0.02; break;
          // 巨大溶岩龍：やける 敵が 多くて、やける 味方が すくない 時
          case 'magma': {
            const wp = NV.ab(def, 'magmaWipe').hp;
            let nf = 0, nm = 0;
            for (const v of b.units) { if (v.st === 'die' || v.hp > wp) continue; if (v.side === side) nm++; else nf++; }
            sc = nf - nm * 0.7 >= 4 ? 3.2 : nf - nm * 0.7 >= 2 && danger ? 2 : 0.05;
            break;
          } // ゲージ まんたんの時に 上で 出す
          case 'ultfill': sc = s.ultT < s.castle.ult.charge * 0.5 && (enemyCount >= 3 || danger) ? 2.4 : 0.05; break;
          default: sc = 1;
        }
        if (def.area && def.atk > 0 && enemyCount >= 4) sc += 0.8;
        // 値段が さがっている（安くなる キャラ・ラジ割引）ときは お買い得
        { const r = b.cost(side, def) / Math.max(1, def.cost); if (r < 0.95 && !(s.fx.saleT > 0) && danger < 2) sc *= 1 + (1 - r) * 0.8; }
        if (this.burst > 0) { if (def.ai === 'swarm' && (myCount[def.id] || 0) >= 2) sc *= 0.6; if (def.ai === 'support' || def.ai === 'warcry') sc = Math.max(sc, mine >= 2 ? 1.8 : 0.9); }
        sc /= 1 + 0.12 * (myCount[def.id] || 0); // いろいろ出す
        sc *= 1 + (this.rand() - 0.5) * this.noise;
        scores.push({ i, sc, def });
        if (sc > bestScore) { bestScore = sc; best = i; }
      });
      let threshold = this.arch === 'ctrl' && danger === 0 && enemyCount === 0 ? 1.2 : 0.6;
      if (money > cap * 0.85) threshold = 0.2;
      if (best < 0 || bestScore < threshold) {
        if (farmCost > 0 && money >= farmCost + 400 && danger === 0) {
          let br = this.nextInvest();
          if (br < 0) br = this.pickBranch();
          if (br < 0 && b.canInvest(side, 0)) br = 0;
          if (br >= 0) b.command(side, { a: 'farm', b: br });
        }
        return;
      }
      const pick = s.party[best];
      if (this.burst > 0) threshold = 0.3;
      if (b.cost(side, pick) <= budget && b.canSummon(side, best)) {
        b.command(side, { a: 'sum', i: best });
        if (pick.ai === 'reset' && s.party[best + 1]) this.wait = 4; // すぐ 右どなりも 出す
        if (this.burst > 0) this.burst--;
        return;
      }
      if (this.burst > 0) {
        // まとめ出し中は、出せるものを どんどん出す
        const alt = scores.filter(o => b.canSummon(side, o.i) && b.cost(side, o.def) <= budget).sort((x, y) => y.sc - x.sc)[0];
        if (alt && alt.sc >= 0.3) { b.command(side, { a: 'sum', i: alt.i }); this.burst--; return; }
      }
      // 足りない：ピンチなら安い壁で時間かせぎ、それ以外はためる
      if (danger === 2 && walls < 2) {
        const cheap = scores.filter(o => (o.def.ai === 'wall' || o.def.ai === 'fodder' || o.def.ai === 'swarm') && b.canSummon(side, o.i) && b.cost(side, o.def) <= budget)
          .sort((x, y) => y.sc - x.sc)[0];
        if (cheap) b.command(side, { a: 'sum', i: cheap.i });
      }
    }
  }

  // デッキからCPUの性格をきめる
  NV.Cpu = Cpu;
  NV.pickCpuParty = function (choice, rand) {
    const r = rand || Math.random;
    let pool = NV.PRESETS;
    if (choice && choice !== 'random') pool = NV.PRESETS.filter(p => p.arch === choice);
    const p = pool[Math.floor(r() * pool.length)];
    return { units: p.units.slice(), castle: p.castle || 'futsuu' };
  };
})(typeof window !== 'undefined' ? window : globalThis);
