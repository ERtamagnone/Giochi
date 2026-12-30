import { Host, Guest } from './net.js';
import { store, cleanCode, cleanName, CODE_LENGTH } from './store.js';
import { h, openDialog, closeDialog, dialog, toast, iconButton } from './dom.js';
import { renderHome, renderWaiting, renderLobby, renderGame, renderEnd, lookEditor, dockText, rulesContent, setPhoto, sipsText, placeName } from './ui.js';
import { boards, isBoardLink, boardFromLink } from './boards.js';
import { enter as enterAdmin, renderAdmin, offerBoard } from './admin.js';
import { CLASSIC } from './board.js';
import { actor } from './engine.js';
import { hex, PAWNS, COLORS } from './looks.js';
import { createStage } from './scene.js';
import { woodCanvas, paperCanvas } from './textures.js';
import { startScan } from './scan.js';
import { watchUpdates } from './update.js';
import { play as sound, isOn, toggle as toggleSound } from './sound.js';

const root = document.getElementById('app');
// Legno e pergamena dei pannelli: gli stessi della scena.
for (const [name, canvas] of [['--wood', woodCanvas(256, 2, '#2a160a', '#6b4020', 29)], ['--paper', paperCanvas(256, '#d9b87c', '#f6e8c4', 83)]]) document.documentElement.style.setProperty(name, `url(${canvas.toDataURL('image/jpeg', 0.85)})`);
const linkBox = document.getElementById('link-status');
const bannerBox = document.getElementById('banner');
const timerBox = document.getElementById('timer');
const RESUME_MS = 12 * 60 * 60 * 1000;
const CONNECTING = 'Mi collego ai server…';

let session = null;  // Host o Guest
let state = null;    // stato mostrato
let cells = CLASSIC;
let admin = false;
let installEvent = null;
let wakeLock = null;
let serverText = CONNECTING;

/* ---------- Scena 3D ---------- */

let stage;
let noGl = false;
try { stage = createStage(document.getElementById('stage')); } catch (e) {
  console.warn(e);
  noGl = true;
  // Senza grafica 3D si gioca lo stesso, con le sole schermate.
  const nothing = { wait: (ms) => new Promise((r) => setTimeout(r, ms)), pawnImage: () => '' };
  stage = new Proxy(nothing, { get: (o, k) => o[k] ?? (() => undefined), set: () => true });
  document.body.classList.add('flat');
}
setPhoto((kind, color) => { try { return stage.pawnImage(kind, color); } catch { return ''; } });
stage.onDie = () => { root.querySelector('.dock .btn.main')?.click(); };

let top = false;
/** Lascia libero dai pannelli il centro della scena. */
const panels = new ResizeObserver(measure);
function measure() {
  const box = (s) => root.querySelector(s)?.getBoundingClientRect();
  if (root.className === 'game') stage.setInsets(box('.hud')?.bottom || 0, innerHeight - (box('.dock')?.top ?? innerHeight));
  else if (root.className === 'home') stage.setInsets(box('header')?.bottom || 0, innerHeight - (box('nav')?.top ?? innerHeight));
  else if (root.className === 'end') stage.setInsets(box('header')?.bottom || 0, innerHeight - (box('.sheet')?.top ?? innerHeight));
}
function watchPanels() { panels.disconnect(); for (const el of root.children) panels.observe(el); measure(); }

/* ---------- Avvisi ---------- */

let bannerTimer;
function banner(title, text, color, ms = 1900) {
  bannerBox.style.setProperty('--c', color);
  bannerBox.replaceChildren(h('strong', {}, title), ...(text ? [h('span', {}, text)] : []));
  bannerBox.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => bannerBox.classList.remove('show'), ms);
}

