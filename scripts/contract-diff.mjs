#!/usr/bin/env node
/**
 * Падает, если контракт OpenAPI стал несовместим с базовой версией.
 *
 * Запуск: `mise run contract-diff` (он же шаг `contract-diff` в `mise run check`).
 * По умолчанию сравнивает с `origin/main`, другой ref можно передать аргументом:
 *   mise run contract-diff -- origin/feature
 *
 * Базовая версия берётся не из `tsp-output/` (он не коммитится), а из
 * `api-contract/main.tsp` в git: файл компилируется тем же компилятором, что и
 * текущий контракт.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractDir = join(root, 'api-contract');
const baseRef = process.argv[2] ?? process.env.CONTRACT_BASE ?? 'origin/main';
const workDir = join(contractDir, '.contract-diff', 'base');
const baseSource = join(workDir, 'main.tsp');
const baseSpec = join(workDir, 'out', 'openapi.yaml');
const currentSpec = join(contractDir, 'tsp-output', 'openapi.yaml');
const tsp = join(contractDir, 'node_modules', '@typespec', 'compiler', 'cmd', 'tsp.js');

function fail(message) {
  console.error(message);
  process.exit(2);
}

let contract;
try {
  contract = execFileSync('git', ['show', `${baseRef}:api-contract/main.tsp`], {
    cwd: root,
    encoding: 'utf8',
  });
} catch {
  fail(
    `Не удалось прочитать api-contract/main.tsp из "${baseRef}". Укажите ref: mise run contract-diff -- <ref>`,
  );
}

if (!existsSync(currentSpec)) {
  fail('Нет текущего контракта: выполните `mise run contract`.');
}
if (!existsSync(tsp)) {
  fail('Нет TypeSpec: выполните `mise run install`.');
}

rmSync(join(contractDir, '.contract-diff'), { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });
writeFileSync(baseSource, contract);

try {
  execFileSync(
    process.execPath,
    [
      tsp,
      'compile',
      baseSource,
      '--emit',
      '@typespec/openapi3',
      '--output-dir',
      join(workDir, 'out'),
    ],
    { cwd: contractDir, stdio: 'inherit' },
  );
} catch {
  fail(`Контракт из "${baseRef}" не компилируется.`);
}

if (!existsSync(baseSpec)) {
  fail(`Компилятор не создал ${baseSpec}.`);
}

let status = 0;
try {
  // oasdiff exits 0 on breaking changes by default: `--fail-on ERR` is what makes
  // it a gate. WARN is left out on purpose — deprecations are not breakage yet.
  execFileSync('oasdiff', ['breaking', '--fail-on', 'ERR', baseSpec, currentSpec], {
    cwd: root,
    stdio: 'inherit',
  });
} catch (error) {
  status = error.status ?? 1;
}

if (status !== 0) {
  console.error(`\nКонтракт ломает существующих клиентов по сравнению с "${baseRef}".`);
}
process.exit(status);
