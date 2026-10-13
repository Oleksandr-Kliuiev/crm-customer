# S1. Платформа и фундамент (WP0 + WP1) — бриф этапа

> **Статус:** в работе (архитектура утверждена пользователем 2026-10-13). Бриф — ориентир, а не блокирующая спецификация. Исполнитель: Claude Opus 5.5 `medium`.
> Приёмка каждого чекпоинта: GPT-6.1 Sol `xhigh` + Claude Opus 5.5 `xhigh`.
> Основа: [architecture.md](../architecture.md) §3–§8, §12–§14 · [conventions.md](../dev/conventions.md) ·
> правила агентов — [AGENTS.md](../../AGENTS.md).
> **Контракты (схема, привилегии, очередь, сессии, маршруты, соединения) — [S1-contracts.md](S1-contracts.md);
> при расхождении действует он.**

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
  заголовки и CSP по conventions §5; каркас i18n (`nb`, `en`); светлая/тёмная тема (системная + переключатель).
- `apps/worker`: Graphile Worker, регистрация задач из модулей, тестовая задача `platform.ping`.
- `packages/db`: клиент Drizzle, миграции, группы ролей и гранты по contracts §2, функции `queue.enqueue_public/staff`
  (contracts §3); миграции выполняются под `SET ROLE migrator`; bootstrap локальных LOGIN-ролей.
- `packages/core/src/platform`: config (Zod), logger, ошибки, UUIDv7, `UserContext` и `withUserContext` (contracts §7),
  редактирование токенов в телеметрии.
- `docker-compose.yml`: PostgreSQL 17, Azurite, Mailpit; `.env.example`.
- Dockerfile для трёх приложений: multi-stage, `node:24`, запуск не от root.
- Тест бюджета контекста `tools/context-budget.test.ts` и его проверка на синтетическом файле в 701 строку.
- `.github/workflows/ci.yml`: шаги conventions §11 без E2E и Bicep.
- Спайки (time-box 2 ч, итог — в отчёт): Graphile Worker под ролью без DDL и `add_job` внутри SECURITY DEFINER
  функции; Drizzle + RLS через `set_config` в транзакции.

Проверки приёмки:

- `pnpm install --frozen-lockfile && pnpm check` — зелёные.
- `docker compose up -d && pnpm db:migrate && pnpm test:int` — зелёные, в том числе:
  - задачу `platform.ping`, поставленную `queue.enqueue_public` в транзакции под `app_public`, выполняет worker;
    при откате транзакции задачи нет; повтор с тем же ключом возвращает тот же `job_id`;
  - из `app_public` отклоняются: задача вне белого списка, payload с лишними полями, прямой вызов `graphile_worker.add_job`;
  - повторный `pnpm db:migrate` ничего не меняет;
  - гранты S1.1 — только на объекты платформы (contracts §2).
- `pnpm dev`: `GET /api/healthz` → 200 у staff и public; `/api/readyz` → 503 при остановленной БД.
- Интеграционный тест заголовков: staff — `frame-ancestors 'none'`, public — значение `PUBLIC_FRAME_ANCESTORS`.
- Образы трёх приложений собираются и запускаются не от root.
- `docs/AI_CONTEXT_MAP.md` дополнен входами модулей.

### S1.2 Вход, доступ, аудит, база GDPR

Сделать:

- **Первым делом — спайк** Better Auth + Entra ID (time-box 3 ч): single-tenant через `tenantId`; claim `roles` →
  поле пользователя при каждом входе (`overrideUserInfoOnSignIn`); вход B2B-гостя, распознавание гостя (optional claim
  `acct`), наличие claim `email` у гостей с одноразовым кодом; отзыв сессий; выход из Entra; переименование моделей
  в `users`/`sessions`/`accounts`/`verifications`; идентификация по `oid` + `tid`; claim `email` или `preferred_username`
  у всех типов учёток; database hook, обнуляющий токены провайдера.
  Не проходит → остановиться и вынести на гейт (запасной вариант D3 — Easy Auth).
