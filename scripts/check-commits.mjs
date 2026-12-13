#!/usr/bin/env node
/**
 * Проверяет сообщения коммитов по Conventional Commits.
 *
 * Запуск: `mise run commits` (он же шаг `commits` в `mise run check`).
 * По умолчанию сравнивает с `origin/main`, другой ref можно передать аргументом:
 *   mise run commits -- origin/feature
 *
 * Если ref не найден или новых коммитов нет, проверка ничего не делает и
 * завершается успешно: в свежем клоне и в CI с неполной историей это норма.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseRef = process.argv[2] ?? process.env.COMMIT_BASE ?? 'origin/main';

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

try {
  git(['rev-parse', '--verify', '--quiet', baseRef]);
} catch {
  console.log(`commitlint: ref "${baseRef}" не найден, проверка сообщений коммитов пропущена`);
  process.exit(0);
}

if (git(['rev-list', '--count', `${baseRef}..HEAD`]) === '0') {
  console.log(`commitlint: новых коммитов относительно ${baseRef} нет`);
  process.exit(0);
}

const cli = join(root, 'node_modules', '@commitlint', 'cli', 'cli.js');
const result = spawnSync(process.execPath, [cli, '--from', baseRef, '--to', 'HEAD'], {
  cwd: root,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
