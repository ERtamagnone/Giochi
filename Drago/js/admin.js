// Area admin: PIN, tabelloni salvati e modifica delle caselle.
import { h, button, iconButton, openDialog, closeDialog, toast, dialog } from './dom.js';
import { store } from './store.js';
import { boards, boardLink, boardFromText } from './boards.js';
import { CLASSIC, COLS, ROWS, DICE, EFFECTS, LAST, MAX_SIPS, MAX_TEXT, NEEDS_TO, PLACES, WHO, classicBoard, cleanCell, cleanText, describe, kindOf, packBoard, sameCell } from './board.js';

let open = false; // PIN già inserito, finché l'app resta aperta

async function digest(pin, salt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + pin));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Chiede il PIN, o lo fa scegliere la prima volta. */
export function enter(onOpen) {
  if (open) { onOpen(); return; }
  const saved = store.get('pin');
  const input = h('input', { id: 'pin', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 8, 'aria-label': 'PIN', enterkeyhint: 'done' });
  const note = h('p.error', { role: 'alert' });
  let busy = false;
  const confirm = async () => {
    if (busy) return;
    const pin = input.value;
    if (!/^\d{4,8}$/.test(pin)) { note.textContent = 'Il PIN ha da 4 a 8 cifre.'; return; }
    busy = true;
    if (saved) {
      const ok = await digest(pin, saved.salt) === saved.hash;
      await new Promise((r) => setTimeout(r, ok ? 0 : 600));
      busy = false;
      if (!ok) { note.textContent = 'PIN sbagliato.'; input.value = ''; input.focus(); return; }
    } else {
      const salt = crypto.randomUUID?.() || String(Math.random());
      store.set('pin', { salt, hash: await digest(pin, salt) });
    }
    open = true;
    closeDialog();
    onOpen();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirm(); } });
  openDialog([h('h2', {}, saved ? 'Inserisci il PIN' : 'Scegli un PIN'),
    h('p', {}, saved ? 'Serve per modificare le caselle.' : 'Tiene lontani gli amici curiosi da questo telefono. Non è una protezione forte: non usare un PIN importante.'), input, note],
  [[saved ? 'Entra' : 'Salva il PIN', 'main', () => { confirm(); return false; }],
    saved && ['Ho dimenticato il PIN', '', () => {
      openDialog([h('h2', {}, 'Azzerare l’area admin?'), h('p', {}, 'Si cancellano il PIN e tutti i tabelloni salvati su questo telefono. Non si può annullare.')],
        [['Cancella tutto', 'danger', () => { store.del('pin'); boards.clear(); toast('Area admin azzerata'); }], ['Annulla', '']]);
    }], ['Chiudi', '']]);
  input.focus();
}

const freeName = (name) => {
  const names = new Set(boards.list().map((b) => b.name));
  let out = name.slice(0, 24);
  for (let i = 2; names.has(out); i++) out = `${name.slice(0, 20)} ${i}`;
  return out;
};

export function addBoard(board) {
  const id = boards.add({ ...board, name: freeName(board.name) });
  if (!id) toast('Non c’è più spazio: cancella un tabellone');
  return id;
}

/** Tabellone arrivato da un link o da un file. */
export function offerBoard(board, onSaved) {
  const n = Object.keys(packBoard(board).c).length;
  openDialog([h('h2', {}, `Tabellone “${board.name}”`), h('p', {}, `${n === 1 ? 'Ha 1 casella modificata' : `Ha ${n} caselle modificate`} rispetto a quello classico. Vuoi salvarlo su questo telefono?`)],
    [['Salva', 'main', () => { const id = addBoard(board); if (id) { boards.current = id; toast('Tabellone salvato e scelto per le tue partite'); onSaved?.(id); } }], ['No, grazie', '']]);
}

/* ---------- Elenco ---------- */

export function renderAdmin(root, exit) {
  const again = () => renderAdmin(root, exit);
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try { if (f.size > 200000) throw new Error('size'); offerBoard(boardFromText(await f.text()), again); } catch { toast('Questo file non è un tabellone di Drago'); }
  } });
  const saved = boards.list().slice(1);
  root.className = 'page';
  root.replaceChildren(
    h('div.bar', {}, iconButton('back', 'Indietro', exit), h('h2', {}, 'Admin')),
    h('div.scroll', {},
      h('p', {}, 'Crea i tuoi tabelloni e modifica le caselle. Quello che scegli prima di iniziare vale per tutti quelli che entrano nella tua stanza.'),
      h('ul.boards', {},
        h('li', {}, h('div', {}, h('strong', {}, 'Classico'), h('span', {}, 'Quello originale, non si modifica')), button('Copia', 'small', () => { const id = addBoard({ ...classicBoard(), name: 'Il mio tabellone' }); if (id) renderBoard(root, id, again); })),
        saved.map((b) => { const n = Object.keys(packBoard(boards.get(b.id)).c).length; return h('li', {}, h('div', {}, h('strong', {}, b.name), h('span', {}, n === 1 ? '1 casella modificata' : `${n} caselle modificate`)), button('Apri', 'small', () => renderBoard(root, b.id, again))); })),
      !saved.length && h('p.muted', {}, 'Per iniziare, copia quello classico.'),
      file),
    h('div.foot', {}, button('Importa da file', '', () => file.click())));
}

