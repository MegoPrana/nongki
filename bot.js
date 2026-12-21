// NONGKI! bots: pick an action for a bot player. Uses Math.random (bots run on the host only).
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Engine;

  function bestColor(hand) {
    const n = { r: 0, y: 0, g: 0, b: 0 };
    for (const c of hand) if (c.c !== 'w') n[c.c] += c.k === 'num' ? 1 : 1.5;
    let best = E.COLORS[Math.floor(Math.random() * 4)], v = -1;
    for (const k of E.COLORS) if (n[k] > v) { v = n[k]; best = k; }
    return best;
  }

  // Returns a list of actions to send in order (for example [{t:'uno'}, {t:'play',...}]).
  function decide(s, pi) {
    const me = s.players[pi];
    if (s.phase === 'roulette') return [{ t: 'roulette', color: bestColor(me.hand) }];
    if (s.phase !== 'play' || s.cur !== pi) return [];

    const options = E.playable(s, pi);
    if (!options.length) return [{ t: 'draw' }];

    const nextI = E.step(s, pi, 1);
    const next = s.players[nextI];
    const danger = next.hand.length <= 3;
    const others = s.players.map((q, i) => ({ q, i })).filter((o) => o.i !== pi && !o.q.out);
    const fewest = others.reduce((a, b) => (b.q.hand.length < a.q.hand.length ? b : a));

    const score = (c) => {
      let v = 0;
      const dv = E.drawVal(c);
      if (s.stack > 0) return 100 - dv; // stack with the smallest card that works
      if (c.k === 'num') {
        v = 10 + c.v * 0.3;
        if (s.cfg.sevenZero && c.v === 7) v = fewest.q.hand.length < me.hand.length - 1 ? 40 : -20;
        if (s.cfg.sevenZero && c.v === 0) {
          const n = s.players.length;
          let pv = pi; do { pv = (pv - s.dir + n) % n; } while (s.players[pv].out);
          v = s.players[pv].hand.length < me.hand.length ? 35 : -15;
        }
      } else if (c.k === 'discard') {
        v = 12 + me.hand.filter((x) => x.c === c.c).length * 6;
      } else if (dv > 0) {
        v = danger ? 50 + dv : 4 + (E.isWild(c) ? -dv : 0);
        if (me.hand.length <= 3) v += 25;
      } else if (c.k === 'skip' || c.k === 'rev' || c.k === 'skipall') {
        v = danger ? 30 : 8;
        if (c.k === 'skipall') v += 6;
      } else if (c.k === 'roulette') {
        v = danger ? 45 : 2;
      }
      if (E.isWild(c)) v -= 5; // keep wilds for later
      if (c.c === s.color) v += 3;
      return v + Math.random() * 4;
    };

    options.sort((a, b) => score(b) - score(a));
    const card = options[0];
    const act = { t: 'play', card: card.id };
    if (s.mustPlay == null && Math.random() < 0.85) {
      const tw = E.twinsOf(s, pi, card);
      const sameColor = me.hand.filter((c) => c.c === card.c && c.id !== card.id).length;
      if (tw.length && !(card.k === 'discard' && sameColor > tw.length)) act.extra = tw.map((c) => c.id);
    }
    if (E.isWild(card) && card.k !== 'roulette') act.color = bestColor(me.hand.filter((c) => c.id !== card.id));
    if (s.cfg.sevenZero && card.k === 'num' && card.v === 7) act.target = fewest.i;
    const out = [];
    const left = me.hand.length - 1 - (act.extra ? act.extra.length : 0);
    if (left === 1 && me.hand.length >= 2 && !me.uno && Math.random() < 0.8) out.push({ t: 'uno' });
    out.push(act);
    return out;
  }

  const Bot = { decide, bestColor };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bot;
  else root.Bot = Bot;
})(typeof self !== 'undefined' ? self : this);
