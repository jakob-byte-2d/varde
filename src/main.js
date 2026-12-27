import { Room } from './scene.js';
import * as V from './rules.js';
import { call, listen } from './net.js';
import { helpHTML } from './help.js';
const version = document.currentScript?.src.split('?')[1] || '';

const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('varde:' + k)) ?? d; } catch { return d; } }, set(k, x) { try { localStorage.setItem('varde:' + k, JSON.stringify(x)); } catch { } }, del(k) { try { localStorage.removeItem('varde:' + k); } catch { } } };
const NAMES = ['Lys', 'Mørk'], other = w => 1 - w;
const weak = matchMedia('(pointer: coarse)').matches && ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4);
let room;
try { room = new Room($('room'), { low: store.get('low', weak) }); } catch (e) { $('room').textContent = ''; document.body.classList.add('no3d'); $('sheet').innerHTML = '<h2>Stua kan ikke vises</h2><p>Nettleseren mangler støtte for 3D (WebGL). Prøv en annen nettleser, eller slå på maskinvareakselerasjon.</p>'; $('sheet').hidden = false; throw e; }

let mode = null, g = V.newGame(), moves = [], me = null, info = null, id = null, token = null, line = null, sel = -1, spot = -1, aim = -1, busy = false, pending = false, near = false, epoch = 0, offline = false;
let sound = store.get('sound', true), audio;

/* ---------- lyd: tre mot tre ---------- */
const tok = (hard = 1) => {
  if (!sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime, n = audio.createBuffer(1, 2400, audio.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 160);
    const src = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain(); src.buffer = n; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 400; f.Q.value = 1.6; v.gain.value = 0.55 * hard; src.connect(f).connect(v).connect(audio.destination); src.start(t);
    const o = audio.createOscillator(), w = audio.createGain(); o.frequency.setValueAtTime(430 + Math.random() * 60, t); o.frequency.exponentialRampToValueAtTime(210, t + 0.07); w.gain.setValueAtTime(0.22 * hard, t); w.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(w).connect(audio.destination); o.start(t); o.stop(t + 0.12);
  } catch { }
};

/* ---------- tekst og knapper ---------- */
let toastTimer; const toast = (t, ms = 2600) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms); };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, className: cls, onclick });
const sheet = (...kids) => { const s = $('sheet'); kids = kids.filter(k => k != null); s.replaceChildren(...kids); s.hidden = !kids.length; s.scrollTop = 0; document.body.classList.toggle('menu', !!kids.length && !mode); };
const who = w => mode === 'online' ? (w === me ? 'Du' : (info?.[w ? 'dark' : 'light'] || 'Motstander')) : NAMES[w];
const mine = () => mode === 'local' || g.turn === me;
const over = () => g.winner >= 0 || info?.resigned;
const winner = () => g.winner >= 0 ? g.winner : info?.resigned ? (info.resigned === 'light' ? 1 : 0) : -1;

