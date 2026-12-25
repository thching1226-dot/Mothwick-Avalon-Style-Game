import test from 'node:test';
import assert from 'node:assert/strict';
import { spring, FEEL } from '../public/motion.js';

// How far there still is to go, sixty times a second.
const run = (feel) => Array.from({ length: 121 }, (_, i) => spring(i / 60, feel));

test('every movement starts gently, never jumps, and comes to rest', () => {
  for (const [name, feel] of Object.entries(FEEL)) {
    const x = run(feel), step = x.slice(1).map((v, i) => x[i] - v);
    assert.equal(x[0], 1, `${name} starts where it was`);
    assert.ok(step[0] < Math.max(...step), `${name} should pick up speed, not start at full tilt`);
    assert.ok(Math.max(...step) < 0.24, `${name} moves ${(Math.max(...step) * 100).toFixed(0)}% of the way in one frame`);
    // no kinks: the speed itself changes smoothly from frame to frame
    for (let i = 1; i < step.length; i++) assert.ok(Math.abs(step[i] - step[i - 1]) < 0.09, `${name} jerks at frame ${i}`);
    assert.ok(Math.abs(x.at(-1)) < 0.002, `${name} settles within two seconds`);
    assert.ok(Math.min(...x) > -0.02, `${name} overshoots by ${(-Math.min(...x) * 100).toFixed(1)}%`);
  }
});

test('something caught in mid-throw keeps the speed it had', () => {
  for (const v of [-12, -3, 4]) {
    const h = 1e-5, speed = (spring(h, { ...FEEL.sheet, v }) - spring(0, { ...FEEL.sheet, v })) / h;
    assert.ok(Math.abs(speed - v) < 0.01, `${speed} should be ${v}`);
  }
});
