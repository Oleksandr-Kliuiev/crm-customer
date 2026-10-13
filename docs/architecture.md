# Архитектура CRM-системы — черновик v0.1

> **Статус:** черновик для архитектурного гейта (GPT-6 Astra `xhigh` + Claude Fable 5.1 `xhigh`) — гейт **не проводился**.
> Подготовлен Claude Opus 5.5 по прямому запросу пользователя, 2026-10-12.
> Требования: [source/prosjektplan.md](source/prosjektplan.md) (выгрузка из `Prosjektplan CRM-system.docx`).
> Выполнимость, оценки, расходы: [feasibility.md](feasibility.md).

## 1. Контекст и ограничения

**Заказчик.** Норвежская организация, 8 сотрудников-консультантов (rådgivarar). Процессы: консультирование,
приём и оценка заявок (стартапы и компании, жюри), конференции и курсы, работа с партнёрами.
Используют Microsoft 365 / Outlook, сайт — на Squarespace.

**Цель.** Заменить разрозненные инструменты («lappeteppet») одной системой: компании и контакты,
история взаимодействий, формы, мероприятия, заявки, рассылки, бронирование встреч, BankID-подписание, ИИ-помощь.

**Решение пользователя от 2026-10-12:** развёртывание в **Azure**, вход сотрудников через **Microsoft Entra ID**.
Next.js сохраняется; Supabase и Vercel исключаются.

**Нефункциональные требования (рабочие допущения):**

| Параметр | Значение |
|---|---|
| Пользователи | 8 сотрудников + единицы внешних членов жюри |
| Объём данных | до 10–20 тыс. персон/компаний, документы — десятки ГБ |
| Публичная нагрузка | сотни–тысячи отправок форм в год, пики при открытии регистрации |
| Доступность | один регион; RPO ≤ 15 мин (PITR), RTO ≤ 1 рабочий день |
| Размещение данных | Норвегия (Norway East); ИИ-обработка — в пределах EU/EEA |
| Публичные страницы | WCAG 2.1 AA (закон: WCAG 2.0 AA для частных, WCAG 2.1 + заявление о доступности для публичных организаций; рабочее место сотрудников не подпадает) |
| Язык интерфейса | нюношк (основной), английский — для публичных форм (уточнить) |

## 2. Что меняется относительно плана

| В плане | В архитектуре | Причина |
|---|---|---|
| Supabase (Postgres, Auth, RLS, Realtime, Storage) | Azure Database for PostgreSQL Flexible Server + Entra ID + Blob Storage | Всё в Azure, данные в Норвегии, аутентификация — у Entra |
| Vercel | Azure Container Apps (три приложения из одного репозитория) | Требование «деплой в Azure» |
| Supabase Auth, своя 2FA | Entra ID (OIDC); MFA/Conditional Access — политика тенанта клиента | 2FA «бесплатно», учётки уже есть в M365 |
| Database-триггеры / webhooks Supabase | Очередь задач в Postgres (Graphile Worker) + отдельный `worker` | Повторы, идемпотентность, тестируемость |
| Supabase Realtime | Не нужен (8 пользователей): ревалидация/поллинг | Меньше движущихся частей |
| Resend / SendGrid | Brevo (компания и хранение данных в EU) за интерфейсом `EmailPort` | Azure Communication Services Email выводится из эксплуатации 30.09.2028, Microsoft не рекомендует новые подключения; Exchange Online не предназначен для массовых рассылок |
| Cal.com (≈1 200 кр/мес) | Общая страница Microsoft Bookings (входит в M365 Business Basic/Standard/Premium, E1/E3/E5) + синхронизация через Graph; своё бронирование на Graph — запасной вариант | Entra/Graph уже есть; Cal.com становится лишним звеном и затратой |
| OpenAI/Anthropic API напрямую | Azure OpenAI, развёртывание Data Zone Standard EU, за интерфейсом `LlmPort` | Данные под DPA Microsoft, обработка в EU Data Boundary; у Claude в Foundry нет обработки только в EU |
| Signicat / Scrive | Провайдер BankID-подписания за интерфейсом `SigningPort`; выбор по предложениям (Signicat, Scrive, Idura, Posten Signering) | BankID доступен только через провайдеров; цены и модели интеграции у них сильно различаются |
| Brreg API | Без изменений | Открытый API |
| Cursor/Lovable + Claude 3.5 Sonnet / GPT-4o | Claude Code по workflow проекта ([WORKFLOW.md](WORKFLOW.md)) | Модели устарели; Lovable завязан на Supabase |

