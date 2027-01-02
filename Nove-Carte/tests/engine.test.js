import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyMove, legalMoves, viewFor, autoMove, rank, decksFor, minDecks } from '../js/engine.js';
import { autoPlay, botMove } from '../js/bot.js';
import { AWARDS, LEVELS, awardsFor, cleanBadges, levelOf, mergeBadges } from '../js/awards.js';
import { DEAL, TIPS, guideGame, nextTip } from '../js/guide.js';
import { decode, encode, isClip, MAX_MS, RATE, tidy } from '../js/clip.js';
import { readFileSync } from 'node:fs';

const C = (r, s = 0, d = 0) => d * 52 + s * 13 + r - 2;
const ranks = (a) => a.map(rank);

/** Partita in corso con carte scelte; tocca al giocatore 0. */
function table(players, { pile = [], deck = [] } = {}) {
  return {
    phase: 'play', deck, pile, burned: [], turn: 0, again: false, placed: 0, seq: 0, log: [],
    players: players.map((p, i) => ({ name: 'P' + i, hand: [], up: [], down: [C(3, 3), null, null], ready: true, place: 0, ...p })),
  };
}

test('distribuzione e numero di mazzi', () => {
  assert.deepEqual([2, 4, 5, 8, 9, 12].map(decksFor), [1, 1, 2, 2, 3, 3]);
  for (let n = 2; n <= 12; n++) {
    const g = createGame(Array(n).fill('x'));
    for (const p of g.players) assert.deepEqual([p.hand.length, p.up.length, p.down.length], [3, 3, 3]);
    assert.equal(g.deck.length, decksFor(n) * 52 - n * 9);
    assert.ok(g.deck.length > 0);
  }
  assert.throws(() => createGame(['solo']));
  assert.throws(() => createGame(Array(13).fill('x')));
});

test('scambio iniziale: qualsiasi carta, stesso posto, annullabile, bloccato dopo Pronto', () => {
  const g = createGame(['a', 'b']);
  const p = g.players[0];
  p.up = [C(3), C(4), C(5)]; p.hand = [C(13), C(14), C(3, 1)]; p.down = [C(9), C(9, 1), C(9, 2)];
  p.dealt = { up: [...p.up], hand: [...p.hand] };
  applyMove(g, 0, { t: 'swap', up: C(3), hand: C(13) });
  assert.deepEqual(ranks(p.up), [13, 4, 5]);
  applyMove(g, 0, { t: 'swap', up: C(4), hand: C(3, 1) }); // anche una più bassa
  assert.deepEqual(ranks(p.up), [13, 3, 5]);
  assert.throws(() => applyMove(g, 0, { t: 'swap', up: p.down[0], hand: C(14) }));
  applyMove(g, 0, { t: 'unswap' });
  assert.deepEqual(ranks(p.up), [3, 4, 5]);
  applyMove(g, 0, { t: 'ready' });
  assert.throws(() => applyMove(g, 0, { t: 'swap', up: C(3), hand: C(13) }));
  assert.equal(g.phase, 'swap');
  applyMove(g, 1, { t: 'ready' });
  assert.equal(g.phase, 'play');
});

test('uguale o superiore, asso sopra il re', () => {
  const g = table([{ hand: [C(12), C(13, 1), C(14)] }, {}], { pile: [C(13)] });
  assert.deepEqual(ranks(legalMoves(g, 0).cards), [13, 14]);
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(12)] }));
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(13, 1), C(14)] }), /stesso valore/);
  assert.throws(() => applyMove(g, 0, { t: 'take' }));
  assert.throws(() => applyMove(g, 0, { t: 'risk' }));
  assert.throws(() => applyMove(g, 1, { t: 'take' }), /turno/);
});

test('più carte uguali insieme, poi si pesca fino a 3', () => {
  const g = table([{ hand: [C(5), C(5, 1), C(9)] }, {}], { deck: [C(3), C(4), C(6)] });
  applyMove(g, 0, { t: 'play', cards: [C(5), C(5, 1)] });
  assert.equal(g.players[0].hand.length, 3);
  assert.equal(g.pile.length, 2);
  assert.equal(g.turn, 1);
});

