import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWav } from '../plugin/src/audio/wav.js';
import { encodeWav16 } from './fixtures.js';

test('lee un WAV PCM 16 bits y devuelve mono con la frecuencia correcta', () => {
  const input = Float32Array.from([0, 0.5, -0.5, 1, -1]);
  const wav = parseWav(encodeWav16(input, 44100));

  assert.equal(wav.sampleRate, 44100);
  assert.equal(wav.channels, 1);
  assert.equal(wav.samples.length, input.length);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(wav.samples[i] - input[i]) < 1 / 16384, `muestra ${i}`);
  }
});

test('lee un WAV float de 32 bits', () => {
  const samples = Float32Array.from([0.25, -0.75, 0.5]);
  const dataBytes = samples.length * 4;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const tag = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true); tag(8, 'WAVE');
  tag(12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 3, true);          // IEEE float
  view.setUint16(22, 1, true);
  view.setUint32(24, 48000, true);
  view.setUint32(28, 48000 * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 32, true);
  tag(36, 'data'); view.setUint32(40, dataBytes, true);
  samples.forEach((v, i) => view.setFloat32(44 + i * 4, v, true));

  const wav = parseWav(buffer);
  assert.equal(wav.sampleRate, 48000);
  assert.deepEqual([...wav.samples], [...samples]);
});

test('rechaza un archivo que no es WAV', () => {
  const garbage = new TextEncoder().encode('esto no es audio').buffer;
  assert.throws(() => parseWav(garbage), /no es un WAV válido/);
});
