// Controlador de la interfaz: une los módulos de audio, cortes, XML y el host de Premiere.

import { parseWav } from '../audio/wav.js';
import { analyzeAudio, DEFAULTS as ANALYSIS_DEFAULTS } from '../audio/analyze.js';
import { planCuts, assignSources, MODES } from '../cuts/planner.js';
import { buildSequenceXml, toFileUrl } from '../xml/fcpxml-write.js';
import * as host from '../host/premiere.js';
import { drawWaveform } from './waveform.js';

const $ = (id) => document.getElementById(id);
const el = {
  pick: $('btn-pick'),
  analyze: $('btn-analyze'),
  preview: $('btn-preview'),
  apply: $('btn-apply'),
  reset: $('btn-reset'),
  audioName: $('audio-name'),
  bpm: $('bpm'),
  beatInfo: $('beat-info'),
  planInfo: $('plan-info'),
  status: $('status'),
  progress: $('progress'),
  progressBar: $('progress-bar'),
  wave: $('wave'),
  mode: $('mode'),
  every: $('every'),
  minStrength: $('min-strength'),
  minStrengthVal: $('min-strength-val'),
  sensitivity: $('sensitivity'),
  sensVal: $('sens-val'),
  minDuration: $('min-duration'),
};

const state = {
  audio: null,        // { name, nativePath, samples, sampleRate, duration }
  analysis: null,     // resultado de analyzeAudio
  plan: null,         // resultado de planCuts
  busy: false,
};

function status(msg, isError = false) {
  el.status.textContent = msg;
  el.status.classList.toggle('error', isError);
}

function setBusy(busy, msg) {
  state.busy = busy;
  el.progress.classList.toggle('hidden', !busy);
  el.progressBar.style.width = busy ? '100%' : '0';
  for (const b of [el.pick, el.analyze, el.preview, el.apply, el.reset]) b.disabled = busy;
  if (msg) status(msg);
  if (!busy) refreshButtons();
}

function refreshButtons() {
  el.analyze.disabled = !state.audio || state.busy;
  el.preview.disabled = !state.analysis || state.busy;
  el.apply.disabled = !state.plan || state.busy;
}

// Permite que la interfaz se pinte antes de un cálculo pesado.
const nextFrame = () => new Promise((r) => setTimeout(r, 30));

// --- Controles ---------------------------------------------------------------

el.minStrength.addEventListener('input', () => {
  el.minStrengthVal.textContent = Number(el.minStrength.value).toFixed(2);
  invalidatePlan();
});
el.sensitivity.addEventListener('input', () => {
  el.sensVal.textContent = Number(el.sensitivity.value).toFixed(2);
  if (state.audio) analyzeCurrent(); // la sensibilidad cambia qué beats son fuertes
});
for (const c of [el.mode, el.every, el.minDuration]) c.addEventListener('change', invalidatePlan);

function invalidatePlan() {
  state.plan = null;
  el.planInfo.textContent = '';
  if (state.analysis) drawWaveform(el.wave, { ...state.analysis, cuts: [] });
  refreshButtons();
}

function currentPlanOptions(fps) {
  return {
    mode: el.mode.value === 'STRONG_BEATS' ? MODES.STRONG_BEATS : MODES.AUTO_SYNC,
    every: Number(el.every.value),
    minStrength: Number(el.minStrength.value),
    minDuration: Math.max(0.1, Number(el.minDuration.value) || 0.25),
    frameRate: fps,
    duration: state.analysis.duration,
    start: 0,
  };
}

// --- Música ------------------------------------------------------------------

