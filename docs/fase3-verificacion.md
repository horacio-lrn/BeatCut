# BeatCut — Fase 3: verificación de la integración con Premiere Pro

Este documento separa lo que está **probado con pruebas automáticas** de lo que **depende de Premiere Pro y todavía no se ha ejecutado**. Hasta que se pruebe dentro de Premiere 26.x, cualquier llamada marcada como pendiente puede fallar.

## 1. Probado automáticamente (Node, sin Premiere)

| Módulo | Qué se prueba |
|---|---|
| `audio/wav.js` | Lectura de WAV PCM 16 bits, float 32 bits y rechazo de archivos no válidos |
| `audio/analyze.js` | BPM y beats en pistas sintéticas de 90, 120 y 140 BPM, acentos, silencio |
| `cuts/planner.js` | Modos AUTO SYNC y STRONG BEATS, cuantización a fotogramas, duración mínima, reparto de fuentes con bucle |
| `xml/xml-parse.js` | Parser: elementos, atributos, entidades, XML mal formado |
| `xml/fcpxml-read.js` | Lectura de frecuencia, resolución, archivos y rutas, incluido NTSC |
| `xml/fcpxml-write.js` | Generación de FCP XML: posiciones in/out en fotogramas, duración total, referencias a fuentes |
| `plugin/` | Estructura del manifiesto y de la página del panel |

**Importante:** las pruebas del XML comprueban que el archivo está bien formado y que los fotogramas son coherentes, pero **no comprueban que Premiere lo acepte**.

## 2. Llamadas a la API de Premiere (sin verificar)

Estado de cada llamada en `plugin/src/host/premiere.js`:

| Llamada | Documentación encontrada | Estado |
|---|---|---|
| `require('premierepro')` y `require('uxp')` | Patrón habitual de UXP | Sin verificar en 26.x |
| `ppro.Project.getActiveProject()` | Usado en la API de UXP | Sin verificar |
| `project.getActiveSequence()` | Presente en la referencia de Sequence | Sin verificar la forma exacta de llamarlo |
| `ProjectConverter.exportAsFinalCutProXML(seq, path, suppressUI)` | Documentado desde 26.2 | Documentado, sin ejecutar |
| `storage.localFileSystem.getDataFolder()`, `createFile`, `write` | Patrón habitual de UXP | Sin verificar |
| `storage.localFileSystem.getFileForOpening({types})` | Documentado en UXP (requiere permiso `request`) | Documentado, sin ejecutar |
| Lectura binaria del WAV (`read({format: binary})`) | No encontrado en la documentación consultada | **Pendiente: puede no existir con esa forma** |
| `project.importFiles([xml], true, root, false)` con un XML de secuencia | Verificado por un tercero en Premiere 26.5.2 | Parcialmente verificado |
| `file.nativePath` | No confirmado | Pendiente |

## 3. Supuestos del diseño que hay que comprobar

1. **Duración de las fuentes.** El XML exportado da la duración en fotogramas del archivo. Se asume que está en la misma base de tiempo que la secuencia. Si no es así, los cortes quedarán desfasados.
2. **Solo WAV.** El lector de audio solo entiende WAV. Un MP3 o AAC no funcionará hasta que haya un decodificador.
3. **Permisos.** El manifiesto declara `localFileSystem: "request"`. Puede hacer falta `fullAccess` para leer rutas que Premiere devuelve.
4. **Versión mínima.** `host.minVersion` está en 26.0.0. Las llamadas de exportación usadas son de 26.2 o superiores; la versión mínima real debe ajustarse tras probar.

## 4. Cómo verificarlo (prueba manual)

1. Instalar el plugin con Adobe UXP Developer Tool desde `plugin/manifest.json`.
2. Abrir Premiere Pro 26.x con un proyecto que tenga una secuencia con uno o más clips de vídeo.
3. Abrir el panel BeatCut, elegir un WAV, analizar y previsualizar.
4. Pulsar **Crear secuencia**. Anotar en qué paso falla, si falla, y el mensaje de error.
5. Comprobar que la secuencia original no ha cambiado y que la nueva tiene los cortes en los beats esperados.

Los resultados de esta prueba se registrarán aquí.

## 5. Resultados de la prueba manual

_Pendiente: no se ha ejecutado dentro de Premiere Pro._
