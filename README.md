# Giochi

## Nove carte

Gioco di carte online da 2 a 12 giocatori, anche con i bot, installabile dal browser su Android e iPhone. Si trova in [`Nove-Carte/`](Nove-Carte/).

- **Senza server proprio**: il telefono di chi crea la stanza fa da banco. I messaggi passano, cifrati, da tre server MQTT pubblici usati insieme (elenco in `js/relay.js`).
- **Prova in locale**: `python3 -m http.server` dalla cartella principale, poi `http://localhost:8000/Nove-Carte/`.
- **Test delle regole**: `cd Nove-Carte && npm test`.
- Se cambiano regole o messaggi di rete, aumentare `VERSION` in `js/net.js`. A ogni pubblicazione, aumentare `CACHE` in `sw.js`.

---

Realizzato da **ErTama** · 2026