test('con più di 3 carte in mano non si pesca', () => {
  const g = table([{ hand: [C(5), C(6), C(7), C(8)] }, {}], { deck: [C(3)] });
  applyMove(g, 0, { t: 'play', cards: [C(5)] });
  assert.equal(g.players[0].hand.length, 3);
  assert.equal(g.deck.length, 1);
});

test('10 elimina le carte e passa il turno', () => {
  const g = table([{ hand: [C(10), C(4)] }, {}], { pile: [C(13), C(14)] });
  applyMove(g, 0, { t: 'play', cards: [C(10)] });
  assert.equal(g.pile.length, 0);
  assert.equal(g.burned.length, 3);
  assert.equal(g.turn, 1);
});

test('2 azzera e rigioca lo stesso con qualsiasi carta', () => {
  const g = table([{ hand: [C(2), C(3), C(4)] }, {}], { pile: [C(13)], deck: [C(7)] });
  applyMove(g, 0, { t: 'play', cards: [C(2)] });
  assert.equal(g.turn, 0);
  assert.equal(g.again, true);
  assert.equal(g.players[0].hand.length, 3);
  assert.equal(legalMoves(g, 0).cards.length, 3);
  applyMove(g, 0, { t: 'play', cards: [C(3)] });
  assert.equal(g.turn, 1);
  assert.equal(g.again, false);
});

test('chi non può giocare prende tutto e tocca al successivo', () => {
  const g = table([{ hand: [C(3), C(4), C(5)] }, {}], { pile: [C(12), C(13)] });
  assert.deepEqual([legalMoves(g, 0).take, legalMoves(g, 0).risk], [true, false]);
  assert.throws(() => applyMove(g, 0, { t: 'risk' }));
  applyMove(g, 0, { t: 'take' });
  assert.equal(g.players[0].hand.length, 5);
  assert.equal(g.pile.length, 0);
  assert.equal(g.turn, 1);
});

test('rischio dal mazzo: riuscito, fallito, 2 e 10', () => {
  const mk = (c) => table([{ hand: [C(3), C(4), C(5)] }, {}], { pile: [C(12)], deck: [C(6), c] });
  let g = mk(C(12, 1)); applyMove(g, 0, { t: 'risk' });
  assert.deepEqual([g.pile.length, g.turn, g.players[0].hand.length], [2, 1, 3]);
  g = mk(C(9)); applyMove(g, 0, { t: 'risk' });
  assert.deepEqual([g.pile.length, g.turn, g.players[0].hand.length], [0, 1, 5]);
  g = mk(C(2)); applyMove(g, 0, { t: 'risk' });
  assert.deepEqual([g.pile.length, g.turn, g.again], [2, 0, true]);
  g = mk(C(10)); applyMove(g, 0, { t: 'risk' });
  assert.deepEqual([g.pile.length, g.turn], [0, 1]);
});

test('ordine mano, scoperte, coperte', () => {
  const g = table([{ hand: [C(5)], up: [null, C(6), null], down: [C(3), C(14), null] }, { hand: [C(14, 1), C(2)] }]);
  assert.equal(legalMoves(g, 0).source, 'hand');
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(6)] }));
  assert.throws(() => applyMove(g, 0, { t: 'blind', slot: 0 }));
  applyMove(g, 0, { t: 'play', cards: [C(5)] });
  g.turn = 0;
  assert.equal(legalMoves(g, 0).source, 'up');
  applyMove(g, 0, { t: 'play', cards: [C(6)] });
  g.turn = 0;
  assert.equal(legalMoves(g, 0).source, 'down');
  assert.throws(() => applyMove(g, 0, { t: 'blind', slot: 2 }));
  applyMove(g, 0, { t: 'blind', slot: 0 }); // un 3 sopra il 6: fallisce
  assert.deepEqual(ranks(g.players[0].hand), [5, 6, 3]);
  assert.equal(legalMoves({ ...g, turn: 0 }, 0).source, 'hand');
});

