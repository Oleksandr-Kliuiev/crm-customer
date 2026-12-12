# AI Context Map

S1.1: монорепозиторий, платформа, очередь, приложения, образы и интеграционные тесты; S1.2: вход, доступ (identity),
аудит (audit), приватность (privacy). 2026-10-13: Azure отменён — S1.3 (локальный production-like стек `infra/`) и S1.4
(VPS Hostinger).
Карта дополняется по мере появления модулей (модуль → входные файлы → тесты).

| Задача | Читать сначала | Не загружать целиком |
|---|---|---|
| Правила для агентов, инварианты, команды | [../AGENTS.md](../AGENTS.md) | — |
| Этап S1: объём, статус чекпоинтов, оценка | [stages/S1-foundation.md](stages/S1-foundation.md) | — |
| Чекпоинт S1.3: S1.3a — удаление Azure, конфигурация, сертификаты Entra, файлы и сканирование; S1.3b — локальный production-like стек, копии, выкатка, проверки | [stages/S1.3-local-prod.md](stages/S1.3-local-prod.md) | — |
| Чекпоинт S1.4: стенд на общем KVM 2, общий edge Caddy, выкатка из CI, копии на сервере, Entra стенда; условия реальных данных | [stages/S1.4-hostinger.md](stages/S1.4-hostinger.md) | — |
| Контракты S1: схема, привилегии, очередь, сессии, маршруты | [stages/S1-contracts.md](stages/S1-contracts.md) | — |
| Открытые технические вопросы | [backlog.md](backlog.md) | — |
| Как писать код и тесты | [dev/conventions.md](dev/conventions.md) | — |
| Чего хочет клиент: 12 пожеланий, границы, что подтверждено, а что допущение, вопросы без ответа | [client/client-context.md](client/client-context.md) | — |
| Требования клиента | [source/prosjektplan.md](source/prosjektplan.md) | `Prosjektplan CRM-system.docx` (бинарный исходник) |
| Архитектура: стиль, платформа (VPS, Docker Compose), доступ, учётные данные Entra | [architecture.md](architecture.md) §1–§6 | — |
| Модули, структура репозитория, модель данных | [architecture.md](architecture.md) §7–§9 | — |
| Потоки, фоновые задачи, безопасность, среды, секреты, выкатка, копии, наблюдаемость | [architecture.md](architecture.md) §10–§13 | — |
| Решения (ADR), отменённые решения Azure, отклонённые предложения проработки | [architecture.md](architecture.md) §14 (D17–D28 — VPS, D29 — ИИ) | — |
| Эксплуатация VPS: хост, локальный стек, секреты, выкатка, копии и изоляция восстановления, мониторинг, логи без PII, регулярные работы | [ops/vps-platform.md](ops/vps-platform.md) | — |
| Выполнимость по функциям, оценки, расходы, вопросы клиенту | [feasibility.md](feasibility.md) §1–§7 | — |
| Проверенные факты о сервисах, ценах и праве (с датой и источниками); Hostinger — §3.2, ИИ-провайдеры S3 — §3.3 | [feasibility.md](feasibility.md) §3, §5, §8 | — |
| Порядок работы, статус стадий | [WORKFLOW.md](WORKFLOW.md) | — |
| План проекта: релизы, этапы и чекпоинты S1–S5, календарь, внешние зависимости | [plan.md](plan.md) | — |
| Концепт для клиента и кликабельное демо (синтетические данные, сравнение с HubSpot) | [../demo/README.md](../demo/README.md) | `demo/src/*`; не трогать при работе над продуктом |
| Корневые скрипты, workspace, версии Node/pnpm, supply-chain настройки | `package.json`, `pnpm-workspace.yaml`, `.nvmrc` | `pnpm-lock.yaml` |
| Общие tsconfig, ESLint (правила границ модулей и классов UI), Vitest | `packages/config/` (`tsconfig.base.json`, `eslint/index.js`, `eslint/module-boundaries.js`, `eslint/design-classes.js`, `eslint/ui-attribute-literals.js`, `vitest.shared.js`), корневые `eslint.config.js`, `vitest.config.ts` | — |
| Платформа: конфигурация из env (Zod); секреты из `<ИМЯ>_FILE` (вне `local` — только так), контракт — [S1.3-local-prod.md](stages/S1.3-local-prod.md) §5 | `packages/core/src/platform/config/` (`load.ts`, `schema.ts` — `SECRET_VARIABLES`, `secrets.ts`), `.env.example` | — |
| Платформа: логгер без PII, correlation id | `packages/core/src/platform/logger/` | — |
| Платформа: ошибки, UUIDv7, `UserContext`/`withUserContext`, редактирование URL в телеметрии | `packages/core/src/platform/` (`errors.ts`, `ids.ts`, `user-context.ts`, `telemetry/redact-url.ts`); публичный API — `index.ts` | — |
| БД: клиент Drizzle, пулы, readiness-пинг | `packages/db/src/client.ts`, `packages/db/src/index.ts`; правила — `packages/db/AGENTS.md` | — |
| БД: роли, гранты, очередь `queue.enqueue_*`, миграции | `packages/db/AGENTS.md`, `packages/db/src/migrate/run.ts`, `packages/db/src/bootstrap/` | `packages/db/migrations/*` (только нужную), `migrations/meta/*` |
| Фоновые задачи: контракт обработчика (`defineJob`, `JobMap`), `platform.ping`, удаление окончательно упавших задач через 14 дней (вызывает `privacy.retention`) | `packages/core/src/platform/jobs/define.ts`, `jobs/failed.ts`, `packages/core/src/platform/jobs.ts` | — |
| Worker: запуск Graphile Worker, регистрация задач модулей, порты интеграций в `JobContext` (`createPorts`), остановка | `apps/worker/src/main.ts`, `runner.ts`, `modules.ts` (список `jobs` модулей, порты), `tasks.ts` | — |
| Next.js-приложения (staff :3000, public :3001): каркас, i18n, тема, proxy, 404 | `apps/<app>/AGENTS.md`, `next.config.ts`, `src/proxy.ts`, `src/i18n/`; staff — `src/app/layout.tsx`, `src/server/preferences.ts`; public — `src/app/[locale]/[theme]/layout.tsx`, `src/theme-segment.ts`, `src/app/global-not-found.tsx` | `.next/` |
| Язык и форматы: локали UI и next-intl (`en` → `en-GB`), Accept-Language, именованные форматы, cookie настроек | `packages/ui/src/i18n/` (`locales.ts`, `negotiate.ts`, `formats.ts`), `packages/ui/src/preferences/cookies.ts` | — |
| Тема: cookie (staff) или `?theme` (public), `<html data-theme>` с сервера, переключатель | `packages/ui/src/theme/` (`preference.ts`, `store.ts`, `theme-toggle.tsx`), `packages/ui/src/layout/root-document.tsx` | — |
| E2E (Playwright): фокус, тема и язык в браузере против standalone-серверов | `playwright.config.ts`, `tools/e2e/` (`serve.ts`, `support.ts`), `apps/<app>/e2e/` | `playwright-report/`, `test-results/` |
| Заголовки безопасности и CSP, `/api/healthz`, `/api/readyz` | `packages/web/src/security/` (`csp.ts`, `headers.ts`, `proxy.ts`), `packages/web/src/health/handlers.ts` | — |
| UI: токены темы, shadcn-компоненты (`Button`, `DropdownMenu`, `Badge`, `Table`), `PageHeader`, переключатели темы и языка, общие строки | `packages/ui/README.md`, `packages/ui/src/` (`styles/globals.css`, `components/ui/`, `components/page-header/`, `theme/`, `i18n/`, `layout/app-shell.tsx`, `layout/root-document.tsx`), `packages/ui/messages/`, `components.json` (пакет и `apps/*`) | — |
| Дизайн-система: правила UI и значения токенов | [design/design-system.md](design/design-system.md) (§5 компоненты, §9 доступность, §10 i18n, §11 темы), [design/tokens.md](design/tokens.md) | — |
| Тест токенов (темы, `@theme`, контраст, hex; шкалы, тени, фокус — `tokens-scale.test.ts`) и lint запрещённых классов | `packages/ui/src/styles/tokens.test.ts`, `tokens-scale.test.ts` + `tokens-spec/` (`expected.ts` — таблицы из tokens.md), `packages/config/eslint/design-classes.js` | — |
| Шрифт Inter (только staff) | `apps/staff/src/app/fonts.ts` | — |
| Строки интерфейса приложения | `apps/<app>/messages/{nb,en}.json` (общие — `packages/ui/messages/`) | — |
| Телеметрия: процессор редактирования span-ов (экспортёра нет с S1.3, OTLP — при потребности, D26; внешнего сервиса ошибок пока нет — бэклог 43) | `packages/telemetry/src/redacting-span-processor.ts` | — |
| Интеграционные тесты: очередь, гранты, повторный migrate | `packages/db/src/__int__/` (`queue.test.ts`, `migrate.test.ts`) | — |
| Интеграционные тесты: worker выполняет `platform.ping` | `apps/worker/test/int/ping.test.ts` | — |
| Интеграционные тесты: заголовки, CSP, healthz/readyz на standalone-сервере | `apps/staff/test/int/server.test.ts`, `apps/public/test/int/server.test.ts` | — |
| Тестовые помощники: PostgreSQL в Testcontainers с миграциями, env из `.env.example`, сборка и запуск standalone, проверки nonce и атрибутов `<html>` | `packages/db/src/testing/` (`@crm/db/testing`), `packages/web/src/testing/` (`@crm/web/testing`: `next-server.ts`, `page-checks.ts`) | — |
| Docker-образы (multi-stage, `node:24` по digest, не root) | `apps/<app>/Dockerfile`, `.dockerignore`; сборка из корня: `docker build -f apps/<app>/Dockerfile .`; smoke: `tools/ci/image-smoke.sh <app>` | — |
| Зависимости `pnpm dev` (PostgreSQL 18, Mailpit); образ и `POSTGRES_INITDB_ARGS` — общие с Testcontainers и `image-smoke.sh` | `docker-compose.yml`, `.env.example`, `packages/db/src/testing/image.ts` (+ `image.test.ts`) | — |
| Production-like стек (S1.3, создаётся): compose, Caddy, образ PostgreSQL + pgBackRest, ClamAV, копии, скрипты выкатки и проверок | `infra/` (README, `compose*.yaml`, `scripts/`); порядок работ — [ops/vps-platform.md](ops/vps-platform.md) | — |
| Бюджет контекста (≤ 700 строк), сбор тестов проектами Vitest, отсутствие циклов модулей core | `tools/context-budget.ts`, `tools/*.test.ts` | — |
| CI | `.github/workflows/ci.yml` | — |
| Вход и доступ (S1.2): Better Auth + Entra ID, сессии, роли, политика, `roles.sync` | `packages/core/src/identity/AGENTS.md`, `identity/index.ts`; итоги спайка — [spikes/s1.2-better-auth-entra.md](spikes/s1.2-better-auth-entra.md) | — |
| Staff: `requireUser()`/`requireUserFor()`/`requireApiUser()`, обработчик `/api/auth/*`, страницы входа и «нет доступа» | `apps/staff/src/server/session.ts`, `server/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/sign-in/`, `src/app/no-access/` | — |
| Тест маршрутов staff (инвариант 1, бэклог 2) | `apps/staff/src/app/routes.test.ts`; анализ экспортов — `apps/staff/test/support/route-guard.ts` | — |
| Каркас staff: боковая панель, «Meny», заглушка поиска, меню пользователя, жюри-каркас | `apps/staff/src/components/shell/` (`workspace-shell.tsx`, `nav-items.ts`, `sidebar-nav.tsx`, `user-menu.tsx`), `components/staff-shell.tsx` | — |
| Admin: пользователи и роли, отзыв сессий, журнал аудита | `apps/staff/src/app/(staff)/admin/` (`users/page.tsx` + `_components/users-table.tsx`, `users/actions.ts`, `audit/page.tsx` + `_components/audit-results.tsx`, `audit/_components/audit-url.ts`, `oslo-day.ts`, `audit-details.ts`); данные — `packages/core/src/identity/admin.ts`, `audit/service.ts` | — |
| Язык пользователя (`users.locale`) и возврат после входа | `apps/staff/src/i18n/locale.ts`, `src/app/actions.ts`, `src/server/return-path.ts`, `src/proxy.ts` | — |
| E2E staff: стек (Testcontainers + mock Entra ID), вход ролями, матрица доступа, axe, фокус | `apps/staff/e2e/` (`support/serve.ts`, `support/session.ts`, `support/personas.ts`, `auth.setup.ts`, `access.spec.ts`, `admin.spec.ts`, `a11y.spec.ts`), `playwright.config.ts` | `test-results/`, `playwright-report/` |
| Mock Entra ID (локально, интеграционные тесты, E2E): вход, `private_key_jwt` и `client_credentials`, публичный issuer отдельно от адреса прослушивания, заглушка Graph и управление (`/_mock/roles`, `/_mock/credentials`) | `packages/oidc-mock/src/` (`server.ts`, `clients.ts`, `graph-stub.ts`, `tokens.ts`, `cli.ts`); персоны и app roles dev-тенанта — `packages/integrations/graph/fixtures/dev-directory.ts` | — |
| Учётные данные Entra (D24): сертификат и ключ, подписант client assertion (PS256, `x5t#S256`), токен client credentials; тестовые сертификаты | `packages/integrations/entra/` (`certificate.ts`, `client-assertion.ts`, `token-source.ts`, `testing.ts`); локальные сертификаты для mock — `tools/dev/entra-certs.sh` | — |
| Конфигурация Entra: сертификат только файлами, client secret только `local`, Graph worker'а | `packages/core/src/platform/config/entra.ts` (+ `entra.test.ts`) | — |
| Graph-порт, адаптер `entra` (пагинация, 429/503 с `Retry-After`, `GraphError`) и fake; контрактные тесты по fixtures | `packages/integrations/graph/` (`port.ts`, `adapter.ts`, `http.ts`, `fake.ts`, `fixtures/graph-responses.ts`, `adapter.test.ts`) | — |
| `entra.credentials.check` и строка `entra_credentials` в `ops_status` | `packages/core/src/identity/credentials-check.ts`, `identity/jobs.ts`; таблица — `packages/core/src/platform/schema.ts`, `ops-status.ts`, миграция `0009_ops_status.sql`; интеграционный тест — `apps/worker/test/int/entra-graph.test.ts` | — |
| Файлы (D20): `StoragePort`, зоны `inbox-public`/`inbox-staff`/`quarantine`/`files` (`files/`, `signed/`, `exports/`), адаптер локальных томов (tmp + fsync + rename, `signed/` — только создание, перенос со сверкой SHA-256) и fake | `packages/integrations/storage/` (`port.ts`, `adapter.ts`, `fake.ts`, `adapter.test.ts`) | — |
| Сканирование (D21): `ScannerPort`, адаптер clamd (`zINSTREAM`, `zVERSION`), разбор ответов, «непроверяемые» находки, fake и TCP-заглушка протокола для тестов | `packages/integrations/scanner/` (`port.ts`, `adapter.ts`, `fake.ts`, `testing.ts`, `adapter.test.ts`) | — |
| Документы (S1.3 шаг 3): таблица `documents`, ingest, `files.scan` (карантин, magic bytes, возраст сигнатур, хэш потока, backoff), `files.delete` (файл документа после стирания через PII-реестр), `platform.heartbeat`, строки `ops_status` `scanner`/`worker_heartbeat`, сроки `files.quarantine`/`files.exports`, PII-реестр | `packages/core/src/platform/files/` (`ingest.ts`, `scan.ts`, `documents.ts`, `magic.ts`, `retention.ts`, `pii.ts`), `platform/jobs.ts`, `platform/schema.ts`, `config/files.ts`; миграция `0010_documents.sql`; интеграционные — `apps/worker/test/int/files-scan.test.ts`, `files-retention.test.ts` (+ `support/files.ts`) | — |
| Выдача файлов staff: `GET /api/documents/[id]` (`documents.read`, 409/404, заголовки, проверка хэша при отдаче) | `apps/staff/src/app/api/documents/[id]/route.ts`, `src/server/documents.ts` (+ `documents.test.ts`), `src/server/storage.ts`; заголовки — `packages/web/src/security/headers.ts` (`downloadSecurityHeaders`), `apps/staff/next.config.ts`; на сервере — `apps/staff/test/int/server.test.ts` | — |
| CLI worker'а `files:ingest` (проверка стека: файл из stdin через inbox) | `apps/worker/src/files-ingest.ts`, `ingest-args.ts` | — |
| Регистрации `crm-staff` и `crm-worker` в Entra (сертификаты), переключение с mock | [ops/entra-app-registration.md](ops/entra-app-registration.md) | — |
| Локальный `.env`: переход с mock OIDC на тестовую регистрацию Entra (tenant и client id — аргументами; client secret или `--cert`) | `tools/dev/use-entra.sh` | — |
| Аудит (S1.2): `audit_log`, коды событий, запись, список для `/admin/audit`, `audit.purge_before` | `packages/core/src/audit/AGENTS.md`, `audit/index.ts`; SQL — `packages/db/migrations/0006_audit_privacy_functions.sql` | — |
| Приватность (S1.2): `retention_rules`, `erasure_log`, PII-реестр и тест полноты, `privacy.retention`, `privacy.anonymize_user` | `packages/core/src/privacy/AGENTS.md`, `privacy/index.ts`; типы реестра и `pii()` — `platform/pii.ts`; реестр identity — `identity/pii.ts` | — |
| RLS: образец политик, `withUserContext` без утечек при пуле из одного соединения | `packages/db/AGENTS.md` (раздел RLS), `packages/db/src/__int__/rls.test.ts` | — |
| Интеграционные тесты аудита и приватности: гранты, неизменяемость, purge, анонимизация, экспорт; события входа; страницы и фильтры `/admin/audit` | `packages/db/src/__int__/audit-privileges.test.ts`, `apps/worker/test/int/privacy-retention.test.ts`, `apps/staff/test/int/identity-audit.test.ts`, `apps/staff/test/int/audit-list.test.ts` | — |
| Интеграционные тесты входа, сессий, `roles.sync`; гранты identity | `apps/staff/test/int/identity-*.test.ts` (+ `support/auth-harness.ts`), `packages/db/src/__int__/identity-privileges.test.ts` | — |

