# S1. Контракты реализации

> Рабочее приложение к [S1-foundation.md](S1-foundation.md): ориентир, а не блокирующая спецификация.
> Отклонения допустимы, если они обоснованы и отражены в отчёте; открытые вопросы — [backlog.md](../backlog.md).

## 1. Объём схемы S1

В S1 создаются только таблицы платформы, входа, аудита и приватности. Таблицы `crm`, `activity`, `consents`
и остальных доменных модулей появляются в своих этапах (S2+) со своими контрактами.

### 1.1 `identity` (Better Auth, имена моделей переопределены)

| Таблица | Модель Better Auth | Ключевые поля и ограничения |
|---|---|---|
| `users` | `user` | `id uuid PK`; `entra_oid uuid NOT NULL`; `tenant_id uuid NOT NULL`; `UNIQUE (tenant_id, entra_oid)`; `email text NOT NULL` (см. уточнения ниже); `display_name text NOT NULL`; `roles text[] NOT NULL DEFAULT '{}'` с `CHECK (roles <@ ARRAY['Admin','Advisor','Viewer','Jury'])`; `is_guest boolean NOT NULL`; `active boolean NOT NULL DEFAULT true`; `roles_synced_at timestamptz NOT NULL`; `last_login_at timestamptz`; `created_at`, `updated_at` |
| `sessions` | `session` | `id`, `user_id → users ON DELETE CASCADE`, `token` (уникален), `expires_at` (абсолютный, см. §4), `created_at`, `ip_hash`, `user_agent_hash` |
| `accounts` | `account` | связь с провайдером `microsoft`; токены провайдера не хранятся (scopes только `openid profile email`) |
| `verifications` | `verification` | служебная таблица библиотеки |

Уточнения: `users.email text NOT NULL` — из claim `email`, при отсутствии — `preferred_username`; уникален в пределах
`tenant_id` (Better Auth требует e-mail; если спайк покажет, что у гостей с одноразовым кодом его нет, — стоп и гейт).
Токены провайдера (access/refresh/id) в `accounts` не сохраняются: database hook библиотеки обнуляет их, это проверяет тест.
Роли приложений не удаляют пользователей: только `active = false`. Ушедшие сотрудники: через срок из `retention_rules`
`email` и `display_name` анонимизируются, строка остаётся (на неё ссылается `audit_log`).

PII-реестр `identity`: `users.email`, `users.display_name`, `sessions.ip_hash`, `sessions.user_agent_hash`.

### 1.2 `audit`

`audit_log`: `id uuid PK`; `occurred_at timestamptz NOT NULL`; `actor_user_id uuid NULL → users ON DELETE RESTRICT` (только сотрудники
и гости-жюри; `NULL` = система); `action text NOT NULL` (код из перечня в коде); `target_type text NULL`;
`target_id uuid NULL`; `correlation_id text NOT NULL`; `details jsonb NOT NULL DEFAULT '{}'` — без персональных
данных заявителей и участников, только идентификаторы и коды.

- Хранение: 24 месяца, затем удаление функцией `audit.purge_before(cutoff)` (SECURITY DEFINER, владелец `migrator`,
  EXECUTE — только `app_worker`, сама пишет запись в журнал).
- UPDATE/DELETE запрещены всем ролям приложений; триггер запрещает их и владельцу. Исключение: `purge_before` выставляет
  транзакционную настройку `set_config('audit.purge', 'on', true)`, триггер пропускает только DELETE при этой настройке.

### 1.3 `privacy` (каркас)

- `retention_rules`: `id`, `category text UNIQUE` (код категории из перечня в коде модуля `privacy`; категории
  соответствуют хранилищам architecture §10.9, например `submission.payload`, `staff.departed`), `keep_for interval NOT NULL`,
  `action text CHECK (action IN ('delete','anonymize'))`, `legal_basis text NOT NULL`, `updated_by → users`, `updated_at`.
- `erasure_log`: `id`, `subject_type`, `subject_id uuid`, `executed_at`, `categories text[]` — только идентификаторы;
  служит для повторного применения удалений после восстановления из резервной копии.
- Интерфейсы (TypeScript): `PiiRegistry` (модуль → таблица → колонки → действие при удалении),
  `ExportHook(subjectId) → JSON`, `EraseHook(subjectId, tx) → отчёт`. В S1 реализуются для `identity`;
  тест полноты: каждая колонка, помеченная в схеме Drizzle (метка через общий хелпер `pii()` из `platform`), есть
  в реестре, и наоборот.

## 2. Роли БД и привилегии

| Объект | `app_public` | `app_staff` | `app_worker` | `migrator` |
|---|---|---|---|---|
| `users` | — | SELECT/INSERT/UPDATE (без DELETE) | SELECT, UPDATE (`roles`, `active`, `roles_synced_at`) | владелец |
| `sessions`, `accounts`, `verifications` | — | SELECT/INSERT/UPDATE/DELETE | SELECT, DELETE `sessions` | владелец |
| `audit_log` | — | SELECT, INSERT | SELECT, INSERT | владелец |
| `audit.purge_before()` | — | — | EXECUTE | владелец |
| `retention_rules` | — | SELECT; INSERT/UPDATE (политика: только Admin) | SELECT | владелец |
| `erasure_log` | — | SELECT | SELECT, INSERT | владелец |
| `queue.enqueue_log` | — | — | SELECT, DELETE | владелец |
| `queue.enqueue_public()` | EXECUTE | — | — | владелец |
| `queue.enqueue_staff()` | — | EXECUTE | — | владелец |
| схема `graphile_worker` | — | — | USAGE + права, нужные worker | владелец |