test('scoperte solo a mano finita; le uguali si uniscono alle ultime carte in mano', () => {
  const mk = (hand, deck = []) => table([{ hand, up: [C(5, 1), C(13), C(5, 2)] }, {}], { pile: [C(4)], deck });
  let g = mk([C(5), C(9)]); // resta il 9: niente scoperte
  assert.deepEqual(legalMoves(g, 0).extra, []);
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(5), C(5, 1)] }));
  g = mk([C(5), C(5, 3)]);
  assert.deepEqual(legalMoves(g, 0).extra, [C(5, 1), C(5, 2)]);
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(5, 1)] }), /mano/);
  assert.throws(() => applyMove(g, 0, { t: 'play', cards: [C(5), C(5, 1)] }), /mano/);
  applyMove(g, 0, { t: 'play', cards: [C(5), C(5, 3), C(5, 1), C(5, 2)] });
  assert.deepEqual(g.players[0].up, [null, C(13), null]); // il re resta al suo posto
  assert.deepEqual([g.players[0].hand.length, g.pile.length, g.log.at(-1).stage], [0, 5, 'up']);
  g = mk([C(5)], [C(8)]); // con il mazzo ancora presente non si può
  assert.deepEqual(legalMoves(g, 0).extra, []);
});

test('avviso quando finiscono mano e scoperte, anche dopo aver raccolto', () => {
  const g = table([{ hand: [C(5)], up: [null, C(6), null] }, {}]);
  applyMove(g, 0, { t: 'play', cards: [C(5)] });
  assert.equal(g.log.at(-1).stage, 'up');
  g.turn = 0;
  applyMove(g, 0, { t: 'play', cards: [C(6)] });
  assert.equal(g.log.at(-1).stage, 'down');
  const h = table([{ hand: [C(3)], up: [C(6), null, null] }, {}], { pile: [C(9), C(13)] });
  applyMove(h, 0, { t: 'take' });
  h.turn = 0;
  assert.throws(() => applyMove(h, 0, { t: 'play', cards: [C(6)] }));
  applyMove(h, 0, { t: 'play', cards: [C(3)] });
  assert.equal(h.log.at(-1).stage, undefined);
});

test('carta uguale appena pescata: si aggiunge finché il prossimo non gioca', () => {
  const mk = () => table([{ hand: [C(5), C(8), C(9)] }, { hand: [C(6), C(7), C(12)] }, {}], { deck: [C(4), C(11), C(5, 2), C(5, 1)] });
  let g = mk();
  applyMove(g, 0, { t: 'play', cards: [C(5)] });
  assert.deepEqual([legalMoves(g, 0).add, legalMoves(g, 1).add, g.turn], [[C(5, 1)], [], 1]);
  const turnSeq = g.turnSeq;
  applyMove(g, 0, { t: 'add' }); // pesca un altro 5 e può continuare
  assert.deepEqual(legalMoves(g, 0).add, [C(5, 2)]);
  applyMove(g, 0, { t: 'add' });
  assert.deepEqual([g.pile.length, g.turn, g.turnSeq, legalMoves(g, 0).add.length, g.players[0].hand.length], [3, 1, turnSeq, 0, 3]);
  assert.throws(() => applyMove(g, 0, { t: 'add' }));
  g = mk();
  applyMove(g, 0, { t: 'play', cards: [C(5)] });
  assert.throws(() => applyMove(g, 1, { t: 'add' }));
  applyMove(g, 1, { t: 'play', cards: [C(6)] });
  assert.throws(() => applyMove(g, 0, { t: 'add' }), /tardi/);
});

test('chi chiude con un 2 passa il turno; classifica', () => {
  const g = table([{ hand: [C(2)], down: [null, null, null] }, {}, {}, {}, {}]);
  applyMove(g, 0, { t: 'play', cards: [C(2)] });
  assert.deepEqual([g.players[0].place, g.turn, g.phase], [1, 1, 'play']);
  const h = table([{ hand: [C(5)], down: [null, null, null] }, {}]);
  applyMove(h, 0, { t: 'play', cards: [C(5)] });
  assert.deepEqual([h.phase, h.players[1].place], ['end', 2]);
});

