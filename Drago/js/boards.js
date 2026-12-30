// Tabelloni salvati sul telefono, e loro condivisione con link o file.
import { store } from './store.js';
import { classicBoard, packBoard, unpackBoard } from './board.js';

const MAX_BOARDS = 30;
const MAX_SIZE = 200000;
const newId = () => 'b' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

function read() {
  const list = store.get('boards');
  return Array.isArray(list) ? list.filter((b) => b && typeof b.id === 'string').slice(0, MAX_BOARDS).map((b) => ({ id: b.id, board: unpackBoard(b.board) })) : [];
}
const write = (list) => store.set('boards', list.map(({ id, board }) => ({ id, board: packBoard(board) })));

export const boards = {
  list: () => [{ id: 'classic', name: 'Classico' }, ...read().map(({ id, board }) => ({ id, name: board.name }))],
  get: (id) => read().find((b) => b.id === id)?.board || classicBoard(),
  has: (id) => id === 'classic' || read().some((b) => b.id === id),
  /** Restituisce l'id, oppure null se non c'è posto. */
  add(board) {
    const list = read();
    if (list.length >= MAX_BOARDS) return null;
    const id = newId();
    return write([...list, { id, board }]) ? id : null;
  },
  save: (id, board) => write(read().map((b) => (b.id === id ? { id, board } : b))),
  remove(id) { write(read().filter((b) => b.id !== id)); if (store.get('board') === id) store.del('board'); },
  clear() { store.del('boards'); store.del('board'); },
  get current() { const id = store.get('board'); return id && this.has(id) ? id : 'classic'; },
  set current(id) { store.set('board', id); },
};

/* ---------- Link: #tavolo=z… (compresso) oppure #tavolo=j… ---------- */

const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

async function pipe(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_SIZE) { reader.cancel(); throw new Error('size'); } // file gonfiati apposta
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export async function boardLink(board) {
  const json = new TextEncoder().encode(JSON.stringify(packBoard(board)));
  let data = 'j' + b64(json);
  try { data = 'z' + b64(await pipe(json, new CompressionStream('deflate-raw'))); } catch { /* telefono vecchio: link più lungo */ }
  return `${location.origin}${location.pathname}#tavolo=${data}`;
}

export const isBoardLink = (hash) => hash.startsWith('#tavolo=');
export async function boardFromLink(hash) {
  const data = hash.slice(8);
  if (data.length > MAX_SIZE) throw new Error('size');
  let bytes = unb64(data.slice(1));
  if (data[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  return boardFromText(new TextDecoder().decode(bytes));
}
export function boardFromText(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || !raw.c || typeof raw.c !== 'object') throw new Error('format');
  return unpackBoard(raw);
}
