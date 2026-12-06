import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAudio } from '../plugin/src/audio/analyze.js';
import { makeBeatTrack, makeSilence } from './fixtures.js';

const SR = 44100;
const TOLERANCE_S = 0.03; // una vez por frame de análisis (≈11,6 ms) con margen

// Para cada beat esperado, busca el detectado más cercano y comprueba la distancia.
function matchGrid(detected, expectedTimes) {
  let matched = 0;
  const errors = [];
  for (const t of expectedTimes) {
    let best = Infinity;
    for (const b of detected) best = Math.min(best, Math.abs(b.time - t));
    if (best <= TOLERANCE_S) matched++;
    errors.push(best);
  }
  return { matched, ratio: matched / expectedTimes.length, maxError: Math.max(...errors) };
}

for (const bpm of [90, 120, 140]) {
  test(`detecta ${bpm} BPM y sus beats en una pista sintética`, () => {
    const offset = 0.37;
    const seconds = 20;
    const samples = makeBeatTrack({ bpm, seconds, sampleRate: SR, offset });
    const result = analyzeAudio(samples, SR);

    assert.ok(result.bpm !== null, 'debe estimar un tempo');
    assert.ok(Math.abs(result.bpm - bpm) <= 1, `BPM esperado ${bpm}, obtenido ${result.bpm.toFixed(2)}`);

    const period = 60 / bpm;
    const expected = [];
    for (let t = offset; t < seconds - 0.1; t += period) expected.push(t);
    const m = matchGrid(result.beats, expected);
    assert.ok(m.ratio >= 0.9, `beats encontrados ${m.matched}/${expected.length}`);
    assert.ok(m.maxError <= TOLERANCE_S, `error máximo ${(m.maxError * 1000).toFixed(1)} ms`);
  });
}

test('marca como fuertes los beats acentuados (primero del compás)', () => {
  const bpm = 120;
  const samples = makeBeatTrack({ bpm, seconds: 20, sampleRate: SR, offset: 0 });
  const { beats } = analyzeAudio(samples, SR);

  // Ignoramos los primeros beats por el borde de análisis.
  const body = beats.slice(4, -2);
  const accents = body.filter((_, i) => (i + 4) % 4 === 0);
  const strongOnAccent = accents.filter((b) => b.strong).length / accents.length;
  assert.ok(strongOnAccent >= 0.9, `acentos marcados como fuertes: ${(strongOnAccent * 100).toFixed(0)}%`);
});

test('silencio: no inventa tempo ni beats', () => {
  const result = analyzeAudio(makeSilence({ seconds: 10, sampleRate: SR }), SR);
  assert.equal(result.bpm, null);
  assert.equal(result.beats.length, 0);
});

test('audio muy corto: no falla y devuelve duración', () => {
  const result = analyzeAudio(new Float32Array(100), SR);
  assert.equal(result.bpm, null);
  assert.ok(result.duration > 0);
});
