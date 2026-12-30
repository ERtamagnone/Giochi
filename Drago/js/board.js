// Il tabellone: 72 caselle (0 = START, 71 = DRAGO) descritte come dati, così l'admin può modificarle.
//
// Una casella: { t: testo, q: domanda, d: dado, hit: numeri buoni, y: chi beve, e: chi beve altrimenti, m: effetto, to: casella, on: quando, s: secondi }
//   d   ''     niente
//       'one'  tira chi è sulla casella: se esce un numero di `hit` vale `y`, altrimenti `e`
//       'all'  tirano tutti: chi fa un numero di `hit` è il gruppo 'hit'
//       'ask'  domanda sì/no: sì vale `y`, no vale `e`
//   y,e elenco di [chi, sorsi]; sorsi può essere un numero, 'dado' (quanto esce) o 'conta' (si conta sul momento)
//   m   effetto dopo aver bevuto; `on` dice se vale sempre ('') o solo con sì ('y') o no ('n')

export const LAST = 71;
export const COLS = 9;
export const ROWS = 8;
export const MAX_TEXT = 140;
export const MAX_SIPS = 20;

export const WHO = {
  me: 'Chi è sulla casella',
  all: 'Tutti',
  others: 'Tutti gli altri',
  left: 'Persona a sinistra',
  left2: 'I due a sinistra',
  right: 'Persona a destra',
  sides: 'I due vicini',
  front: 'Persona di fronte',
  facing: 'Tutti quelli di fronte',
  nearfar: 'Il più vicino e il più lontano dalla meta',
  hit: 'Chi fa il numero (dado di tutti)',
  pick1: 'Una persona scelta',
  pick2: 'Due persone scelte',
  pick3: 'Tre persone scelte',
  group: 'Chi corrisponde (si segna sul momento)',
};
export const PICKS = { pick1: 1, pick2: 2, pick3: 3, group: 0 }; // 0: quante se ne vuole

export const DICE = {
  '': 'Nessun dado',
  one: 'Tira chi è sulla casella',
  all: 'Tirano tutti',
  ask: 'Domanda sì o no',
};

export const EFFECTS = {
  '': 'Nessuno',
  again: 'Tira di nuovo',
  skip: 'Salta un turno',
  goto: 'Va a una casella e fa la missione',
  gotoagain: 'Va a una casella e tira di nuovo',
  back: 'Torna indietro di quanto è uscito',
  allback: 'Tutti tornano indietro e fanno la missione',
  send: 'Sceglie chi mandare a una casella',
  drinkers: 'Chi ha bevuto va a una casella',
};
/** Effetti che hanno bisogno di un numero in `to`. */
export const NEEDS_TO = new Set(['goto', 'gotoagain', 'allback', 'send', 'drinkers']);

const me = [['me', 1]];
const group = [['group', 1]];
const ALL = [1, 2, 3, 4, 5, 6];