- Модуль `identity` по contracts §1.1 и §4: сессии 8 ч без продления, роли и `active` из БД на каждом запросе,
  задача `roles.sync` (Graph через fake-адаптер локально), страница «нет доступа», выход, отзыв сессий администратором.
- `requireUser()`, `can()` и `assertCan()`; политика S1 по матрице ниже.
- Модуль `audit` по contracts §1.2: события — вход, выход, отказ в доступе, изменение ролей, отзыв сессий;
  `audit.purge_before`.
- Модуль `privacy` по contracts §1.3: `retention_rules`, `erasure_log`, интерфейсы PII-реестра и хуков export/erase,
  реализация для `identity`, тест полноты реестра. Таблицы `crm`, `activity`, `consents` — в S2.
- RLS: каркас `withUserContext`; проверка на таблице-образце, создаваемой интеграционным тестом.
- Тест маршрутов: перечисляет route handlers и server actions staff; всё вне contracts §5 обязано вызывать `requireUser()`.
- CI: добавить шаг E2E smoke.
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
- Интеграционные: привилегии по матрице contracts §2 (включая запрет UPDATE/DELETE `audit_log` и чтение журнала
  `app_staff`); контекст `withUserContext` не протекает между транзакциями при пуле из одного соединения;
  RLS-образец работает; тест маршрутов проходит; `app_public` не читает таблицы `identity` и `audit_log`;
  токены провайдера в `accounts` не сохраняются.
- Сессии (contracts §4): старый cookie после отзыва → 401; сессия старше 8 ч при непрерывной активности → 401;
  снятие роли через `roles.sync` → 403 в течение одного цикла.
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
- Bootstrap БД в Azure по contracts §6: `id-migrate` — Entra-администратор сервера (Bicep); `job-migrate` внутри VNet
  идемпотентно создаёт принципалы, выдаёт группы ролей, мигрирует Drizzle и Graphile Worker под `SET ROLE migrator`.
- Соединения по contracts §6: callback токена Entra, размеры пулов, worker без PgBouncer.
- Storage и Key Vault — сетевая модель и роли из [architecture.md](../architecture.md) §5 (публичная конечная точка,
  без shared key, user-delegation SAS, роли на уровне контейнеров и секретов).
- Тестовая среда: workflow запуска/остановки PostgreSQL по расписанию, cron-скейлер KEDA для worker (architecture §13).
- `.github/workflows/deploy.yml`: OIDC-федерация в Azure; образы → ACR → `job-migrate` → новые ревизии;
  test — автоматически из main, prod — после ручного подтверждения.
- OpenTelemetry → Application Insights во всех трёх приложениях.
- `docs/ops/client-it-checklist.md` — что делает ИТ клиента: регистрация приложения, app roles, «Assignment required»,
  назначение пользователей и гостей, DNS для `crm.` и `skjema.`, права разработчика в Azure,
  запрос доступа к Norway West, проверка квоты PostgreSQL в Norway East, фактическая политика MFA для приложения,
  ротация секрета клиента Entra (не реже раза в 24 мес.), проверка geo-backup на Burstable (D11), доступность
  Container Apps, PostgreSQL Flexible Server и Key Vault в Norway West (если нет — резервный регион EU с исключением в ROPA
  или отказ от регионального RTO).

Проверки приёмки:

- CI: `az bicep build` всех шаблонов; `what-if` на test resource group без неожиданных изменений.
- Тестовая среда, начиная с полностью остановленной (БД остановлена, приложения на нуле): workflow запуска поднимает
  БД, поставленная задача выполняется worker'ом; три приложения и job работают; вход через Entra тестовыми пользователями клиента;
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
| `DATABASE_URL_STAFF`, `DATABASE_URL_PUBLIC`, `DATABASE_URL_WORKER` | своя | своя | своя | только локально; каждое приложение читает только свою (роль своей группы) |
| `DATABASE_URL_MIGRATE` | — | — | — | только локально: `pnpm db:migrate` (`crm_migrate` → `SET ROLE migrator`) |
| `DATABASE_URL_ADMIN`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | — | — | — | только локально: bootstrap ролей (только loopback) и docker compose |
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