## Входные файлы пакетов и приложений

| Пакет / приложение | Публичный вход | Тесты |
|---|---|---|
| `@crm/config` | `packages/config/package.json` (exports: tsconfig, eslint, vitest) | `packages/config/eslint/*.test.ts` |
| `@crm/core/platform` | `packages/core/src/platform/index.ts` | рядом с кодом (`*.test.ts`) |
| `@crm/core/audit` | `packages/core/src/audit/index.ts` | рядом с кодом; интеграционные — `packages/db/src/__int__/audit-privileges.test.ts`, `apps/staff/test/int/identity-audit.test.ts` |
| `@crm/core/identity` | `packages/core/src/identity/index.ts` | рядом с кодом; интеграционные — `apps/staff/test/int/identity-*` |
| `@crm/core/privacy` | `packages/core/src/privacy/index.ts` | рядом с кодом; интеграционные — `apps/worker/test/int/privacy-retention.test.ts` |
| `@crm/integrations` | `packages/integrations/package.json` (exports: `graph`, `graph/dev-directory`) | `graph/*.test.ts` |
| `@crm/oidc-mock` | `packages/oidc-mock/src/index.ts`; CLI для `pnpm dev` — `src/cli.ts` | `src/*.test.ts` |
| `@crm/db` | `packages/db/src/index.ts`; тестовое — `src/testing/index.ts`; CLI — `src/migrate/cli.ts` | `src/**/*.test.ts`, `src/__int__/` |
| `@crm/web` | `packages/web/package.json` (exports: `security`, `proxy`, `health`, `testing`) | `src/**/*.test.ts` |
| `@crm/ui` | `packages/ui/package.json` (exports: `components/ui/*`, тема, локали, форматы, cookie настроек, строки, паритет каталогов, стили) | `src/**/*.test.ts` |
| `@crm/telemetry` | `packages/telemetry/src/index.ts` | `src/**/*.test.ts` |
| `apps/staff`, `apps/public` | `src/proxy.ts`, `src/app/layout.tsx` (staff) / `src/app/[locale]/[theme]/layout.tsx` (public), `src/app/api/*/route.ts`, `src/server/` | `src/**/*.test.ts`, `test/int/`, `e2e/` |
| `apps/worker` | `src/main.ts` → `runner.ts`, `modules.ts` | `src/*.test.ts`, `test/int/` |