let clock;
function startTimer(seconds) {
  const end = Date.now() + seconds * 1000;
  clearInterval(clock);
  timerBox.hidden = false;
  const text = h('span');
  timerBox.replaceChildren(text, iconButton('close', 'Chiudi il timer', stopTimer));
  const show = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    text.textContent = left ? `Pausa ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Pausa finita!';
    if (!left) { clearInterval(clock); sound('alarm'); navigator.vibrate?.([120, 80, 120]); setTimeout(stopTimer, 4000); }
  };
  show();
  clock = setInterval(show, 500);
}
function stopTimer() { clearInterval(clock); timerBox.hidden = true; }

function showLink(ok, info) {
  if (ok) { linkBox.hidden = true; return; }
  let title = 'Collegamento perso, riprovo…';
  let help = 'Controlla la connessione a internet.'; // telefono che fa da banco
  if (info?.why === 'missing') {
    title = info.joined ? 'Il telefono che fa da banco non risponde' : 'Stanza non trovata, riprovo…';
    help = info.joined ? 'La partita riprende quando chi ha creato la stanza riapre l’app.' : 'Controlla il codice. Chi ha creato la stanza deve tenere l’app aperta.';
  } else if (info) {
    title = 'Nessun server raggiungibile, riprovo…';
    help = 'Controlla internet, oppure passa da Wi-Fi a rete mobile o viceversa.';
  }
  linkBox.replaceChildren(h('p', {}, title), h('p', {}, help));
  linkBox.hidden = false;
}

/* ---------- Animazioni: gli eventi si guardano in ordine, poi si mostra lo stato ---------- */

let seen = -1;        // ultimo evento già mostrato (-1: partita non ancora vista)
let pause = 0;        // ultimo timer già avviato
let waiting = null;   // stato più recente, ancora da mostrare
let running = false;
let shown = null;     // giocatori come appaiono adesso, per i pannelli
let lastActor = '';

const isMine = (s, seat) => { const m = s.members.find((x) => x.id === s.seats[seat]); return !!m && (m.id === s.you || (s.host && m.local)); };

function resetGame() { seen = -1; pause = 0; waiting = null; shown = null; lastActor = ''; playingFor = -1; top = false; stopTimer(); bannerBox.classList.remove('show'); }

async function show(s) {
  const { view } = s;
  const color = (p) => hex(view.players[p].color);
  const name = (p) => view.players[p].name;
  for (const e of view.log) {
    if (e.i <= seen) continue;
    if (state !== s && state?.stage !== 'game') return;
    seen = e.i;
    if (e.k === 'roll') { dockText(root, `${name(e.p)} tira il dado…`, color(e.p)); stage.follow(e.p); await stage.rollDie(e.n); dockText(root, `${name(e.p)} ha fatto ${e.n}`, color(e.p)); }
    else if (e.k === 'walk') { stage.setDie(false, false); await stage.walk(e.p, e.from, e.path); place(e.p, e.path.at(-1)); if (e.bounce) toast(`${name(e.p)} rimbalza: serve il numero esatto`); }
    else if (e.k === 'fly') { dockText(root, `${name(e.p)} va ${e.to === 0 ? 'su START' : 'alla ' + placeName(e.to)}`, color(e.p)); await stage.fly(e.p, e.to); place(e.p, e.to); }
    else if (e.k === 'rolls') { sound('dice'); await stage.wait(350); }
    else if (e.k === 'rest') { if (e.cell && s.view.phase !== 'end') { toast(`${name(e.p)}: casella di riposo`); await stage.wait(500); } }
    else if (e.k === 'skip') { toast(`${name(e.p)} salta il turno`); await stage.wait(900); }
    else if (e.k === 'out') toast(`${name(e.p)} è uscito dalla partita`);
    else if (e.k === 'drink') {
      const me = e.d.find(([p]) => !s.solo && s.members.find((m) => m.id === s.seats[p])?.id === s.you);
      banner(me ? 'Bevi!' : 'Cin cin!', me ? sipsText(me[1]) : e.d.map(([p, n]) => `${name(p)} ${n}`).join(', '), color(me ? me[0] : e.d[0][0]));
      if (me) navigator.vibrate?.([60, 40, 60]);
      for (const [p, n] of e.d) {
        const before = shown?.[p]?.sips ?? 0;
        if (shown?.[p]) shown[p].sips += n;
        if (Math.floor((before + n) / 15) > Math.floor(before / 15)) setTimeout(() => toast(`${name(p)}, è ora di un bicchiere d’acqua`, 3800), 2000);
      }
      await stage.drink(e.d);
    } else if (e.k === 'win') { dockText(root, `${name(e.p)} è un drago!`, color(e.p)); stage.setDie(false, false); stage.setActive(-1); banner('Sei un drago!', name(e.p), color(e.p), 3400); await stage.win(e.p); }
  }
}
const place = (p, pos) => { if (shown?.[p]) shown[p].pos = pos; };

async function run() {
  if (running) return;
  running = true;
  try {
    while (waiting) {
      const s = waiting;
      waiting = null;
      state = s;
      const { view } = s;
      const first = view.log[0]?.i ?? view.n + 1;
      const news = view.log.filter((e) => e.i > seen).length;
      const fresh = seen < 0 || seen < first - 1 || news > 16; // appena arrivati, o rimasti indietro: niente animazioni
      if (fresh) { seen = view.n; stage.setPlayers(view.players); stage.follow(Math.max(0, actor(view))); }
      else if (shown && shown.length < view.players.length) stage.setPlayers(view.players.map((p, i) => ({ ...p, pos: shown[i]?.pos ?? 0 })));
      if (!fresh && news) {
        shown ||= view.players.map((p) => ({ ...p }));
        await show(s);
        if (session === null || state !== s) continue;
        if (view.players.some((p, i) => p.out && !shown[i]?.out)) stage.setPlayers(view.players);
      }
      shown = view.players.map((p) => ({ ...p }));
      if (view.pause && view.pause.n > pause) { if (!fresh) startTimer(view.pause.s); pause = view.pause.n; }
      if (!waiting) draw();
    }
  } finally { running = false; }
}

/* ---------- Stanza ---------- */

const events = {
  board(b) { cells = b.cells; stage.setBoard(cells); },
  state(s) {
    if (s.stage === 'game') {
      if (state?.stage !== 'game') { resetGame(); closeDialog(); stage.setMode('game'); state = s; setTimeout(() => stage.closeStudio(), 4000); }
      waiting = s;
      run();
    } else {
      if (state?.stage === 'game') resetGame();
      state = s;
      draw();
    }
    keepAwake();
  },
  link: showLink,
  servers(n, total) {
    serverText = `Server collegati: ${n} su ${total}`;
    const el = document.getElementById('servers');
    if (el) el.textContent = serverText;
  },
  error: toast,
  fatal(text, old) {
    const { code } = session || {};
    end();
    if (old && code) history.replaceState(null, '', `#${code}`); // dopo l'aggiornamento il codice è già scritto
    openDialog([h('h2', {}, old ? 'Aggiorna l’app' : 'Sei fuori dalla stanza'), h('p', {}, text)], old ? [['Aggiorna', 'main', reload], ['Chiudi', '']] : [['Va bene', 'main']]);
  },
};

