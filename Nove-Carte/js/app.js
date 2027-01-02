import { Host, Guest, store, cleanCode, cleanName, CODE_LENGTH } from './net.js';
import { h, renderHome, renderLobby, renderTable, renderEnd, renderGuideEnd, renderReading, renderWaiting, closeFaces, openFaces, playVoice, showFace, voicesContent, collectionContent, partyTime, closeParty, resetTable, rulesContent, standingsTable, hideBanner, closeQr, colorHelp } from './ui.js';
import { watchUpdates } from './update.js';
import { voiceOf, voicesOff } from './voice.js';
import { startScan } from './scan.js';
import { stopFx } from './fx.js';
import { rank } from './engine.js';
import { play as sound } from './sound.js';
import { keepBadges, myBadges } from './collection.js';
import { isClip } from './clip.js';
import { record, standings, clearScores } from './scores.js';

const root = document.getElementById('app');
const dialog = document.getElementById('dialog');
const linkBox = document.getElementById('link-status');
const toastBox = document.getElementById('toast');
const RESUME_MS = 6 * 60 * 60 * 1000;

let session = null; // Host o Guest
let state = null;
let installEvent = null;
let wakeLock = null;
let wasMyTurn = false;
let reading = null; // regole aperte prima della partita guidata: { next }
let reactedAt = 0;
let lastCard = false; // l'ultima giocata è ancora in mostra
let endTimer;
const CONNECTING = 'Mi collego ai server…';
let serverText = CONNECTING; // mostrato in attesa: aiuta a capire cosa non va

/* ---------- Avvisi e finestre ---------- */

let toastTimer;
function toast(text) {
  toastBox.textContent = text;
  toastBox.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove('show'), 2600);
}