const paint = () => {
  if (room.toy) {
    $('players').hidden = true; $('bar').hidden = false; document.title = mode === 'online' && info?.full && !over() && mine() && me !== null ? 'Din tur – Varde' : 'Varde';
    $('say').textContent = g.ply !== toyPly ? (mine() && !over() ? 'Motstanderen har trukket. Det er din tur.' : 'Partiet har gått videre.') : 'Dra i steinene, eller løft brettet i kanten.';
    return $('acts').replaceChildren(btn('Tilbakestill', () => room.tidy(g)), btn(mode ? 'Tilbake til partiet' : 'Ferdig', stopToy, 'main'));
  }
  const on = !!mode; for (const x of ['players', 'bar']) $(x).hidden = !on; if (!on) return;
  const order = me === 1 ? [1, 0] : [0, 1];
  $('players').replaceChildren(...order.map(w => el('div', { className: `chip ${w ? 'dark' : 'light'}${!over() && g.turn === w && (mode === 'local' || info?.full) ? ' now' : ''}` }, el('i'), el('b', { textContent: who(w) }), el('span', { textContent: `${g.left[w]} igjen` }), mode === 'online' && w !== me && near ? el('em', { textContent: 'er her' }) : null)));
  let text, act = [];
  const win = winner();
  if (win >= 0) {
    text = mode === 'online' && me !== null ? (win === me ? 'Du vant.' : `${who(win)} vant.`) : `${who(win)} vant.`;
    text += info?.resigned && g.winner < 0 ? (other(win) === me ? ' Du ga opp.' : ` ${who(other(win))} ga opp.`) : g.why === 'chain' ? ' Kjeden er hel.' : ` ${who(other(win))} ${who(other(win)) === 'Du' ? 'hadde' : 'har'} ingen lovlige trekk.`;
    if (mode === 'local') act = [btn('Nytt parti', () => local(true), 'main')]; else if (me !== null) act = [btn(info?.next ? 'Bli med i omkampen' : 'Omkamp', rematch, 'main')];
  } else if (mode === 'online' && !info?.full) { text = 'Venter på at den andre skal bli med.'; act = [btn('Del lenken', invite, 'main')]; }
  else if (pending) text = offline ? 'Ikke noe nett. Prøver å sende trekket igjen.' : 'Sender trekket.';
  else if (!mine()) text = me === null && mode === 'online' ? `Du ser på. ${who(g.turn)} skal trekke.` : `${who(g.turn)} tenker.`;
  else if (spot >= 0) { text = 'Legge steinen her?'; act = [btn('Avbryt', () => { spot = -1; refresh(); }), btn('Bekreft stein', () => commit(spot), 'main')]; }
  else if (aim >= 0) { const h = g.towers[sel].length; text = `Hoppe hit? Tårnet ditt blir ${h + g.towers[aim].length} høyt.`; act = [btn('Avbryt', () => { aim = -1; refresh(); }), btn('Bekreft hopp', () => commit(V.jumps(g, sel).find(j => j.to === aim).move), 'main')]; }
  else if (sel >= 0) { const h = g.towers[sel].length, n = V.jumps(g, sel).length; text = n ? `Høyde ${h}: hopper nøyaktig ${h} steg. Velg hvor du vil lande.` : `Høyde ${h}: ingen lovlige hopp nå.`; act = [btn('Avbryt', () => { sel = -1; refresh(); })]; }
  else text = mode === 'local' ? `${NAMES[g.turn]} sin tur. ${g.left[g.turn] ? 'Trykk på en tom grop eller et tårn.' : 'Velg et tårn.'}` : g.left[me] ? 'Din tur. Trykk på en tom grop eller et tårn.' : 'Din tur. Du er tom for steiner, så velg et tårn.';
  if (offline && !pending && mode === 'online') text = 'Får ikke kontakt. Prøver igjen.';
  $('say').textContent = text; $('acts').replaceChildren(...act);
  document.title = mode === 'online' && info?.full && !over() && mine() && me !== null ? 'Din tur – Varde' : 'Varde';
};
const refresh = () => {
  if (room.toy) return paint();
  room.clear(); if (mode) {
    const l = g.last; if (l && !over()) { room.ring(l.to, '#ffffff', 0.5); if (l.from !== undefined && !g.towers[l.from].length) room.ring(l.from, '#ffffff', 0.22); }
    if (aim >= 0) { room.hover(sel, aim); room.ring(sel, '#ffb52e', 0.5); room.rings[sel].position.y = 0.2025; }
    else if (sel >= 0) { room.raise(sel); for (const j of V.jumps(g, sel)) room.ring(j.to, '#ffb52e'); }
    if (spot >= 0) { room.ghost(spot, g.turn); room.ring(spot, '#ffb52e'); }
  } paint();
};
const finish = () => { if (g.winner >= 0 && g.chain.length && !room.toy) room.glow(g.chain); };

