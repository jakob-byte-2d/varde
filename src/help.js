import { CELLS } from './rules.js';
// Små brett til reglene. stones: { grop: 'l' | 'd' | 'dl' … } der siste bokstav er øverst.
const xy = i => [(CELLS[i].q + CELLS[i].r / 2) * 20, -CELLS[i].r * 17.32];
export const cellAt = (q, r) => CELLS.findIndex(c => c.q === q && c.r === r);
const diagram = (label, stones, { arrow, gold = [], ghost } = {}) => {
  const hex = [0, 1, 2, 3, 4, 5].map(k => { const a = k * Math.PI / 3; return (84 * Math.cos(a)).toFixed(1) + ',' + (84 * Math.sin(a)).toFixed(1); }).join(' ');
  let s = `<polygon points="${hex}" class="b"/>`;
  CELLS.forEach((_, i) => {
    const [x, y] = xy(i), t = stones[i]; s += `<circle cx="${x}" cy="${y.toFixed(1)}" r="8" class="h"/>`;
    if (t) { [...t].forEach((c, k) => { s += `<circle cx="${x}" cy="${(y - k * 4).toFixed(1)}" r="7.6" class="${c}${gold.includes(i) ? ' g' : ''}"/>`; }); if (t.length > 1) s += `<text x="${x}" y="${(y - (t.length - 1) * 4 + 3).toFixed(1)}" class="t${t.at(-1)}">${t.length}</text>`; }
    if (ghost === i) s += `<circle cx="${x}" cy="${y.toFixed(1)}" r="8" class="w"/>`;
  });
  if (arrow) { const [a, b] = arrow.map(xy), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 24], e = [b[0] - 1, b[1] - 13]; s += `<path d="M${a[0] + u[0] * 3} ${a[1] - 13}Q${m[0]} ${m[1]} ${e[0]} ${e[1]}" class="a" marker-end="url(#pil)"/>`; }
  return `<svg viewBox="-88 -77 176 154" role="img" aria-label="${label}"><defs><marker id="pil" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L8 4L0 8z" class="ah"/></marker></defs>${s}</svg>`;
};
const c = cellAt;
export const helpHTML = () => `
<h2>Slik spiller du</h2>
<p>Bygg en kjede av tårn med din farge på toppen, fra én side av brettet til den motsatte. Sider som hører sammen, har like mange spor i kanten.</p>
<div class="rule">${diagram('En lys stein legges i en tom grop', { [c(0, 0)]: 'd', [c(-1, 0)]: 'l' }, { ghost: c(0, -1) })}<div><h3>Enten: legg en stein</h3><p>Legg én av steinene dine i en tom grop. Dere har 18 hver, og lys begynner.</p></div></div>
<div class="rule">${diagram('Et tårn på to hopper to steg', { [c(-1, 0)]: 'dl', [c(1, 0)]: 'd', [c(0, 0)]: 'l' }, { arrow: [c(-1, 0), c(1, 0)] })}<div><h3>Eller: hopp med et tårn</h3><p>Du styrer tårn med din farge øverst. Et tårn går rett fram, nøyaktig så mange steg som det er høyt. Det spiller ingen rolle hva som står imellom.</p><p>Det må lande på et motstandertårn som ikke er høyere enn ditt. Tårnene blir da til ett, og det er ditt.</p></div></div>
<div class="rule">${diagram('En lys kjede fra venstre til høyre side', { [c(-3, 1)]: 'l', [c(-2, 1)]: 'l', [c(-1, 0)]: 'dl', [c(0, 0)]: 'l', [c(1, -1)]: 'ddl', [c(2, -1)]: 'l', [c(3, -1)]: 'l', [c(0, 1)]: 'd', [c(-1, -1)]: 'd', [c(1, 1)]: 'd', [c(2, -2)]: 'd' }, { gold: [c(-3, 1), c(-2, 1), c(-1, 0), c(0, 0), c(1, -1), c(2, -1), c(3, -1)] })}<div><h3>Du vinner</h3><p>når kjeden din er hel, eller når motstanderen ikke har noe lovlig trekk. Partiet kan ikke ende uavgjort.</p></div></div>
<p class="tip">Et tips: en enslig stein hopper ett steg og kan ta naboen sin. Et høyt tårn er vanskelig å ta, men binder opp mange steiner.</p>`;
