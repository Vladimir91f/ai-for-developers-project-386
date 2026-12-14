# Календарь звонков

[![hexlet-check](https://github.com/Vladimir91f/ai-for-developers-project-386/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/Vladimir91f/ai-for-developers-project-386/actions)

Сервис записи на встречи: владелец публикует типы встреч и рабочее время, гость
самостоятельно выбирает свободный слот.

Учебный проект Хекслета: <https://ru.hexlet.io/programs/ai-for-developers>
Как это должно работать: <https://files.hexlet.app/a/2ipc5m>

**Демо:** <https://calendar-booking-production-1ce9d9e9.up.railway.app>

## Стек

- **Контракт:** TypeSpec → OpenAPI 3.1
- **Фронтенд:** TypeScript, React, Vite, Mantine, SDK из OpenAPI
- **Бэкенд:** Node.js, TypeScript, Fastify (типы и схемы из OpenAPI)
- **Окружение:** mise (версия Node.js), Git

Подробнее — `ARCHITECTURE.md`.

## Что умеет приложение

Ролей две, и они различны. Аккаунтов и входа нет: и гость, и владелец работают
с сервисом без регистрации.

**Гость.** Открывает страницу записи `/book`, выбирает тип встречи и попадает на
календарь `/book/:eventTypeId`. Там он видит окно на 14 календарных дней,
свободные слоты выбранного типа и форму с именем и email. После записи форма
заменяется подтверждением. Если слот заняли между показом календаря и отправкой
формы, гость получает сообщение о конфликте, обновлённые слоты и может выбрать
другое время.

**Владелец.** Работает в открытом разделе `/admin`:

- `/admin/event-types` — создание, редактирование и удаление типов встреч;
- `/admin/schedule` — недельное рабочее время с несколькими интервалами в дне;
- `/admin/bookings` — предстоящие записи всех типов встреч и отмена записи.

Главная страница `/` — посадочная: она рассказывает о сервисе и ведёт на запись.
Списка типов встреч на ней нет.

Спецификация поведения — `docs/spec.md`, API — `api-contract/README.md`,
термины — `GLOSSARY.md`, решения — `docs/adr/`.

## Установка

```bash
git clone https://github.com/Vladimir91f/ai-for-developers-project-386.git
cd ai-for-developers-project-386
mise install       # Node.js и инструменты проверок из mise.toml
mise run install   # зависимости всех npm-пакетов
```

## Использование

Одна команда из корня репозитория — бэкенд и фронтенд вместе:

```bash
mise run start   # Fastify (http://localhost:3000) + Vite (http://localhost:5173)
```

`Ctrl+C` останавливает оба сервера.

Раздельный запуск (два терминала):

```bash
mise run backend    # контракт + типы/схемы + Fastify (http://localhost:3000)
mise run dev        # контракт + SDK + Vite dev-сервер (http://localhost:5173)
```

Отдельные задачи:

```bash
mise run contract         # TypeSpec -> api-contract/tsp-output/openapi.yaml
mise run client           # OpenAPI -> TypeScript SDK (frontend/src/api/generated)
mise run backend-build    # контракт + типы/схемы + сборка бэкенда (backend/dist)
mise run test             # тесты бэкенда и фронтенда
mise run build            # контракт + SDK + сборка фронтенда и бэкенда
```

Страницы приложения в dev-режиме:

| Адрес                  | Назначение                            |
|------------------------|---------------------------------------|
| `/`                    | Посадочная страница                   |
| `/book`                | Список типов встреч для гостя         |
| `/book/:eventTypeId`   | Календарь и форма записи              |
| `/admin/event-types`   | Управление типами встреч              |
| `/admin/schedule`      | Недельное рабочее время               |
| `/admin/bookings`      | Предстоящие записи и отмена           |

В dev-режиме Vite проксирует `/ping`, `/event-types`, `/bookings` и `/admin` на
`http://127.0.0.1:3000` (см. `frontend/vite.config.ts`). В продакшене фронтенд и
API должны быть на одном origin либо за обратным прокси с теми же путями;
отдельной переменной адреса API у сгенерированного SDK нет.

## Деплой в контейнере

`Dockerfile` собирает фронтенд и бэкенд в один образ. Fastify раздаёт статику и
API на одном origin и слушает порт из переменной окружения `PORT` (по умолчанию
3000). Внешние базы данных не нужны.

```bash
docker build -t booking-calendar .
docker run --rm -p 3000:3000 -e PORT=3000 booking-calendar
```

В контейнере `STATIC_DIR=/app/public`: Fastify отдаёт собранный фронтенд и
SPA-маршруты `/book/*` и `/admin/*`, не перехватывая JSON-запросы API.

### Railway

Деплой идёт из `Dockerfile` по `railway.json`. MCP-сервер Railway подключён в
проектной конфигурации агента: `opencode.json` (OpenCode) и `.mcp.json` (Claude
Code). Сервер — `https://mcp.railway.com`, вход через OAuth, токены и ключи в
репозиторий не коммитятся.

Публичная ссылка: <https://calendar-booking-production-1ce9d9e9.up.railway.app>.
Сервис Railway: проект `calendar-booking`, автодеплой из `main` по `Dockerfile`.

Данные хранятся в памяти контейнера и после перезапуска сервиса сбрасываются до
сида (см. ограничения ниже).

## Ограничения MVP

- **Данные теряются при рестарте.** Типы встреч, рабочее время и записи хранятся
  в памяти процесса бэкенда. После перезапуска остаются только сид-настройки:
  профиль владельца и рабочее время Пн–Пт 09:00–18:00; типов встреч и записей
  нет.
- **Аутентификации нет.** Раздел `/admin` открыт всем, кто знает адрес; роли не
  защищены.
- **Один владелец и один часовой пояс.** Пояс фиксирован — `Europe/Moscow`;
  гости видят время в поясе владельца.
- **Окно записи — 14 календарных дней.** Записаться вне окна или в прошлое
  нельзя.
- **Гость не может отменить запись.** Отмена доступна только владельцу.
- **Уведомлений нет.** Email гостя сохраняется для связи, письма не отправляются.

Эти ограничения — осознанный выбор MVP, а не незавершённая работа; см.
`docs/adr/0001-mvp-bez-autentifikacii.md` и `docs/adr/0002-razdelnye-roli.md`.

## Проверки качества

Один набор проверок для локальной работы и CI:

```bash
mise run check      # формат, линтеры, опечатки, Markdown, типы, тесты, knip,
                    # vacuum, jactionlint+shellcheck, agnix, граф импортов,
                    # контракт, коммиты
mise run fix        # безопасные автофиксы (после — git diff)
mise run hooks      # один раз в клоне: хуки commit-msg, pre-commit, pre-push
mise run security   # OSV-Scanner по lockfile (нужна сеть)
```

Отдельные проверки:

```bash
mise run imports        # граф импортов: циклы, мёртвые файлы, границы пакетов
mise run contract-diff  # ломающие изменения OpenAPI относительно origin/main
mise run commits        # сообщения коммитов по Conventional Commits
```

`commit-msg` проверяет формат сообщения, `pre-commit` — только изменённые файлы
(секреты, формат, линтер, опечатки, Markdown), `pre-push` запускает ту же
`mise run check`, что и CI. Обойти хук при необходимости: `git commit --no-verify`,
`git push --no-verify`; CI такое всё равно отклонит.

CI вызывает `mise run check` в `.github/workflows/quality.yml`; уязвимости
сканируются отдельно по расписанию (`.github/workflows/security.yml`).
Правила для агентов — `AGENTS.md`.

<!-- Добавьте запись asciinema с демонстрацией запуска -->

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл
`.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его,
ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы
обучения с практикой, поддержкой наставников и реальными проектами, которые
остаются в резюме. Этот репозиторий — один из таких проектов.
