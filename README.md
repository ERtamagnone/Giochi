# Giochi

## Nove carte

Gioco di carte online da 2 a 12 giocatori, anche con i bot, installabile dal browser su Android e iPhone. Si trova in [`Nove-Carte/`](Nove-Carte/).

- **Senza server proprio**: il telefono di chi crea la stanza fa da banco. I messaggi passano, cifrati, da tre server MQTT pubblici usati insieme (elenco in `js/relay.js`).
- **Prova in locale**: `python3 -m http.server` dalla cartella principale, poi `http://localhost:8000/Nove-Carte/`.
- **Test delle regole**: `cd Nove-Carte && npm test`.
- Se cambiano regole o messaggi di rete, aumentare `VERSION` in `js/net.js`. A ogni pubblicazione, aumentare insieme `CACHE` in `sw.js` e `BUILD` in `js/update.js`: è così che i telefoni mostrano l’avviso di aggiornamento.

## Drago

Gioco da tavolo alcolico in 3D da 2 a 12 giocatori, installabile dal browser su Android e iPhone. Si gioca con un solo telefono o ognuno col proprio. Si trova in [`Drago/`](Drago/) ed è indipendente da Nove carte.

- **Caselle**: quelle di partenza sono in `js/board.js`. Ognuno può creare i propri tabelloni dalla sezione Admin dell’app: restano sul suo telefono e valgono per le sue stanze.
- **Senza server proprio**: funziona come Nove carte, con canali separati.
- **Prova in locale**: `python3 -m http.server` dalla cartella principale, poi `http://localhost:8000/Drago/`.
- **Test delle regole**: `cd Drago && npm test`.
- Se cambiano regole o messaggi di rete, aumentare `VERSION` in `js/net.js`. A ogni pubblicazione, aumentare insieme `CACHE` in `sw.js` e `BUILD` in `js/update.js`.
- `vendor/three.js` contiene solo le parti usate di three.js: per usarne altre va ricreato con esbuild a partire dai nomi importati nei file di `js/`.

---

Realizzato da **ErTama** · 2026
