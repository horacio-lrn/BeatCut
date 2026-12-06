// Dibuja la envolvente de la pista, los beats detectados y los cortes previstos.

export function drawWaveform(canvas, { envelope, duration, beats, cuts }) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!envelope || !envelope.length || !(duration > 0)) return;

  const pxPerSec = w / duration;
  const mid = h / 2;

  // Envolvente como barras simétricas.
  ctx.fillStyle = '#3a3f4d';
  const step = Math.max(1, Math.floor(envelope.length / w));
  for (let x = 0; x < w; x++) {
    const i = Math.min(envelope.length - 1, x * step);
    const v = envelope[i];
    const bar = Math.max(1, v * (h * 0.42));
    ctx.fillRect(x, mid - bar, 1, bar * 2);
  }

  // Beats: línea corta arriba; los fuertes, más altas y en otro color.
  for (const b of beats) {
    const x = b.time * pxPerSec;
    ctx.fillStyle = b.strong ? '#3dd6c6' : '#2b6e68';
    const len = b.strong ? 14 : 8;
    ctx.fillRect(x, 0, 1.5, len);
  }

  // Cortes previstos: líneas verticales de color de acento.
  ctx.fillStyle = '#7c5cff';
  for (const t of cuts) {
    ctx.fillRect(t * pxPerSec, 0, 1, h);
  }
}
