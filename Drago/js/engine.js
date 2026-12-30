// Regole del gioco, senza grafica né rete. Lo stato è un oggetto semplice, salvabile e inviabile.
// Ogni mossa aggiunge eventi numerati a g.log: gli schermi li usano per le animazioni.
import { LAST, PICKS, isRest } from './board.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
const MAX_CHAIN = 8;  // salti di fila, contro i giri infiniti di un tabellone modificato
const KEEP_LOG = 60;

export class MoveError extends Error {}

const d6 = () => { // senza preferenze per nessun numero
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b); while (b[0] >= 252);
  return b[0] % 6 + 1;
};

const newPlayer = ({ name, pawn, color }) => ({ name, pawn, color, pos: 0, sips: 0, given: 0, skip: 0, rolls: 0, total: 0, starts: 0, out: false });

export function createGame(players, board) {
  if (players.length < MIN_PLAYERS) throw new MoveError('Servono almeno due giocatori.');
  return {
    phase: 'roll', seq: 0, n: 0, turn: 0, again: false, winner: null, task: null, queue: [], log: [], pause: 0,
    exact: board.exact, cells: board.cells, players: players.map(newPlayer),
  };
}

const event = (g, e) => { g.log.push({ i: ++g.n, ...e }); if (g.log.length > KEEP_LOG) g.log.splice(0, g.log.length - KEEP_LOG); };

/** Posti ancora in gioco, a partire da p, in senso orario (il primo dopo p sta alla sua sinistra). */
function ring(g, p) {
  const out = [];
  for (let k = 0; k < g.players.length; k++) { const i = (p + k) % g.players.length; if (!g.players[i].out) out.push(i); }
  return out;
}

function resolve(g, p, who, rolls, hit) {
  const r = ring(g, p);
  const n = r.length;
  const others = r.slice(1);
  const uniq = (a) => [...new Set(a.filter((x) => x !== undefined))];
  switch (who) {
    case 'me': return [p];
    case 'all': return r;
    case 'others': return others;
    case 'left': return others.slice(0, 1);
    case 'left2': return others.slice(0, 2);
    case 'right': return others.slice(-1);
    case 'sides': return uniq([others[0], others.at(-1)]);
    case 'front': return uniq([r[Math.floor(n / 2)], r[Math.ceil(n / 2)]]);
    case 'facing': return others.length > 2 ? others.slice(1, -1) : others;
    case 'nearfar': {
      const pos = r.map((i) => g.players[i].pos);
      const max = Math.max(...pos), min = Math.min(...pos);
      return r.filter((i) => g.players[i].pos === max || g.players[i].pos === min);
    }
    case 'hit': return r.filter((i) => hit?.includes(rolls?.[i]));
    default: return [];
  }
}

/** Il ramo di effetti valido: 'y' oppure 'n'. */
const branch = (task, c) => (c.d === 'ask' ? (task.yes ? 'y' : 'n') : c.d === 'one' ? (c.hit.includes(task.roll) ? 'y' : 'n') : 'y');
const effect = (task, c) => (c.m && (!c.on || c.on === branch(task, c)) ? c.m : '');

/** Che cosa bisogna confermare per la missione in corso: chi beve già deciso e chi va scelto. */
export function formFor(g) {
  const { task } = g;
  if (!task || task.step !== 'form') return null;
  const c = g.cells[task.cell];
  const list = (branch(task, c) === 'y' ? c.y : c.e) || [];
  const active = ring(g, task.p);
  const sips = (n) => (n === 'dado' ? task.roll : n);
  const fixed = [];
  for (const [who, n] of list) if (!(who in PICKS)) for (const p of resolve(g, task.p, who, task.rolls, c.hit)) fixed.push([p, sips(n)]);
  const busy = new Set(fixed.map(([p]) => p));
  const picks = list.filter(([who]) => who in PICKS).map(([who, n]) => {
    const options = who === 'group' ? active : active.filter((p) => !busy.has(p));
    return { need: Math.min(PICKS[who], options.length), any: who === 'group', n: sips(n), options };
  });
  const m = effect(task, c);
  return {
    fixed, picks,
    count: list.some(([, n]) => n === 'conta'),
    send: m === 'send' ? active.filter((p) => p !== task.p) : null,
    to: c.to, m,
  };
}

