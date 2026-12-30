// Schermate del gioco: inizio, preparazione, partita e fine.
import { h, icon, iconButton, button } from './dom.js';
import { PAWNS, COLORS, hex } from './looks.js';
import { LAST, kindOf } from './board.js';
import { formFor, actor, awards, MAX_PLAYERS, MIN_PLAYERS } from './engine.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sipsText = (n) => plural(n, 'sorso', 'sorsi');
export const placeName = (i) => (i === 0 ? 'START' : i === LAST ? 'DRAGO' : 'casella ' + i);

let photo = () => '';
export const setPhoto = (fn) => { photo = fn; };
const pic = (p, cls = '') => { const src = photo(p.pawn, p.color); return src ? h('img.pic', { src, alt: '', class: cls, draggable: 'false' }) : h('span.pic.dot', { class: cls, style: { '--c': hex(p.color) } }); };

/* ---------- Inizio ---------- */

export function renderHome(root, { code, install, sound, act }) {
  root.className = 'home';
  root.replaceChildren(
    h('header', {}, h('h1.title', {}, 'Drago'), h('p', {}, 'Tira, avanza, bevi. Chi arriva in cima diventa il drago.')),
    h('div.grow'),
    h('nav.stack', {},
      code && button(`Entra nella stanza ${code}`, 'main', () => act.join(code)),
      button('Gioca con un solo telefono', code ? '' : 'main', act.solo),
      h('div.pair', {}, button('Crea una stanza', '', act.create), !code && button('Entra', '', () => act.join(''))),
      h('div.links', {},
        h('button.link', { type: 'button', onclick: act.rules }, 'Come si gioca'),
        h('button.link', { type: 'button', onclick: act.admin }, 'Admin'),
        h('button.link', { type: 'button', onclick: act.sound }, sound ? 'Suoni accesi' : 'Suoni spenti'),
        install && h('button.link', { type: 'button', onclick: act.install }, 'Installa')),
      h('p.small', {}, 'Vietato ai minori di 18 anni. Bevi responsabilmente. Realizzato da ErTama.')));
}

export function renderWaiting(root, title, text, cancel) {
  root.className = 'page';
  root.replaceChildren(h('div.grow'), h('h2', {}, title), h('p.muted', { id: 'servers' }, text), h('div.grow'), button('Annulla', '', cancel));
}

/* ---------- Scelta di nome, pedina e colore ---------- */

