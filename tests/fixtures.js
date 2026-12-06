// Generadores de audio sintético con BPM y posiciones de beat conocidas.
// Sirven para probar el motor sin depender de archivos de música reales.

// Pseudoaleatorio determinista (LCG), para que las pruebas sean repetibles.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296 * 2 - 1;
  };
}

// Pista de "bombo y caja": bombo en cada beat y caja en los beats 2 y 4 del compás.
// El primer beat de cada compás (acento) es más fuerte.
export function makeBeatTrack({ bpm, seconds, sampleRate = 44100, offset = 0, accentEvery = 4 }) {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  const rand = lcg(1234);
  const period = 60 / bpm;

  for (let k = 0; ; k++) {
    const t0 = offset + k * period;
    if (t0 >= seconds) break;
    const beatIndex = k % accentEvery;
    const accent = beatIndex === 0 ? 1.0 : 0.6;

    // Bombo: seno grave con caída exponencial.
    addKick(samples, sampleRate, t0, accent);

    // Caja en beats pares del compás (2 y 4): ruido corto.
    if (beatIndex % 2 === 1) addSnare(samples, sampleRate, t0, rand, 0.35);
  }
  return samples;
}

function addKick(samples, sr, t0, amp) {
  const start = Math.round(t0 * sr);
  const len = Math.round(0.2 * sr);
  for (let i = 0; i < len && start + i < samples.length; i++) {
    const t = i / sr;
    samples[start + i] += amp * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-t * 25);
  }
}

function addSnare(samples, sr, t0, rand, amp) {
  const start = Math.round(t0 * sr);
  const len = Math.round(0.08 * sr);
  for (let i = 0; i < len && start + i < samples.length; i++) {
    const t = i / sr;
    samples[start + i] += amp * rand() * Math.exp(-t * 60);
  }
}

// Silencio o ruido de fondo muy bajo, para probar que no se inventan beats.
export function makeSilence({ seconds, sampleRate = 44100 }) {
  return new Float32Array(Math.floor(seconds * sampleRate));
}

// Codifica muestras mono Float32 como WAV PCM de 16 bits.
export function encodeWav16(samples, sampleRate) {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeTag = (offset, tag) => {
    for (let i = 0; i < 4; i++) view.setUint8(offset + i, tag.charCodeAt(i));
  };

  writeTag(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeTag(8, 'WAVE');
  writeTag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);            // PCM
  view.setUint16(22, 1, true);            // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return buffer;
}
