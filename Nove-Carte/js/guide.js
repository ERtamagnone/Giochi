// Prima partita guidata: poche carte preparate e un suggerimento alla volta, scelto dalla situazione e non da un copione.
import { createGame, rank } from './engine.js';

const NAME = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const label = (r) => NAME[r] || String(r);

// DEAL: [coperte, scoperte, mano] di chi impara, poi del bot; mazzo dal fondo alla cima.
// Seguendo i suggerimenti compaiono tutti e si vince: lo controlla il test.
export const DEAL = {
  me: [[13, 16, 38], [44, 0, 40], [8, 12, 18]],
  bot: [[32, 30, 3], [20, 7, 25], [19, 50, 22]],
  deck: [39, 6, 21, 11, 17, 23, 9, 10, 5, 27],
};

export function guideGame(names, deal = DEAL) {
  const g = createGame(names, { decks: 1 });
  [deal.me, deal.bot].forEach(([down, up, hand], i) => {
    Object.assign(g.players[i], { down: [...down], up: [...up], hand: [...hand], dealt: { up: [...up], hand: [...hand] } });
  });
  g.deck = [...deal.deck];
  g.turn = 0;
  return g;
}

const mine = (v) => v.phase === 'play' && v.turn === v.me && v.legal.source;
const from = (v, where) => mine(v) && v.legal.source === where;
const has = (v, r) => mine(v) && v.legal.source !== 'down' && v.legal.cards.some((c) => rank(c) === r);
const pairOf = (v) => {
  if (!mine(v) || v.legal.source !== 'hand') return 0;
  const ranks = v.legal.cards.map(rank).filter((r) => r !== 2 && r !== 10);
  return ranks.find((r, i) => ranks.indexOf(r) !== i) || 0;
};

/** In ordine di importanza: si mostra il primo che serve adesso e non si è ancora visto. */
export const TIPS = [
  { id: 'swap', when: (v) => v.phase === 'swap' && !v.players[v.me].ready, title: 'Scegli le tue scoperte',
    text: () => 'In alto hai la mano, sotto le tre scoperte che userai alla fine. Tocca una carta in mano e una scoperta per scambiarle: lascia sotto le più forti. Poi premi Pronto.' },
  { id: 'add', when: (v) => v.legal.add.length > 0, title: 'Hai pescato una carta uguale!',
    text: () => 'Puoi buttare subito anche quella, ma solo finché l’altro non gioca.' },
  { id: 'stuck', when: (v) => mine(v) && v.legal.take, title: 'Nessuna carta va bene',
    text: (v) => (v.legal.risk ? 'Prendi le carte dal tavolo, oppure rischia: giri una carta del mazzo. Se va bene è giocata, se no prendi tutto.' : 'Prendi tutte le carte dal tavolo. Poi tocca all’altro.') },
  { id: 'down', when: (v) => from(v, 'down'), title: 'Ultime carte, alla cieca!',
    text: () => 'Tocca una coperta e incrocia le dita. Se non va bene, la prendi in mano insieme alle carte sul tavolo.' },
  { id: 'up', when: (v) => from(v, 'up'), title: 'Ora giochi le scoperte',
    text: () => 'La mano è finita, quindi usi le scoperte. Se raccogli carte dal tavolo, devi prima finire quelle.' },
  { id: 'first', when: (v) => from(v, 'hand'), title: 'Tocca a te!',
    text: (v) => `${v.pileCount ? `Gioca un ${label(rank(v.pile[v.pile.length - 1]))} o una carta più alta.` : 'Il tavolo è vuoto: va bene qualsiasi carta. Conviene partire da una bassa.'} Tocca la carta e poi Gioca. Per tornare a tre peschi in automatico.` },
  { id: 'pair', when: (v) => pairOf(v) > 0, title: 'Hai due carte uguali',
    text: (v) => `Tocca tutte e due le carte ${label(pairOf(v))} e le butti insieme: finisci prima.` },
  { id: 'two', when: (v) => has(v, 2), title: 'Il 2 azzera tutto',
    text: () => 'Lo giochi su qualsiasi carta. Poi giochi subito un’altra carta, quella che vuoi.' },
  { id: 'ten', when: (v) => has(v, 10), title: 'Il 10 elimina le carte',
    text: () => 'Lo giochi su qualsiasi carta e il tavolo si svuota. Poi tocca all’altro. Tienilo per quando ci sono tante carte.' },
  { id: 'last', when: (v) => from(v, 'hand') && !v.deck, title: 'Il mazzo è finito',
    text: () => 'Non si pesca più. Finisci la mano, poi le scoperte, infine le coperte.' },
  { id: 'higher', when: (v) => from(v, 'hand') && v.pileCount > 0, title: 'Uguale o più alta',
    text: () => 'L’ordine è 3, 4, 5, 6, 7, 8, 9, J, Q, K, A. Le carte che non puoi giocare sono più scure.' },
];

export const nextTip = (v, seen) => TIPS.find((t) => !seen.includes(t.id) && t.when(v)) || null;
