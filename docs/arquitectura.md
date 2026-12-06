# BeatCut — Arquitectura (Fase 1)

## 1. Principios

- **Todo en UXP.** Sin procesos externos, sin Python, sin instalaciones adicionales. Solo la API oficial de Premiere Pro.
- **Integridad del proyecto.** La secuencia original no se modifica. El resultado del corte es una secuencia nueva.
- **No simular.** Cada operación de la interfaz debe apoyarse en una llamada real a la API. Lo que no se pueda hacer se muestra como no disponible.
- **Corrección manual siempre posible.** El análisis propone; el usuario ajusta beats y cortes.

## 2. Flujo de datos

```
[Secuencia activa]
   │  pista de audio seleccionada
   ▼
[Exporter (UXP)] ── WAV temporal ──▶ [Lector WAV]
                                        │  Float32 mono
                                        ▼
                              [Motor de análisis (JS)]
                              · envolvente de energía
                              · flujo espectral (FFT)
                              · detección de picos (transitorios)
                              · BPM por autocorrelación
                              · golpes fuertes/débiles
                                        │  lista de beats {t, fuerza}
                                        ▼
                              [Planificador de cortes]
                              · modo (AUTO / STRONG / HALF / DOUBLE)
                              · frecuencia, intensidad, duración mínima
                              · cuantización a fotogramas
                                        │  lista de segmentos {clip, in, out}
                                        ▼
                              [Generador XML (FCP XML)]
                                        │  archivo .xml temporal
                                        ▼
                              [Importador (UXP)] ──▶ nueva secuencia "BeatCut – …"
```

## 3. Módulos

Estructura del repositorio:

```
BeatCut/
├── docs/                     Documentación (análisis, arquitectura, instalación)
├── plugin/                   Plugin UXP
│   ├── manifest.json         Manifiesto UXP (Premiere 26.x)
│   ├── index.html / styles/  Interfaz
│   └── src/
│       ├── host/             Acceso a Premiere: secuencia, pistas, exportación, importación
│       ├── audio/            Lector WAV y análisis (BPM, beats, fuerza)
│       ├── cuts/             Planificador de cortes según modo y parámetros
│       ├── xml/              Generador de FCP XML
│       ├── ui/               Componentes: forma de onda, controles, progreso
│       └── state/            Estado, deshacer/restablecer
├── tests/                    Pruebas unitarias del motor (sin Premiere)
│   ├── fixtures/             WAV sintéticos con BPM conocido
│   └── ...
├── tools/                    Scripts de build y empaquetado
└── .github/workflows/        CI: pruebas, compilación y release
```

Separación clave: **`audio/`, `cuts/` y `xml/` son JavaScript puro y no dependen de Premiere**. Así se pueden probar fuera del host con Node, con WAV sintéticos de BPM conocido. Solo `host/` usa la API de Premiere.

## 4. Contratos entre módulos

- `Beat`: `{ time: number /* segundos */, strength: number /* 0..1 */, bar?: number }`
- `Segment`: `{ sourceClip: string, in: number, out: number, timelineStart: number }`
- Todos los tiempos internos son segundos en `number`. La cuantización a fotogramas se hace solo al generar el XML, según la frecuencia de la secuencia.

## 5. Riesgos y verificaciones pendientes

| Riesgo | Mitigación | Estado |
|---|---|---|
| Importar el XML como secuencia nueva por UXP | Verificar con `project.importFiles` (ruta equivalente a la usada por terceros en 26.5.2) | Pendiente |
| Exportar WAV de la pista desde el panel | Probar `Exporter` en el primer prototipo | Pendiente |
| Leer WAV largos en memoria | Leer por bloques y submuestrear la envolvente; el análisis no necesita el audio completo | Pendiente |
| XML duplica el clip fuente en la raíz | Limpiar la carpeta de importación o agrupar en un bin propio | A diseñar |
| Precisión menor que librosa | Ajuste manual de beats y umbrales | Aceptado |

## 6. Plan de fases siguientes

- **Fase 2 — Motor de beats:** lector WAV, FFT, detección de picos, BPM, con pruebas sobre WAV sintéticos.
- **Fase 3 — Integración:** `host/` (exportar, importar, leer secuencia) y verificación de los pendientes.
- **Fase 4 — Planificador y XML:** modos, cuantización a fotogramas, generador FCP XML con pruebas.
- **Fase 5 — Interfaz:** forma de onda con beats, controles, previsualización, deshacer/restablecer.
- **Fase 6 — Pruebas, empaquetado, CI y release.**