/* ---------- trekk ---------- */
const animate = async m => {
  const n = V.play(g, m); if (!n) return false;
  const e = epoch; busy = true; g = n; moves.push(m); sel = spot = aim = -1; paint();
  if (!room.toy) await room.move(n, document.hidden); if (e !== epoch) return true;
  if (!room.toy) tok(m >= 1000 ? 1 : 0.75); busy = false; refresh(); if (over()) finish(); return true;
};
const commit = async m => {
  if (busy || pending || over() || !mine()) return;
  if (mode === 'local') { await animate(m); return store.set('local', moves); }
  if (!info?.full) return toast('Den andre har ikke blitt med ennå.');
  const ply = moves.length, e = epoch; pending = true; const shown = animate(m);
  while (e === epoch) {
    try { const r = await call('move', { p_id: id, p_token: token, p_ply: ply, p_move: m }); offline = false; if (r?.ok) line?.tell(); await shown; if (e !== epoch) return; pending = false; if (!r?.ok) await sync(true); break; }
    catch { offline = true; paint(); await new Promise(r => setTimeout(r, 2500)); }
  }
  if (e === epoch) refresh();
};
const tap = cell => {
  if (!mode || room.toy || busy || pending || over()) return;
  if (!mine()) return me === null ? null : toast(info?.full ? `Det er ${who(g.turn)} sin tur.` : 'Den andre har ikke blitt med ennå.');
  if (mode === 'online' && !info?.full) return toast('Den andre har ikke blitt med ennå.');
  if (cell < 0) { sel = spot = aim = -1; return refresh(); }
  if (sel >= 0) { const j = V.jumps(g, sel).find(j => j.to === cell); if (j) { aim = cell; return refresh(); } aim = -1; if (cell === sel) { sel = -1; return refresh(); } }
  if (!g.towers[cell].length) { sel = -1; if (!g.left[g.turn]) return toast('Du er tom for steiner.'); spot = cell; return refresh(); }
  spot = -1;
  if (V.owner(g, cell) !== g.turn) { if (sel >= 0) toast(g.towers[cell].length > g.towers[sel].length ? 'Det tårnet er høyere enn ditt.' : `Et tårn på ${g.towers[sel].length} må gå nøyaktig ${g.towers[sel].length} steg rett fram.`); else toast('Motstanderen styrer det tårnet.'); return refresh(); }
  sel = cell; refresh();
};
{
  const c = room.renderer.domElement; let down = null;
  c.addEventListener('pointerdown', e => { down = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null; });
  c.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 9 && performance.now() - down[2] < 700) tap(room.pick(e.clientX, e.clientY)); down = null; });
  c.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || !mode) return; const k = room.pick(e.clientX, e.clientY), can = k >= 0 && !busy && !pending && !over() && mine() && (mode === 'local' || info?.full); c.style.cursor = can && (V.owner(g, k) === g.turn || (!g.towers[k].length && g.left[g.turn]) || (sel >= 0 && V.jumps(g, sel).some(j => j.to === k))) ? 'pointer' : 'grab'; });
}

/* ---------- lek med brettet: ekte fysikk, uten at partiet endres ---------- */
let toyPly = 0, opening = false, lastTok = 0;
const startToy = async () => {
  if (opening || room.toy) return; opening = true; toast('Gjør klart bordet.');
  try {
    while (busy) await new Promise(r => setTimeout(r, 50));
    sel = spot = aim = -1; await room.play(() => import(new URL('fysikk.js?' + version, document.baseURI).href), g, f => { const t = performance.now(); if (t - lastTok > 45) { lastTok = t; tok(Math.min(1, 0.08 + f / 60)); } });
    toyPly = g.ply; sheet(); document.body.classList.add('toy'); $('toast').classList.remove('on'); if (!mode) room.home(false, false); paint();
  } catch (e) { console.error(e); room.endPlay(g); refresh(); toast('Fikk ikke startet lekemodus. Sjekk nettet og prøv igjen.'); }
  opening = false;
};
const stopToy = () => { document.body.classList.remove('toy'); room.endPlay(g); if (!mode) return menu(); refresh(); if (over()) finish(); };
{
  const c = room.renderer.domElement; let finger = null;
  // Fanges før kameraet, så brettet følger med i stedet for at utsikten dreier.
  $('room').addEventListener('pointerdown', e => { if (!room.toy) return; if (finger !== null) { e.stopPropagation(); return; } if (e.button === 0 && e.isPrimary && room.grab(e.clientX, e.clientY)) { finger = e.pointerId; e.stopPropagation(); try { c.setPointerCapture(e.pointerId); } catch { } c.style.cursor = 'grabbing'; } }, true);
  $('room').addEventListener('pointermove', e => { if (e.pointerId === finger) { e.stopPropagation(); room.dragTo(e.clientX, e.clientY); } }, true);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('room').addEventListener(t, e => { if (e.pointerId === finger) { finger = null; room.release(); c.style.cursor = 'grab'; if (t !== 'lostpointercapture') e.stopPropagation(); } }, true);
}

