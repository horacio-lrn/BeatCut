import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseXml, child, childText, descendants } from '../plugin/src/xml/xml-parse.js';
import { readSequenceExport, pathurlToWindowsPath } from '../plugin/src/xml/fcpxml-read.js';
import { buildSequenceXml, toFileUrl } from '../plugin/src/xml/fcpxml-write.js';

// Export de secuencia con la estructura de xmeml que usa Premiere (simplificada).
const EXPORT_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5">
  <sequence id="seq-1">
    <name>Mi secuencia &amp; prueba</name>
    <duration>500</duration>
    <rate><timebase>25</timebase><ntsc>FALSE</ntsc></rate>
    <media>
      <video>
        <format><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></format>
        <track>
          <clipitem id="c1">
            <name>plano1.mp4</name>
            <duration>300</duration>
            <file id="f1">
              <name>plano1.mp4</name>
              <pathurl>file://localhost/C%3a/Videos/plano1.mp4</pathurl>
              <duration>300</duration>
              <media><video><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></video></media>
            </file>
          </clipitem>
          <clipitem id="c2">
            <name>plano1.mp4</name>
            <file id="f1"/>
          </clipitem>
        </track>
      </video>
      <audio>
        <track>
          <clipitem id="a1">
            <name>cancion.wav</name>
            <file id="f2">
              <name>cancion.wav</name>
              <pathurl>file://localhost/C%3a/Musica/cancion.wav</pathurl>
              <duration>2000</duration>
              <media><audio/></media>
            </file>
          </clipitem>
        </track>
      </audio>
    </media>
  </sequence>
</xmeml>`;

test('el parser lee elementos, atributos y entidades', () => {
  const root = parseXml('<a x="1"><b>uno &amp; dos</b><c/></a>');
  const a = child(root, 'a');
  assert.equal(a.attrs.x, '1');
  assert.equal(childText(a, 'b'), 'uno & dos');
  assert.equal(descendants(a, 'c').length, 1);
});

test('el parser rechaza XML mal formado', () => {
  assert.throws(() => parseXml('<a><b></a>'), /mal formado/);
  assert.throws(() => parseXml('<a>'), /sin cerrar/);
});

test('lee frecuencia, resolución, nombre y archivos de la exportación', () => {
  const info = readSequenceExport(EXPORT_SAMPLE);
  assert.equal(info.name, 'Mi secuencia & prueba');
  assert.equal(info.timebase, 25);
  assert.equal(info.fps, 25);
  assert.equal(info.width, 1920);
  assert.equal(info.height, 1080);
  assert.equal(info.videoFiles.length, 1, 'el archivo repetido se cuenta una sola vez');
  assert.equal(info.videoFiles[0].durationFrames, 300);
  assert.equal(info.audioOnlyFiles.length, 1);
  assert.equal(info.audioOnlyFiles[0].name, 'cancion.wav');
});

test('ntsc ajusta los fotogramas por segundo reales', () => {
  const xml = EXPORT_SAMPLE.replace('<ntsc>FALSE</ntsc>', '<ntsc>TRUE</ntsc>').replace('<timebase>25</timebase>', '<timebase>30</timebase>');
  const info = readSequenceExport(xml);
  assert.ok(Math.abs(info.fps - 29.97) < 0.01);
});

test('convierte pathurl de Premiere a ruta de Windows y de vuelta', () => {
  assert.equal(pathurlToWindowsPath('file://localhost/C%3a/Videos/plano1.mp4'), 'C:\\Videos\\plano1.mp4');
  assert.equal(pathurlToWindowsPath('file:///D:/Mi%20musica/tema.wav'), 'D:\\Mi musica\\tema.wav');
  assert.equal(toFileUrl('C:\\Mi musica\\tema.wav'), 'file://localhost/C:/Mi%20musica/tema.wav');
});

test('el XML generado tiene la duración y los fotogramas de in/out correctos', () => {
  const xml = buildSequenceXml({
    name: 'BeatCut – montaje',
    timebase: 25,
    sources: [{ id: 'a', name: 'plano1.mp4', pathurl: toFileUrl('C:\\Videos\\plano1.mp4'), durationSec: 10 }],
    pieces: [
      { timelineStart: 0, timelineEnd: 1, sourceId: 'a', sourceStart: 2, sourceEnd: 3 },
      { timelineStart: 1, timelineEnd: 2.5, sourceId: 'a', sourceStart: 3, sourceEnd: 4.5 },
    ],
    music: { name: 'cancion.wav', pathurl: toFileUrl('C:\\Musica\\cancion.wav'), durationSec: 2.5 },
  });

  const root = parseXml(xml);
  const clips = descendants(root, 'clipitem').filter((c) => c.attrs.id.startsWith('v-'));
  assert.equal(clips.length, 2);

  const frames = (c, tag) => Number(childText(c, tag));
  assert.equal(frames(clips[0], 'start'), 0);
  assert.equal(frames(clips[0], 'end'), 25);
  assert.equal(frames(clips[0], 'in'), 50);
  assert.equal(frames(clips[0], 'out'), 75);
  assert.equal(frames(clips[1], 'start'), 25);
  assert.equal(frames(clips[1], 'end'), 63);
  assert.equal(frames(clips[1], 'out'), 113);

  // Duración total de la secuencia = 2,5 s a 25 fps.
  assert.equal(Number(childText(child(child(root, 'xmeml'), 'sequence'), 'duration')), 63);
});

test('la fuente se declara completa una vez y después se referencia por id', () => {
  const xml = buildSequenceXml({
    name: 'x',
    timebase: 25,
    sources: [{ id: 'a', name: 'a.mp4', pathurl: 'file://localhost/C:/a.mp4', durationSec: 10 }],
    pieces: [
      { timelineStart: 0, timelineEnd: 1, sourceId: 'a', sourceStart: 0, sourceEnd: 1 },
      { timelineStart: 1, timelineEnd: 2, sourceId: 'a', sourceStart: 1, sourceEnd: 2 },
    ],
  });
  assert.equal((xml.match(/<pathurl>/g) || []).length, 1);
  assert.equal((xml.match(/<file id="file-a"\/>/g) || []).length, 1);
});

test('el XML generado se puede volver a leer con el mismo parser', () => {
  const xml = buildSequenceXml({
    name: 'Montaje & más',
    timebase: 24,
    ntsc: false,
    sources: [{ id: 'a', name: 'a.mp4', pathurl: 'file://localhost/C:/a.mp4', durationSec: 5 }],
    pieces: [{ timelineStart: 0, timelineEnd: 2, sourceId: 'a', sourceStart: 0, sourceEnd: 2 }],
  });
  const info = readSequenceExport(xml);
  assert.equal(info.name, 'Montaje & más');
  assert.equal(info.timebase, 24);
});

test('rechaza piezas que referencian fuentes inexistentes', () => {
  assert.throws(
    () =>
      buildSequenceXml({
        name: 'x',
        timebase: 25,
        sources: [{ id: 'a', name: 'a', pathurl: 'file://localhost/C:/a', durationSec: 1 }],
        pieces: [{ timelineStart: 0, timelineEnd: 1, sourceId: 'zzz', sourceStart: 0, sourceEnd: 1 }],
      }),
    /fuente desconocida/,
  );
});
