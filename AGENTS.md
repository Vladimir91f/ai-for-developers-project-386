# Правила для AI-агентов

## Проект

Календарь встреч из трёх npm-пакетов: TypeSpec-контракт (`api-contract/`),
React + Vite фронтенд (`frontend/`), Fastify бэкенд (`backend/`). Node.js и все
инструменты проверок ставятся через mise из `mise.toml`.

## Установка и запуск

| Команда | Что делает |
| --- | --- |
| `mise run install` | ставит зависимости во все npm-пакеты |
| `mise run dev` | собирает SDK и запускает фронтенд |
| `mise run backend` | генерирует типы и запускает бэкенд |
| `mise run test` | тесты бэкенда |
| `mise run build` | собирает контракт, фронтенд и бэкенд |

## Проверки

Одна команда запускает всё, что проверяет репозиторий:

```bash
mise run check
```

Она собирает контракт, генерирует SDK и типы, затем запускает линтеры, форматтер,
проверку Markdown, проверку типов, тесты, knip, vacuum, jactionlint, agnix, граф
импортов, совместимость контракта и проверку сообщений коммитов. Изменение готово
только когда `mise run check` завершилась с кодом 0. CI
(`.github/workflows/quality.yml`) вызывает ровно эту задачу, поэтому расхождения
между локальной проверкой и CI нет.

Быстрые автофиксы:

```bash
mise run fix
```

После неё просмотрите `git diff`: форматтер, Markdown и спеллчекер правят файлы
сами.

Хуки в клоне ставятся один раз:

```bash
mise run hooks
```

Отдельные проверки, если нужно запустить одну:

| Команда | Что проверяет |
| --- | --- |
| `mise run imports` | граф импортов: циклы, мёртвые файлы, dev-зависимости в прод-коде, импорты между пакетами |
| `mise run contract-diff` | ломающие изменения OpenAPI относительно `origin/main` |
| `mise run commits` | сообщения коммитов по Conventional Commits |
| `mise run security` | уязвимости в lockfile (нужна сеть) |

## Сообщения коммитов

Коммиты пишутся по Conventional Commits: `type(scope): описание`, например
`feat(backend): добавить эндпоинт бронирования`. Разрешённые типы задаёт
`@commitlint/config-conventional` в `commitlint.config.mjs`. Сообщение проверяет
хук `commit-msg`, а диапазон коммитов — шаг `commits` в `mise run check`, поэтому
`git commit --no-verify` не поможет: CI отклонит такой коммит.

## Контракт — источник истины

Сначала меняется `api-contract/main.tsp`, затем генерируется всё остальное:

```bash
mise run contract          # main.tsp -> api-contract/tsp-output/openapi.yaml
mise run client            # OpenAPI -> SDK фронтенда
mise run backend-generate  # OpenAPI -> типы и JSON Schema бэкенда
```

## Генерируемые файлы

Эти файлы создаются инструментами. Их не редактируют руками и не коммитят:

- `api-contract/tsp-output/` — результат `tsp compile`;
- `frontend/src/api/generated/` — SDK из OpenAPI;
- `backend/src/api/generated/` — типы и JSON Schema из OpenAPI.

Правка в них будет потеряна при следующей генерации. Меняйте `main.tsp`,
конфигурацию `openapi-ts.config.ts` или скрипты генерации.

## Линт-правила

Не отключайте правило линтера, чтобы «прошло». Если правило мешает по делу:

- исключение узкое: один путь и одно правило, а не каталог и не весь линтер;
- рядом указана причина и дата пересмотра;
- решение принимает человек, а не агент.

Для уязвимостей исключение живёт в `osv-scanner.toml` и обязано иметь
`reason` и `effectiveUntil`: после этой даты `mise run security` снова падает.
