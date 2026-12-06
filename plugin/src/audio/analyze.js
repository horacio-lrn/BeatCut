// Análisis de tempo y beats a partir de audio mono.
//
// 1. Envolvente de onsets: flujo espectral positivo entre frames consecutivos.
// 2. Tempo y fase: búsqueda conjunta sobre BPM candidatos y fase, puntuando
//    la envolvente en las posiciones de la rejilla (peine).
// 3. Beats: rejilla de tempo constante, ajustada a picos locales de la envolvente.
//
// v1: tempo constante. El tempo variable queda para una fase posterior.

import { createFFT } from './fft.js';

export const DEFAULTS = {
  frameSize: 1024,
  hopSize: 512,
  minBpm: 60,
  maxBpm: 200,
  bpmStep: 0.1,
  phaseStep: 0.25,      // en frames
  strongThreshold: 0.5, // un beat es fuerte si su fuerza >= umbral * fuerza máxima
  snapRadius: 1,        // en frames, para ajustar cada beat a su pico local
};

// Bandas de frecuencia (Hz) para el flujo espectral. Cada banda se normaliza por su propio
// máximo antes de sumarse: sin esto, el ruido de la caja (banda ancha) tapa al bombo.
const BANDS_HZ = [0, 150, 500, 2000, 22050];

// Envolvente de onsets. Devuelve Float32Array normalizado a [0, 1] y su frame rate.
export function computeOnsetEnvelope(samples, sampleRate, options = {}) {
  const { frameSize, hopSize } = { ...DEFAULTS, ...options };
  const fft = createFFT(frameSize);
  const bins = frameSize / 2;
  const binHz = sampleRate / frameSize;

  // Límites de cada banda en índices de bin.
  const edges = BANDS_HZ.map((hz) => Math.min(bins, Math.round(hz / binHz)));
  const bandCount = edges.length - 1;

  const window = new Float64Array(frameSize);
  for (let i = 0; i < frameSize; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameSize - 1)); // Hann
  }

  const frameCount = Math.max(0, Math.floor((samples.length - frameSize) / hopSize) + 1);
  const bandFlux = Array.from({ length: bandCount }, () => new Float64Array(frameCount));
  const re = new Float64Array(frameSize);
  const im = new Float64Array(frameSize);
  let prev = new Float64Array(bins);
  let curr = new Float64Array(bins);

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSize;
    for (let i = 0; i < frameSize; i++) {
      re[i] = samples[start + i] * window[i];
      im[i] = 0;
    }
    fft(re, im);

    for (let b = 0; b < bandCount; b++) {
      let flux = 0;
      for (let k = edges[b]; k < edges[b + 1]; k++) {
        // Compresión logarítmica: reduce el peso de los picos muy altos frente a los transitorios suaves.
        curr[k] = Math.log(1 + 100 * Math.hypot(re[k], im[k]));
        const diff = curr[k] - prev[k];
        if (diff > 0) flux += diff;
      }
      bandFlux[b][f] = flux;
    }
    [prev, curr] = [curr, prev];
  }

  // Normalización por banda y suma.
  const envelope = new Float32Array(frameCount);
  for (let b = 0; b < bandCount; b++) {
    let max = 0;
    for (let f = 0; f < frameCount; f++) if (bandFlux[b][f] > max) max = bandFlux[b][f];
    if (max === 0) continue;
    for (let f = 0; f < frameCount; f++) envelope[f] += bandFlux[b][f] / max;
  }

  let max = 0;
  for (let f = 0; f < frameCount; f++) if (envelope[f] > max) max = envelope[f];
  if (max > 0) for (let f = 0; f < frameCount; f++) envelope[f] /= max;

  return { envelope, frameRate: sampleRate / hopSize };
}

