import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC, LAST, PLACES, classicBoard, cleanCell, unpackBoard, packBoard, isRest, describe, kindOf } from '../js/board.js';
import { createGame, applyMove, formFor, actor, removePlayer, addPlayer, awards, MoveError } from '../js/engine.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ name: 'G' + i, pawn: i % 8, color: i }));
/** Partita con dadi decisi, e giocatore 0 già sulla casella che precede `cell`. */
function on(cell, n = 4, dice = []) {
  const g = createGame(people(n), classicBoard());
  const rolls = [1, ...dice];
  g.dice = () => rolls.shift() ?? 1;
  g.players[0].pos = cell - 1;
  applyMove(g, 0, { t: 'roll' });
  return g;
}
const sips = (g) => g.players.map((p) => p.sips);
const done = (g, extra) => applyMove(g, actor(g), { t: 'done', ...extra });
const fails = (fn) => assert.throws(fn, MoveError);

/** Risponde a caso, ma sempre in modo valido. */
function auto(g) {
  const p = actor(g);
  if (g.phase === 'roll') return applyMove(g, p, { t: 'roll' });
  if (g.task.step === 'dice') return applyMove(g, p, { t: 'dice' });
  if (g.task.step === 'ask') return applyMove(g, p, { t: 'answer', yes: Math.random() < 0.5 });
  const f = formFor(g);
  const used = new Set();
  const picks = f.picks.map((k) => {
    const free = k.options.filter((o) => k.any || !used.has(o)).sort(() => Math.random() - 0.5);
    const list = free.slice(0, k.any ? Math.floor(Math.random() * (free.length + 1)) : k.need);
    if (!k.any) list.forEach((x) => used.add(x));
    return list;
  });
  return done(g, { picks, count: 3, send: f.send?.[0] });
}

test('la spirale è quella della foto', () => {
  assert.equal(new Set(PLACES.map(String)).size, 72);
  const at = { 0: [0, 0], 8: [8, 0], 15: [8, 7], 23: [0, 7], 29: [0, 1], 36: [7, 1], 41: [7, 6], 47: [1, 6], 51: [1, 2], 59: [6, 5], 63: [2, 5], 65: [2, 3], 68: [5, 3], 70: [4, 4], 71: [3, 4] };
  for (const [i, p] of Object.entries(at)) assert.deepEqual(PLACES[i], p, 'casella ' + i);
});

test('caselle di riposo: non succede nulla', () => {
  assert.deepEqual(CLASSIC.flatMap((c, i) => (isRest(c) ? [i] : [])), [8, 18, 28, 38, 48, 58, 68]);
  for (const c of [8, 18, 28, 38, 48, 58, 68]) { const g = on(c); assert.equal(g.phase, 'roll'); assert.equal(g.turn, 1); assert.deepEqual(sips(g), [0, 0, 0, 0]); }
});

test('chi beve quando lo decide l’app', () => {
  const expect = {
    1: [1, 1, 1, 1], 4: [0, 0, 1, 0], 6: [1, 0, 0, 0], 7: [0, 0, 1, 0], 11: [0, 1, 0, 0], 25: [1, 0, 0, 0], 37: [0, 0, 1, 0],
    45: [1, 0, 0, 0], 51: [0, 1, 1, 0], 53: [0, 1, 0, 1], 67: [0, 0, 2, 0],
  };
  for (const [c, s] of Object.entries(expect)) { const g = on(+c); done(g); assert.deepEqual(sips(g), s, 'casella ' + c); assert.equal(g.turn, 1); }
  const g = on(14); done(g); assert.deepEqual(sips(g), [1, 1, 1, 1]); // lui è il più avanti, gli altri a pari merito ultimi
  const two = on(4, 2); done(two); assert.deepEqual(sips(two), [0, 1]);
  const five = on(7, 5); done(five); assert.deepEqual(sips(five), [0, 0, 1, 1, 0]);
});

test('chi beve quando si sceglie', () => {
  let g = on(2);
  fails(() => done(g)); fails(() => done(g, { picks: [[0]] })); fails(() => done(g, { picks: [[1, 2]] })); fails(() => done(g, { picks: [[9]] }));
  assert.deepEqual(sips(g), [0, 0, 0, 0]);
  done(g, { picks: [[3]] }); assert.deepEqual(sips(g), [1, 0, 0, 1]); assert.equal(g.players[0].given, 1);
  g = on(12); done(g, { picks: [[2]] }); assert.deepEqual(sips(g), [0, 0, 2, 0]);
  g = on(33); done(g, { picks: [[1, 2, 3]] }); assert.deepEqual(sips(g), [0, 1, 1, 1]);
  g = on(33, 2); done(g, { picks: [[0, 1]] }); assert.deepEqual(sips(g), [1, 1]); // meno persone di quelle richieste
  g = on(10); done(g, { picks: [[]] }); assert.deepEqual(sips(g), [0, 0, 0, 0]);
  g = on(54); done(g, { picks: [[1]] }); assert.deepEqual(sips(g), [0, 1, 0, 1]);
  g = on(22); fails(() => done(g)); done(g, { count: 6 }); assert.deepEqual(sips(g), [6, 0, 0, 0]);
});