function begin(g) {
  while (g.queue.length) {
    const next = g.queue.shift();
    const c = g.cells[next.cell];
    if (g.players[next.p].out) continue;
    if (next.cell === 0 || next.cell === LAST || isRest(c)) { event(g, { k: 'rest', p: next.p, cell: next.cell }); continue; }
    g.phase = 'mission';
    g.task = { ...next, step: c.d === 'one' || c.d === 'all' ? 'dice' : c.d === 'ask' ? 'ask' : 'form' };
    return;
  }
  g.task = null;
  g.phase = 'roll';
  if (g.again && !g.players[g.turn].out) { g.again = false; return; }
  g.again = false;
  advance(g);
}

function advance(g) {
  for (;;) {
    g.turn = ring(g, g.turn)[g.players[g.turn].out ? 0 : 1] ?? g.turn;
    const p = g.players[g.turn];
    if (!p.skip) return;
    p.skip--;
    event(g, { k: 'skip', p: g.turn });
  }
}

function finish(g, winner) {
  g.phase = 'end';
  g.winner = winner;
  g.task = null;
  g.queue = [];
  event(g, { k: 'win', p: winner });
}

/** Sposta p su `to` in un colpo solo. */
function fly(g, p, to) {
  const pl = g.players[p];
  if (pl.pos === to) return;
  event(g, { k: 'fly', p, from: pl.pos, to });
  pl.pos = to;
  if (to === 0) pl.starts++;
}

function throwDie(g, p) {
  const n = g.dice ? g.dice() : d6(); // g.dice esiste solo nei test
  g.players[p].rolls++;
  g.players[p].total += n;
  return n;
}

function complete(g, move) {
  const { task } = g;
  const c = g.cells[task.cell];
  const form = formFor(g);
  const drinks = new Map();
  const add = (p, n) => drinks.set(p, (drinks.get(p) || 0) + n);
  const count = form.count ? move.count : 0;
  if (form.count && !(Number.isInteger(count) && count >= 0 && count <= 40)) throw new MoveError('Dimmi quanti sorsi.');
  const amount = (n) => (n === 'conta' ? count : n);
  for (const [p, n] of form.fixed) add(p, amount(n));
  const used = new Set();
  form.picks.forEach((pick, i) => {
    const list = Array.isArray(move.picks?.[i]) ? [...new Set(move.picks[i])] : [];
    if (list.some((p) => !pick.options.includes(p) || (!pick.any && used.has(p)))) throw new MoveError('Scelta non valida.');
    if (!pick.any && list.length !== pick.need) throw new MoveError(pick.need === 1 ? 'Scegli una persona.' : `Scegli ${pick.need} persone.`);
    for (const p of list) { used.add(p); add(p, amount(pick.n)); }
  });
  if (form.send && !form.send.includes(move.send)) throw new MoveError('Scegli chi si sposta.');

  // Da qui in poi la mossa è valida.
  const list = [...drinks].filter(([, n]) => n > 0);
  for (const [p, n] of list) { g.players[p].sips += n; if (p !== task.p) g.players[task.p].given += n; }
  if (list.length) event(g, { k: 'drink', d: list, by: task.p });
  if (c.s) g.pause = { n: g.n + 1, s: c.s };
  const chain = (p, cell) => { if (task.deep < MAX_CHAIN) g.queue.unshift({ p, cell, deep: task.deep + 1, calm: task.calm }); };
  const pl = g.players[task.p];
  switch (form.m) {
    case 'again': if (task.p === g.turn) { g.again = true; event(g, { k: 'again', p: task.p }); } break;
    case 'skip': pl.skip++; break;
    case 'goto': fly(g, task.p, c.to); chain(task.p, c.to); break;
    case 'gotoagain': fly(g, task.p, c.to); if (task.p === g.turn) { g.again = true; event(g, { k: 'again', p: task.p }); } break;
    case 'back': { const to = Math.max(0, pl.pos - task.roll); fly(g, task.p, to); chain(task.p, to); break; }
    case 'send': fly(g, move.send, c.to); break;
    case 'drinkers': for (const [p] of list) fly(g, p, c.to); break;
    case 'allback':
      if (task.calm) break; // una sola volta per turno
      for (const p of ring(g, task.p)) {
        const to = Math.max(0, g.players[p].pos - c.to);
        if (to !== g.players[p].pos) { fly(g, p, to); g.queue.push({ p, cell: to, deep: task.deep + 1, calm: true }); }
      }
      break;
    default:
  }
  g.task = null;
  begin(g);
}