## 3. Архитектурный стиль

**Модульный монолит**: один репозиторий, общие доменные модули, три развёртываемых процесса.

- **`staff`** — Next.js: рабочее место сотрудников и жюри. Только после входа через Entra ID. Не встраивается во фреймы.
- **`public`** — Next.js: анонимный «приёмный» слой — формы, регистрация, опросы, бронирование, отписка, вебхуки.
  Встраивается в Squarespace. Минимальные права в БД, нет учётных данных интеграций.
- **`worker`** — Node.js: все побочные эффекты и интеграции (почта, Graph, подписание, ИИ, синхронизация Brreg,
  сроки хранения). Без входящего трафика.

Обоснование:

1. 8 пользователей и небольшая команда — микросервисы не окупаются; монолит проще тестировать и сопровождать.
2. Разделение `public`/`staff` — дешёвая граница безопасности (≈ одна дополнительная минимальная реплика):
   анонимный трафик обслуживает приложение, которое может только читать опубликованное и записывать входящие данные.
3. Внешние вызовы с побочными эффектами — только из `worker` через очередь: повторы с backoff,
   идемпотентность, все секреты интеграций в одном процессе.

## 4. Схема контейнеров

```mermaid
flowchart LR
  subgraph USERS["Пользователи"]
    STAFF["Сотрудники (8)<br/>Entra ID + MFA"]
    JURY["Жюри (внешние)<br/>Entra B2B guest"]
    PUB["Публика: заявители,<br/>участники, партнёры"]
  end
  SQS["Сайт на Squarespace"]

  subgraph AZ["Azure · Norway East"]
    subgraph CAE["Container Apps Environment (VNet)"]
      STAFFAPP["ca-staff<br/>Next.js"]
      PUBAPP["ca-public<br/>Next.js"]
      WORKER["ca-worker<br/>Node + Graphile Worker"]
    end
    PG[("PostgreSQL<br/>Flexible Server")]
    BLOB[("Blob Storage")]
    KV["Key Vault"]
    AOAI["Azure OpenAI<br/>Data Zone EU"]
    MON["Application Insights"]
  end

  ENTRA["Microsoft Entra ID"]
  GRAPH["Microsoft Graph<br/>Bookings / календари"]
  BRREG["Brreg API"]
  SIGN["Провайдер подписания<br/>BankID"]
  ESP["Brevo (EU)<br/>e-mail"]

  STAFF --> STAFFAPP
  JURY --> STAFFAPP
  PUB --> SQS
  SQS -- "iframe / ссылка" --> PUBAPP
  PUB --> PUBAPP
  STAFFAPP -. "OIDC" .-> ENTRA
  STAFFAPP --> PG
  PUBAPP --> PG
  WORKER --> PG
  STAFFAPP -- "SAS на скачивание" --> BLOB
  PUBAPP -- "загрузки в карантин" --> BLOB
  WORKER --> BLOB
  WORKER --> ESP
  ESP -- "вебхук статусов" --> PUBAPP
  WORKER --> AOAI
  WORKER --> GRAPH
  WORKER --> SIGN
  SIGN -- "вебхук" --> PUBAPP
  STAFFAPP --> BRREG
  PUBAPP --> BRREG
  WORKER --> BRREG
  WORKER --> KV
  CAE -. "телеметрия" .-> MON
```

## 5. Ресурсы Azure

Prod и test — одинаковая топология (test — минимальные SKU), отдельные resource groups, всё описано в Bicep.

