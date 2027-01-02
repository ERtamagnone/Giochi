// Raccolta dei badge: resta su questo telefono e si porta in ogni stanza.
import { store } from './net.js';
import { mergeBadges } from './awards.js';

export const myBadges = () => mergeBadges(store.get('badges'), {});

/** Salva ciò che manda il banco. Il massimo per ogni badge evita doppi conteggi e recupera i premi presi da scollegati. */
export function keepBadges(total) {
  if (!total) return;
  const now = myBadges(), next = mergeBadges(now, total);
  if (JSON.stringify(now) === JSON.stringify(next)) return;
  store.set('badges', next);
  navigator.storage?.persist?.().catch(() => {}); // chiede al browser di non cancellarla da solo
}
