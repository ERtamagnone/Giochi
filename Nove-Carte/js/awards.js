// Premi scherzosi di fine partita. Diventano badge che restano al giocatore finché non esce dalla stanza.

/** key: contatore del motore, oppure funzione del giocatore. min: quanto serve per meritarlo. rare: quanto è raro, per dare spazio anche ai premi difficili. how: spiegazione nelle regole. */
export const AWARDS = {
  magnet: { key: 'taken', min: 12, rare: 0.5, title: 'Calamita', how: 'raccogli più carte di tutti', why: (n) => `${n} carte raccolte dal tavolo` },
  king: { key: 'tens', min: 2, rare: 1.4, title: 'Re dei 10', how: 'giochi più 10 di tutti', why: (n) => `${n} dieci giocati` },
  time: { key: 'twos', min: 2, rare: 0.7, title: 'Macchina del tempo', how: 'giochi più 2 di tutti', why: (n) => `${n} due giocati` },
  brave: { key: 'risks', min: 2, rare: 3, title: 'Cuor di leone', how: 'rischi dal mazzo e ti va bene', why: (n) => `${n} rischi andati bene` },
  unlucky: { key: 'fails', min: 2, rare: 2.2, title: 'Che sfortuna', how: 'giri carte che non vanno bene', why: (n) => `${n} carte girate andate male` },
  quick: { key: 'adds', min: 2, rare: 3, title: 'Mano veloce', how: 'aggiungi al volo le carte uguali pescate', why: (n) => `${n} carte uguali aggiunte al volo` },
  torch: { key: 'burned', min: 7, rare: 0.9, title: 'Piromane', how: 'bruci tante carte con un solo 10', why: (n) => `${n} carte bruciate con un 10` },
  triple: { key: 'set', min: 3, rare: 2.6, title: 'Tris', how: 'giochi almeno 3 carte uguali insieme', why: (n) => `${n} carte uguali in un colpo` },
  ace: { key: 'aces', min: 3, rare: 0.8, title: 'Asso pigliatutto', how: 'giochi più assi di tutti', why: (n) => `${n} assi giocati` },
  hawk: { key: 'blinds', min: 2, rare: 1.6, title: 'Occhio di falco', how: 'le tue carte coperte vanno bene alla cieca', why: (n) => `${n} carte coperte azzeccate` },
  clean: { key: (p) => (p.place && !p.stats.taken ? 1 : 0), min: 1, rare: 3, title: 'Mani pulite', how: 'arrivi sul podio senza mai raccogliere', why: () => 'sul podio senza mai raccogliere' },
  comeback: { key: (p) => (p.place === 1 ? p.stats.peak : 0), min: 9, rare: 1.3, title: 'Rimonta', how: 'vinci dopo aver avuto tante carte in mano', why: (n) => `ha vinto dopo averne avute ${n} in mano` },
  copy: { key: 'copies', min: 3, rare: 0.7, title: 'Fotocopia', how: 'rispondi con lo stesso valore del tavolo', why: (n) => `${n} volte lo stesso valore del tavolo` },
  spite: { key: 'spite', min: 3, rare: 0.8, title: 'Dispettoso', how: 'dopo di te il prossimo deve raccogliere', why: (n) => `${n} volte ha fatto raccogliere il prossimo` },
};

export const MAX_AWARDS = 5;

/** Al massimo cinque premi e due a testa, senza parità e prima a persone diverse: [{ id, p, n }]. */
export function awardsFor(players) {
  if (!players.every((p) => p.stats)) return []; // partita iniziata con una versione precedente
  const found = [];
  for (const [id, { key, min, rare }] of Object.entries(AWARDS)) {
    const score = players.map((p) => (typeof key === 'function' ? key(p) : p.stats[key]) || 0);
    const n = Math.max(...score);
    const best = score.flatMap((x, i) => (x === n ? [i] : []));
    if (n >= min && best.length === 1) found.push({ id, p: best[0], n, merit: Math.min(n / min, 2.5) * rare });
  }
  found.sort((a, b) => b.merit - a.merit);
  const won = new Map();
  const give = (limit) => found.filter((a) => !a.given && (won.get(a.p) || 0) < limit && won.set(a.p, (won.get(a.p) || 0) + 1) && (a.given = true));
  return [...give(1), ...give(2)].slice(0, MAX_AWARDS).map(({ id, p, n }) => ({ id, p, n }));
}
