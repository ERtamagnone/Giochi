// Premi scherzosi di fine partita. Diventano badge: quelli della stanza si annullano uscendo, la raccolta resta sul telefono.

/** key: contatore del motore, oppure funzione del giocatore. min: quanto serve per meritarlo. rare: quanto è raro, per dare spazio anche ai premi difficili. how: spiegazione nelle regole. */
export const AWARDS = {
  magnet: { key: 'taken', min: 12, rare: 0.25, title: 'Calamita', how: 'raccogli più carte di tutti', why: (n) => `${n} carte raccolte dal tavolo` },
  king: { key: 'tens', min: 2, rare: 0.66, title: 'Re dei 10', how: 'giochi più 10 di tutti', why: (n) => `${n} dieci giocati` },
  time: { key: 'twos', min: 2, rare: 0.32, title: 'Macchina del tempo', how: 'giochi più 2 di tutti', why: (n) => `${n} due giocati` },
  brave: { key: 'risks', min: 2, rare: 40, title: 'Cuor di leone', how: 'rischi dal mazzo e ti va bene', why: (n) => `${n} rischi andati bene` },
  unlucky: { key: 'fails', min: 2, rare: 0.86, title: 'Che sfortuna', how: 'giri carte che non vanno bene', why: (n) => `${n} carte girate andate male` },
  quick: { key: 'adds', min: 2, rare: 1.1, title: 'Mano veloce', how: 'aggiungi al volo le carte uguali pescate', why: (n) => `${n} carte uguali aggiunte al volo` },
  torch: { key: 'burned', min: 7, rare: 0.41, title: 'Piromane', how: 'bruci tante carte con un solo 10', why: (n) => `${n} carte bruciate con un 10` },
  triple: { key: 'set', min: 3, rare: 0.74, title: 'Tris', how: 'giochi almeno 3 carte uguali insieme', why: (n) => `${n} carte uguali in un colpo` },
  ace: { key: 'aces', min: 3, rare: 0.4, title: 'Asso pigliatutto', how: 'giochi più assi di tutti', why: (n) => `${n} assi giocati` },
  hawk: { key: 'blinds', min: 2, rare: 0.72, title: 'Occhio di falco', how: 'le tue carte coperte vanno bene alla cieca', why: (n) => `${n} carte coperte azzeccate` },
  clean: { key: (p) => (p.place && !p.stats.taken ? 1 : 0), min: 1, rare: 1.2, title: 'Mani pulite', how: 'arrivi sul podio senza mai raccogliere', why: () => 'sul podio senza mai raccogliere' },
  comeback: { key: (p) => (p.place === 1 ? p.stats.peak : 0), min: 9, rare: 0.74, title: 'Rimonta', how: 'vinci dopo aver avuto tante carte in mano', why: (n) => `ha vinto dopo averne avute ${n} in mano` },
  copy: { key: 'copies', min: 3, rare: 0.4, title: 'Fotocopia', how: 'rispondi con lo stesso valore del tavolo', why: (n) => `${n} volte lo stesso valore del tavolo` },
  sprint: { key: 'sprint', min: 1, rare: 0.85, title: 'Scattista', how: 'finisci le carte in mano prima di tutti', why: () => 'mano finita prima di tutti' },
  combo: { key: 'combo', min: 1, rare: 1.7, title: 'Uno-due', how: 'giochi un 10 subito dopo un tuo 2', why: (n) => `${n === 1 ? 'un 10' : `${n} volte un 10`} subito dopo un 2` },
  plain: { key: (p) => (p.place && p.place < 4 && !p.stats.tens && !p.stats.twos ? 1 : 0), min: 1, rare: 40, title: 'Senza trucchi', how: 'arrivi sul podio senza giocare né 2 né 10', why: () => 'sul podio senza né 2 né 10' },
  heap: { key: 'heap', min: 9, rare: 0.44, title: 'Valanga', how: 'raccogli il mucchio più grosso in una volta sola', why: (n) => `${n} carte raccolte in un colpo` },
  finale: { key: 'finale', min: 1, rare: 1.7, title: 'Fuochi d’artificio', how: 'finisci le tue carte con un 10', why: () => 'ha chiuso con un 10' },
  streak: { key: 'streak', min: 12, rare: 0.64, title: 'Inarrestabile', how: 'fai tante giocate di fila senza raccogliere', why: (n) => `${n} giocate di fila senza raccogliere` },
  treasure: { key: 'treasure', min: 1, rare: 0.84, title: 'Tesoro nascosto', how: 'giri una coperta ed è un 2 o un 10', why: (n) => `${n === 1 ? 'un 2 o un 10' : `${n} fra 2 e 10`} tra le coperte` },
  court: { key: 'court', min: 6, rare: 0.38, title: 'Nobiltà', how: 'giochi più J, Q e K di tutti', why: (n) => `${n} figure giocate` },
  small: { key: 'small', min: 5, rare: 0.33, title: 'Formichina', how: 'giochi più 3, 4 e 5 di tutti', why: (n) => `${n} carte piccole giocate` },
  revenge: { key: 'revenge', min: 1, rare: 0.84, title: 'Vendetta', how: 'hai raccolto e con la giocata dopo fai raccogliere il prossimo', why: (n) => (n === 1 ? 'una vendetta riuscita' : `${n} vendette riuscite`) },
  needle: { key: 'needle', min: 1, rare: 0.57, title: 'Ago nel pagliaio', how: 'con almeno 6 carte in mano giochi l’unica che va bene', why: (n) => `${n === 1 ? 'una volta' : `${n} volte`} l’unica carta buona tra tante` },
  double: { key: 'double', min: 1, rare: 0.3, title: 'Doppia batosta', how: 'raccogli in due tuoi turni di fila', why: (n) => `${n === 1 ? 'una volta' : `${n} volte`} due raccolte di fila` },
  nearly: { key: (p) => (cardsLeft(p) ? Math.max(0, 4 - cardsLeft(p)) : 0), min: 1, rare: 40, title: 'Beffa finale', how: 'la partita finisce e ti restano al massimo 3 carte', why: (n) => (n === 3 ? 'mancava una carta sola' : `mancavano solo ${4 - n} carte`) },
  dither: { key: 'swaps', min: 5, rare: 0.5, title: 'Indeciso', how: 'cambi tante volte le carte prima di iniziare', why: (n) => `${n} cambi prima di iniziare` },
  spite: { key: 'spite', min: 3, rare: 0.45, title: 'Dispettoso', how: 'dopo di te il prossimo deve raccogliere', why: (n) => `${n} volte ha fatto raccogliere il prossimo` },
};