/* ---------- partier ---------- */
const reset = list => { epoch++; busy = pending = false; sel = spot = aim = -1; moves = list.slice(); g = V.replay(moves) ?? V.newGame(); if (!room.toy) room.set(g); if (over()) finish(); refresh(); };
const leave = () => { if (room.toy) room.endPlay(g); epoch++; line?.stop(); line = null; info = id = token = null; me = null; near = offline = pending = busy = false; };
const local = fresh => { leave(); mode = 'local'; history.replaceState(null, '', location.pathname); let list = fresh ? [] : store.get('local', []); if (!V.replay(list)) list = []; store.set('local', list); room.seat(false); room.lit(true); sheet(); reset(list); room.home(false, false); };

let syncing = false;
const sync = async force => {
  if (!id || syncing || (pending && !force)) return; syncing = true; const e = epoch, was = id;
  try {
    const n = await call('get', { p_id: id, p_token: token });
    if (was !== id || e !== epoch || (pending && !force)) return;
    offline = false; if (n.error) { forget(was); menu(); return toast('Fant ikke partiet.'); }
    const joined = info && !info.full && n.full; info = n; me = n.you === 'light' ? 0 : n.you === 'dark' ? 1 : null;
    remember();
    if (joined) { toast(`${who(other(me))} er med. ${g.turn === me ? 'Du begynner.' : 'Lys begynner.'}`, 3500); sheet(); }
    const same = moves.every((m, i) => m === n.moves[i]);
    if (!same || n.moves.length - moves.length > 3) reset(n.moves);
    else for (const m of n.moves.slice(moves.length)) { while (busy && was === id) await new Promise(r => setTimeout(r, 60)); if (was !== id) return; if (!await animate(m)) { toast('Partiet inneholder et ulovlig trekk.'); break; } }
    if (n.next && me !== null) paint(); paint();
  } catch { if (was === id) { offline = true; paint(); } } finally { syncing = false; }
};
const remember = () => { if (me === null) return; const l = store.get('games', []).filter(x => x.id !== id); l.unshift({ id, foe: info.full ? info[me ? 'light' : 'dark'] : null, turn: !over() && info.full && g.turn === me, done: !!over() }); store.set('games', l.slice(0, 12)); };
const forget = x => { store.set('games', store.get('games', []).filter(y => y.id !== x)); };
const open = async (x, t) => {
  leave(); id = x; token = t; mode = 'online'; history.replaceState(null, '', '?p=' + id); sheet(); reset([]); room.lit(false);
  await sync(); if (id !== x || !info) return id === x && watch();
  room.seat(me === 1); reset(info.moves); room.home(false, false); watch(); if (!info.full && me !== null) invite();
};
const watch = () => { const mineNow = id; line?.stop(); line = listen(id, me === null ? null : me ? 'dark' : 'light', { changed: () => { if (id === mineNow) sync(); }, present: list => { if (id !== mineNow) return; const n = list.includes(me ? 'light' : 'dark'); if (n !== near) { near = n; room.lit(near); paint(); } } }); };
// Reserve hvis direktekoblingen faller ut. Sjeldnere når det er din egen tur.
let beat = 0; setInterval(() => { beat++; if (mode === 'online' && !document.hidden && (beat % 3 === 0 || !mine() || !info?.full || offline)) sync(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); room.shadow(); } });
const rematch = async () => { try { const r = await call('rematch', { p_id: id, p_token: token }), t = token; if (!r?.id) return toast('Fikk ikke startet omkamp.'); line?.tell(); store.set('t:' + r.id, t); await open(r.id, t); toast(`Nytt parti med byttede farger. ${g.turn === me ? 'Du begynner.' : `${who(g.turn)} begynner.`}`, 3500); } catch { toast('Får ikke kontakt. Prøv igjen.'); } };