/* ---------- Un tabellone ---------- */

function renderBoard(root, id, exit) {
  const board = boards.get(id);
  const again = () => { const top = root.querySelector('.scroll').scrollTop; renderBoard(root, id, exit); root.querySelector('.scroll').scrollTop = top; };
  const save = () => { if (!boards.save(id, board)) toast('Non riesco a salvare: memoria del telefono piena'); };
  const name = h('input', { id: 'board-name', type: 'text', maxlength: 24, value: board.name, enterkeyhint: 'done', autocomplete: 'off', onchange: () => { board.name = cleanText(name.value, 24) || board.name; name.value = board.name; save(); } });
  const exact = h('input', { type: 'checkbox', onchange: () => { board.exact = exact.checked; save(); } });
  exact.checked = board.exact;
  const grid = h('div.grid', { style: { '--cols': COLS, '--rows': ROWS } }, board.cells.map((c, i) => {
    const fixed = i === 0 || i === LAST;
    const changed = !sameCell(c, CLASSIC[i]);
    return h('button.cell', { type: 'button', class: `k-${kindOf(c, i)}${changed ? ' changed' : ''}`, disabled: fixed, style: { 'grid-column': PLACES[i][0] + 1, 'grid-row': ROWS - PLACES[i][1] }, 'aria-label': fixed ? CLASSIC[i].t : `Casella ${i}: ${c.t || 'riposo'}${changed ? ', modificata' : ''}`, onclick: () => editCell(board, i, () => { save(); again(); }) }, i === 0 ? 'Via' : i === LAST ? 'D' : String(i));
  }));
  root.className = 'page';
  root.replaceChildren(
    h('div.bar', {}, iconButton('back', 'Indietro', exit), h('h2', {}, 'Modifica')),
    h('div.scroll', {},
      h('label', { for: 'board-name' }, 'Nome del tabellone'), name,
      h('p', {}, 'Tocca una casella per modificarla. Quelle con il puntino sono cambiate rispetto al classico.'),
      grid,
      h('label.check', {}, exact, h('span', {}, 'Per vincere serve il numero esatto (se esce di più, si rimbalza)')),
      h('h3', {}, 'Passalo a un amico'),
      h('div.pair', {}, button('Link', '', () => shareLink(board)), button('File', '', () => shareFile(board))),
      button('Copia questo tabellone', '', () => { const n = addBoard(board); if (n) { toast('Copia creata'); renderBoard(root, n, exit); } }),
      button('Cancella tabellone', 'danger', () => openDialog([h('h2', {}, `Cancellare “${board.name}”?`), h('p', {}, 'Non si può annullare.')], [['Cancella', 'danger', () => { boards.remove(id); exit(); }], ['Annulla', '']]))),
    h('div.foot', {}, button('Usa per le mie partite', 'main', () => { boards.current = id; toast(`Giocherai con “${board.name}”`); })));
}

async function shareLink(board) {
  const url = await boardLink(board);
  try {
    if (navigator.share) await navigator.share({ title: 'Drago', text: `Il mio tabellone di Drago: ${board.name}`, url });
    else { await navigator.clipboard.writeText(url); toast('Link copiato'); }
  } catch (e) {
    if (e.name !== 'AbortError') openDialog([h('h2', {}, 'Link del tabellone'), h('p.url', {}, url)], [['Chiudi', 'main']]);
  }
}

