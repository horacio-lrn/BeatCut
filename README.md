# BeatCut

Plugin para Adobe Premiere Pro (Windows, versión 2026) que analiza una pista musical, detecta sus beats y crea cortes de vídeo sincronizados con el ritmo.

## Estado

**En desarrollo — Fase 2 (motor de detección de beats).**

- ✅ Fase 0: análisis técnico de la API de Premiere Pro — [`docs/fase0-analisis-tecnico.md`](docs/fase0-analisis-tecnico.md)
- ✅ Fase 1: arquitectura — [`docs/arquitectura.md`](docs/arquitectura.md)
- 🔄 Fase 2: motor de beats en JavaScript (BPM y beats de tempo constante, con pruebas sintéticas)
- ⏳ Fase 3: integración con Premiere Pro (exportar audio, generar secuencia nueva)
- ⏳ Fase 4: planificador de cortes y generador de XML
- ⏳ Fase 5: interfaz del panel
- ⏳ Fase 6: empaquetado instalable y release

Aún no hay un plugin instalable. Los builds de prueba se generarán cuando exista el panel (Fase 5). Mientras tanto, consulta [`INSTALACION.md`](INSTALACION.md) para ver el proceso previsto.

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
