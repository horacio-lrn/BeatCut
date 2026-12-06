import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

test('el manifiesto UXP tiene los campos obligatorios', () => {
  assert.equal(manifest.manifestVersion, 5);
  assert.match(manifest.id, /^[a-z0-9.-]+$/);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.host.app, 'premierepro');
  assert.match(manifest.host.minVersion, /^\d+\.\d+\.\d+$/);
});

test('el manifiesto declara un panel y su página principal existe', () => {
  const panel = manifest.entrypoints.find((e) => e.type === 'panel');
  assert.ok(panel, 'debe haber un entrypoint de tipo panel');
  assert.equal(manifest.main, 'index.html');
  assert.ok(existsSync(join(root, manifest.main)), 'index.html debe existir');
});

test('todos los scripts y hojas de estilo referenciados existen', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => !p.startsWith('http'));
  assert.ok(refs.length >= 2);
  for (const ref of refs) {
    assert.ok(existsSync(join(root, ref)), `falta ${ref}`);
  }
});

test('los permisos solicitados son los que el plugin usa', () => {
  assert.ok(manifest.requiredPermissions?.localFileSystem, 'se necesita acceso a archivos para leer el WAV');
});