/* ---------- ark ---------- */
const field = () => { const i = el('input', { id: 'name', maxLength: 20, value: store.get('name', ''), placeholder: 'Navnet ditt', autocomplete: 'given-name' }); return [el('label', { htmlFor: 'name', textContent: 'Navnet ditt' }), i, () => { const n = i.value.trim(); if (!n) { i.focus(); toast('Skriv navnet ditt først.'); return null; } store.set('name', n); return n; }]; };
const working = async (b, f) => { b.disabled = true; try { await f(); } catch { toast('Får ikke kontakt. Sjekk nettet og prøv igjen.'); } b.disabled = false; };
const copy = async (t, said) => { try { await navigator.clipboard.writeText(t); toast(said); } catch { prompt('Kopier lenken:', t); } };
const help = back => sheet(el('div', { className: 'help', innerHTML: helpHTML() }), btn(back === menu ? 'Tilbake' : 'Skjønner', back, 'main'));
const menu = () => {
  leave(); document.body.classList.remove('toy'); mode = null; history.replaceState(null, '', location.pathname); room.lit(true); room.seat(false);
  let demo = V.newGame(); for (const m of [18, 22, 13, 24, 23, 17, 12, 1712]) { const n = V.play(demo, m); if (n) demo = n; } g = demo; room.set(g); room.home(false, true); paint();
  const [lab, inp, name] = field(), list = store.get('games', []).filter(x => !x.done && store.get('t:' + x.id)).slice(0, 4), saved = store.get('local', []);
  const go = btn('Inviter en venn', () => { const n = name(); if (n) working(go, async () => { const r = await call('create', { p_name: n }); store.set('t:' + r.id, r.token); await open(r.id, r.token); }); }, 'main');
  sheet(el('h1', { textContent: 'Varde' }), el('p', { textContent: 'Bygg tårn. Lukk kjeden. Et brettspill for to.' }),
    list.length ? el('div', { className: 'games' }, el('h3', { textContent: 'Partier i gang' }), ...list.map(x => { const b = btn('', () => open(x.id, store.get('t:' + x.id))); b.append(el('b', { textContent: x.foe ? 'Mot ' + x.foe : 'Venter på motstander' }), el('span', { textContent: x.foe && x.turn ? 'Din tur' : 'Fortsett' })); return b; })) : null,
    lab, inp, go, btn(saved.length && V.replay(saved)?.winner < 0 ? 'Fortsett på samme skjerm' : 'Spill to på samme skjerm', () => local(!(saved.length && V.replay(saved)?.winner < 0))), btn('Lek med brettet', startToy), btn('Slik spiller du', () => help(menu), 'plain'));
};
const invite = () => {
  const url = location.origin + location.pathname + '?p=' + id, share = navigator.share && matchMedia('(pointer: coarse)').matches;
  sheet(el('h2', { textContent: 'Inviter motstanderen' }), el('p', { textContent: 'Send lenken til den du vil spille mot. Den første som blir med, får plassen. Partiet blir liggende, så dere kan ta pauser.' }), el('code', { textContent: url }),
    share ? btn('Del lenken', () => navigator.share({ title: 'Varde', text: `${store.get('name', 'Noen')} utfordrer deg i Varde`, url }).catch(() => { }), 'main') : null, btn('Kopier lenken', () => copy(url, 'Lenken er kopiert.'), share ? '' : 'main'), btn('Se på brettet', () => sheet(), 'plain'));
};
const join = async x => {
  let n; try { n = await call('get', { p_id: x, p_token: null }); } catch { sheet(el('h2', { textContent: 'Får ikke kontakt' }), el('p', { textContent: 'Sjekk nettet og prøv igjen.' }), btn('Prøv igjen', () => join(x), 'main'), btn('Til menyen', menu)); return; }
  if (n.error) { menu(); return toast('Fant ikke partiet. Be om en ny lenke.', 4000); }
  if (n.full) return sheet(el('h2', { textContent: 'Partiet er fullt' }), el('p', { textContent: `${n.light} og ${n.dark} spiller. Er du en av dem, må du bruke samme nettleser som sist.` }), btn('Se på', () => open(x, null), 'main'), btn('Til menyen', menu));
  const [lab, inp, name] = field(), go = btn('Bli med', () => { const me = name(); if (me) working(go, async () => { const r = await call('join', { p_id: x, p_name: me }); if (r.error) return join(x); store.set('t:' + x, r.token); await open(x, r.token); line?.tell(); }); }, 'main');
  sheet(el('h1', { textContent: 'Varde' }), el('p', { textContent: `${n.host} utfordrer deg til et parti.` }), lab, inp, go, btn('Slik spiller du', () => help(() => join(x)), 'plain'));
};
$('menuBtn').onclick = () => {
  if (!$('sheet').hidden && mode) return sheet(); if (!mode && !room.toy) return; if (!mode) return room.home(false, false);
  let sure = false; const quit = btn('Gi opp', async () => { if (!sure) { sure = true; quit.textContent = 'Trykk en gang til for å gi opp'; return; } try { await call('resign', { p_id: id, p_token: token }); line?.tell(); sheet(); await sync(); } catch { toast('Får ikke kontakt. Prøv igjen.'); } }, 'warn');
  const low = room.low, live = mode === 'online' && me !== null;
  sheet(el('h2', { textContent: 'Pause' }), btn('Tilbake til brettet', () => sheet(), 'main'), btn('Slik spiller du', () => help(() => sheet())), room.toy ? null : btn('Lek med brettet', startToy), btn('Midtstill utsikten', () => { sheet(); room.home(false, false); }),
    btn(sound ? 'Slå av lyd' : 'Slå på lyd', () => { sound = !sound; store.set('sound', sound); sheet(); toast(sound ? 'Lyden er på.' : 'Lyden er av.'); }),
    btn(low ? 'Bruk full grafikk' : 'Bruk enklere grafikk', () => { store.set('low', !low); location.reload(); }),
    mode === 'local' && moves.length && !room.toy ? btn('Angre siste trekk', () => { const l = moves.slice(0, -1); store.set('local', l); reset(l); sheet(); }) : null,
    live ? btn('Kopier min private lenke', () => copy(`${location.origin}${location.pathname}?p=${id}#${token}`, 'Åpne den på din andre enhet. Ikke del den.')) : null,
    live && info?.full && !over() ? quit : null, btn('Til menyen', menu, 'plain'));
};
$('helpBtn').onclick = () => { if (mode) help(() => sheet()); else if (!$('sheet').querySelector('.help')) { const k = [...$('sheet').children], x = $('sheet'); help(() => { x.replaceChildren(...k); }); } };
addEventListener('keydown', e => { if (e.key === 'Escape' && mode) { if (!$('sheet').hidden) sheet(); else { sel = spot = aim = -1; refresh(); } } });

