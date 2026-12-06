// Capa de integración con Premiere Pro (UXP). Es el único módulo que usa la API del host.
//
// Estrategia (ver docs/fase0-analisis-tecnico.md):
//  1. Leer la secuencia activa exportándola a FCP XML (ProjectConverter, desde 26.2).
//  2. Generar un FCP XML nuevo con los cortes, fuera de este módulo (módulos xml/ y cuts/).
//  3. Importar ese XML como secuencia nueva en el proyecto abierto (project.importFiles).
//
// La secuencia original no se modifica nunca.
//
// PENDIENTE DE VERIFICAR EN PREMIERE 26.x (no comprobado en esta fase):
//  - require('premierepro') / require('uxp') y los nombres exactos de las clases.
//  - ProjectConverter.exportAsFinalCutProXML(sequence, path, suppressUI).
//  - storage.localFileSystem: getDataFolder, createFile, getFileForOpening, read en binario.
//  - project.importFiles([xml], suppressUI, targetBin, asStills) con un XML de secuencia.

import { readSequenceExport, pathurlToWindowsPath } from '../xml/fcpxml-read.js';

const ppro = require('premierepro');
const { storage } = require('uxp');

// Obtiene el proyecto y la secuencia activa.
export async function getActiveContext() {
  const project = await ppro.Project.getActiveProject();
  if (!project) throw new Error('No hay ningún proyecto abierto');
  const sequence = await project.getActiveSequence();
  if (!sequence) throw new Error('Abre una secuencia en Premiere Pro');
  return { project, sequence };
}

// Exporta la secuencia activa a FCP XML y devuelve su contenido ya leído.
export async function readActiveSequence(ctx) {
  const dataFolder = await storage.localFileSystem.getDataFolder();
  const exportFile = await dataFolder.createFile('beatcut-origen.xml', { overwrite: true });

  const ok = await ppro.ProjectConverter.exportAsFinalCutProXML(ctx.sequence, exportFile.nativePath, true);
  if (!ok) throw new Error('Premiere no pudo exportar la secuencia a FCP XML');

  const text = await exportFile.read();
  return readSequenceExport(text);
}

// Pide al usuario un archivo WAV con la pista musical.
// Devuelve { name, nativePath, arrayBuffer }.
export async function pickAudioFile() {
  const file = await storage.localFileSystem.getFileForOpening({ types: ['wav'] });
  if (!file) return null;
  const arrayBuffer = await file.read({ format: storage.formats.binary });
  return { name: file.name, nativePath: file.nativePath, arrayBuffer };
}

// Escribe el FCP XML generado y lo importa como secuencia nueva en el proyecto.
export async function importSequenceXml(ctx, xmlText, fileName) {
  const dataFolder = await storage.localFileSystem.getDataFolder();
  const file = await dataFolder.createFile(fileName, { overwrite: true });
  await file.write(xmlText);

  const root = await ctx.project.getRootItem();
  const ok = await ctx.project.importFiles([file.nativePath], true, root, false);
  if (ok === false) throw new Error('Premiere no pudo importar la secuencia generada');
  return file.nativePath;
}

// Convierte una pathurl de Premiere a ruta de Windows para el XML de salida.
export { pathurlToWindowsPath };
