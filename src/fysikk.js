// Fysikken i «Lek med brettet» (Rapier). Lastes først når noen åpner den. 1 enhet er 100 mm, så tyngden er 98,1.
import RAPIER from '@dimforge/rapier3d-compat';
const G = 98.1, DT = 1 / 120, STONE = 0x0002ffff, SHELL = 0x00040002, ALL = 0x0001ffff;
const len = v => Math.hypot(v.x, v.y, v.z), cap = (v, m) => { const l = len(v); return l > m ? { x: v.x * m / l, y: v.y * m / l, z: v.z * m / l } : v; };

export const start = async ({ stones, stone, slabs, dishes, fixed, onKnock }) => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 }), D = RAPIER.RigidBodyDesc, C = RAPIER.ColliderDesc, events = new RAPIER.EventQueue(true);
  world.timestep = DT; world.integrationParameters.lengthUnit = 0.1; world.integrationParameters.contact_natural_frequency = 120;
  for (const f of fixed) {
    const c = f.r ? C.cylinder(f.h / 2, f.r) : C.cuboid(f.size[0] / 2, f.size[1] / 2, f.size[2] / 2);
    c.setTranslation(...f.at).setRotation({ x: 0, y: Math.sin(f.yaw / 2), z: 0, w: Math.cos(f.yaw / 2) }).setFriction(f.grip ?? 0.6).setRestitution(0.15).setCollisionGroups(ALL); world.createCollider(c);
  }
  const board = world.createRigidBody(D.dynamic().setAngularDamping(0.6).setLinearDamping(0.1).setCcdEnabled(true));
  // Brettet er en massiv plate mot bordet, med et eget skall på oversiden der gropene har sin virkelige form.
  for (const s of slabs) world.createCollider(C.cuboid(s.size[0] / 2, s.size[1] / 2, s.size[2] / 2).setTranslation(0, s.size[1] / 2, 0).setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) }).setDensity(0.4).setFriction(0.55).setRestitution(0.1).setCollisionGroups(ALL), board);
  world.createCollider(C.trimesh(dishes.vertices, dishes.indices).setDensity(0).setFriction(0.5).setRestitution(0.1).setCollisionGroups(SHELL), board);
  const bodies = stones.map(s => {
    const b = world.createRigidBody(D.dynamic().setTranslation(...s.at).setRotation(s.q).setAngularDamping(1.2).setLinearDamping(0.1).setCcdEnabled(true));
    for (const [r, from, to] of stone) world.createCollider(C.cylinder((to - from) / 2, r).setTranslation(0, (from + to) / 2, 0).setDensity(0.45).setFriction(0.7).setRestitution(0.12).setCollisionGroups(STONE).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(8), b); return b;
  });
  const all = [...bodies, board]; let grab = null, left = 0, quiet = 0, touched = false;
  const step = () => {
    if (grab) {
      const { body, target } = grab, p = body.translation(), q = body.rotation(); body.wakeUp();
      if (body !== board) { // steiner følger fingeren og retter seg opp
        body.setLinvel(cap({ x: (target.x - p.x) * 16, y: (target.y - p.y) * 16, z: (target.z - p.z) * 16 }, 26), true);
        const up = { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) }, s = up.y < -0.2 ? -1 : 1;
        body.setAngvel({ x: -up.z * s * 12, y: body.angvel().y * 0.9, z: up.x * s * 12 }, true);
      } else { // brettet holdes i punktet der man tok tak, så det kan vippes
        const l = grab.local, r = { x: l.x + 2 * (q.y * (q.x * l.y - q.y * l.x + q.w * l.z) - q.z * (q.z * l.x - q.x * l.z + q.w * l.y)), y: l.y + 2 * (q.z * (q.y * l.z - q.z * l.y + q.w * l.x) - q.x * (q.x * l.y - q.y * l.x + q.w * l.z)), z: l.z + 2 * (q.x * (q.z * l.x - q.x * l.z + q.w * l.y) - q.y * (q.y * l.z - q.z * l.y + q.w * l.x)) };
        const at = { x: p.x + r.x, y: p.y + r.y, z: p.z + r.z }, v = body.linvel(), w = body.angvel(), m = body.mass();
        const vp = { x: v.x + w.y * r.z - w.z * r.y, y: v.y + w.z * r.x - w.x * r.z, z: v.z + w.x * r.y - w.y * r.x };
        const want = cap({ x: (target.x - at.x) * 14, y: (target.y - at.y) * 14, z: (target.z - at.z) * 14 }, 16), k = m * 0.24;
        body.applyImpulseAtPoint({ x: (want.x - vp.x) * k, y: (want.y - vp.y) * k + m * G * DT * 0.55, z: (want.z - vp.z) * k }, at, true);
        body.setAngvel({ x: w.x * 0.985, y: w.y * 0.97, z: w.z * 0.985 }, true);
      }
    }
    world.step(events);
    events.drainContactForceEvents(e => { if (touched) onKnock(e.maxForceMagnitude()); });
    for (const b of all) { const p = b.translation(); if (!(p.y > -12)) { b.setTranslation({ x: 0, y: 4, z: 0 }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); } }
  };
  return {
    // Gir true så lenge noe beveger seg.
    advance(sec) { left = Math.min(left + sec, 5 * DT); while (left >= DT) { step(); left -= DT; } quiet = grab || all.some(b => !b.isSleeping()) ? 0 : quiet + 1; return quiet < 3; },
    pose(i) { const b = i < 0 ? board : bodies[i]; return [b.translation(), b.rotation()]; },
    hold(i, target, local) { const body = i < 0 ? board : bodies[i]; grab = { body, target, local }; touched = true; if (i >= 0) body.setGravityScale(0, true); },
    drag(target) { if (grab) grab.target = target; },
    drop() { if (!grab) return; const b = grab.body; b.setGravityScale(1, true); b.setLinvel(cap(b.linvel(), 14), true); grab = null; },
    place(i, at, q) { const b = i < 0 ? board : bodies[i]; b.setTranslation({ x: at[0], y: at[1], z: at[2] }, true); b.setRotation(q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); },
    stop() { events.free(); world.free(); }
  };
};