function shareFile(board) {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(packBoard(board))], { type: 'application/json' })), download: `drago-${board.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tabellone'}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* ---------- Una casella ---------- */

const select = (label, options, value, onchange) => h('select', { 'aria-label': label, onchange: (e) => onchange(e.target.value) }, options.map(([v, text]) => { const o = h('option', { value: v }, text); o.selected = String(v) === String(value); return o; }));
const field = (text, ...kids) => h('div.field', {}, h('p.label', {}, text), kids);

function editCell(board, i, done) {
  let c = structuredClone(board.cells[i]);
  c.hit ??= [1, 2, 3];
  c.y ??= [];
  c.e ??= [];
  const box = h('div.editor');
  const preview = h('div.preview', { 'aria-live': 'polite' });
  const text = h('textarea', { rows: 3, maxlength: MAX_TEXT, 'aria-label': 'Testo', placeholder: 'Vuota: casella di riposo', value: c.t || '' });
  text.addEventListener('input', () => { c.t = text.value; show(); });
  const show = () => { const ok = cleanCell(c); preview.className = 'preview k-' + kindOf(ok, i); preview.replaceChildren(h('strong', {}, `${i}. ${ok.t || 'Riposo'}`), h('ul', {}, describe(ok).map((t) => h('li', {}, t)))); };

  const drinkRows = (key, label) => {
    const who = Object.entries(WHO).filter(([k]) => k !== 'hit' || c.d === 'all');
    const sips = [...Array.from({ length: MAX_SIPS }, (_, n) => [n + 1, n ? `${n + 1} sorsi` : '1 sorso']), ...(c.d === 'one' ? [['dado', 'Quanto esce']] : []), ['conta', 'Da contare']];
    return field(label,
      c[key].map((row, k) => h('div.drink-row', {},
        select('Chi beve', who, row[0], (v) => { row[0] = v; show(); }),
        select('Quanti sorsi', sips, row[1], (v) => { row[1] = v === 'dado' || v === 'conta' ? v : Number(v); show(); }),
        iconButton('close', 'Togli', () => { c[key].splice(k, 1); draw(); }))),
      c[key].length < 3 && button(c[key].length ? 'Aggiungi altri' : 'Aggiungi chi beve', 'small', () => { c[key].push([c.d === 'all' && !c[key].length ? 'hit' : 'me', 1]); draw(); }));
  };

  function draw() {
    const m = c.m || '';
    const q = c.d === 'ask' && h('input', { type: 'text', maxlength: 60, 'aria-label': 'Domanda', placeholder: 'L’hai fatto?', value: c.q || '' });
    if (q) q.addEventListener('input', () => { c.q = q.value; show(); });
    box.replaceChildren(
      field('Dado o domanda', select('Dado o domanda', Object.entries(DICE), c.d || '', (v) => { c.d = v; for (const l of [c.y, c.e]) for (const r of l) { if (r[1] === 'dado' && v !== 'one') r[1] = 1; if (r[0] === 'hit' && v !== 'all') r[0] = 'me'; } if (v !== 'one' && c.m === 'back') c.m = ''; draw(); })),
      ...[
        q && field('Domanda', q),
        (c.d === 'one' || c.d === 'all') && field('Numeri buoni', h('div.numbers', {}, [1, 2, 3, 4, 5, 6].map((n) => h('button', { type: 'button', 'aria-pressed': String(c.hit.includes(n)), onclick: () => { c.hit = c.hit.includes(n) ? c.hit.filter((x) => x !== n) : [...c.hit, n]; draw(); } }, String(n))))),
        drinkRows('y', c.d === 'ask' ? 'Chi beve se la risposta è sì' : c.d === 'one' ? 'Chi beve se esce' : 'Chi beve'),
        (c.d === 'ask' || c.d === 'one') && drinkRows('e', c.d === 'ask' ? 'Chi beve se la risposta è no' : 'Chi beve se non esce'),
        field('Effetto', select('Effetto', Object.entries(EFFECTS).filter(([k]) => k !== 'back' || c.d === 'one'), m, (v) => { c.m = v; c.to = v === 'allback' ? 1 : c.to || 0; draw(); })),
        NEEDS_TO.has(m) && field(m === 'allback' ? 'Di quante caselle' : 'Quale casella', select('Casella', m === 'allback' ? Array.from({ length: 10 }, (_, n) => [n + 1, n + 1]) : Array.from({ length: LAST }, (_, n) => [n, n || 'START']), c.to, (v) => { c.to = Number(v); show(); })),
        m && (c.d === 'ask' || c.d === 'one') && field('Quando vale l’effetto', select('Quando', [['', 'Sempre'], ['y', c.d === 'ask' ? 'Solo con sì' : 'Solo se esce'], ['n', c.d === 'ask' ? 'Solo con no' : 'Solo se non esce']], c.on || '', (v) => { c.on = v; show(); })),
        field('Timer', select('Timer', [[0, 'Nessuno'], [15, '15 secondi'], [30, '30 secondi'], [60, '1 minuto'], [120, '2 minuti'], [300, '5 minuti']], c.s || 0, (v) => { c.s = Number(v); show(); })),
      ].filter(Boolean));
    show();
  }
  draw();
  openDialog([h('h2', {}, `Casella ${i}`), field('Testo', text), box, field('Che cosa succede', preview)], [
    ['Salva', 'main', () => { board.cells = board.cells.with ? board.cells.with(i, cleanCell(c)) : board.cells.map((x, k) => (k === i ? cleanCell(c) : x)); done(); }],
    !sameCell(board.cells[i], CLASSIC[i]) && ['Torna a quella classica', '', () => { board.cells = board.cells.map((x, k) => (k === i ? CLASSIC[i] : x)); done(); }],
    ['Annulla', ''],
  ], 'tall');
  dialog.querySelector('.body').scrollTop = 0;
}
