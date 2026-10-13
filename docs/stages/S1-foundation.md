# S1. Платформа и фундамент (WP0 + WP1) — бриф этапа

> **Статус:** в работе (архитектура утверждена пользователем 2026-10-13). Бриф — ориентир, а не блокирующая спецификация. Исполнитель: Claude Opus 5.5 `medium`.
> **2026-10-13:** S1.1 и S1.2 реализованы (main `3a1a588`, CI зелёный; независимая приёмка — по запросу пользователя).
> Инфраструктура Azure отменена решением пользователя ([architecture.md](../architecture.md) v0.2, D17–D29): чекпоинт S1.3 «Azure
> и доставка» отменён и заменён двумя — [S1.3-local-prod.md](S1.3-local-prod.md) (production-like стек локально) и
> [S1.4-hostinger.md](S1.4-hostinger.md) (VPS Hostinger). Текст ниже об Azure сохранён как история.
> Приёмка каждого чекпоинта: GPT-6.1 Sol `xhigh` + Claude Opus 5.5 `xhigh` — по запросу пользователя ([WORKFLOW.md](../WORKFLOW.md)).
> Старт S1.3 — после архитектурного гейта S0.1 по v0.2 или явного решения пользователя ([S1.3-local-prod.md](S1.3-local-prod.md) §8).
> Основа: [architecture.md](../architecture.md) §3–§8, §12–§14 · [conventions.md](../dev/conventions.md) ·
> правила агентов — [AGENTS.md](../../AGENTS.md).
> **Контракты (схема, привилегии, очередь, сессии, маршруты, соединения) — [S1-contracts.md](S1-contracts.md);
> при расхождении действует он.**

## 1. Цель

Фундамент, на котором строятся функции: монорепозиторий и локальная среда, БД с ролями и миграциями, очередь задач,
вход сотрудников через Entra ID с ролями, каркас авторизации, журнал аудита, база GDPR, production-like стек на Docker Compose
(сначала локально — S1.3) и выкатка на VPS Hostinger (S1.4). До 2026-10-13 здесь стояли «инфраструктура Azure как код
и выкатка в тестовую среду» — отменено.

## 2. Baseline

В каталоге только документация (`docs/`, `AGENTS.md`, `CLAUDE.md`) и исходный `.docx`.
Шаг 0 — с подтверждения пользователя: `git init`, `.gitignore`, первый коммит документации, удалённый репозиторий GitHub.

## 3. Чекпоинты

### S1.1 Монорепозиторий и локальная платформа — реализовано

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

### S1.2 Вход, доступ, аудит, база GDPR — реализовано

Сделать:

- **Первым делом — спайк** Better Auth + Entra ID (time-box 3 ч): single-tenant через `tenantId`; claim `roles` →
  поле пользователя при каждом входе (`overrideUserInfoOnSignIn`); вход B2B-гостя, распознавание гостя (optional claim
  `acct`), наличие claim `email` у гостей с одноразовым кодом; отзыв сессий; выход из Entra; переименование моделей
  в `users`/`sessions`/`accounts`/`verifications`; идентификация по `oid` + `tid`; claim `email` или `preferred_username`
  у всех типов учёток; database hook, обнуляющий токены провайдера.
  Не проходит → остановиться и вынести на гейт (запасной вариант D3 — Easy Auth; отменён 2026-10-13 вместе с Azure).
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

### S1.3 Azure и доставка — отменено 2026-10-13

> Отменено вместе с инфраструктурой Azure (D1, D2 в части Flexible Server, D7, D8, D11, D12 — [architecture.md](../architecture.md) §14).
> Замена: [S1.3-local-prod.md](S1.3-local-prod.md) — production-like стек локально, удаление Azure из кода, файлы и сканирование,
> сертификаты Entra, копии и восстановление; [S1.4-hostinger.md](S1.4-hostinger.md) — VPS Hostinger, выкатка из CI, внешние копии,
> мониторинг, регистрации Entra для prod. Из списка ниже в силе по смыслу: чек-лист ИТ клиента (без пунктов про Azure) — S1.4;
> адаптер Graph и `roles.sync` с реальным Entra — S1.3 (локально против mock) и S1.4 (живой тенант). Остальное не выполняется.

Сделать (не выполняется):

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

Проверки приёмки (не выполняются):

- CI: `az bicep build` всех шаблонов; `what-if` на test resource group без неожиданных изменений.
- Тестовая среда, начиная с полностью остановленной (БД остановлена, приложения на нуле): workflow запуска поднимает
  БД, поставленная задача выполняется worker'ом; три приложения и job работают; вход через Entra тестовыми пользователями клиента;
  задача проходит через worker; трассировки видны в Application Insights.
- В репозитории нет секретов (secret scanning); доступ GitHub → Azure — только через федерацию.
- Ресурсы и SKU соответствуют [feasibility.md](../feasibility.md) §5: нет Dedicated-профилей и private endpoints у среды.
- Нет доступа к подписке клиента → развернуть в тестовой подписке разработчика, а проверку в среде клиента
  перенести и отметить в отчёте.

## 4. Вне объёма S1

