// Avvisa solo quando il telefono ha già scaricato una versione diversa da quella aperta. Altrimenti non fa nulla.
export const BUILD = 11; // uguale al numero di CACHE in sw.js: si aumentano insieme

const EVERY = 30 * 60 * 1000;

export function watchUpdates(onReady) {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  sw.addEventListener('message', (e) => {
    // Solo se è più nuova: la pagina arriva dalla rete e può essere già più avanti della copia salvata.
    if (Number(String(e.data?.cache).match(/^nove-carte-v(\d+)$/)?.[1]) > BUILD) onReady();
  });
  sw.startMessages?.();
  sw.register('sw.js').then((reg) => {
    const check = () => { if (!document.hidden) reg.update().catch(() => {}); };
    sw.controller?.postMessage('version'); // potrebbe essersi aggiornato prima che la pagina ascoltasse
    document.addEventListener('visibilitychange', check);
    setInterval(check, EVERY);
  }).catch(() => {});
}
