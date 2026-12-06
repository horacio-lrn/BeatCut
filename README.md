# BeatCut

Plugin para Adobe Premiere Pro (Windows, versión 2026) que analiza una pista musical, detecta sus beats y crea cortes de vídeo sincronizados con el ritmo.

## Estado

**Plugin en fase de prueba.** Hay un build instalable (zip con el manifiesto UXP), pero la integración con Premiere Pro todavía no se ha ejecutado dentro del programa.

- ✅ Fase 0: análisis técnico de la API de Premiere Pro — [`docs/fase0-analisis-tecnico.md`](docs/fase0-analisis-tecnico.md)
- ✅ Fase 1: arquitectura — [`docs/arquitectura.md`](docs/arquitectura.md)
- ✅ Fase 2: motor de beats (BPM, beats, fuerza), probado con pistas sintéticas
- 🔄 Fase 3: integración con Premiere Pro — código escrito, **pendiente de prueba en Premiere** ([`docs/fase3-verificacion.md`](docs/fase3-verificacion.md))
- ✅ Fase 4: planificador de cortes y generador de FCP XML, probados automáticamente
- ✅ Fase 5: panel UXP con controles, forma de onda y previsualización
- 🔄 Fase 6: empaquetado y CI (build en cada push, release en cada tag `v*`)

Para instalarlo, consulta [`INSTALACION.md`](INSTALACION.md).

## Desarrollo

Requisitos: Node.js 18 o superior.

```bash
npm test
```

Las pruebas no necesitan Premiere: usan WAV sintéticos de BPM conocido.

## Limitaciones conocidas

- Solo tempo constante. El tempo variable está previsto para una fase posterior.
- La detección no se ha probado todavía con música real; la precisión final se valorará con pistas reales.
- Un patrón con acentos en los beats impares puede hacer que se detecte la mitad del tempo. La heurística de cobertura reduce el caso, pero el ajuste manual de BPM seguirá siendo necesario.

## Licencia

Pendiente de definir.