function openDialog(content, buttons = []) {
  const close = () => dialog.close();
  dialog.replaceChildren(...content, h('div.stack', {},
    buttons.map(([text, cls, fn]) => h('button.btn', { type: 'button', class: cls, onclick: () => { close(); fn?.(); } }, text))));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

const rules = () => openDialog(rulesContent(), [['Ho capito', 'main'], ...(session ? [] : [['Fai la partita guidata', '', () => startGuide(null)]])]);

function showLink(ok, info) {
  if (ok) { linkBox.hidden = true; return; }
  let title = 'Collegamento perso, riprovo…';
  let help = '';
  if (!info) help = 'Controlla la connessione a internet.'; // telefono che fa da banco
  else if (info.why === 'missing') {
    title = info.joined ? 'Il telefono che fa da banco non risponde' : 'Stanza non trovata, riprovo…';
    help = info.joined ? 'La partita riprende quando chi ha creato la stanza riapre l’app.' : 'Controlla il codice. Chi ha creato la stanza deve tenere l’app aperta.';
  } else {
    title = 'Nessun server raggiungibile, riprovo…';
    help = 'Controlla internet, oppure passa da Wi-Fi a rete mobile o viceversa.';
  }
  linkBox.replaceChildren(h('p', {}, title), ...(help ? [h('p', {}, help)] : []));
  linkBox.hidden = false;
}

/* ---------- Stanza ---------- */

const events = {
  state(s) {
    keepBadges(s.stage === 'lobby' ? s.members.find((m) => m.id === s.you)?.total : s.view.total);
    const started = s.stage === 'game' && state?.stage !== 'game';
    if (started) resetTable();
    if (s.stage === 'game' && s.view.phase === 'end') {
      record(s.view);
      // Prima si vede l'ultima carta sul tavolo, poi la premiazione.
      if (state?.stage === 'game' && state.view.phase === 'play') { lastCard = true; endTimer = setTimeout(() => { lastCard = false; draw(); }, Math.max(rank(s.view.log.at(-1)?.cards?.[0] ?? 0) === 10 ? 2100 : 1500, partyTime(s.view))); }
    } else { clearTimeout(endTimer); lastCard = false; }
    state = s;
    draw();
    const mine = s.stage === 'game' && s.view.phase === 'play' && (s.view.turn === s.view.me || s.view.legal.add.length > 0);
    if (mine && !wasMyTurn) { navigator.vibrate?.(60); sound('turn', 520 + (s.view.log.at(-1)?.place === 1 ? partyTime(s.view) : 0)); } // dopo il suono della carta
    wasMyTurn = mine;
    keepAwake();
  },
  link: showLink,
  async react(msg) {
    const room = session;
    if (state?.stage !== 'game' || msg.p === state.view.me) return; // la mia si è già vista e sentita
    const player = state.view.players[msg.p];
    if (!player) return;
    const clip = msg.h && !voicesOff() && session.voices ? await session.voices.get(msg.h) : null;
    if (room !== session || state?.stage !== 'game') return;
    showFace(root, msg, state.view.me, player.name);
    if (isClip(clip)) playVoice(clip); else sound(msg.r);
  },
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
  reading = null;
  closeFaces();
  clearTimeout(endTimer);
  lastCard = false;
  stopFx();
  hideBanner();
  closeParty();
  closeQr();
  serverText = CONNECTING;
  linkBox.hidden = true;
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  history.replaceState(null, '', location.pathname);
  draw();
}

function readName(raw) {
  const name = cleanName(raw);
  if (!name) { toast('Scrivi il tuo nome'); document.getElementById('name')?.focus(); }
  return name;
}

/* ---------- Partita guidata ---------- */

/** next: che cosa fare dopo ({ t: 'create' | 'solo' | 'join', name, code }), oppure null. */
function startGuide(next) {
  store.set('guide', 'yes');
  store.del('guest');
  session = new Host(events, { name: next?.name || store.get('name') || 'Tu', guide: { next } });
}

function go(next) {
  if (next.t === 'join') { act.join(next.name, next.code); return; }
  store.del('guest');
  session = new Host(events, { name: next.name, solo: next.t === 'solo' });
}

/** Prima si leggono le regole, poi parte la partita con il bot. */
function readRules(next) { reading = { next }; draw(); }

/** Alla prima partita chiede se si vuole imparare. Chi ha già giocato o risposto non viene più disturbato. */
function firstTime(next) {
  if (store.get('guide') || store.get('name')) return false;
  const start = (fn) => () => { store.set('name', next.name); fn(next); };
  const skip = start((n) => { store.set('guide', 'no'); go(n); });
  openDialog([h('h2', {}, 'È la tua prima partita?'),
    h('p', {}, 'Prima di iniziare puoi leggere le regole e provarle in una breve partita guidata contro un bot.'),
    next.t === 'join' && h('p', {}, 'Se gli amici stanno per iniziare, saltala: la ritrovi in “Come si gioca”.')].filter(Boolean),
  [['Sì, fammi vedere', 'main', () => readRules(next)], ['No, so già giocare', '', skip]]);
  return true;
}

const act = {
  startGuide() { const { next } = reading; reading = null; store.set('name', next.name); startGuide(next); },
  skipReading() { const { next } = reading; reading = null; store.set('name', next.name); store.set('guide', 'no'); go(next); },
  faces() { openFaces(act.react); },
  react(r) {
    if (state?.stage !== 'game') return;
    if (Date.now() - reactedAt < 3000) { toast('Una reazione alla volta: aspetta un attimo'); return; }
    reactedAt = Date.now();
    const clip = voiceOf(r);
    showFace(root, { p: state.view.me, r }, state.view.me, 'Tu');
    if (clip) playVoice(clip); else sound(r);
    session.sendReaction(r, clip);
  },
  /** La festa per il primo posto è finita o è stata chiusa: se la partita è finita si va al podio. */
  partyOver() { if (lastCard) { clearTimeout(endTimer); lastCard = false; draw(); } },
  badges(total = myBadges(), name = null) { openDialog(collectionContent(total, name), [['Chiudi', 'main']]); },
  voices() {
    const { content, close } = voicesContent();
    openDialog(content, [['Fatto', 'main']]);
    dialog.addEventListener('close', close, { once: true });
  },
  skipGuide() {
    const { next } = session.guide;
    end();
    if (next) go(next);
  },
  guideAgain() {
    const { next } = session.guide;
    end();
    startGuide(next);
  },
  create(rawName) {
    const next = { t: 'create', name: readName(rawName) };
    if (!next.name || firstTime(next)) return;
    store.set('name', next.name);
    go(next);
  },
  solo(rawName) {
    const next = { t: 'solo', name: readName(rawName) };
    if (!next.name || firstTime(next)) return;
    store.set('name', next.name);
    go(next);
  },
  bots(n) { session.setBots(n); },
  decks(n) { session.setDecks(n); },
  join(rawName, rawCode) {
    const name = readName(rawName);
    if (!name) return;
    const code = cleanCode(rawCode);
    if (code.length !== CODE_LENGTH) { toast('Il codice ha 5 lettere'); document.getElementById('code')?.focus(); return; }
    if (firstTime({ t: 'join', name, code })) return;
    store.set('name', name);
    session = new Guest(events, { code, name });
    renderWaiting(root, `Entro nella stanza ${code}…`, serverText, end);
  },
  scan(rawName) {
    const video = h('video', { muted: true, playsinline: true, 'aria-label': 'Immagine della fotocamera' });
    video.muted = true; // iPhone avvia il video da solo soltanto se è muto
    const note = h('p', { role: 'status' }, 'Punta il QR sul telefono di chi ha creato la stanza.');
    openDialog([h('h2', {}, 'Inquadra il QR'), h('div.camera', {}, video, h('span.frame', { 'aria-hidden': 'true' })), note], [['Chiudi', '']]);
    const stop = startScan(video, {
      onCode(code) {
        dialog.close();
        navigator.vibrate?.(40);
        if (cleanName(rawName)) { act.join(rawName, code); return; }
        document.getElementById('code').value = code;
        toast('Codice letto! Scrivi il tuo nome e tocca Entra');
        document.getElementById('name').focus();
      },
      onOther() { note.textContent = 'Questo QR non è di una stanza di Nove carte.'; },
      onError(text) { video.parentElement.hidden = true; note.textContent = text; },
    });
    dialog.addEventListener('close', stop, { once: true });
  },
  play(move) { session?.play(move, state.view.seq); },
  auto(seat) { session.setAuto(seat); },
  start() { session.start(); },
  kick(id) { session.kick(id); },
  again() { session.backToLobby(); },
  rules,
  colors() { openDialog([h('h2', {}, 'I colori sembrano sbagliati?'), ...colorHelp()], [['Ho capito', 'main']]); },
  scores() {
    const rows = standings();
    openDialog([h('h2', {}, 'Classifica generale'), standingsTable(rows)], [['Chiudi', 'main'], ...(rows.length ? [['Azzera', '', act.clearScores]] : [])]);
  },
  clearScores() {
    openDialog([h('h2', {}, 'Azzerare la classifica?'), h('p', {}, 'Si cancellano i risultati salvati su questo telefono. Non si può annullare.')], [['Azzera', 'danger', clearScores], ['Annulla', '']]);
  },
  leave() {
    if (state.solo && (state.stage === 'lobby' || state.view.phase === 'end')) { end(); return; }
    const text = state.solo ? 'La partita contro i bot si interrompe.' : state.host ? 'Se esci la stanza si chiude per tutti.' : state.stage === 'game' && state.view.phase !== 'end' ? 'Il telefono giocherà da solo al tuo posto.' : 'Potrai rientrare con lo stesso codice.';
    openDialog([h('h2', {}, 'Vuoi uscire?'), h('p', {}, text)], [['Esci', 'danger', end], ['Resta', '']]);
  },
  async share() {
    const url = roomUrl();
    const data = { title: 'Nove carte', text: `Giochi a Nove carte? Codice stanza: ${state.code}`, url };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(url); toast('Link copiato'); }
    } catch (e) {
      if (e.name !== 'AbortError') openDialog([h('h2', {}, 'Link della stanza'), h('p', { style: { 'overflow-wrap': 'anywhere' } }, url)], [['Chiudi', 'main']]);
    }
  },
  async install() {
    if (installEvent) {
      installEvent.prompt();
      const { outcome } = await installEvent.userChoice;
      installEvent = null;
      if (outcome === 'accepted') draw();
      return;
    }
    const step = (...items) => h('ol', {}, items.map((t) => h('li', {}, t)));
    openDialog([h('h2', {}, 'Installa Nove carte'),
      h('h3', {}, 'iPhone e iPad'), step('Apri questa pagina in Safari.', 'Tocca Condividi (il quadrato con la freccia in su).', 'Scegli “Aggiungi alla schermata Home”.'),
      h('h3', {}, 'Android'), step('Apri questa pagina in Chrome.', 'Tocca i tre puntini in alto.', 'Scegli “Installa app” o “Aggiungi a schermata Home”.')],
    [['Ho capito', 'main']]);
  },
};