const cardsLeft = (p) => [p.hand, p.up, p.down].flat().filter((c) => c !== null && c !== undefined).length;

/** Livelli di ogni badge: times è quante volte va preso. */
export const LEVELS = [
  { times: 1, title: 'Pivello' },
  { times: 2, title: 'Cliente fisso' },
  { times: 3, title: 'Volpe del tavolo' },
  { times: 5, title: 'Maestro del mazzo' },
  { times: 8, title: 'Leggenda del bar' },
];
/** Da 1 a 5; 0 se non è mai stato preso. */
export const levelOf = (n) => LEVELS.filter((l) => n >= l.times).length;

/** Le raccolte arrivano da altri telefoni o dalla memoria: si tengono solo badge conosciuti e numeri sensati. */
export function cleanBadges(raw) {
  const out = {};
  for (const id of Object.keys(AWARDS)) {
    const n = raw && typeof raw === 'object' && Object.hasOwn(raw, id) ? raw[id] : 0;
    if (Number.isInteger(n) && n > 0) out[id] = Math.min(n, 9999);
  }
  return out;
}
/** Unisce due copie della stessa raccolta tenendo il numero più alto: ricevere due volte lo stesso dato non conta due volte. */
export function mergeBadges(a, b) {
  const x = cleanBadges(a), y = cleanBadges(b);
  for (const id of Object.keys(y)) x[id] = Math.max(x[id] || 0, y[id]);
  return x;
}

export const MAX_AWARDS = 5;

/** Al massimo cinque premi e due a testa, senza parità e prima a persone diverse: [{ id, p, n }]. */
export function awardsFor(players) {
  if (!players.every((p) => p.stats)) return []; // partita iniziata con una versione precedente
  const found = [];
  for (const [id, { key, min, rare }] of Object.entries(AWARDS)) {
    const score = players.map((p) => (typeof key === 'function' ? key(p) : p.stats[key]) || 0);
    const n = Math.max(...score);
    const best = score.flatMap((x, i) => (x === n ? [i] : []));
    if (n >= min && best.length === 1) found.push({ id, p: best[0], n, merit: Math.min(n / min, 6) * rare });
  }
  found.sort((a, b) => b.merit - a.merit);
  const won = new Map();
  const give = (limit) => found.filter((a) => !a.given && (won.get(a.p) || 0) < limit && won.set(a.p, (won.get(a.p) || 0) + 1) && (a.given = true));
  return [...give(1), ...give(2)].slice(0, MAX_AWARDS).map(({ id, p, n }) => ({ id, p, n }));
}
