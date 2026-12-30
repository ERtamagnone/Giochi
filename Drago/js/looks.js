// Pedine e colori fra cui scegliere. Solo nomi e tinte: i modelli 3D sono in pawns.js.
export const PAWNS = ['Boccale', 'Calice', 'Bottiglia', 'Shottino', 'Cocktail', 'Lattina', 'Botte', 'Draghetto'];
export const COLORS = [
  ['Rosso', '#ff3b4e'], ['Ambra', '#ffae1f'], ['Lime', '#9dff3c'], ['Ciano', '#28e0ff'],
  ['Rosa', '#ff5fc4'], ['Bianco', '#f4f1ff'], ['Arancio', '#ff7424'], ['Smeraldo', '#16e08f'],
  ['Blu', '#4d7dff'], ['Viola', '#b066ff'], ['Giallo', '#fff04a'], ['Pesca', '#ffb59a'],
];
export const hex = (color) => COLORS[color]?.[1] || COLORS[0][1];
