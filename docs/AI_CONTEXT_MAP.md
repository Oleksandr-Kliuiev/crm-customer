# AI Context Map

S1.1: монорепозиторий, платформа, очередь, приложения, образы и интеграционные тесты. Карта дополняется
по мере появления модулей (модуль → входные файлы → тесты).

| Задача | Читать сначала | Не загружать целиком |
|---|---|---|
| Правила для агентов, инварианты, команды | [../AGENTS.md](../AGENTS.md) | — |
| Текущий этап S1: объём, проверки, точка остановки | [stages/S1-foundation.md](stages/S1-foundation.md) | — |
| Контракты S1: схема, привилегии, очередь, сессии, маршруты | [stages/S1-contracts.md](stages/S1-contracts.md) | — |
| Открытые технические вопросы | [backlog.md](backlog.md) | — |
| Как писать код и тесты | [dev/conventions.md](dev/conventions.md) | — |
| Требования клиента | [source/prosjektplan.md](source/prosjektplan.md) | `Prosjektplan CRM-system.docx` (бинарный исходник) |
| Архитектура: стиль, Azure, доступ | [architecture.md](architecture.md) §1–§6 | — |
| Модули, структура репозитория, модель данных | [architecture.md](architecture.md) §7–§9 | — |
| Потоки, фоновые задачи, безопасность, CI/CD | [architecture.md](architecture.md) §10–§13 | — |
| Выполнимость по функциям, оценки, расходы, вопросы клиенту | [feasibility.md](feasibility.md) §1–§7 | — |
| Проверенные факты о сервисах, ценах и праве (с датой и источниками) | [feasibility.md](feasibility.md) §3, §5, §8 | — |
| Роли моделей, гейты, статус стадий | [WORKFLOW.md](WORKFLOW.md) | — |
| Корневые скрипты, workspace, версии Node/pnpm, supply-chain настройки | `package.json`, `pnpm-workspace.yaml`, `.nvmrc` | `pnpm-lock.yaml` |
| Общие tsconfig, ESLint (правила границ модулей и классов UI), Vitest | `packages/config/` (`tsconfig.base.json`, `eslint/index.js`, `eslint/module-boundaries.js`, `eslint/design-classes.js`, `eslint/ui-attribute-literals.js`, `vitest.shared.js`), корневые `eslint.config.js`, `vitest.config.ts` | — |
| Платформа: конфигурация из env (Zod) | `packages/core/src/platform/config/` (`load.ts`, `schema.ts`), `.env.example` | — |
| Платформа: логгер без PII, correlation id | `packages/core/src/platform/logger/` | — |
| Платформа: ошибки, UUIDv7, `UserContext`/`withUserContext`, редактирование URL в телеметрии | `packages/core/src/platform/` (`errors.ts`, `ids.ts`, `user-context.ts`, `telemetry/redact-url.ts`); публичный API — `index.ts` | — |
| БД: клиент Drizzle, пулы, readiness-пинг | `packages/db/src/client.ts`, `packages/db/src/index.ts`; правила — `packages/db/AGENTS.md` | — |
| БД: роли, гранты, очередь `queue.enqueue_*`, миграции | `packages/db/AGENTS.md`, `packages/db/src/migrate/run.ts`, `packages/db/src/bootstrap/` | `packages/db/migrations/*` (только нужную), `migrations/meta/*` |
| Фоновые задачи: контракт обработчика (`defineJob`, `JobMap`), `platform.ping` | `packages/core/src/platform/jobs/define.ts`, `packages/core/src/platform/jobs.ts` | — |
| Worker: запуск Graphile Worker, регистрация задач модулей, остановка | `apps/worker/src/main.ts`, `runner.ts`, `modules.ts` (список `jobs` модулей), `tasks.ts` | — |
| Next.js-приложения (staff :3000, public :3001): каркас, i18n, тема, proxy, 404 | `apps/<app>/AGENTS.md`, `next.config.ts`, `src/proxy.ts`, `src/i18n/`; staff — `src/app/layout.tsx`, `src/server/preferences.ts`; public — `src/app/[locale]/[theme]/layout.tsx`, `src/theme-segment.ts`, `src/app/global-not-found.tsx` | `.next/` |
| Язык и форматы: локали UI и next-intl (`en` → `en-GB`), Accept-Language, именованные форматы, cookie настроек | `packages/ui/src/i18n/` (`locales.ts`, `negotiate.ts`, `formats.ts`), `packages/ui/src/preferences/cookies.ts` | — |
| Тема: cookie (staff) или `?theme` (public), `<html data-theme>` с сервера, переключатель | `packages/ui/src/theme/` (`preference.ts`, `store.ts`, `theme-toggle.tsx`), `packages/ui/src/layout/root-document.tsx` | — |
| E2E (Playwright): фокус, тема и язык в браузере против standalone-серверов | `playwright.config.ts`, `tools/e2e/` (`serve.ts`, `support.ts`), `apps/<app>/e2e/` | `playwright-report/`, `test-results/` |
| Заголовки безопасности и CSP, `/api/healthz`, `/api/readyz` | `packages/web/src/security/` (`csp.ts`, `headers.ts`, `proxy.ts`), `packages/web/src/health/handlers.ts` | — |
| UI: токены темы, shadcn-компоненты, переключатели темы и языка, общие строки | `packages/ui/README.md`, `packages/ui/src/` (`styles/globals.css`, `components/ui/`, `theme/`, `i18n/`, `layout/app-shell.tsx`, `layout/root-document.tsx`), `packages/ui/messages/`, `components.json` (пакет и `apps/*`) | — |
| Дизайн-система: правила UI и значения токенов | [design/design-system.md](design/design-system.md) (§5 компоненты, §9 доступность, §10 i18n, §11 темы), [design/tokens.md](design/tokens.md) | — |
| Тест токенов (темы, `@theme`, контраст, hex; шкалы, тени, фокус — `tokens-scale.test.ts`) и lint запрещённых классов | `packages/ui/src/styles/tokens.test.ts`, `tokens-scale.test.ts` + `tokens-spec/` (`expected.ts` — таблицы из tokens.md), `packages/config/eslint/design-classes.js` | — |
| Шрифт Inter (только staff) | `apps/staff/src/app/fonts.ts` | — |
| Строки интерфейса приложения | `apps/<app>/messages/{nb,en}.json` (общие — `packages/ui/messages/`) | — |
| Телеметрия OpenTelemetry → Application Insights | `packages/telemetry/src/` (`start.ts`, `redacting-span-processor.ts`); вызов — `apps/*/src/instrumentation-node.ts`, `apps/worker/src/main.ts` | — |
| Интеграционные тесты: очередь, гранты, повторный migrate | `packages/db/src/__int__/` (`queue.test.ts`, `migrate.test.ts`) | — |
| Интеграционные тесты: worker выполняет `platform.ping` | `apps/worker/test/int/ping.test.ts` | — |
| Интеграционные тесты: заголовки, CSP, healthz/readyz на standalone-сервере | `apps/staff/test/int/server.test.ts`, `apps/public/test/int/server.test.ts` | — |
| Тестовые помощники: PostgreSQL в Testcontainers с миграциями, env из `.env.example`, сборка и запуск standalone, проверки nonce и атрибутов `<html>` | `packages/db/src/testing/` (`@crm/db/testing`), `packages/web/src/testing/` (`@crm/web/testing`: `next-server.ts`, `page-checks.ts`) | — |
| Docker-образы (multi-stage, `node:24` по digest, не root) | `apps/<app>/Dockerfile`, `.dockerignore`; сборка из корня: `docker build -f apps/<app>/Dockerfile .`; smoke: `tools/ci/image-smoke.sh <app>` | — |
| Локальная среда (PostgreSQL 17, Azurite, Mailpit) | `docker-compose.yml`, `.env.example` | — |
| Бюджет контекста (≤ 700 строк), сбор тестов проектами Vitest, отсутствие циклов модулей core | `tools/context-budget.ts`, `tools/*.test.ts` | — |
| CI | `.github/workflows/ci.yml` | — |