| Ресурс | Конфигурация (prod) | Назначение |
|---|---|---|
| Container Apps Environment | Workload profiles, только профиль Consumption, свой VNet. Не включать private endpoints и planned maintenance (иначе тарифицируется Dedicated Plan Management) | Среда для трёх приложений и job миграций |
| `ca-staff` | 0.5 vCPU / 1 GiB, min 1 реплика, домен `crm.<домен>` | Рабочее место |
| `ca-public` | 0.25–0.5 vCPU, min 1 реплика (без «холодного старта» во фрейме), домен `skjema.<домен>` | Публичные страницы и вебхуки |
| `ca-worker` | 0.25 vCPU / 0.5 GiB, min 1 реплика, без ingress | Очередь задач и интеграции |
| `job-migrate` | Container Apps Job, запуск из CI перед выкаткой | Миграции схемы БД |
| PostgreSQL Flexible Server | PostgreSQL 17+, Burstable B1ms (рост до B2s), вход через Entra (managed identity), PITR 14–35 дней. **Только при создании:** private access в VNet и geo-redundant backup (копия в Norway West — регион с ограниченным доступом, запросить заранее) | Основная БД, очередь задач |
| Storage Account | StorageV2, без публичного доступа, soft delete + versioning; контейнеры `quarantine`, `files`, `signed` (immutability policy), `exports` (lifecycle 7 дней) | Вложения, подписанные PDF, выгрузки |
| Key Vault | RBAC-режим | Секреты сторонних сервисов (подписание, e-mail, капча, вебхуки) |
| Azure OpenAI (Foundry) | Развёртывание Data Zone Standard EU (актуальные GPT-модели); региональное Norway East предлагает только устаревший gpt-4o | ИИ-подсказки |
| Application Insights + Log Analytics | OpenTelemetry, хранение 30–90 дней, алерты | Наблюдаемость |
| Container Registry | Basic | Образы |
| Managed identities | `id-staff`, `id-public`, `id-worker`, `id-migrate` | Доступ к ресурсам без секретов |
| Опционально | Front Door Standard + WAF; Defender for Storage (сканирование загрузок) | Защита публичного слоя |

Внешние сервисы вне Azure: Brevo (e-mail; поддомен отправки, например `post.<домен>`, с SPF/DKIM/DMARC),
провайдер BankID-подписания, сервис капчи. Microsoft 365 клиента: Entra ID, Bookings, календари Outlook.

## 6. Идентификация и доступ

### 6.1 Вход сотрудников и жюри

- Одна регистрация приложения в тенанте клиента (single-tenant), OIDC Authorization Code + PKCE,
  библиотека Better Auth с провайдером Microsoft (`tenantId` клиента) — ADR D3 (§14).
- В Enterprise Application включено **«Assignment required»**: войти могут только назначенные пользователи.
  Роли назначаются пользователям напрямую (назначение через группы требует Entra ID P1).
- MFA и правила входа задаются политикой тенанта (Security defaults или Conditional Access) — не кодом приложения.
- Внешние члены жюри — **B2B-гости** тенанта: вход одноразовым кодом на e-mail, без Microsoft-аккаунта;
  первые 50 000 MAU в месяц бесплатны (тенант должен быть привязан к подписке Azure).
- Сессия: cookie `HttpOnly; Secure; SameSite=Lax`, хранение в БД, срок ≤ 10 ч. Роли берутся из claim `roles`
  при каждом входе; администратор CRM может немедленно отозвать сессии пользователя. Периодическая сверка назначений
  через Graph (`roles.sync`) — опционально: требует права `Application.Read.All`.

### 6.2 Роли (Entra App Roles)

| Роль | Кто | Доступ |
|---|---|---|
| `Admin` | 1–2 человека | Всё + настройки, шаблоны, роли, экспорт, анонимизация/удаление |
| `Advisor` | сотрудники | CRM, заявки, мероприятия, рассылки, бронирования, отправка на подпись |
| `Viewer` | руководство, наблюдатели | Только чтение, без экспорта и без вложений заявок |
| `Jury` | внешние или внутренние эксперты | Только назначенные заявки: чтение и собственная оценка |

### 6.3 Авторизация

- **Код:** в каждом модуле — политика `can(user, action, resource)`, запрет по умолчанию; матрица доступа покрыта тестами.
- **БД (defense in depth):** отдельная роль Postgres на каждое приложение; RLS на таблицах, доступных жюри
  (`applications`, `reviews`, `documents`), через `set_config('app.user_id', …, true)` в транзакции.

