# Instalación de BeatCut

> **Aviso:** BeatCut es un plugin en fase de prueba. Las partes que dependen de Premiere Pro no se han ejecutado todavía dentro del programa. Consulta [`docs/fase3-verificacion.md`](docs/fase3-verificacion.md) para ver qué está verificado y qué no.

## Requisitos

- Windows 11.
- Adobe Premiere Pro 2026 (versión 26.x).
- Adobe UXP Developer Tool (UDT), la herramienta oficial de Adobe para cargar plugins UXP.
- Un archivo de música en formato **WAV** (los MP3 y AAC no son compatibles en esta versión).

## Opción 1: instalar un build descargado

1. Ve a la sección **Releases** del repositorio y descarga `beatcut-<versión>.zip`. En cada push a `main` también hay un build de prueba en la pestaña **Actions**, en el artefacto `beatcut-build`.
2. Descomprime el zip en una carpeta de tu equipo, por ejemplo `C:\BeatCut\`.
3. Abre **Adobe UXP Developer Tool**.
4. Pulsa **Add Plugin** y selecciona el archivo `manifest.json` de la carpeta `beatcut`.
5. Pulsa **Load** en el plugin.
6. Abre Premiere Pro. El panel **BeatCut** debería aparecer en **Ventana → Extensiones** (la ruta exacta puede variar según la versión).

> Si UDT no permite cargar el plugin o Premiere no muestra el panel, anota el mensaje de error y revisa la sección de problemas frecuentes.

## Uso básico

1. Abre una secuencia en Premiere con uno o más clips de vídeo.
2. En el panel BeatCut, pulsa **Elegir WAV…** y selecciona la canción.
3. Pulsa **Analizar**. Revisa los beats en la forma de onda.
4. Elige el modo de corte y pulsa **Previsualizar**.
5. Pulsa **Crear secuencia**. BeatCut añade una secuencia nueva al proyecto con los cortes. La secuencia original no se modifica.

## Desarrollo desde el código fuente

```bash
git clone https://github.com/horacio-lrn/BeatCut.git
cd BeatCut
npm test
```

Requisito: Node.js 18 o superior. Las pruebas no necesitan Premiere.

## Problemas frecuentes

- **UDT muestra "Plugin Load Failed" y "No applications are connected to the service":** UDT no ve Premiere Pro. Haz esto en orden:
  1. Abre **Premiere Pro 2026 (26.x)** y deja el proyecto abierto **antes** de pulsar Load en UDT.
  2. Si la versión de Premiere lo permite, activa el modo desarrollador de UXP en sus preferencias. Adobe lo indica en su FAQ de UXP, pero no he podido confirmar dónde está en tu versión.
  3. Actualiza Premiere Pro y UXP Developer Tool a la última versión.
  4. Si sigue sin conectar, desactiva temporalmente el firewall o el antivirus y prueba de nuevo.
  5. Como último recurso, reinstala UXP Developer Tool.
- **UDT dice "Host Application specified is not available":** igual que el caso anterior: Premiere debe estar abierto y en marcha.
- **Premiere no muestra el panel:** comprueba que la versión sea 26.x y que el plugin esté cargado en UDT.
- **"No hay clips de vídeo que cortar":** la secuencia activa debe tener al menos un clip de vídeo.
- **"La secuencia activa no tiene…" o errores de exportación:** anota el mensaje completo; es información necesaria para la fase de prueba.
- **Las pruebas fallan:** revisa que tengas Node.js 18 o superior (`node --version`).

## Desinstalar

Quita el plugin desde UDT. Las secuencias que BeatCut haya creado siguen en el proyecto: elimínalas a mano desde Premiere si no las quieres.