/** Contenuto della finestra di scelta. `look` viene aggiornato mentre si tocca. */
export function lookEditor(look, { taken = [] } = {}) {
  const name = h('input', { id: 'name', type: 'text', maxlength: 14, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', placeholder: 'Il tuo nome', value: look.name || '' });
  name.addEventListener('input', () => { look.name = name.value; });
  const pawns = h('div.pawns', { role: 'radiogroup', 'aria-label': 'Pedina' });
  const colors = h('div.colors', { role: 'radiogroup', 'aria-label': 'Colore' });
  const show = () => {
    pawns.replaceChildren(...PAWNS.map((label, i) => h('button.pawn', { type: 'button', role: 'radio', 'aria-checked': String(i === look.pawn), style: { '--c': hex(look.color) }, onclick: () => { look.pawn = i; show(); } }, pic({ pawn: i, color: look.color }), label)));
    colors.replaceChildren(...COLORS.map(([label, c], i) => h('button.swatch', { type: 'button', role: 'radio', 'aria-label': label + (taken.includes(i) ? ', già preso' : ''), 'aria-checked': String(i === look.color), disabled: taken.includes(i), style: { '--c': c }, onclick: () => { look.color = i; show(); } })));
  };
  show();
  return [h('label', { for: 'name' }, 'Nome'), name, h('p.label', {}, 'Pedina'), pawns, h('p.label', {}, 'Colore'), colors];
}

/* ---------- Preparazione ---------- */

function qrCode(url) {
  const box = h('div.qr', { role: 'img', 'aria-label': 'Codice QR della stanza' });
  try {
    const q = window.qrcode(0, 'M');
    q.addData(url);
    q.make();
    box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); // solo rettangoli generati dalla libreria
  } catch { box.hidden = true; }
  return box;
}

export function renderLobby(root, state, { url, serverText, boards, act }) {
  const { members, host, solo, you } = state;
  const scroll = root.querySelector('.scroll')?.scrollTop || 0;
  const online = members.filter((m) => m.online).length;
  const row = (m, i) => {
    const mine = m.id === you || (host && m.local);
    const tags = [m.id === you && !solo && 'tu', m.local && !solo && m.id !== you && (host ? 'da questo telefono' : 'dal telefono del banco'), i === 0 && 'inizia', !m.online && 'scollegato'].filter(Boolean).join(', ');
    return h('li', { class: m.online ? '' : 'off', style: { '--c': hex(m.color) } }, pic(m),
      h('div.who', {}, h('strong', {}, m.name), h('span', {}, tags)),
      mine && iconButton('edit', `Cambia ${m.name}`, () => act.edit(m)),
      host && iconButton('up', `Sposta su ${m.name}`, () => act.shift(m.id, -1), { disabled: i === 0 }),
      host && iconButton('down', `Sposta giù ${m.name}`, () => act.shift(m.id, 1), { disabled: i === members.length - 1 }),
      host && m !== members.find((x) => x.local) && iconButton('close', `Togli ${m.name}`, () => act.remove(m)));
  };
  root.className = 'page';
  root.replaceChildren(
    h('div.bar', {}, iconButton('back', 'Esci', act.leave), h('h2', {}, solo ? 'Chi gioca?' : 'Stanza')),
    h('div.scroll', {},
      !solo && h('section.invite', {}, qrCode(url), h('div', {}, h('p.muted', {}, 'Codice stanza'), h('p.code', {}, state.code), button('Invita', 'small', act.share))),
      !solo && h('p.muted', { id: 'servers' }, serverText),
      h('section', {},
        h('h3', {}, `Giocatori: ${members.length} su ${MAX_PLAYERS}`),
        h('p.muted', {}, host ? 'Metteteli nell’ordine in cui siete seduti, in senso orario: serve per sapere chi sta a sinistra, a destra e di fronte.' : 'L’ordine è quello dei posti, in senso orario. Lo sistema chi ha creato la stanza.'),
        h('ul.people', {}, members.map(row)),
        host && members.length < MAX_PLAYERS && button(solo ? 'Aggiungi giocatore' : 'Aggiungi chi non ha il telefono', '', act.add)),
      h('section', {}, h('h3', {}, 'Tabellone'),
        host ? h('select', { 'aria-label': 'Tabellone', onchange: (e) => act.board(e.target.value) }, boards.list.map((b) => { const o = h('option', { value: b.id }, b.name); o.selected = b.id === boards.current; return o; }))
          : h('p', {}, state.boardName),
        host && h('p.muted', {}, 'Le caselle si modificano dalla sezione Admin, nella schermata iniziale.'))),
    h('div.foot', {}, host ? button(online < MIN_PLAYERS ? 'Servono almeno 2 giocatori' : 'Inizia la partita', 'main', act.start, { disabled: online < MIN_PLAYERS }) : h('p.muted.center', {}, 'La partita la fa iniziare chi ha creato la stanza.')));
  root.querySelector('.scroll').scrollTop = scroll;
}

/* ---------- Partita ---------- */

const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const miniDie = (n) => h('span.die', { role: 'img', 'aria-label': `Dado: ${n}` }, Array.from({ length: 9 }, (_, i) => h('i', { class: PIPS[n]?.includes(i) ? 'on' : '' })));

const LABELS = { goto: (to) => `Vai ${to}`, gotoagain: (to) => `Torna ${to}`, back: () => 'Torna indietro', allback: () => 'Tutti indietro!' };
let draft = {}; // scelte non ancora confermate

export function renderGame(root, state, cells, { act, top }) {
  if (root.className !== 'game') {
    root.className = 'game';
    root.replaceChildren(
      h('div.hud', {}, h('div.tools', {}, iconButton('menu', 'Menu', act.menu), h('div.chips'), iconButton('top', 'Vedi tutto', act.top, { id: 'view' }))),
      h('div.dock', { 'aria-live': 'polite' }));
  }
  const view = document.getElementById('view');
  if (view.dataset.top !== String(top)) {
    view.dataset.top = String(top);
    view.setAttribute('aria-label', top ? 'Segui le pedine' : 'Vedi tutto');
    view.replaceChildren(icon(top ? 'follow' : 'top'));
  }
  chips(root.querySelector('.chips'), state, act);
  const g = { ...state.view, cells };
  dock(root.querySelector('.dock'), state, g, act);
}

function chips(box, { view }, act) {
  const now = actor(view);
  const left = box.scrollLeft;
  box.replaceChildren(...view.players.map((p, i) => (p.out ? null : h('button.chip', {
    type: 'button', class: i === now ? 'now' : '', style: { '--c': hex(p.color) }, 'aria-label': `${p.name}, ${placeName(p.pos)}, ${sipsText(p.sips)}`, onclick: () => act.look(i),
  }, pic(p), h('span', {}, h('b', {}, p.name), h('small', {}, `${p.pos === 0 ? 'START' : p.pos === LAST ? 'DRAGO' : p.pos}, ${sipsText(p.sips)}`))))).filter(Boolean));
  box.scrollLeft = left;
  const el = box.querySelector('.now');
  if (el && (el.offsetLeft < left || el.offsetLeft + el.offsetWidth > left + box.clientWidth)) box.scrollTo({ left: el.offsetLeft - 20, behavior: 'smooth' });
}

/** Testo breve mentre le pedine si muovono. */
export function dockText(root, text, color) {
  const box = root.querySelector('.dock');
  if (!box) return;
  box.style.setProperty('--c', color || '#8c5a33');
  box.replaceChildren(h('p.moving', {}, text));
}

function dock(box, state, g, act) {
  const who = actor(g);
  const p = g.players[who];
  const m = state.members.find((x) => x.id === state.seats[who]);
  const mine = m && (m.id === state.you || (state.host && m.local));
  const can = mine || (state.host && (!m?.online || act.playingFor === g.seq));
  const single = state.members.length > 1 && (state.solo || (state.host && state.members.filter((x) => x.local).length > 1 && m?.local));
  box.style.setProperty('--c', hex(p.color));
  const helper = !can && state.host && h('button.link', { type: 'button', onclick: act.playFor }, `Gioca tu per ${p.name}`);
  const wait = (text) => [h('p.muted', {}, m?.online ? text : `${p.name} è scollegato`), helper];

  if (g.phase === 'roll') {
    const again = g.log.at(-1)?.k === 'again';
    box.replaceChildren(h('div.turn', {}, pic(p), h('div', {}, h('p.muted', {}, again ? 'Tira di nuovo' : single ? 'Passate il telefono a' : mine ? 'Tocca a te' : 'Tocca a'), h('h2', {}, p.name))),
      ...(can ? [button('Tira il dado', 'main', () => act.play({ t: 'roll' }))] : wait('Aspettiamo che tiri il dado')).filter(Boolean));
    return;
  }

  const { task } = g;
  const c = g.cells[task.cell];
  const head = h('div.mission', { class: 'k-' + kindOf(c, task.cell) }, h('span.num', {}, String(task.cell)), h('div', {}, h('p.muted', {}, mine && !single ? 'La tua missione' : `Missione di ${p.name}`), h('h2', {}, c.t || 'Casella speciale')));
  const body = [];
  if (task.step === 'dice') {
    if (can) body.push(button(c.d === 'all' ? 'Tirate tutti il dado' : 'Tira il dado', 'main', () => act.play({ t: 'dice' })));
    else body.push(...wait(`${p.name} sta per tirare il dado`));
  } else if (task.step === 'ask') {
    body.push(h('p.ask', {}, c.q));
    if (can) body.push(h('div.pair', {}, button('Sì', 'main', () => act.play({ t: 'answer', yes: true })), button(c.on === 'n' && c.m === 'goto' ? `No, vai al ${c.to || 'START'}` : 'No', '', () => act.play({ t: 'answer', yes: false }))));
    else body.push(...wait(`Decide ${p.name}`));
  } else body.push(...form(g, c, can, act, wait, () => dock(box, state, g, act)));
  box.replaceChildren(head, ...body.filter(Boolean));
}

function form(g, c, can, act, wait, redraw) {
  const { task } = g;
  const f = formFor(g);
  if (draft.seq !== g.seq) draft = { seq: g.seq, picks: f.picks.map(() => []), count: 1, send: null };
  const out = [];
  if (task.rolls) out.push(h('div.rolls', {}, task.rolls.map((n, i) => (n ? h('span', { class: c.hit.includes(n) ? 'hit' : '' }, miniDie(n), g.players[i].name) : null)).filter(Boolean)));
  if (task.roll) out.push(h('p.rolled', {}, miniDie(task.roll), `È uscito ${task.roll}`));

  const sum = new Map();
  for (const [p, n] of f.fixed) sum.set(p, (sum.get(p) || 0) + (n === 'conta' ? draft.count : n));
  if (sum.size) out.push(h('div.drinkers', {}, h('p.label', {}, sum.size === 1 ? 'Beve' : 'Bevono'), h('div.tokens', {}, [...sum].map(([p, n]) => h('span.token.on', { style: { '--c': hex(g.players[p].color) } }, pic(g.players[p]), g.players[p].name, h('b', {}, 'x' + n))))));

  if (f.count && can) {
    const step = (d) => () => { draft.count = Math.min(40, Math.max(0, draft.count + d)); redraw(); };
    out.push(h('div.stepper', {}, h('p.label', {}, 'Quanti sorsi?'), button('−', '', step(-1), { 'aria-label': 'Uno in meno' }), h('output', {}, String(draft.count)), button('+', '', step(1), { 'aria-label': 'Uno in più' })));
  }

  let ready = true;
  const taken = new Set(f.picks.flatMap((k, i) => (k.any ? [] : draft.picks[i])));
  const title = (k) => (k.any ? 'Tocca chi deve bere' : k.need === 1 ? 'Scegli una persona' : `Scegli ${k.need} persone`) + (k.n === 'conta' ? '' : k.n > 1 ? ` (x${k.n})` : '');
  f.picks.forEach((k, i) => {
    const list = draft.picks[i];
    if (!k.any && list.length !== k.need) ready = false;
    if (!can) return;
    out.push(h('div.drinkers', {}, h('p.label', {}, title(k)), h('div.tokens', {}, k.options.map((p) => {
      const on = list.includes(p);
      return h('button.token', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), disabled: !on && !k.any && taken.has(p), style: { '--c': hex(g.players[p].color) }, onclick: () => {
        if (on) list.splice(list.indexOf(p), 1);
        else { if (!k.any && list.length >= k.need) list.shift(); list.push(p); }
        redraw();
      } }, pic(g.players[p]), g.players[p].name);
    }))));
  });
  if (f.send) {
    if (draft.send === null) ready = false;
    if (can) out.push(h('div.drinkers', {}, h('p.label', {}, `Chi va ${f.to === 0 ? 'su START' : 'al ' + f.to}?`), h('div.tokens', {}, f.send.map((p) => h('button.token', { type: 'button', class: draft.send === p ? 'on' : '', 'aria-pressed': String(draft.send === p), style: { '--c': hex(g.players[p].color) }, onclick: () => { draft.send = p; redraw(); } }, pic(g.players[p]), g.players[p].name)))));
  }

  const drinks = sum.size > 0 || f.picks.length > 0;
  if (!drinks && (c.y || c.e) && (c.d === 'one' || c.d === 'all')) out.push(h('p.ask', {}, 'Nessuno beve, questa volta.'));
  if (can) out.push(button(drinks ? 'Si beve!' : LABELS[f.m]?.(f.to === 0 ? 'su START' : 'al ' + f.to) || 'Fatto', 'main', () => act.play({ t: 'done', picks: draft.picks, count: draft.count, send: draft.send }), { disabled: !ready }));
  else out.push(...wait(f.picks.length || f.send ? `${g.players[task.p].name} sta scegliendo` : `Aspettiamo ${g.players[task.p].name}`));
  return out;
}

