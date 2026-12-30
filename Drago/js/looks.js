// Pedine e colori fra cui scegliere. Solo nomi e tinte: i modelli 3D sono in pawns.js.
export const PAWNS = ['Boccale', 'Calice', 'Bottiglia', 'Shottino', 'Cocktail', 'Corno', 'Botte', 'Pozione'];
export const COLORS = [
  ['Rosso', '#c8202a'], ['Oro', '#f0b323'], ['Verde', '#3f9b35'], ['Azzurro', '#35a7dc'],
  ['Rosa', '#ee7fb0'], ['Bianco', '#f3efe4'], ['Arancio', '#ee6f1c'], ['Turchese', '#17a08c'],
  ['Blu', '#2b4fb8'], ['Viola', '#7e3fa6'], ['Nero', '#3a3536'], ['Marrone', '#8c5a33'],
];
export const hex = (color) => COLORS[color]?.[1] || COLORS[0][1];