test('dadi e domande', () => {
  const dice = (c, n) => { const g = on(c, 4, [n]); applyMove(g, 0, { t: 'dice' }); return g; };
  let g = dice(23, 3); done(g); assert.equal(g.players[0].sips, 1);
  g = dice(23, 4); done(g); assert.equal(g.players[0].sips, 0);
  g = dice(31, 5); done(g); assert.deepEqual(sips(g), [0, 1, 1, 1]);
  g = dice(40, 5); done(g); assert.equal(g.players[0].sips, 5);
  g = on(42, 4, [1, 2, 1, 6]); applyMove(g, 0, { t: 'dice' }); done(g); assert.deepEqual(sips(g), [1, 0, 1, 0]);
  g = on(59, 4, [2, 3, 4, 3]); g.players[1].pos = 20; g.players[3].pos = 30; applyMove(g, 0, { t: 'dice' }); done(g);
  assert.deepEqual(sips(g), [0, 1, 0, 1]); assert.deepEqual(g.players.map((p) => p.pos), [59, 0, 0, 0]);
  const ask = (c, yes) => { const q = on(c); applyMove(q, 0, { t: 'answer', yes }); return q; };
  g = ask(46, true); done(g); assert.deepEqual(sips(g), [0, 1, 1, 1]);
  g = ask(46, false); done(g); assert.deepEqual(sips(g), [1, 0, 0, 0]);
  g = ask(64, true); done(g); assert.deepEqual(sips(g), [3, 5, 5, 5]);
  g = ask(64, false); assert.equal(g.turn, 1);
  g = ask(69, true); assert.equal(g.turn, 1);
  g = ask(69, false); done(g, { picks: [[1, 2]] }); assert.deepEqual(sips(g), [0, 3, 3, 0]);
  g = ask(29, true); done(g); assert.equal(g.players[0].sips, 2); assert.equal(g.players[0].pos, 29);
  g = ask(29, false); assert.equal(g.players[0].pos, 9); // si sposta subito, non c'è altro da confermare
  assert.equal(g.task.cell, 9); // e fa la missione del 9
});

test('spostamenti', () => {
  let g = on(5); done(g); assert.equal(g.players[0].pos, 32); assert.equal(g.task.cell, 32); done(g, { picks: [[1, 2]] }); assert.equal(g.turn, 1);
  g = on(13); done(g); assert.equal(g.players[0].pos, 0); assert.equal(g.turn, 1);
  g = on(35); done(g); assert.equal(g.task.cell, 6); done(g); assert.equal(g.players[0].sips, 1);
  g = on(56); done(g); assert.equal(g.task.cell, 11); done(g); assert.deepEqual(sips(g), [1, 1, 0, 0]);
  g = on(49); done(g); assert.equal(g.players[0].pos, 7); assert.equal(g.phase, 'roll'); assert.equal(g.turn, 0);
  g = on(20); done(g); assert.equal(g.turn, 0); assert.equal(g.phase, 'roll');
  g = on(34); fails(() => done(g)); fails(() => done(g, { send: 0 })); done(g, { send: 2 }); assert.equal(g.players[2].pos, 6); assert.equal(g.players[2].sips, 0); assert.equal(g.turn, 1);
  g = on(50); g.players[3].pos = 40; done(g, { picks: [[3]] }); assert.equal(g.players[3].pos, 0); assert.equal(g.players[3].sips, 1);
  g = on(62, 4, [4]); applyMove(g, 0, { t: 'dice' }); done(g); assert.equal(g.players[0].pos, 58); assert.equal(g.turn, 1);
});

test('la 65 sposta tutti e fa fare le missioni', () => {
  const g = on(65); g.players[1].pos = 7; g.players[2].pos = 66;
  done(g);
  assert.deepEqual(g.players.map((p) => p.pos), [64, 6, 65, 0]); assert.equal(g.pause.s, 120);
  assert.deepEqual([g.task.p, g.task.cell], [0, 64]); applyMove(g, 0, { t: 'answer', yes: false });
  assert.deepEqual([g.task.p, g.task.cell], [1, 6]); assert.equal(actor(g), 1); done(g);
  assert.deepEqual([g.task.p, g.task.cell], [2, 65]); done(g); // non si ripete all'infinito
  assert.deepEqual(g.players.map((p) => p.pos), [64, 6, 65, 0]); assert.equal(g.turn, 1);
});