/* ---------- Fine ---------- */

export function renderEnd(root, state, act) {
  const g = state.view;
  const w = g.players[g.winner];
  const prizes = awards(g.players);
  const rows = g.players.map((p, i) => ({ ...p, i })).filter((p) => !p.out).sort((a, b) => b.pos - a.pos || b.sips - a.sips);
  root.className = 'end';
  root.replaceChildren(h('header', { style: { '--c': hex(w.color) } }, h('p', {}, w.name), h('h1.title', {}, 'Sei un drago!')), h('div.grow'),
    h('div.sheet', {},
      prizes.length > 0 && h('ul.prizes', {}, prizes.map((a) => h('li', { style: { '--c': hex(g.players[a.p].color) } }, pic(g.players[a.p]), h('div', {}, h('strong', {}, a.title), h('span', {}, `${g.players[a.p].name}: ${a.why}`))))),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Giocatore'), h('th', {}, 'Casella'), h('th', {}, 'Sorsi'))), h('tbody', {}, rows.map((p) => h('tr', {}, h('td', {}, pic(p), p.name), h('td', {}, p.pos === LAST ? 'Drago' : p.pos || 'Start'), h('td', {}, String(p.sips)))))),
      h('p.muted', {}, 'Bevete un bicchiere d’acqua, e chi ha bevuto non guida.')),
    h('div.foot', {}, state.host ? h('div.pair', {}, button('Esci', '', act.leave), button('Gioca ancora', 'main', act.again)) : [h('p.muted.center', {}, 'La prossima partita la prepara chi ha creato la stanza.'), button('Esci', '', act.leave)]));
}

/* ---------- Testi ---------- */

export const rulesContent = () => [h('h2', {}, 'Come si gioca'),
  h('ol', {}, [
    'Sedetevi in cerchio. L’ordine dei giocatori va in senso orario: il prossimo è alla tua sinistra.',
    'Tira il dado: la pedina avanza da sola lungo la spirale, dallo START al Drago.',
    'Fai la missione della casella. L’app dice chi beve; se non può saperlo (chi ha gli occhiali, chi ha una sorella), lo tocchi tu.',
    'Se la casella ti sposta, fai anche la missione di quella dove arrivi. Chi viene spostato da un altro no.',
    'Le caselle con solo il numero sono di riposo: non succede nulla.',
    'Vince chi arriva sul Drago con il numero esatto. Se esce di più, si rimbalza indietro.',
  ].map((t) => h('li', {}, t))),
  h('p', {}, 'Nella visuale: un dito per girare, due per ingrandire. Il pulsante a quadretti mostra tutto il tabellone.'),
  h('p', {}, 'Un sorso è un sorso, non un bicchiere. Si può giocare anche senza alcol, e ogni missione si può rifiutare.')];

export { plural, sipsText };