Функции WP2–WP6 (UI CRM, формы, мероприятия, почта, бронирование, подписание, ИИ), Brreg, миграция данных.
Front Door/WAF и Defender for Storage сняты вместе с Azure; сканирование загрузок — ClamAV (D21), его платформенный
срез входит в S1.3.

## 5. Контракт конфигурации

> Действовал для S1.1–S1.2. С S1.3 контракт — [S1.3-local-prod.md](S1.3-local-prod.md) §5: строки с пометкой «Azure»
> удаляются из кода, секреты вне `APP_ENV=local` — только из файлов (`<ИМЯ>_FILE`).

| Переменная | staff | public | worker | Примечание |
|---|---|---|---|---|
| `APP_ENV` | ✓ | ✓ | ✓ | `local`, `test`, `prod` |
| `DATABASE_URL_STAFF`, `DATABASE_URL_PUBLIC`, `DATABASE_URL_WORKER` | своя | своя | своя | только локально; каждое приложение читает только свою (роль своей группы) |
| `DATABASE_URL_MIGRATE` | — | — | — | только локально: `pnpm db:migrate` (`crm_migrate` → `SET ROLE migrator`) |
| `DATABASE_URL_ADMIN`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | — | — | — | только локально: bootstrap ролей (только loopback) и docker compose |
| `PGHOST`, `PGDATABASE`, `PGUSER` | ✓ | ✓ | ✓ | Azure (отменено, удаляются в S1.3) |
| `AZURE_CLIENT_ID` | ✓ | ✓ | ✓ | Azure (отменено, удаляется в S1.3) |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | ✓ | — | — | секрет — с S1.3 файл (`BETTER_AUTH_SECRET_FILE`) |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | ✓ | — | — | секрет — только для mock; с S1.3 вне `local` — сертификат |
| `BLOB_ACCOUNT_URL` | ✓ | ✓ | ✓ | Azure Blob (отменено, удаляется в S1.3) |
| `PUBLIC_FRAME_ANCESTORS` | — | ✓ | — | домены сайта Squarespace клиента |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | ✓ | ✓ | ✓ | Application Insights (отменено, удаляется в S1.3) |
| `LOG_LEVEL` | ✓ | ✓ | ✓ | — |

## 6. Что нужно до старта

| Что | Для | Статус на 2026-10-12 (обновлено 2026-10-13) |
|---|---|---|
| Одобрение гейта S0: архитектура, выполнимость, этот бриф, соглашения, AGENTS.md | всё | архитектура v0.1 утверждена пользователем 2026-10-13; v0.2 (VPS) — ревью не проводилось |
| git-репозиторий и удалённый репозиторий GitHub (чей — разработчика или клиента) | S1.1 (CI) | есть, CI зелёный |
| Node.js 24 LTS | S1.1 | есть |
| pnpm 11, Docker | S1.1 | есть, Docker запущен |
| Dev-тенант Entra или регистрация приложения для разработки | S1.2 | на 2026-10-12 нет; автоматические проверки S1.2 — на mock; живой вход, если не проверен в S1.2, — в S1.4 |
| ~~Azure CLI + Bicep~~ | ~~S1.3~~ | не нужны (Azure отменён) |
| Docker с ≥ 12 ГБ памяти для контейнеров (ClamAV) или local override с уменьшенными лимитами | S1.3 | см. [S1.3-local-prod.md](S1.3-local-prod.md) §8 |
| VPS Hostinger, аккаунты хранилищ копий и мониторинга, тенант клиента, домены, контакт ИТ | S1.4 | вопросы 2, 14–17 в [feasibility.md](../feasibility.md) §7; [S1.4-hostinger.md](S1.4-hostinger.md) §3 |

## 7. Оценка

| Чекпоинт | Классика, ч | Агентно, ч человека |
|---|---|---|
| S1.1 | 15–25 | 8–14 |
| S1.2 | 25–30 | 13–18 |
| ~~S1.3 (Azure)~~ | ~~15–25~~ | ~~10–20~~ |
| S1.3a Код: конфигурация, Entra, файлы и сканирование | 10–14 | 6–9 |
| S1.3b Локальный production-like стек, копии, выкатка | 14–20 | 8–13 |
| S1.4 VPS Hostinger | 10–17 | 7–12 |
| **Итого S1** | **74–106** | **≈ 42–66** |

С 2026-10-13: S1 = WP0 (40–60) + WP1 (30–40) + ≈ 4–6 ч, перенесённых из WP3 (платформенный срез файлов и сканирования; WP3
уменьшен на столько же — feasibility §4.1). Рост WP0 против Azure-варианта (25–40) — эксплуатация VPS и меры по итогам
проработки: изоляция восстановления, защита хранилищ копий, логи без PII, откат выкатки, сетевое разделение, ограничение
дисков. Человеческие часы S1.4 сжимаются слабо: покупка, DNS, тенант клиента, учение на живом сервере.

## 8. Отчёт на точке остановки

Каждый чекпоинт заканчивается отчётом: изменённые файлы; команды и результаты; ручные проверки; итоги спайков
и предлагаемые изменения ADR; оставшиеся ошибки и риски; фактические часы человека и расход моделей
(для калибровки, [WORKFLOW.md](../WORKFLOW.md)).