const RAW = [
  { t: 'START' },
  { t: 'Bevono tutti', y: [['all', 1]] },
  { t: 'Bevi tu e la persona più vicina a te', y: [['me', 1], ['pick1', 1]] },
  { t: 'Beve solo la persona più vicina a te', y: [['pick1', 1]] },
  { t: 'Beve la persona di fronte a te', y: [['front', 1]] },
  { t: 'Vai sul 32', m: 'goto', to: 32 },
  { t: 'Bevi', y: me },
  { t: 'Bevono tutti quelli di fronte a te', y: [['facing', 1]] },
  {},
  { t: 'Scegli con chi vuoi bere', y: [['me', 1], ['pick1', 1]] },
  { t: 'Bevono i maschi', y: group },
  { t: 'Beve la persona a sinistra', y: [['left', 1]] },
  { t: 'Dici chi berrà x2', y: [['pick1', 2]] },
  { t: 'Purtroppo bevi e vai su START', y: me, m: 'goto', to: 0 },
  { t: 'Bevono il più vicino e il più lontano dalla meta', y: [['nearfar', 1]] },
  { t: 'Beve la ragazza che indichi', y: [['pick1', 1]] },
  { t: 'Bevi tu e la persona che per prima ride', y: [['me', 1], ['pick1', 1]] },
  { t: 'Bevi e salti un turno', y: me, m: 'skip' },
  {},
  { t: 'Bevono le ragazze', y: group },
  { t: 'Bevi e tiri di nuovo', y: me, m: 'again' },
  { t: 'Quando finisce l’alcol vai tu a comprarlo (a piedi, mai alla guida!)' },
  { t: 'Bevi tante volte quanti occhi sono puntati su di te', y: [['me', 'conta']] },
  { t: 'Se esce 1, 2 o 3 bevi', d: 'one', hit: [1, 2, 3], y: me },
  { t: 'Se esce 4, 5 o 6 bevi', d: 'one', hit: [4, 5, 6], y: me },
  { t: 'Bevi', y: me },
  { t: 'Bevono quelli la cui età è un numero pari', y: group },
  { t: 'Bevono quelli la cui età è un numero dispari', y: group },
  {},
  { t: 'Bevi x2 oppure vai al 9', d: 'ask', q: 'Bevi x2?', y: [['me', 2]], m: 'goto', to: 9, on: 'n' },
  { t: 'Bevi', y: me },
  { t: 'Se esce pari bevi tu, se esce dispari bevono gli altri', d: 'one', hit: [2, 4, 6], y: me, e: [['others', 1]] },
  { t: 'Scegli due persone che devono bere', y: [['pick2', 1]] },
  { t: 'Scegli tre persone che devono bere', y: [['pick3', 1]] },
  { t: 'Bevi e scegli chi va al 6', y: me, m: 'send', to: 6 },
  { t: 'Torni al 6', m: 'goto', to: 6 },
  { t: 'Bevi', y: me },
  { t: 'Bevono tutte le persone davanti a te', y: [['facing', 1]] },
  {},
  { t: 'Se devi andare in bagno bevi x3', d: 'ask', q: 'Devi andare in bagno?', y: [['me', 3]] },
  { t: 'Bevi tanto quanto ti esce sul dado', d: 'one', hit: ALL, y: [['me', 'dado']] },
  { t: 'Bevi', y: me },
  { t: 'Tutti lanciano il dado: a chi esce 1, beve', d: 'all', hit: [1], y: [['hit', 1]] },
  { t: 'Bevono quelli che hanno una sorella', y: group },
  { t: 'Bevi e la persona alla tua sinistra sceglie chi beve con te', y: [['me', 1], ['pick1', 1]] },
  { t: 'Per non lasciare la casella vuota, bevi', y: me },
  { t: 'Se canti bevono gli altri, se non canti bevi tu', d: 'ask', q: 'Hai cantato?', y: [['others', 1]], e: me },
  { t: 'Se reciti bevono gli altri, se non reciti bevi tu', d: 'ask', q: 'Hai recitato?', y: [['others', 1]], e: me },
  {},
  { t: 'Torni al 7 e tiri di nuovo', m: 'gotoagain', to: 7 },
  { t: 'Scegli chi torna allo START e beve', y: [['pick1', 1]], m: 'drinkers', to: 0 },
  { t: 'Bevono i due che stanno alla tua sinistra', y: [['left2', 1]] },
  { t: 'Beve il più piccolo e sceglie chi beve con lui', y: [['pick2', 1]] },
  { t: 'Bevono i vicini, sia a destra che a sinistra', y: [['sides', 1]] },
  { t: 'Beve la persona alla tua destra e sceglie chi beve con lei', y: [['right', 1], ['pick1', 1]] },
  { t: 'Tirano tutti: a chi esce 6, beve', d: 'all', hit: [6], y: [['hit', 1]] },
  { t: 'Bevi e te ne torni sull’11', y: me, m: 'goto', to: 11 },
  { t: 'Chi lancia dispari, beve', d: 'one', hit: [1, 3, 5], y: me },
  {},
  { t: 'Tirano tutti: a chi esce 3, beve e torna allo START', d: 'all', hit: [3], y: [['hit', 1]], m: 'drinkers', to: 0 },
  { t: 'Chi non canta, beve', y: group },
  { t: 'Beve chi indossa occhiali o lenti a contatto', y: group },
  { t: 'Quanto tiri, tanto torni indietro', d: 'one', hit: ALL, m: 'back' },
  { t: 'Chi indossa una t-shirt, beve', y: group },
  { t: 'Se bevi x3, gli altri devono bere x5', d: 'ask', q: 'Bevi x3?', y: [['me', 3], ['others', 5]] },
  { t: 'Tutti tornano indietro di 1, fanno la missione e pausa di 2 minuti', m: 'allback', to: 1, s: 120 },
  { t: 'Chi non canta, beve', y: group },
  { t: 'Tutte le persone di fronte a te bevono x2', y: [['facing', 2]] },
  {},
  { t: 'Scegli due che si baciano: se non lo fanno, bevono x3', d: 'ask', q: 'Si sono baciati?', e: [['pick2', 3]] },
  { t: 'Quelli senza occhiali né lenti bevono', y: group },
  { t: 'SEI UN DRAGO' },
];

/* ---------- Controllo dei dati: valgono anche per i tabelloni ricevuti da altri ---------- */

export const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const int = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);

function cleanDrinks(list, dice) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const row of list.slice(0, 3)) {
    if (!Array.isArray(row) || !own(WHO, row[0])) continue;
    if (row[0] === 'hit' && dice !== 'all') continue;
    const n = row[1] === 'conta' || (row[1] === 'dado' && dice === 'one') ? row[1] : int(row[1], 1, MAX_SIPS, 1);
    out.push([row[0], n]);
  }
  return out;
}

