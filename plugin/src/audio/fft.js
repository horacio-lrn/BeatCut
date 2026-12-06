// FFT compleja radix-2 iterativa, in-place. El tamaño debe ser potencia de 2.
// Se precalculan las tablas de twiddle y de inversión de bits para reutilizarlas por frame.

export function createFFT(n) {
  if (!Number.isInteger(Math.log2(n))) throw new Error('El tamaño de la FFT debe ser potencia de 2');

  const half = n / 2;
  const twiddleRe = new Float64Array(half);
  const twiddleIm = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    const angle = (2 * Math.PI * k) / n;
    twiddleRe[k] = Math.cos(angle);
    twiddleIm[k] = -Math.sin(angle);
  }

  const bitRev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    bitRev[i] = r;
  }

  return function transform(re, im) {
    for (let i = 0; i < n; i++) {
      const j = bitRev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }

    for (let size = 2; size <= n; size *= 2) {
      const h = size / 2;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let j = 0; j < h; j++) {
          const a = start + j;
          const b = a + h;
          const wr = twiddleRe[j * step];
          const wi = twiddleIm[j * step];
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  };
}
