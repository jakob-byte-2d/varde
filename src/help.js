import { CELLS } from './rules.js';
// Små brett til reglene. stones: { grop: 'l' | 'd' | 'dl' … } der siste bokstav er øverst.
const xy = i => [(CELLS[i].q + CELLS[i].r / 2) * 20, -CELLS[i].r * 17.32];
export const cellAt = (q, r) => CELLS.findIndex(c => c.q === q && c.r === r);
const diagram = (label, stones, { arrows = [], gold = [], ghost, spots = [], no = [], edges = false } = {}) => {
  const pt = (k, r) => [r * Math.cos(k * Math.PI / 3), r * Math.sin(k * Math.PI / 3)], f = n => n.toFixed(1);
  let s = `<polygon points="${[0, 1, 2, 3, 4, 5].map(k => pt(k, 84).map(f).join()).join(' ')}" class="b"/>`;
  if (edges) for (const k of [0, 3]) { const [a, b] = [pt(k, 80), pt(k + 1, 80)]; s += `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}" class="e"/>`; }
  CELLS.forEach((_, i) => {
    const [x, y] = xy(i), t = stones[i]; s += `<circle cx="${x}" cy="${f(y)}" r="8" class="h"/>`;
    if (t) { [...t].forEach((c, k) => { s += `<circle cx="${x}" cy="${f(y - k * 4)}" r="7.6" class="${c}${gold.includes(i) ? ' g' : ''}"/>`; }); if (t.length > 1) s += `<text x="${x}" y="${f(y - (t.length - 1) * 4 + 3)}" class="t${t.at(-1)}">${t.length}</text>`; }
    if (ghost === i) s += `<circle cx="${x}" cy="${f(y)}" r="8" class="w"/>`;
    if (spots.includes(i)) s += `<circle cx="${x}" cy="${f(y - ((t?.length || 1) - 1) * 4)}" r="8.6" class="o"/>`;
  });
  for (const [from, to] of arrows) { const a = xy(from), b = xy(to), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; s += `<path d="M${f(a[0] + ux * 10)} ${f(a[1] + uy * 10)}L${f(b[0] - ux * 13)} ${f(b[1] - uy * 13)}" class="a" marker-end="url(#pil)"/>`; }
  for (const i of no) { const [x, y] = xy(i), z = y - ((stones[i]?.length || 1) - 1) * 4; s += `<path d="M${x - 6} ${f(z - 6)}l12 12m0 -12l-12 12" class="x"/>`; }
  return `<svg viewBox="-88 -77 176 154" role="img" aria-label="${label}"><defs><marker id="pil" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L8 4L0 8z" class="ah"/></marker></defs>${s}</svg>`;
};
const c = cellAt;
const rule = (pic, title, ...text) => `<div class="rule">${pic}<div><h3>${title}</h3>${text.map(t => `<p>${t}</p>`).join('')}</div></div>`;
export const helpHTML = () => `
<h2>Slik spiller du</h2>
<p><b>Målet</b> er å lage en sammenhengende kjede av tårn du styrer, fra én side av brettet til den motsatte.</p>
<p>Dere har 18 steiner hver. Lys begynner, og dere trekker annenhver gang. På din tur <b>må</b> du gjøre én av to ting: legge en stein eller hoppe med et tårn.</p>
${rule(diagram('En lys stein legges i en tom grop', { [c(0, 0)]: 'd', [c(-1, 0)]: 'l' }, { ghost: c(0, -1) }), 'Legg en stein',
  'Legg én av steinene dine i en hvilken som helst tom grop. Du kan ikke legge den oppå andre steiner.', 'En enslig stein regnes som et tårn med høyde 1.')}
${rule(diagram('Et tårn med høyde to kan bare lande to steg unna, i seks retninger', { [c(0, 0)]: 'dl' }, { spots: [c(2, 0), c(0, 2), c(-2, 2), c(-2, 0), c(0, -2), c(2, -2)], arrows: [c(2, 0), c(0, 2), c(-2, 2), c(-2, 0), c(0, -2), c(2, -2)].map(t => [c(0, 0), t]) }), 'Hopp med et tårn',
  'Den som har den øverste steinen, styrer hele tårnet. Tårnet flytter alltid samlet.', 'Det går i rett linje i én av seks retninger, <b>nøyaktig så mange steg som det er høyt</b>. Høyde 2 går to steg, verken mer eller mindre. Det kan passere over alt som står i veien, men må lande på brettet.')}
${rule(diagram('Lov: et mørkt tårn på to. Ikke lov: tom grop, eget tårn og høyere tårn', { [c(0, 0)]: 'dl', [c(2, 0)]: 'ld', [c(-2, 0)]: 'l', [c(0, -2)]: 'ldd' }, { arrows: [[c(0, 0), c(2, 0)]], spots: [c(2, 0)], no: [c(-2, 0), c(0, -2), c(-2, 2)] }), 'Her kan du lande',
  'Bare på et tårn motstanderen styrer, og som er <b>like høyt som ditt eller lavere</b>.', 'Du kan altså ikke hoppe til en tom grop, til ditt eget tårn eller til et som er høyere.')}
${rule(diagram('Etter hoppet er tårnet fire høyt og styres av lys', { [c(2, 0)]: 'lddl', [c(-2, 0)]: 'l', [c(0, -2)]: 'ldd' }, {}), 'Etter hoppet',
  'Tårnet ditt settes oppå, og de to blir til ett. Her ble 2 + 2 til høyde 4, og gropen du kom fra, er tom igjen.', 'Du styrer det nye tårnet til motstanderen eventuelt hopper oppå det. Steiner tas aldri av brettet, og tårn deles aldri.')}
${rule(diagram('En lys kjede fra venstre til høyre side', { [c(-3, 1)]: 'l', [c(-2, 1)]: 'l', [c(-1, 0)]: 'dl', [c(0, 0)]: 'l', [c(1, -1)]: 'ddl', [c(2, -1)]: 'l', [c(3, -1)]: 'l', [c(0, 1)]: 'd', [c(-1, -1)]: 'd', [c(1, 1)]: 'd', [c(2, -2)]: 'd' }, { gold: [c(-3, 1), c(-2, 1), c(-1, 0), c(0, 0), c(1, -1), c(2, -1), c(3, -1)], edges: true }), 'Du vinner med en kjede',
  'Tårnene i kjeden må ligge i nabogroper. Den kan svinge så mye du vil, og høyden betyr ingenting. Bare den øverste fargen teller.', 'Du kan bruke hvilket som helst av de tre sideparene. Sider som hører sammen, har like mange spor i kanten: ett, to eller tre. En hjørnegrop hører til begge sidene den ligger ved.', 'Du vinner med en gang kjeden er hel.')}
<div class="more"><h3>Du vinner også hvis motstanderen står fast</h3>
<p>Er du tom for steiner, må du hoppe. Kan du verken legge eller hoppe når det er din tur, har du tapt. Derfor kan partiet ikke ende uavgjort.</p>
<h3>Verdt å tenke på</h3>
<p>En enslig stein kan ta en enslig nabo, så steiner som ligger inntil hverandre, truer hverandre. Et høyt tårn er vanskelig å ta, men har færre steder å hoppe og binder opp mange steiner.</p>
<h3>I appen</h3>
<p>Trykk på en tom grop for å legge en stein. Trykk på et tårn du styrer for å se lovlige hopp, og så på målet. Ingenting er gjort før du trykker på <b>Bekreft</b>.</p></div>`;
