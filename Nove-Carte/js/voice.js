// Reazioni con la propria voce: elenco, registrazioni salvate su questo telefono e microfono.
import { store } from './net.js';
import { decodeFile } from './sound.js';
import { encode, isClip, MAX_MS, tidy } from './clip.js';

export const REACTIONS = [
  { id: 'ride', face: '😂', name: 'Ahah' },
  { id: 'nooo', face: '😱', name: 'Nooo' },
  { id: 'evviva', face: '🎉', name: 'Evviva' },
  { id: 'sbrigati', face: '⏰', name: 'Sbrigati' },
  { id: 'fortuna', face: '🍀', name: 'Che fortuna' },
  { id: 'beffa', face: '😜', name: 'Beffa' },
];
/* ---------- Le mie registrazioni ---------- */

const mine = () => store.get('voices') || {};
export const voiceOf = (id) => { const c = mine()[id]; return isClip(c) ? c : null; };
/** Restituisce false se la memoria del telefono è piena. */
export function saveVoice(id, clip) {
  store.set('voices', { ...mine(), [id]: clip });
  return voiceOf(id) === clip;
}
export function dropVoice(id) { const all = mine(); delete all[id]; store.set('voices', all); }

export const voicesOff = () => store.get('voicesOff') === true;
export const muteVoices = (off) => store.set('voicesOff', off);

/* ---------- Microfono ---------- */

export function micError(e) {
  if (e?.name === 'NotAllowedError') return 'Il microfono è bloccato. Permetti l’accesso nelle impostazioni del browser e riprova.';
  if (e?.name === 'NotFoundError') return 'Non trovo un microfono su questo telefono.';
  if (e?.name === 'NotReadableError') return 'Il microfono è usato da un’altra app. Chiudila e riprova.';
  if (e?.name === 'Silence') return 'Non ho sentito niente. Riprova più vicino al microfono.';
  return 'Non riesco a registrare con questo browser. Prova con Chrome o Safari aggiornati.';
}

/** Registra fino a 3 secondi. Restituisce { stop, cancel, done }: done dà la registrazione, oppure null se annullata. */
export function record(onStart) {
  let stream, recorder, timer;
  let cancelled = false, early = false;
  const release = () => { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  const stop = () => { early = true; if (recorder?.state === 'recording') recorder.stop(); };
  const done = (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('unsupported');
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelled || early) return null;
      recorder = new MediaRecorder(stream);
      const parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      const ended = new Promise((ok, fail) => { recorder.onstop = ok; recorder.onerror = (e) => fail(e.error || new Error('recorder')); });
      recorder.start();
      onStart?.();
      timer = setTimeout(stop, MAX_MS);
      await ended;
      release(); // il microfono si spegne subito
      if (cancelled) return null;
      const audio = await decodeFile(await new Blob(parts, { type: recorder.mimeType }).arrayBuffer());
      const samples = tidy(audio.getChannelData(0), audio.sampleRate);
      if (!samples) throw Object.assign(new Error('silence'), { name: 'Silence' });
      return encode(samples);
    } finally { release(); }
  })();
  return { stop, done, cancel() { cancelled = true; stop(); release(); } };
}
