// Creazione di elementi e finestre. I testi entrano sempre come testo, mai come HTML.
export function h(tag, props = {}, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className += ' ' + v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(2).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  top: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  follow: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  back: 'M15 5l-7 7 7 7',
};
export function icon(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name]);
  svg.append(p);
  return svg;
}
export const iconButton = (name, label, onclick, more = {}) => h('button.icon-btn', { type: 'button', 'aria-label': label, title: label, onclick, ...more }, icon(name));
export const button = (text, cls, onclick, more = {}) => h('button.btn', { type: 'button', class: cls, onclick, ...more }, text);

const dialog = document.getElementById('dialog');
/** buttons: [testo, classe, funzione]. Se la funzione restituisce false la finestra resta aperta. */
export function openDialog(content, buttons = [], cls = '') {
  dialog.className = cls;
  dialog.replaceChildren(h('div.body', {}, content), h('div.stack', {}, buttons.filter(Boolean).map(([text, c, fn]) => button(text, c, () => {
    const before = dialog.firstChild;
    if (fn?.() === false) return;
    if (dialog.firstChild === before) dialog.close(); // la funzione può aver aperto un'altra finestra
  }))));
  if (!dialog.open) dialog.showModal();
  dialog.firstChild.scrollTop = 0;
}
export const closeDialog = () => { if (dialog.open) dialog.close(); };
export { dialog };
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

let toastTimer;
export function toast(text, ms = 2800) {
  const box = document.getElementById('toast');
  box.textContent = text;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), ms);
}
