# Атомарная проверка пересечения интервалов в памяти Node.js

Research по тикету [#8](https://github.com/Vladimir91f/ai-for-developers-project-386/issues/8).
Питает модель данных [#9](https://github.com/Vladimir91f/ai-for-developers-project-386/issues/9).

Контекст: Fastify 5, TypeScript, хранилище в памяти процесса, правило
«интервалы `[start, end)` активных броней не пересекаются, встык можно»,
конфликт — `409 SLOT_TAKEN`.

Все эксперименты в этом файле реально выполнены на Node.js `v24.23.0` +
Fastify `5.12.8`; таблица результатов — в разделе «Эксперименты».

---

## TL;DR

1. Node.js исполняет JS в одном потоке, колбэк доводится до конца без
   переключений. Значит **любая синхронная функция — уже критическая секция**.
   Проверка + вставка внутри одной синхронной функции атомарны по построению,
   без мьютексов и зависимостей.
2. Гонка появляется ровно в одном месте: `await` между чтением состояния и его
   изменением. `await` по спеке превращает остаток функции в отдельную
   job-задачу и возвращает управление вызывающему — в этот зазор влезает другой
   запрос.
3. Отсюда два рабочих решения: (а) держать check+insert синхронными —
   рекомендуем по умолчанию; (б) если секция обязана быть асинхронной (позже
   появится внешнее хранилище, `fs`, сеть) — обернуть её в mutex/очередь.
4. Тестовая ловушка: `Promise.all` из N `app.inject` **не обязательно** ловит
   регрессию. Microtask-зазор между запросами не наблюдается — микрозадачи
   вычищаются до возврата в event loop. Гонка видна только если `await` ждёт
   макрозадачу (таймер, I/O) или если запросы принудительно сведены в одну
   точку барьером.
5. Стабильный тест: (а) прямой вызов функции хранилища через `Promise.all` —
   детерминированный, без Fastify; (б) HTTP-тест с барьером в `preHandler` и
   инвариантом «ровно один `201`, ровно одна активная бронь».

---

## 1. Модель исполнения: один поток, run-to-completion

Node.js: «despite the fact that a single JavaScript thread is used by default» —
[The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).
Колбэки исполняются на event loop по одному; пока поток занят колбэком одного
клиента, запросы других клиентов не обрабатываются — [Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
(«While a thread is blocked working on behalf of one client, it cannot handle
requests from any other clients»).

`process.nextTick()`-очередь «полностью вычищается после того, как текущая
операция на стеке JavaScript выполнится до конца, и до того, как event loop
получит возможность продолжить» — [process.nextTick](https://nodejs.org/api/process.html#processnexttickcallback-args)
(«fully drained after the current operation on the JavaScript stack runs to
completion and before the event loop is allowed to continue»).

Следствие №1: между двумя инструкциями синхронного кода не может выполниться
код другого запроса. Нет вытеснения, нет параллельного доступа к массиву
`bookings`, нет нужды в атомарных операциях.

### Задачи и микрозадачи

V8 (движок, который исполняет JS в Node.js), «Faster async functions and promises»:

> «Tasks handle events like I/O and timers, and execute one at a time. Microtasks
> implement deferred execution for async / await and promises, and execute at the
> end of each task. The microtask queue is always emptied before execution returns
> to the event loop.» — [v8.dev/blog/fast-async](https://v8.dev/blog/fast-async)

Node.js подтверждает разделение очередей: «The `process.nextTick()` queue is
always processed before the microtask queue within each turn of the Node.js event
loop» — [queueMicrotask](https://nodejs.org/api/globals.html#queuemicrotaskcallback).

Это ключ к пониманию того, почему гонка «то видна, то нет» (см. §4): микрозадачи
вычищаются _в конце каждой задачи_, до того как event loop вернётся к I/O.

---

## 2. Точное место, где возникает interleaving: `await`

По спецификации ECMAScript `Await`:

> `Await ( arg )` … 1. Let `promise` be ? PromiseResolve(%Promise%, `arg`). …
> Let `onFulfilled` be CreateBuiltinFunction(`fulfilledClosure`, …) … 7. Perform
> `PerformPromiseThen(promise, onFulfilled, onRejected)`. 8. Return ?
> `RunCallerContext(~empty~)`.
> — [ECMA-262, Await](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#await)

То есть на `await`:

1. продолжение функции регистрируется как реакция на промис
   (`PerformPromiseThen`), а `PerformPromiseThen` для уже выполненного промиса
   делает `HostEnqueuePromiseJob(...)` — [ECMA-262, PerformPromiseThen](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-performpromisethen);
2. управление **немедленно** возвращается вызывающему (`RunCallerContext`).

Job запускается только тогда, когда стек пуст:

> «A Job is an Abstract Closure with no parameters that initiates an ECMAScript
> computation when no other ECMAScript computation is currently in progress. …
> when there is no running context in the agent for which the job is scheduled and
> that agent's execution context stack is empty, the implementation must … Invoke
> the Job Abstract Closure.»
> — [ECMA-262, Jobs and Host Operations to Enqueue Jobs](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-jobs)

Практически: **каждый `await` — это точка, где обработчик другого запроса может
получить управление**. Всё, что было до `await`, уже прочитало состояние; всё,
что после, увидит мир, изменившийся за время ожидания.

### Как это выглядит в коде

```ts
// backend/src/store/bookings.ts — НЕПРАВИЛЬНО
async function createIfFree(booking: Booking): Promise<Booking | null> {
  const conflict = await findConflict(booking); // (1) прочитали состояние
  if (conflict) return null;
  await persist(booking); // (2) await -> окно для второго запроса
  return booking;
}
```

Запрос A: (1) конфликтов нет → (2) `await`, управление уходит в event loop.
Запрос B: (1) конфликтов всё ещё нет (A ничего не записал) → (2) `await`.
A возобновляется и вставляет. B возобновляется и вставляет. Итог: две
пересекающиеся брони, два `201`.

Заметьте: «безобидный» `await Promise.resolve()` внутри `findConflict` уже создаёт
гонку — `await` всегда отдаёт управление, независимо от того, готов ли промис (он
ставит job в очередь микрозадач). Проверено прямым вызовом: §5, сценарий 6 — три
успешные вставки. В HTTP-тесте эта же гонка может остаться незамеченной из-за
границ макрозадач — §4.

### Где это в Fastify

Fastify не сериализует запросы и не добавляет никакой блокировки: в
[`lib/handle-request.js`](https://github.com/fastify/fastify/blob/main/lib/handle-request.js)
после валидации и хуков просто вызывается обработчик маршрута —

```js
result = context.handler(request, reply);
```

— и, если вернулся thenable, он оборачивается (`wrapThenable`). Никакой очереди,
никакого мьютекса: **на каждый запрос — свой независимый promise chain**, и все
они живут в одном event loop. Каждый HTTP-запрос приходит отдельным событием
`'request'` сервера — [Node.js http `'request'`](https://nodejs.org/api/http.html#event-request).

Важная деталь про разбор тела: тело читается потоком, а `readEverythingElse` в
[light-my-request](https://github.com/fastify/light-my-request/blob/main/lib/request.js)
доставляет его через `setImmediate`. Значит для `POST` с телом старт обработчика
откладывается на отдельную макрозадачу. Это влияет на тесты — §4.

---

## 3. Рабочие паттерны

### 3.1. Синхронная критическая секция (рекомендуется)

Пока данные в памяти — единственный нужный примитив. Check+insert в одной
синхронной функции, без `await`:

```ts
// backend/src/store/bookings.ts
export interface Booking {
  id: string;
  /** Начало интервала, мс от epoch (включительно). */
  startMs: number;
  /** Конец интервала, мс от epoch (не включается). */
  endMs: number;
}

/** Пересечение полуинтервалов [start, end); встык (a.endMs === b.startMs) — не пересечение. */
function overlaps(a: Booking, b: Booking): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export class BookingStore {
  readonly #bookings: Booking[] = [];

  /**
   * Атомарно: проверка конфликта и вставка не содержат await,
   * поэтому не могут быть разделены другим запросом.
   */
  createIfFree(booking: Booking): 'ok' | 'conflict' {
    if (this.#bookings.some((existing) => overlaps(existing, booking))) {
      return 'conflict';
    }
    this.#bookings.push(booking);
    return 'ok';
  }

  snapshot(): readonly Booking[] {
    return [...this.#bookings];
  }
}
```

Обработчик остаётся `async` — это ничему не мешает, потому что `await` стоит
_до_ критической секции (или его нет вовсе):

```ts
app.post('/bookings', async (request, reply) => {
  const parsed = parseBooking(request.body); // синхронно/до секции
  if (store.createIfFree(parsed) === 'conflict') {
    return reply.code(409).send({ code: 'SLOT_TAKEN' });
  }
  return reply.code(201).send(parsed);
});
```

Ограничения:

- секция обязана оставаться синхронной. Любой `await` (логгер с async-транспортом,
  `fs`, `setTimeout`, внешний сервис) возвращает гонку;
- работает только внутри одного процесса. `node:cluster` — это отдельные
  процессы, у каждого своя память («Clusters of Node.js processes can be used to
  run multiple instances of Node.js…» — [node:cluster](https://nodejs.org/api/cluster.html));
  `worker_threads` — отдельные изоляты, память не разделяется;
- секция должна быть короткой: пока она выполняется, весь сервер стоит
  ([Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)).
  Линейный поиск по массиву броней на MVP — нормально; при десятках тысяч
  записей — сортированный массив + бинарный поиск, но всё так же синхронно.

### 3.2. Mutex

Нужен, если секция вынужденно асинхронна: `await` на `fs`, таймере, будущей БД.
Минимальная реализация без зависимостей (проверена, §5):

```ts
// backend/src/lib/mutex.ts
export type Releaser = () => void;

export class Mutex {
  #locked = false;
  readonly #waiters: Array<(release: Releaser) => void> = [];

  /** Немедленно захватывает свободный мьютекс, иначе встаёт в FIFO-очередь. */
  acquire(): Promise<Releaser> {
    if (!this.#locked) {
      this.#locked = true;
      return Promise.resolve(() => this.release());
    }
    return new Promise<Releaser>((resolve) => {
      this.#waiters.push(resolve);
    });
  }

  release(): void {
    const next = this.#waiters.shift();
    if (next) {
      next(() => this.release()); // владение передаётся следующему, #locked остаётся true
    } else {
      this.#locked = false;
    }
  }

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }
}
```

Использование:

```ts
async createIfFree(booking: Booking): Promise<'ok' | 'conflict'> {
  return this.#mutex.runExclusive(async () => {
    const conflict = await this.#findConflict(booking);
    if (conflict) return 'conflict';
    await this.#persist(booking);
    return 'ok';
  });
}
```

Готовая библиотека — [`async-mutex`](https://github.com/DirtyHairy/async-mutex)
(TypeScript, `runExclusive`, `acquire/release`, отмена, приоритеты):

```ts
import { Mutex } from 'async-mutex';

const mutex = new Mutex();

const result = await mutex.runExclusive(async () => {
  // критическая секция
});
```

Из README `async-mutex`:

- «`runExclusive` … Once the promise is resolved or rejected … the mutex is
  released. The mutex is released and the result rejected if an exception occurs
  during execution of the callback»;
- «**IMPORTANT:** Failure to call `release` will hold the mutex locked and will
  likely deadlock the application»;
- «This library solves the problem by applying the concept of mutexes to
  Javascript» — то есть авторы прямо позиционируют его для однопоточного JS с
  асинхронными участками.

Внутри `async-mutex` — очередь ожидающих (`QueueEntry`) и `_dispatchQueue()` при
`release` ([src/Semaphore.ts](https://github.com/DirtyHairy/async-mutex/blob/master/src/Semaphore.ts)),
то есть это тот же FIFO, что и в примере выше.

Ограничения mutex:

- защищает **только** тот код, который сам его берёт. Запись в обход мьютекса
  (сид, миграция, другой модуль) ломает инвариант;
- `release()` обязателен на всех путях, включая исключения — только `finally`;
- блокировка на весь запрос (или на несколько коллекций) даёт head-of-line
  blocking: все, кто трогает календарь, выстраиваются в очередь, throughput
  падает;
- как и синхронная секция, не работает между процессами/потоками.

### 3.3. Очередь (сериализация операций записи)

Тот же эффект, если сериализовать не по мьютексу, а по цепочке промисов:

```ts
export class SerialQueue {
  #tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.#tail.then(task, task);
    this.#tail = result.catch(() => undefined); // ошибка не рвёт цепочку
    return result;
  }
}
```

Плюсы: порядок строго FIFO, ошибки изолируются. Минусы: сериализуется _всё_,
включая независимые операции; нужен аккуратный `.catch`, иначе одна ошибка
ломает очередь; отладка сложнее, чем у мьютекса. Для одной коллекции броней
мьютекс предпочтительнее.

### 3.4. Что не работает

- Проверка в одном `await`-звене, вставка в другом (см. §2) — классическая
  TOCTOU-гонка.
- «Флаг занятости» с асинхронным телом: `if (!busy) { busy = true }`, затем
  `await`, затем `busy = false` без `try/finally`. Проверка и установка флага
  разделены `await`, а исключение оставляет флаг навсегда взведённым.
  Правильный флаг — это и есть мьютекс с очередью ожидающих (§3.2), а не
  `while (busy) await sleep(...)`.
- Надежда на `Promise.all` как на «синхронизацию»: `Promise.all` не делает
  операции атомарными, он только запускает их одновременно.
- `process.nextTick`/`setImmediate` как «поставить в очередь»: они не
  обеспечивают взаимоисключения, только откладывают старт.

---

## 4. Почему наивный тест может не ловить гонку

Ключевой результат экспериментов (§5): **`Promise.all` из `app.inject` не
гарантирует, что обработчики действительно окажутся в критической секции
одновременно.**

Причины:

1. `app.inject` не использует сокет и вызывает dispatch из того же процесса
   («Injects a fake HTTP request/response into a node HTTP server… Does not use a
   socket connection» — [light-my-request](https://github.com/fastify/light-my-request#readme)).
   Для запроса **без тела** dispatch синхронный: три `inject` подряд запускают
   три обработчика в одной макрозадаче, все три доходят до первого `await` —
   гонка видна.
2. Для `POST` **с телом** тело читается потоком и доставляется через
   `setImmediate` ([lib/request.js](https://github.com/fastify/light-my-request/blob/main/lib/request.js)),
   то есть каждый запрос стартует в отдельной макрозадаче. Микрозадачи
   вычищаются в конце каждой задачи ([V8](https://v8.dev/blog/fast-async)), и
   обработчик, который ждёт только микрозадачу (`await Promise.resolve()`),
   успевает полностью завершиться до старта следующего запроса. Гонка
   **не видна**, тест зелёный на сломанном коде.
3. Реальный сервер (`app.listen` + `fetch`) ведёт себя так же: гонка проявляется
   только если `await` ждёт макрозадачу (таймер, I/O, сеть), а не микрозадачу.

Вывод: надёжный тест должен либо (а) вызывать функцию хранилища напрямую —
тогда все вызовы стартуют в одной макрозадаче и microtask-зазора уже достаточно,
либо (б) принудительно сводить запросы в одну точку барьером, чтобы старт
критической секции совпал.

---

## 5. Эксперименты

Все сценарии — Node.js `v24.23.0`, Fastify `5.12.8`, три одновременных запроса на
один и тот же слот `10:00–11:00`.

| #   | Сценарий                                                                                | Результат               | Вывод                                |
| --- | --------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------ |
| 1   | `inject` ×3, `POST` с телом, store с `await Promise.resolve()`                          | `201,409,409`, stored=1 | гонка **не видна**                   |
| 2   | `inject` ×3, `POST` с телом, store с `await setTimeout(1)`                              | `201,201,201`, stored=3 | гонка видна                          |
| 3   | `inject` ×3, `GET` без тела, store с `await Promise.resolve()`                          | `201,201,201`, stored=3 | dispatch синхронный → гонка видна    |
| 4   | `listen` + `fetch` ×3, store с `await Promise.resolve()`                                | `201,409,409`, stored=1 | как №1                               |
| 5   | `listen` + `fetch` ×3, store с `await setTimeout(1)`                                    | `201,201,201`, stored=3 | как №2                               |
| 6   | прямой вызов `store.create()` ×3 через `Promise.all`, store с `await Promise.resolve()` | ok=3, stored=3          | **детерминированно** ловит           |
| 7   | `inject` ×3 + барьер в `preHandler`, store с `await Promise.resolve()`                  | `201,201,201`, stored=3 | барьер делает тест детерминированным |
| 8   | `inject` ×3 + барьер, синхронная критическая секция                                     | `201,409,409`, stored=1 | корректная реализация проходит       |
| 9   | `inject` ×3 + барьер, mutex + `await setTimeout(1)` внутри секции                       | `201,409,409`, stored=1 | mutex работает                       |

Скрипт, воспроизводящий №1–№3 (для №4–№5 замените `app.inject` на `fetch` к
`app.listen({ port: 0 })`; для №6 — вызывайте `store.create()` без Fastify):

```js
import Fastify from 'fastify';

const slot = { startMs: 1, endMs: 2 };
const overlaps = (a, b) => a.startMs < b.endMs && b.startMs < a.endMs;

function makeStore(gap) {
  const bookings = [];
  const suspend =
    gap === 'micro'
      ? () => Promise.resolve()
      : () => new Promise((resolve) => setTimeout(resolve, 1));
  return {
    bookings,
    async create(b) {
      await suspend();
      const conflict = bookings.some((x) => overlaps(x, b));
      await suspend();
      if (conflict) return { ok: false };
      bookings.push(b);
      return { ok: true };
    },
  };
}

async function viaInject(gap) {
  const store = makeStore(gap);
  const app = Fastify({ logger: false });
  app.post('/bookings', async (request, reply) => {
    const result = await store.create(slot);
    return reply.code(result.ok ? 201 : 409).send(result);
  });
  const responses = await Promise.all(
    [1, 2, 3].map(() => app.inject({ method: 'POST', url: '/bookings', payload: slot })),
  );
  console.log(`inject/${gap}:`, responses.map((r) => r.statusCode).sort(), store.bookings.length);
  await app.close();
}

await viaInject('micro'); // 201,409,409 / 1  — гонка скрыта
await viaInject('macro'); // 201,201,201 / 3  — гонка видна
```

---

## 6. Тест, который ловит регрессию

Нужны два уровня. Первый — обязательный, детерминированный. Второй — сквозной
контрактный.

### 6.1. Уровень хранилища (детерминированный)

Не требует Fastify, сокетов и таймеров. Все вызовы стартуют в одной
макрозадаче, поэтому перекрытие гарантировано природой `async`-функции: тело
каждой выполняется до первого `await`, то есть до старта следующей.

```ts
// backend/test/bookings-store.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BookingStore, type Booking } from '../src/store/bookings';

const slot: Omit<Booking, 'id'> = { startMs: 0, endMs: 60_000 };

test('параллельные заявки на один слот: проходит ровно одна', async () => {
  const store = new BookingStore();

  const results = await Promise.all([
    store.createIfFree({ id: 'a1', ...slot }),
    store.createIfFree({ id: 'a2', ...slot }),
    store.createIfFree({ id: 'a3', ...slot }),
  ]);

  assert.deepEqual(results.filter((r) => r === 'ok').length, 1);
  assert.equal(store.snapshot().length, 1);
});

test('встык можно: [0,60) и [60,120) не конфликтуют', () => {
  const store = new BookingStore();
  assert.equal(store.createIfFree({ id: 'a', startMs: 0, endMs: 60_000 }), 'ok');
  assert.equal(store.createIfFree({ id: 'b', startMs: 60_000, endMs: 120_000 }), 'ok');
});

test('пересечение на 1 мс — конфликт', () => {
  const store = new BookingStore();
  assert.equal(store.createIfFree({ id: 'a', startMs: 0, endMs: 60_000 }), 'ok');
  assert.equal(store.createIfFree({ id: 'b', startMs: 59_999, endMs: 120_000 }), 'conflict');
});
```

Если хранилище вынужденно станет асинхронным, этот тест продолжит работать и
начнёт падать при снятии мьютекса — именно то, что нужно.

### 6.2. Уровень HTTP (инвариант + барьер)

Барьер в `preHandler` держит все запросы, пока не придут все N: старт
критических секций совпадает, и тест перестаёт зависеть от того, успел ли
`await` подождать макрозадачу.

```ts
// backend/test/bookings-concurrency.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app';

/**
 * Барьер: пропускает запросы дальше только когда набралось `expected`.
 * Тестовый шов — подключается через опции сборки приложения.
 */
function barrier(expected: number) {
  let arrived = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async (): Promise<void> => {
    arrived += 1;
    if (arrived === expected) release();
    await gate;
  };
}

const slot = { start: '2026-01-01T10:00:00.000Z', end: '2026-01-01T11:00:00.000Z' };
const CONCURRENCY = 5;

test('конкурентные заявки на один слот: ровно один 201', async (t) => {
  const app = await buildApp({ logger: false, preHandler: barrier(CONCURRENCY) });
  t.after(() => app.close());

  const responses = await Promise.all(
    Array.from({ length: CONCURRENCY }, (_, i) =>
      app.inject({
        method: 'POST',
        url: '/bookings',
        payload: { ...slot, title: `slot-${i}` },
      }),
    ),
  );

  const codes = responses.map((r) => r.statusCode).sort();
  assert.deepEqual(codes, [201, 409, 409, 409, 409]);
  assert.ok(
    responses.filter((r) => r.statusCode === 409).every((r) => r.json().code === 'SLOT_TAKEN'),
  );

  const list = await app.inject({ method: 'GET', url: '/bookings' });
  assert.equal((list.json() as unknown[]).length, 1);
});
```

Требование к продакшен-коду: `buildApp` должен принимать опции с тестовым швом
(например, `preHandler`, дополнительный хук, или готовый `BookingStore`). Это
единственная уступка тестируемости; ветвлений `if (isTest)` в хранилище быть не
должно.

Барьеру нужен предохранитель: если запросов придёт меньше `CONCURRENCY`, гейт
никогда не откроется и тест повиснет. Ставьте `test(..., { timeout: 5000 }, …)`
или таймаут-гонку на `gate`.

Если тестовый шов нежелателен, запасной вариант — прямой вызов хранилища из
теста (§6.1) плюс сквозной тест «последовательно 2 заявки → 201 и 409», который
проверяет правило пересечения, но не гонку.

### 6.3. Про запуск тестов

`node:test` в одном файле исполняет тесты последовательно по умолчанию
(параллельность включается опцией `concurrency`); «If `true`, it would run all
subtests in parallel… (they are still managed by the single-threaded event loop)»
— [test() options](https://nodejs.org/api/test.html#testname-options-fn).
Файлы тестов по умолчанию изолированы процессами, поэтому хранилище в памяти не
пересекается между файлами — [test runner execution model](https://nodejs.org/api/test.html#test-runner-execution-model).
Отдельный флаг `--test-concurrency` управляет числом параллельных _процессов_,
не потоков.

В этом репозитории тесты бэкенда перечислены явно в `backend/package.json`,
поэтому новый файл нужно добавить в скрипт `test`, иначе `mise run check` его не
запустит (см. `AGENTS.md`).

---

## 7. Итоговые рекомендации

1. Основной вариант: **синхронная критическая секция** в `BookingStore`
   (`createIfFree`), никаких зависимостей, никаких `await` внутри.
2. `await` в обработчике — только до/после секции. Код-ревью-правило: в
   функции, которая читает и пишет общее состояние, `await` запрещён.
3. Если секция станет асинхронной — обернуть её в mutex (`runExclusive` +
   `finally`), а не «починить» флагом или ретраями.
4. Тесты: детерминированный тест хранилища на `Promise.all` обязателен;
   HTTP-тест — с барьером и инвариантом «ровно один `201`, одна активная бронь».
5. Голый `Promise.all` из `app.inject` с `POST`-телом не считается защитой от
   регрессии: он может быть зелёным на сломанном коде.
6. Если когда-нибудь появится второй процесс/воркер — инвариант переезжает в
   хранилище с транзакцией (`UNIQUE`-ограничение или `SELECT … FOR UPDATE`), а
   не в мьютекс процесса.

---

## Источники

- Node.js, The Node.js Event Loop —
  <https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick>
- Node.js, Don't Block the Event Loop —
  <https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop>
- Node.js, `process.nextTick()` —
  <https://nodejs.org/api/process.html#processnexttickcallback-args>
- Node.js, `queueMicrotask()` —
  <https://nodejs.org/api/globals.html#queuemicrotaskcallback>
- Node.js, `http` event `'request'` —
  <https://nodejs.org/api/http.html#event-request>
- Node.js, `cluster` — <https://nodejs.org/api/cluster.html>
- Node.js, test runner execution model —
  <https://nodejs.org/api/test.html#test-runner-execution-model>
- Node.js, `test()` options (`concurrency`) —
  <https://nodejs.org/api/test.html#testname-options-fn>
- ECMA-262, `Await ( arg )` —
  <https://tc39.es/ecma262/multipage/control-abstraction-objects.html#await>
- ECMA-262, `PerformPromiseThen` —
  <https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-performpromisethen>
- ECMA-262, Jobs and Host Operations to Enqueue Jobs —
  <https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-jobs>
- V8, Faster async functions and promises — <https://v8.dev/blog/fast-async>
- Fastify, `lib/handle-request.js` —
  <https://github.com/fastify/fastify/blob/main/lib/handle-request.js>
- Fastify, Testing — <https://github.com/fastify/fastify/blob/main/docs/Guides/Testing.md>
- light-my-request, README —
  <https://github.com/fastify/light-my-request#readme>
- light-my-request, `lib/request.js` —
  <https://github.com/fastify/light-my-request/blob/main/lib/request.js>
- async-mutex, README — <https://github.com/DirtyHairy/async-mutex>
- async-mutex, `src/Semaphore.ts` —
  <https://github.com/DirtyHairy/async-mutex/blob/master/src/Semaphore.ts>