// Busca el tempo y la fase que mejor encajan con la envolvente.
// Devuelve null si no hay suficiente energía para estimar un ritmo.
export function estimateTempo(envelope, frameRate, options = {}) {
  const { minBpm, maxBpm, bpmStep, phaseStep } = { ...DEFAULTS, ...options };
  const n = envelope.length;
  if (n === 0) return null;

  // Mejor fase y puntuación para cada BPM candidato.
  const perBpm = new Map();
  for (let bpm = minBpm; bpm <= maxBpm + 1e-9; bpm += bpmStep) {
    const period = (60 * frameRate) / bpm; // en frames
    if (n < period * 4) continue; // mínimo cuatro beats

    let bestForBpm = { score: -Infinity, phase: 0 };
    for (let phase = 0; phase < period; phase += phaseStep) {
      let sum = 0;
      let count = 0;
      for (let t = phase; t < n; t += period) {
        sum += envelope[Math.round(t)];
        count++;
      }
      const score = sum / count;
      if (score > bestForBpm.score) bestForBpm = { score, phase };
    }
    perBpm.set(key(bpm), { bpm, ...bestForBpm });
  }

  if (perBpm.size === 0) return null;

  let top = null;
  for (const entry of perBpm.values()) {
    if (!top || entry.score > top.score) top = entry;
  }
  if (top.score <= 0) return null;

  // Un patrón con acentos en los beats impares puntúa más alto a la mitad del tempo,
  // porque la rejilla lenta acierta los acentos y deja sin explicar los golpes débiles.
  // Entre el candidato ganador, su doble y su mitad, se elige el que explica más picos
  // de la envolvente (cobertura). Ante empate se prefiere el tempo más rápido.
  const peaks = findPeaks(envelope, 0.15);
  let chosen = null;
  for (const cand of [top, perBpm.get(key(top.bpm * 2)), perBpm.get(key(top.bpm / 2))]) {
    if (!cand) continue;
    const cov = coverage(peaks, cand.bpm, cand.phase, frameRate, envelope.length);
    const current = chosen ? chosen.cov : -Infinity;
    if (!chosen || cov > current + 0.05 || (Math.abs(cov - current) <= 0.05 && cand.bpm > chosen.bpm)) {
      chosen = { ...cand, cov };
    }
  }
  return chosen;
}

// Índices de los máximos locales de la envolvente por encima de un umbral.
function findPeaks(envelope, threshold) {
  const peaks = [];
  for (let i = 1; i < envelope.length - 1; i++) {
    if (envelope[i] >= threshold && envelope[i] >= envelope[i - 1] && envelope[i] > envelope[i + 1]) {
      peaks.push(i);
    }
  }
  return peaks;
}

// F-medida entre cobertura (picos explicados por la rejilla) y precisión (puntos de la
// rejilla que caen sobre un pico). La cobertura sola empata con los múltiplos del tempo,
// porque una rejilla doble contiene todos los picos; la precisión penaliza esos puntos extra.
function coverage(peaks, bpm, phase, frameRate, frameCount) {
  if (peaks.length === 0) return 0;
  const period = (60 * frameRate) / bpm;
  const tol = 1.5;

  let covered = 0;
  for (const p of peaks) {
    const k = Math.round((p - phase) / period);
    if (Math.abs(p - (phase + k * period)) <= tol) covered++;
  }
  const recall = covered / peaks.length;

  let hits = 0;
  let points = 0;
  for (let t = phase; t < frameCount; t += period) {
    points++;
    const idx = Math.round(t);
    let near = false;
    for (let d = -2; d <= 2 && !near; d++) {
      const j = idx + d;
      if (j >= 0 && j < frameCount && peaks.includes(j)) near = true;
    }
    if (near) hits++;
  }
  const precision = points > 0 ? hits / points : 0;
  if (recall + precision === 0) return 0;
  return (2 * recall * precision) / (recall + precision);
}

// Clave estable para el mapa de BPM (evita errores de coma flotante).
function key(bpm) {
  return Math.round(bpm * 10);
}

// Rejilla de beats con tempo constante, ajustada a picos locales de la envolvente.
export function analyzeAudio(samples, sampleRate, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const { envelope, frameRate } = computeOnsetEnvelope(samples, sampleRate, opts);
  const duration = samples.length / sampleRate;

  const tempo = estimateTempo(envelope, frameRate, opts);
  if (!tempo) {
    return { bpm: null, duration, frameRate, beats: [], envelope };
  }

  const period = (60 * frameRate) / tempo.bpm;
  const beats = [];
  let maxStrength = 0;

  for (let t = tempo.phase; t < envelope.length; t += period) {
    const center = Math.round(t);
    // Ajuste al pico local, sin salirse del radio configurado.
    let best = center;
    for (let d = -opts.snapRadius; d <= opts.snapRadius; d++) {
      const idx = center + d;
      if (idx >= 0 && idx < envelope.length && envelope[idx] > envelope[best]) best = idx;
    }
    const strength = envelope[best];
    if (strength > maxStrength) maxStrength = strength;
    beats.push({ time: best / frameRate, strength });
  }

  for (const beat of beats) {
    beat.strong = beat.strength >= opts.strongThreshold * maxStrength;
  }

  return {
    bpm: tempo.bpm,
    phase: tempo.phase / frameRate,
    duration,
    frameRate,
    beats,
    envelope,
  };
}
