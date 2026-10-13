# Инженерные соглашения

> Действуют для всех этапов. Бриф этапа может сужать их, но не ослаблять. Изменение соглашений — через
> архитектурный гейт ([WORKFLOW.md](../WORKFLOW.md)). Архитектура: [architecture.md](../architecture.md).

## 1. Стек

| Область | Выбор | Примечание |
|---|---|---|
| Runtime | Node.js 24 LTS | `.nvmrc`, `engines`, образы `node:24-*`; нечётные версии Node не использовать |
| Пакеты | pnpm 11, workspaces | поле `packageManager`; в CI — `--frozen-lockfile` |
| Язык | TypeScript strict | плюс `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| Веб | Next.js App Router, React, Tailwind, shadcn/ui | `output: "standalone"`; актуальная стабильная версия фиксируется в S1.1 |
| БД | PostgreSQL 17 (Debian-образ; dev, тесты и prod — один мажор и одна база образа), Drizzle ORM + drizzle-kit | SQL-миграции в git |
| Очередь | Graphile Worker | схему очереди мигрирует `pnpm db:migrate`, в стеке — сервис `migrate` |
| Вход | Better Auth, провайдер Microsoft (Entra ID) | ADR D3; спайк в S1.2 |
| Валидация | Zod | на всех границах |
| i18n | next-intl | `nb` (норвежский bokmål) по умолчанию, `en`; во всех интерфейсах, включая публичные формы |
| Тесты | Vitest, Testcontainers, Playwright + axe | — |
| Телеметрия | OpenTelemetry (редактирование URL); ошибки — Sentry SDK → GlitchTip | до S1.3 — экспорт в Application Insights; с S1.3 экспортёра нет, отчёты об ошибках выключены без DSN |

Версии фиксируются lockfile в S1.1. Мажорные обновления — отдельной задачей с прогоном всех проверок.

## 2. Структура репозитория

```text
apps/
  staff/        Next.js: рабочее место (src/app/(staff)/<модуль>/…), server actions, e2e/
  public/       Next.js: публичные страницы (src/app/[locale]/[theme]/…), вебхуки, e2e/
  worker/       Node.js: запуск Graphile Worker, регистрация задач модулей, cron (src/)
packages/
  core/src/
    platform/   config, logger, ошибки, UUIDv7, withUserContext, очередь, файлы
    <модуль>/   доменные модули (architecture §7)
  db/           клиент Drizzle, migrations/, bootstrap ролей для окружений
  integrations/ <сервис>/port.ts, adapter.ts, fake.ts, fixtures/
  ui/           компоненты shadcn/ui, токены темы, RootDocument/AppShell, общие строки, общий рендер форм
  web/          общее для Next.js-приложений: CSP и заголовки, proxy с nonce, пробы healthz/readyz, тестовые помощники
  telemetry/    OpenTelemetry с редактированием URL, исключений и PII; отчёты об ошибках (S1.3)
  emails/       layout писем (React Email)
  config/       общие tsconfig, eslint, vitest
infra/          compose.yaml, compose.{local,prod}.yaml, caddy/, postgres/, backup/, host/, scripts/, secrets/ (S1.3–S1.4)
tools/          тест бюджета контекста, служебные скрипты
docs/           архитектура, соглашения, брифы этапов, ops
```

## 3. Анатомия модуля

```text
packages/core/src/<модуль>/
  index.ts     публичный API модуля: сервисы, типы, политики (узкий, без реэкспорта всего подряд)
  schema.ts    таблицы Drizzle модуля
  service.ts   сценарии; при росте — service/<сценарий>.ts
  policy.ts    правила доступа: can(user, action, resource)
  pii.ts       реестр персональных полей модуля
  events.ts    доменные события → activities
  jobs.ts      обработчики задач (тонкие, вызывают service)
  *.test.ts    unit-тесты рядом с кодом
  __int__/     интеграционные тесты модуля
