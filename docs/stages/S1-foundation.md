# S1. Платформа и фундамент (WP0 + WP1) — бриф этапа

> **Статус:** черновик; проходит архитектурный гейт вместе с S0 (GPT-6 Astra `xhigh` + Claude Fable 5.1 `xhigh`).
> Реализация — после одобрения. Исполнитель: Claude Opus 5.5 `medium`.
> Приёмка каждого чекпоинта: GPT-6.1 Sol `xhigh` + Claude Opus 5.5 `xhigh`.
> Основа: [architecture.md](../architecture.md) §3–§8, §12–§14 · [conventions.md](../dev/conventions.md) ·
> правила агентов — [AGENTS.md](../../AGENTS.md).

## 1. Цель

Фундамент, на котором строятся функции: монорепозиторий и локальная среда, БД с ролями и миграциями, очередь задач,
вход сотрудников через Entra ID с ролями, каркас авторизации, журнал аудита, база GDPR, инфраструктура Azure как код
и выкатка в тестовую среду.

## 2. Baseline

В каталоге только документация (`docs/`, `AGENTS.md`, `CLAUDE.md`) и исходный `.docx`.
Шаг 0 — с подтверждения пользователя: `git init`, `.gitignore`, первый коммит документации, удалённый репозиторий GitHub.

## 3. Чекпоинты

### S1.1 Монорепозиторий и локальная платформа

Сделать:

- pnpm workspaces по [conventions.md](../dev/conventions.md) §2; общие tsconfig, eslint и vitest в `packages/config`;
  eslint boundaries для модулей.
- `apps/staff` и `apps/public` (Next.js, `output: "standalone"`): `/api/healthz` (без БД) и `/api/readyz` (ping БД);
  заголовки и CSP по conventions §5; каркас i18n (`nn`, `en`).
- `apps/worker`: Graphile Worker, регистрация задач из модулей, тестовая задача `platform.ping`.
- `packages/db`: клиент Drizzle, миграции, группы ролей и базовые гранты; bootstrap локальных LOGIN-ролей.
- `packages/core/src/platform`: config (Zod), logger, ошибки, UUIDv7, `withUserContext`.
- `docker-compose.yml`: PostgreSQL 17, Azurite, Mailpit; `.env.example`.
- Dockerfile для трёх приложений: multi-stage, `node:24`, запуск не от root.
- Тест бюджета контекста `tools/context-budget.test.ts` и его проверка на синтетическом файле в 701 строку.
- `.github/workflows/ci.yml`: шаги conventions §11 без E2E и Bicep.
- Спайки (time-box 2 ч, итог — в отчёт): Graphile Worker под ролью без DDL и `add_job` из `app_public`;
  Drizzle + RLS через `set_config` в транзакции.

Проверки приёмки:

- `pnpm install --frozen-lockfile && pnpm check` — зелёные.
- `docker compose up -d && pnpm db:migrate && pnpm test:int` — зелёные, в том числе:
  - задачу, поставленную `add_job` в транзакции под `app_public`, выполняет worker; при откате транзакции задачи нет;
  - повторный `pnpm db:migrate` ничего не меняет;
  - `app_public` не читает тестовую таблицу с персональными данными.
- `pnpm dev`: `GET /api/healthz` → 200 у staff и public; `/api/readyz` → 503 при остановленной БД.
- Интеграционный тест заголовков: staff — `frame-ancestors 'none'`, public — значение `PUBLIC_FRAME_ANCESTORS`.
- Образы трёх приложений собираются и запускаются не от root.
- `docs/AI_CONTEXT_MAP.md` дополнен входами модулей.

### S1.2 Вход, доступ, аудит, база GDPR

Сделать:

- **Первым делом — спайк** Better Auth + Entra ID (time-box 3 ч): single-tenant через `tenantId`; claim `roles` →
  поле пользователя при каждом входе; вход B2B-гостя; отзыв сессий; идентификация по `oid` + `tid`.
  Не проходит → остановиться и вынести на гейт (запасной вариант D3 — Easy Auth).
- Модуль `identity`: таблицы Better Auth; пользователь расширен полями `entra_oid`, `tenant_id`, `roles`, `is_guest`,
  `active`, `last_login_at`; сессии в БД сроком ≤ 10 ч; страница «нет доступа» для пользователя без ролей; выход;
  отзыв сессий администратором.
- `requireUser()`, `can()` и `assertCan()`; политика S1 по матрице ниже.
- Модуль `audit`: `audit_log` (append-only: только INSERT для ролей приложений + триггер против UPDATE/DELETE);
  события — вход, выход, отказ в доступе, изменение ролей по claim, отзыв сессий.
- Схема ядра без сервисов и UI (они в S2): `crm` — `organizations`, `persons`, `affiliations`, `labels`;
  `activity` — `activities` (append-only).
- Модуль `privacy`: `consents`, `retention_rules`; интерфейсы PII-реестра и хуков export/erase;
  тест полноты реестра для `persons`.
- RLS: каркас политик на таблице-образце (таблицы жюри появятся в S3).
- Страницы staff: дашборд-заглушка; `/admin/users` (пользователи и роли из Entra — только чтение, отзыв сессий);
  `/admin/audit` (журнал с фильтрами); стартовая «Мои назначения» для Jury (заглушка).
- E2E-вход по conventions §10.

Матрица доступа S1:

| Действие | Admin | Advisor | Viewer | Jury |
|---|---|---|---|---|
| Вход в staff | ✓ | ✓ | ✓ | ✓ |
| Дашборд | ✓ | ✓ | ✓ | — (своя стартовая) |
| `/admin/users`, отзыв сессий | ✓ | — | — | — |
| `/admin/audit` | ✓ | — | — | — |
| «Мои назначения» | — | — | — | ✓ |

