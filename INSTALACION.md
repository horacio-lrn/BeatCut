# Instalación de BeatCut

> **Estado actual:** BeatCut todavía no es instalable en Premiere Pro. El panel de la interfaz se implementará en la Fase 5, y el paquete de instalación se generará después. Esta guía describe el proceso previsto y se actualizará cuando exista un build real.

## Requisitos

- Windows 11.
- Adobe Premiere Pro 2026 (versión 26.x o superior).
- Adobe UXP Developer Tool (UDT), la herramienta oficial de Adobe para cargar e instalar plugins UXP.

## Opción 1: instalar un build descargado (previsto)

Cuando haya releases:

1. Ve a la sección **Releases** del repositorio en GitHub y descarga el archivo `beatcut-<versión>.zip`.
2. Descomprímelo en una carpeta de tu equipo.
3. Abre **Adobe UXP Developer Tool**.
4. Añade el plugin desde el archivo `manifest.json` de la carpeta descomprimida y cárgalo.
5. Abre Premiere Pro y busca BeatCut en el menú de **Plugins** (o en **Ventana**, según la versión).

> Los pasos exactos de UDT y el formato de instalación (carpeta o paquete `.ccx`) se confirmarán en la Fase 5, al tener el panel funcionando.

## Opción 2: desarrollo desde el código fuente

Para probar el motor de detección sin Premiere:

```bash
git clone https://github.com/horacio-lrn/BeatCut.git
cd BeatCut
npm test
```

Requisito: Node.js 18 o superior. Las pruebas usan audio sintético y no necesitan Premiere.

## Problemas frecuentes

- **Premiere no muestra el plugin:** comprueba que la versión de Premiere sea la 26.x o superior y que el plugin esté cargado en UDT.
- **Las pruebas fallan:** asegúrate de tener Node.js 18 o superior (`node --version`).

## Desinstalar

Quita el plugin desde UDT. Si lo instalaste como paquete, también puedes desinstalarlo desde Creative Cloud. Esta sección se confirmará en la Fase 5.
