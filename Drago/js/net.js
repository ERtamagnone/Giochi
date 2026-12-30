// Stanze. Il telefono di chi crea la stanza (Host) fa da banco: tiene lo stato, controlla le mosse e lo manda a tutti.
// I messaggi passano dai server di relay.js, cifrati per ogni telefono. Con un solo telefono non si usa la rete.
import { createGame, applyMove, removePlayer, addPlayer, actor, MoveError, MAX_PLAYERS, MIN_PLAYERS } from './engine.js';
import { classicBoard, packBoard, unpackBoard } from './board.js';
import { PAWNS, COLORS } from './looks.js';
import { Relay, SERVERS, makeKeys, sharedKey, seal, unseal, topicFor } from './relay.js';
import { store, cleanName, CODE_LENGTH } from './store.js';

const VERSION = 1; // da aumentare se cambiano i messaggi o le regole
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // senza I e O, facili da confondere
const PING_MS = 4000;
const DEAD_MS = 13000;

const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const newCode = () => [...randomBytes(CODE_LENGTH)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const newToken = () => [...randomBytes(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
const NO_ONLINE = 'Questo browser non permette il gioco online. Prova con Chrome o Safari aggiornati.';

// 'dr.servers' in localStorage serve solo ai test, per usare server locali.
const servers = () => store.get('servers') || SERVERS;

/** Canale cifrato verso un altro telefono. I messaggi sono numerati per scartare i doppioni. */
class Channel {
  constructor(relay, from, to, key) {
    Object.assign(this, { relay, from, to, key, sent: 0, got: new Set(), queue: Promise.resolve() });
  }

  send(msg) {
    const n = ++this.sent;
    this.queue = this.queue.then(async () => {
      this.relay.publish(this.to, JSON.stringify({ k: 'data', f: this.from, d: await seal(this.key, { n, m: msg }) }));
    }).catch(() => { /* si recupera con il prossimo ping */ });
  }

  /** Restituisce il messaggio, oppure null se è un doppione o non è leggibile. */
  async open(d) {
    let box;
    try { box = await unseal(this.key, d); } catch { return null; }
    if (!Number.isInteger(box?.n) || this.got.has(box.n)) return null;
    this.got.add(box.n);
    if (this.got.size > 200) this.got.delete(this.got.values().next().value);
    return box.m && typeof box.m === 'object' ? box.m : null;
  }
}

const parse = (text) => {
  try { const m = JSON.parse(text); return m && typeof m === 'object' ? m : null; } catch { return null; }
};
const ID = /^[0-9a-f]{32}$/;
const index = (v, list) => (Number.isInteger(v) && v >= 0 && v < list.length ? v : -1);

export class Host {
  /** on.state(foto), on.board(tabellone), on.link(ok, info), on.servers(collegati, totale), on.error(testo), on.fatal(testo) */
  constructor(on, { profile, saved, solo = false, board } = {}) {
    this.on = on;
    this.conns = new Map(); // id giocatore -> canale
    this.guests = new Map(); // id telefono -> promessa del canale
    this.closed = false;
    this.rev = 0;
    if (saved) {
      const { code, game, seats, nextId } = saved;
      Object.assign(this, { code, game, seats, nextId, solo: !!saved.solo });
      this.members = saved.members.map((m) => ({ ...m, online: !!m.local }));
      this.board = unpackBoard(saved.board);
      if (game) Object.assign(game, { cells: this.board.cells });
    } else {
      this.solo = solo;
      this.code = solo ? '' : newCode();
      this.members = [];
      this.game = null;
      this.seats = [];
      this.nextId = 0;
      this.board = board || classicBoard();
      this.addMember({ ...profile, local: true });
    }
    this.boardId = newToken();
    this.since = Date.now();
    if (!this.solo) this.open().catch(() => on.fatal(NO_ONLINE));
    this.timer = setInterval(() => this.heartbeat(), PING_MS);
    queueMicrotask(() => { if (this.closed) return; on.board(this.board); this.changed(); });
  }

  async open() {
    [this.topic, this.keys] = await Promise.all([topicFor(this.code), makeKeys()]);
    if (this.closed) return;
    this.relay = new Relay(servers(), this.topic, {
      onMessage: (text) => this.receive(text),
      onStatus: (n) => { this.on.servers(n, this.relay.total); this.on.link(n > 0); },
    });
    this.slowTimer = setTimeout(() => { if (!this.closed && !this.relay.count) this.on.link(false); }, 6000);
  }

  wake() { this.relay?.wake(); }

  async receive(text) {
    const msg = parse(text);
    if (this.closed || !msg || !ID.test(msg.f)) return;
    const to = `${this.topic}/${msg.f}`;
    if (msg.k === 'knock' && typeof msg.pub === 'string') {
      if (!this.guests.has(msg.f)) {
        if (this.guests.size >= 60) this.forgetOldest();
        const channel = sharedKey(this.keys, msg.pub).then((key) => Object.assign(new Channel(this.relay, 'host', to, key), { seen: Date.now() }));
        this.guests.set(msg.f, channel);
        channel.catch(() => this.guests.delete(msg.f));
      }
      this.relay.publish(to, JSON.stringify({ k: 'welcome', pub: this.keys.public }));
    } else if (msg.k === 'data') {
      const pending = this.guests.get(msg.f);
      // Il banco è stato ricaricato: il telefono deve ripresentarsi.
      if (!pending) { this.relay.publish(to, JSON.stringify({ k: 'reset' })); return; }
      const conn = await pending.catch(() => null);
      const m = conn && await conn.open(msg.d);
      if (!m || this.closed) return;
      conn.seen = Date.now();
      if (m.t === 'hello') this.hello(conn, m);
      else if (m.t === 'move') this.move(conn.member, m.move, m.seq, conn);
      else if (m.t === 'look') this.setLook(conn.member, m.look);
      else if (m.t === 'board') this.sendBoard(conn);
      else if (m.t === 'bye') this.leave(conn);
      else if (m.t === 'ping') this.pinged(conn, m);
    }
  }

  forgetOldest() {
    const active = new Set(this.conns.values());
    for (const [id, pending] of this.guests) {
      pending.then((c) => { if (!active.has(c)) this.guests.delete(id); }, () => {});
    }
  }

  pinged(conn, msg) {
    const m = this.member(conn.member);
    if (!m) return;
    if (!this.conns.has(m.id)) { this.conns.set(m.id, conn); m.online = true; this.changed(); return; }
    if (this.conns.get(m.id) !== conn) return;
    conn.send({ t: 'pong' });
    if (msg.rev !== this.rev) this.sendState(conn); // un aggiornamento si era perso
  }

  drop(id) {
    this.conns.delete(id);
    const m = this.member(id);
    if (m) { m.online = false; this.changed(); }
  }

  member(id) { return this.members.find((m) => m.id === id); }

  /** Primo colore libero, preferendo quello chiesto. */
  freeColor(wish, but) {
    const taken = new Set(this.members.filter((m) => m !== but).map((m) => m.color));
    if (index(wish, COLORS) >= 0 && !taken.has(wish)) return wish;
    return COLORS.findIndex((_, i) => !taken.has(i));
  }

  addMember({ name, pawn, color, token = null, local = false }) {
    const taken = new Set(this.members.map((m) => m.pawn));
    const free = PAWNS.findIndex((_, i) => !taken.has(i));
    const p = index(pawn, PAWNS);
    const m = { id: this.nextId++, token, local, online: true, name: this.uniqueName(name), pawn: p >= 0 ? p : Math.max(0, free), color: this.freeColor(color) };
    this.members.push(m);
    return m;
  }

  hello(conn, msg) {
    if (conn.member !== undefined && !this.member(conn.member)) conn.member = undefined;
    if (conn.member !== undefined) { if (this.conns.get(conn.member) === conn) this.sendState(conn); return; }
    const refuse = (text, more) => conn.send({ t: 'refused', text, ...more });
    if (msg.v !== VERSION) {
      if (msg.v < VERSION) refuse('La tua app è una versione vecchia. Aggiornala e rientra nella stanza.', { update: true });
      else refuse('Chi ha creato la stanza ha una versione vecchia dell’app: deve aggiornarla.');
      return;
    }
    if (typeof msg.token !== 'string' || !ID.test(msg.token)) { refuse('Collegamento non valido.'); return; }
    let m = this.members.find((x) => x.token === msg.token);
    if (!m) {
      if (this.members.length >= MAX_PLAYERS) { refuse(`La stanza è piena: massimo ${MAX_PLAYERS} giocatori.`); return; }
      if (this.game?.phase === 'end') { refuse('La partita è appena finita: riprova appena ne inizia un’altra.'); return; }
      m = this.addMember({ ...msg.look, token: msg.token });
      if (this.game) { this.seats.push(m.id); addPlayer(this.game, m); } // arrivato tardi: parte dallo START
    }
    const old = this.conns.get(m.id);
    if (old && old !== conn) { old.member = undefined; old.send({ t: 'refused', text: 'Ti sei collegato da un’altra finestra.' }); }
    conn.member = m.id;
    this.conns.set(m.id, conn);
    m.online = true;
    this.sendBoard(conn);
    this.changed();
  }

  uniqueName(raw, but) {
    const base = cleanName(raw) || 'Giocatore';
    let name = base;
    for (let i = 2; this.members.some((m) => m !== but && m.name.toLowerCase() === name.toLowerCase()); i++) name = `${base.slice(0, 11)} ${i}`;
    return name;
  }

  leave(conn) {
    const id = conn.member;
    if (id === undefined || this.conns.get(id) !== conn) return;
    conn.member = undefined;
    this.remove(id);
  }

  /** Toglie un giocatore, in attesa o durante la partita. */
  remove(id) {
    const m = this.member(id);
    if (!m || m === this.members.find((x) => x.local)) return; // il primo giocatore è il banco
    const conn = this.conns.get(id);
    this.conns.delete(id);
    this.members = this.members.filter((x) => x !== m);
    if (this.game) removePlayer(this.game, this.seats.indexOf(id));
    if (conn?.member === id) { conn.member = undefined; conn.send({ t: 'refused', text: 'Chi ha creato la stanza ti ha tolto dalla partita.' }); }
    this.changed();
  }

  /** Aggiunge qualcuno che gioca da questo telefono. */
  addLocal(look) {
    if (this.members.length >= MAX_PLAYERS || this.game) return;
    this.addMember({ ...look, local: true });
    this.changed();
  }

  setLook(id, look) {
    const m = this.member(id);
    if (!m || this.game || !look || typeof look !== 'object') return;
    if (look.name !== undefined) m.name = this.uniqueName(look.name, m);
    if (index(look.pawn, PAWNS) >= 0) m.pawn = look.pawn;
    if (look.color !== undefined) { const c = this.freeColor(look.color, m); if (c === look.color) m.color = c; }
    this.changed();
  }

  /** Cambia posto: l'ordine serve per sinistra, destra e di fronte. */
  shift(id, by) {
    const i = this.members.findIndex((m) => m.id === id);
    const j = i + by;
    if (this.game || i < 0 || j < 0 || j >= this.members.length) return;
    [this.members[i], this.members[j]] = [this.members[j], this.members[i]];
    this.changed();
  }

  setBoard(board) {
    if (this.game) return;
    this.board = board;
    this.boardId = newToken();
    for (const conn of this.conns.values()) this.sendBoard(conn);
    this.on.board(board);
    this.changed();
  }

  start() {
    const ready = this.members.filter((m) => m.online);
    if (this.game || ready.length < MIN_PLAYERS) return;
    this.members = ready;
    this.seats = ready.map((m) => m.id);
    this.game = createGame(ready, this.board);
    this.changed();
  }

  backToLobby() {
    if (!this.game) return;
    this.game = null;
    this.seats = [];
    this.members = this.members.filter((m) => m.online);
    this.changed();
  }

  /** seat: posto che gioca. Il banco può giocare per chiunque, gli altri solo per sé. */
  move(id, move, seq, conn) {
    const g = this.game;
    if (!g || seq !== g.seq) return; // doppio tocco o vista vecchia
    const seat = conn ? this.seats.indexOf(id) : actor(g);
    if (seat < 0) return;
    try {
      applyMove(g, seat, move);
    } catch (e) {
      if (!(e instanceof MoveError)) throw e;
      if (conn) conn.send({ t: 'error', text: e.message }); else this.on.error(e.message);
      return;
    }
    this.changed();
  }

  play(move, seq) { this.move(null, move, seq); }

  look(id, look) { this.setLook(id, look); }

  /** Quello che vedono tutti. Il tabellone viaggia a parte. */
  snapshot() {
    const members = this.members.map(({ id, name, pawn, color, online, local }) => ({ id, name, pawn, color, online, local }));
    const base = { code: this.code, solo: this.solo, boardId: this.boardId, boardName: this.board.name, members };
    if (!this.game) return { ...base, stage: 'lobby' };
    const { cells, dice, ...view } = this.game;
    return { ...base, stage: 'game', seats: this.seats, view };
  }

  sendState(conn) { conn.send({ t: 'state', rev: this.rev, you: conn.member, state: this.snapshot() }); }
  sendBoard(conn) { conn.send({ t: 'board', id: this.boardId, board: packBoard(this.board) }); }

  changed() {
    if (this.closed) return;
    this.rev++;
    const { code, members, game, seats, nextId, solo } = this;
    const small = game && { ...game, cells: undefined };
    store.set('host', { code, members, game: small, seats, nextId, solo, board: packBoard(this.board), at: Date.now() });
    for (const conn of this.conns.values()) this.sendState(conn);
    this.on.state({ ...structuredClone(this.snapshot()), host: true, you: this.members.find((m) => m.local)?.id });
  }

  heartbeat() {
    const now = Date.now();
    // Dopo una sospensione del telefono i "seen" sono vecchi: si riparte da zero.
    if (now - this.since > PING_MS * 2) for (const c of this.conns.values()) c.seen = now;
    this.since = now;
    for (const [id, conn] of [...this.conns]) if (now - conn.seen > DEAD_MS) this.drop(id);
  }

  close() {
    for (const conn of this.conns.values()) conn.send({ t: 'refused', text: 'Chi ha creato la stanza l’ha chiusa.' });
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.slowTimer);
    store.del('host');
    setTimeout(() => this.relay?.close(), 800);
  }
}

export class Guest {
  constructor(on, { code, profile }) {
    Object.assign(this, { on, code, profile, closed: false, joined: false, linked: false, rev: 0, boardId: null });
    const saved = store.get('guest');
    this.token = saved?.code === code && saved.token ? saved.token : newToken();
    store.set('guest', { code, token: this.token, profile, at: Date.now() });
    this.open().catch(() => { this.stop(); on.fatal(NO_ONLINE); });
  }

  async open() {
    this.topic = await topicFor(this.code);
    this.id = newToken();
    this.keys = await makeKeys();
    if (this.closed) return;
    this.since = Date.now();
    this.relay = new Relay(servers(), `${this.topic}/${this.id}`, {
      onMessage: (text) => this.receive(text),
      onStatus: (n) => { this.on.servers(n, this.relay.total); if (n && !this.linked) this.knock(); },
    });
    this.timer = setInterval(() => this.heartbeat(), 2000);
  }

  /** Si presenta al banco. Si ripete finché non arriva lo stato della stanza. */
  knock() { this.relay.publish(this.topic, JSON.stringify({ k: 'knock', f: this.id, pub: this.keys.public })); }

  async receive(text) {
    const msg = parse(text);
    if (this.closed || !msg) return;
    if (msg.k === 'welcome' && typeof msg.pub === 'string') {
      if (msg.pub !== this.hostKey) {
        this.hostKey = msg.pub;
        this.rev = 0;
        this.channel = sharedKey(this.keys, msg.pub).then((key) => new Channel(this.relay, this.id, this.topic, key));
      } else if (this.linked) return;
      const channel = await this.channel.catch(() => null);
      const now = Date.now();
      if (channel && !this.linked && !(now - this.greeted < 1000)) { // i "welcome" arrivano da più server
        this.greeted = now;
        channel.send({ t: 'hello', v: VERSION, token: this.token, look: this.profile });
      }
    } else if (msg.k === 'reset') {
      if (!this.linked && !this.hostKey) return;
      this.linked = false;
      this.hostKey = null;
      this.greeted = 0;
      this.knock();
    } else if (msg.k === 'data' && this.channel) {
      const channel = await this.channel.catch(() => null);
      const m = channel && await channel.open(msg.d);
      if (m && !this.closed) this.handle(m);
    }
  }

  handle(msg) {
    this.seen = Date.now();
    if (msg.t === 'state') {
      if (msg.rev < this.rev) return; // arrivato in ritardo da un server più lento
      this.rev = msg.rev;
      this.linked = this.joined = true;
      this.on.link(true);
      this.last = { ...msg.state, host: false, you: msg.you };
      this.show();
    } else if (msg.t === 'board') {
      this.boardId = msg.id;
      this.on.board(unpackBoard(msg.board));
      this.show();
    } else if (msg.t === 'error') this.on.error(String(msg.text));
    else if (msg.t === 'refused') { this.stop(); this.on.fatal(String(msg.text), msg.update === true); }
  }

  /** Lo stato si mostra solo quando c'è anche il tabellone giusto. */
  show() {
    if (!this.last) return;
    if (this.last.boardId === this.boardId) this.on.state(this.last);
    else if (!(Date.now() - this.asked < 1500)) { this.asked = Date.now(); this.tell({ t: 'board' }); }
  }

  async tell(msg) { (await this.channel?.catch(() => null))?.send(msg); }

  heartbeat() {
    const now = Date.now();
    if (this.linked && now - this.seen > DEAD_MS) { this.linked = false; this.since = now - 6000; }
    if (this.linked) {
      if (this.last?.boardId !== this.boardId) this.show();
      this.beat = !this.beat;
      if (this.beat) this.tell({ t: 'ping', rev: this.rev });
      return;
    }
    this.knock();
    if (this.joined) this.tell({ t: 'ping', rev: this.rev }); // il banco potrebbe ricordarsi di noi
    if (now - this.since > 5000) this.on.link(false, { why: this.relay.count ? 'missing' : 'server', joined: this.joined });
  }

  wake() {
    this.relay?.wake();
    if (this.linked) this.tell({ t: 'ping', rev: this.rev });
  }

  send(msg) { if (this.linked && this.relay.count) this.tell(msg); else this.on.error('Non sei collegato: sto riprovando.'); }
  play(move, seq) { this.send({ t: 'move', move, seq }); }
  look(id, look) {
    this.profile = { ...this.profile, ...look };
    store.set('guest', { code: this.code, token: this.token, profile: this.profile, at: Date.now() });
    this.send({ t: 'look', look });
  }

  stop() {
    this.closed = true;
    clearInterval(this.timer);
    store.del('guest');
    setTimeout(() => this.relay?.close(), 800);
  }

  close() { if (!this.closed) { this.tell({ t: 'bye' }); this.stop(); } }
}
