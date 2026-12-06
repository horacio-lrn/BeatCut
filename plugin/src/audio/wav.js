// Lector de WAV en JavaScript puro (sin dependencias).
// Soporta PCM de 8/16/24/32 bits, float de 32/64 bits y WAVE_FORMAT_EXTENSIBLE.
// Devuelve siempre audio mono en Float32Array, con valores entre -1 y 1.

const FORMAT_PCM = 1;
const FORMAT_FLOAT = 3;
const FORMAT_EXTENSIBLE = 0xfffe;

export function parseWav(buffer) {
  const view = new DataView(buffer);
  const tag = (offset) =>
    String.fromCharCode(...new Uint8Array(buffer, offset, 4));

  if (buffer.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
    throw new Error('El archivo no es un WAV válido');
  }

  let fmt = null;
  let data = null;
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;

    if (id === 'fmt ') {
      let format = view.getUint16(body, true);
      if (format === FORMAT_EXTENSIBLE) {
        // El formato real está en el subformato GUID, cuyos dos primeros bytes son el código.
        format = view.getUint16(body + 24, true);
      }
      fmt = {
        format,
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
        bits: view.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      data = { offset: body, size: Math.min(size, buffer.byteLength - body) };
    }

    offset = body + size + (size & 1); // los trozos van alineados a 2 bytes
  }

  if (!fmt) throw new Error('WAV sin cabecera fmt');
  if (!data) throw new Error('WAV sin datos de audio');
  if (fmt.channels < 1) throw new Error('WAV con 0 canales');

  const samples = decodeSamples(view, data, fmt);
  return { sampleRate: fmt.sampleRate, channels: fmt.channels, samples: downmixToMono(samples, fmt.channels) };
}

function decodeSamples(view, data, fmt) {
  const bytesPerSample = fmt.bits / 8;
  const count = Math.floor(data.size / bytesPerSample);
  const out = new Float32Array(count);

  const isFloat = fmt.format === FORMAT_FLOAT;
  if (!isFloat && fmt.format !== FORMAT_PCM) {
    throw new Error(`Formato WAV no soportado (código ${fmt.format})`);
  }

  for (let i = 0; i < count; i++) {
    const p = data.offset + i * bytesPerSample;
    if (isFloat && fmt.bits === 32) out[i] = view.getFloat32(p, true);
    else if (isFloat && fmt.bits === 64) out[i] = view.getFloat64(p, true);
    else if (fmt.bits === 8) out[i] = (view.getUint8(p) - 128) / 128;
    else if (fmt.bits === 16) out[i] = view.getInt16(p, true) / 32768;
    else if (fmt.bits === 24) {
      let v = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getUint8(p + 2) << 16);
      if (v & 0x800000) v -= 0x1000000; // extensión de signo
      out[i] = v / 8388608;
    } else if (fmt.bits === 32) out[i] = view.getInt32(p, true) / 2147483648;
    else throw new Error(`Profundidad de bits no soportada: ${fmt.bits}`);
  }
  return out;
}

function downmixToMono(interleaved, channels) {
  if (channels === 1) return interleaved;
  const frames = Math.floor(interleaved.length / channels);
  const mono = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += interleaved[f * channels + c];
    mono[f] = sum / channels;
  }
  return mono;
}