/** Chi deve toccare lo schermo adesso. */
export const actor = (g) => (g.phase === 'mission' ? g.task.p : g.phase === 'roll' ? g.turn : -1);

export function applyMove(g, p, move) {
  if (g.phase === 'end') throw new MoveError('La partita è finita.');
  if (p !== actor(g)) throw new MoveError('Non è il tuo turno.');
  if (g.phase === 'roll') {
    if (move?.t !== 'roll') throw new MoveError('Prima tira il dado.');
    const n = throwDie(g, p);
    const pl = g.players[p];
    const path = [];
    let at = pl.pos, dir = 1;
    for (let k = 0; k < n; k++) {
      if (at === LAST) { if (!g.exact) break; dir = -1; }
      at += dir;
      path.push(at);
    }
    event(g, { k: 'roll', p, n });
    event(g, { k: 'walk', p, from: pl.pos, path, bounce: dir < 0 });
    pl.pos = at;
    if (at === LAST) finish(g, p);
    else { g.queue.push({ p, cell: at, deep: 0, calm: false }); begin(g); }
  } else {
    const { task } = g;
    const c = g.cells[task.cell];
    if (task.step === 'dice') {
      if (move?.t !== 'dice') throw new MoveError('Tira il dado.');
      if (c.d === 'all') {
        task.rolls = g.players.map((pl, i) => (pl.out ? 0 : throwDie(g, i)));
        event(g, { k: 'rolls', p, r: task.rolls });
      } else {
        task.roll = throwDie(g, p);
        event(g, { k: 'roll', p, n: task.roll });
      }
      task.step = 'form';
    } else if (task.step === 'ask') {
      if (move?.t !== 'answer') throw new MoveError('Rispondi alla domanda.');
      task.yes = move.yes === true;
      task.step = 'form';
      // Se non resta nulla da confermare si va avanti da soli.
      const f = formFor(g);
      if (!f.fixed.length && !f.picks.length && !f.send) complete(g, {});
    } else {
      if (move?.t !== 'done') throw new MoveError('Prima completa la missione.');
      complete(g, move);
    }
  }
  g.seq++;
}

/** Un amico arrivato a partita iniziata parte dallo START. */
export function addPlayer(g, who) {
  g.players.push(newPlayer(who));
  g.seq++;
  return g.players.length - 1;
}

/** Toglie un giocatore. Se ne resta uno solo la partita finisce. */
export function removePlayer(g, p) {
  const pl = g.players[p];
  if (!pl || pl.out || g.phase === 'end') return;
  pl.out = true;
  event(g, { k: 'out', p });
  g.seq++;
  g.queue = g.queue.filter((q) => q.p !== p);
  const left = ring(g, p);
  if (left.length < MIN_PLAYERS) { finish(g, left[0] ?? p); return; }
  if (g.phase === 'mission' && g.task.p === p) begin(g);
  else if (g.phase === 'mission') { // il modulo si ricalcola senza di lui
    if (g.task.rolls) g.task.rolls[p] = 0;
  } else if (g.turn === p) { g.again = false; advance(g); }
}

const TITLES = [
  ['thirsty', 'Spugna ufficiale', 'più sorsi bevuti', (p) => p.sips],
  ['boss', 'Mandante', 'più sorsi fatti bere agli altri', (p) => p.given],
  ['sober', 'Autista designato', 'meno sorsi di tutti', (p) => -p.sips],
  ['lucky', 'Mano d’oro', 'media del dado più alta', (p) => (p.rolls ? p.total / p.rolls : 0)],
  ['again', 'Eterno ritorno', 'più volte rispedito allo START', (p) => p.starts || -1],
];

/** Premi di fine partita: uno per titolo, a parità non si assegna. */
export function awards(players) {
  const list = players.map((p, i) => [p, i]).filter(([p]) => !p.out);
  const out = [];
  for (const [id, title, why, score] of TITLES) {
    const best = Math.max(...list.map(([p]) => score(p)));
    const top = list.filter(([p]) => score(p) === best);
    if (top.length === 1 && best !== 0 && !(id === 'again' && best < 1)) out.push({ id, title, why, p: top[0][1] });
  }
  return out;
}
