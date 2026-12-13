/**
 * Правила импортов для фронтенда и бэкенда (dependency-cruiser).
 *
 * Запуск: `npm run imports` (он же шаг `imports` в `mise run check`).
 * Пакет стоит в корневом package.json, а не в mise.toml: dependency-cruiser
 * ищет TypeScript в своём окружении, и без локального `typescript` он молча
 * кружит 0 модулей и проходит с кодом 0.
 *
 * Baseline не нужен: правил немного, текущий код их выполняет.
 */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Цикл импортов: модули невозможно загрузить по отдельности и протестировать.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment: 'Файл никто не импортирует: мёртвый код или забытая регистрация.',
      from: {
        orphan: true,
        pathNot: ['\\.d\\.ts$', '\\.(test|spec)\\.tsx?$'],
      },
      to: {},
    },
    {
      name: 'not-to-dev-dep',
      severity: 'error',
      comment: 'Пакет из devDependencies попал в код, который собирается в прод.',
      from: {
        path: '^(frontend|backend)/src/',
        pathNot: ['\\.(test|spec)\\.(ts|tsx)$', '/api/generated/', '/src/test/'],
      },
      to: {
        dependencyTypes: ['npm-dev'],
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'no-frontend-to-backend',
      severity: 'error',
      comment: 'Фронтенд и бэкенд — отдельные пакеты: связь только через контракт OpenAPI.',
      from: { path: '^frontend' },
      to: { path: '^backend' },
    },
    {
      name: 'no-backend-to-frontend',
      severity: 'error',
      comment: 'Бэкенд не зависит от фронтенда.',
      from: { path: '^backend' },
      to: { path: '^frontend' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^(frontend|backend)/dist/|/api/generated/)' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
