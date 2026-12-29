// Premi scherzosi di fine partita. Diventano badge che restano al giocatore finché non esce dalla stanza.

/** key: contatore del motore. min: quanto serve per meritarlo. */
export const AWARDS = {
  magnet: { key: 'taken', min: 8, title: 'Calamita', why: (n) => `${n} carte raccolte dal tavolo` },
  king: { key: 'tens', min: 2, title: 'Re dei 10', why: (n) => `${n} dieci giocati` },
  time: { key: 'twos', min: 2, title: 'Macchina del tempo', why: (n) => `${n} due giocati` },
  brave: { key: 'risks', min: 2, title: 'Cuor di leone', why: (n) => `${n} rischi andati bene` },
  unlucky: { key: 'fails', min: 2, title: 'Che sfortuna', why: (n) => `${n} carte girate andate male` },
  quick: { key: 'adds', min: 2, title: 'Mano veloce', why: (n) => `${n} carte uguali aggiunte al volo` },
};

/** Al massimo tre premi, senza parità e possibilmente a persone diverse: [{ id, p, n }]. */
export function awardsFor(players) {
  if (!players.every((p) => p.stats)) return []; // partita iniziata con una versione precedente
  const found = [];
  for (const [id, { key, min }] of Object.entries(AWARDS)) {
    const n = Math.max(...players.map((p) => p.stats[key]));
    const best = players.flatMap((p, i) => (p.stats[key] === n ? [i] : []));
    if (n >= min && best.length === 1) found.push({ id, p: best[0], n, merit: n / min });
  }
  found.sort((a, b) => b.merit - a.merit);
  const winners = new Set();
  const first = found.filter((a) => !winners.has(a.p) && winners.add(a.p));
  return [...first, ...found.filter((a) => !first.includes(a))].slice(0, 3).map(({ id, p, n }) => ({ id, p, n }));
}
