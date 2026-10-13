# Регистрация приложений CRM в Entra ID

> Для ИТ клиента (или разработчика в своём тенанте до доступа к тенанту клиента). Локальная разработка и тесты идут через
> mock-провайдер `packages/oidc-mock`; переход на реальный Entra — только конфигурацией (§8).
> Итоги спайка и причины настроек — [spikes/s1.2-better-auth-entra.md](../spikes/s1.2-better-auth-entra.md).
> **2026-10-13:** Azure отменён ([architecture.md](../architecture.md) v0.2, D24): managed identity и Key Vault больше нет;
> две регистрации, аутентификация приложений — сертификатами. Полный чек-лист ИТ — S1.4 (`client-it-checklist.md`,
> [S1.4-hostinger.md](../stages/S1.4-hostinger.md) §3.1).

Подписка Azure для регистраций не нужна: это функции тенанта Microsoft 365 (Entra ID Free); для регистрации достаточно роли
Application Developer, для admin consent — см. §5. Быстрый старт Microsoft перечисляет подписку Azure в требованиях —
подтвердить на тенанте клиента при регистрации ([лицензии Entra](https://learn.microsoft.com/en-us/entra/fundamentals/licensing)).
Подписка нужна только для биллинга гостей (§7).

| Регистрация | Назначение | Учётные данные | Права |
|---|---|---|---|
| `crm-staff` | вход сотрудников и жюри (OIDC), app roles | сертификат (ключ — только у контейнера `staff`) | делегированные `openid`, `profile`, `email` |
| `crm-worker` | Microsoft Graph app-only для `roles.sync` и `entra.credentials.check` | сертификат (ключ — только у контейнера `worker`) | application `Application.Read.All` |

Для живых проверок вне prod — отдельные регистрации (`… (test)`) со своими ключами.

## 1. Регистрация `crm-staff`

1. Entra admin center → **App registrations → New registration**.
   - Name: `CRM staff` (для проверок — `CRM staff (test)`).
   - Supported account types: **Accounts in this organizational directory only (Single tenant)**.
   - Redirect URI: платформа **Web**, `https://crm.<домен>/api/auth/callback/microsoft`; для тестовой регистрации —
     `https://crm.localhost/api/auth/callback/microsoft` (локальный стек S1.3) или `http://localhost:3000/api/auth/callback/microsoft`
     (`pnpm dev`). URI сравнивается точно.
2. **Certificates & secrets → Certificates → Upload certificate**: публичный сертификат, созданный на сервере
   ([S1.4-hostinger.md](../stages/S1.4-hostinger.md) §4.3, шаг 5). Закрытый ключ хранится только на сервере и зашифрованным
   в SOPS и эскроу (восстановление на новом VPS без ИТ клиента — D24). Client secret не создавать.
   ~~New client secret, срок до 24 мес., значение — в Key Vault~~ — отменено 2026-10-13.
3. **Authentication**: Front-channel logout URL не нужен; implicit/hybrid (ID tokens, access tokens) — **выключены**;
   «Allow public client flows» — **No**.
4. **API permissions**: только Microsoft Graph delegated `openid`, `profile`, `email`. `User.Read` и
   `offline_access` удалить (приложение их не запрашивает и не хранит токены).
5. **Owners**: администраторы CRM — чтобы ротировать сертификат без ИТ клиента (бэклог 45).

## 2. Роли приложения (`crm-staff`)

**App roles → Create app role** (Allowed member types: **Users/Groups**), значения — ровно такие (регистр важен):

| Display name | Value | Description |
|---|---|---|
| Administrator | `Admin` | Пользователи и роли, отзыв сессий, журнал аудита |
| Rådgiver | `Advisor` | Работа с CRM |
| Leser | `Viewer` | Только чтение CRM |
| Jurymedlem | `Jury` | Кабинет жюри |

Неизвестные значения CRM игнорирует; пользователь без известной роли видит «Ingen tilgang».

## 3. Корпоративное приложение `crm-staff` (Enterprise application)

1. **Properties → Assignment required? = Yes** — войти может только назначенный.
2. **Users and groups → Add user/group**: назначать **пользователей напрямую**. Назначение группе в S1 не
   поддерживается задачей `roles.sync` (нужно право `GroupMember.Read.All`): пользователь из группы получил бы роль
   при входе и потерял бы её через 15 минут.
3. Гости жюри (B2B): пригласить в тенант, затем назначить роль `Jury` так же. Гость с одноразовым кодом входит без
   пароля; адрес берётся из claim `email`, иначе `preferred_username`.

## 4. Optional claims (`crm-staff` → Token configuration)

ID token: **`acct`** (отличает гостя от сотрудника) и **`email`**. Без `acct` CRM распознаёт гостя по claim `idp`.

## 5. Регистрация `crm-worker` (Graph app-only)

1. **New registration**: `CRM worker`, Single tenant, без Redirect URI и app roles.
2. **Certificates & secrets → Certificates → Upload certificate** — свой сертификат, не тот, что у `crm-staff`.
3. **API permissions → Microsoft Graph → Application permissions → `Application.Read.All`** → **Grant admin consent**.
   Согласие на application-права Graph выдаёт Privileged Role Administrator или Global Administrator
   ([admin consent](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/grant-admin-consent)).
   Worker читает назначения ролей `crm-staff` (`servicePrincipals(appId='…')/appRoleAssignedTo`) каждые 15 минут и сроки
   `keyCredentials` обеих регистраций раз в сутки. Права для бронирования (D6) — отдельно в S4.
4. **Owners** — как в §1.5.

~~Managed identity `id-worker` получает application permission `Application.Read.All`~~ — отменено 2026-10-13: managed
identity существует только на вычислительных ресурсах Azure (architecture §6.4).

## 6. Сроки и ротация сертификатов

- Срок сертификата — не более 180 дней; задача `entra.credentials.check` предупреждает Admin за 30, 14 и 7 дней.
- Ротация с перекрытием: новый ключ на сервере → загрузить новый сертификат в регистрацию → выкатить новый файл ключа →
  проверить вход и `roles.sync` → удалить старый сертификат.
- Проверить политику тенанта `GET /policies/defaultAppManagementPolicy`: запрещены ли секреты, ограничен ли срок сертификатов
  ([политика сроков](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/tutorial-enforce-secret-standards)).

## 7. Гости жюри и биллинг

MAU гостей B2B тарифицируется через External ID; для этого тенант привязывают к подписке Azure (**External Identities →
Linked subscriptions**) — только для оплаты, без ресурсов; первые 50 000 MAU бесплатны, SMS-MFA гостей платная
([цены External ID](https://learn.microsoft.com/en-us/entra/external-id/external-identities-pricing)). Согласие клиента —
вопрос 16 в [feasibility.md](../feasibility.md) §7. Одноразовый код на e-mail для гостей оставить включённым.

## 8. Переключение CRM с mock на Entra

Имена переменных — [S1.3-local-prod.md](../stages/S1.3-local-prod.md) §5; секреты вне `APP_ENV=local` — только файлами (`*_FILE`).

| Сервис | Переменная | Значение |
|---|---|---|
| staff | `ENTRA_TENANT_ID` | Directory (tenant) ID |
| staff | `ENTRA_CLIENT_ID` | Application (client) ID `crm-staff` |
| staff | `ENTRA_CLIENT_CERT_FILE`, `ENTRA_CLIENT_KEY_FILE` | сертификат и закрытый ключ `crm-staff` (PEM) |
| staff | `BETTER_AUTH_URL` | публичный origin staff, `https://…` (вне `local` — только https) |
| staff | `BETTER_AUTH_SECRET_FILE` | случайные 48 байт: `openssl rand -base64 48` |
| staff | `ENTRA_AUTHORITY`, `ENTRA_CLIENT_SECRET` | **удалить** (только mock; вне `APP_ENV=local` не принимаются) |
| worker | `ENTRA_TENANT_ID`, `ENTRA_STAFF_CLIENT_ID` | тенант и client ID `crm-staff` |
| worker | `ENTRA_WORKER_CLIENT_ID`, `ENTRA_WORKER_CERT_FILE`, `ENTRA_WORKER_KEY_FILE` | client ID, сертификат и ключ `crm-worker` |
| worker | `GRAPH_ADAPTER` | `entra` (по умолчанию; `fake` вне `local` не принимается); `GRAPH_BASE_URL` — удалить |

С S1.3 (шаг 2) staff входит по сертификату (`private_key_jwt`: свой подписант, PS256, `x5t#S256`), worker читает Graph
адаптером `entra` по сертификату `crm-worker`; ключ — PKCS#8 RSA ≥ 3072 бит, иначе конфигурация не стартует. Client secret
принимается только при `APP_ENV=local`. Живая проверка с машины разработчика — тестовой регистрацией (отдельно от prod,
redirect на localhost): `tools/dev/use-entra.sh <tenant> <client> --cert <crt> <key>` или, временно, с секретом (≤ 6 мес.,
удалить после проверки). У prod-регистраций client secrets нет; `entra.credentials.check` показывает их число (`secrets`).

## 9. Ручная проверка после регистрации

Для каждой роли (Admin, Advisor, Viewer, Jury), для гостя и для пользователя без роли: вход, стартовая страница,
`/admin/*` (только Admin), выход; затем снять роль в Entra и убедиться, что в течение 15 минут доступ пропал (403),
а после снятия назначения — сессия завершена. Результаты — в отчёт чекпоинта.
Дополнительно: в `/admin/users` видны роли и признак гостя каждого вошедшего пользователя; «Avslutt økter» завершает
его сессии; вход, выход, отказ и отзыв видны в `/admin/audit`; у обеих регистраций нет client secrets, `entra.credentials.check`
видит их сроки. Тот же сценарий против mock Entra ID автоматически проверяет E2E (`apps/staff/e2e/`, в CI — job «E2E»).