```

- Импорт другого модуля — только из его `index.ts` (eslint boundaries); циклы запрещены.
- Модуль не пишет в чужие таблицы; чужие данные читает через сервис владельца.
- Общий код — в `platform`, а не в «utils» внутри модулей.
- UI модуля — `apps/staff/src/app/(staff)/<модуль>/`; страницы и actions вызывают сервисы, а не SQL.

## 4. База данных и миграции

- Таблицы — `snake_case`, множественное число; PK `id uuid` (UUIDv7 генерирует приложение);
  `created_at`, `updated_at` — `timestamptz`; у изменяемых агрегатов — `version integer` для оптимистичной блокировки.
- Миграции: `drizzle-kit generate` → ревью SQL → commit. Роли, гранты, RLS, триггеры — ручные SQL-миграции
  в той же последовательности.
- expand/contract: удаление и переименование колонок — минимум в два релиза.
- Группы ролей (`app_public`, `app_staff`, `app_worker`, `migrator`) и гранты — в миграциях.
  LOGIN-роли с паролями (SCRAM) — в bootstrap окружения (локально и сервисом стека), не в миграциях.
- RLS: контекст пользователя задаёт только `withUserContext(tx, user)` через `set_config(…, true)` внутри транзакции.
- Расширения (`pg_trgm`, `unaccent`) включаются миграцией; они должны быть в образе PostgreSQL (проверяется smoke образа).

## 5. Доступ и безопасность в коде

- staff: каждое server action и route handler начинается с `requireUser()` и `assertCan(user, action, resource)`;
  исключения — только список из `docs/stages/S1-contracts.md` §5, это проверяет тест маршрутов.
- Политики — чистые функции без I/O; тесты покрывают полную матрицу «роль × действие».
- Входные данные — Zod на границе: actions, route handlers, вебхуки, payload задач.
- Вебхуки: проверка подлинности (подпись или секрет плюс allowlist IP) до записи в `inbound_webhooks`; 2xx — только после записи.
- Заголовки приложений: CSP (staff — `frame-ancestors 'none'`, public — из `PUBLIC_FRAME_ANCESTORS`), `nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` (страницы с токеном в пути — `no-referrer`), минимальная
  `Permissions-Policy`. HSTS — только Caddy в prod (с S1.3; приложения его не отдают).
- Файлы отдаёт только route handler staff после `requireApiUser()` и политики: потоком, при статусе сканирования `clean`,
  с `Content-Disposition: attachment` (`filename*`), `nosniff` и `Content-Security-Policy: default-src 'none'; sandbox`;
  пути на томах генерирует сервер; приложения пишут только в свой inbox (architecture §12).
- Логи — структурированный JSON с correlation id; персональные данные — только идентификаторами;
  тела форм и вебхуков не логируются. Ошибки задач worker — без PII в тексте (он сохраняется в `last_error`);
  отчёты об ошибках — через `beforeSend`/`beforeBreadcrumb` с `redact-url.ts`.
- Ошибки: доменные — типизированные (`DomainError` с кодом); неожиданные — в лог с correlation id,
  пользователю — общий текст.

## 6. Конфигурация

- Конфигурация читается одним модулем `platform/config` (Zod); при невалидной конфигурации приложение не стартует.
- Контракт переменных — в брифе этапа. `.env.example` — в git; `.env`, `.env.*` — в `.gitignore`.
- Секреты — из файлов (`<ИМЯ>_FILE`, файлы-секреты Compose); вне `APP_ENV=local` значение секрета в самой переменной
  не принимается. Источник истины prod — SOPS (architecture §13, D23).

## 7. Фоновые задачи

- Постановка — в той же транзакции, что и бизнес-изменение, только через `queue.enqueue_public/staff`
  (белые списки задач); прямой `add_job` — только у worker.
- Обработчики идемпотентны; `job_key` — для дедупликации и перепланирования; `max_attempts` задаётся явно.
- Обработчик тонкий: разбор payload (Zod) → вызов сервиса модуля.
- Внешние вызовы — только в worker, с таймаутом; каждый внешний эффект оформляется через `outbound_operations`
  (architecture §10.10): повтор не отправляет второй раз, исход `uncertain` уходит на сверку.

## 8. Интеграции

- `packages/integrations/<сервис>/`: `port.ts` (интерфейс), `adapter.ts` (реальный), `fake.ts` (тесты и локальная
  среда), `fixtures/` (записанные ответы).
- SDK внешних сервисов импортируются только в `adapter.ts`.
- Контрактные тесты адаптера — по fixtures; проверка на живых сервисах — вручную по чек-листу этапа.

## 9. UI

- Компоненты — `packages/ui` (shadcn/ui), стили — Tailwind.
- Все строки — через next-intl; ключи сгруппированы по модулям.
- Server Components по умолчанию; client components — только для интерактивности.
- Доступность: семантическая разметка, подписи полей, видимый фокус, контраст; на публичных страницах
  axe в E2E — без нарушений уровня serious и critical.

## 10. Тестирование

| Уровень | Инструмент | Что покрывает | Где |
|---|---|---|---|
| Unit | Vitest | доменная логика, политики, маппинг, валидация | рядом с кодом |
| Интеграционные | Vitest + Testcontainers (PostgreSQL 17) | сервисы с БД, миграции, гранты, RLS, задачи | `__int__/` модулей, `apps/*/test/int` |
| E2E | Playwright + axe | ключевые сценарии по ролям | `apps/staff/e2e`, `apps/public/e2e` |
| Контрактные | Vitest + fixtures | адаптеры интеграций | `packages/integrations/*` |
| Бюджет контекста | Vitest | файлы ≤ 700 строк | `tools/context-budget.test.ts` |

- Тесты группируются по поведению и сценарию; общие фикстуры — в маленьких support-модулях.
- Вход в E2E — тест-хелпер, создающий сессию для сид-пользователя. Если без кода в приложении не получается —
  тестовый провайдер только в test-сборке и тест, что в prod он выключен.
- Нестабильные тесты не маскируются ретраями; падающий тест — дефект.

## 11. Git и CI

- Маленькие ветки и PR по чекпоинтам (`s1.1/<кратко>`); коммиты — на английском, без секретов.
- CI на PR: install (frozen) → lint → typecheck → unit → бюджет контекста → интеграционные → E2E smoke (с S1.2) →
  проверка compose-файлов, образ PostgreSQL, shellcheck (с S1.3).
- main → образы в GHCR по digest (с S1.4) → выкатка в prod после ручного подтверждения GitHub Environment `production`;
  постоянной test-среды нет (D28).

## 12. Definition of done для чекпоинта

- Все проверки из брифа зелёные локально и в CI; отчёт содержит команды и результаты.
- Новые модули и входные точки отражены в `docs/AI_CONTEXT_MAP.md`; сложные области имеют локальный AGENTS.md.
- Нет файлов длиннее 700 строк, отключённых тестов и TODO без задачи.
- Изменения контрактов и архитектуры не вносятся молча: в отчёте они выделены как решения для гейта.