test('mosse malformate rifiutate senza cambiare lo stato', () => {
  const g = table([{ hand: [C(5), C(6), C(7)] }, {}], { deck: [C(8)] });
  const before = JSON.stringify(g);
  for (const m of [null, 1, {}, { t: 'play' }, { t: 'play', cards: [] }, { t: 'play', cards: [C(5), C(5)] }, { t: 'play', cards: ['x'] }, { t: 'blind', slot: 0 }, { t: 'constructor' }]) {
    assert.throws(() => applyMove(g, 0, m));
  }
  assert.throws(() => applyMove(g, 99, { t: 'take' }));
  assert.equal(JSON.stringify(g), before);
});

test('la vista non contiene carte nascoste', () => {
  const g = createGame(['a', 'b', 'c']);
  const v = viewFor(g, 0);
  const seen = new Set();
  JSON.stringify(v, (k, x) => { if (k === 'up' || k === 'hand' || k === 'pile' || k === 'cards') [].concat(x).forEach((c) => seen.add(c)); return x; });
  assert.equal(v.players[1].hand, 3); // solo il numero
  assert.deepEqual(v.players[1].down, [true, true, true]);
  assert.deepEqual(Object.keys(v.players[1]).sort(), ['down', 'hand', 'name', 'place', 'ready', 'up']);
  assert.equal(v.deck, g.deck.length);
  assert.ok(!('dealt' in v));
});

test('numero di mazzi scelto, mai meno del necessario', () => {
  const cards = (n, decks) => { const g = createGame(Array(n).fill('x'), { decks }); return g.deck.length + n * 9; };
  assert.deepEqual([cards(2, 3), cards(5, 1), cards(6, 1), cards(12, 1), cards(3), cards(2, 99)], [156, 52, 104, 156, 52, 312]);
  assert.equal(minDecks(5), 1);
});

test('i bot fanno solo mosse valide, tengono scoperte le carte migliori e finiscono la partita', () => {
  for (let n = 2; n <= 12; n++) {
    for (let k = 0; k < 60; k++) {
      const g = createGame(Array(n).fill('x'), { decks: 1 + (k % 4) });
      for (let i = 0; i < n; i++) {
        for (let m; (m = botMove(viewFor(g, i)));) { applyMove(g, i, m); if (g.phase !== 'swap') break; }
      }
      assert.equal(g.phase, 'play');
      let moves = 0;
      while (g.phase === 'play') {
        assert.ok(++moves < 20000);
        const i = g.chain ? g.chain.p : g.turn;
        applyMove(g, i, autoPlay(g, i, true));
      }
    }
  }
});

test('partite casuali da 2 a 12 giocatori', () => {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  let longest = 0;
  for (let n = 2; n <= 12; n++) {
    for (let k = 0; k < 300; k++) {
      const g = createGame(Array.from({ length: n }, (_, i) => 'P' + i));
      const total = decksFor(n) * 52;
      g.players.forEach((_, i) => applyMove(g, i, { t: 'ready' }));
      let moves = 0;
      while (g.phase === 'play') {
        assert.ok(++moves < 50000, 'partita senza fine');
        const i = g.turn;
        const l = legalMoves(g, i);
        let m;
        if (k % 2) m = autoPlay(g, i, false);
        else if (l.source === 'down') m = { t: 'blind', slot: pick(l.slots) };
        else if (l.take) m = { t: l.risk && Math.random() < 0.5 ? 'risk' : 'take' };
        else {
          const r = rank(pick(l.cards));
          const same = [...l.cards, ...l.extra].filter((c) => rank(c) === r);
          m = { t: 'play', cards: Math.random() < 0.5 ? same : [same[0]] };
        }
        applyMove(g, i, m);
        if (g.chain && Math.random() < 0.5) applyMove(g, g.chain.p, { t: 'add' });
        const all = [...g.deck, ...g.pile, ...g.burned, ...g.players.flatMap((p) => [...p.hand, ...[...p.up, ...p.down].filter((c) => c !== null)])];
        assert.equal(all.length, total);
        if (moves % 25 === 0) assert.equal(new Set(all).size, total);
      }
      longest = Math.max(longest, moves);
      const places = g.players.map((p) => p.place).filter(Boolean).sort();
      assert.deepEqual(places, n === 2 ? [1, 2] : [1, 2, 3]);
    }
  }
  console.log('partita più lunga:', longest, 'mosse');
});

