// Genera un FCP XML (xmeml v5) con la secuencia de cortes, para importarla en Premiere como
// secuencia nueva. Función pura: recibe datos ya calculados y devuelve texto.
//
// Convenciones:
//  - Los tiempos de entrada están en segundos; se convierten a fotogramas de la secuencia.
//  - Pista de vídeo V1: los clips de cada pieza (con sourceStart/sourceEnd en la fuente).
//  - Pista de audio A1: la música completa, para que el montaje quede sincronizado con la canción.

import { escapeXml } from './xml-parse.js';

// Ruta local a URL de archivo, en el formato que usa Premiere (file://localhost/C:/...).
export function toFileUrl(windowsPath) {
  const normalized = windowsPath.replace(/\\/g, '/');
  const encoded = normalized.split('/').map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg))).join('/');
  return `file://localhost/${encoded.replace(/^\//, '')}`;
}

export function buildSequenceXml(spec) {
  const {
    name,
    timebase,            // fotogramas por segundo nominales (24, 25, 30…)
    ntsc = false,        // true para 23,976 / 29,97 / 59,94…
    width = 1920,
    height = 1080,
    sources,             // [{ id, name, pathurl, durationSec }]
    pieces,              // [{ timelineStart, timelineEnd, sourceId, sourceStart, sourceEnd }]
    music = null,        // { name, pathurl, durationSec } o null
  } = spec;

  if (!sources.length) throw new Error('No hay fuentes de vídeo');
  if (!pieces.length) throw new Error('No hay cortes que escribir');

  const fps = ntsc ? (timebase * 1000) / 1001 : timebase;
  const toFrames = (sec) => Math.round(sec * fps);
  const rate = (indent) =>
    `${indent}<rate>\n${indent}  <timebase>${timebase}</timebase>\n${indent}  <ntsc>${ntsc ? 'TRUE' : 'FALSE'}</ntsc>\n${indent}</rate>`;

  const totalSec = Math.max(...pieces.map((p) => p.timelineEnd), music ? music.durationSec : 0);
  const totalFrames = toFrames(totalSec);

  // Cada fuente se declara completa la primera vez y después se referencia por id.
  const declared = new Set();
  const fileXml = (src, indent) => {
    const id = `file-${src.id}`;
    if (declared.has(id)) return `${indent}<file id="${id}"/>`;
    declared.add(id);
    return [
      `${indent}<file id="${id}">`,
      `${indent}  <name>${escapeXml(src.name)}</name>`,
      `${indent}  <pathurl>${escapeXml(src.pathurl)}</pathurl>`,
      rate(`${indent}  `),
      `${indent}  <duration>${toFrames(src.durationSec)}</duration>`,
      `${indent}  <media>`,
      `${indent}    <video>`,
      `${indent}      <samplecharacteristics>`,
      `${indent}        <width>${width}</width>`,
      `${indent}        <height>${height}</height>`,
      `${indent}      </samplecharacteristics>`,
      `${indent}    </video>`,
      `${indent}  </media>`,
      `${indent}</file>`,
    ].join('\n');
  };

  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const videoClips = pieces.map((p, i) => {
    const src = sourceById.get(p.sourceId);
    if (!src) throw new Error(`Pieza que referencia una fuente desconocida: ${p.sourceId}`);
    const start = toFrames(p.timelineStart);
    const end = toFrames(p.timelineEnd);
    const inF = toFrames(p.sourceStart);
    const outF = toFrames(p.sourceEnd);
    return [
      `        <clipitem id="v-${i + 1}">`,
      `          <name>${escapeXml(src.name)}</name>`,
      `          <enabled>TRUE</enabled>`,
      `          <duration>${toFrames(src.durationSec)}</duration>`,
      rate('          '),
      `          <start>${start}</start>`,
      `          <end>${end}</end>`,
      `          <in>${inF}</in>`,
      `          <out>${outF}</out>`,
      fileXml(src, '          '),
      `        </clipitem>`,
    ].join('\n');
  });

  const audioClip = music
    ? [
        `        <clipitem id="a-1">`,
        `          <name>${escapeXml(music.name)}</name>`,
        `          <enabled>TRUE</enabled>`,
        `          <duration>${toFrames(music.durationSec)}</duration>`,
        rate('          '),
        `          <start>0</start>`,
        `          <end>${totalFrames}</end>`,
        `          <in>0</in>`,
        `          <out>${Math.min(totalFrames, toFrames(music.durationSec))}</out>`,
        `          <file id="file-music">`,
        `            <name>${escapeXml(music.name)}</name>`,
        `            <pathurl>${escapeXml(music.pathurl)}</pathurl>`,
        `            <duration>${toFrames(music.durationSec)}</duration>`,
        `            <media>`,
        `              <audio><samplecharacteristics><depth>16</depth><samplerate>44100</samplerate></samplecharacteristics><channelcount>1</channelcount></audio>`,
        `            </media>`,
        `          </file>`,
        `        </clipitem>`,
      ].join('\n')
    : '';

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE xmeml>`,
    `<xmeml version="5">`,
    `  <sequence id="beatcut-sequence">`,
    `    <name>${escapeXml(name)}</name>`,
    `    <duration>${totalFrames}</duration>`,
    rate('    '),
    `    <media>`,
    `      <video>`,
    `        <format>`,
    `          <samplecharacteristics>`,
    `            <width>${width}</width>`,
    `            <height>${height}</height>`,
    `          </samplecharacteristics>`,
    `        </format>`,
    `        <track>`,
    videoClips.join('\n'),
    `        </track>`,
    `      </video>`,
    `      <audio>`,
    `        <track>`,
    audioClip,
    `        </track>`,
    `      </audio>`,
    `    </media>`,
    `  </sequence>`,
    `</xmeml>`,
    ``,
  ].filter((l) => l !== '').join('\n');
}
