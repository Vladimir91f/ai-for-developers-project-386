# API Contract

Единый источник истины для API: TypeSpec → OpenAPI 3.1 → кодогенерация клиента (фронтенд) и типов/схем (бэкенд).

## Требования

- mise (<https://mise.jdx.dev>) — версия Node.js задаётся в `../mise.toml`.

## Команды

```bash
mise install              # поставить Node.js из mise.toml (однократно)
mise run contract         # из корня репозитория: собрать контракт
```

Или напрямую в этой папке (Node 24 подхватывается через mise):

```bash
npm install        # зависимости
npm run compile    # tsp compile . -> tsp-output/openapi.yaml
npm run watch      # пересборка при изменении
```

## Структура

- `main.tsp` — описание сервиса и эндпоинтов.
- `tspconfig.yaml` — эмиттер OpenAPI 3.1, выход в `tsp-output/`.
- `tsp-output/openapi.yaml` — сгенерированный контракт (в git не коммитится, генерируется сборкой).

## Текущие эндпоинты

| Метод | Путь    | Описание                  |
|-------|---------|---------------------------|
| GET   | `/ping` | Проверка доступности API  |