test('chi sostituisce finisce anche le partite che la mossa semplice ripeterebbe all’infinito', () => {
  for (let k = 0; k < 12000; k++) {
    const g = createGame(['a', 'b', 'c']);
    g.players.forEach((_, i) => applyMove(g, i, { t: 'ready' }));
    while (g.phase === 'play') { applyMove(g, g.turn, autoPlay(g, g.turn, false)); assert.ok(g.seq < 5000, 'partita senza fine'); }
  }
});

test('contatori per i premi: giusti e mai visibili agli altri', () => {
  const g = createGame(['a', 'b']);
  const set = (i, hand) => Object.assign(g.players[i], { hand, ready: true });
  const c = (r, s = 0) => s * 13 + r - 2;
  Object.assign(g, { phase: 'play', turn: 0, pile: [c(9)], deck: [c(4), c(12), c(5), c(6), c(10, 1)] });
  set(0, [c(2), c(10), c(3)]); set(1, [c(3, 1), c(4, 1), c(5, 1)]);
  applyMove(g, 0, { t: 'play', cards: [c(2)] });      // pesca il 10 di quadri
  applyMove(g, 0, { t: 'play', cards: [c(10), c(10, 1)] });
  const { tens, twos, burned, set: largest, taken } = g.players[0].stats;
  assert.deepEqual([tens, twos, burned, largest, taken], [2, 1, 2, 2, undefined]);
  g.pile = [c(8)]; g.deck = [c(3, 2), c(9, 2)]; g.turn = 1;
  applyMove(g, 1, { t: 'risk' });                     // 9: va bene
  assert.equal(g.players[1].stats.risks, 1);
  g.pile = [c(8), c(8, 1)]; g.deck = [c(3, 3)]; g.turn = 1; g.chain = null; g.players[1].hand = [c(4, 1)];
  applyMove(g, 1, { t: 'risk' });                     // 3: non va bene
  assert.deepEqual([g.players[1].stats.fails, g.players[1].stats.taken], [1, 3]);
  assert.ok(!JSON.stringify(viewFor(g, 0)).includes('stats'));
});

test('premi: soglie, parità, massimo due a testa e partite vecchie', () => {
  const p = (o, place = 0) => ({ place, stats: { taken: 1, tens: 1, twos: 0, risks: 0, fails: 0, adds: 0, ...o } });
  const ids = (list) => awardsFor(list).map((a) => a.id);
  assert.deepEqual(ids([p({ taken: 11, tens: 1 }), p({})]), []);
  assert.deepEqual(awardsFor([p({ tens: 3 }), p({ tens: 3 }), p({ twos: 2 })]), [{ id: 'time', p: 2, n: 2 }]);
  const all = awardsFor([p({ taken: 40, tens: 4, twos: 4 }), p({ adds: 2 }), p({ risks: 2 })]);
  assert.deepEqual([...new Set(all.map((a) => a.p))].sort(), [0, 1, 2]);
  assert.equal(ids([p({ taken: 40, tens: 4, twos: 4, fails: 5 }), p({})]).length, 2);
  assert.deepEqual(ids([p({ taken: 0 }, 1), p({}, 2)]), ['clean']);
  assert.deepEqual(ids([p({ taken: 0 }, 1), p({ taken: 0 }, 2)]), []);
  assert.deepEqual(ids([p({ taken: 0 }), p({}, 1)]), []); // non è arrivato sul podio
  assert.deepEqual(ids([p({ peak: 15 }, 2), p({ peak: 9 }, 1)]), ['comeback']);
  assert.deepEqual(ids([p({ tens: 5 }), {}]), []);
  assert.equal(Object.keys(AWARDS).length, 28);
  for (const a of Object.values(AWARDS)) assert.ok(a.title && a.how && a.why(3));
});

