# Правила для AI-агентов

## Проект

- `api-contract/` — TypeSpec -> OpenAPI 3.1, источник истины для API.
- `frontend/` — React 19, Vite, Mantine; SDK генерируется из OpenAPI.
- `backend/` — Fastify 5; типы и JSON Schema генерируются из OpenAPI.
- Корневой `package.json` — только инструменты проверок, без workspaces.

Команды запуска и сборки — в `README.md` и README пакетов. Готовность изменения:
`mise run check` (CI вызывает эту же задачу). Автофиксы — `mise run fix`, хуки
ставятся `mise run hooks`.

## Что неочевидно из кода

- Меняется только `api-contract/main.tsp`; `api-contract/tsp-output/`,
  `frontend/src/api/generated/` и `backend/src/api/generated/` генерируются
  и в git не попадают. Прямые `npm`-команды требуют собранного контракта.
  `mise run check` также падает на breaking changes контракта относительно
  `origin/main`.
- `npm test` в `backend/` перечисляет файлы явно: новый `test/*.test.ts` не
  запустится в `mise run check`, пока его не добавить в скрипт. Один файл:
  `npx tsx --test test/health.test.ts` из `backend/`. Фронтенд проверяется
  Vitest (`npm --prefix frontend test`), файлы `*.test.tsx` находятся рядом
  с кодом.
- Vite проксирует `/ping`, `/event-types`, `/bookings` и `/admin`; новый префикс
  эндпоинта требует записи в `frontend/vite.config.ts` — SDK ходит на тот же
  origin.
- `mise run imports` падает на циклы, неподключённые файлы, devDeps в прод-коде
  и импорты между `frontend` и `backend`.
- Фронтенд: `verbatimModuleSyntax` и `erasableSyntaxOnly` — типы через
  `import type`, без `enum`.
- Коммиты — Conventional Commits (`type(scope): описание`). `--no-verify`
  не поможет: CI отклонит.
- Не отключать правила линтеров. Исключения — точечные, с причиной и датой;
  в `osv-scanner.toml` обязательны `reason` и `effectiveUntil`.
- `.github/workflows/hexlet-check.yml` не редактировать и не удалять.

Этот файл проверяет `agnix`, поэтому после его правки нужен `mise run check`.

## Agent skills

### Issue tracker

Issues живут в GitHub Issues, операции через `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Пять стандартных labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` в корне, ADR в `docs/adr/`. See `docs/agents/domain.md`.