Проверки приёмки:

- Unit: маппинг claim → роли (нет ролей → «нет доступа»; неизвестные игнорируются; несколько ролей);
  матрица политик полностью.
- Интеграционные: `app_staff` не может UPDATE/DELETE `audit_log` и `activities`; `app_public` не читает `persons`,
  `organizations`, таблицы пользователей и сессий; контекст `withUserContext` не протекает между транзакциями
  при пуле из одного соединения; RLS-образец работает.
- E2E: без входа — редирект на вход; Admin открывает `/admin/audit`; Advisor и Viewer получают 403 на admin-страницах;
  Jury видит только свою стартовую; вход, выход и отзыв сессий попадают в журнал.
- Ручная проверка (в отчёте): реальный вход через Entra для каждой роли и для гостя.
- Если использовался тестовый провайдер входа — тест, что в prod-конфигурации он выключен.

### S1.3 Azure и доставка

Сделать:

- Bicep (Azure Verified Modules) для ресурсов [architecture.md](../architecture.md) §5, параметры test и prod.
  Container Apps Environment — workload profiles, только Consumption, без private endpoints и planned maintenance.
  PostgreSQL — private access и только Entra-аутентификация; geo-redundant backup — по решению D11.
  Managed identities с минимальными назначениями ролей.
- Bootstrap БД в Azure: LOGIN-принципалы managed identity → группы ролей; выполняется один раз
  под Entra-администратором PostgreSQL.
- `job-migrate`: миграции Drizzle и схема Graphile Worker под ролью `migrator`.
- `.github/workflows/deploy.yml`: OIDC-федерация в Azure; образы → ACR → `job-migrate` → новые ревизии;
  test — автоматически из main, prod — после ручного подтверждения.
- OpenTelemetry → Application Insights во всех трёх приложениях.
- `docs/ops/client-it-checklist.md` — что делает ИТ клиента: регистрация приложения, app roles, «Assignment required»,
  назначение пользователей и гостей, DNS для `crm.` и `skjema.`, права разработчика в Azure,
  запрос доступа к Norway West, проверка квоты PostgreSQL в Norway East.

Проверки приёмки:

- CI: `az bicep build` всех шаблонов; `what-if` на test resource group без неожиданных изменений.
- Тестовая среда: три приложения и job работают; вход через Entra тестовыми пользователями клиента;
  задача проходит через worker; трассировки видны в Application Insights.
- В репозитории нет секретов (secret scanning); доступ GitHub → Azure — только через федерацию.
- Ресурсы и SKU соответствуют [feasibility.md](../feasibility.md) §5: нет Dedicated-профилей и private endpoints у среды.
- Нет доступа к подписке клиента → развернуть в тестовой подписке разработчика, а проверку в среде клиента
  перенести и отметить в отчёте.

## 4. Вне объёма S1

Функции WP2–WP6 (UI CRM, формы, мероприятия, почта, бронирование, подписание, ИИ), Brreg, миграция данных,
Front Door/WAF, Defender for Storage.

## 5. Контракт конфигурации

| Переменная | staff | public | worker | Примечание |
|---|---|---|---|---|
| `APP_ENV` | ✓ | ✓ | ✓ | `local`, `test`, `prod` |
| `DATABASE_URL` | ✓ | ✓ | ✓ | только локально |
| `PGHOST`, `PGDATABASE`, `PGUSER` | ✓ | ✓ | ✓ | Azure; пароль — токен Entra через managed identity |
| `AZURE_CLIENT_ID` | ✓ | ✓ | ✓ | user-assigned managed identity |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | ✓ | — | — | секрет — в Key Vault |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | ✓ | — | — | секрет — в Key Vault |
| `BLOB_ACCOUNT_URL` | ✓ | ✓ | ✓ | доступ — managed identity |
| `PUBLIC_FRAME_ANCESTORS` | — | ✓ | — | домены сайта Squarespace клиента |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | ✓ | ✓ | ✓ | локально необязательна |
| `LOG_LEVEL` | ✓ | ✓ | ✓ | — |

## 6. Что нужно до старта

| Что | Для | Статус на 2026-10-12 |
|---|---|---|
| Одобрение гейта S0: архитектура, выполнимость, этот бриф, соглашения, AGENTS.md | всё | не проводился |
| git-репозиторий и удалённый репозиторий GitHub (чей — разработчика или клиента) | S1.1 (CI) | нет |
| Node.js 24 LTS | S1.1 | установлена v25.8.1 — поставить 24 |
| pnpm 11, Docker | S1.1 | есть, Docker запущен |
| Dev-тенант Entra или регистрация приложения для разработки | S1.2 | нет |
| Azure CLI + Bicep | S1.3 | нет |
| Доступ к подписке и тенанту клиента, домены, контакт ИТ | S1.3 | вопрос 2 в [feasibility.md](../feasibility.md) §7 |

## 7. Оценка

| Чекпоинт | Классика, ч | Агентно, ч человека |
|---|---|---|
| S1.1 | 15–25 | 8–14 |
| S1.2 | 25–30 | 13–18 |
| S1.3 | 15–25 | 10–20 |
| **Итого S1** | **55–80** | **≈ 30–55** |

## 8. Отчёт на точке остановки

Каждый чекпоинт заканчивается отчётом: изменённые файлы; команды и результаты; ручные проверки; итоги спайков
и предлагаемые изменения ADR; оставшиеся ошибки и риски; фактические часы человека и расход моделей
(для калибровки, [WORKFLOW.md](../WORKFLOW.md)).