function end() {
  session?.close?.();
  session = null;
  state = null;
  resetGame();
  serverText = CONNECTING;
  linkBox.hidden = true;
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  history.replaceState(null, '', location.pathname);
  draw();
}

/** Finestra con nome, pedina e colore. */
function askLook(title, look, taken, ok, done) {
  openDialog([h('h2', {}, title), ...lookEditor(look, { taken })], [[ok, 'main', () => {
    look.name = cleanName(look.name);
    if (!look.name) { toast('Scrivi il nome'); document.getElementById('name').focus(); return false; }
    done(look);
  }], ['Annulla', '']], 'tall');
}
const firstFree = (used, list) => Math.max(0, list.findIndex((_, i) => !used.includes(i)));
const any = (list) => Math.floor(Math.random() * list.length);
const profile = () => ({ name: '', pawn: any(PAWNS), color: any(COLORS), ...store.get('look') });

let playingFor = -1; // il banco gioca al posto di un altro, solo per questa mossa

const act = {
  solo() { askLook('Primo giocatore', profile(), [], 'Avanti', (look) => { store.set('look', look); host({ profile: look, solo: true }); }); },
  create() { askLook('Chi sei?', profile(), [], 'Crea la stanza', (look) => { store.set('look', look); host({ profile: look }); }); },
  join(raw) {
    const code = cleanCode(raw);
    if (code.length === CODE_LENGTH) {
      askLook('Chi sei?', profile(), [], `Entra in ${code}`, (look) => { store.set('look', look); join(code, look); });
      return;
    }
    const input = h('input.code-input', { id: 'code', type: 'text', maxlength: CODE_LENGTH, autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'Codice della stanza', placeholder: 'ABCDE' });
    const go = () => { const c = cleanCode(input.value); if (c.length !== CODE_LENGTH) { toast('Il codice ha 5 lettere'); input.focus(); return false; } act.join(c); return true; };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    openDialog([h('h2', {}, 'Entra in una stanza'), h('p', {}, 'Scrivi il codice di 5 lettere, oppure inquadra il QR sul telefono di chi l’ha creata.'), input], [['Avanti', 'main', go], ['Inquadra il QR', '', act.scan], ['Chiudi', '']]);
  },
  scan() {
    const video = h('video', { muted: true, playsinline: true, 'aria-label': 'Immagine della fotocamera' });
    video.muted = true; // iPhone avvia il video da solo soltanto se è muto
    const note = h('p', { role: 'status' }, 'Punta il QR sul telefono di chi ha creato la stanza.');
    let stop = () => {};
    openDialog([h('h2', {}, 'Inquadra il QR'), h('div.camera', {}, video), note], [['Chiudi', '', () => stop()]]);
    stop = startScan(video, {
      onCode(code) { navigator.vibrate?.(40); act.join(code); },
      onOther() { note.textContent = 'Questo QR non è di una stanza di Drago.'; },
      onError(text) { video.parentElement.hidden = true; note.textContent = text; },
    });
    dialog.addEventListener('close', () => stop(), { once: true });
  },

  /* preparazione */
  edit(m) {
    askLook(m.id === state.you && !state.solo ? 'Chi sei?' : `Cambia ${m.name}`, { name: m.name, pawn: m.pawn, color: m.color }, state.members.filter((x) => x.id !== m.id).map((x) => x.color), 'Salva', (look) => {
      if (m.id === state.you) store.set('look', look);
      session.look(m.id, look);
    });
  },
  add() {
    const taken = state.members.map((m) => m.color);
    askLook('Nuovo giocatore', { name: '', pawn: firstFree(state.members.map((m) => m.pawn), PAWNS), color: firstFree(taken, COLORS) }, taken, 'Aggiungi', (look) => session.addLocal(look));
  },
  shift(id, by) { session.shift(id, by); },
  remove(m) { openDialog([h('h2', {}, `Togliere ${m.name}?`), state.stage === 'game' && h('p', {}, 'La sua pedina esce dal tabellone.')].filter(Boolean), [['Togli', 'danger', () => session?.remove(m.id)], ['Annulla', '']]); },
  board(id) { boards.current = id; session.setBoard(boards.get(id)); },
  start() { session.start(); },

  /* partita */
  play(move) {
    if (running || !state?.view) return;
    root.querySelectorAll('.dock button').forEach((b) => { b.disabled = true; });
    session.play(move, state.view.seq);
    // Se la mossa si perde per strada, i pulsanti tornano.
    const { seq } = state.view;
    setTimeout(() => { if (!running && state?.view?.seq === seq && state.view.phase !== 'end') draw(); }, 2500);
  },
  playFor() { playingFor = state.view.seq; draw(); },
  get playingFor() { return playingFor; },
  look(i) { top = false; stage.setMode('game'); stage.follow(i); renderGame(root, state, cells, { act, top }); },
  top() { top = !top; stage.setMode(top ? 'top' : 'game'); renderGame(root, state, cells, { act, top }); },
  menu() {
    const g = state.view;
    const others = state.host ? state.members.filter((m) => m !== state.members.find((x) => x.local)) : [];
    openDialog([h('h2', {}, 'Menu'), !state.solo && h('p', {}, 'Codice stanza: ', h('strong', {}, state.code), '. Chi arriva tardi può ancora entrare.'),
      others.length > 0 && g.phase !== 'end' && h('ul.people', {}, others.map((m) => h('li', { style: { '--c': hex(m.color) } }, h('div.who', {}, h('strong', {}, m.name), h('span', {}, m.online ? '' : 'scollegato')), iconButton('close', `Togli ${m.name}`, () => act.remove(m))))),
    ].filter(Boolean), [['Riprendi', 'main'], !state.solo && ['Invita', '', () => { act.share(); }], ['Come si gioca', '', act.rules], [isOn() ? 'Spegni i suoni' : 'Accendi i suoni', '', () => { toggleSound(); }], ['Esci', 'danger', () => act.leave()]]);
  },
  again() { session.backToLobby(); },
  leave() {
    const text = state.solo ? (state.stage === 'game' ? 'La partita si interrompe.' : 'Si torna alla schermata iniziale.') : state.host ? 'Se esci la stanza si chiude per tutti.' : state.stage === 'game' ? 'La tua pedina esce dal tabellone.' : 'Potrai rientrare con lo stesso codice.';
    if (state.solo && state.stage === 'game' && state.view.phase === 'end') { end(); return; }
    openDialog([h('h2', {}, 'Vuoi uscire?'), h('p', {}, text)], [['Esci', 'danger', end], ['Resta', '']]);
  },
  async share() {
    const url = roomUrl();
    try {
      if (navigator.share) await navigator.share({ title: 'Drago', text: `Giochi a Drago? Codice stanza: ${state.code}`, url });
      else { await navigator.clipboard.writeText(url); toast('Link copiato'); }
    } catch (e) {
      if (e.name !== 'AbortError') openDialog([h('h2', {}, 'Link della stanza'), h('p.url', {}, url)], [['Chiudi', 'main']]);
    }
  },

  /* altro */
  rules() { openDialog(rulesContent(), [['Ho capito', 'main']]); },
  sound() { toggleSound(); draw(); },
  admin() { enterAdmin(() => { admin = true; draw(); }); },
  async install() {
    if (installEvent) {
      installEvent.prompt();
      await installEvent.userChoice;
      installEvent = null;
      draw();
      return;
    }
    const step = (...items) => h('ol', {}, items.map((t) => h('li', {}, t)));
    openDialog([h('h2', {}, 'Installa Drago'),
      h('h3', {}, 'iPhone e iPad'), step('Apri questa pagina in Safari.', 'Tocca Condividi (il quadrato con la freccia in su).', 'Scegli “Aggiungi alla schermata Home”.'),
      h('h3', {}, 'Android'), step('Apri questa pagina in Chrome.', 'Tocca i tre puntini in alto.', 'Scegli “Installa app” o “Aggiungi a schermata Home”.')],
    [['Ho capito', 'main']]);
  },
};

