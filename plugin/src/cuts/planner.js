// Planificador de cortes: convierte beats en límites de corte y segmentos.
// Función pura, sin dependencias de Premiere.
//
// Modos de la v1:
//   AUTO_SYNC    corta en cada beat (o cada N beats, según `every`).
//   STRONG_BEATS corta solo en los beats fuertes.
// Los demás modos (HALF/DOUBLE TIME, CINEMATIC, CUSTOM) quedan para fases posteriores.

export const MODES = Object.freeze({
  AUTO_SYNC: 'AUTO_SYNC',
  STRONG_BEATS: 'STRONG_BEATS',
});

export const DEFAULT_PLAN_OPTIONS = Object.freeze({
  mode: MODES.AUTO_SYNC,
  every: 1,             // en AUTO_SYNC: cortar cada N beats (1, 2, 4 u 8)
  minStrength: 0,       // intensidad: beats con fuerza inferior se ignoran (0..1)
  minDuration: 0.25,    // segundos; ningún segmento debe ser más corto
  frameRate: 25,        // fotogramas por segundo de la secuencia destino
  start: 0,             // inicio del montaje en segundos
  end: null,            // fin del montaje; por defecto, la duración de la pista
});

// Devuelve { boundaries, segments, cuts } con tiempos cuantizados a fotogramas.
// `boundaries` incluye inicio y fin; `segments` son intervalos [start, end) entre límites;
// `cuts` son los límites internos (sin inicio ni fin).
export function planCuts(beats, options = {}) {
  const o = { ...DEFAULT_PLAN_OPTIONS, ...options };
  const end = o.end ?? o.duration ?? (beats.length ? beats[beats.length - 1].time : o.start);
  if (!(end > o.start)) return { boundaries: [o.start, o.start], segments: [], cuts: [] };

  const quantize = (t) => Math.round(t * o.frameRate) / o.frameRate;

  // 1. Seleccionar candidatos según el modo.
  let candidates = beats
    .map((b, index) => ({ ...b, index }))
    .filter((b) => b.time > o.start && b.time < end && b.strength >= o.minStrength);

  if (o.mode === MODES.STRONG_BEATS) {
    candidates = candidates.filter((b) => b.strong);
  } else {
    const every = Math.max(1, Math.round(o.every));
    // Se usa el índice dentro de la rejilla completa para que los cortes sigan los compases.
    candidates = candidates.filter((b) => b.index % every === 0);
  }

  // 2. Cuantizar a fotogramas y aplicar la duración mínima de forma greedy.
  const boundaries = [o.start];
  for (const b of candidates) {
    const t = quantize(b.time);
    const last = boundaries[boundaries.length - 1];
    if (t - last >= o.minDuration && end - t >= 0) boundaries.push(t);
  }

  // 3. El último segmento también debe respetar el mínimo: si es demasiado corto, se fusiona.
  const endQ = quantize(end);
  while (boundaries.length > 1 && endQ - boundaries[boundaries.length - 1] < o.minDuration) {
    boundaries.pop();
  }
  boundaries.push(endQ);

  const segments = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    segments.push({ start: boundaries[i], end: boundaries[i + 1] });
  }
  return { boundaries, segments, cuts: boundaries.slice(1, -1) };
}

// Reparte el material de origen entre los segmentos, sin alterar la sincronización.
// Cada segmento toma material de una fuente en turno rotativo. Si la fuente se agota antes de
// completar el segmento, el resto se toma del principio de la misma fuente (bucle), dividiendo
// el segmento en trozos contiguos. Así la duración en la línea de tiempo no cambia.
// `sources` es una lista de { id, durationSec }.
// Devuelve piezas { timelineStart, timelineEnd, sourceId, sourceStart, sourceEnd }.
export function assignSources(segments, sources) {
  if (sources.length === 0) throw new Error('No hay fuentes de vídeo para asignar');
  for (const s of sources) {
    if (!(s.durationSec > 0)) throw new Error(`La fuente ${s.id} no tiene duración válida`);
  }

  const pointer = new Map(sources.map((s) => [s.id, 0]));
  const pieces = [];

  segments.forEach((seg, i) => {
    const src = sources[i % sources.length];
    let t = seg.start;
    while (t < seg.end - 1e-9) {
      let ptr = pointer.get(src.id);
      if (ptr >= src.durationSec - 1e-9) ptr = 0; // la fuente se agotó: bucle

      const take = Math.min(seg.end - t, src.durationSec - ptr);
      pieces.push({
        timelineStart: t,
        timelineEnd: t + take,
        sourceId: src.id,
        sourceStart: ptr,
        sourceEnd: ptr + take,
      });
      pointer.set(src.id, ptr + take);
      t += take;
    }
  });
  return pieces;
}
