// Reglene i Varde. Ingen grafikk her, så de kan testes alene.
// Trekk er heltall: 0–36 legger en stein i en grop, 1000 + grop*100 + retning er et hopp.
export const R = 3, STONES = 18;
export const LIGHT = 0, DARK = 1;
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const CELLS = [];
const at = new Map();
for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) if (Math.abs(q + r) <= R) {
  at.set(q + ',' + r, CELLS.length);
  CELLS.push({ q, r, s: -q - r });
}
export const step = (cell, dir, n) => {
  const c = CELLS[cell], d = DIRS[dir];
  return at.get((c.q + d[0] * n) + ',' + (c.r + d[1] * n)) ?? -1;
};
const NEAR = CELLS.map((_, i) => DIRS.map((_, d) => step(i, d, 1)).filter(j => j >= 0));

export const newGame = () => ({ towers: CELLS.map(() => []), left: [STONES, STONES], turn: LIGHT, ply: 0, winner: -1, why: '', chain: [], last: null });
export const owner = (g, cell) => { const t = g.towers[cell]; return t.length ? t[t.length - 1] : -1; };

export const jumps = (g, cell) => {
  if (owner(g, cell) !== g.turn) return [];
  const h = g.towers[cell].length, out = [];
  for (let d = 0; d < 6; d++) {
    const to = step(cell, d, h);
    if (to >= 0 && owner(g, to) === 1 - g.turn && g.towers[to].length <= h) out.push({ to, move: 1000 + cell * 100 + d });
  }
  return out;
};
export const legal = g => {
  if (g.winner >= 0) return [];
  const out = [];
  for (let i = 0; i < CELLS.length; i++) {
    if (!g.towers[i].length) { if (g.left[g.turn]) out.push(i); }
    else for (const j of jumps(g, i)) out.push(j.move);
  }
  return out;
};
// Korteste kjede mellom to motsatte sider, eller null.
export const findChain = (g, who) => {
  let best = null;
  for (const axis of ['q', 'r', 's']) {
    const from = new Map(), queue = [];
    CELLS.forEach((c, i) => { if (c[axis] === R && owner(g, i) === who) { from.set(i, -1); queue.push(i); } });
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k];
      if (CELLS[i][axis] === -R) {
        const path = []; for (let x = i; x >= 0; x = from.get(x)) path.push(x);
        if (!best || path.length < best.length) best = path;
        break;
      }
      for (const j of NEAR[i]) if (!from.has(j) && owner(g, j) === who) { from.set(j, i); queue.push(j); }
    }
  }
  return best;
};
export const decode = m => m < 1000 ? { to: m } : { from: Math.floor((m - 1000) / 100), dir: (m - 1000) % 100 };
// Gir en ny stilling, eller null hvis trekket er ulovlig.
export const play = (g, m) => {
  if (!legal(g).includes(m)) return null;
  const n = { ...g, towers: g.towers.map(t => t.slice()), left: g.left.slice(), chain: [] }, me = g.turn;
  if (m < 1000) { n.towers[m] = [me]; n.left[me]--; n.last = { to: m }; }
  else {
    const { from, dir } = decode(m), to = step(from, dir, g.towers[from].length);
    n.last = { from, to, count: g.towers[from].length };
    n.towers[to] = n.towers[to].concat(n.towers[from]); n.towers[from] = [];
  }
  n.turn = 1 - me; n.ply++;
  const chain = findChain(n, me);
  if (chain) { n.winner = me; n.why = 'chain'; n.chain = chain; }
  else if (!legal(n).length) { n.winner = me; n.why = 'stuck'; }
  return n;
};
export const replay = moves => { let g = newGame(); for (const m of moves) { g = play(g, m); if (!g) return null; } return g; };
