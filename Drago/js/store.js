// Memoria del telefono e piccole funzioni comuni. Il prefisso 'dr.' tiene Drago separato dagli altri giochi dello stesso sito.
export const store = {
  get(key) { try { return JSON.parse(localStorage.getItem('dr.' + key)); } catch { return null; } },
  set(key, v) { try { localStorage.setItem('dr.' + key, JSON.stringify(v)); return true; } catch { return false; } }, // memoria piena o bloccata
  del(key) { try { localStorage.removeItem('dr.' + key); } catch { /* idem */ } },
};

export const CODE_LENGTH = 5;
export const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