| Роль БД | Приложение | Права |
|---|---|---|
| `app_public` | `ca-public` | SELECT опубликованных форм, мероприятий, слотов; INSERT `submissions`, `inbound_webhooks`; EXECUTE `add_job` |
| `app_staff` | `ca-staff` | CRUD доменных таблиц; `audit_log` — только INSERT; EXECUTE `add_job` |
| `app_worker` | `ca-worker` | Как `app_staff` + схема очереди задач |
| `migrator` | `job-migrate` | DDL |

### 6.4 Сервисные идентичности

- Managed identity для PostgreSQL, Blob, Key Vault, Azure OpenAI и Microsoft Graph — без паролей и ключей в коде/переменных.
- Права Graph получает только `id-worker` (назначение app roles managed identity выполняет администратор клиента):
  - вариант A — `BookingsAppointment.ReadWrite.All` (чтение/создание бронирований Bookings);
  - вариант B — `Calendars.ReadBasic` (free/busy) и `Calendars.ReadWrite` (события), ограниченные ящиками
    консультантов через Exchange Online **RBAC for Applications** (management scope). Тенант-широкое согласие на те же
    права не выдавать — иначе ограничение не действует; изменения применяются 30 мин – 2 ч.
- Секреты сторонних сервисов — только в Key Vault; `ca-public` получает лишь секреты капчи и проверки вебхуков.

### 6.5 Публичные точки входа

Формы, регистрация, опросы, бронирование, отписка/настройки рассылок, вебхуки провайдеров подписания и e-mail. Защита:
капча (Cloudflare Turnstile или Friendly Captcha), rate limit, Zod-валидация, лимиты размера/типа файлов,
CSP `frame-ancestors` только для доменов Squarespace клиента, подписанные HMAC-токены с истечением для ссылок
из писем (опрос, отмена бронирования, отписка).

## 7. Доменные модули

| Модуль | Отвечает за | Таблицы | Зависит от |
|---|---|---|---|
| `identity` | пользователи, сессии, роли, гости | `users`, `sessions` | Entra ID |
| `crm` | компании, персоны, связи, измерения (отрасль, коммуна, фаза), сегменты, дубликаты, Brreg | `organizations`, `persons`, `affiliations`, `labels`, `segments` | `brreg` |
| `activity` | лента истории, заметки, задачи | `activities`, `notes`, `tasks` | события всех модулей |
| `forms` | определения и версии форм, публичный рендер, приём, сопоставление с CRM | `forms`, `form_versions`, `submissions` | `crm` |
| `events` | мероприятия, регистрации, лимиты, лист ожидания, списки, бейджи, опросы | `events`, `registrations` | `forms`, `messaging` |
| `applications` | конкурсы, заявки, фазы (канбан), критерии, жюри, решения | `calls`, `applications`, `phase_history`, `criteria`, `review_assignments`, `reviews` | `forms`, `messaging`, `ai` |
| `messaging` | шаблоны, отправки, трекинг, подавление, согласия на рассылки | `templates`, `messages`, `message_events`, `suppressions`, `consents` | `email` (Brevo) |
| `scheduling` | типы встреч, слоты, бронирования | `booking_types`, `booking_slots`, `bookings` | `graph` |
| `signing` | заказы на подпись, статусы, привязка подписанного PDF к компании | `signature_orders` | провайдер подписания, `platform` (файлы) |
| `ai` | подсказки: резюме, извлечение, классификация, заметки → задачи | `ai_suggestions` | `llm` |
| `privacy` | сроки хранения, экспорт данных субъекта, анонимизация | `retention_rules`, `privacy_requests` | хуки export/erase всех модулей |
| `audit` | журнал безопасности | `audit_log` | — |
| `platform` | очередь задач, файлы (Blob, карантин, SAS), входящие вебхуки, конфигурация, телеметрия, i18n | схема Graphile Worker, `documents`, `inbound_webhooks` | — |

Правила границ:

- Модуль пишет только в свои таблицы; чужие данные — через сервисные функции модуля или доменные события.
- Интеграции — порты с адаптерами (`brreg`, `graph`, `email`, `signing`, `llm`, `storage`) и fake-реализациями для тестов.
- Каждое доменное событие, видимое пользователю, попадает в `activities` (единая лента на карточках компании, персоны, заявки).
- Зависимости между модулями проверяются линтером (eslint boundaries) — циклы запрещены.

## 8. Структура репозитория

```text
apps/
  staff/            Next.js App Router: UI сотрудников, server actions
  public/           Next.js: публичные формы, регистрация, опросы, бронирование, вебхуки
  worker/           Node.js: задачи Graphile Worker, cron
packages/
  core/src/<модуль>/  schema.ts, service.ts, policy.ts, events.ts, jobs.ts — по модулю
  db/               клиент Drizzle, роли, миграции (SQL)
  integrations/     порты + адаптеры + fakes: brreg, graph, email (Brevo, Exchange), signing, llm, storage
  ui/               компоненты shadcn/ui, общий рендер форм
  emails/           layout писем на React Email
  config/           общие tsconfig, eslint, vitest
infra/              Bicep (Azure Verified Modules), параметры test/prod
tools/              тест бюджета контекста, служебные скрипты
docs/               архитектура, выполнимость, соглашения, брифы этапов, AI_CONTEXT_MAP
```

Детальная структура и анатомия модуля — [dev/conventions.md](dev/conventions.md) §2–§3.

Инструменты: pnpm workspaces, TypeScript strict, Node.js 24 LTS, Drizzle ORM + drizzle-kit, Zod, react-hook-form,
TanStack Table, dnd-kit (канбан), Recharts, next-intl, @react-pdf/renderer (бейджи), Vitest, Testcontainers (Postgres),
Playwright + axe (E2E и доступность), тест бюджета контекста (файлы ≤ 700 строк).

## 9. Модель данных (ядро)

```mermaid
erDiagram
  ORGANIZATION ||--o{ AFFILIATION : has
  PERSON ||--o{ AFFILIATION : has
  ORGANIZATION ||--o{ APPLICATION : "applies via"
  PERSON ||--o{ APPLICATION : submits
  CALL ||--o{ APPLICATION : contains
  APPLICATION ||--o{ REVIEW : "scored by"
  EVENT ||--o{ REGISTRATION : has
  PERSON ||--o{ REGISTRATION : makes
  FORM_VERSION ||--o{ SUBMISSION : receives
  PERSON ||--o{ MESSAGE : receives
  MESSAGE ||--o{ MESSAGE_EVENT : tracks
  PERSON ||--o{ CONSENT : gives
  ORGANIZATION ||--o{ SIGNATURE_ORDER : signs
  SIGNATURE_ORDER ||--o| DOCUMENT : produces
  PERSON ||--o{ BOOKING : books
  ACTIVITY }o--o| ORGANIZATION : about
  ACTIVITY }o--o| PERSON : about
  ACTIVITY }o--o| APPLICATION : about
```

Ключевые правила:

- `persons.email_norm` уникален (нижний регистр, trim) — основа дедупликации при приёме форм;
  `organizations.orgnr` уникален. Ручное слияние дубликатов — отдельная функция.
- Отраслевые коды хранятся вместе с версией классификатора: Enhetsregisteret с 1.9.2025 использует SN2025
  (NACE Rev. 2.1), данные из старых источников — SN2007.
- Из ролей Brreg сохраняются только имя и роль; дату рождения API отдаёт, но она не сохраняется (минимизация).
- `activities` — append-only; `audit_log` — append-only, запрет UPDATE/DELETE на уровне прав БД.
- Заявки: `case_no` вида `S-2026-0042` (последовательность по году), `version` для оптимистичной блокировки (канбан).
- Формы: `form_versions` неизменяемы после публикации; `submissions` хранят исходный JSON и снимок согласий.
- `ai_suggestions`: модель, версия промпта, хэш входа, результат, статус `proposed → accepted/rejected`, кто решил.
- Персональные поля помечены в схеме — по этим меткам строятся экспорт данных субъекта и анонимизация.
- Идентификаторы UUIDv7; `created_at`/`updated_at` во всех таблицах.