// Nettleseren kan beholde en gammel forside i ti minutter. Spør derfor etter nyeste versjon, og last på nytt når det ikke forstyrrer.
let asked = 0;
const freshen = async () => {
  if (!version || Date.now() - asked < 60000) return; asked = Date.now();
  try {
    const now = (await (await fetch(location.pathname + '?sjekk=' + Date.now(), { cache: 'no-store' })).text()).match(/app\.js\?(v=\w+)/)?.[1];
    if (!now || now === version || sessionStorage.getItem('varde:ny') === now) return;
    if (room.toy || opening || busy || pending || mode === 'local' || sel >= 0 || spot >= 0 || document.activeElement?.tagName === 'INPUT') { asked = 0; return; }
    sessionStorage.setItem('varde:ny', now); location.reload();
  } catch { }
};
freshen(); setInterval(() => { if (!document.hidden) freshen(); }, 90000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) freshen(); });

const start = new URLSearchParams(location.search).get('p');
if (start && /^[0-9a-f]{10}$/.test(start)) {
  const key = location.hash.slice(1); if (/^[0-9a-f-]{36}$/.test(key)) store.set('t:' + start, key);
  menu(); history.replaceState(null, '', '?p=' + start); const t = store.get('t:' + start); if (t) open(start, t); else { sheet(el('h2', { textContent: 'Henter partiet' })); join(start); }
} else menu();
window.varde = { startToy, room, state: () => ({ g, moves, me, mode, info }), tap };