const roomUrl = () => `${location.origin}${location.pathname}#${state.code}`;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const hashCode = () => { const c = cleanCode(location.hash); return c.length === CODE_LENGTH ? c : ''; };

/* ---------- Aggiornamento ---------- */

let updateReady = false;
const updateBox = document.getElementById('update');
const reload = () => location.reload(); // la stanza riprende da sola
updateBox.append(h('p', {}, 'È pronta una versione nuova'), h('button.btn.main', { type: 'button', onclick: reload }, 'Aggiorna'));

/** L'avviso compare solo se c'è davvero una versione nuova, e mai durante una partita. */
function showUpdate() {
  const playing = state?.stage === 'game' && (state.view.phase !== 'end' || lastCard);
  updateBox.hidden = !updateReady || playing;
  document.body.classList.toggle('has-update', !updateBox.hidden);
}

function draw() {
  showUpdate();
  if (state?.stage !== 'game' || state.view.phase === 'end') closeFaces();
  if (!session && reading) renderReading(root, { start: act.startGuide, skip: act.skipReading });
  else if (!session) renderHome(root, { name: store.get('name') || '', code: hashCode(), install: !installed(), act });
  else if (!state) return;
  else if (state.stage === 'lobby') { stopFx(); renderLobby(root, state, { url: roomUrl(), serverText, act }); }
  else if (state.guide && state.view.phase === 'end' && !lastCard) { hideBanner(); renderGuideEnd(root, state, { next: session.guide.next, act }); }
  else if (state.view.phase === 'end' && !lastCard) { hideBanner(); renderEnd(root, state, { rows: standings(), act }); }
  else renderTable(root, state, act);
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
  session?.wake();
  keepAwake();
});
window.addEventListener('online', () => session?.wake());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', () => { installEvent = null; if (!session) draw(); });
window.addEventListener('hashchange', () => { if (!session) draw(); });

watchUpdates(() => { updateReady = true; showUpdate(); });

/* ---------- Avvio: riprende la stanza se l'app era stata chiusa o ricaricata ---------- */

const recent = (s) => s && Date.now() - s.at < RESUME_MS && (!hashCode() || hashCode() === s.code);
const savedHost = store.get('host');
const savedGuest = store.get('guest');
if (recent(savedHost) || (savedHost?.guide && Date.now() - savedHost.at < RESUME_MS)) session = new Host(events, { saved: savedHost });
else if (recent(savedGuest)) act.join(savedGuest.name, savedGuest.code);
else draw();