- Объекты создаются под `SET ROLE migrator`, поэтому принадлежат групповой роли, а RLS действует для ролей приложений.
- RLS в S1 проверяется на таблице-образце, которую создаёт интеграционный тест (не миграция).
- S1.1 выдаёт гранты только на объекты платформы (`queue`, схема очереди); гранты таблиц `identity`, `audit`, `privacy`
  появляются в S1.2 вместе с таблицами.

## 3. Очередь задач

- Прямого доступа к `graphile_worker.add_job` у ролей `app_public` и `app_staff` нет.
- `queue.enqueue_public(task text, payload jsonb, idempotency_key text) → bigint` — SECURITY DEFINER, владелец `migrator`,
  `SET search_path = pg_catalog, pg_temp`; payload — только ссылки на уже записанные строки, наличие проверяется;
  `job_key`, `run_at`, `priority`, `max_attempts` вызывающий не задаёт.
- Белые списки `enqueue_public` и `enqueue_staff` расширяются по этапам — задача добавляется той же миграцией, что и её
  таблица. В S1 оба списка содержат только `platform.ping` с payload `{}`. Далее: `submission.process` вместе с
  `submissions` (S2), `webhook.ingest` вместе с `inbound_webhooks` (S2).
- `queue.enqueue_log`: `task text`, `idempotency_key text`, `job_id bigint`, `created_at timestamptz`,
  `UNIQUE (task, idempotency_key)`. Повтор ключа — тихий no-op, возвращает существующий `job_id` (транзакция вызывающего
  не прерывается). Записи старше 30 дней удаляет задача worker.
- Каждое публичное действие (форма, отписка, подтверждение согласия, отмена брони) — строка `submissions` своего вида
  и постановка задачи; токены в ссылках и формах — подписанные stateless-токены, а не хранимые на сервере.
- Приёмка S1.1: из `app_public` отклоняются задача вне списка, payload с лишними полями, прямой вызов
  `graphile_worker.add_job`; повтор ключа возвращает тот же `job_id`.

## 4. Сессии и актуальность прав

- Срок сессии — 8 ч абсолютный, без продления от активности.
- На каждом запросе `requireUser()` читает `users.active` и `users.roles` из БД (без кэша дольше запроса).
- Роли обновляются при каждом входе из claim `roles` и задачей `roles.sync` каждые 15 мин
  (Graph, `Application.Read.All` у `id-worker`). Максимальная задержка снятия роли — 15 мин.
- Отзыв администратором удаляет сессии пользователя немедленно.
- Отключение сотрудника: ИТ блокирует учётку в Entra и снимает назначение; администратор CRM отзывает сессии.
- Приёмка S1.2: повтор запроса со старым cookie после отзыва → 401; сессия старше 8 ч при непрерывной активности
  → 401; снятие роли через `roles.sync` → 403 в течение одного цикла задачи.
- MFA обеспечивает политика тенанта; требование клиента и фактическая политика фиксируются в чек-листе ИТ (S1.3).

## 5. Маршруты без входа и исходящие вызовы

| Приложение | Маршрут | Защита вместо входа |
|---|---|---|
| staff | `/api/healthz`, `/api/readyz` | без данных; ответ — только статус |
| staff | `/api/auth/*` (Better Auth) | протокол OIDC: state, PKCE, nonce, проверка issuer |
| public | все маршруты | капча, rate limit, Zod, лимиты размера; запись — только через §3 |

Тест S1.2 перечисляет route handlers и server actions `apps/staff`; любой обработчик вне таблицы без
`requireUser()` проваливает тест.

Разрешённые исходящие вызовы вне worker: staff → Entra ID (вход), staff/public → Brreg (только чтение, через адаптер),
public → сервис капчи (проверка токена), staff/public → Blob (выдача SAS / запись в карантин). Всё с побочными
эффектами во внешних системах — только worker.

## 6. Соединения с PostgreSQL

- Azure: пароль — токен Entra, получаемый через managed identity в callback пароля драйвера; переподключение при
  истечении токена.
- Размеры пулов: staff 5, public 3, worker 4 + 1 соединение LISTEN Graphile Worker, migrate 2. Максимум реплик в Bicep:
  staff 2, public 2, worker 1 — итого не больше 33 соединений из ~50 доступных на B1ms.
- Worker подключается напрямую, не через встроенный PgBouncer (LISTEN/NOTIFY).
- Bootstrap в Azure: `id-migrate` назначен Entra-администратором сервера в Bicep; `job-migrate` работает внутри VNet,
  идемпотентно создаёт принципалы managed identity, выдаёт им групповые роли и запускает миграции под `SET ROLE migrator`.

## 7. Платформенные типы

- `UserContext` (`id`, `roles`, `isGuest`) определён в `platform`; `withUserContext(tx, ctx)` не импортирует `identity`.
- Телеметрия: из URL-атрибутов удаляются query и сегменты пути с токенами (`/t/<token>` и т.п.).