/** Restituisce sempre una casella valida, con i campi nello stesso ordine. */
export function cleanCell(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const d = own(DICE, c.d) ? c.d : '';
  const out = { t: cleanText(c.t, MAX_TEXT) };
  if (d) out.d = d;
  if (d === 'ask') out.q = cleanText(c.q, 60) || 'L’hai fatto?';
  if (d === 'one' || d === 'all') out.hit = ALL.filter((n) => Array.isArray(c.hit) && c.hit.includes(n));
  const y = cleanDrinks(c.y, d);
  if (y.length) out.y = y;
  const e = d === 'one' || d === 'ask' ? cleanDrinks(c.e, d) : [];
  if (e.length) out.e = e;
  let m = own(EFFECTS, c.m) ? c.m : '';
  if (m === 'back' && d !== 'one') m = '';
  if (m) {
    out.m = m;
    if (NEEDS_TO.has(m)) out.to = m === 'allback' ? int(c.to, 1, 10, 1) : int(c.to, 0, LAST - 1, 0);
    if ((c.on === 'y' || c.on === 'n') && (d === 'ask' || d === 'one')) out.on = c.on;
  }
  const s = int(c.s, 5, 600, 0);
  if (s) out.s = s;
  return out;
}

export const CLASSIC = Object.freeze(RAW.map((c) => Object.freeze(cleanCell(c))));
export const sameCell = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Casella di riposo: nessun testo e nessun effetto. */
export const isRest = (c) => !c.t && !c.d && !c.y && !c.m && !c.s;

/** Tabellone compatto { name, exact, c: { numero: casella } }: contiene solo le differenze da quello classico. */
export function packBoard({ name, exact, cells }) {
  const c = {};
  cells.forEach((cell, i) => { if (i > 0 && i < LAST && !sameCell(cell, CLASSIC[i])) c[i] = cell; });
  return { name, exact, c };
}
export function unpackBoard(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const changes = r.c && typeof r.c === 'object' ? r.c : {};
  return {
    name: cleanText(r.name, 24) || 'Tabellone',
    exact: r.exact !== false,
    cells: CLASSIC.map((cell, i) => (i > 0 && i < LAST && Object.hasOwn(changes, i) ? cleanCell(changes[i]) : cell)),
  };
}
export const classicBoard = () => unpackBoard({ name: 'Classico' });

/* ---------- Posizioni: spirale in senso antiorario dal basso a sinistra verso il centro ---------- */

export const PLACES = (() => {
  const out = [];
  const seen = new Set();
  let x = 0, y = 0, dx = 1, dy = 0;
  for (let i = 0; i <= LAST; i++) {
    out.push([x, y]);
    seen.add(x + ',' + y);
    const [nx, ny] = [x + dx, y + dy];
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || seen.has(nx + ',' + ny)) [dx, dy] = [-dy, dx];
    x += dx; y += dy;
  }
  return out;
})();

/** Famiglia della casella, per il colore del sigillo. */
export function kindOf(c, i) {
  if (i === 0) return 'start';
  if (i === LAST) return 'dragon';
  if (isRest(c)) return 'rest';
  if (['goto', 'gotoagain', 'back', 'allback', 'send', 'skip', 'drinkers'].includes(c.m)) return 'move';
  if (c.d) return 'dice';
  const who = (c.y || []).map(([w]) => w);
  if (who.includes('me')) return 'me';
  return who.length ? 'others' : 'free';
}

const times = (n) => (n === 'dado' ? ' quanto esce sul dado' : n === 'conta' ? ' (sorsi da contare)' : ` ${n} ${n === 1 ? 'sorso' : 'sorsi'}`);
const drinkText = (list) => (list || []).map(([w, n]) => WHO[w].toLowerCase() + ':' + times(n)).join('; ');

/** Che cosa farà davvero l'app: è l'anteprima dell'admin. */
export function describe(c) {
  const out = [];
  const yes = drinkText(c.y) || 'nessuno beve';
  const no = drinkText(c.e) || 'nessuno beve';
  if (c.d === 'ask') out.push(`Sì → ${yes}`, `No → ${no}`);
  else if (c.d === 'one') {
    out.push(`Tira il dado. Con ${c.hit.join(', ') || 'nessun numero'} → ${yes}`);
    if (c.hit.length < 6) out.push(`Altrimenti → ${no}`);
  } else if (c.d === 'all') out.push(`Tirano tutti, numeri buoni: ${c.hit.join(', ') || 'nessuno'}`, `Beve → ${yes}`);
  else if (c.y) out.push(`Beve → ${yes}`);
  if (c.m) {
    const place = c.to === 0 ? 'START' : c.to;
    const what = {
      again: 'Tira di nuovo', skip: 'Salta un turno', goto: `Va su ${place} e fa la missione`, gotoagain: `Va su ${place} e tira di nuovo`,
      back: 'Torna indietro di quanto è uscito', allback: `Tutti indietro di ${c.to}, poi le missioni`, send: `Sceglie chi va su ${place}`, drinkers: `Chi ha bevuto va su ${place}`,
    }[c.m];
    out.push(what + (c.on === 'y' ? (c.d === 'ask' ? ' (solo con sì)' : ' (solo se esce)') : c.on === 'n' ? (c.d === 'ask' ? ' (solo con no)' : ' (solo se non esce)') : ''));
  }
  if (c.s) out.push(`Parte un timer di ${c.s} secondi`);
  return out.length ? out : ['Nessun effetto: si legge solo il testo'];
}
