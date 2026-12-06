// Lee el FCP XML que exporta Premiere para la secuencia activa y extrae lo necesario:
// frecuencia de fotogramas, resolución, y los archivos de vídeo y audio con su duración.
// Función pura: recibe el texto XML y devuelve datos.

import { parseXml, child, childText, descendants } from './xml-parse.js';

export function readSequenceExport(xmlText) {
  const root = parseXml(xmlText);
  const xmeml = child(root, 'xmeml') ?? root.children.find((c) => c.tag === 'xmeml');
  if (!xmeml) throw new Error('El archivo no es un FCP XML de Premiere (falta <xmeml>)');

  const sequence = child(xmeml, 'sequence');
  if (!sequence) throw new Error('El FCP XML no contiene ninguna secuencia');

  const rate = child(sequence, 'rate');
  const timebase = Number(childText(rate, 'timebase'));
  const ntsc = (childText(rate, 'ntsc') || '').toUpperCase() === 'TRUE';
  if (!(timebase > 0)) throw new Error('No se pudo leer la frecuencia de fotogramas');

  const sampleChars = descendants(sequence, 'samplecharacteristics')[0];
  const width = Number(childText(sampleChars, 'width')) || 1920;
  const height = Number(childText(sampleChars, 'height')) || 1080;

  // Archivos únicos por ruta. Un mismo archivo puede aparecer varias veces en la secuencia.
  const files = new Map();
  for (const f of descendants(sequence, 'file')) {
    const pathurl = childText(f, 'pathurl');
    if (!pathurl) continue; // referencias por id, ya declaradas antes
    if (files.has(pathurl)) continue;

    const media = child(f, 'media');
    const hasVideo = !!(media && child(media, 'video'));
    const hasAudio = !!(media && child(media, 'audio'));
    const duration = Number(childText(f, 'duration')) || 0;

    files.set(pathurl, {
      name: childText(f, 'name') || pathurl,
      pathurl,
      durationFrames: duration,
      hasVideo,
      hasAudio,
    });
  }

  const list = [...files.values()];
  const timebaseFps = ntsc ? (timebase * 1000) / 1001 : timebase;
  return {
    name: childText(sequence, 'name') || 'Secuencia',
    timebase,
    ntsc,
    fps: timebaseFps,
    width,
    height,
    videoFiles: list.filter((f) => f.hasVideo),
    audioOnlyFiles: list.filter((f) => f.hasAudio && !f.hasVideo),
  };
}

// Ruta de Windows a partir de pathurl ("file://localhost/C%3a/Users/…" o "file:///C:/…").
export function pathurlToWindowsPath(pathurl) {
  let p = pathurl.replace(/^file:\/\/(localhost)?\//i, '');
  p = decodeURIComponent(p);
  p = p.replace(/^([A-Za-z]):/, '$1:');
  return p.replace(/\//g, '\\');
}
