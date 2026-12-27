// Acts out a whole game with nobody watching and writes down where everything was, for art/hall/check.py to go over.
//   node art/hall/rehearse.mjs <people> <seconds between looks> <file>
// or, instead of a number of people, one of the ways in which they all come in at once: node art/hall/rehearse.mjs 'ten at once' 0.3 <file>
import { writeFileSync } from 'node:fs';
import { everything, rush } from '../../test/stage.mjs';
const { HANDS } = await import('/hall/people.js'), named = new Map(Object.entries(HANDS).map(([k, v]) => [v, k]));

const [, , n = '10', every = '2', file = 'rehearsal.json'] = process.argv, frames = [];
let still = null;
const look = (hall, name) => {
  for (let i = 0; i < 40; i++) hall.scene(); const scene = hall.scene(); // so that whatever is fading away is gone
  still ??= hall.still.map((i) => ({ mesh: i.mesh, m: [...i.m] }));
  const people = [...hall.people.values()].map((p) => ({
    who: p.order, fade: p.fade, up: p.rise.x, comes: p.arrival?.stage, jobs: p.hands.map((h) => (h.job ? `${h.job.name}:${h.job.stage}` : named.get(h.pose))),
    items: scene.items.filter((i) => i.at === p.place && !(i.fade < 0.5)).map((i) => ({ mesh: i.mesh, m: [...i.m], row: i.row ?? -1, keep: i.keep && [...i.keep] })),
  }));
  const bones = new Float32Array(hall.gfx.bones);
  frames.push({ name, t: hall.time, people, bones: Buffer.from(bones.buffer).toString('base64') });
};
if (+n) everything(+n, `CODE${n}`, look, +every); else rush(n, look, +every);
writeFileSync(file, JSON.stringify({ still, frames }));
console.log(`${n} people, ${frames.length} moments`);