test('contatori nuovi: bruciate, tris, assi, coperte, mano più grande, stesso valore, dispetti', () => {
  const c = (r, s = 0) => s * 13 + r - 2;
  const g = createGame(['a', 'b']);
  g.players.forEach((x) => { x.ready = true; });
  const turn = (i, o, pile) => Object.assign(g, { phase: 'play', turn: i, chain: null, pile, deck: [] }) && Object.assign(g.players[i], { up: [c(3), c(4), c(5)], down: [c(6), c(7), c(8)], ...o });
  const s = (i) => g.players[i].stats;
  turn(0, { hand: [c(10), c(3, 1)] }, [c(3), c(4), c(5), c(6)]);
  applyMove(g, 0, { t: 'play', cards: [c(10)] });
  assert.equal(s(0).burned, 4);
  turn(0, { hand: [c(14), c(14, 1), c(14, 2), c(3, 1)] }, [c(14, 3)]);
  applyMove(g, 0, { t: 'play', cards: [c(14), c(14, 1), c(14, 2)] });
  assert.deepEqual([s(0).set, s(0).aces, s(0).copies], [3, 3, 1]);
  turn(1, { hand: [c(3, 2)] }, g.pile);
  applyMove(g, 1, { t: 'take' });
  assert.deepEqual([s(0).spite, s(1).peak, s(1).taken], [1, 5, 4]);
  turn(1, { hand: [], up: [null, null, null] }, [c(3)]);
  applyMove(g, 1, { t: 'blind', slot: 0 });
  assert.equal(s(1).blinds, 1);
  delete g.players[1].stats; turn(1, { hand: [c(9), c(3, 3)] }, [c(9, 1)]); // partita salvata da una versione vecchia
  applyMove(g, 1, { t: 'play', cards: [c(9)] });
});

test('Pronto si può annullare finché manca qualcuno', () => {
  const g = createGame(['a', 'b', 'c']);
  const before = [...g.players[0].up];
  assert.throws(() => applyMove(g, 0, { t: 'unready' }));
  applyMove(g, 0, { t: 'ready' });
  applyMove(g, 1, { t: 'ready' });
  applyMove(g, 0, { t: 'unready' });
  applyMove(g, 0, { t: 'swap', up: g.players[0].up[0], hand: g.players[0].hand[0] });
  applyMove(g, 0, { t: 'unswap' });
  assert.deepEqual(g.players[0].up, before);
  applyMove(g, 2, { t: 'ready' });
  assert.equal(g.phase, 'swap');
  applyMove(g, 0, { t: 'ready' });
  assert.equal(g.phase, 'play');
  assert.throws(() => applyMove(g, 1, { t: 'unready' }), /appena iniziata/);
});