test('salta un turno', () => {
  const g = on(17, 2); done(g); assert.equal(g.players[0].skip, 1); assert.equal(g.turn, 1);
  g.players[1].pos = 7; applyMove(g, 1, { t: 'roll' }); // 8, riposo
  assert.equal(g.turn, 1); assert.equal(g.players[0].skip, 0);
});

test('arrivo esatto e rimbalzo', () => {
  let g = on(71); assert.equal(g.phase, 'end'); assert.equal(g.winner, 0); fails(() => applyMove(g, 1, { t: 'roll' }));
  g = createGame(people(2), classicBoard()); g.dice = () => 5; g.players[0].pos = 69; applyMove(g, 0, { t: 'roll' });
  assert.equal(g.players[0].pos, 68); assert.deepEqual(g.log[1].path, [70, 71, 70, 69, 68]);
  g = createGame(people(2), { ...classicBoard(), exact: false }); g.dice = () => 5; g.players[0].pos = 69; applyMove(g, 0, { t: 'roll' }); assert.equal(g.winner, 0);
});

test('turni e mosse non valide', () => {
  const g = on(6); fails(() => applyMove(g, 1, { t: 'done' })); fails(() => applyMove(g, 0, { t: 'roll' })); fails(() => applyMove(g, 0, null));
  assert.throws(() => createGame(people(1), classicBoard()), MoveError);
});

test('chi esce e chi arriva dopo', () => {
  let g = on(6, 3); removePlayer(g, 0); assert.equal(g.phase, 'roll'); assert.equal(g.turn, 1);
  removePlayer(g, 1); assert.equal(g.phase, 'end'); assert.equal(g.winner, 2);
  g = on(1, 3); removePlayer(g, 2); done(g); assert.deepEqual(sips(g), [1, 1, 0]);
  const i = addPlayer(g, { name: 'Tardi', pawn: 1, color: 5 }); assert.equal(i, 3);
  g.dice = () => 6; g.players[1].pos = 2; applyMove(g, 1, { t: 'roll' }); assert.equal(g.turn, 3);
});

test('un tabellone con un giro infinito si ferma', () => {
  const b = unpackBoard({ c: { 5: { t: 'a', m: 'goto', to: 6 }, 6: { t: 'b', m: 'goto', to: 5 } } });
  const g = createGame(people(2), b); g.dice = () => 5;
  applyMove(g, 0, { t: 'roll' }); let k = 0; while (g.phase === 'mission') { done(g); k++; assert.ok(k < 20); }
  assert.equal(g.turn, 1);
});

test('i tabelloni ricevuti vengono ripuliti', () => {
  for (const bad of [null, 5, 'x', [], { c: 'x' }, { c: { 3: null, 999: {}, __proto__: { t: 'x' } } }]) assert.equal(unpackBoard(bad).cells.length, 72);
  const c = cleanCell({ t: 'a\u202e<b>' + 'x'.repeat(500), d: 'constructor', y: [['toString', 1], ['me', 999], ['hit', 2], ['me', 'dado']], m: 'goto', to: 71, on: 'n', s: 9999 });
  assert.equal(c.t.length, 140); assert.deepEqual(c.y, [['me', 1], ['me', 1]].slice(0, c.y.length)); assert.equal(c.to, 0); assert.equal(c.on, undefined); assert.equal(c.s, undefined);
  const b = classicBoard(); b.cells = [...b.cells]; b.cells[8] = cleanCell({ t: 'Brindisi', y: [['all', 2]] });
  const p = packBoard(b); assert.deepEqual(Object.keys(p.c), ['8']); assert.deepEqual(unpackBoard(JSON.parse(JSON.stringify(p))).cells, b.cells);
  CLASSIC.forEach((cell, i) => { assert.ok(describe(cell).length); assert.ok(kindOf(cell, i)); assert.deepEqual(cleanCell(cell), cell); });
});

test('centinaia di partite arrivano alla fine', () => {
  const visited = new Set();
  for (let k = 0; k < 400; k++) {
    const g = createGame(people(2 + k % 11), classicBoard());
    let moves = 0;
    while (g.phase !== 'end') {
      auto(g); if (g.task) visited.add(g.task.cell);
      if (moves++ === 40 && k % 5 === 0) removePlayer(g, k % g.players.length);
      assert.ok(moves < 60000);
      assert.ok(g.players.every((p) => p.pos >= 0 && p.pos <= LAST));
      if (moves % 50 === 0) assert.deepEqual(JSON.parse(JSON.stringify(g)), g);
    }
    awards(g.players);
  }
  assert.equal(visited.size, 72 - 2 - 7);
});