## 10. Ключевые потоки

### 10.1 Отправка формы или заявки

```mermaid
sequenceDiagram
  autonumber
  participant U as Заявитель (iframe на Squarespace)
  participant P as ca-public
  participant DB as PostgreSQL
  participant W as ca-worker
  participant E as Brevo (e-mail)
  U->>P: POST формы (поля, капча, файлы)
  P->>P: капча, Zod-валидация, лимиты, файлы → Blob quarantine
  P->>DB: BEGIN · INSERT submission · add_job('submission.process') · COMMIT
  P-->>U: «Takk! Kvittering kjem på e-post»
  W->>DB: upsert персоны (email) и компании (orgnr), заявка + номер дела
  W->>DB: activity «Søknad motteken»
  W->>E: квитанция с номером дела (шаблон)
  W->>DB: add_job('ai.summarize'), если включено для конкурса
```

Идемпотентность: ключ отправки генерируется в форме; повторная отправка не создаёт дубликат.

### 10.2 Регистрация на мероприятие

1. `public` показывает остаток мест (view) и принимает заявку как `submission`.
2. `worker` под блокировкой строки мероприятия (`SELECT … FOR UPDATE`) присваивает статус `registered` или `waitlisted`.
3. Письмо-подтверждение с `.ics` и ссылкой отмены. При отмене — автоматическое продвижение из листа ожидания.
4. Сотрудник видит список участников, экспорт в Excel, PDF бейджей, отметку присутствия.

### 10.3 Опрос после мероприятия

При публикации мероприятия создаётся отложенная задача `event.evaluation.dispatch` на `end_at + задержка`
(по умолчанию 2 ч). Каждому участнику — персональная подписанная ссылка; ответы — `submissions` формы-опроса;
агрегаты и графики — в карточке мероприятия.

### 10.4 Письма и трекинг

1. Шаблон = общий layout (React Email, фирменный стиль) + текст из БД, редактируемый сотрудниками,
   с белым списком полей слияния (`{{fornamn}}`, `{{saksnummer}}` …); предпросмотр и тестовая отправка.
2. Отправка ставится в очередь; `worker` проверяет подавления и согласия, отправляет через `EmailPort`
   (адаптер Brevo), сохраняет `messages` с id провайдера и тегами для сопоставления событий.
3. Статусы: вебхук Brevo → `ca-public` (проверка подлинности) → `inbound_webhooks` → `worker` → `message_events`
   + лента активности. Hard bounce/жалоба → `suppressions`. «Proxy open» (Apple MPP) хранится отдельно от открытий.
4. Массовые письма — с отпиской (ссылка + заголовки `List-Unsubscribe`). Трекинг открытий/кликов включается
   только там, где это допустимо юридически (см. [feasibility.md](feasibility.md), п. 3).
5. Запасной адаптер `EmailPort` — Exchange Online через Graph `sendMail` из общего ящика: только транзакционные письма,
   без трекинга и массовых рассылок (лимиты: 30 сообщений/мин и 10 000 получателей/сутки на ящик).
   Личная переписка консультантов остаётся в Outlook.

### 10.5 Бронирование встреч

ADR D6:

- **Вариант A (по умолчанию) — общая страница Microsoft Bookings** с 8 консультантами: ссылка или iframe с сайта,
  календари Outlook и ссылки Teams — штатно. `worker` раз в 5–10 мин забирает бронирования через Graph Bookings API
  (v1.0, app-only) и создаёт/обновляет персону, бронирование и запись в ленте. Личные страницы
  «Bookings with me» не подходят: API для них нет.
- **Вариант B — своё бронирование** (если Bookings не устроит по UX или логике): `worker` по free/busy консультантов (Graph `getSchedule`) и правилам
  (рабочие часы, буферы, горизонт) материализует `booking_slots`; `public` показывает слоты; запрос → `worker`
  перепроверяет занятость, создаёт событие в календаре консультанта (опционально со ссылкой Teams),
  отправляет подтверждение с `.ics` и ссылкой отмены. Права Graph есть только у `worker`.

### 10.6 Подписание BankID