el.pick.addEventListener('click', async () => {
  try {
    setBusy(true, 'Leyendo archivo…');
    const picked = await host.pickAudioFile();
    if (!picked) return status('Selección cancelada.');
    const wav = parseWav(picked.arrayBuffer);
    state.audio = {
      name: picked.name,
      nativePath: picked.nativePath,
      samples: wav.samples,
      sampleRate: wav.sampleRate,
      duration: wav.samples.length / wav.sampleRate,
    };
    el.audioName.textContent = `${picked.name} · ${state.audio.duration.toFixed(1)} s`;
    state.analysis = null;
    state.plan = null;
    status('Archivo cargado. Pulsa Analizar.');
  } catch (err) {
    status(`No se pudo leer el archivo: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
});

el.analyze.addEventListener('click', analyzeCurrent);

async function analyzeCurrent() {
  if (!state.audio) return;
  try {
    setBusy(true, 'Analizando…');
    await nextFrame();
    const sensitivity = Number(el.sensitivity.value);
    state.analysis = analyzeAudio(state.audio.samples, state.audio.sampleRate, {
      ...ANALYSIS_DEFAULTS,
      strongThreshold: sensitivity,
    });
    state.plan = null;

    const { analysis } = state;
    el.bpm.textContent = analysis.bpm ? `${analysis.bpm.toFixed(1)} BPM` : 'sin tempo';
    el.beatInfo.textContent = `${analysis.beats.length} beats · ${analysis.beats.filter((b) => b.strong).length} fuertes`;
    drawWaveform(el.wave, { ...analysis, cuts: [] });
    status(analysis.bpm ? 'Análisis listo. Revisa los beats y previsualiza los cortes.' : 'No se detectó un ritmo estable.');
  } catch (err) {
    status(`Error al analizar: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
}

// --- Cortes ------------------------------------------------------------------

el.preview.addEventListener('click', async () => {
  if (!state.analysis) return;
  try {
    setBusy(true, 'Calculando cortes…');
    await nextFrame();
    const fps = state.plan?.fps ?? (await currentFps());
    state.plan = { ...planCuts(state.analysis.beats, currentPlanOptions(fps)), fps };
    drawWaveform(el.wave, { ...state.analysis, cuts: state.plan.cuts });
    el.planInfo.textContent = `${state.plan.segments.length} planos · ${state.plan.cuts.length} cortes a ${fps.toFixed(2)} fps`;
    status('Vista previa lista. Pulsa Crear secuencia para generarla en Premiere.');
  } catch (err) {
    status(`No se pudieron calcular los cortes: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
});

// FPS de la secuencia activa, leídos de Premiere.
async function currentFps() {
  const ctx = await host.getActiveContext();
  const info = await host.readActiveSequence(ctx);
  return info.fps;
}

el.apply.addEventListener('click', async () => {
  if (!state.plan || !state.audio) return;
  try {
    setBusy(true, 'Leyendo la secuencia activa…');
    const ctx = await host.getActiveContext();
    const info = await host.readActiveSequence(ctx);

    if (info.videoFiles.length === 0) {
      throw new Error('La secuencia activa no tiene clips de vídeo que cortar');
    }
    if (info.fps !== state.plan.fps) {
      // La previsualización se calculó con otra frecuencia: se recalcula con la actual.
      state.plan = { ...planCuts(state.analysis.beats, currentPlanOptions(info.fps)), fps: info.fps };
    }

    const sources = info.videoFiles.map((f, i) => {
      if (!(f.durationFrames > 0)) throw new Error(`El archivo ${f.name} no tiene duración válida`);
      return { id: `s${i}`, name: f.name, pathurl: f.pathurl, durationSec: f.durationFrames / info.fps };
    });

    setBusy(true, 'Generando secuencia…');
    const pieces = assignSources(state.plan.segments, sources);
    const xml = buildSequenceXml({
      name: `BeatCut · ${info.name}`,
      timebase: info.timebase,
      ntsc: info.ntsc,
      width: info.width,
      height: info.height,
      sources,
      pieces,
      music: {
        name: state.audio.name,
        pathurl: toFileUrl(state.audio.nativePath),
        durationSec: state.audio.duration,
      },
    });

    setBusy(true, 'Importando en Premiere…');
    await host.importSequenceXml(ctx, xml, `beatcut-${Date.now()}.xml`);
    status(`Secuencia creada: ${pieces.length} piezas. La secuencia original no se ha modificado.`);
  } catch (err) {
    status(`No se pudo crear la secuencia: ${err.message}`, true);
  } finally {
    setBusy(false);
  }
});

// --- Restablecer -------------------------------------------------------------

el.reset.addEventListener('click', () => {
  state.audio = null;
  state.analysis = null;
  state.plan = null;
  el.audioName.textContent = 'Ningún archivo seleccionado';
  el.bpm.textContent = '— BPM';
  el.beatInfo.textContent = '';
  el.planInfo.textContent = '';
  const ctx = el.wave.getContext('2d');
  ctx.clearRect(0, 0, el.wave.width, el.wave.height);
  status('Restablecido.');
  refreshButtons();
});

refreshButtons();