function host(options) {
  store.del('guest');
  history.replaceState(null, '', location.pathname);
  session = new Host(events, { board: boards.get(boards.current), ...options });
}
function join(code, look) {
  session = new Guest(events, { code, profile: look });
  draw();
}

const roomUrl = () => `${location.origin}${location.pathname}#${state.code}`;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const hashCode = () => (new RegExp(`^#[a-z]{${CODE_LENGTH}}$`, 'i').test(location.hash) ? cleanCode(location.hash) : '');

/* ---------- Aggiornamento ---------- */

let updateReady = false;
const updateBox = document.getElementById('update');
const reload = () => location.reload(); // la stanza riprende da sola
updateBox.append(h('p', {}, 'È pronta una versione nuova'), h('button.btn.main.small', { type: 'button', onclick: reload }, 'Aggiorna'));
/** Mai durante una partita. */
function showUpdate() { updateBox.hidden = !updateReady || (state?.stage === 'game' && state.view.phase !== 'end'); }

/* ---------- Disegno ---------- */

function draw() {
  showUpdate();
  const before = root.className;
  if (!session) {
    stage.setDie(false, false);
    stage.setActive(-1);
    stage.setPlayers([]);
    stage.setMode('home');
    if (admin) renderAdmin(root, () => { admin = false; cells = CLASSIC; draw(); });
    else renderHome(root, { code: hashCode(), install: !installed(), sound: isOn(), act });
  } else if (!state) renderWaiting(root, `Entro nella stanza ${session.code || ''}…`, serverText, end);
  else if (state.stage === 'lobby') {
    stage.setDie(false, false);
    stage.setActive(-1);
    stage.setPlayers([]);
    stage.setMode('home');
    renderLobby(root, state, { url: roomUrl(), serverText, boards: { list: boards.list(), current: boards.current }, act });
  } else if (state.view.phase === 'end') {
    stage.setMode('end');
    stage.setDie(false, false);
    stage.setActive(-1);
    renderEnd(root, state, act);
  } else if (!running || !waiting) {
    const who = actor(state.view);
    renderGame(root, state, cells, { act, top });
    const task = state.view.task;
    const button = root.querySelector('.dock .btn.main');
    stage.setActive(who);
    stage.setDie(state.view.phase === 'roll' || (task?.step === 'dice' && cells[task.cell].d === 'one'), !!button && !button.disabled);
    stage.setMode(top ? 'top' : 'game');
    const key = `${who}:${state.view.phase}`;
    if (key !== lastActor) {
      lastActor = key;
      stage.follow(who);
      if (!state.solo && isMine(state, who) && state.view.phase === 'roll') { sound('turn'); navigator.vibrate?.(60); }
    }
  }
  if (before !== root.className || root.className !== 'game') watchPanels();
}