1. Консультант на карточке компании загружает PDF договора (генерация из шаблона — следующий этап) и указывает подписантов.
2. `worker` создаёт заказ у провайдера через `SigningPort`; провайдер рассылает ссылки (или CRM отправляет свою).
3. Статус: вебхук провайдера → `public` (проверка подписи) → `inbound_webhooks` → задача; либо опрос статуса
   (у Posten Signering вебхуков нет). `worker` скачивает подписанный PDF (PAdES) → контейнер `signed` (immutability)
   + SHA-256 → статус и запись в ленте.
4. Опрос статуса работает и как резерв на случай потерянного вебхука. Провайдер выбирается по коммерческим
   предложениям (см. [feasibility.md](feasibility.md), п. 4); адаптер изолирует выбор от доменной логики.

### 10.7 Brreg

Поиск по названию/номеру в формах и карточках (через серверный прокси с кэшем); заполнение названия, orgnr,
адреса, коммуны, кода отрасли, ролей. API открыт, без ключа. Ночная синхронизация отслеживаемых компаний по лентам
обновлений Enhetsregisteret (`/oppdateringer/enheter`, `/underenheter`, `/roller`); изменения (новый адрес,
ликвидация, банкротство) — в ленту активности.

### 10.8 ИИ-подсказки

Только поддержка решений. `worker` вызывает модель со structured output (JSON Schema): резюме бизнес-идеи,
ключевые цифры, предложение отрасли; «заметки → задачи». Результат — `ai_suggestions` со статусом `proposed`;
сотрудник принимает/правит/отклоняет. В модель передаются только нужные поля; документы — извлечённым текстом.
Решения по заявкам ИИ не принимает и не выставляет оценки.

### 10.9 Сроки хранения и права субъектов

- Правила хранения по категориям (заявки отклонённые/одобренные, участники мероприятий, рассылки) задаёт клиент;
  ночная задача `retention.enforce` анонимизирует/удаляет.
- Анонимизация персоны: персональные поля → маркеры, документы удаляются, агрегаты сохраняются.
- Экспорт данных субъекта (JSON + PDF) — из карточки персоны, с записью в `audit_log`.
- Резервные копии истекают в окне PITR — это фиксируется в протоколе обработки (ROPA) и политике конфиденциальности.

## 11. Фоновые задачи

| Задача | Триггер | Особенности |
|---|---|---|
| `submission.process` | отправка формы | идемпотентна по ключу отправки |
| `email.send` | отправка/рассылка | backoff, проверка подавлений, лимиты провайдера |
| `email.events.ingest` | вебхук Brevo (`inbound_webhooks`) | дедуп по id события |
| `event.evaluation.dispatch` | `end_at` + задержка | `job_key` на мероприятие (перепланирование при изменении времени) |
| `registration.waitlist.promote` | отмена регистрации | под блокировкой мероприятия |
| `booking.slots.refresh` / `booking.create` | cron 5 мин / запрос | только вариант B |
| `booking.sync` | cron 5–10 мин (Graph Bookings API) | только вариант A |
| `signing.order.create` / `signing.status.poll` | действие / вебхук / cron 5 мин для незавершённых заказов | скачивание PDF, SHA-256 |
| `brreg.sync` | cron ночью | лента обновлений Enhetsregisteret |
| `ai.summarize`, `ai.notes_to_tasks` | событие / кнопка | лимит параллелизма, бюджет токенов |
| `roles.sync` (опционально) | cron 15 мин | отзыв сессий при снятии роли в Entra |
| `retention.enforce` | cron ночью | отчёт в `audit_log` |

## 12. Безопасность и GDPR

- **Размещение:** данные CRM — Norway East; ИИ-обработка — Azure OpenAI Data Zone EU; субпроцессоры: Microsoft
  (Azure, M365), Brevo (EU), провайдер подписания (EEA), сервис капчи. Перечень — в ROPA и политике конфиденциальности.
- **Шифрование:** at rest — по умолчанию в Azure; in transit — TLS 1.2+, HSTS.
- **Приложения:** CSP (у `staff` — `frame-ancestors 'none'`), защитные заголовки, CSRF-защита server actions,
  проверка подписей вебхуков, отсутствие PII в логах (только идентификаторы).
