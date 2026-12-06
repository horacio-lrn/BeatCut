import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCuts, assignSources, MODES } from '../plugin/src/cuts/planner.js';

// Beats cada 0,5 s (120 BPM) durante 8 s; cada cuarto beat es fuerte.
const BEATS = Array.from({ length: 17 }, (_, i) => ({ time: i * 0.5, strength: 1, strong: i % 4 === 0 }));

test('AUTO_SYNC corta en cada beat', () => {
  const plan = planCuts(BEATS, { mode: MODES.AUTO_SYNC, duration: 8, frameRate: 25, minDuration: 0.1 });
  // El beat en t=0 es el inicio y no genera corte.
  assert.equal(plan.cuts.length, 15);
  assert.equal(plan.segments.length, 16);
});

test('every=2 corta cada dos beats (half time)', () => {
  const plan = planCuts(BEATS, { mode: MODES.AUTO_SYNC, every: 2, duration: 8, frameRate: 25, minDuration: 0.1 });
  assert.equal(plan.cuts.length, 7);
});

test('STRONG_BEATS corta solo en los beats fuertes', () => {
  const plan = planCuts(BEATS, { mode: MODES.STRONG_BEATS, duration: 8, frameRate: 25, minDuration: 0.1 });
  assert.deepEqual(plan.cuts, [2, 4, 6]);
});

test('los cortes se cuantizan a fotogramas', () => {
  const beats = [{ time: 0.51, strength: 1, strong: true }];
  const plan = planCuts(beats, { duration: 2, frameRate: 25, minDuration: 0.1 });
  assert.deepEqual(plan.cuts, [0.52]); // 0,51 s cae en el fotograma 13 a 25 fps
});

test('la duración mínima elimina cortes que harían segmentos demasiado cortos', () => {
  const plan = planCuts(BEATS, { mode: MODES.AUTO_SYNC, duration: 8, frameRate: 25, minDuration: 1.0 });
  for (const s of plan.segments) assert.ok(s.end - s.start >= 1.0 - 1e-9, `segmento de ${s.end - s.start}s`);
});

test('el último segmento también respeta la duración mínima', () => {
  const plan = planCuts(BEATS, { mode: MODES.AUTO_SYNC, duration: 7.9, frameRate: 25, minDuration: 0.6 });
  const last = plan.segments[plan.segments.length - 1];
  assert.ok(last.end - last.start >= 0.6 - 1e-9);
});

test('minStrength descarta beats débiles', () => {
  const beats = BEATS.map((b, i) => ({ ...b, strength: i % 2 === 0 ? 1 : 0.1 }));
  const plan = planCuts(beats, { mode: MODES.AUTO_SYNC, minStrength: 0.5, duration: 8, frameRate: 25, minDuration: 0.1 });
  assert.ok(plan.cuts.every((t) => Math.round(t * 2) % 2 === 0), 'solo cortes en beats fuertes');
});

test('sin beats no hay cortes y el montaje es un único segmento', () => {
  const plan = planCuts([], { duration: 4, frameRate: 25 });
  assert.deepEqual(plan.cuts, []);
  assert.equal(plan.segments.length, 1);
});

test('assignSources reparte material en turno rotativo y conserva la duración', () => {
  const segments = [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
    { start: 2, end: 3 },
  ];
  const sources = [
    { id: 'a', durationSec: 10 },
    { id: 'b', durationSec: 10 },
  ];
  const pieces = assignSources(segments, sources);
  assert.deepEqual(pieces.map((p) => p.sourceId), ['a', 'b', 'a']);
  const total = pieces.reduce((acc, p) => acc + (p.timelineEnd - p.timelineStart), 0);
  assert.ok(Math.abs(total - 3) < 1e-9);
});

test('assignSources hace bucle cuando la fuente se agota y mantiene la sincronización', () => {
  const segments = [{ start: 0, end: 3 }];
  const pieces = assignSources(segments, [{ id: 'a', durationSec: 2 }]);
  assert.equal(pieces.length, 2, 'el segmento se divide en dos trozos de la misma fuente');
  assert.equal(pieces[0].sourceStart, 0);
  assert.equal(pieces[0].sourceEnd, 2);
  assert.equal(pieces[1].timelineStart, 2);
  assert.equal(pieces[1].timelineEnd, 3);
  assert.equal(pieces[1].sourceStart, 0);
});

test('assignSources rechaza fuentes sin duración válida', () => {
  assert.throws(() => assignSources([{ start: 0, end: 1 }], [{ id: 'a', durationSec: 0 }]), /duración válida/);
  assert.throws(() => assignSources([{ start: 0, end: 1 }], []), /No hay fuentes/);
});