## Входные файлы пакетов и приложений

| Пакет / приложение | Публичный вход | Тесты |
|---|---|---|
| `@crm/config` | `packages/config/package.json` (exports: tsconfig, eslint, vitest) | `packages/config/eslint/*.test.ts` |
| `@crm/core/platform` | `packages/core/src/platform/index.ts` | рядом с кодом (`*.test.ts`) |
| `@crm/db` | `packages/db/src/index.ts`; тестовое — `src/testing/index.ts`; CLI — `src/migrate/cli.ts` | `src/**/*.test.ts`, `src/__int__/` |
| `@crm/web` | `packages/web/package.json` (exports: `security`, `proxy`, `health`, `testing`) | `src/**/*.test.ts` |
| `@crm/ui` | `packages/ui/package.json` (exports: `components/ui/*`, тема, локали, форматы, cookie настроек, строки, паритет каталогов, стили) | `src/**/*.test.ts` |
| `@crm/telemetry` | `packages/telemetry/src/index.ts` | `src/**/*.test.ts` |
| `apps/staff`, `apps/public` | `src/proxy.ts`, `src/app/layout.tsx` (staff) / `src/app/[locale]/[theme]/layout.tsx` (public), `src/app/api/*/route.ts`, `src/server/` | `src/**/*.test.ts`, `test/int/`, `e2e/` |
| `apps/worker` | `src/main.ts` → `runner.ts`, `modules.ts` | `src/*.test.ts`, `test/int/` |