- **Доступ к Azure:** RBAC по принципу минимальных прав, отдельные учётки администраторов; PIM — если есть лицензия Entra ID P2.
- **Журнал безопасности:** входы, смена ролей, экспорты, скачивания вложений заявок, анонимизация.
- **Загрузки:** белый список типов, лимит размера, карантин и сканирование (Defender for Storage) до доступа сотрудников;
  скачивание только через короткоживущие SAS и `Content-Disposition: attachment`.
- **ИИ:** human-in-the-loop, журнал вызовов, без обучения на данных клиента, раскрытие в политике конфиденциальности;
  рекомендована DPIA (оценка заявок + ИИ).
- **Резервирование:** PITR PostgreSQL, soft delete/versioning Blob; проверка восстановления раз в квартал.
- **Зависимости:** Dependabot/Renovate, `pnpm audit`, secret scanning в CI.

## 13. Среды, CI/CD, наблюдаемость

- **Локально:** docker compose (PostgreSQL, Azurite, Mailpit), fake-адаптеры Graph/подписания/LLM/e-mail (письма — в Mailpit),
  тестовая регистрация Entra.
- **test / prod:** одинаковый Bicep; отдельные регистрации Entra, отдельные ключи и поддомены отправки Brevo,
  тестовая среда провайдера подписания с тестовыми пользователями BankID. Test: приложения масштабируются до нуля,
  PostgreSQL останавливается вне работы.
- **CI (GitHub Actions, OIDC-федерация в Azure без секретов):** lint, typecheck, unit, интеграционные тесты
  (Testcontainers), E2E (Playwright + axe) → образы в ACR → `job-migrate` (expand/contract) → выкатка в test
  автоматически, в prod — с ручным подтверждением.
- **Наблюдаемость:** OpenTelemetry → Application Insights; алерты: 5xx, ошибки задач, переполнение очереди,
  неудачные вебхуки, ошибки отправки e-mail; availability-тест публичных форм.

## 14. Решения (ADR-lite) и открытые вопросы

| # | Решение | Статус |
|---|---|---|
| D1 | Azure Container Apps: `staff`, `public`, `worker` + job миграций | предложено |
| D2 | PostgreSQL Flexible Server + Drizzle ORM; роли БД на приложение; RLS только для данных жюри | предложено |
| D3 | Entra ID OIDC в приложении через Better Auth (провайдер Microsoft, сессии в PostgreSQL). Auth.js/NextAuth не использовать: с 2025 г. только исправления безопасности, v5 так и не вышла из beta. Запасной вариант — встроенная аутентификация Container Apps (Easy Auth) для целиком закрытого `ca-staff`. Спайк в WP0: `tenantId`, claim `roles`, отзыв сессий | предложено |
| D4 | Graphile Worker: `add_job` в той же транзакции (outbox без отдельной таблицы), cron, отложенные задачи | предложено |
| D5 | Системная почта — Brevo (EU) за `EmailPort`; запасной адаптер — Exchange Online/Graph (только транзакционные). ACS Email не использовать (вывод из эксплуатации 30.09.2028) | предложено |
| D6 | Бронирование: A — общая страница Microsoft Bookings + синхронизация через Graph (по умолчанию); B — своё на Graph, если A не устроит. Cal.com — нет | предложено; подтвердить лицензию M365 |
| D7 | LLM — Azure OpenAI, развёртывание Data Zone Standard EU, за `LlmPort`; ИИ только подсказывает. Claude в Foundry не подходит для персональных данных (нет обработки только в EU) | предложено |
| D8 | IaC на Bicep (Azure Verified Modules), CI на GitHub Actions с OIDC | предложено |
| D9 | Realtime не используется | предложено |
| D10 | Отдельное приложение `public` с минимальными правами | предложено |
| D11 | PostgreSQL: private access в VNet и geo-redundant backup включаются при создании сервера (позже не изменить); доступ к Norway West запросить заранее | предложено |

Открытые вопросы к клиенту и их влияние — в [feasibility.md](feasibility.md), раздел «Открытые вопросы».