test('partita guidata: seguendo i suggerimenti compaiono tutti e si vince; giocando a caso finisce sempre', () => {
  assert.equal(new Set([...DEAL.me.flat(), ...DEAL.bot.flat(), ...DEAL.deck]).size, 28);
  const follow = (v, tip) => {
    const of = (r) => v.legal.cards.filter((c) => rank(c) === r);
    if (tip === 'stuck') return { t: v.legal.risk ? 'risk' : 'take' };
    if (tip === 'two' || tip === 'ten') return { t: 'play', cards: of(tip === 'two' ? 2 : 10).slice(0, 1) };
    if (tip === 'pair') return { t: 'play', cards: of(v.legal.cards.map(rank).find((r) => r !== 2 && r !== 10 && of(r).length > 1)) };
    return botMove(v);
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const wild = (v) => {
    const l = v.legal;
    if (v.phase === 'swap') return { t: 'ready' };
    if (l.add.length) return { t: 'add' };
    if (l.source === 'down') return { t: 'blind', slot: pick(l.slots) };
    return l.take ? { t: l.risk && Math.random() < 0.5 ? 'risk' : 'take' } : { t: 'play', cards: [pick(l.cards)] };
  };
  for (let k = 0; k < 400; k++) {
    const g = guideGame(['Tu', 'Bot']);
    const seen = [];
    const good = k < 200;
    while (g.phase !== 'end') {
      const i = g.phase === 'swap' ? (g.players[0].ready ? 1 : 0) : g.chain ? g.chain.p : g.turn;
      const v = viewFor(g, i);
      const tip = i === 0 && nextTip(v, seen);
      if (tip) { seen.push(tip.id); assert.ok(tip.text(v).length > 20 && !tip.text(v).includes('undefined')); }
      applyMove(g, i, i === 0 && good ? follow(v, tip?.id) : i === 0 ? wild(v) : botMove(v));
      assert.ok(g.seq < 20000);
    }
    if (good) { assert.equal(seen.length, TIPS.length); assert.equal(g.players[0].place, 1); }
  }
});

test('il numero di versione è lo stesso nella pagina e nella copia salvata', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.equal(read('js/update.js').match(/BUILD = (\d+)/)[1], read('sw.js').match(/nove-carte-v(\d+)'/)[1]);
  for (const f of read('js/app.js').matchAll(/from '\.\/(\w+)\.js'/g)) assert.ok(read('sw.js').includes(`js/${f[1]}.js`), f[1]);
});

test('registrazioni: piccole, fedeli, senza silenzi ai bordi e a volume uniforme', () => {
  const rate = 48000;
  const input = Float32Array.from({ length: rate * 5 }, (_, i) => (i < rate * 0.5 || i > rate * 1.5 ? 0 : 0.1 * Math.sin((2 * Math.PI * 440 * i) / rate)));
  const voice = tidy(input, rate);
  assert.ok(Math.abs(voice.length / RATE - 1.1) < 0.1, `durata ${voice.length / RATE}`);
  assert.ok(Math.abs(Math.max(...voice) - 0.92) < 0.02);
  const text = encode(voice);
  assert.ok(isClip(text));
  const back = decode(text);
  let noise = 0, signal = 0;
  for (let i = 0; i < voice.length; i++) { noise += (back[i] - voice[i]) ** 2; signal += voice[i] ** 2; }
  assert.ok(10 * Math.log10(signal / noise) > 20, 'rumore troppo alto');
  const long = tidy(Float32Array.from({ length: rate * 9 }, () => Math.random() - 0.5), rate);
  assert.equal(long.length, (RATE * MAX_MS) / 1000);
  assert.ok(isClip(encode(long)) && encode(long).length < 25000);
  assert.equal(tidy(new Float32Array(rate), rate), null);
  for (const bad of ['', 'a'.repeat(40000), '<b>', null, 3]) assert.ok(!isClip(bad));
});

test('contatori dei badge nuovi', () => {
  const c = (r, s = 0) => s * 13 + r - 2;
  const g = createGame(['a', 'b', 'c']);
  applyMove(g, 0, { t: 'swap', up: g.players[0].up[0], hand: g.players[0].hand[0] });
  applyMove(g, 0, { t: 'ready' });
  applyMove(g, 0, { t: 'unready' });
  const s = (i) => g.players[i].stats;
  assert.equal(s(0).swaps, 2);
  g.players.forEach((x) => { x.ready = true; });
  const turn = (i, o, pile = g.pile) => Object.assign(g, { phase: 'play', turn: i, chain: null, pile, deck: [] }) && Object.assign(g.players[i], { up: [c(3), c(4), c(5)], down: [c(6), c(7), c(8)], ...o });
  // un 10 subito dopo un 2
  turn(0, { hand: [c(2), c(10), c(12), c(4)] }, [c(3)]);
  applyMove(g, 0, { t: 'play', cards: [c(2)] });
  applyMove(g, 0, { t: 'play', cards: [c(10)] });
  assert.equal(s(0).combo, 1);
  turn(0, {}); applyMove(g, 0, { t: 'play', cards: [c(12)] });
  assert.deepEqual([s(0).court, s(0).streak], [1, 3]);
  // b raccoglie due volte di fila, poi si vendica su c
  turn(1, { hand: [c(3, 1), c(4, 1)] }); applyMove(g, 1, { t: 'take' });
  assert.deepEqual([s(1).heap, s(1).double, s(0).spite, s(0).revenge], [1, undefined, 1, undefined]);
  turn(1, {}, [c(14), c(14, 1)]); g.by = 2; applyMove(g, 1, { t: 'take' });
  assert.deepEqual([s(1).heap, s(1).double], [2, 1]);
  turn(1, {}, []); applyMove(g, 1, { t: 'play', cards: [c(14)] });
  turn(2, { hand: [c(3, 2)] }); applyMove(g, 2, { t: 'take' });
  assert.deepEqual([s(1).revenge, s(1).streak], [1, 1]);
  // l'unica che va bene tra sei
  turn(2, { hand: [3, 4, 5, 6, 7, 9].map((r) => c(r, 2)) }, [c(8)]); applyMove(g, 2, { t: 'play', cards: [c(9, 2)] });
  assert.equal(s(2).needle, 1);
  // mano finita per primo: vale una volta sola nella partita
  turn(2, { hand: [c(9, 3)] }); applyMove(g, 2, { t: 'play', cards: [c(9, 3)] });
  turn(0, { hand: [c(9)] }); applyMove(g, 0, { t: 'play', cards: [c(9)] });
  assert.deepEqual([s(2).sprint, s(0).sprint], [1, undefined]);
  // coperta fortunata che chiude la partita
  turn(0, { hand: [], up: [null, null, null], down: [null, c(10, 3), null] }); applyMove(g, 0, { t: 'blind', slot: 1 });
  assert.deepEqual([s(0).treasure, s(0).finale, g.players[0].place], [1, 1, 1]);
  assert.ok(!JSON.stringify(viewFor(g, 1)).includes('streak'));
});

test('raccolta: livelli, dati sbagliati, unione senza doppi conteggi', () => {
  assert.equal(levelOf(0), 0);
  LEVELS.forEach((l, i) => { assert.equal(levelOf(l.times), i + 1); assert.equal(levelOf(l.times - 1), i); });
  assert.equal(levelOf(9999), 5);
  assert.deepEqual(cleanBadges({ king: 2, boh: 3, ace: -1, torch: 1.5, time: '4', magnet: 1e9 }), { magnet: 9999, king: 2 });
  for (const bad of [null, undefined, 'x', 7, [], { __proto__: { king: 3 } }]) assert.deepEqual(cleanBadges(bad), {});
  assert.deepEqual(mergeBadges({ king: 2, ace: 1 }, { king: 3 }), { king: 3, ace: 1 });
  const a = { king: 3 };
  assert.deepEqual(mergeBadges(mergeBadges(a, a), a), a);
});

test('premi di fine partita calcolati dalle carte rimaste e dal podio', () => {
  const p = (place, left, stats = {}) => ({ place, hand: Array(left).fill(5), up: [null, null, null], down: [null, null, null], stats: { taken: 1, tens: 1, ...stats } });
  const ids = (l) => awardsFor(l).map((a) => a.id);
  assert.deepEqual(ids([p(1, 0), p(2, 0), p(3, 1)]), ['nearly']);
  assert.deepEqual(ids([p(1, 0), p(2, 0), p(3, 4)]), []);
  assert.deepEqual(ids([p(1, 0, { tens: 0 }), p(2, 0), p(3, 4)]), ['plain']);
  assert.ok(awardsFor([{ place: 1, stats: {} }, { place: 2, stats: { taken: 20 } }]).length); // senza carte né contatori nuovi
});