/* ---------- Telefono ---------- */

async function keepAwake() {
  if (state?.stage !== 'game' || document.hidden || wakeLock || !navigator.wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch { wakeLock = null; }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (dialog.querySelector('video')) dialog.close(); return; } // spegne la fotocamera
  session?.wake?.();
  keepAwake();
});
window.addEventListener('online', () => session?.wake?.());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', () => { installEvent = null; if (!session && !admin) draw(); });

async function readLink() {
  if (isBoardLink(location.hash)) {
    const { hash } = location;
    history.replaceState(null, '', location.pathname);
    try { offerBoard(await boardFromLink(hash)); } catch { toast('Il link del tabellone è incompleto o rovinato'); }
  } else if (!session && !admin) draw();
}
window.addEventListener('hashchange', readLink);

watchUpdates(() => { updateReady = true; showUpdate(); });

/* ---------- Avvio: riprende la stanza se l'app era stata chiusa o ricaricata ---------- */

async function begin() {
  const recent = (s) => s && Date.now() - s.at < RESUME_MS && (!hashCode() || hashCode() === s.code);
  const [savedHost, savedGuest] = [store.get('host'), store.get('guest')];
  if (recent(savedHost)) session = new Host(events, { saved: savedHost });
  else if (recent(savedGuest)) join(savedGuest.code, savedGuest.profile);
  else draw();
  // I caratteri servono prima di scrivere le caselle.
  await Promise.race([Promise.all([document.fonts.load('700 40px Grenze'), document.fonts.load('700 30px Alegreya')]), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
  stage.setBoard(cells);
  document.body.classList.add('ready');
  if (!store.get('adult')) {
    openDialog([h('h2', {}, 'Hai almeno 18 anni?'), h('p', {}, 'Drago è un gioco alcolico per adulti. Bevi con calma, bevi anche acqua, e non guidare dopo aver bevuto. Si gioca benissimo anche con bibite analcoliche.')],
      [['Sì, sono maggiorenne', 'main', () => { store.set('adult', true); readLink(); }], ['No', '', () => {
        openDialog([h('h2', {}, 'Allora solo bibite'), h('p', {}, 'L’alcol è vietato ai minori di 18 anni. Chiudi questa pagina: torna quando sarai maggiorenne.')], [['Indietro', '', () => { location.reload(); }]]);
      }]], 'gate');
  } else if (isBoardLink(location.hash)) readLink();
  if (noGl) toast('Questo telefono non mostra la grafica 3D: si gioca senza', 5000);
}
dialog.addEventListener('cancel', (e) => { if (!store.get('adult')) e.preventDefault(); });
begin();
