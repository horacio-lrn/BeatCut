# BeatCut — Fase 0: análisis técnico

Objetivo de esta fase: comprobar qué puede hacer realmente la API de Adobe Premiere Pro (versión 2026, es decir, 26.x) antes de diseñar nada.

## 1. Conclusión principal

**La API oficial de Premiere Pro no permite cortar un clip en un punto temporal concreto de la línea de tiempo.**

- En UXP no existe una operación "razor"/"split" en un tiempo dado. En el foro oficial de desarrolladores, un miembro del equipo de Adobe indicó en septiembre de 2025 que no había ninguna API de razor prevista para la versión 1.0 de UXP, y no se ha dado fecha desde entonces.
- Los changelogs de UXP de las versiones 26.2, 26.3, 26.5 y 27.0 no añaden ninguna operación de corte, de `TrackItem` ni de análisis de audio.
- El DOM de QE (el único que tiene `razor()`) no es API pública ni soportada. En Premiere 26.0.2 hay un reporte de error donde `qeSeq.razor()` no hace nada y no lanza ningún error. La única respuesta de Adobe sugiere llamar al razor de una pista concreta, lo que no cubre el caso de varias pistas. No hay confirmación de que esté corregido.

Por tanto, **un corte "real" en la secuencia actual solo es posible con workarounds que tienen costes importantes**, y hay que elegir cuál usar.

## 2. Opciones para aplicar los cortes

### Opción A — Borrar y reinsertar mitades en la secuencia actual (UXP)
- Tiempo: el clip original se elimina y se vuelven a insertar dos mitades usando puntos de entrada y salida de la fuente.
- Ventajas: usa API pública de UXP. Es lo que más se parece a "APPLY TO TIMELINE".
- Inconvenientes: destructiva. El deshacer (undo) no es limpio. Al reinsertar se pueden perder propiedades del clip original (efectos, keyframes, transiciones, etc.). Este comportamiento está documentado por usuarios y **no está verificado** en esta fase.

### Opción B — DOM de QE (ExtendScript)
- Tiempo: `qeSeq.getVideoTrackAt(i).razor(timecode)`.
- Ventajas: es la única operación de corte real que existe hoy.
- Inconvenientes: no es API pública, Adobe la excluye del roadmap de UXP, y en Premiere 26.0.2 falla en silencio. ExtendScript es tecnología heredada. **Riesgo alto de romperse en cualquier actualización.** No la recomiendo como base.

### Opción C — Generar una secuencia nueva con los cortes ya hechos (recomendada)
- Tiempo: el plugin calcula los cortes, genera un archivo de intercambio (XML de Final Cut o AAF) con los segmentos ya cortados y lo importa como secuencia nueva, por ejemplo "BeatCut – montaje".
- Ventajas: la secuencia original **no se toca**, lo que cumple "mantener la integridad del proyecto original". El resultado son clips reales y editables, no marcadores. Es la vía más estable frente a cambios de versión.
- Inconvenientes: no es "aplicar a la línea de tiempo" en sentido estricto. Hay que verificar que la API permite importar ese archivo de forma programática (no está comprobado). En 26.3 aparece `ProjectConverter.exportAAF`, un punto de partida para la exportación.

## 3. Detección de audio

- En UXP no hay acceso directo a las muestras de audio de la secuencia. Hay que exportar la pista musical a WAV con la API de exportación (`Exporter`) y leer ese archivo.
- **Motor de análisis en JavaScript dentro del panel.** Motivo: UXP no puede pasar parámetros a un proceso externo ni leer su salida. La documentación oficial de `shell.openPath` y `launchProcess` solo permite abrir archivos, sin argumentos y sin captura de salida, con un diálogo de consentimiento en cada lanzamiento. Un motor en Python tendría que comunicarse por archivos intermedios y pediría instalar Python, así que se descarta.
- Consecuencia: la precisión será algo menor que la de librosa, lo que la especificación ya contempla al exigir corrección manual. Para la v1 (BPM y beats principales, sin kicks ni snares) basta con un análisis de energía/flujo espectral y autocorrelación.
- **Pendiente de verificar:** que UXP puede leer un WAV de varios minutos como binario (`ArrayBuffer`) sin problemas de memoria, y que `Exporter` puede generar ese WAV desde el panel.

## 4. Resumen de decisiones

| Tema | Propuesta | Estado |
|---|---|---|
| Plataforma | Windows 11 | Confirmado por el usuario |
| Versión de Premiere | 2026 (26.x) | Confirmado por el usuario |
| Motor de beats | JavaScript dentro del panel UXP (sin dependencias externas) | Decidido. Antes se propuso Python, pero UXP no permite pasar argumentos ni leer la salida de un proceso externo |
| Aplicar cortes | Opción C: secuencia nueva importada desde XML | **Decidido por el usuario** |
| Alcance v1 | AUTO SYNC y STRONG BEATS, BPM y beats, sin CINEMATIC/CUSTOM ni kicks/snares | Confirmado por el usuario |

## 5. Lo que queda por verificar antes de programar

1. Importar un XML de Final Cut como secuencia nueva en el proyecto abierto (Opción C). Verificado por terceros con `app.project.importFiles` en Premiere 26.5.2 (issue #811 de premiere-pro-mcp). Hay que confirmar la ruta equivalente en UXP. Además, el XML duplica el clip fuente en la raíz del proyecto, algo que hay que tener en cuenta en el diseño. `app.openFCPXML` **no** sirve, porque abre un proyecto nuevo.
2. Que UXP pueda ejecutar el motor Python empaquetado (o qué alternativa usar).
3. Que las mitades de la Opción A se reinserten sin pérdida de propiedades, si el usuario elige esa vía.

## 6. Fuentes

- Foro de desarrolladores de Adobe, hilo "Premiere Pro UXP DOM — ETA for programmatic split/razor on timeline".
- Changelog oficial de UXP para Premiere Pro (developer.adobe.com/premiere-pro/uxp/changelog).
- Reporte de error "qeseq razor silently fails in premiere pro 26.0.2" (community.adobe.com).
